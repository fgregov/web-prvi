# which cloth is what: every texel goes to the sample whose colour it is nearest to, within the heights where that piece can be
from com import *; from bake import raster,components; import scipy.ndimage as nd; from PIL import Image
BODS=['hero','coat','hand','barman','drifter','lady','hostess','granny']
# region, probe (x,y,front/back/side), lowest, highest height, how far from the axis at most
R={'hero':[(3,(.2,1.3,1),.6,1.6),(3,(.12,1.1,1),.6,1.6),(2,(.03,1.16,1),.95,1.5),(7,(0,1.4,1),1.2,1.62),(5,(.095,.6,1),.12,1.0),(5,(.095,.6,-1),.12,1.0),(6,(.095,.05,1),0,.16),(6,(0,1.0,1),.93,1.04)],
'coat':[(3,(.2,1.3,1),.4,1.6),(3,(0,1.2,-1),.4,1.6),(2,(.04,1.15,1),.95,1.45),(4,(.035,1.47,1),1.3,1.6),(7,(0,1.4,1),1.28,1.5),(5,(.095,.4,1),.1,.95),(6,(.095,.05,1),0,.13)],
'hand':[(4,(.1,1.25,1),1.0,1.6),(4,(.03,1.15,-1),1.0,1.6),(1,(.2,1.0,1),.85,1.2),(5,(.095,.6,1),.1,1.02),(5,(.095,.6,-1),.1,1.02),(6,(.095,.05,1),0,.14),(6,(0,1.01,1),.95,1.5),(7,(0,1.42,1),1.25,1.6)],
'barman':[(3,(0,1.2,1),.45,1.45),(3,(0,.8,1),.45,1.45),(2,(.13,1.35,1),1.0,1.55),(2,(0,1.3,-1),1.0,1.55),(4,(.2,1.3,1),1.0,1.5),(1,(.2,.95,1),.8,1.0),(5,(.095,.4,1),.08,1.05),(5,(.095,.6,-1),.08,1.05),(6,(.095,.05,1),0,.12),(7,(0,1.46,1),1.4,1.6)],
'drifter':[(3,(.2,1.3,1),.8,1.6),(3,(0,1.2,-1),.8,1.6),(4,(0,1.2,1),1.0,1.6),(5,(.12,.3,1),.05,.96),(5,(.095,.6,-1),.05,.93),(5,(.13,.6,1),.05,.93),(6,(.095,.05,1),0,.1),(7,(0,1.46,1),1.3,1.6)],
'lady':[(4,(.0,1.25,1),.1,1.6),(4,(0,1.25,-1),.1,1.6),(5,(0,.5,1),.05,1.05),(5,(0,.5,-1),.05,1.05),(6,(.095,.04,1),0,.1),(6,(0,1.075,1),1.05,1.11)],
'hostess':[(4,(.05,1.25,1),.14,1.6),(4,(0,.6,1),.14,1.5),(4,(0,.6,-1),.14,1.5),(4,(.2,1.2,1),.8,1.5),(6,(.095,.05,1),0,.2)],
'granny':[(4,(.2,1.2,1),.2,1.5),(4,(.15,.5,-1),.2,1.5),(3,(0,.7,1),.3,1.1),(7,(.1,1.42,1),1.2,1.65),(6,(.095,.05,1),0,.25)]}
def regions(b,V,F,U,C,N=512,show=False):
    pu=np.concatenate([U.reshape(-1,2)*N,np.zeros((len(F)*3,1))],1); pu[:,1]=N-pu[:,1]; ti,bc,_=raster(pu,np.arange(len(F)*3).reshape(-1,3),(N,N)); m=ti>=0; P=(V[F[ti[m]]]*bc[m][...,None]).sum(1); k=C.shape[0]//N; c=C.reshape(N,k,N,k,3).mean((1,3))[m]; c=c**.5
    lum=c.mean(1); f=np.c_[c*.5+.5*lum[:,None]*0,(c[:,0]-c[:,1])*2.2,(c[:,1]-c[:,2])*2.2]
    D=np.full((len(P),8),9.); info=[]
    for rg,(x,y,s),lo,hi in R[b]:
        best=[]
        for e in (1,-1):
            q=(np.hypot(P[:,0]-x*e,P[:,1]-y)<.03); 
            if q.sum()<6: q=(np.hypot(P[:,0]-x*e,P[:,1]-y)<.06)
            if q.sum()<6: continue
            z=P[q,2]*s; best.append(np.flatnonzero(q)[z>np.percentile(z,70)])
            if x==0: break
        i=np.concatenate(best) if best else np.zeros(0,int)
        if not len(i): info.append((rg,'none')); continue
        r=np.median(f[i],0); d=np.linalg.norm(f-r,axis=1); d[(P[:,1]<lo)|(P[:,1]>hi)]=9;
        if rg==1 and y<1.3: d[np.abs(P[:,0])<.158]=9
        if b=='barman' and rg==1: d[np.abs(P[:,0])<.2]=9
        if rg==7: d[P[:,1]<1.1]=9
        if b=='coat' and rg==2: d[(np.abs(P[:,0])>.12)|(P[:,2]<0)]=9
        if b=='coat' and rg==3: d[(P[:,1]>1.0)&(np.abs(P[:,0])<.06)&(P[:,2]>0)&(P[:,1]<1.42)]=9
        if b=='coat' and rg==5: d[(P[:,1]>.6)&((P[:,2]<.03)|(np.abs(P[:,0])>.1))]=9
        D[:,rg]=np.minimum(D[:,rg],d); info.append((rg,(np.median(c[i],0)**2).round(3).tolist()))
    g=D.argmin(1); g[D.min(1)>.6]=0;
    if b=='coat': g[(g==0)&(P[:,1]>.25)&(P[:,1]<1.44)]=3; g[(g==5)&((P[:,1]>.95)|(np.abs(P[:,0])>.2))]=3
    if b=='lady': g[(g==0)|(g==6)&(P[:,1]>.3)&((P[:,1]<1.05)|(P[:,1]>1.12))|(g==4)&(P[:,1]<1.045)&(np.abs(P[:,0])<.13)]=5
    if b=='coat': g[(g==6)&(P[:,1]>.35)|(g==2)&(np.abs(P[:,0])>.15)]=3
    if b=='lady': g[(g==5)&(P[:,1]>1.2)]=4
    O=np.zeros((N,N),int); O[m]=g; 
    # votes of the neighbourhood
    best=np.zeros((N,N)); out=O.copy()
    for r in range(8):
        w=nd.gaussian_filter(((O==r)&m).astype('f4'),2.2); q=w>best; best[q]=w[q]; out[q]=r
    hole=np.zeros((N,N),bool)
    for r in range(8): # buttons and stains are not a garment of their own
        lb,n=nd.label((out==r)&m); sz=np.bincount(lb.ravel(),minlength=n+1); hole|=(sz[lb]<(110 if r!=7 else 40))&(lb>0)
    good=m&~hole; i=nd.distance_transform_edt(~good,return_distances=False,return_indices=True); out=np.where(hole,out[i[0],i[1]],out)
    # and neighbours on the body, not on the picture, have the last word
    from scipy.spatial import cKDTree
    o_=out[m]; gd=good[m]; tr=cKDTree(P[gd]); go=o_[gd]
    for rr_ in range(3):
        ix=np.concatenate([tr.query(P[s:s+60000],k=61,workers=2)[1] for s in range(0,len(P),60000)]); vt=np.stack([(go[ix]==r).mean(1) for r in range(8)],1); o_=np.where(vt.max(1)>.5,vt.argmax(1),o_); go=o_[gd]
    if b=='coat': o_[(o_==6)&(P[:,1]>.35)|(o_==2)&(np.abs(P[:,0])>.15)|(o_==5)&(P[:,1]>.95)]=3
    out[m]=o_
    i=nd.distance_transform_edt(~m,return_distances=False,return_indices=True); out=out[i[0],i[1]]; lin=C.reshape(N,k,N,k,3).mean((1,3))**2.2; mean=[[round(float(x),4) for x in lin[m&(out==r)].mean(0)] if (m&(out==r)).sum()>60 else None for r in range(8)]
    return out.astype('u1'),mean,info
