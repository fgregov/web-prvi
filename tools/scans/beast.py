# beast.py horse|saddle : light meshes with baked pictures
from com import *; from bake import *
import sys; from PIL import Image
n=sys.argv[1]; reset(); v,t,uv,im,rm,_=scan(S+f'gen/{n}.glb'); v=v.astype('f8')
if n=='horse':
    v[:,1]-=v[:,1].min(); k=2.538346*1.03; v*=k; v[:,0]-=np.median(v[:,0]); v[:,2]+=-(v[:,2].min()+v[:,2].max())/2+.135; size,off,NR,FR,TX,snap=.0075,.0016,15000,3000,2048,.018
else:
    v[:,1]-=v[:,1].min(); print(np.ptp(v,0)); 
    if np.ptp(v[:,0])>np.ptp(v[:,2]): v=np.stack([v[:,2],v[:,1],-v[:,0]],1)
    k=1.06/np.ptp(v[:,1]); v*=k; v[:,0]-=(v[:,0].min()+v[:,0].max())/2; v[:,2]-=(v[:,2].min()+v[:,2].max())/2; size,off,NR,FR,TX,snap=.004,.0012,9000,1500,1024,.01
print(v.min(0),v.max(0)); sn=normals(v,t); RV,RF=remesh(v,t,size,False,2); B=bvh(v,t); q,fi,d,qn=nearest(B,RV); ok=d<snap; RV[ok]=RV[ok]*.2+(q[ok]+normals(RV,RF)[ok]*off)*.8
co=components(RF,len(RV)); cn=np.bincount(co[RF[:,0]]); print('parts',np.sort(cn)[::-1][:8]); RF=RF[cn[co[RF[:,0]]]>(20000 if n=='horse' else 800)]; u_,iv=np.unique(RF,return_inverse=True); RV=RV[u_]; RF=iv.reshape(-1,3)
V,F=decimate(RV,RF,None,NR,0); U=unwrap(V,F,66,.003,TX); C,G,R,M=bake(V,F,U,v,t,uv,im,rm,TX,B,sn); FV,FF=decimate(RV,RF,None,FR,1)
# far mesh borrows the pictures of the near one through its nearest points
np.savez(S+f'gen/{n}_l.npz',V=V,F=F,U=U); save(C,S+f'gen/{n}_c.png') if 0 else Image.fromarray((np.clip(C,0,1)*255).astype('u1')).save(S+f'gen/{n}_c.png'); G[...,2]=R; Image.fromarray((np.clip(G,0,1)*255).astype('u1')).save(S+f'gen/{n}_n.png'); print('done',len(F),C.shape,M.mean())
# preview
o=[]
for ry in (0,90,200):
    a=math.radians(ry); Q=V@np.array([[math.cos(a),0,-math.sin(a)],[0,1,0],[math.sin(a),0,math.cos(a)]]); s=620/max(2.05 if n=='horse' else 1.1,1); p=np.stack([Q[:,0]*s*.95+420,660-Q[:,1]*s,Q[:,2]*s],1); ti,bc,_=raster(p,F,(700,840)); q=ti>=0; im_=np.ones((700,840,3)); uu=(U[ti[q]]*bc[q][...,None]).sum(1); N=normals(Q,F); nn=(N[F[ti[q]]]*bc[q][...,None]).sum(1); im_[q]=tap(C.astype('f4')[::-1],uu)*np.clip(.55+.6*nn@np.array([.4,.6,.6]),.2,1.2)[:,None]; o.append(im_)
Image.fromarray((np.clip(np.concatenate(o,1),0,1)*255).astype('u1')).save(S+f'gen/{n}_p.jpg')
