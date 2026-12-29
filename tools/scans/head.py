# head.py name sex eye : assembles a fitted head: skin, eyes, lashes, teeth, tongue, hair, hands, expressions; two levels of detail, in the game's space
from com import *; from bake import *; from mh import *; from PIL import Image; import time, scipy.ndimage as nd
from scipy.spatial import cKDTree
name,sex,eyec=sys.argv[1:4]; t0=time.time(); reset(); m=MH(); Z=np.load(S+f'gen/tmpl_{sex}.npz'); FT=np.load(S+f'gen/{name}_fit.npz'); used=Z['used']; P0=Z['P'].astype('f8'); k,Rm,tr=FT['k'],FT['Rm'],FT['tr']; D=lambda p:(p-tr)@Rm/k
X=D(FT['X']); T=FT['T']; TU=FT['TU']; U=FT['U']; L=D(FT['L']); 
# folds at the corners of the mouth are ironed out: there the fit follows its surroundings
import scipy.sparse as sp
_e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); _A=sp.coo_matrix((np.ones(len(_e)),(_e[:,0],_e[:,1])),(len(X),)*2).tocsr(); _A=((_A+_A.T)>0).astype(float); _d=np.maximum(np.asarray(_A.sum(1)).ravel(),1); disp=X-P0[used]; wm=np.zeros(len(X))
for i_ in (61,291): wm=np.maximum(wm,np.exp(-(np.linalg.norm(X-L[i_],axis=1)/.13)**2))
for _ in range(40): disp=disp*(1-wm[:,None])+(_A@disp/_d[:,None])*wm[:,None]
print('mouth corners moved',np.linalg.norm(disp-(X-P0[used]),axis=1).max()); X=P0[used]+disp; G=P0.copy(); G[used]=X; TX=2048; sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
AT=A+'textures/'; tile={'eye':(.757,.868,.13,.13),'lash':(.89,.868,.103,.13),'teeth':(.757,.75,.115,.115),'tongue':(.875,.75,.118,.115),'hand':(.757,.56,.236,.187)}
EYE=[[33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],[263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]]
# ── eyeballs that touch the lids from behind
eyes=[]
for e in EYE:
    p=L[e]; r=.122; c=p.mean(0)-[0,0,.09]
    for _ in range(60): d=p-c; n=np.linalg.norm(d,axis=1); c=c+((n-(r+.004))[:,None]*d/n[:,None]).mean(0)*.7*[.5,.5,1]
    c[0]=c[0]*.6+(p[:,0].min()+p[:,0].max())/2*.4; c[1]=(p[[4],1]+p[[12],1])[0]/2+.004; eyes.append(c)
eyes=np.array(eyes); ez=eyes[:,2].mean(); eyes[:,2]=eyes[:,2]*.3+ez*.7; mid=eyes.mean(0); OFF=np.array([0,1.675,.0445])-np.array([mid[0],mid[1],mid[2]])*.1; W=lambda p:p*.1+OFF; print('eyes',eyes.round(3).tolist())
# lids and lashes keep outside of the eyeball
def clear(V,g=.0035):
    V=V.copy()
    for c in eyes: d=V-c; n=np.linalg.norm(d,axis=1); q=(n<.122+g)&(d[:,2]>.02); V[q]=c+d[q]/n[q,None]*(.122+g)
    return V
im0=np.array(Image.open(S+f'gen/{name}_skin.png').convert('RGB')).astype('f4')/255
parts=[] # each: name, V(template), T, cuv(ntri,3,2), kind(0 skin 1 hair 2 card), color(n,3), deltas(M,n,3) or None, weightfn
MO=['jaw','up','lo','wide','pucker','press','smile','brow','frown','squint','blink']
u_='expression/units/caucasian/'; REC={'jaw':[('mouth-open',.9)],'up':[('mouth-elevation',.75),('mouth-parling',.3)],'lo':[('mouth-depression',.8)],'wide':[('mouth-retraction',.8)],'pucker':[('mouth-pursing',.65),('mouth-protusion',.15)],'press':[('mouth-compression',.6)],'smile':[('mouth-corner-puller',.75)],'brow':[('eyebrows-left-up',1),('eyebrows-right-up',1),('eyebrows-left-inner-up',.3),('eyebrows-right-inner-up',.3)],'frown':[('eyebrows-left-down',1),('eyebrows-right-down',1)],'squint':[('eye-left-slit',.8),('eye-right-slit',.8)],'blink':[('eye-left-closure',1),('eye-right-closure',1)]}
base=P0; full=np.zeros((len(MO),len(P0),3))
for i,n in enumerate(MO):
    for t_,w in REC[n]:
        ix,d=m.target(u_+t_); fx=1.
        if n=='blink': # as far as this person's lids are open
            e=0 if (P0[ix,0].mean()*L[EYE[0]].mean(0)[0]>0) else 1; q=L[EYE[e]]; gap=q[12,1]-q[4,1]; b=P0[Z['T'][Z['lt'][EYE[e]]]]; b=(b*Z['lb'][EYE[e]][...,None]).sum(1); g0=b[12,1]-b[4,1]; fx=np.clip(gap/max(g0,.02),.5,1.8)*1.04
        np.add.at(full[i],ix,d*w*fx)
