# wrap.py name sex : fits the clean head to a scan and paints it from the photograph and the scan
from com import *; from mh import *; from PIL import Image
import scipy.sparse as sp, scipy.sparse.linalg as sl, scipy.ndimage as nd, time
from scipy.interpolate import RBFInterpolator
name,sex=sys.argv[1:3]; TX=int(sys.argv[3]) if len(sys.argv)>3 else 2048; t0=time.time()
Z=np.load(S+f'gen/tmpl_{sex}.npz'); used=Z['used']; mp=np.full(len(Z['P']),-1); mp[used]=np.arange(len(used)); P=Z['P'][used]; T=mp[Z['T']]; TU=Z['TU']; UV=Z['UV']; lt,lb=Z['lt'],Z['lb']; n=len(P)
reset(); sv,st,suv,sim,srm,_=scan(S+f'gen/{name}_head.glb'); sn=normals(sv,st); B=bvh(sv,st)
R=1400; s=R*.95; c=(sv.min(0)+sv.max(0))/2; pr=lambda V:np.stack([(V[:,0]-c[0])*s+R/2,R/2-(V[:,1]-c[1])*s,V[:,2]],1)
ti,bc,zb=raster(pr(sv),st,(R,R)); m=ti>=0; img=np.full((R,R,3),.8); img[m]=tap(sim,(suv[ti[m]]*bc[m][...,None]).sum(1)); Ls=landmarks((img*255).astype('u1'))
photo=np.array(Image.open(S+f'gen/{name}.png').convert('RGB')).astype('f4')/255; Lp=landmarks((photo*255).astype('u1'))
xy=np.clip(Ls[:,:2].round().astype(int),0,R-1); tk=ti[xy[:,1],xy[:,0]]; ls=(sv[st[tk]]*bc[xy[:,1],xy[:,0]][...,None]).sum(1); ok=(tk>=0)&(np.arange(478)<468); lip_in=[78,191,80,81,82,13,312,311,310,415,308,95,88,178,87,14,317,402,318,324]; 
eye=[33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246,263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]
ltp=(P[T[lt]]*lb[...,None]).sum(1)
def umeyama(a,b):
    ma,mb=a.mean(0),b.mean(0); U,D,Vt=np.linalg.svd((b-mb).T@(a-ma)/len(a)); d=np.eye(3); d[2,2]=np.sign(np.linalg.det(U@Vt)); Rm=U@d@Vt; k=np.trace(np.diag(D)@d)/((a-ma)**2).sum(1).mean(); return k,Rm,mb-k*Rm@ma
k,Rm,tr=umeyama(ltp[ok],ls[ok]); X0=k*P@Rm.T+tr; print('scale',k,'err',np.linalg.norm(k*ltp@Rm.T+tr-ls,axis=1)[ok].mean()/k*10,'cm-ish',time.time()-t0)
# what can be seen from outside on the clean head
vis=np.zeros(n,bool)
for ya in range(0,360,30):
    for pi in (-50,-20,15,50):
        a,b=math.radians(ya),math.radians(pi); r=np.array([[math.cos(a),0,-math.sin(a)],[0,1,0],[math.sin(a),0,math.cos(a)]]); r=np.array([[1,0,0],[0,math.cos(b),-math.sin(b)],[0,math.sin(b),math.cos(b)]])@r
        q=(X0-X0.mean(0))@r.T; p=np.stack([q[:,0]*600+400,400-q[:,1]*600,q[:,2]],1); _,_,z=raster(p,T,(800,800)); g=np.clip(p[:,:2].astype(int),0,799); vis|=q[:,2]>z[g[:,1],g[:,0]]-.006
