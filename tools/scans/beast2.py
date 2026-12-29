# beast2.py : horse, saddle and tack on the 24 bones of the game -> horse.bin/json + pictures
import re; src=open(__file__.replace('beast2','export')).read().split('\n'); i=[k for k,l in enumerate(src) if l.startswith('def aoof')][0]; j=next(k for k in range(i+1,len(src)) if src[k] and not src[k].startswith(' ')); exec('\n'.join(src[:j]))
from PIL import Image
H=np.load(S+'gen/horse_l.npz'); V,F,U=H['V'].astype('f8'),H['F'],H['U']; C=np.array(Image.open(S+'gen/horse_c.png')); G=np.array(Image.open(S+'gen/horse_n.png'))
def legz(P,side,fore,y):
    m=(np.sign(P[:,0])==side)&(np.abs(P[:,1]-y)<.035)&((P[:,2]>.1) if fore else (P[:,2]<-.45))&(np.abs(P[:,0])>.045); q=P[m]; return [(q[:,0].min()+q[:,0].max())/2,(q[:,2].min()+q[:,2].max())/2] if len(q)>3 else None
zs=np.arange(.5,1.5,.06); mid=[]
for q in zs: m=(np.abs(V[:,2]-q)<.05)&(V[:,1]>1.2)&(V[:,1]<1.9); mid.append((V[m,0].min()+V[m,0].max())/2 if m.sum()>4 else mid[-1])
mid=nd.gaussian_filter1d(np.array(mid),1.2); print('mid',mid.round(3)); ta=(V[:,2]<-1.03)&(V[:,1]>.4)&(V[:,1]<1.2); V[:,0]-=(V[ta,0].min()+V[ta,0].max())/2*(1-sm(-.95,-.6,V[:,2]))*1.; V[:,0]-=np.interp(V[:,2],zs,mid)*sm(.35,.75,V[:,2])*sm(1.05,1.25,V[:,1])
tailm=(np.abs(V[:,0])<.12)&(V[:,2]<-.93)&(V[:,1]>.2)
B4=V[~tailm]; ys=np.arange(.04,.86,.06)
for fore in(1,0):
    c={s:np.array([legz(B4,s,fore,y)[1] for y in ys]) for s in(-1,1)}; x={s:np.array([abs(legz(B4,s,fore,y)[0]) for y in ys]) for s in(-1,1)}
    for s in(-1,1):
        m=(np.sign(V[:,0])==s)&(V[:,1]<1.0)&((V[:,2]>.1) if fore else (V[:,2]<-.45))&~tailm; y=V[m,1]; k=1-sm(.7,1.0,y); V[m,2]+=(np.interp(y,ys,(c[1]+c[-1])/2)-np.interp(y,ys,c[s]))*k; V[m,0]+=s*(np.interp(y,ys,(x[1]+x[-1])/2)-np.interp(y,ys,x[s]))*k
    print('fore' if fore else 'hind',((c[1]+c[-1])/2).round(3),((x[1]+x[-1])/2).round(3))
LZ={f:(lambda y,f=f:np.mean([legz(V[~tailm],s,f,y)[1] for s in(-1,1)])) for f in(0,1)}; LX={f:(lambda y,f=f:np.mean([abs(legz(V[~tailm],s,f,y)[0]) for s in(-1,1)])) for f in(0,1)}
J={'body':[0,1.2,0],'neck':[0,1.34,.6],'head':[0,1.83,1.11],'tail':[0,1.48,-.98]}
kf,kh=.545,.60; fx,hx=LX[1](.6),LX[0](.65)
leg=[[fx,1.06,.43],[hx,1.14,-.70],[LX[1](kf),kf,LZ[1](kf)],[LX[0](kh),kh,LZ[0](kh)],[LX[1](.17),.17,LZ[1](.17)],[LX[0](.17),.17,LZ[0](.17)]]
x,y,z=V.T; X=np.abs(x); n=len(V); W=np.zeros((n,24)); s=(x>0).astype(int)
# colour under every vertex, to find mane and tail
vc=np.zeros((n,3)); vc[F.reshape(-1)]=C[np.clip(((1-U.reshape(-1,2)[:,1])*2047).astype(int),0,2047),np.clip((U.reshape(-1,2)[:,0]*2047).astype(int),0,2047)]/255.; dark=vc.max(1)<.27
hd=sm(-.05,.07,z-(1.005+(y-1.45)*.24)); q=z+(y-1.2)*.45; nk=sm(.44,.86,q)*(1-hd)
crest=np.interp(z,[.2,.45,.75,1.05,1.2],[1.56,1.62,1.76,1.88,1.9]); mn=np.where(dark&(X<.12)&(z>.15)&(z<1.2)&(y>crest-.2),1,0)*sm(.0,.05,y-(crest-.2)); 
fr=sm(1.12,.86,y)*sm(.04,.1,X)*(z>.12)*(z<.78); hi=sm(1.3,.95,y-.35*np.maximum(0,-.72-z))*sm(-.42,-.6,z)*sm(.02,.09,X); hi=np.where(y<.8,1.*(z<-.4),hi); fr=np.where(y<.8,1.*(z>0),fr)
zl=np.interp(y,ys,[LZ[0](q) for q in ys]); xl=np.interp(y,ys,[LX[0](q) for q in ys]); rl=np.interp(y,[.1,.3,.5,.62,.75,.9,1.0],[.085,.058,.068,.088,.115,.16,.2]); dl=np.hypot(X-xl,z-zl); tl=((dl>rl)&(z<zl-.02)&(y>.17)&(y<1.0)&(X<.19))|((y>=1.0)&(y<1.45)&(z<-.95)&(X<.14)&(dark|(z<-1.06))); tl=tl.astype(float); print('tail',tl.sum(),x[tl>0].min(),x[tl>0].max(),z[tl>0].max())
be=np.maximum(0,1-np.abs(z+.08)/.42)*np.clip((1.32-y)/.2,0,1)
W[:,2]=hd; W[:,1]=nk; rest=np.clip(1-hd-nk,0,1); legs=np.clip(fr+hi,0,1)
for w,up in((fr,4),(hi,6)):
    ky=kf if up==4 else kh; lo=sm(ky+.055,ky-.055,y); pa=sm(.2,.14,y); a=w*rest
    for sd in(0,1): m=s==sd; W[m,up+sd]+=(a*(1-lo))[m]; W[m,up+4+sd]+=(a*lo*(1-pa))[m]; W[m,up+8+sd]+=(a*pa)[m]
