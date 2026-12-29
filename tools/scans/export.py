# export.py : every head and body as the game reads them (bin + json), pictures as webp
import sys,json,os; sys.argv=[sys.argv[0]]+sys.argv[1:]
from com import *
from bake import *
import scipy.ndimage as nd
from PIL import Image
from scipy.spatial import cKDTree
OUT=os.environ.get('OUT','public/people/'); reset()
HEADS=['hero','sheriff','native','young','barman','gent','cattleman','lady','hostess','rosa','granny','miriam','nora','amos','silas','vale','clara','rusk']; BODS=['hero','coat','hand','barman','drifter','lady','hostess','granny']; SK={'lady','hostess','granny'}; FEM={'lady','hostess','rosa','granny','miriam','nora','clara'}
B=dict(hips=0,chest=1,head=2,ua0=3,ua1=4,fa0=5,fa1=6,th0=7,th1=8,sh0=9,sh1=10,ft0=13,ft1=14,hd0=15,hd1=16,fg0=17,fg1=18,to0=27,to1=28,clF=29,clB=30); F0=31
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
blob=bytearray(); meta={'bodies':[],'heads':[],'hands':{},'morphs':['jaw','up','lo','wide','pucker','press','smile','brow','frown','squint','blink']}
def put(a,ty):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(np.ascontiguousarray(a).astype(ty).tobytes()); return o
def dec(V,t,uv,n):
    me=bpy.data.meshes.new('d'); me.from_pydata(V.tolist(),[],t.tolist()); l=me.uv_layers.new(); l.data.foreach_set('uv',uv.astype('f4').ravel()); o=bpy.data.objects.new('d',me); bpy.context.scene.collection.objects.link(o); md=o.modifiers.new('d','DECIMATE'); md.ratio=min(1,n/len(t)); md.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); v=np.empty(len(e.vertices)*3,'f4'); e.vertices.foreach_get('co',v); v=v.reshape(-1,3).astype('f8'); F=np.empty(len(e.loop_triangles)*3,'i4'); e.loop_triangles.foreach_get('vertices',F); lo=np.empty(len(F),'i4'); e.loop_triangles.foreach_get('loops',lo); q=np.empty(len(e.loops)*2,'f4'); e.uv_layers[0].data.foreach_get('uv',q); q=q.reshape(-1,2)[lo].reshape(-1,3,2); F=F.reshape(-1,3); bpy.data.objects.remove(o); return v,F,q
def four(cols):
    """columns {bone: weight} → four strongest"""
    n__=len(next(iter(cols.values()))); cols=dict(cols); [cols.setdefault(q,np.zeros(n__)) for q in range(4) if len(cols)<4]
    b=np.array(list(cols)); w=np.stack([cols[x] for x in cols],1); i=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,i,1); ww/=np.maximum(ww.sum(1,keepdims=True),1e-9); q=np.round(ww*255).astype(int); q[:,0]+=255-q.sum(1); return b[i],q
def mesh(V,N,U,I,bi,bw,ao,K=None,C=None):
    e=dict(n=len(V),i=int(I.size),p=put(np.round(V*16000).clip(-32767,32767),'<i2'),q=put(np.round(N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)*127),'i1'),u=put(np.round(np.clip(U*[1,-1]+[0,1],0,1)*65535),'<u2'),b=put(bi,'u1'),w=put(bw,'u1'),x=put(I,'<u2'))
    m=np.zeros((len(V),4),'u1'); m[:,:3]=255 if C is None else np.round(np.clip(C,0,1)*255); m[:,3]=np.round(np.clip(ao,0,1)*255); e['c']=put(m,'u1')
    if K is not None: e['k']=put(K,'u1')
    return e
def split(V,F,U):
    key=np.concatenate([F.reshape(-1,1).astype('f8'),(U.reshape(-1,2)*8192).round()],1); q,fi,iv=np.unique(key,axis=0,return_index=True,return_inverse=True); return F.reshape(-1)[fi],U.reshape(-1,2)[fi],iv.reshape(-1,3)
