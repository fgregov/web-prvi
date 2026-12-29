import re
# body.py name [yaw180] [skirt] : clothed body from a scan → light mesh in the game's rest pose, weights, textures
from com import *; from bake import *; from scipy.spatial import cKDTree; import time, scipy.sparse as sp
name=sys.argv[1]; opt=sys.argv[2:]; skirt='skirt' in opt; TX=2048; t0=time.time(); H=float(next((o[1:] for o in opt if o[0]=='h'),1.79)); NT=int(next((o[1:] for o in opt if o[0]=='n'),11500))
reset(); sv,st,suv,sim,srm,_=scan(S+f'gen/{name}_body.glb'); sv=sv.astype('f8')
if 'back' in opt: sv=sv*[-1,1,-1]
k=H/(sv[:,1].max()-sv[:,1].min()); sv=(sv-[ (sv[:,0].max()+sv[:,0].min())/2,sv[:,1].min(),0])*k; tz=np.median(sv[(sv[:,1]>1.0)&(sv[:,1]<1.4)&(np.abs(sv[:,0])<.1)][:,2]); zc=(lambda q:(q.min()+q.max())/2)(sv[(np.abs(sv[:,1]-1.25)<.03)&(np.abs(sv[:,0])<.12)][:,2]); sv[:,2]-=zc
sn=normals(sv,st); RV,RF=remesh(sv,st,.0055,False,int(next((o[1:] for o in opt if o[0]=='g'),2))); B=bvh(sv,st); q,fi,d,qn=nearest(B,RV); ok=d<.011; RV[ok]=RV[ok]*.2+(q[ok]+normals(RV,RF)[ok]*.0022)*.8; print('closed',len(RF),time.time()-t0)
from PIL import Image; import scipy.ndimage as nd
ph=np.asarray(Image.open(S+f'gen/{name}_body.png').convert('RGB'),'f4')/255; bg=np.median(ph[:40].reshape(-1,3),0); lab_=np.abs(nd.gaussian_filter(ph,(2,2,0))-nd.gaussian_filter(ph,(60,60,0))*0-bg).max(2)>.13; l_,nl=nd.label(nd.binary_closing(lab_,iterations=3)); big=np.argmax(np.bincount(l_.ravel())[1:])+1; ys_,xs_=np.nonzero(l_==big); hh=ys_.max()-ys_.min(); cxp=np.median(xs_[ys_<ys_.min()+hh*.12]); kk=hh/H; cxs=np.median(RV[RV[:,1]>H*.9][:,0])
fc=sv[st]; fn_=np.cross(fc[:,1]-fc[:,0],fc[:,2]-fc[:,0]); fn_/=np.linalg.norm(fn_,axis=1,keepdims=True)+1e-12; c_=fc.mean(1); fr=(fn_[:,2]>.55)&(c_[:,1]<1.62); ia=np.flatnonzero(fr); ia=np.random.default_rng(1).choice(ia,min(30000,len(ia)),replace=False)
vis=np.array([B.ray_cast((p+n_*.004).tolist(),(0,0,1))[0] is None for p,n_ in zip(c_[ia],fn_[ia])]); ia=ia[vis]; px=np.stack([cxp+(c_[ia,0]-cxs)*kk,ys_.max()-c_[ia,1]*kk],1); inb=(px[:,0]>2)&(px[:,0]<ph.shape[1]-3)&(px[:,1]>2)&(px[:,1]<ph.shape[0]-3); ia=ia[inb]; px=px[inb]; pb=nd.uniform_filter(ph,(7,7,1)); pc=pb[px[:,1].astype(int),px[:,0].astype(int)]; on_=(l_==big)[px[:,1].astype(int),px[:,0].astype(int)]; ia=ia[on_]; pc=pc[on_]; sc_=np.mean([tap(sim,suv[ia]@np.eye(2))[:,j] for j in range(3)],0)
g_=np.stack(np.meshgrid(*[np.linspace(0,1,17)]*3,indexing='ij'),-1).reshape(-1,3); tr_=cKDTree(sc_**.5); d_,i_=tr_.query(g_**.5,k=min(500,len(ia))); w_=np.exp(-(d_/(np.maximum(d_[:,60:61],.05)))**2)
gm=np.log((pc[i_]+.02)/(sc_[i_]+.02)); o_=np.argsort(gm,1); lut=np.stack([np.array([gm[a,o_[a,:,c],c][np.searchsorted(np.cumsum(w_[a,o_[a,:,c]]),w_[a].sum()*.5)] for a in range(len(g_))]) for c in range(3)],-1).reshape(17,17,17,3)
def grade(im): x=np.clip(im,0,1).reshape(-1,3)*16; return np.clip((im.reshape(-1,3)+.02)*np.exp(np.stack([nd.map_coordinates(lut[...,c],x.T,order=1) for c in range(3)],-1))-.02,0,1).reshape(im.shape).astype('f4')
print('photo colours',sc_.mean(0).round(3),pc.mean(0).round(3),time.time()-t0); sim=grade(sim)
# ── joints of the scan's stance
J={}
for i,e in enumerate((1,-1)):
    P=RV[(RV[:,0]*e>.24)&(RV[:,1]>(.74 if skirt else .55))]; D=np.array([e*.72,-.69,0]); tip=P[np.argmax(P@D)]; A0=np.array([e*.17,1.455,0.]); ax=[]
    for t in np.linspace(.18,.95,24):
        c=A0+(tip-A0)*t; dd=(tip-A0)/np.linalg.norm(tip-A0); m=(np.abs((RV-c)@dd)<.012)&(np.linalg.norm(RV-c,axis=1)<.095); ax.append(RV[m].mean(0) if m.sum()>5 else c)
    ax=np.array(ax); g=lambda t:np.array([np.interp(t,np.linspace(.18,.95,24),ax[:,j]) for j in range(3)])
    J[f'sh{i}']=np.array([e*.178,1.452,ax[0][2]*.6]); J[f'el{i}']=g(.41); J[f'wr{i}']=g(.735); J[f'tip{i}']=tip; r=np.linalg.norm(RV-J[f'wr{i}'],axis=1); 
    def leg(y,x): m=(np.abs(RV[:,1]-y)<.015)&(RV[:,0]*e>.01)&(RV[:,0]*e<.26); p=RV[m]; return np.array([(p[:,0].min()+p[:,0].max())/2,y,(p[:,2].min()+p[:,2].max())/2]) if len(p)>8 and not (skirt and y>.2) else np.array([e*x,y,0.])
    J[f'th{i}']=np.array([e*.095,.92,0.]); J[f'kn{i}']=leg(.5,.1); J[f'an{i}']=leg(.1,.1); J[f'an{i}'][2]=min(J[f'an{i}'][2],.0)
    print('side',i,{a[:2]:J[a].round(3).tolist() for a in (f'sh{i}',f'el{i}',f'wr{i}',f'tip{i}',f'kn{i}',f'an{i}')})
