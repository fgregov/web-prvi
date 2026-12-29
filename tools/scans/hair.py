# hair.py name : the hair (and the skin it grows from) of a fitted head
from com import *; from bake import *; from PIL import Image; import pickle,time
import scipy.sparse as sp, scipy.ndimage as nd; from scipy.interpolate import RBFInterpolator
TX=2048; globals().update(pickle.load(open(S+f'gen/{sys.argv[1]}_st.pkl','rb'))); t0=time.time(); sys.argv=sys.argv[:1]; reset(); B=bvh(sv,st)
wt_=wt[(wt[:,0]!=wt[:,1])&(wt[:,1]!=wt[:,2])&(wt[:,0]!=wt[:,2])]
for it_ in (3,5,7,9):
    RV,RF=remesh(wp_,wt_,.0062,True,it_); C_=np.median(X,0); inn=(((RV-C_)*normals(RV,RF)).sum(1)<0); fr_=((RV-C_)@Rm[:,2]>0)&((RV-C_)@Rm[:,1]>.0); print('closing',it_,'inner share',inn[fr_].mean())
    if inn[fr_].mean()<.12: break
# what still faces inwards and lies behind another wall is dropped
o_,F_=RV,RF; bb_=bvh(o_,F_); fc_=o_[F_].mean(1); fn_=np.cross(o_[F_[:,1]]-o_[F_[:,0]],o_[F_[:,2]]-o_[F_[:,0]]); fn_/=np.linalg.norm(fn_,axis=1,keepdims=True)+1e-12; ax_=C_+np.outer((fc_-C_)@Rm[:,1],Rm[:,1]); cand=np.flatnonzero(((fc_-ax_)*fn_).sum(1)<0); bad=[i for i in cand if bb_.ray_cast((fc_[i]+fn_[i]*.004).tolist(),(fc_[i]-ax_[i]).tolist())[0] is not None and bb_.ray_cast((fc_[i]+fn_[i]*.004).tolist(),(fc_[i]-C_).tolist())[0] is not None]
RF=np.delete(RF,bad,0); print('inner walls',len(bad),len(RF)); u_,iv=np.unique(RF,return_inverse=True); RV=RV[u_]; RF=iv.reshape(-1,3)
pr=lambda V:np.stack([(V[:,0]-c[0])*s+R/2,R/2-(V[:,1]-c[1])*s,V[:,2]],1); sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); rb=RBFInterpolator(Kx,res,smoothing=1e-4,kernel='thin_plate_spline',neighbors=60)
# ── hair: what stands off the clean head
from bake import *
HB=bvh(X,T); vc=np.zeros((nw,3)); ct=np.zeros(nw); cc_=tap(sim,suv.reshape(-1,2)[::1])
for k_ in range(3): np.add.at(vc,wt[:,k_],cc_[k_::3]); np.add.at(ct,wt[:,k_],1)
vc/=np.maximum(ct,1)[:,None]; Y=(wp_-tr)@Rm/k; ty=(Y[:,1]-e152[1])/fh; tz=(Y[:,2]-earz)/fh; tx=np.abs(Y[:,0])/fh
top=vc[(ty>1.08)&(tz<.4)&(tx<.35)]; hs0=np.median(top,0); sk0=skin/gain; ds=np.linalg.norm(vc-sk0,axis=1); dh=np.linalg.norm(np.minimum(vc-hs0,.12),axis=1) if hs0.mean()<sk0.mean()*.6 else np.linalg.norm(vc-hs0,axis=1); pr_=ds/(ds+dh+1e-6)
ew=np.concatenate([wt[:,[0,1]],wt[:,[1,2]],wt[:,[2,0]]]); Aw=sp.coo_matrix((np.ones(len(ew)*2),(np.r_[ew[:,0],ew[:,1]],np.r_[ew[:,1],ew[:,0]])),(nw,nw)).tocsr(); Aw.data[:]=1; dw=np.maximum(np.asarray(Aw.sum(1)).ravel(),1)
for _ in range(14): pr_=.3*pr_+.7*np.asarray(Aw@pr_).ravel()/dw
from scipy.spatial import cKDTree
q,fi,d,qn=nearest(B,RV);  Y=(RV-tr)@Rm/k; ty=(Y[:,1]-e152[1])/fh; tz=(Y[:,2]-earz)/fh; tx=np.abs(Y[:,0])/fh; box_=(ty>-1.2); pr2=np.zeros(len(RV)); pr2[box_]=pr_[cKDTree(wp_).query(RV[box_])[1]]
eR=np.concatenate([RF[:,[0,1]],RF[:,[1,2]],RF[:,[2,0]]]); AR=sp.coo_matrix((np.ones(len(eR)),(eR[:,0],eR[:,1])),(len(RV),)*2).tocsr(); AR=AR+AR.T; dR=np.maximum(np.asarray(AR.sum(1)).ravel(),1)
for _ in range(4): pr2=.4*pr2+.6*np.asarray(AR@pr2).ravel()/dR
q,fi,d,qn=nearest(HB,RV); sd=((RV-q)*qn).sum(1)/k; sd=np.where((d/k>.25),np.abs(d)/k,sd); on=scalp|((yy>.66)&(zz<.14)&~ears)|((zz<-.1)&(yy>.1)&~ears); near_=on[T[fi]].sum(1)>=2
front=(ty<.8)&(tz>.12)&(tx<.6)|(ty<.25)&(tz>.0); lowest=-1.1 if sex=='female' else -.42
hv_=(near_&(sd>-.2))|((sd>.07)&(pr2>.5)&~front&(ty>lowest)&(tz<.4)&((ty>-.15)|(tx<.42))&((ty>-.3)|(tz<-.12)))
hv_=(near_&(sd>-.2)&((ty>.36)|(pr2>.45)))|((ty>.88)&(sd<.3))|((sd>.07)&(pr2>.5)&~front&(ty>lowest)&(tz<.4)&((ty>-.15)|(tx<.42))&((ty>-.3)|(tz<-.12))); hv_&=~((ty<-.32)&(tz>-.1))
# the camera decides about the forehead
ph=np.c_[RV,np.ones(len(RV))]@C; far2=np.min(np.linalg.norm(RV[:,None]-Kx[None,::20],axis=2),1); vf=normals(RV,RF)[:,2]>.25; gx=np.clip(((RV[:,0]-c[0])*s+R/2).astype(int),0,R-1); gy=np.clip((R/2-(RV[:,1]-c[1])*s).astype(int),0,R-1); vf&=RV[:,2]>zb[gy,gx]-.03; jv=np.flatnonzero(vf&(ty<1.25)); ph=ph[jv]+rb(RV[jv])*np.exp(-(far2[jv]/.08)**2)[:,None]; pcv=tap(nd.uniform_filter(photo,(9,9,1)),np.clip(np.stack([ph[:,0]/photo.shape[1],ph[:,1]/photo.shape[0]],1),0,1)); cd=lambda c_:np.linalg.norm(pcv/np.maximum(pcv.mean(1,keepdims=True),.03)-c_/c_.mean(),axis=1)*.5+np.linalg.norm(pcv-c_,axis=1); fore=[np.median(photo[int(Lp[i,1])-12:int(Lp[i,1])+12,int(Lp[i,0])-12:int(Lp[i,0])+12].reshape(-1,3),0) for i in (151,9,108,337)]; cs=lambda:np.min([cd(skin)]+[cd(z_) for z_ in fore],0); isS=cs()<cd(hairc)*1.7; hf_=hv_.astype(float);  np.savez(S+f'gen/{name}_hd.npz',RV=RV,hv=hv_,jv=jv,isS=isS,pcv=pcv,ty=ty,tz=tz,vf=vf,sd=sd,skin=skin,hairc=hairc)
for _ in range(5): hf_=.4*hf_+.6*np.asarray(AR@hf_).ravel()/dR
hv_=hf_>.42
if len(sys.argv)>4 and sys.argv[4].startswith('y'): hv_&=ty>float(sys.argv[4][1:])
ht=RF[hv_[RF].sum(1)>=2]; print('scan hair',hs0,'skin',sk0)
u_,iv=np.unique(ht,return_inverse=True); hv=RV[u_]; ht=iv.reshape(-1,3); co=components(ht,len(hv)); cnt=np.bincount(co[ht[:,0]],minlength=co.max()+1); keep_=cnt[co[ht[:,0]]]>max(600,len(ht)*.03); ht=ht[keep_]; print('hair tris',len(ht),time.time()-t0)
V2,F2=decimate(hv,ht,None,7500,1); ho=components(F2,len(V2)); c2=np.bincount(ho[F2[:,0]]); F2=F2[c2[ho[F2[:,0]]]>60]; uu,iv=np.unique(F2,return_inverse=True); V2=V2[uu]; F2=iv.reshape(-1,3); U2=unwrap(V2,F2,75,.003); HX=1024
hc,hn,hr,hm=bake(V2,F2,U2,sv,st,suv,sim,None,HX,B,sn)
# hair colour from the photograph where the camera saw it, elsewhere the scan with its cracks closed and pulled to the same tone
pu=np.concatenate([U2.reshape(-1,2)*HX,np.zeros((len(F2)*3,1))],1); pu[:,1]=HX-pu[:,1]; t2,b2,_=raster(pu,np.arange(len(F2)*3).reshape(-1,3),(HX,HX)); m2=t2>=0; p2=(V2[F2[t2[m2]]]*b2[m2][...,None]).sum(1); n2=(normals(V2,F2)[F2[t2[m2]]]*b2[m2][...,None]).sum(1); n2/=np.maximum(np.linalg.norm(n2,axis=1,keepdims=True),1e-9)
ph=np.c_[p2,np.ones(len(p2))]@C; far2=np.min(np.linalg.norm(p2[:,None]-Kx[None,::12],axis=2),1); ph=ph+rb(p2)*np.exp(-(far2/.08)**2)[:,None]; uvp=np.stack([ph[:,0]/photo.shape[1],ph[:,1]/photo.shape[0]],1); pc2=tap(photo,np.clip(uvp,0,1)); gx=np.clip(((p2[:,0]-c[0])*s+R/2).astype(int),0,R-1); gy=np.clip((R/2-(p2[:,1]-c[1])*s).astype(int),0,R-1); w2=sm(.15,.5,n2[:,2])*(p2[:,2]>zb[gy,gx]-.02)*sm(.6,.95,1-tap(np.repeat(bg,3,2),np.clip(uvp,0,1))[:,0]); 
base=hc*gain; cdp=lambda p,c_:np.linalg.norm(p/np.maximum(p.mean(-1,keepdims=True),.03)-c_/c_.mean(),axis=-1)*.5+np.linalg.norm(p-c_,axis=-1); isH=cdp(pc2,hairc)<np.min([cdp(pc2,z_) for z_ in fore+[skin]],0); hz=(w2>.8)&isH; tone=np.median(pc2[hz],0) if hz.sum()>500 else hairc; md=np.median(base[hm],0); l_=base.mean(-1,keepdims=True)/max(md.mean(),.02); own=np.zeros((HX,HX),'f4'); own[hm]=cdp(base[hm],skin)<cdp(base[hm],tone)*.75; own=nd.gaussian_filter(nd.median_filter(own,9),4)[...,None]; base=tone*np.clip(.25+.75*l_,.35,1.9)*(1-own)+base*own; W_=np.zeros((HX,HX),'f4'); W_[m2]=w2; W_=nd.gaussian_filter(W_,3)[...,None]; pi=np.zeros((HX,HX,3),'f4'); pi[m2]=pc2; hc=base*(1-W_)+pi*W_; i2=nd.distance_transform_edt(~hm,return_distances=False,return_indices=True); hc=hc[i2[0],i2[1]]; 
if tone.mean()<.12: hl_=hc.mean(-1,keepdims=True); hc=hc*np.minimum(1,(2.2*tone.mean()+.12*hl_)/np.maximum(hl_,1e-4)) # the shine of the photograph does not belong into dark hair

