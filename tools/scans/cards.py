from com import *; from scipy.spatial import cKDTree
from PIL import Image
def strands():
    """one picture with eight locks: colour is the shade of single hairs (1 = as given), alpha their shape; roots at the bottom row"""
    rng=np.random.default_rng(5); W,H=1024,512; A=np.zeros((H,W)); C=np.ones((H,W))*.8; cell=W//8
    for c in range(8):
        n=[46,40,34,30,24,18,12,8][c]; 
        for i in range(n):
            x0=rng.normal(0,.2); x1=x0*rng.uniform(.3,1.1)+rng.normal(0,.12); b=rng.normal(0,.09); L=rng.uniform(.7,1) if i>4 else 1; sh=rng.uniform(.55,1.25); w=rng.uniform(1.6,3.4)
            for y in range(int(H*L)):
                t=y/H; x=(.5+x0*(1-t)+x1*t+b*math.sin(t*3.1+i))*cell; wd=w*(1-(t/L)**3*.8); x=min(max(x,3),cell-4); a=int(x-wd/2); r=H-1-y
                for q in range(a-1,int(x+wd/2)+2):
                    cov=max(0,min(1,wd/2+.5-abs(q+.5-x)))
                    if 0<=q<cell and cov>0:
                        k=c*cell+q; 
                        if cov>=A[r,k]*.6: C[r,k]=sh*(1-.12*abs(q+.5-x))
                        A[r,k]=max(A[r,k],cov)
    img=np.zeros((H,W,4)); img[...,:3]=np.clip(C[...,None]*.78,0,1); img[...,3]=A; Image.fromarray((img*255).astype('u1')).save(S+'gen/strand.png')
def cards(V,F,U,tex,sv,sn,k,Rm,tr,X,T,HB,sex,n=300,L=.62,W=.2,seed=1,line=(),tone=None,hairy=None):
    """locks of hair on the solid shape; they run the way the strands of the scan run"""
    if not os.path.exists(S+'gen/strand.png'): strands()
    rng=np.random.default_rng(seed); N=normals(V,F); ar=np.linalg.norm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),axis=1); B=bvh(V,F); tree=cKDTree(sv); up=Rm@np.array([0,1.,0]); fw=Rm@np.array([0,0,1.]); top=V[np.argmax(V@up)]
    import scipy.ndimage as nd; soft0=nd.uniform_filter(tex,(25,25,1))
    pick=[]; tries=rng.choice(len(F),n*12,p=ar/ar.sum()); pts=[]; mind=np.sqrt(ar.sum()/2/n)*.75
    for f in tries:
        w=rng.dirichlet((1,1,1)); p=w@V[F[f]]
        if hairy is not None and w@hairy[F[f]]<.6: continue
        if (w@N[F[f]])@fw>.42: continue
        if pts and np.min(np.linalg.norm(np.array(pts)-p,axis=1))<mind: continue
        pts.append(p); pick.append((f,w)); 
        if len(pts)>=n: break
    # the hairline: locks that grow out of the skin of the forehead and temples and run back under the rest
    if len(line):
        ln_=np.asarray(line); la=np.linalg.norm(np.cross(X[ln_[:,1]]-X[ln_[:,0]],X[ln_[:,2]]-X[ln_[:,0]]),axis=1); NX=normals(X,T)
        for f in rng.choice(len(ln_),90,p=la/la.sum()): w=rng.dirichlet((1,1,1)); pts.append(w@X[ln_[f]]); pick.append((ln_[f],w))
    def flow(p,nr):
        i=tree.query_ball_point(p,.05*k); ff=min(1,max(0,(nr@fw-.25)/.4)); g=-up*(.8-1.7*ff)-fw*.6+(p-top)*(.6/k*.3); g=g-nr*(g@nr); g/=np.linalg.norm(g)+1e-9
        if len(i)<25: return g
        m=sn[i]; m=m[(m@nr)>.1]
        if len(m)<20: return g
        e1=np.cross(nr,g); e1/=np.linalg.norm(e1)+1e-9; e2=np.cross(e1,nr); q=np.stack([m@e1,m@e2],1); q=q-q.mean(0); w,v=np.linalg.eigh(q.T@q); con=1-w[0]/max(w[1],1e-9); d=e1*v[0,0]+e2*v[1,0]; d=d if d@g>0 else -d; d=d*con*1.2+g*.6; return d/np.linalg.norm(d)
    cv,cn,cu,cf,cc=[],[],[],[],[]
    Bt=bvh(V,F)
    def hair_at(p): q=Bt.find_nearest(p.tolist()); t=F[q[2]]; return bary(np.array(q[0])[None],V[t[0]][None],V[t[1]][None],V[t[2]][None])[0]@hairy[t]>.5
    h,wd=tex.shape[:2]
    for (f,w),p in zip(pick,pts):
        edge=not np.isscalar(f) and np.ndim(f)>0; nr=w@(NX[f] if edge else N[F[f]]); nr/=np.linalg.norm(nr)+1e-9; col=tone*rng.uniform(1,1.35) if edge else tone*np.clip(tap(tex,((w@U[f])*[1,-1]+[0,1])[None])[0].mean()/max(tone.mean(),.01),.6,1.7); BB=HB if edge else B; var=rng.uniform(.95,1.4); ln=L*k*(rng.uniform(.4,.8) if edge else rng.uniform(.6,1.2)); wi=W*k*rng.uniform(.7,1.3); sl=rng.choice(8,p=[.05,.07,.1,.13,.17,.18,.16,.14]); seg=4; d=None; pos=p-nr*.03*k; o=len(cv); lift=rng.uniform(.015,.05)*k if edge else rng.uniform(.03,.09)*k; hits=0
        for j in range(seg+1):
            q=BB.find_nearest(pos.tolist()); b=np.array(q[0]); m=np.array(q[1]); m=m if m@nr>-.2 else -m; fl=flow(b,m); d=fl if d is None else (d*.45+fl*.55); d=d-m*(d@m); d/=np.linalg.norm(d)+1e-9; t=j/seg; c=b+m*(lift*(1-(2*t-.9)**2*.55)+(.02*k*t*t)); side=np.cross(d,m); side/=np.linalg.norm(side)+1e-9; tw=rng.normal(0,.15); side=side+m*tw
            for e in (-1,1): cv.append(c+side*e*wi/2*(1-.25*t)); mm=m+side*e*.35; cn.append(mm/np.linalg.norm(mm)); cu.append([(sl+.5+e*.47)/8,.004+t*.992]); cc.append(col*var*(.75+.25*min(1,t*2.5)))
            hits+=hairy is None or hair_at(b); pos=b+d*ln/seg
        if hits<seg+1-(nr@fw<-.1) or pos@fw>max(p@fw,0)+.05*k and nr@fw>.1: del cv[o:],cn[o:],cu[o:],cc[o:]; continue
        for j in range(seg): a=o+j*2; cf+=[[a,a+1,a+3],[a,a+3,a+2]]
    return np.array(cv),np.array(cn),np.array(cu),np.array(cf),np.clip(np.array(cc),0,1)