REST={'sh':[.198,1.435,-.008],'el':[.202,1.175,-.008],'wr':[.202,.915,-.005],'tip':[.202,.74,.004],'th':[.095,.92,0],'kn':[.095,.5,0],'an':[.095,.09,-.01]}
bones=[('hips',(0,.86,0),(0,1.06,0)),('chest',(0,1.09,0),(0,1.44,0)),('head',(0,1.5,0),(0,1.74,0))]
for i in (0,1): bones+=[(f'ua{i}',J[f'sh{i}'],J[f'el{i}']),(f'fa{i}',J[f'el{i}'],J[f'wr{i}']),(f'hd{i}',J[f'wr{i}'],J[f'tip{i}']),(f'th{i}',J[f'th{i}'],J[f'kn{i}']),(f'sh{i}',J[f'kn{i}'],J[f'an{i}']),(f'ft{i}',J[f'an{i}'],J[f'an{i}']+np.array([0,-.06,.13]))]
# ── heat weights on a coarse closed shape
CV,CF=decimate(RV,RF,None,16000); BN=[b_[0] for b_ in bones]; import scipy.sparse.linalg as sl
# bone heat, solved here: every vertex is warmed by the nearest bone it can see, and heat flows along the surface
CB=bvh(CV,CF); CN_=normals(CV,CF); DD=np.zeros((len(CV),len(BN)))
for j,(n,a,b) in enumerate(bones): a=np.array(a,float); b=np.array(b,float); q=np.clip(((CV-a)@(b-a))/((b-a)@(b-a)),0,1); C_=a+q[:,None]*(b-a); DD[:,j]=np.linalg.norm(CV-C_,axis=1)*(1+.6*((CN_*(CV-C_)).sum(1)<0))*(1.25 if n[:2] in('ua','fa') else 1)
near_=DD.argmin(1); dm=DD.min(1); E=np.vstack([CF[:,[0,1]],CF[:,[1,2]],CF[:,[2,0]]]); cot=[]
for a,b,c in ((0,1,2),(1,2,0),(2,0,1)): u=CV[CF[:,a]]-CV[CF[:,c]]; w=CV[CF[:,b]]-CV[CF[:,c]]; cot.append(np.clip((u*w).sum(1)/np.maximum(np.linalg.norm(np.cross(u,w),axis=1),1e-9),.05,8)*.5)
cot=np.concatenate(cot); nV=len(CV); A=sp.coo_matrix((np.r_[cot,cot],(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(nV,nV)).tocsr(); ar=np.zeros(nV); ta=np.linalg.norm(np.cross(CV[CF[:,1]]-CV[CF[:,0]],CV[CF[:,2]]-CV[CF[:,0]]),axis=1)/6
for j in range(3): np.add.at(ar,CF[:,j],ta)
Hh=1/np.maximum(dm,.02)**2*ar; Q=sp.diags(np.asarray(A.sum(1)).ravel()+Hh+1e-9)-A; lu=sl.splu(Q.tocsc()); P_=np.zeros((nV,len(BN))); P_[np.arange(nV),near_]=Hh; W=np.clip(lu.solve(P_),0,None); print('weights',W.sum(1).min().round(3),time.time()-t0)
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
# ── light mesh: without head and hands
side=(RV[:,0]<0).astype(int); wt=np.zeros(len(RV))
for i in (0,1): dd=J[f'tip{i}']-J[f'wr{i}']; dd/=np.linalg.norm(dd); m=side==i; near=(np.linalg.norm(RV-J[f'wr{i}'],axis=1)<.3)&(RV[:,1]<1.25)&(np.abs(RV[:,0])>.2); wt[m&near]=((RV-J[f'wr{i}'])@dd)[m&near]
_,fi,_,_=nearest(B,RV[RV[:,1]>1.36]); top=np.flatnonzero(RV[:,1]>1.36); col=tap(sim,suv[fi].mean(1)); fz=c_[:,2]; fa=(np.abs(c_[:,1]-1.63)<.03)&(np.abs(c_[:,0]-cxs)<.035)&(fn_[:,2]>.4)&(fz>np.percentile(fz[np.abs(c_[:,1]-1.63)<.03],80)); fcol=np.median(tap(sim,suv[fa].mean(1)),0); st_=lambda c:(c[...,0]-c[...,2])/np.maximum(c[...,0],.02); isskin=(st_(col)>.75*st_(fcol))&(np.abs(col[:,1]/np.maximum(col[:,0],.02)-fcol[1]/fcol[0])<.13)&(col.mean(1)>fcol.mean()*.4); print('face colour',fcol.round(2),fa.sum()); yc=float(next((o_[1:] for o_ in opt if o_[0]=='c'),1.525)); nzc=J['sh0'][2]*0
RW=W[cKDTree(CV).query(RV)[1]]; hw=RW[:,BN.index('hd0')]+RW[:,BN.index('hd1')]; kill=(wt>.012)&(hw>.3)&(wt<.3); rr=np.hypot(RV[top,0],RV[top,2]-.0); kill[top]|=(RV[top,1]>1.545) if 'bare' in opt else (RV[top,1]>yc+.04)|((RV[top,1]>yc-.03)&((isskin&(rr<(.12 if 'bare' in opt else .078)))|(rr<.045)))
fo=[float(o[1:]) for o in opt if re.match(r'k[\d.]+$',o)]; kill|=(RV[:,1]>fo[0])&(RV[:,2]>.0) if fo else False
keep=~kill[RF].any(1); u_,iv=np.unique(RF[keep],return_inverse=True); LV,LF=RV[u_],iv.reshape(-1,3); co=components(LF,len(LV)); cn=np.bincount(co[LF[:,0]]); LF=LF[cn[co[LF[:,0]]]>400]; LV,LF=decimate(LV,LF,None,64000)
# walls inside the clothes that nobody can see
VB=bvh(LV,LF); fc3=LV[LF].mean(1); fn3=np.cross(LV[LF[:,1]]-LV[LF[:,0]],LV[LF[:,2]]-LV[LF[:,0]]); fn3/=np.linalg.norm(fn3,axis=1,keepdims=True)+1e-12; rg=np.random.default_rng(3); dr=rg.normal(size=(14,3)); dr/=np.linalg.norm(dr,axis=1,keepdims=True); dr=dr[dr[:,1]>-.75]; see=np.zeros(len(LF),bool)
for i in range(len(LF)):
    p0=fc3[i]+fn3[i]*.002; pl=p0.tolist(); dn=dr@fn3[i]
    if VB.ray_cast(pl,fn3[i].tolist())[0] is None: see[i]=True; continue
    for j in np.flatnonzero(np.abs(dn)>.2):
        if VB.ray_cast(pl,(dr[j]*np.sign(dn[j])).tolist())[0] is None: see[i]=True; break
e3=np.concatenate([LF[:,[0,1]],LF[:,[1,2]],LF[:,[2,0]]]); vs=np.zeros(len(LV)); vc=np.zeros(len(LV)); [np.add.at(vs,LF[:,j],see) for j in range(3)]; [np.add.at(vc,LF[:,j],1) for j in range(3)]; vs/=np.maximum(vc,1); A3=sp.coo_matrix((np.ones(len(e3)*2),(np.r_[e3[:,0],e3[:,1]],np.r_[e3[:,1],e3[:,0]])),(len(LV),)*2).tocsr(); d3=np.maximum(np.asarray(A3.sum(1)).ravel(),1)
for _ in range(3): vs=.4*vs+.6*np.asarray(A3@vs).ravel()/d3
LF=LF[vs[LF].max(1)>(.15 if 'cull' in opt else -1)]; print('unseen',(~see).sum(),'left',len(LF),time.time()-t0); co=components(LF,len(LV)); cn=np.bincount(co[LF[:,0]]); LF=LF[cn[co[LF[:,0]]]>250]; u4,iv=np.unique(LF,return_inverse=True); LV=LV[u4]; LF=iv.reshape(-1,3); LV,LF=decimate(LV,LF,None,NT); uu,iv=np.unique(LF,return_inverse=True); LV,LF=LV[uu],iv.reshape(-1,3); print('light',len(LV),len(LF))
U=unwrap(LV,LF,60,.0025); C,G,R,M=bake(LV,LF,U,sv,st,suv,sim,srm,TX,B,sn); print('baked, used',M.mean(),time.time()-t0)
dW,iW=cKDTree(CV).query(LV,k=4); w=1/(dW+1e-4); w/=w.sum(1,keepdims=True); LW=(W[iW]*w[...,None]).sum(1)
# ── to the rest pose
def rot(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
out=np.zeros_like(LV); 
for j,(n,a,b) in enumerate(bones):
    a=np.array(a,float); b=np.array(b,float)
    if n in ('hips','chest','head'): X=LV
    else:
        i=int(n[-1]); s_=np.array([1-2*i,1,1]); key={'ua':('sh','el'),'fa':('el','wr'),'hd':('wr','tip'),'th':('th','kn'),'sh':('kn','an')}.get(n[:-1])
        if key: A2,B2=np.array(REST[key[0]])*s_,np.array(REST[key[1]])*s_; dr=(b-a)/np.linalg.norm(b-a); q=LV-a; al=q@dr; q=q+np.outer(al,dr)*(np.linalg.norm(B2-A2)/np.linalg.norm(b-a)-1); X=q@rot(b-a,B2-A2).T+A2
        else: X=LV-a+np.array(REST['an'])*s_
    out+=X*LW[:,j:j+1]
np.savez(S+f'gen/{name}_b.npz',V=out,VA=LV,F=LF,U=U,W=LW,BN=BN); save(C,S+f'gen/{name}_bc.png'); save(G,S+f'gen/{name}_bn.png'); save(np.repeat(R[...,None],3,2),S+f'gen/{name}_br.png'); print('done',time.time()-t0)