r2=rest*(1-legs); W[:,21]=r2*be*(1-tl); W[:,0]=r2*(1-be)*(1-tl)
t0=1.48; a=np.clip((1.2-y)/.28,0,1); c_=np.clip((.82-y)/.28,0,1); W[tl>0]=0; W[:,3]+=tl*(1-a); W[:,16]+=tl*(a-c_*a); W[:,17]+=tl*c_*a
W[:,20]=mn*.75; o=1-mn*.75
for k in range(20): W[:,k]*=o
e_=(y>1.93)&(X>.045); ek=sm(1.93,1.98,y)*(X>.045)
for sd in(0,1): m=(s==sd); W[m,18+sd]=ek[m]; 
for k in range(18): W[:,k]*=1-ek
W[:,20]*=1-ek; W/=W.sum(1,keepdims=True)
N0=normals(V,F); tm=tl[F].sum(1); cut=(tm>0)&(tm<3)&(V[F][:,:,1].min(1)<1.2); print('cut',cut.sum()); F=F[~cut]; U=U[~cut]; cq=components(F,n); lo_=np.full(cq.max()+1,9.); hi_y=np.full(cq.max()+1,0.); np.minimum.at(lo_,cq[F[:,0]],V[F[:,0],1]); np.maximum.at(hi_y,cq[F[:,0]],V[F[:,0],1]); bad=(hi_y[cq[F[:,0]]]<1.2); print('loose',bad.sum()); F=F[~bad]; U=U[~bad]; BV=bvh(V,F)
def top(w):
    i=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,i,1); ww/=ww.sum(1,keepdims=True); q=np.round(ww*255).astype(int); q[:,0]+=255-q.sum(1); return i,q
i4,w4=top(W); ao=aoof(V,N0,F,.6); M={}
v,u,I=split(V,F,U); M['near']=mesh(V[v],N0[v],u,I,i4[v],w4[v],ao[v],np.zeros(len(v)))
def far(V,F,U,N0,n_,extra):
    FV,FF,FU=dec(V,F,U,n_); wi=cKDTree(V).query(FV)[1]; v,u,I=split(FV,FF,FU); return FV,wi,v,u,I
FV,wi,v,u,I=far(V,F,U,N0,2600,0); M['far']=mesh(FV[v],N0[wi][v],u,I,i4[wi][v],w4[wi][v],ao[wi][v],np.zeros(len(v)))
# saddle: turned round, set down on the back, pushed out of the flanks
Z=np.load(S+'gen/saddle_l.npz'); SV,SF,SU=Z['V'].astype('f8')*[-1,1,-1],Z['F'],Z['U']; sc=.97; SV*=sc
def back(z): r=BV.ray_cast((0,2.4,float(z)),(0,-1,0)); return r[0][1]
und=[]; 
for zz in np.linspace(-.3,.3,13): m=(np.abs(SV[:,2]-zz)<.03)&(np.abs(SV[:,0])<.04); und.append((zz,SV[m,1].min()))
und=np.array(und); best=min(((max(back(zz+dz)-yy for zz,yy in und)+np.std([back(zz+dz)-yy for zz,yy in und])*.0,np.std([back(zz+dz)-yy for zz,yy in und]),dz) for dz in np.arange(-.03,.05,.01)),key=lambda q:q[1]); print('saddle fit',best); SV+= [0,np.percentile([back(zz+best[2])-yy for zz,yy in und],45)+.002,best[2]]
def push(P,gap):
    for it in range(3):
        q_,fi,d,_=nearest(BV,P); nr=N0[F[fi]].mean(1); nr/=np.linalg.norm(nr,axis=1,keepdims=True); sd=((P-q_)*nr).sum(1); m=sd<gap; P[m]+=nr[m]*(gap-sd[m])[:,None]
    return P