# scalp: above the hairline or behind the ears (template coordinates in units of the face)
e10,e152=ltp[10],ltp[152]; fh=e10[1]-e152[1]; earz=(ltp[234][2]+ltp[454][2])/2; yy=(P[:,1]-e152[1])/fh; zz=(P[:,2]-earz)/fh
scalp=(yy>.97)|((zz<-.24)&(yy>.12))|((zz<-.02)&(yy>.72)); neck=yy<-.05; ears=np.zeros(n,bool); er=mp[Z['ears']]; ears[er[er>=0]]=True; scalp&=~ears; print('visible',vis.sum(),'scalp',scalp.sum())
ed=np.unique(np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1),axis=0); Ad=sp.coo_matrix((np.ones(len(ed)*2),(np.r_[ed[:,0],ed[:,1]],np.r_[ed[:,1],ed[:,0]])),(n,n)).tocsr(); deg=np.asarray(Ad.sum(1)).ravel(); Lp_=sp.eye(n)-sp.diags(1/deg)@Ad; LL=(Lp_.T@Lp_).tocsr()
ok[lip_in]=False; UPL=[82,13,312,81,311,80,310]; LOL=[87,14,317,178,402,88,318]; LV=mp[Z['LV']].reshape(-1,2)
li=np.flatnonzero(ok); Bm=sp.coo_matrix((lb[li].ravel(),(np.repeat(np.arange(len(li)),3),T[lt[li]].ravel())),(len(li),n)).tocsr(); wl=np.full(len(li),.12); wl[np.isin(li,eye)]=1.2; wl[np.isin(li,[61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146])]=.8; wl[np.isin(li,[1,2,98,327,168,4,5,195,197,6])]=.5; wl[np.isin(li,[46,53,52,65,55,70,63,105,66,107,276,283,282,295,285,300,293,334,296,336])]=.05
lt3=(ls[UPL]+ls[LOL])/2; Bl=sp.coo_matrix((np.ones(14),(np.arange(14),LV.ravel())),(14,n)).tocsr(); Bm=sp.vstack([Bm,Bl]).tocsr(); tgt=np.r_[ls[li],np.repeat(lt3,2,0)]; wl=np.r_[wl,np.ones(14)*3]
ear=ears; main=np.zeros(n,bool); cu=TU[:,0]*0; import scipy.sparse.csgraph as cg; e_=np.concatenate([TU[:,[0,1]],TU[:,[1,2]]]); cc=cg.connected_components(sp.coo_matrix((np.ones(len(e_)),(e_[:,0],e_[:,1])),(len(UV),)*2),False)[1][TU[:,0]]; isl=np.unique(cc); main[np.unique(T[np.isin(cc,isl[[0,2]])])]=True
outer=vis&main; frac=np.asarray(Ad@outer.astype(float)).ravel()/deg; outer&=frac>.45; outer|=main&(frac>.7)
eo=ed[outer[ed].all(1)]; Ao=sp.coo_matrix((np.ones(len(eo)*2),(np.r_[eo[:,0],eo[:,1]],np.r_[eo[:,1],eo[:,0]])),(n,n)).tocsr(); do=np.asarray(Ao.sum(1)).ravel(); Lo=sp.diags((do>0).astype(float))-sp.diags(1/np.maximum(do,1))@Ao; LL=(Lo.T@Lo).tocsr(); vis=outer
from bake import *
_,wi=np.unique((sv*20000).round().astype(np.int64),axis=0,return_inverse=True); wi=wi.ravel(); nw=wi.max()+1; wp_=np.zeros((nw,3)); wp_[wi]=sv; wt=wi[st]; RV,RF=remesh(wp_,wt[(wt[:,0]!=wt[:,1])&(wt[:,1]!=wt[:,2])&(wt[:,0]!=wt[:,2])],.0062); RB=bvh(RV,RF); 
RV0=RV.copy(); q,fi,d,qn=nearest(B,RV); m_=(d<.015)&(d>0); RV[m_]=RV[m_]*.35+q[m_]*.65; RB=bvh(RV,RF)
STF=float(os.environ.get('STIFF','.009')); mdm=np.linalg.norm(P-(ltp[13]+ltp[14])/2,axis=1); X=X0.copy()
for it in range(26):
    f=it/25; al=60*(STF**f); nn=normals(X,T); q,fi,d,qn=nearest(RB,X); w=np.zeros(n)
    good=vis&~scalp&(d<(.09 if it<8 else .04))&((nn*qn).sum(1)>.35); w[good]=.05+.9*f; w[good&neck]*=.6; w[ear]*=.12; w[ear&(d>.02)]=0
    if STF>.02: w*=np.clip((mdm-.35)/.25,.03,1); w*=1-.9*np.exp(-(np.minimum(np.linalg.norm(P-ltp[105],axis=1),np.linalg.norm(P-ltp[334],axis=1))/.22)**2)
    # the skull stays under the hair
    sd=((X-q)*qn).sum(1); out=scalp&vis&(sd>-.012); q[out]=q[out]-qn[out]*.016; w[out]=.4*f+.02; w[scalp&(d>.07)]=0
    W=sp.diags(w); M_=al*LL+W+Bm.T@sp.diags(wl*(2-1.6*f))@Bm+1e-6*sp.eye(n); rhs=1e-6*X0+al*(LL@X0)+W@q+Bm.T@(wl[:,None]*(2-1.6*f)*tgt); X=sl.splu(M_.tocsc()).solve(rhs)