# brows drag the forehead with them: the targets are narrow, so they are widened
def morph(V0,idx,V=None): return full[:,idx]
sk=used; dl=full[:,sk]
outer=FT['outer']; isl=Z['UV']; Xc=X.copy(); front=(X[:,2]>eyes[:,2].mean()-.02)&outer
# the inside of the lips never comes forward through them
mi=np.zeros(len(X),bool); ec=np.concatenate([TU[:,[0,1]],TU[:,[1,2]]]); import scipy.sparse.csgraph as cg; cc_=cg.connected_components(sp.coo_matrix((np.ones(len(ec)),(ec[:,0],ec[:,1])),(len(Z['UV']),)*2),False)[1][TU[:,0]]; mi[np.unique(T[cc_==np.unique(cc_)[1]])]=True; hop=np.where(mi&~outer,99,0).astype(float)
for q_ in range(1,7): r_=np.asarray(_A@(hop<q_).astype(float)).ravel()>0; hop[(hop==99)&r_]=q_
hw=np.clip((hop-0)/5,0,1); mc=L[[13,14]].mean(0); Xc[:,0]=mc[0]+(Xc[:,0]-mc[0])*(1-.35*hw); Xc[:,2]-=.16*hw
nl=np.exp(-(np.abs(X[:,0]-L[13,0])/.36)**4)*np.exp(-(np.abs(X[:,1]-L[13,1])/.16)**4)*(X[:,2]>L[13,2]-.25); Xc[~outer]-=np.array([0,0,.03])*nl[~outer][:,None]
# the hidden inner side of the lids stays behind the eyeball's surface
def inner(V):
    V=V.copy()
    for c in eyes: d=V-c; n=np.linalg.norm(d,axis=1); q=(~outer)&(n<.17)&(n>.112)&(d[:,2]>-.02); V[q]=c+d[q]/n[q,None]*.112
    return V
Xc[front]=clear(X[front]); Xc=inner(Xc)
for i in range(len(MO)):
    q=Xc+dl[i]; q2=q.copy(); q2[front]=clear(q[front]); q2=inner(q2); mv=np.linalg.norm(dl[i],axis=1)>1e-3; dl[i][mv]=(q2-Xc)[mv]
