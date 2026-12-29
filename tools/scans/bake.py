from com import *; import scipy.ndimage as nd
def unwrap(v,t,angle=66,margin=.004,res=2048,cost=4.):
    """atlas with few charts; returns corner uvs"""
    import xatlas
    A=xatlas.Atlas(); A.add_mesh(v.astype('f4'),t.astype('u4')); c=xatlas.ChartOptions(); c.max_cost=cost; c.max_iterations=2; c.normal_deviation_weight=1.2; c.normal_seam_weight=1.; p=xatlas.PackOptions(); p.padding=max(2,int(res/512)); p.resolution=res; p.bilinear=True; p.rotate_charts=True; p.create_image=False
    A.generate(chart_options=c,pack_options=p); m,i,u=A[0]; u=np.asarray(u,'f8'); u=u if u.max()<=1.001 else u/max(A.width,A.height)
    print('charts',A.chart_count,'atlas',A.width,A.height,'use',A.utilization); u=u*np.array([A.width,A.height])/max(A.width,A.height); return (u/u.max())[np.asarray(i).reshape(-1,3)]*.998+.001
def decimate(v,t,uv,target,smooth=0):
    me=bpy.data.meshes.new('d'); me.from_pydata(v.tolist(),[],t.tolist()); o=bpy.data.objects.new('d',me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active=o
    m=o.modifiers.new('w','WELD'); m.merge_threshold=1e-5
    if smooth: m=o.modifiers.new('s','SMOOTH'); m.iterations=smooth; m.factor=.5
    n=len(t); m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,target/n); m.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); V=np.empty(len(e.vertices)*3,'f4'); e.vertices.foreach_get('co',V); F=np.empty(len(e.loop_triangles)*3,'i4'); e.loop_triangles.foreach_get('vertices',F); bpy.data.objects.remove(o); return V.reshape(-1,3).astype('f8'),F.reshape(-1,3)
def components(t,n):
    import scipy.sparse as sp, scipy.sparse.csgraph as g
    return g.connected_components(sp.coo_matrix((np.ones(len(t)*2),(np.r_[t[:,0],t[:,1]],np.r_[t[:,1],t[:,2]])),(n,n)),False)[1]
def bake(v,t,uv,sv,st,suv,sim,srm,TX,B=None,sn=None):
    """colour, tangent space normal (0…1) and roughness of the scan on the light mesh"""
    B=B or bvh(sv,st); sn=normals(sv,st) if sn is None else sn; n=normals(v,t)
    pu=np.concatenate([uv.reshape(-1,2)*TX,np.zeros((len(t)*3,1))],1); pu[:,1]=TX-pu[:,1]; ti,bc,_=raster(pu,np.arange(len(t)*3).reshape(-1,3),(TX,TX)); m=ti>=0; f=ti[m]; w=bc[m][...,None]; p=(v[t[f]]*w).sum(1); N=(n[t[f]]*w).sum(1); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    q,hf,d,_=nearest(B,p); b=bary(q,sv[st[hf,0]],sv[st[hf,1]],sv[st[hf,2]])[...,None]; su=(suv[hf]*b).sum(1); C=np.zeros((TX,TX,3),'f4'); C[m]=tap(sim,su); Rg=np.full((TX,TX),.8,'f4')
    if srm is not None: Rg[m]=tap(srm,su)[:,1]
    H=(sn[st[hf]]*b).sum(1); H/=np.maximum(np.linalg.norm(H,axis=1,keepdims=True),1e-9); bad=(H*N).sum(1)<.1; H[bad]=N[bad]
    e1=v[t[:,1]]-v[t[:,0]]; e2=v[t[:,2]]-v[t[:,0]]; u1=uv[:,1]-uv[:,0]; u2=uv[:,2]-uv[:,0]; D=u1[:,0]*u2[:,1]-u2[:,0]*u1[:,1]; D=np.where(np.abs(D)<1e-12,1e-12,D)[:,None]; Tn=(e1*u2[:,1:]-e2*u1[:,1:])/D; Bn=(e2*u1[:,:1]-e1*u2[:,:1])/D
    T_=Tn[f]; T_=T_-N*(T_*N).sum(1,keepdims=True); T_/=np.maximum(np.linalg.norm(T_,axis=1,keepdims=True),1e-9); B_=Bn[f]; B_=B_-N*(B_*N).sum(1,keepdims=True); B_/=np.maximum(np.linalg.norm(B_,axis=1,keepdims=True),1e-9)
    G=np.full((TX,TX,3),.5,'f4'); G[m,0]=(H*T_).sum(1)*.5+.5; G[m,1]=(H*B_).sum(1)*.5+.5; G[m,2]=1
    i=nd.distance_transform_edt(~m,return_distances=False,return_indices=True); return C[i[0],i[1]],G[i[0],i[1]],Rg[i[0],i[1]],m

def remesh(v,t,size,cap=True,it=3):
    """closed skin around a triangle soup with holes: what cannot be reached from outside is solid"""
    from skimage.measure import marching_cubes
    lo=v.min(0)-size*4; n=np.ceil((v.max(0)-lo)/size).astype(int)+5; g=np.zeros(n,bool)
    a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]]
    el=np.maximum.reduce([np.linalg.norm(a-b,axis=1),np.linalg.norm(b-c,axis=1),np.linalg.norm(c-a,axis=1)]); nn=np.clip(np.ceil(el/size*1.6),1,64).astype(int)
    for m in np.unique(nn):
        s_=nn==m; A,B_,C_=a[s_],b[s_],c[s_]
        for i in range(m+1):
            for j in range(m+1-i): w=(i/m,j/m,1-(i+j)/m); q=((A*w[0]+B_*w[1]+C_*w[2]-lo)/size).astype(int); g[q[:,0],q[:,1],q[:,2]]=True
    if cap: g[:,:9,:]=True
    k=nd.generate_binary_structure(3,1); G=np.pad(nd.binary_dilation(g,k,iterations=it),1); lab,_=nd.label(~G); solid=nd.binary_erosion(lab!=lab[0,-1,0],k,iterations=it,border_value=1)[1:-1,1:-1,1:-1]; solid|=nd.binary_dilation(g,k); f=nd.gaussian_filter(solid.astype('f4'),.8); V,F,_,_=marching_cubes(f,.5); V=V*size+lo+size*.5; F=F[:,::-1].astype('i4')
    n_=normals(V,F); 
    if (n_*(V-V.mean(0))).sum()<0: F=F[:,::-1]
    return V,F