if os.environ.get('MIRROR'): # one eye did not come out: it is taken from the other side
    from scipy.spatial import cKDTree as _K; sg=float(os.environ['MIRROR']); Yt=(X-tr)@Rm/k; dd=Yt-P; mi_=_K(P).query(P*[-1,1,1])[1]; ce=ltp[[33,133,159,145]].mean(0) if ltp[33][0]*sg>0 else ltp[[263,362,386,374]].mean(0); w_=1-np.clip((np.linalg.norm((P-ce)*[1,1.25,.6],axis=1)-.26)/.16,0,1); w_=w_*w_*(3-2*w_); dm=dd[mi_]*[-1,1,1]; cx=np.median((dd+dm)[(np.linalg.norm(P-ltp[1],axis=1)<.4)][:,0]); dm=dm+[cx,0,0]; X=(P+dd*(1-w_[:,None])+dm*w_[:,None])*k@Rm.T+tr; print('mirrored',(w_>.01).sum(),'shift',cx)
# what nobody sees (mouth, sockets, nostrils) follows the skin around it, never farther than the skin itself moved
D=X-X0; fr_=np.flatnonzero(~outer); fx=np.flatnonzero(outer); D[fr_]=sl.splu(Lp_[fr_][:,fr_].tocsc()).solve(-(Lp_[fr_][:,fx]@D[fx])); X=X0+D
j=np.linalg.norm(D-np.asarray(Ad@D)/deg[:,None],axis=1)/k; b=np.argsort(-j)[:6]; print('rough spots',[(P[i].round(2).tolist(),round(j[i],2),bool(outer[i])) for i in b])
from bake import *
js=np.flatnonzero(scalp)
for it in range(6):
    q,fi,d,qn=nearest(RB,X[js]); sd=((X[js]-q)*qn).sum(1); mv=np.maximum(0,sd+.02); mv[d>.09]=0; X[js]-=qn*mv[:,None]
    if it<5: X[js]=.5*X[js]+.5*(np.asarray(Ad[js]@X)/deg[js][:,None])