colr=np.ones((len(X),3)); keep=(W(Xc)[T][:,:,1].max(1)>1.408); T1=T[keep]; U1=U[TU[keep]]
# the neck goes on down into the collar
cut_=W(Xc)[T1][:,:,1].min(1)<1.545; T1=T1[~cut_]; U1=U1[~cut_]; ko=components(T1,len(Xc)); cn_=np.bincount(ko[T1[:,0]]); kk=cn_[ko[T1[:,0]]]>60; T1=T1[kk]; U1=U1[kk]
ee=np.concatenate([T1[:,[0,1]],T1[:,[1,2]],T1[:,[2,0]]]); es=np.sort(ee,1); _,iv,cn=np.unique(es,axis=0,return_inverse=True,return_counts=True); bd=(cn[iv.ravel()]==1)&(W(Xc)[ee][:,:,1].max(1)<1.6); be=ee[bd]
rv=np.unique(be); RU=np.zeros((len(Xc),2)); RU[T1.ravel()]=U1.reshape(-1,2); RU=RU[rv]; g=W(Xc[rv]); cx=np.array([(g[:,0].min()+g[:,0].max())/2,0,(g[:,2].min()+g[:,2].max())/2]); an=np.arctan2(g[:,0]-cx[0],g[:,2]-cx[2]); rd=np.hypot(g[:,0]-cx[0],g[:,2]-cx[2]); base_=len(Xc); nr=len(rv); mpn={int(v):i for i,v in enumerate(rv)}; lows=[]; sr=[np.median(rd[np.abs(np.angle(np.exp(1j*(an-a_))))<.5]) for a_ in an]; sr=np.array(sr)
rows=[(None,1.),(1.525,1.0),(1.49,1.0),(1.42,1.05)]
for y_,f_ in rows: r_=rd if y_ is None else np.minimum(sr*f_,.066 if sex=='male' else .058); lows.append((np.stack([cx[0]+np.sin(an)*r_,g[:,1] if y_ is None else np.full(nr,y_),cx[2]+np.cos(an)*r_-(0 if y_ is None else (1.545-y_)*.12)],1)-OFF)/.1)
x0_,y0_,w0_,h0_=.765,.42,.22,.12; print('neck ring',nr)
nt=[];nu=[]; idx=lambda v,l:base_+l*nr+mpn[int(v)]; uvp=lambda v,l:(x0_+abs(an[mpn[int(v)]])/math.pi*w0_,y0_+h0_-(0,.02,.05,.115)[l])
for a_,b_ in be:
    for l_ in range(1,len(rows)): p0,p1,p2,p3=idx(a_,l_-1),idx(b_,l_-1),idx(b_,l_),idx(a_,l_); q0,q1,q2,q3=uvp(a_,l_-1),uvp(b_,l_-1),uvp(b_,l_),uvp(a_,l_); nt+=[[p1,p0,p3],[p1,p3,p2]]; nu+=[[q1,q0,q3],[q1,q3,q2]]
Xc=np.concatenate([Xc]+lows); T1=np.concatenate([T1,np.array(nt)]); U1=np.concatenate([U1,np.array(nu)]); dl=np.concatenate([dl,np.zeros((len(MO),len(rows)*nr,3))],1); colr=np.ones((len(Xc),3))
parts.append(['skin',Xc,T1,U1,0,colr,dl])
# eyeball
th=np.r_[0,np.radians([7,14,21,27,33,42,54,68,80])]; ns=20; ev,eu,et=[],[],[]
for s_ in range(2):
    o=len(ev)
    for a in th:
        for j in range(ns): f=j/ns*2*np.pi; r=.122+.007*max(0,1-(a/.56)**2); ev.append(eyes[s_]+r*np.array([math.sin(a)*math.cos(f),math.sin(a)*math.sin(f),math.cos(a)])); q=min(a/np.radians(76),1)*.49; eu.append((.5+q*math.cos(f),.5+q*math.sin(f)))
    for i in range(len(th)-1):
        for j in range(ns): a_=o+i*ns+j; b_=o+i*ns+(j+1)%ns; et+=([[a_,a_+ns,b_+ns]] if i==0 else [[a_,a_+ns,b_+ns],[a_,b_+ns,b_]])
x0,y0,w,h=tile['eye']; eu=np.array(eu)*[w,h]+[x0,y0]; et=np.array(et); parts.append(['eye',np.array(ev),et,eu[et],0,np.ones((len(ev),3)),None])
def tiled(p,uvv,tl): x0,y0,w,h=tile[tl]; return np.clip(uvv,0,1)*[w-.004,h-.004]+[x0+.002,y0+.002]
def tri(a): f=a['faceVerts'].reshape(-1,4).astype(int); u=a['faceUVs'].reshape(-1,4).astype(int); return np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]]),np.concatenate([u[:,[0,1,2]],u[:,[0,2,3]]])
def prox(n,tl,target,shift=0):
    pm,pa=proxy(n); V=fitproxy(pm,pa,G); t,u=tri(pa); uv=tiled(None,pa['uvs'].reshape(-1,2),tl)[u]; dd=np.stack([fitproxy(pm,pa,G+full[i])-V for i in range(len(MO))]); return V,t,uv,dd
V,t,uv,dd=prox('eyelashes_eyelashes02' if sex=='female' else 'eyelashes_eyelashes01','lash',0); V=clear(V,.006)
if sex=='female':
    for c_ in eyes: d_=V-c_; n_=np.linalg.norm(d_,axis=1); q_=n_<.4; V[q_]=c_+d_[q_]/n_[q_,None]*(.128+(n_[q_]-.128)*.5)[:,None]
