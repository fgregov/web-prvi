# tmpl.py: cuts the head and neck out of the CC0 MakeHuman body, finds the 478 face landmarks on it, stores everything the fitting needs
from com import *; from mh import *; from PIL import Image
EDGE=[78,191,80,81,82,13,312,311,310,415,308,95,88,178,87,14,317,402,318,324,33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246,263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]
m=MH(); P=m.a['positions'].reshape(-1,3).astype('f8'); F=m.a['faceVerts'].reshape(-1,4).astype(int); FU=m.a['faceUVs'].reshape(-1,4).astype(int); UV=m.a['uvs'].reshape(-1,2).astype('f8'); reg=m.a['regions']
# a neutral adult: average of the two sexes, middle aged
def add(n,w): i,d=m.target(n); P[i]+=d*w
mt=[t for t in m.tm['targets'] if t.startswith('macrodetails/') and 'caucasian' in t]; print(mt[:12])
sex=sys.argv[1] if len(sys.argv)>1 else 'male'
add(f'macrodetails/caucasian-{sex}-young',1) if f'macrodetails/caucasian-{sex}-young' in m.tm['targets'] else print('no macro')
u=f'macrodetails/universal-{sex}-young-averagemuscle-averageweight'; add(u,1) if u in m.tm['targets'] else print('no uni')
keep=np.isin(reg,(0,1)); fk=keep[F].all(1)&(P[F][:,:,1].min(1)>P[reg==1][:,1].min()-.01); F=F[fk];FU=FU[fk]
T=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]); TU=np.concatenate([FU[:,[0,1,2]],FU[:,[0,2,3]]])
b,o=P[F].reshape(-1,3).min(0),P[F].reshape(-1,3).max(0); print('head box',b,o,'tris',len(T))
sk=np.array(Image.open(A+'textures/skin_middleage_caucasian_male.jpg').convert('RGB')).astype('f4')[::-1]/255
R=1000; s=R*.8/(o[1]-b[1]); c=(b+o)/2; pr=lambda V:np.stack([(V[:,0]-c[0])*s+R/2,R/2-(V[:,1]-c[1])*s,V[:,2]*s],1)
# eyes, so that the detector sees a face
em,ea=proxy('eyes_high-poly'); E=fitproxy(em,ea,P); ef=ea['faceVerts'].reshape(-1,4).astype(int); eu=ea['faceUVs'].reshape(-1,4).astype(int); euv=ea['uvs'].reshape(-1,2); ei=np.array(Image.open(A+'textures/eyes_brown.png').convert('RGB')).astype('f4')[::-1]/255
n=len(P); V=np.concatenate([P,E]); TT=np.concatenate([T,ef[:,[0,1,2]]+n,ef[:,[0,2,3]]+n]); N=normals(V,TT)
ti,bc,_=raster(pr(V),TT,(R,R)); M=ti>=0; img=np.full((R,R,3),.75); f=ti[M]; w=bc[M][...,None]; sh=np.clip((N[TT[f]]*w).sum(1)@np.array([.2,.4,.9]),.25,1)[:,None]
col=np.empty((len(f),3)); a=f<len(T); col[a]=tap(sk,(UV[TU[f[a]]]*w[a]).sum(1)); eu2=np.concatenate([eu[:,[0,1,2]],eu[:,[0,2,3]]]); e=~a; col[e]=tap(ei,(euv[eu2[f[e]-len(T)]]*w[e]).sum(1)); img[M]=col*sh
save(img,S+f'gen/tmpl_{sex}.png'); L=landmarks((img*255).astype('u1')); print('landmarks',None if L is None else len(L))
xy=np.clip(L[:,:2].round().astype(int),0,R-1)
# landmark -> triangle and barycentric on the skin only (eyes, iris points are left out)
ti2,bc2,_=raster(pr(P),T,(R,R)); lt=ti2[xy[:,1],xy[:,0]]; lb=bc2[xy[:,1],xy[:,0]]; lt=lt.copy(); lb=lb.copy()
import scipy.sparse as sp, scipy.sparse.csgraph as g
e=np.concatenate([TU[:,[0,1]],TU[:,[1,2]]]); cc=g.connected_components(sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(UV),)*2),False)[1]; NU=UV.copy()
# own layout: the face gets three quarters of the picture; neck, mouth, lids in a column; the rest is for eyes, teeth and tongue
from scipy.interpolate import PchipInterpolator as PI
wx=PI([0,.2,.44,.6,.8,.95,1],[0,.06,.15,.44,.79,.95,1]); wy=PI([0,.15,.3,.5,.7,.85,1],[0,.035,.13,.5,.87,.965,1])
warp=lambda u:np.stack([wx(u[:,0]),wy(u[:,1])],1)
box=[(0,0,.745,1),(.755,.2,.995,.38),(.755,.002,.995,.19),(.755,.4,.87,.55),(.88,.4,.995,.55)]
for k,(x0,y0,x1,y1) in zip(np.unique(cc[TU]),box):
    q=cc==k; q&=np.isin(np.arange(len(UV)),TU); u=UV[q]; a,b2=u.min(0),u.max(0); NU[q]=(np.array([x0,y0])+.003)+(warp((u-a)/(b2-a)) if k==np.unique(cc[TU])[0] else (u-a)/(b2-a))*(np.array([x1-x0,y1-y0])-.006)
# landmarks of the lids and lips sit on edges: they go to the nearest corner of the outer skin, never into the mouth or the socket
main=np.unique(cc[TU])[0]; good=(cc[TU[:,0]]==main); Nn=normals(P,T); q=pr(P); gv=np.unique(T[good]); gv0=gv; gv=gv[Nn[gv][:,2]>.05]; first={}
for k,tv in enumerate(T):
    if good[k]:
        for j,v in enumerate(tv): first.setdefault(int(v),(k,j))
for i in range(478):
    if lt[i]>=0 and good[lt[i]] and i not in EDGE: continue
    v=int(gv[np.argmin(np.linalg.norm(q[gv,:2]-L[i,:2],axis=1))]); k,j=first[v]; lt[i]=k; lb[i]=0; lb[i,j]=1
UPL=[82,13,312,81,311,80,310]; LOL=[87,14,317,178,402,88,318]; LV=[]
for a_,b_ in zip(UPL,LOL):
    c_=(L[a_,:2]+L[b_,:2])/2; w_=gv0[np.abs(q[gv0,0]-c_[0])<40]
    for sg in (-1,1):
        z_=w_[(Nn[w_][:,1]*sg>.15)&(Nn[w_][:,2]>.1)]; LV.append(int(z_[np.argmin(np.linalg.norm(q[z_,:2]-c_,axis=1))]))
print('lip pairs',[P[v].round(2).tolist() for v in LV[:4]])
used=np.unique(T); print('verts',len(used)); ears=np.unique(np.concatenate([(lambda q:q[0][np.linalg.norm(q[1],axis=1)>.121])(m.target(f'ears/{e_}-ear-trans-forward')) for e_ in 'lr'])); print('ear verts',len(ears)); np.savez(S+f'gen/tmpl_{sex}.npz',ears=ears,P=P,T=T,TU=TU,UV=UV,F=F,FU=FU,lt=lt,lb=lb,used=used,NU=NU,LV=np.array(LV))