if __name__=='__main__':
    pal=np.array([[.1,.1,.1],[1,.7,.5],[.2,.7,.2],[.9,.3,.2],[.9,.9,.2],[.2,.4,1],[.5,.25,.1],[1,.2,1]]); o=[]
    for b in sys.argv[1:]:
        Z=np.load(S+f'gen/{b}_b.npz'); C=np.array(Image.open(S+f'gen/{b}_bc.png').convert('RGB')).astype('f4')/255; r,mean,info=regions(b,Z['V'],Z['F'],Z['U'],C); print(b,info); 
        cf=pal[r]; V=Z['V'];F=Z['F'];U=Z['U']; ims=[]
        for tex,ry in ((C,0),(cf,0),(C,180),(cf,180)):
            a=math.radians(ry); Q=V@np.array([[math.cos(a),0,-math.sin(a)],[0,1,0],[math.sin(a),0,math.cos(a)]]); p=np.stack([Q[:,0]*300+130,520-Q[:,1]*320,Q[:,2]*300],1); ti,bc,_=raster(p,F,(530,260)); im=np.ones((530,260,3)); q=ti>=0; uu=(U[ti[q]]*bc[q][...,None]).sum(1); im[q]=tap(tex.astype('f4')[::-1],uu); ims.append(im)
        o.append(np.concatenate(ims,1))
    o=[np.concatenate(o[i:i+2]+([np.ones_like(o[0])] if len(o[i:i+2])<2 else []),1) for i in range(0,len(o),2)]; save(np.concatenate(o,0),S+'gen/x2.png')