for i in range(len(MO)): dd[i]=clear(V+dd[i],.006)-V
lowl=np.array([V[x].mean(0)[1] for x in t])<np.array([eyes[int(V[x].mean(0)[0]>0)][1] for x in t])
if sex=='male': t=t[~lowl]; uv=uv[~lowl]
parts.append(['lash',V,t,uv,0,np.ones((len(V),3)),dd])
def dec(V,t,uv,n,dd=None):
    """fewer triangles; corner uvs survive; deltas are looked up"""
    me=bpy.data.meshes.new('d'); me.from_pydata(V.tolist(),[],t.tolist()); l=me.uv_layers.new(); l.data.foreach_set('uv',uv.astype('f4').ravel()); o=bpy.data.objects.new('d',me); bpy.context.scene.collection.objects.link(o); md=o.modifiers.new('d','DECIMATE'); md.ratio=min(1,n/len(t)); md.use_collapse_triangulate=True; md.delimit={'UV'}
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); v=np.empty(len(e.vertices)*3,'f4'); e.vertices.foreach_get('co',v); v=v.reshape(-1,3).astype('f8'); F=np.empty(len(e.loop_triangles)*3,'i4'); e.loop_triangles.foreach_get('vertices',F); lo=np.empty(len(F),'i4'); e.loop_triangles.foreach_get('loops',lo); q=np.empty(len(e.loops)*2,'f4'); e.uv_layers[0].data.foreach_get('uv',q); q=q.reshape(-1,2)[lo].reshape(-1,3,2); F=F.reshape(-1,3); bpy.data.objects.remove(o)
    return v,F,q,(None if dd is None else dd[:,cKDTree(V).query(v)[1]])
V,t,uv,dd=prox('teeth_teeth_base','teeth',0); V=V-[0,0,.012]; v2,t2,u2,d2=dec(V,t,uv,900,dd); parts.append(['teeth',v2,t2,u2,0,np.ones((len(v2),3)),d2])
V,t,uv,dd=prox('tongue_tongue01','tongue',0); v2,t2,u2,d2=dec(V,t,uv,160,dd); parts.append(['tongue',v2,t2,u2,0,np.ones((len(v2),3)),d2])
nface=len(parts)
HV=D(FT['HV']); HF=FT['HF']; HU=FT['HU']; ht_=np.array(Image.open(S+f'gen/{name}_hair.png').convert('RGB')).astype('f4')[::-1]/255; hc_=tap(nd.uniform_filter(ht_,(9,9,1)),HU.mean(1)); cdp=lambda p,c_:np.linalg.norm(p/np.maximum(p.mean(-1,keepdims=True),.03)-c_/c_.mean(),axis=-1)*.5+np.linalg.norm(p-c_,axis=-1); sky=(cdp(hc_,FT['skin'])<cdp(hc_,FT['hair'])).astype(float); vs=np.zeros(len(HV)); vc=np.zeros(len(HV)); [np.add.at(vs,HF[:,j],sky) for j in range(3)]; [np.add.at(vc,HF[:,j],1) for j in range(3)]; vs/=np.maximum(vc,1); sk_t=vs[HF].mean(1); yt=W(HV)[HF].mean(1)[:,1]; dropv=(vs>.4)&(W(HV)[:,1]<1.6); HF0=HF; HF=HF[~((sk_t>.4)&(yt<1.6))]; HU=HU[~((sk_t>.4)&(yt<1.6))]; print('nape',len(HF0)-len(HF)); parts.append(['shell',HV,HF,HU,1,np.ones((len(HV),3)),None])
CV,CF,CU=D(FT['CV']),FT['CF'],FT['CU']; cq=dropv[cKDTree(HV).query(CV)[1]].reshape(-1,10).mean(1)>.25; cq=np.repeat(cq,8)[:len(CF)]; CF=CF[~cq]; parts.append(['cards',CV,CF,CU[CF],2,FT['CC'],None])
# ── the hand of the same body, laid along the arm: fingers down, palm to the leg, thumb forward
P=P0; F=m.a['faceVerts'].reshape(-1,4).astype(int); FU=m.a['faceUVs'].reshape(-1,4).astype(int); J=lambda n:P[m.meta['joints'][n]].mean(0); lh=lambda n:J(n+'.L____head'); lt_=lambda n:J(n+'.L____tail'); reg=m.a['regions']; pos=P[F].mean(1); wr=lh('wrist'); ax=lh('finger3-1')-wr; ax/=np.linalg.norm(ax)
sel=(pos[:,0]>0)&(reg[F]==6).all(1); F=F[sel]; FU=FU[sel]; ids,iv=np.unique(F,return_inverse=True); HVv=P[ids]; HT=iv.reshape(-1,4); HT=np.concatenate([HT[:,[0,1,2]],HT[:,[0,2,3]]]); HUu=UVm=m.a['uvs'].reshape(-1,2)[np.concatenate([FU[:,[0,1,2]],FU[:,[0,2,3]]])]
kn=lh('finger2-1')-lh('finger5-1'); fwd=kn-ax*(kn@ax); fwd/=np.linalg.norm(fwd); side=np.cross(fwd,-ax); # game: -y along ax, +z along fwd, x = y×z
B0=np.stack([np.cross(-ax,fwd),-ax,fwd]); hs=.1*(.95 if sex=='female' else 1.0); hand=lambda p:((p-wr)@B0.T)*hs+np.array([.202,.915,-.005]); hv=hand(HVv); print('hand tip',hv.min(0).round(3),hv.max(0).round(3))
# straighten the fingers a little: every joint chain turns towards straight down
FJ={}; names=['finger2','finger3','finger4','finger5','finger1']; HW=np.zeros((len(hv),11)); 
seg=[('wrist',hand(wr),hand(lh('finger3-1')))]; bw=[]
for f,n in enumerate(names):
    a,b,c,d=[hand(q) for q in (lh(n+'-1'),lh(n+'-2'),lh(n+'-3'),lt_(n+'-3'))]; FJ[f]=(a,b,c,d)