def aoof(V,N,F,far=.55):
    A=bvh(V,F); rg=np.random.default_rng(2); d=rg.normal(size=(24,3)); d/=np.linalg.norm(d,axis=1,keepdims=True); o=np.zeros(len(V))
    for i in range(len(V)):
        D=np.where((d@N[i])[:,None]<0,-d,d); p=(V[i]+N[i]*.004); c=D@N[i]; h=0;t=0
        for j in range(24):
            if c[j]<.1: continue
            t+=c[j]; r=A.ray_cast(p.tolist(),D[j].tolist(),far); h+=c[j]*(1 if r[0] is None else min(1,r[3]/far*.8))
        o[i]=h/max(t,1e-6)
    return o
from regions import regions
REG=[]
which=sys.argv[1] if len(sys.argv)>1 else 'all'
for bi_,b in enumerate(BODS):
    f=S+f'gen/{b}_b.npz'
    if not os.path.exists(f): print('missing',b); continue
    Z=np.load(f); V,F,U,W0,BN=Z['V'],Z['F'],Z['U'],Z['W'],[str(x) for x in Z['BN']]; e={'name':b}
    U=np.asarray(U)
    # the chin of the person in the body scan hung in front of the collar: everything above the knot of the tie, in front of the neck, goes
    y_={'coat':1.510,'barman':1.512,'drifter':1.497}.get(b)
    if y_: c=V[F].mean(1); ok=~((c[:,1]>y_)&(c[:,2]>.02)&(np.abs(c[:,0])<.12)); print(b,'chin',int((~ok).sum())); F=F[ok]; U=U[ok]
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    E_=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); n_=len(V); lb=cc(coo_matrix((np.ones(len(E_)),(E_[:,0],E_[:,1])),(n_,n_)),False)[1]
    my=np.full(lb.max()+1,9.); np.minimum.at(my,lb,V[:,1]); ok=my[lb[F[:,0]]]<1.47; print(b,'loose',int((~ok).sum())); F=F[ok]; U=U[ok]
    # torn borders of collars, cuffs and hems are drawn into even lines; the opening for the neck becomes a ring
    E_=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1); u_,c_=np.unique(E_,axis=0,return_counts=True); bd=u_[c_==1]; V=V.astype('f8').copy(); dg=np.bincount(bd.ravel(),minlength=n_)
    zc=-.012; nk=np.unique(bd); rr=np.hypot(V[nk,0],V[nk,2]-zc); nk=nk[(V[nk,1]>1.42)&(rr<.13)]; V0_=V.copy()
    if len(nk)>8:
        an=np.arctan2(V[nk,0],V[nk,2]-zc); r_=np.hypot(V[nk,0],V[nk,2]-zc); yy=V[nk,1]
        for a_ in np.linspace(-np.pi,np.pi,25)[:-1]:
            dd=np.abs((an-a_+np.pi)%(2*np.pi)-np.pi); w=dd<.45
            if w.sum()<3: continue
            sel=dd<=np.pi/24+1e-6; my_,mr=np.percentile(yy[w],55),np.percentile(r_[w],50); ny=np.clip(yy[sel],my_-.012,my_+.007); nr=np.clip(r_[sel],mr-.01,mr+.006); V[nk[sel],1]=ny; V[nk[sel],0]=np.sin(an[sel])*nr; V[nk[sel],2]=np.cos(an[sel])*nr+zc
        dl=V[nk]-V0_[nk]; tr_=cKDTree(V0_[nk]); d_,i__=tr_.query(V0_); m_=(d_<.03)&(d_>0); V[m_]+=dl[i__[m_]]*(1-d_[m_]/.03)[:,None]
    for q_ in range(16):
        su=np.zeros((n_,3)); np.add.at(su,bd[:,0],V[bd[:,1]]); np.add.at(su,bd[:,1],V[bd[:,0]]); i_=dg==2; lm=.55 if q_%2==0 else -.42; V[i_]+=lm*(su[i_]/2-V[i_])
    N0=normals(V,F)
    if b in('granny','barman'): # the apron lies clearly over what is under it
        rm_=regions(b,V,F,U,np.array(Image.open(S+f'gen/{b}_bc.png').convert('RGB')).astype('f4')/255)[0]; k_=rm_.shape[0]; ap=np.zeros(len(V)); ct_=np.zeros(len(V)); q_=rm_[np.clip(((1-U[...,1])*k_).astype(int),0,k_-1),np.clip((U[...,0]*k_).astype(int),0,k_-1)]; np.add.at(ap,F.ravel(),(q_==3).ravel()*1.); np.add.at(ct_,F.ravel(),1); ap/=np.maximum(ct_,1); lo_=(V[:,1]<1.04)&(np.abs(V[:,0])<.34)
        A_=bvh(V,F); hit=np.array([A_.ray_cast((V[i]+N0[i]*.003).tolist(),N0[i].tolist(),.03)[0] is not None for i in range(len(V))])
        V=V+N0*((ap>.5)&lo_&~hit)[:,None]*.007-N0*(hit&lo_)[:,None]*.016; print(b,'apron',(ap>.5).sum(),'covered',(hit&lo_).sum())
    N0=normals(V,F); ao0=aoof(V,N0,F)
    def weights(V,W0,near):
        c={B[n]:W0[:,i].copy() for i,n in enumerate(BN)}; x,y,z=V.T; arms=sum(c[B[k+s]] for k in('ua','fa','hd') for s in '01')
        c[B['chest']]=c[B['chest']]+c.pop(B['head'])
        if b in SK:
            # a skirt hangs from the hips, is pushed by the knees and swings from two free bones
            t=np.clip((.9-y)/.36,0,1)*.85; s=np.clip((.5-y)/.3,0,1)*.75; l=sm(-.13,.13,x); tr=1-np.clip(arms,0,1); lo=(y<.98)*tr; foot=(y<.13)*(np.hypot(x,z)<.2)
            up=y>.5; h_=np.where(up,1-t,.15); thl=np.where(up,t*l,(1-s)*l*.85); thr=np.where(up,t*(1-l),(1-s)*(1-l)*.85); shl=np.where(up,0,np.where(l>.5,s*.85,0)); shr=np.where(up,0,np.where(l<=.5,s*.85,0)); k=sm(.86,.5,y)*(.3 if near else 0)
            tk=sm(.98,1.2,y); g={B['hips']:np.where(y>.9,1-tk,h_*(1-k)),B['chest']:np.where(y>.9,tk,0),B['th0']:np.where(y>.9,0,thl*(1-k)),B['th1']:np.where(y>.9,0,thr*(1-k)),B['sh0']:np.where(y>.9,0,shl*(1-k)),B['sh1']:np.where(y>.9,0,shr*(1-k)),B['clF']:k*(z>=0),B['clB']:k*(z<0)}
            m_=np.clip((1.0-y)/.06,0,1)*tr
            for q in set(c)|set(g): c[q]=c.get(q,0)*(1-m_)+g.get(q,0)*m_
        else:
            if near and b=='coat':
                ax=np.minimum(np.hypot(np.abs(x)-.095,z),9); k=sm(.88,.6,y)*sm(.085,.12,ax)*(y>.4)*(1-np.clip(arms,0,1))*.6
                for q in list(c): c[q]=c[q]*(1-k)
                c[B['clF']]=k*(z>=0); c[B['clB']]=k*(z<0)
            for s,q in (('0',0),('1',1)):
                a=c[B['ft'+s]]; t=sm(.085,.125,z)*(y<.12) if near else np.zeros(len(y)); c[B['to'+s]]=a*t; c[B['ft'+s]]=a*(1-t)
        return four(c)
    v,u,I=split(V,F,U); wb,ww=weights(V,W0,True); e['near']=mesh(V[v],N0[v],u,I,wb[v],ww[v],ao0[v])
    FV,FF,FU=dec(V,F,U,1500); wi=cKDTree(V).query(FV)[1]; Nf=N0[wi]; v,u,I=split(FV,FF,FU); wb,ww=weights(FV,W0[wi],False); e['far']=mesh(FV[v],Nf[v],u,I,wb[v],ww[v],ao0[wi][v])
    # where cloth and neck are: for pieces that are put on (belts, badges, scarves)
    prof=[]
    tr=np.isin(np.argmax(W0,1),[BN.index('hips'),BN.index('chest')])
    for y in np.arange(.94,1.52,.02):
        q=tr&(np.abs(V[:,1]-y)<.018); r=[]
        for a in range(16):
            t=a/16*2*np.pi; d=V[q]@np.array([np.sin(t),0,np.cos(t)]); off=np.abs(V[q]@np.array([np.cos(t),0,-np.sin(t)]))<.045; r.append(float(d[off].max()) if off.any() else 0.)
        prof.append([round(x,4) for x in r])
    cb=np.array(Image.open(S+f'gen/{b}_bc.png').convert('RGB')).astype('f4')/255; rg_,mean,_=regions(b,V,F,U,cb); REG.append(rg_); e['mean']=mean
    e['ring']=prof; meta['bodies'].append(e); print(b,e['near']['n'],e['near']['i']//3,e['far']['n'],e['far']['i']//3,flush=True)
    im=Image.open(S+f'gen/{b}_bc.png').convert('RGB'); im.save(OUT+f'body{bi_}.webp',quality=82,method=5)
    n=np.array(Image.open(S+f'gen/{b}_bn.png').convert('RGB').resize((1024,1024),Image.LANCZOS)); r=np.array(Image.open(S+f'gen/{b}_br.png').convert('L').resize((1024,1024),Image.LANCZOS)); n[...,2]=r; Image.fromarray(n).save(OUT+f'relief{bi_}.webp',quality=84,method=5)
Image.fromarray(np.concatenate(REG)*32).save(OUT+'zones.png',optimize=True)
D=[]; base=0
for hi,h in enumerate(HEADS):
    f=S+f'gen/{h}_H.npz'
    if not os.path.exists(f): print('missing',h); continue
    Z=np.load(f); e={'name':h,'fem':h in FEM}
    for p in 'nf':
        V,N,U,K,C,A,W,I=[Z[p+q] for q in 'VNUKCAWI']; hair=np.isin(K,[1,2]); V=V.copy()
        if h=='miriam': # painted hair on the skin goes under the modelled hair, which has the look of strands
            Hc=np.array(Image.open(S+f'gen/{h}_H.png').convert('RGB'))/255.; r_=Hc.shape[0]; dk=Hc[np.clip(((1-U[:,1])*r_).astype(int),0,r_-1),np.clip((U[:,0]*r_).astype(int),0,r_-1)].mean(1)<.3; se=np.flatnonzero((K==0)&(V[:,1]>1.735)&(V[:,2]>-.04)&dk); SH=bvh(V,I[K[I[:,0]]==1]); mv=0
            for i in se:
                q=SH.ray_cast((V[i]+N[i]*.004).tolist(),(-N[i]).tolist(),.05)
                if q[0] is not None: V[i]=V[i]-N[i]*(q[3]+.002)*sm(1.735,1.75,V[i,1]); mv+=1
            print('under the hair',mv)
        nk=(K==0)&(V[:,1]<1.6); lw=nk&(V[:,1]<1.5); c0=[np.median(V[lw,0]),(V[lw,2].min()+V[lw,2].max())/2] if lw.sum()>20 else [0.,-.012]; dx,dz=V[:,0]-c0[0],V[:,2]-c0[1]; rr=np.maximum(np.hypot(dx,dz),1e-5); lim=(.058 if h in FEM else .066)+sm(1.525,1.6,V[:,1])*.034; bk=nk&(rr>lim)*(1>0)&(np.arctan2(np.abs(dx),dz)>1.15); f_=np.where(bk,(lim+(rr-lim)*.12)/rr,1); V[:,0]=c0[0]+dx*f_; V[:,2]=c0[1]+dz*f_; print(h,'neck drawn in',int(bk.sum())); drop=hair[I[:,0]]&(V[I][:,:,1].min(1)<1.535); I=I[~drop]
        # loose crumbs of the hair shell
        sh=K[I[:,0]]==1; s_=I[sh]; vv=np.unique((V*20000).round(),axis=0,return_inverse=True)[1].ravel(); co=components(vv[s_],vv.max()+1); cn=np.bincount(co[vv[s_][:,0]]); bad=np.zeros(len(I),bool); bad[np.flatnonzero(sh)]=cn[co[vv[s_][:,0]]]<max(20,.04*len(s_)); I=I[~bad]
        us=np.unique(I); mp=np.zeros(len(V),int); mp[us]=np.arange(len(us)); I=mp[I]; V,N,U,K,C,A,W=[x[us] for x in (V,N,U,K,C,A,W)]
        wq=np.round(W*255).astype(int); bi=np.zeros((len(V),4),int); bi[:,0]=2; bi[:,1]=1; bw=np.zeros((len(V),4),int); bw[:,0]=wq; bw[:,1]=255-wq
        e['near' if p=='n' else 'far']=mesh(V,N,U,I,bi,bw,A,K,C)
        if p=='n': d=Z['nD'][:,us]; e['m']=base; D.append(d); base+=len(us)
    FT=np.load(S+f'gen/{h}_fit.npz'); e['skin']=[round(float(x),4) for x in FT['skin']**2.2]; hz=np.array(Image.open(S+f'gen/{h}_hair.png').convert('RGB')).reshape(-1,3)/255.; e['hair']=[round(float(x),4) for x in np.median(hz,0)**2.2]
    meta['heads'].append(e); print(h,e['near']['n'],e['near']['i']//3,e['far']['n'],e['far']['i']//3,flush=True)
    Image.open(S+f'gen/{h}_H.png').save(OUT+f'head{hi}.webp',quality=84,method=5,exact=True)
    hr=Image.open(S+f'gen/{h}_hair.png').convert('RGBA'); hr.save(OUT+f'hair{hi}.webp',quality=80,method=5,exact=True)
    Image.open(S+f'gen/{h}_hairn.png').convert('RGB').resize((1024,1024),Image.LANCZOS).save(OUT+f'hairn{hi}.webp',quality=78,method=5)
Image.open(S+'gen/strand.png').convert('RGBA').resize((1024,1024),Image.LANCZOS).save(OUT+'strand.webp',quality=84,method=5,exact=True)
# morphs: half floats would be wasteful, a hundredth of a millimetre is plenty
D=np.concatenate(D,1); print('morph',D.shape,np.abs(D).max()); mx=np.abs(D).max((1,2)); D8=np.round(np.sign(D)*np.sqrt(np.abs(D)/mx[:,None,None])*127).astype('i1'); meta['morph']={'max':[round(float(x),5) for x in mx],'n':D.shape[1],'at':put(D8.transpose(1,0,2),'i1')}
import pickle; HT=pickle.load(open(S+'gen/hats.pkl','rb')); meta['hats']={}
for i_,(n_,r) in enumerate(HT.items()):
    e={'col':[round(float(x),4) for x in r['col']**2.2]}
    for lv,p in (('near','n'),('far','f')):
        V=r[p+'V']*[.965,.97,.965]+[0,1.75,-.002]; N=normals(V,r[p+'T']); uu=np.clip(r[p+'U'],.002,.998)*[.5,1/3]+[(i_%2)*.5,1-(i_//2+1)/3]; v,u,I=split(V,r[p+'T'],uu); b_=np.zeros((len(v),4),int); b_[:,0]=2; w_=np.zeros((len(v),4),int); w_[:,0]=255; ao=aoof(V,N,r[p+'T'],.12); e[lv]=mesh(V[v],N[v],u,I,b_,w_,ao[v],np.full(len(v),7))
    meta['hats'][n_]=e
Image.open(S+'gen/hats_a.png').convert('RGB').save(OUT+'hats.webp',quality=84,method=5)
for sx in('male','female'):
    Z=np.load(S+f"gen/{'hero' if sx=='male' else 'lady'}_H.npz"); J=json.load(open(S+f'gen/hand_{sx}.json')); H={'joints':J}
    for lv,p in (('near','h0'),('far','h1')):
        V,T,U,W=Z[p+'V'],Z[p+'T'],Z[p+'U'],Z[p+'W']; N=normals(V,T); v,u,I=split(V,T,U)
        # the sleeve hides the wrist, so the wrist follows the forearm
        w=W.copy(); fa=sm(.93,.965,V[:,1]); c={B['hd0']:w[:,0]*(1-fa),B['fa0']:w[:,0]*fa}
        if lv=='near':
            for q in range(10): c[F0+q]=w[:,1+q]
        else: k=sm(.85,.826,V[:,1]); r=w[:,1:].sum(1); c={B['hd0']:(1-k)*(1-fa),B['fa0']:fa,B['fg0']:k}
        b_,q_=four(c); H[lv]=mesh(V[v],N[v],u,I,b_[v],q_[v],np.ones(len(v)),np.zeros(len(v),int))
    meta['hands'][sx]=H
open(OUT+'cast.bin','wb').write(blob); json.dump(meta,open(OUT+'cast.json','w'),separators=(',',':')); print('bin',len(blob)/1e6,'json',os.path.getsize(OUT+'cast.json'),'pictures',sum(os.path.getsize(OUT+x) for x in os.listdir(OUT))/1e6)