hv0=np.zeros(len(V2)); ct=np.zeros(len(V2)); mt=np.stack([nd.median_filter(hc[...,i_],7) for i_ in range(3)],-1); cu_=U2.reshape(-1,2)*[1,-1]+[0,1]; vc_=tap(mt,cu_); h_=(cdp(vc_,tone)<np.min([cdp(vc_,z_) for z_ in fore+[skin]],0)).astype(float); h_=((vc_.max(1)-vc_.min(1))/(vc_.max(1)+.02)<.27).astype(float) if os.environ.get('BALD') else h_; np.add.at(hv0,F2.ravel(),h_); np.add.at(ct,F2.ravel(),1); hy=hv0/np.maximum(ct,1); e2=np.concatenate([F2[:,[0,1]],F2[:,[1,2]],F2[:,[2,0]]]); A2=sp.coo_matrix((np.ones(len(e2)),(e2[:,0],e2[:,1])),(len(V2),)*2).tocsr(); A2=A2+A2.T; d2=np.maximum(np.asarray(A2.sum(1)).ravel(),1)
for _ in range(7): hy=.4*hy+.6*np.asarray(A2@hy).ravel()/d2
# bare forehead belongs to the clean head: the shell ends a little in front of the hairline
Yv=(V2-tr)@Rm/k; tyv=(Yv[:,1]-e152[1])/fh; q8=nd.uniform_filter(photo,(9,9,1)); Hm=cdp(q8,hairc)<np.min([cdp(q8,z_) for z_ in fore+[skin]],0); Hm|=bg[...,0]>.4; Hm=nd.binary_opening(Hm,iterations=5); lb_,_=nd.label(Hm); topy=int(Lp[10,1]-(Lp[152,1]-Lp[10,1])*.22); seeds=np.unique(lb_[:max(topy,8)]); Hm=np.isin(lb_,seeds[seeds>0]); Hm=nd.binary_closing(Hm,iterations=8); away=nd.distance_transform_edt(~Hm); fpx=(Lp[152,1]-Lp[10,1]); save(np.concatenate([photo,photo*(~Hm)[...,None]],1)[::2,::2],S+f'gen/{name}_hm.jpg')
fc_=V2[F2].mean(1); ph=np.c_[fc_,np.ones(len(fc_))]@C; ph=ph+rb(fc_)*np.exp(-(np.min(np.linalg.norm(fc_[:,None]-Kx[None,::12],axis=2),1)/.08)**2)[:,None]; ix=np.clip(ph.round().astype(int),0,[photo.shape[1]-1,photo.shape[0]-1]); ty3=tyv[F2].mean(1); tx3=np.abs(Yv[F2].mean(1)[:,0])/fh; tz3=(Yv[F2].mean(1)[:,2]-earz)/fh
aw2=tap(np.repeat(np.minimum(away,999)[...,None].astype('f4'),3,2),np.clip(uvp,0,1))[:,0]; y2=(p2-tr)@Rm/k; ty2=(y2[:,1]-e152[1])/fh; fr2=(ty2<1.2)&(ty2>.55)&(np.abs(y2[:,0])/fh<.52)&((y2[:,2]-earz)/fh>.04)
ha=np.ones((HX,HX),'f4'); ha[m2]=np.where(fr2,1-sm(-.002,.022,aw2/fpx),1); ha=np.where(m2,ha,1)
cut=(away[ix[:,1],ix[:,0]]>fpx*.035)&(ty3<1.2)&(ty3>.55)&(tx3<.52)&(tz3>.04)
if os.environ.get('BALD'): # a bald crown is skin of the clean head, not a lid of the shell
    cut|=(hy[F2].mean(1)<.5)&(ty3>.8)&(tz3>-.15)
    # the clean head rises to that lid; between the lid and the brow the lift fades evenly
    lid=cut&(ty3>.8); LB=bvh(V2,F2[lid]); NX=normals(X,T); xy=((X-tr)@Rm/k-e152)[:,1]/fh; h_=np.zeros(len(X)); fx_=np.zeros(len(X),bool)
    for i in np.flatnonzero((xy>.92)&~ears&outer):
        for sg in (1,-1):
            r_=LB.ray_cast(X[i].tolist(),(NX[i]*sg).tolist(),.3*k)
            if r_[0] is not None: h_[i]=sg*r_[3]; fx_[i]=True; break
    ex=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); AX=sp.coo_matrix((np.ones(len(ex)),(ex[:,0],ex[:,1])),(len(X),)*2).tocsr(); AX=AX+AX.T; dX=np.maximum(np.asarray(AX.sum(1)).ravel(),1); low=(xy<.62)|~outer; h0=h_.copy()
    for _ in range(400): h_=np.where(fx_,h0,np.where(low,0,np.asarray(AX@h_).ravel()/dX))
    for _ in range(90): h_=np.where(low,0,.5*h_+.5*np.asarray(AX@h_).ravel()/dX)
    top_=h_.max() if not fx_.any() else np.percentile(h0[fx_&(xy>1.05)],70); h_=np.maximum(h_,sm(1.02,1.2,xy)*top_*(~low))
    for _ in range(5): h_=np.where(low,0,.5*h_+.5*np.asarray(AX@h_).ravel()/dX)
    print('lift',fx_.sum(),(h_/k).min(),(h_/k).max()); X=X+NX*h_[:,None]; HB=bvh(X,T)
