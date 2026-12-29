from com import *; from bake import *; from PIL import Image; import json
reset(); v,t,uv,im,rm,_=scan(S+'gen/hats.glb'); v=v.astype('f8'); _,wi=np.unique((v*20000).round(),axis=0,return_inverse=True); wi=wi.ravel(); nw=wi.max()+1; co=components(wi[t],nw); c=v[t].mean(1); cn=np.bincount(co[wi[t][:,0]]); big=np.argsort(-cn)[:14]
lo,hi=v.min(0),v.max(0); print(lo,hi,[(int(b),int(cn[b]),v[t[co[wi[t][:,0]]==b]].reshape(-1,3).mean(0).round(2).tolist()) for b in big if cn[b]>50])
# islands far apart in plan: cluster triangles on a coarse grid
import scipy.ndimage as nd
sz=(hi-lo).max()/90; g=np.zeros((100,100,100),bool); q=((v-lo)/sz).astype(int)+2; g[q[:,0],q[:,1],q[:,2]]=True; lab,n=nd.label(g,np.ones((3,3,3))); L=lab[q[:,0],q[:,1],q[:,2]]; ct=np.bincount(L); print('clusters',n,ct[:12]); ids=[i for i in np.argsort(-ct) if ct[i]>len(v)*.03]
ids.sort(key=lambda i:(-round(v[L==i][:,1].mean()/((hi-lo)[1]*.4)),v[L==i][:,0].mean())); out={}
for k_,i in enumerate(ids): p=v[L==i]; print(k_,p.min(0).round(3),p.max(0).round(3))

names=['slouch','wide','flat','bowler','tophat','straw']; A=np.zeros((1536,1024,3),'f4'); R={}
for k_,i in enumerate(ids):
    f=L[t[:,0]]==i; u_,iv=np.unique(t[f],return_inverse=True); V=v[u_]; T=iv.reshape(-1,3); SU=uv[f]
    y=V[:,1]; h=np.ptp(y); rad=lambda a,b:V[(y>=a)&(y<b)]; ys=np.linspace(y.min(),y.max(),40); wd=np.array([np.ptp(rad(a,b)[:,0]) if len(rad(a,b))>5 else 0 for a,b in zip(ys[:-1],ys[1:])]); wm=wd.max(); brim=ys[np.flatnonzero(wd>.8*wm).max()+1]; q=rad(brim+.12*(y.max()-brim),brim+.3*(y.max()-brim)); cx=(q[:,0].max()+q[:,0].min())/2; cz=(q[:,2].max()+q[:,2].min())/2; s_=.2/np.sqrt(np.ptp(q[:,0])*np.ptp(q[:,2])); V=(V-[cx,brim,cz])*s_; print(names[k_],len(T),'scale',s_,'crown',np.ptp(q[:,0])*s_,np.ptp(q[:,2])*s_,'size',np.ptp(V,axis=0))
    if np.ptp(q[:,0])>np.ptp(q[:,2])*1.04: V=V[:,[2,1,0]]*[1,1,-1]
    q=V[(V[:,1]>.12*V[:,1].max())&(V[:,1]<.3*V[:,1].max())]; V=V*[.192/np.ptp(q[:,0]),1,.226/np.ptp(q[:,2])]
    RV,RF=remesh(V,T,.003,False,2); B=bvh(V,T); q_,_,d,_=nearest(B,RV); ok=d<.006; RV[ok]=RV[ok]*.3+(q_[ok]+normals(RV,RF)[ok]*.0016)*.7; co=components(RF,len(RV)); cn=np.bincount(co[RF[:,0]]); RF=RF[co[RF[:,0]]==cn.argmax()]; u_,iv=np.unique(RF,return_inverse=True); RV=RV[u_]; RF=iv.reshape(-1,3)
    V1,T1=decimate(RV,RF,None,1700,1); U1=unwrap(V1,T1,75,.004,512); C,G,Rg,m=bake(V1,T1,U1,V,T,SU,im,rm,512,B,normals(V,T)); a,b=k_%2,k_//2; A[b*512:b*512+512,a*512:a*512+512]=C; V2,T2=decimate(RV,RF,None,560,2); 
    # the far hat borrows the texture of the near one
    fc=bvh(V1,T1); q_,hf,_,_=nearest(fc,V2[T2].reshape(-1,3)*.98+np.repeat(V2[T2].mean(1),3,0)*.02); bb=bary(q_,V1[T1[hf,0]],V1[T1[hf,1]],V1[T1[hf,2]])[...,None]; U2=(U1[hf]*bb).sum(1).reshape(-1,3,2); jump=np.ptp(U2,axis=1).max(1)>.25; U2[jump]=U2[jump].mean(1,keepdims=True)
    R[names[k_]]=dict(nV=V1,nT=T1,nU=U1,fV=V2,fT=T2,fU=U2,col=C[m].mean(0))
import pickle; pickle.dump(R,open(S+'gen/hats.pkl','wb')); save(A,S+'gen/hats_a.png')
# picture
sc=reset(); X=0
m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; ig=nt.nodes.new('ShaderNodeTexImage'); ig.image=bpy.data.images.load(S+'gen/hats_a.png'); nt.links.new(ig.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
for k_,n in enumerate(names):
    for q,p in enumerate('nf'):
        r=R[n]; V=r[p+'V']+[k_*.45-1.1,.0-q*.45,0]; me=bpy.data.meshes.new('h'); me.from_pydata([(a,-c_,b) for a,b,c_ in V.tolist()],[],r[p+'T'].tolist()); l=me.uv_layers.new(); uu=r[p+'U']*[.5,1/3]+[(k_%2)*.5,1-(k_//2+1)/3]; l.data.foreach_set('uv',uu.astype('f4').ravel()); me.materials.append(m); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o=bpy.data.objects.new('h',me); sc.collection.objects.link(o)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=1.2; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=2.75; ob=bpy.data.objects.new('c',cam); sc.collection.objects.link(ob); sc.camera=ob; sc.render.resolution_x=1800; sc.render.resolution_y=700; sc.cycles.samples=8; C=mathutils.Vector((0.02,0,-.15)); a,b=math.radians(20),math.radians(20); ob.location=C+mathutils.Vector((math.sin(a)*math.cos(b),-math.cos(a)*math.cos(b),math.sin(b)))*5; ob.rotation_euler=(C-ob.location).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=S+'gen/x2.png'; bpy.ops.render.render(write_still=True); Image.open(S+'gen/x2.png').convert('RGB').save(S+'gen/x2.jpg')