nn=normals(X,T); q,fi,d,qn=nearest(B,X); np.savez(S+f'gen/{name}_fit.npz',X=X,T=T,TU=TU,U=Z['NU'],k=k,L=(X[T[lt]]*lb[...,None]).sum(1)) if 'geo' in sys.argv else 0; print('fit: median distance of the face',np.median(d[vis&~scalp])/k*100,'mm',time.time()-t0)
if 'geo' in sys.argv: sys.exit()
# ── paint
U=Z['NU']; pu=np.concatenate([U[TU].reshape(-1,2)*TX,np.zeros((len(T)*3,1))],1); pu[:,1]=TX-pu[:,1]; ut,ub_,_=raster(pu,np.arange(len(T)*3).reshape(-1,3),(TX,TX)); um=ut>=0; fr,bb=ut[um],ub_[um][...,None]; print('texture used',um.mean())
pos=(X[T[fr]]*bb).sum(1); nor=(nn[T[fr]]*bb).sum(1); nor/=np.linalg.norm(nor,axis=1,keepdims=True)
Lx=(X[T[lt]]*lb[...,None]).sum(1); Kx=np.r_[Lx[ok],(X[LV[:,0]]+X[LV[:,1]])/2]; Kp=np.r_[Lp[ok,:2],(Lp[UPL,:2]+Lp[LOL,:2])/2]; A2=np.c_[Kx,np.ones(len(Kx))]; C,_,_,_=np.linalg.lstsq(A2,Kp,rcond=None); res=Kp-A2@C; print('camera residual px',np.linalg.norm(res,axis=1).mean())
sel=np.flatnonzero(ok)[::1]; rb=RBFInterpolator(Kx,res,smoothing=1e-4,kernel='thin_plate_spline',neighbors=60); far=np.min(np.linalg.norm(X[:,None]-Lx[None,ok][:, ::4],axis=2),1); dv=rb(X)*np.exp(-(far/.05)**2)[:,None]
puv=np.c_[pos,np.ones(len(pos))]@C+(dv[T[fr]]*bb).sum(1); pc=tap(photo,np.stack([puv[:,0]/photo.shape[1],puv[:,1]/photo.shape[0]],1))
vz=(X@np.array([0,0,1])); vp=pr(X); _,_,zf=raster(vp,T,(R,R)); pp=np.stack([(pos[:,0]-c[0])*s+R/2,R/2-(pos[:,1]-c[1])*s],1); g=np.clip(pp.astype(int),0,R-1); seen=pos[:,2]>zf[g[:,1],g[:,0]]-.012; cover=np.clip((zb[g[:,1],g[:,0]]-pos[:,2])/k*100-3,0,9)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
grey=1-sm(.03,.07,photo.max(-1)-photo.min(-1)); bg=nd.gaussian_filter(nd.binary_dilation(nd.binary_opening((grey>.5)&(photo.mean(-1)>.6),iterations=3),iterations=9).astype('f4'),3)[...,None]
notbg=1-tap(np.repeat(bg,3,2),np.stack([puv[:,0]/photo.shape[1],puv[:,1]/photo.shape[0]],1))[:,0]; wp=sm(.1,.4,nor[:,2])*np.maximum(seen,(np.abs((pos-tr)@Rm[:,0])/k/fh<.42)&(((pos-tr)@Rm[:,1]/k-e152[1])/fh<.9))*sm(.6,.95,notbg); wp0=wp.copy(); gp=(pos-tr)@Rm/k; onface=((gp[:,1]-e152[1])/fh<.86)&(np.abs(gp[:,0])/fh<.44); wp=wp*np.where(onface,1,1-sm(0,4,cover))
dbg=np.zeros((TX,TX,3),'f4'); dbg[um]=np.stack([wp,seen,notbg],1); save(dbg[::4,::4],S+f'gen/{name}_dbg.png')
# the scan from outside, for what the camera did not see
dirs=nor.tolist(); hit=np.zeros((len(pos),3),'f4'); hv=np.zeros(len(pos),bool); idx=np.flatnonzero(wp<.98); sub=pos+nor*.03
def one(i):
    r=B.ray_cast(sub[i].tolist(),(-nor[i]).tolist(),.06); return r if r[0] is not None else B.find_nearest(pos[i].tolist())