def sd(p,a,b): q=np.clip(((p-a)@(b-a))/((b-a)@(b-a)),0,1); return np.linalg.norm(p-(a+q[:,None]*(b-a)),axis=1),((p-a)@(b-a))/((b-a)@(b-a))
ds=[]; 
for f in range(5):
    a,b,c,d=FJ[f]; ds.append(np.minimum.reduce([sd(hv,a,b)[0],sd(hv,b,c)[0],sd(hv,c,d)[0]]))
ds=np.array(ds); own=ds.argmin(0)
for f in range(5):
    a,b,c,d=FJ[f]; q=own==f; s1=sd(hv,a,b)[1]; on=sm(-.12,.22,s1) if f<4 else sm(-.05,.45,s1); s2=((hv-b)@((b-a)/np.linalg.norm(b-a))+(hv-b)@((c-b)/np.linalg.norm(c-b)))/2; j1=sm(-.008,.008,s2); on=np.where(q&(ds[f]<.03),on,0); HW[:,1+f*2]=on*(1-j1); HW[:,2+f*2]=on*j1
HW[:,0]=1-HW[:,1:].sum(1); json.dump({str(f):[x.round(4).tolist() for x in FJ[f]] for f in FJ},open(S+f'gen/hand_{sex}.json','w'))
# picture of the hand: the skin of the head
fv=HUu[HUu[...,1].max(1)<.25]; su=fv.reshape(-1,2); lo,hi=su.min(0),su.max(0); HUu=np.clip(HUu,lo,hi); print('hand uv',lo,hi); x0,y0,w,h=tile['hand']; HUt=(HUu-lo)/(hi-lo)*[w-.004,h-.004]+[x0+.002,y0+.002]
im=np.array(Image.open(S+f'gen/{name}_skin.png').convert('RGB')).astype('f4')/255; al=np.ones((TX,TX),'f4')
fe=FT['ears'][T].all(1); pu=np.c_[U[TU[fe]].reshape(-1,2)*TX,np.zeros(fe.sum()*3)]; pu[:,1]=TX-pu[:,1]; em=raster(pu,np.arange(len(pu)).reshape(-1,3),(TX,TX))[0]>=0; em=nd.binary_dilation(em,iterations=3); ys,xs=np.nonzero(em); 
for cx_ in (0,1):
    lbl,nl=nd.label(em)
for q_ in range(1,nl+1):
    e_=lbl==q_; 
    if e_.sum()<400: continue
    c_=im[e_]; sk_=FT['skin']; bad=cdp(c_,sk_)>.42; ok_=c_[~bad]; mc=np.median(ok_,0) if len(ok_)>200 else sk_*.9; w_=np.zeros((TX,TX),'f4'); w_[e_]=bad; w_=np.clip(nd.gaussian_filter(nd.binary_dilation(w_>0,iterations=2).astype('f4'),2.5),0,1)[...,None]; im=im*(1-w_)+mc*w_; print('ear',e_.sum(),bad.mean().round(2))
