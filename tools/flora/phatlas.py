import sys; sys.path[:0]=['.']; from phr import *; import numpy as np
def keep(o,f):
    """keeps the faces whose centre passes f(P[n,3]) in world space, returns a new object"""
    me=o.data; n=len(me.vertices); v=np.empty(n*3,np.float32); me.vertices.foreach_get('co',v); v=v.reshape(-1,3); M=np.array(o.matrix_world); v=v@M[:3,:3].T+M[:3,3]
    me.calc_loop_triangles(); k=len(me.polygons); st=np.empty(k,np.int32); me.polygons.foreach_get('loop_start',st); li=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',li)
    c=(v[li[st]]+v[li[st+1]]+v[li[st+2]])/3; ok=f(c); import bmesh; bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(~ok)[0]],context='FACES'); q=bpy.data.meshes.new('cut'); 
    bm.to_mesh(q); bm.free()
    for m in me.materials: q.materials.append(m)
    p=bpy.data.objects.new('cut',q); p.matrix_world=o.matrix_world.copy(); bpy.context.scene.collection.objects.link(p); return p
def only(L):
    for o in bpy.data.objects:
        if o.type=='MESH': o.hide_render=o not in L
import phr
if sys.argv[1]=='low': phr.AO[:]=[.03,.7]
W=sys.argv[1]; S=int(sys.argv[2]) if len(sys.argv)>2 else 512; N=16
os.makedirs('fl',exist_ok=True)
if W=='pine':
    reset(); O=load('fir_sapling_medium'); q=[]
    for k,(oi,az,z0,z1,w) in enumerate([(1,3.52,1.9,2.5,.3),(1,.1,1.2,1.75,.42)]):
        o=O[oi]; a,b=box([o]); ox,oy=o.location.x,o.location.y; bz=a[2]
        def f(c): x,y=c[:,0]-ox,c[:,1]-oy; r=np.hypot(x,y); d=(np.arctan2(y,x)-az+np.pi)%(2*np.pi)-np.pi; h=c[:,2]-bz; return (np.abs(d)<1)&(np.abs(d)*np.maximum(r,.2)<w)&(r>.32)&(h>z0)&(h<z1)
        p=keep(o,f); p.matrix_world=Matrix.Rotation(-az,4,'Z')@Matrix.Translation((-ox,-oy,-bz-z0))@p.matrix_world; bpy.context.view_layer.update(); a,b=box([p]); print(k,a,b); q.append((p,a[0],b[0]))
    def twig(k,x,y,rot,s,z=0,roll=0):
        p,x0,x1=q[k]; o=p.copy(); bpy.context.scene.collection.objects.link(o); o.matrix_world=Matrix.Translation((x,y,z))@Matrix.Rotation(rot,4,'Z')@Matrix.Rotation(roll,4,'X')@Matrix.Scale(s/(x1-x0),4)@Matrix.Translation((-x0,0,0))@p.matrix_world; return o
    import random
    for v in (0,1):
        R=random.Random(5+v); T=[twig(v,0,0,0,2,0)]; n=7
        for i in range(n):
            t=.16+i/n*.7
            for sd in (-1,1): T.append(twig(R.randrange(2),2*t+R.uniform(-.05,.05),0,sd*(1.02-.42*t+R.uniform(-.14,.14)),(1.02-.62*t)*R.uniform(.82,1.12),-.03*i+R.uniform(-.05,.05),R.uniform(-.5,.5)))
        bpy.context.view_layer.update(); only(T); cam(1.02,0,2.06,2.06,S,'top'); bpy.context.scene.cycles.samples=N; shoot(f'fl/pine{v}',('color','nor'))
if W=='leaf':
    reset(); o=load('island_tree_02')[0]
    for k,(x,y,z,r) in enumerate([(0,-1.2,2.5,.52),(-.9,-1.5,2.45,.5),(.8,-1.6,2.5,.5)]):
        def f(c): return ((c-np.array([x,y,z]))**2).sum(1)<(r*(.8+.2*np.sin(c[:,0]*19)*np.sin(c[:,2]*16)))**2
        p=keep(o,f); only([p]); cam(x,z,r*2.1,r*2.1,S); bpy.context.scene.cycles.samples=N; shoot(f'fl/leaf{k}',('color','nor'))
    o=load('shrub_04')[0]; a,b=box([o]); print(a,b); only([o]); w=.24; cam(b[0]-w/2,a[2]+w/2-.002,w,w,S); shoot('fl/spray',('color','nor'))
if W=='low':
    def row(m,ids,name,w,h,sc=None):
        """several plants side by side, their feet at the lower edge"""
        reset(); O=load(m); L=[]
        for i,(k,x,s,rot) in enumerate(ids):
            o=O[k].copy(); bpy.context.scene.collection.objects.link(o); a,b=box([O[k]]); o.matrix_world=Matrix.Translation((x,i*.3,0))@Matrix.Rotation(rot,4,'Z')@Matrix.Scale(s,4)@Matrix.Translation((-O[k].location.x,-O[k].location.y,-a[2]))@O[k].matrix_world; L.append(o)
        bpy.context.view_layer.update(); only(L); a,b=box(L); print(name,[round(q,2) for q in a+b]); cam(0,h/2-.004*h,w,h,S); bpy.context.scene.cycles.samples=N; shoot('fl/'+name,('color','nor'))
    row('grass_medium_02',[(4,.02,1,0),(3,-.1,1.1,1),(2,.12,1.15,2),(4,-.05,.85,2.6),(3,.05,1.25,3.6)],'grass',.5,.5)
    row('grass_medium_01',[(0,-.02,1,0),(2,.06,1,1),(1,-.1,1,2),(3,.1,1.05,.6),(0,.04,.95,2)],'short',.52,.52)
    row('grass_medium_02',[(4,0,1,1.4),(4,.04,.95,3.4),(3,-.03,1.2,0)],'seed',.44,.44)
    row('searsia_burchellii',[(2,0,1,0),(2,.1,.95,2)],'sage',2.1,2.1)
    row('wild_rooibos_bush',[(0,0,1,0),(1,.05,1,2)],'sage2',.75,.75)
    row('grass_bermuda_01',[((8,9,11,12)[i%4],(i-5)*.013,1.+.12*(i%3),i*1.3) for i in range(11)],'reed',.2,.2); row('weed_plant_02',[(0,0,1,0),(1,.02,1,1.5)],'weed',.3,.3)
    row('flower_heliophila',[(1,0,1,0)],'fl0',.62,.62); row('flower_ursinia',[(1,0,1,0)],'fl1',.44,.44); row('flower_empodium',[(0,0,1,0),(2,.05,.9,1)],'fl2',.32,.32); row('flower_gazania',[(6,0,1,0),(5,.05,.9,2)],'fl3',.4,.4)