P0=SV.copy(); SV=push(SV,.007); mv=SV-P0; tr=cKDTree(P0); idx=tr.query(P0,12)[1]
for _ in range(4): mv=np.maximum(np.abs(mv),np.abs(mv[idx].mean(1)))*np.sign(mv[idx].mean(1)+1e-9)
SV=push(P0+mv,.007); SN=normals(SV,SF); print('saddle y',SV.min(0),SV.max(0),'moved',np.abs(mv).max())
def ones(n,b): i=np.zeros((n,4),int); i[:,0]=b; w=np.zeros((n,4),int); w[:,0]=255; return i,w
sao=np.maximum(.45,aoof(SV,SN,SF,.25)); v,u,I=split(SV,SF,SU); bi,bw=ones(len(v),0); M['saddle']=mesh(SV[v],SN[v],u,I,bi,bw,sao[v],np.ones(len(v)))
FV,FF,FU=dec(SV,SF,SU,1100); wi=cKDTree(SV).query(FV)[1]; v,u,I=split(FV,FF,FU); bi,bw=ones(len(v),0); M['saddleFar']=mesh(FV[v],SN[wi][v],u,I,bi,bw,sao[wi][v],np.ones(len(v)))
seat=max(p[1] for p in SV[(np.abs(SV[:,0])<.03)&(np.abs(SV[:,2]+.08)<.05)]); st=SV[(SV[:,1]<SV[:,1].min()+.03)]; print('seat y',seat,'stirrup',np.abs(st[:,0]).mean(),st[:,1].min(),st[:,2].mean()); horn=SV[SV[:,1].argmax()]; print('horn',horn)
# straps: rings laid round the body, uv on plain leather
TV,TF,TU,TB,TW=[],[],[],[],[]
SC=np.array(Image.open(S+'gen/saddle_c.png'))
def strip(P,Q,uv0,ws):
    """two rows of points"""
    o=len(TV); m=len(P)
    for k in range(m):
        for r,X_ in((0,P[k]),(1,Q[k])): TV.append(X_); TU.append([uv0[0]+.02*r,uv0[1]+.10*(k%2)]); TB.append(ws[k][0]); TW.append(ws[k][1])
    for k in range(m-1): a=o+k*2; TF.extend([[a,a+2,a+1],[a+1,a+2,a+3]])
def ring(c,ax,w,gap,bone,n=22,arc=None):
    c=np.array(c,float); ax=np.array(ax,float); ax/=np.linalg.norm(ax); e1=np.array([1.,0,0]); e2=np.cross(ax,e1); P=[];Q=[]
    for a in np.linspace(0,2*np.pi,n+1) if arc is None else np.linspace(arc[0],arc[1],n+1):
        d=e1*np.cos(a)+e2*np.sin(a)
        for off,L in((-w/2,P),(w/2,Q)):
            o_=c+ax*off; r=BV.ray_cast((o_+d*.8).tolist(),(-d).tolist(),.8); L.append((np.array(r[0]) if r[0] is not None else o_+d*.05)+d*gap)
    strip(P,Q,LEA,[([bone,0,0,0],[255,0,0,0])]*len(P)); return P
# a brown patch of the saddle picture for the straps
g_=SC.astype('f4'); from scipy.ndimage import uniform_filter; bl=np.stack([uniform_filter(g_[...,k],60) for k in range(3)],2); sd_=np.sqrt(np.maximum(0,uniform_filter(g_.mean(2)**2,60)-uniform_filter(g_.mean(2),60)**2)); sc_=np.where((bl[...,0]>70)&(bl[...,0]>bl[...,2]*1.7),sd_,99); yy,xx=np.unravel_index(np.argmin(sc_[140:-140,60:-60]),sc_[140:-140,60:-60].shape); yy+=140; xx+=60; LEA=[xx/1024-.01,1-yy/1024-.05]; print('leather',LEA,bl[yy,xx])
cz=.18; ring([0,1.2,cz],[0,0,1],.075,.006,0,30)
muz,poll=np.array([0,1.36,1.40]),np.array([0,1.86,1.10]); axh=(muz-poll)/np.linalg.norm(muz-poll)
nb=ring(poll+axh*.40,axh,.02,.005,2); cr=ring([0,1.70,1.085],[0,.36,1.],.02,.005,2,26)
bb=ring(poll+axh*.105+np.array([0,0,0.02]),axh*[1,1,1]+np.array([0,.25,0]),.018,.006,2,12,(0,np.pi) )
def surf(p,sd):
    p=np.array(p,float); r=BV.ray_cast((sd*.6,p[1],p[2]),(-sd,0,0)); return np.array(r[0])+[sd*.006,0,0]