ord_=np.argsort(np.abs(an)); rc=np.array([im[max(0,int((1-u[1])*TX)-9):int((1-u[1])*TX)+9,max(0,int(u[0]*TX)-9):int(u[0]*TX)+9].reshape(-1,3).mean(0) for u in RU]); c,d,a,b=int((1-y0_-h0_)*TX)-6,int((1-y0_)*TX),int(x0_*TX)-6,int((x0_+w0_)*TX)+6; xs_=np.clip((np.arange(a,b)+.5)/TX-x0_,0,w0_)/w0_*math.pi; good_=cdp(rc,FT['skin'])<.45; mean_=np.median(rc[good_],0) if good_.sum()>5 else FT['skin']*.8; rc=np.where(good_[:,None],rc,mean_); row=np.stack([nd.gaussian_filter1d(np.interp(xs_,np.abs(an)[ord_],rc[ord_,q]),14,mode='nearest') for q in range(3)],1); dn=np.clip((np.arange(c,d)-c)/(TX*.03),0,1)[:,None,None]; nz_=nd.gaussian_filter(np.random.default_rng(1).normal(size=(d-c,b-a)),1.6)[...,None]*.09; im[c:d,a:b]=(row[None]*(1-dn)+(mean_*.96)*dn)*(1+nz_)
def put(src,box,tl,alpha=None):
    x0,y0,w,h=tile[tl]; a,b=int(x0*TX),int((x0+w)*TX); c,d=int((1-y0-h)*TX),int((1-y0)*TX); s_=src.crop(box).resize((b-a,d-c),Image.LANCZOS); q=np.array(s_).astype('f4')/255; im[c:d,a:b]=q[...,:3]; return (c,d,a,b,q)
E=Image.open(AT+f'eyes_{eyec}.png').convert('RGB'); c,d,a,b,q=put(E,(0,430,590,1020),'eye'); iq=q[...,:3]; iq=iq+(iq.mean(-1,keepdims=True)-iq)*(.55 if eyec in('green','blue') else .1); im[c:d,a:b]=np.clip((iq*(1.25 if eyec in('brown','darkbrown') else 1.05))**1.2*np.array([.88,.81,.74]),0,1)
Lh=Image.open(AT+('eyelashes_eyelashes02.png' if sex=='female' else 'eyelashes_eyelashes01.png')).convert('RGBA'); c,d,a,b,q=put(Lh,(0,0)+Lh.size,'lash'); im[c:d,a:b]=[.07,.05,.04] if sex=='female' else np.minimum(FT['hair']*.6,.2); al[c:d,a:b]=np.clip(q[...,3]*1.4,0,1)
Te=Image.open(AT+'teeth_teeth_base.png').convert('RGB'); c,d,a,b,q=put(Te,(0,0)+Te.size,'teeth'); g=q[...,:3]; ga=np.array(Image.open(AT+'teeth_teeth_base.png').convert('RGBA').resize((b-a,d-c),Image.LANCZOS))[...,3]>200; gi=nd.distance_transform_edt(~ga,return_distances=False,return_indices=True); g=g[gi[0],gi[1]]; red=(g[...,0]-g[...,1:].mean(-1)>.12)[...,None]; im[c:d,a:b]=np.where(red,g*[.95,.8,.75]*.9,g*np.array([.86,.78,.62])*.92)
To=Image.open(AT+'tongue_tongue01.jpg').convert('RGB'); c,d,a,b,q=put(To,(0,0)+To.size,'tongue'); im[c:d,a:b]=q[...,:3]*[.8,.62,.6]
eth='african' if FT['skin'].mean()<.33 else 'caucasian'; old='old' if name in('granny','gent','sheriff','cattleman') else 'middleage'; Sk=Image.open(AT+f'skin_{old}_{eth}_{sex}.jpg').convert('RGB'); s2=Sk.size[0]; c,d,a,b,q=put(Sk,(int(lo[0]*s2),int((1-hi[1])*s2),int(hi[0]*s2),int((1-lo[1])*s2)),'hand'); im[c:d,a:b]=np.clip(q[...,:3]*(FT['skin']/np.median(q.reshape(-1,3)[:, :3],0))**.95*.97,0,1)
Image.fromarray((np.dstack([np.clip(im,0,1),al])*255+.5).astype('u1')).save(S+f'gen/{name}_H.png')
v2,t2,u2,_=dec(hv,HT,HUt,1100); wi=cKDTree(hv).query(v2)[1]; hands=[(v2,t2,u2,HW[wi])]; v3,t3,u3,_=dec(hv,HT,HUt,150); hands.append((v3,t3,u3,HW[cKDTree(hv).query(v3)[1]]))
# ── light that never reaches: how open the sky is at every vertex of the assembled head
AV=[];AF=[];o=0
for p in parts:
    if p[0] in('cards','lash'): continue
    AV.append(p[1]);AF.append(p[2]+o);o+=len(p[1])
