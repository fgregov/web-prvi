"""Scanned objects for the game: decimated meshes (props.bin) and one colour and one relief picture per material.
usage: python phprops.py <out folder>   (models in phm/<name>/<name>.gltf, 1k textures)"""
import bpy, bmesh, sys, os, json, struct, math
import numpy as np
from PIL import Image
T=[l.split() for l in """round_wooden_table_01 1500|painted_wooden_chair_01 724|painted_wooden_chair_02 1246|wooden_table_02 196|wooden_stool_01 900|bar_chair_round_01 1100|CashRegister_01 2200 glass|bull_head 2200|fancy_picture_frame_01 938|fancy_picture_frame_02 1500|hanging_picture_frame_02 700|hanging_picture_frame_03 1100|ornate_mirror_01 1500|brass_pot_01 700|jug_01 600|metal_jug 700|vintage_grandfather_clock_01 2200 glass|vintage_suitcase 1100|wooden_broom 500|Rockingchair_01 1900|painted_wooden_bench 630|book_encyclopedia_set_01 900|wooden_bowl_01 420|mantel_clock_01 1000 glass|painted_wooden_cabinet 1300|wine_barrel_01 1100|wooden_crate_01 900|wooden_crate_02 900|wooden_bucket_01 700|wooden_bucket_02 800|wooden_lantern_01 900 glass|Lantern_01 1200 glass|wooden_axe_02 420|hatchet 420|rusted_spade_01 500|stone_fire_pit 1900|wicker_basket_01 1300|wicker_basket_02 1200|handsaw_wood 420|bench_vice_01 900|watering_can_metal_01 900|picke_dirty_01 500""".split('|')]
out=sys.argv[1]; os.makedirs(out,exist_ok=True); layers=[]; head=[]; blob=bytearray(); S=1024
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(a.tobytes()); return o
def pic(node,mode='RGB'):
    im=node.image; f=bpy.path.abspath(im.filepath); return Image.open(f).convert(mode)
for name,n,*skip in T:
    n=int(n); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'phm/{name}/{name}.gltf')
    ob=[o for o in bpy.data.objects if o.type=='MESH']
    if name=='wine_bottles_01': ob=ob[:1]
    if not ob: print('no mesh',name); continue
    for o in ob: o.hide_set(False); o.select_set(True)
    bpy.context.view_layer.objects.active=ob[0]
    if len(ob)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); me=o.data
    mats=[m.name if m else '' for m in me.materials]; bad={i for i,m in enumerate(mats) if any(k in m.lower() for k in ('glass','flame','lens'))}
    bm=bmesh.new(); bm.from_mesh(me)
    if bad: bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in bad],context='FACES')
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(me); bm.free()
    if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    tri=sum(len(p.vertices)-2 for p in me.polygons)
    if tri>n: d=o.modifiers.new('d','DECIMATE'); d.ratio=n/tri; d.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d'); me=o.data
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(42)); me.calc_loop_triangles(); uvl=me.uv_layers[0].data; cn=me.corner_normals
    lay={}; rm={}
    used=sorted({t.material_index for t in me.loop_triangles})
    for mi in used:
        m=me.materials[mi]; im={}
        for nd in m.node_tree.nodes:
            if nd.type!='TEX_IMAGE' or not nd.image: continue
            f=nd.image.filepath+nd.image.name; k='c' if '_diff' in f or '_col' in f else 'n' if '_nor' in f else 'a' if '_arm' in f or '_rough' in f else None
            if k: im[k]=nd
        if 'c' not in im: print('?',m.name,[x.image.name for x in m.node_tree.nodes if x.type=='TEX_IMAGE' and x.image]); bad.add(mi); continue
        c=np.asarray(pic(im['c']).resize((S,S),Image.LANCZOS)).astype(np.float32)/255
        a=np.asarray(pic(im['a']).resize((S,S),Image.LANCZOS)).astype(np.float32)/255 if 'a' in im else np.dstack([np.ones((S,S)),np.full((S,S),.7),np.zeros((S,S))]).astype(np.float32)
        q=np.asarray(pic(im['n']).resize((S,S),Image.LANCZOS)).astype(np.float32)/255 if 'n' in im else np.full((S,S,3),.5,np.float32)
        ao=a[...,0:1] if 'a' in im and '_arm' in im['a'].image.filepath+im['a'].image.name else 1; L=len(layers); lay[mi]=L; rm[mi]=a[...,2]
        Image.fromarray((np.clip(c*(.35+.65*ao),0,1)*255).astype(np.uint8)).save(f'{out}/p{L:02d}.webp',quality=80,method=6)
        Image.fromarray((np.dstack([q[...,0],q[...,1],a[...,1]]).clip(0,1)*255).astype(np.uint8)).save(f'{out}/q{L:02d}.webp',quality=80,method=6); layers.append(m.name)
    key={}; P=[];N=[];U=[];M=[];I=[]
    for t in me.loop_triangles:
        if t.material_index in bad: continue
        for l in t.loops:
            v=me.vertices[me.loops[l].vertex_index].co; nr=cn[l].vector; uv=uvl[l].uv; k=(me.loops[l].vertex_index,round(nr.x,2),round(nr.y,2),round(nr.z,2),round(uv.x,4),round(uv.y,4),t.material_index); i=key.get(k)
            if i is None:
                i=key[k]=len(P); P.append((v.x,v.z,-v.y)); N.append((nr.x,nr.z,-nr.y)); U.append((uv.x,1-uv.y)); r=rm[t.material_index]; M.append((lay[t.material_index],float(r[int((1-uv.y)%1*(S-1)),int(uv.x%1*(S-1))])))
            I.append(i)
    P=np.array(P,np.float32); lo=P.min(0); hi=P.max(0); c=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2]); P-=c; ext=np.maximum(np.abs(P).max(),1e-4)
    U=np.array(U,np.float32); U-=np.floor(U.min(0)); assert np.abs(U).max()<8,(name,U.max())
    h=dict(id=name,n=len(P),t=len(I)//3,size=[round(float(x),4) for x in hi-lo],e=float(ext))
    h['p']=put((P/ext*32767).round().astype('<i2')); h['q']=put((np.array(N)*127).round().astype(np.int8)); h['u']=put((U*4095).round().astype('<u2') if U.max()<16 else None); h['m']=put(np.array([[a,int(b*255)] for a,b in M],np.uint8)); h['i']=put(np.array(I,'<u2')); head.append(h); print(name,tri,'->',h['t'],h['n'],h['size'],[mats[i] for i in used],flush=True)
H=json.dumps(dict(layers=len(layers),items=head),separators=(',',':')).encode(); H+=b' '*((4-len(H)%4)%4)
open(f'{out}/props.bin','wb').write(struct.pack('<I',len(H))+H+bytes(blob)); print(len(layers),'layers',len(H)+len(blob),'bytes')