for sd in(-1,1):
    a=surf([0,1.775,1.12],sd); b_=surf(poll+axh*.40+[0,-.045,-.03],sd); L=[surf(a*(1-t)+b_*t,sd) for t in np.linspace(0,1,7)]; dw=np.array([0,.006,.008]); strip([p-dw for p in L],[p+dw for p in L],LEA,[([2,0,0,0],[255,0,0,0])]*7)
    # reins: bit, along the neck, to the horn
    bit=surf(poll+axh*.43+[0,-.075,-.035],sd); pts=[bit,[sd*.13,1.42,1.16],[sd*.17,1.45,.93],[sd*.2,1.52,.66],[sd*.18,1.6,.46],[sd*.045,horn[1]-.05,horn[2]+.02]]; L=[]
    from scipy.interpolate import CubicSpline
    c_=CubicSpline(np.linspace(0,1,6),np.array(pts)); L=c_(np.linspace(0,1,15)); 
    for k in range(1,14):
        q_,fi,d,qn=nearest(BV,L[k:k+1]); nr=N0[F[fi[0]]].mean(0); nr/=np.linalg.norm(nr); sdg=((L[k]-q_[0])*nr).sum()
        if sdg<.012: L[k]+=nr*(.012-sdg)
    ws=[]
    for p in L:
        zq=p[2]; ws.append(([2,1,0,0],[255,0,0,0]) if zq>1.2 else ([2,1,0,0],[int(255*(zq-1.0)/.2),255-int(255*(zq-1.0)/.2),0,0]) if zq>1.0 else ([1,22,0,0],[int(255*np.clip((zq-.3)/.45,0,1)),255-int(255*np.clip((zq-.3)/.45,0,1)),0,0]))
    dw=np.array([0,.008,0]); strip(list(L-dw),list(L+dw),LEA,ws)
TV,TF,TU=np.array(TV),np.array(TF),np.array(TU); TN=normals(TV,TF); ctr=np.c_[np.zeros(len(TV)),np.full(len(TV),1.25),TV[:,2]]; fl=((TV-ctr)*TN).sum(1)<0; TN[fl]*=-1
M['tack']=mesh(TV,TN,TU,TF,np.array(TB),np.array(TW),np.full(len(TV),.9),np.ones(len(TV)))
eye=surf([0,1.645*1.03,1.07*1.03+.135],1); eye[0]-=.006
lin=(C[C.max(2)>0]/255.)**2.2; hi_=C.max(2).astype(int); sat=(hi_-C.min(2))/np.maximum(hi_,1); ct=(sat>.62)&(hi_>60); dk=hi_<48
out={'near':M['near'],'far':M['far'],'saddle':M['saddle'],'saddleFar':M['saddleFar'],'tack':M['tack'],'at':[J['body'],J['neck'],J['head'],J['tail']]+[[(-1 if k%2==0 else 1)*leg[q][0],leg[q][1],float(leg[q][2])] for q in range(6) for k in(0,1)],'eye':[float(e) for e in eye],'ear':[.075,1.94,1.06],'horn':[float(e) for e in horn],'seat':float(seat),'coat':[round(float(e),4) for e in (C[ct]/255.**1.).mean(0)**2.2*0+((C[ct]/255.)**2.2).mean(0)],'dark':[round(float(e),4) for e in ((C[dk]/255.)**2.2).mean(0)]}
rd=lambda o:{k:rd(q) for k,q in o.items()} if isinstance(o,dict) else [rd(q) for q in o] if isinstance(o,(list,tuple)) else round(float(o),4) if isinstance(o,(float,np.floating)) else int(o) if isinstance(o,(int,np.integer)) else o
open(OUT+'horse.bin','wb').write(blob); json.dump(rd(out),open(OUT+'horse.json','w'),separators=(',',':')); print({k:rd(q) for k,q in out.items() if k not in M}); print('bin',len(blob)/1e6)
Image.fromarray(C).save(OUT+'horse0.webp',quality=86,method=5); Image.fromarray(G).resize((1024,1024),Image.LANCZOS).save(OUT+'horsen0.webp',quality=88,method=5); Image.fromarray(SC).save(OUT+'horse1.webp',quality=86,method=5); Image.open(S+'gen/saddle_n.png').save(OUT+'horsen1.webp',quality=88,method=5)