AB=bvh(np.concatenate(AV),np.concatenate(AF)); rg=np.random.default_rng(2); dirs=rg.normal(size=(26,3)); dirs/=np.linalg.norm(dirs,axis=1,keepdims=True)
for p in parts:
    N=normals(p[1],p[2]) if p[0]!='cards' else FT['CN']@Rm; ao=np.ones(len(p[1]))
    if p[0] in('teeth','tongue'): ao[:]=.8-.65*sm(.03,.45,(L[13][2]-p[1][:,2]))
    else:
        for i,(v,n) in enumerate(zip(p[1],N)):
            q=dirs*np.sign(dirs@n)[:,None]; w_=np.abs(dirs@n); s0=(v+n*(.012 if p[0]!='cards' else .03)).tolist(); hit=[AB.ray_cast(s0,x.tolist(),1.2)[0] is not None for x in q]; ao[i]=1-(w_*np.array(hit)).sum()/max(w_.sum(),1e-9)
    if p[0]=='eye': ao=.62+.38*ao
    p.append(np.clip(ao,0,1)); p.append(N)
print('ao',time.time()-t0); print('teeth ao',[ (p[0],p[7].mean().round(3),W(p[1]).mean(0).round(3).tolist()) for p in parts if p[0] in('teeth','tongue')],W(L[13]))
# ── export: game space, one vertex per uv
def pack(plist,far=False):
    out={q:[] for q in ('V','N','U','K','C','A','W','D')}; I=[]; o=0
    for n,V,t,uv,kd,c,dd,ao,N in plist:
        key=np.concatenate([t.reshape(-1,1).astype('f8'),(uv.reshape(-1,2)*8192).round()],1); q,fi,iv=np.unique(key,axis=0,return_index=True,return_inverse=True); vi=t.reshape(-1)[fi]; g=W(V[vi]); I.append(iv.reshape(-1,3)+o); o+=len(vi)
        y=g[:,1]; z=g[:,2]; hd=np.maximum(sm(1.49,1.575,y),sm(.03,.055,z)*sm(1.515,1.548,y)); hd=hd if kd==0 else (np.maximum(hd,sm(1.40,1.5,y)) if kd==1 else np.maximum(hd,sm(1.40,1.5,y)))
        out['V'].append(g); out['N'].append(N[vi]); out['U'].append(uv.reshape(-1,2)[fi]); out['K'].append(np.full(len(vi),{'skin':0,'eye':3,'lash':0,'teeth':4,'tongue':4}.get(n,kd))); out['C'].append(c[vi]); out['A'].append(ao[vi]); out['W'].append(hd); out['D'].append(np.zeros((len(MO),len(vi),3)) if dd is None else dd[:,vi]*.1)
    return {q:np.concatenate(v,1 if q=='D' else 0) for q,v in out.items()}|{'I':np.concatenate(I)}
near=pack(parts)
fp=[]
for p in parts:
    n={'skin':900,'eye':120,'shell':800}.get(p[0])
    if n is None: continue
    if p[0]=='eye': q=[p[0],p[1],p[2],p[3],p[4],p[5],None,p[7],p[8]]
    v,t,u,_=dec(p[1],p[2],p[3],n); i=cKDTree(p[1]).query(v)[1]; fp.append([p[0],v,t,u,p[4],p[5][i],None,p[7][i],normals(v,t)])
far=pack(fp); print('near',len(near['V']),len(near['I']),'far',len(far['V']),len(far['I']),'hands',[(len(h[0]),len(h[1])) for h in hands])
np.savez(S+f'gen/{name}_H.npz',**{'n'+q:v for q,v in near.items()},**{'f'+q:v for q,v in far.items()},**{f'h{i}{q}':h[j] for i,h in enumerate(hands) for j,q in enumerate('VTUW')},OFF=OFF); print('done',time.time()-t0)
