import sys; sys.path[:0]=['.']; from phr import *; import json, numpy as np
out=[]
for m,n in (('namaqualand_boulder_02',1100),('namaqualand_boulder_04',900),('boulder_01',1100)):
    r=[]
    for t in (n,110):
        reset(); o=load(m)[0]; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(); 
        import bmesh; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bm.to_mesh(o.data); bm.free()
        d=o.modifiers.new('d','DECIMATE'); d.ratio=t/len(o.data.polygons); bpy.ops.object.modifier_apply(modifier='d'); me=o.data; me.calc_loop_triangles(); P=np.array([v.co for v in me.vertices]); a,b=P.min(0),P.max(0); c=(a+b)/2; s=max(b[0]-a[0],b[1]-a[1])/2; P=(P-[c[0],c[1],a[2]])/s; P=np.stack([P[:,0],P[:,2],-P[:,1]],1); I=np.array([t.vertices for t in me.loop_triangles]); r.append({'p':[int(v) for v in np.round(P*1000).ravel()],'i':[int(v) for v in I.ravel()]}); print(m,len(P),len(I),'height',P[:,1].max())
    out.append(r)
json.dump(out,open(sys.argv[1],'w'),separators=(',',':'))