F2=F2[~cut]; U2=U2[~cut]; ho=components(F2,len(V2)); c2=np.bincount(ho[F2[:,0]]); kp=c2[ho[F2[:,0]]]>.05*len(F2); F2=F2[kp]; U2=U2[kp]; print('bare tris',cut.sum(),'islands',(~kp).sum())
ee=np.sort(np.vstack([F2[:,[0,1]],F2[:,[1,2]],F2[:,[2,0]]]),1); ue,ec=np.unique(ee,axis=0,return_counts=True); bd=np.unique(ue[ec==1]); q_,_,d_,n_=nearest(HB,V2[bd]); nb=d_/k<.12; V2[bd[nb]]=q_[nb]-n_[nb]*.004*k
# the bare forehead of the clean head, straight from the photograph
pu=np.concatenate([U[TU].reshape(-1,2)*TX,np.zeros((len(T)*3,1))],1); pu[:,1]=TX-pu[:,1]; t3,b3,_=raster(pu,np.arange(len(T)*3).reshape(-1,3),(TX,TX)); m3=t3>=0; p3=(X[T[t3[m3]]]*b3[m3][...,None]).sum(1); n3=(normals(X,T)[T[t3[m3]]]*b3[m3][...,None]).sum(1); n3/=np.maximum(np.linalg.norm(n3,axis=1,keepdims=True),1e-9); y3=(p3-tr)@Rm/k; ty3=(y3[:,1]-e152[1])/fh; sel3=(ty3>.72)&(ty3<1.4)&(np.abs(y3[:,0])/fh<.5)&(n3[:,2]>.05)
p3=p3[sel3]; ph=np.c_[p3,np.ones(len(p3))]@C; ph=ph+rb(p3)*np.exp(-(np.min(np.linalg.norm(p3[:,None]-Kx[None,::20],axis=2),1)/.08)**2)[:,None]; uvp=np.clip(np.stack([ph[:,0]/photo.shape[1],ph[:,1]/photo.shape[0]],1),0,1); aw=tap(np.repeat(np.minimum(away,99)[...,None].astype('f4'),3,2),uvp)[:,0]; w3=sm(.05,.4,n3[sel3][:,2])*sm(.72,.8,ty3[sel3])*sm(-1,fpx*.02,aw-1); sk3=np.array(Image.open(S+f'gen/{name}_skin.png').convert('RGB')).astype('f4')/255; 
if os.environ.get('BALD'): cr=np.zeros((TX,TX),'f4'); cr.ravel()[np.flatnonzero(m3.ravel())]=sm(.66,.76,(y3[:,1]-e152[1])/fh); cr=nd.gaussian_filter(cr,4)[...,None]; l3=sk3.mean(-1,keepdims=True); fc3=np.median(fore,0); sk3=sk3*(1-cr)+fc3*(.9+.1*np.clip(l3/max(np.median(l3[cr>.9]),.05),.5,1.5))*cr
W3=np.zeros((TX,TX),'f4'); P3=np.zeros((TX,TX,3),'f4'); ii=np.flatnonzero(m3.ravel())[sel3]; W3.ravel()[ii]=w3; P3.reshape(-1,3)[ii]=tap(photo,uvp); W3=np.minimum(nd.gaussian_filter(W3,3)*1.3,np.where(W3>0,1,0))[...,None]; save(sk3*(1-W3)+P3*W3,S+f'gen/{name}_skin.png')
# the clean head withdraws under the shell
if len(bd):
    SB=bvh(V2,F2); q_,_,d_,_=nearest(SB,X); eb,_=cKDTree(V2[bd]).query(X); eb2,_=cKDTree(V2[bd]).query(q_); X=X-normals(X,T)*(.045*k*sm(.03,.16,np.minimum(eb,eb2)/k)*(d_/k<.09)*(~ears))[:,None]
from cards import cards; CV,CN,CU,CF,CC=cards(V2,F2,U2,hc,sv,sn,k,Rm,tr,X,T,HB,sex,tone=tone,hairy=hy); print('hair tone',tone,'light',len(F2),time.time()-t0)
from PIL import Image as _I; _I.fromarray((np.dstack([np.clip(hc,0,1),ha])*255+.5).astype('u1')).save(S+f'gen/{name}_hair.png'); save(hn,S+f'gen/{name}_hairn.png')
np.savez(S+f'gen/{name}_fit.npz',CV=CV,CN=CN,CU=CU,CF=CF,CC=CC,HV=V2,HF=F2,HU=U2,X=X,T=T,TU=TU,U=U,hair=hairc,skin=skin,outer=outer,ears=ears,k=k,Rm=Rm,tr=tr,vis=vis,scalp=scalp,used=used,L=Lx); print('done',time.time()-t0)
