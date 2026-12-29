import sys,os,math,json,numpy as np
S=os.environ.get('SCANS','./')  # working folder with gen/ (pictures and scans), pk/ (npm package with the CC0 MakeHuman assets) and lib/ (these scripts)
S=os.path.join(S,''); sys.path.insert(0,S+'lib')
import bpy,mathutils
from mathutils.bvhtree import BVHTree
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=1; s.cycles.use_denoising=False; s.view_settings.view_transform='Standard'; s.cycles.max_bounces=2; return s
def scan(f):
    """(verts y-up z-front, tris, corner uv, base colour image float array rows from bottom, obj)"""
    bpy.ops.import_scene.gltf(filepath=f); o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]; me=o.data
    me.calc_loop_triangles(); n=len(me.vertices); v=np.empty(n*3,'f4'); me.vertices.foreach_get('co',v); v=v.reshape(-1,3); M=np.array(o.matrix_world); v=v@M[:3,:3].T+M[:3,3]
    v=np.stack([v[:,0],v[:,2],-v[:,1]],1) # blender z-up,-y front -> y-up,z front
    t=np.empty(len(me.loop_triangles)*3,'i4'); me.loop_triangles.foreach_get('vertices',t); l=np.empty(len(t),'i4'); me.loop_triangles.foreach_get('loops',l); uv=np.empty(len(me.loops)*2,'f4'); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)[l].reshape(-1,3,2)
    im=None; rm=None
    for nd in me.materials[0].node_tree.nodes:
        if nd.type=='TEX_IMAGE' and nd.outputs[0].links:
            to=nd.outputs[0].links[0].to_socket.name; a=np.empty(nd.image.size[0]*nd.image.size[1]*4,'f4'); nd.image.pixels.foreach_get(a); a=a.reshape(nd.image.size[1],nd.image.size[0],4)[...,:3]
            if im is None and 'Color' in to and to!='Color': im=a
            elif to=='Color' and rm is None: rm=a
            elif im is None: im=a
    return v,t.reshape(-1,3),uv,im,rm,o
def bvh(v,t): return BVHTree.FromPolygons(v.tolist(),t.tolist(),epsilon=0)
def normals(v,t):
    n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); o=np.zeros_like(v)
    for k in range(3): np.add.at(o,t[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
def nearest(b,p,maxd=1e9):
    q=np.empty((len(p),3));f=np.empty(len(p),int);d=np.empty(len(p));n=np.empty((len(p),3))
    for i,x in enumerate(p.tolist()):
        r=b.find_nearest(x)
        if r[0] is None: f[i]=-1;d[i]=1e9;q[i]=x;n[i]=0
        else: q[i]=r[0];n[i]=r[1];f[i]=r[2];d[i]=r[3]
    return q,f,d,n
def bary(p,a,b,c):
    v0=b-a;v1=c-a;v2=p-a;d00=(v0*v0).sum(-1);d01=(v0*v1).sum(-1);d11=(v1*v1).sum(-1);d20=(v2*v0).sum(-1);d21=(v2*v1).sum(-1);D=np.maximum(d00*d11-d01*d01,1e-20);v=(d11*d20-d01*d21)/D;w=(d00*d21-d01*d20)/D
    r=np.stack([1-v-w,v,w],-1); r=np.clip(r,0,1); return r/r.sum(-1,keepdims=True)
def tap(im,uv):
    """bilinear, uv origin bottom-left as in Blender rows"""
    h,w=im.shape[:2]; x=np.clip(uv[...,0]*w-.5,0,w-1.001); y=np.clip(uv[...,1]*h-.5,0,h-1.001); i=x.astype(int); j=y.astype(int); fx=(x-i)[...,None]; fy=(y-j)[...,None]
    return (im[j,i]*(1-fx)+im[j,i+1]*fx)*(1-fy)+(im[j+1,i]*(1-fx)+im[j+1,i+1]*fx)*fy
from numba import njit
@njit(cache=True)
def _ras(P,H,W,cull):
    zb=np.full((H,W),-1e30); ti=np.full((H,W),-1,np.int64); bc=np.zeros((H,W,3),np.float32)
    for k in range(len(P)):
        ax,ay,az=P[k,0];bx,by,bz=P[k,1];cx,cy,cz=P[k,2]
        x0=max(int(np.floor(min(ax,bx,cx))),0);x1=min(int(np.ceil(max(ax,bx,cx)))+1,W);y0=max(int(np.floor(min(ay,by,cy))),0);y1=min(int(np.ceil(max(ay,by,cy)))+1,H)
        d=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
        if abs(d)<1e-12 or (cull and d>0): continue
        for y in range(y0,y1):
            for x in range(x0,x1):
                X=x+.5;Y=y+.5
                w1=((X-ax)*(cy-ay)-(cx-ax)*(Y-ay))/d; w2=((bx-ax)*(Y-ay)-(X-ax)*(by-ay))/d; w0=1-w1-w2
                if w0<-1e-6 or w1<-1e-6 or w2<-1e-6: continue
                z=w0*az+w1*bz+w2*cz
                if z>zb[y,x]: zb[y,x]=z;ti[y,x]=k;bc[y,x,0]=w0;bc[y,x,1]=w1;bc[y,x,2]=w2
    return ti,bc,zb
def raster(v,t,res,attrs=None,cull=False):
    """orthographic z-buffer. v[:, :2] in pixels (origin top-left, y down), v[:,2] larger = nearer. returns tri index map and bary"""
    return _ras(np.asarray(v,'f8')[t],res[0],res[1],cull)
def save(a,f,q=92):
    from PIL import Image
    Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1')).save(f,quality=q)
_lm=None
def landmarks(img8):
    global _lm
    import mediapipe as mp
    if _lm is None:
        o=mp.tasks.vision.FaceLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_path=S+'mp/face.task'),num_faces=1); _lm=mp.tasks.vision.FaceLandmarker.create_from_options(o)
    r=_lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(img8))); 
    if not r.face_landmarks: return None
    return np.array([[p.x*img8.shape[1],p.y*img8.shape[0],p.z*img8.shape[1]] for p in r.face_landmarks[0]])
