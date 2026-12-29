"""phr.py: helpers to photograph a Poly Haven model into colour+alpha and normal pictures (orthographic, from the front = -Y)"""
import bpy, math, os, glob
from mathutils import Vector, Matrix
AO=[.12,.8]
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=16; s.cycles.use_denoising=False; s.cycles.max_bounces=1; s.cycles.transparent_max_bounces=64; s.render.film_transparent=True; s.view_settings.view_transform='Raw'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.image_settings.color_depth='8'; s.render.threads_mode='FIXED'; s.render.threads=3
    s.cycles.pixel_filter_type='BOX'; s.cycles.filter_width=1.
def load(m):
    b=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'phm/{m}/{m}.gltf'); return sorted([o for o in bpy.data.objects if o not in b and o.type=='MESH'],key=lambda o:o.name)
def mats(mode):
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        t=m.node_tree; imgs=[n for n in t.nodes if n.type=='TEX_IMAGE']; 
        if 'dif' not in m:
            for n in imgs:
                p=n.image.filepath if n.image else ''
                for k,q in (('dif','_diff'),('nor','_nor_gl')):
                    if q in (n.image.name+p): m[k]=n.image.name
            d=bpy.data.images[m['dif']]; f=bpy.path.abspath(d.filepath); f=f if os.path.exists(f) else ''
            base=d.name; import re
            stem=re.sub(r'_diff.*','',os.path.basename(d.filepath or d.name)); a=glob.glob(f'phm/*/{stem}_alpha_1k.png'); m['alp']=bpy.data.images.load(os.path.abspath(a[0])).name if a else ''
        t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); e=t.nodes.new('ShaderNodeEmission'); L=t.links.new
        if mode=='color':
            i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images[m['dif']]; i.image.colorspace_settings.name='Non-Color'; q=t.nodes.new('ShaderNodeAmbientOcclusion'); q.samples=8; q.inputs['Distance'].default_value=AO[0]; w=t.nodes.new('ShaderNodeMath'); w.operation='POWER'; w.inputs[1].default_value=AO[1]; L(q.outputs['AO'],w.inputs[0]); v=t.nodes.new('ShaderNodeVectorMath'); v.operation='SCALE'; L(i.outputs[0],v.inputs[0]); L(w.outputs[0],v.inputs['Scale']); L(v.outputs[0],e.inputs[0])
        else:
            i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images[m['nor']]; i.image.colorspace_settings.name='Non-Color'; n=t.nodes.new('ShaderNodeNormalMap'); L(i.outputs[0],n.inputs[1])
            v=t.nodes.new('ShaderNodeVectorTransform'); v.vector_type='NORMAL'; v.convert_from='WORLD'; v.convert_to='CAMERA'; L(n.outputs[0],v.inputs[0])
            s=t.nodes.new('ShaderNodeVectorMath'); s.operation='MULTIPLY_ADD'; s.inputs[1].default_value=(.5,.5,-.5); s.inputs[2].default_value=(.5,.5,.5); L(v.outputs[0],s.inputs[0]); L(s.outputs[0],e.inputs[0])
        if m['alp']:
            a=t.nodes.new('ShaderNodeTexImage'); a.image=bpy.data.images[m['alp']]; a.image.colorspace_settings.name='Non-Color'; r=t.nodes.new('ShaderNodeBsdfTransparent'); x=t.nodes.new('ShaderNodeMixShader'); L(a.outputs[0],x.inputs[0]); L(r.outputs[0],x.inputs[1]); L(e.outputs[0],x.inputs[2]); L(x.outputs[0],o.inputs[0])
        else: L(e.outputs[0],o.inputs[0])
def cam(cx,cz,w,h,px,look='front',cy=0):
    s=bpy.context.scene
    if not s.camera: c=bpy.data.cameras.new('c'); s.camera=bpy.data.objects.new('c',c); s.collection.objects.link(s.camera)
    c=s.camera; c.data.type='ORTHO'; c.data.ortho_scale=max(w,h); c.data.clip_end=500
    if look=='front': c.location=(cx,-100,cz); c.rotation_euler=(math.pi/2,0,0)
    else: c.location=(cx,cz,100); c.rotation_euler=(0,0,0)
    s.render.resolution_x=int(px*min(1,w/h)); s.render.resolution_y=int(px*min(1,h/w)); s.render.resolution_percentage=100
def shoot(name,modes=('color',)):
    for k in modes: mats(k); bpy.context.scene.render.filepath=os.path.abspath(name+('' if k=='color' else '_n')+'.png'); bpy.ops.render.render(write_still=True)
def box(objs):
    P=[o.matrix_world@Vector(c) for o in objs for c in o.bound_box]; return [min(p[i] for p in P) for i in range(3)],[max(p[i] for p in P) for i in range(3)]