hp=np.empty((len(idx),3)); hf=np.empty(len(idx),int)
for a,i in enumerate(idx): r=one(i); hp[a]=r[0]; hf[a]=r[2]
bs=bary(hp,sv[st[hf,0]],sv[st[hf,1]],sv[st[hf,2]]); sc_=tap(sim,(suv[hf]*bs[...,None]).sum(1)); allc=pc.copy(); 
ov=(wp[idx]>.4)&(sc_.mean(1)>.15); gain=np.median(pc[idx][ov],0)/np.maximum(np.median(sc_[ov],0),.02); print('scan gain',gain,time.time()-t0); gain=np.clip(gain,.6,1.7)
tex=np.zeros((TX,TX,3),'f4'); tex2=np.zeros((TX,TX,3),'f4'); W2=np.zeros((TX,TX),'f4'); fullc=pc.copy(); fullc[idx]=sc_*gain; tex2[um]=fullc; W2[um]=wp; tex[um]=pc
# cracks in the scan texture: anything much darker than its neighbourhood is replaced by it
med=np.stack([nd.median_filter(tex2[::2,::2,i],size=21) for i in range(3)],-1).repeat(2,0).repeat(2,1); crack=(tex2.mean(-1)<med.mean(-1)*.72)&um; crack=nd.binary_dilation(crack,iterations=3); tex2[crack]=med[crack]; tex2=np.stack([nd.gaussian_filter(tex2[...,i],1.2) for i in range(3)],-1)
W2s=nd.gaussian_filter(W2,6)*np.minimum(1,W2*3); out=tex2*(1-W2s[...,None])+tex*W2s[...,None]
# ears that the scan hides under hair get skin, and so do the inner sides of the lids
skin=np.median(out[um][(wp>.9)&(nor[:,2]>.8)],0); fe=(ears[T[fr]].astype('f4')*bb[...,0]).sum(1); im_=out[um]; dk=fe*(1-sm(.45,.75,im_.mean(1)/skin.mean())); im_=im_*(1-dk[:,None])+skin*.9*dk[:,None]; lid=np.isin(cc[fr],isl[3:]); im_[lid]=skin*[.88,.74,.7]; out[um]=im_
# under the hair: its own colour, taken from just above the forehead
ov=[127,162,21,54,103,67,109,10,338,297,332,284,251,389,356]; oc=Lp[168,:2]; ph_h,ph_w=photo.shape[:2]; ck=np.median(np.concatenate([photo[int(Lp[i,1])-20:int(Lp[i,1])+20,int(Lp[i,0])-20:int(Lp[i,0])+20].reshape(-1,3) for i in (50,280,151)]),0); pa=[]
for i in ov:
    for q_ in np.linspace(1.03,1.3,40):
        x_,y_=oc+(Lp[i,:2]-oc)*q_; 
        for dx in range(-6,7,3): 
            xx,yy_=int(x_+dx),int(y_)
            if 0<=xx<ph_w and 0<=yy_<ph_h and bg[yy_,xx,0]<.1: pa.append(photo[yy_,xx])
pa=np.array(pa); dk_=np.linalg.norm(pa/np.maximum(pa.mean(1,keepdims=True),.03)-ck/ck.mean(),axis=1)*.5+np.linalg.norm(pa-ck,axis=1); hairc=np.median(pa[dk_>np.percentile(dk_,55)],0); print('hair colour',hairc)
sw=np.zeros((TX,TX),'f4'); sw[um]=(scalp[T[fr]].astype('f4')*bb[...,0]).sum(1)*(1-np.maximum(wp0,sm(.0,.2,nor[:,2])*seen*sm(.6,.95,notbg))); sw=np.clip(nd.gaussian_filter(sw,8)*1.5,0,1)[...,None]; out=out*(1-sw)+hairc*sw
# the inside of the mouth, the nostrils and the eye sockets were never photographed
sk=np.array(Image.open(A+f'textures/skin_middleage_caucasian_{sex}.jpg').convert('RGB')).astype('f4')[::-1]/255; ins=np.zeros((TX,TX),'f4'); ins[um]=cc[fr]==isl[1]; mhc=np.zeros((TX,TX,3),'f4'); mhc[um]=tap(sk,(UV[TU[fr]]*bb).sum(1)); ins=np.clip(nd.gaussian_filter(ins,2)*1.6-.3,0,1)[...,None]; out=out*(1-ins)+mhc*ins*.8
i_=nd.distance_transform_edt(~um,return_distances=False,return_indices=True); out=out[i_[0],i_[1]]
save(out,S+f'gen/{name}_skin.png'); 
import pickle; pickle.dump({k_:v_ for k_,v_ in list(globals().items()) if isinstance(v_,(np.ndarray,float,int,str,np.floating,np.integer)) and not k_.startswith('__') and (not isinstance(v_,np.ndarray) or v_.nbytes<3e8) and k_ in set(__import__('re').findall(r'\b[A-Za-z_]\w*\b',open(S+'lib/hair.py').read()))},open(S+f'gen/{name}_st.pkl','wb')); print('done',time.time()-t0)
