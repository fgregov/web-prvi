import numpy as np, cv2, sys
def bgdiff(im, w=1010):
    a=im[:,:w]; lab=cv2.cvtColor(a.astype(np.float32)/255,cv2.COLOR_BGR2LAB); h=a.shape[0]
    g=lab[...,0]; m=cv2.blur(g,(15,15)); s=np.sqrt(np.maximum(cv2.blur(g*g,(15,15))-m*m,0)); chroma=np.hypot(lab[...,1]-np.median(lab[:,:12,1]),lab[...,2]-np.median(lab[:,:12,2]))
    good=(s<.9)&(chroma<4); good[int(h*.93):]&=(s[int(h*.93):]<.6)
    yy,xx=np.mgrid[0:h,0:w].astype(np.float32); u,v=xx/w*2-1,yy/h*2-1; X=np.stack([u**i*v**j for i in range(4) for j in range(7) if i+j<8],-1).reshape(-1,0+sum(1 for i in range(4) for j in range(7) if i+j<8))
    B=lab.reshape(-1,3); base=good.copy()
    for it in range(7):
        idx=np.flatnonzero(good)[::23]; c,*_=np.linalg.lstsq(X[idx],B[idx],rcond=None); d=lab-(X@c).reshape(h,w,3); e=np.sqrt((d[...,0]*.8)**2+(d[...,1]*1.7)**2+(d[...,2]*1.7)**2); good=base&(e<max(2.5,9-it*1.5))
    return e,d
def fg(im,t=5):
    e,d=bgdiff(im); h=im.shape[0]; c=np.hypot(d[...,1],d[...,2]); m=e>t
    yy=np.arange(h)[:,None]; m&=~((yy>h*.93)&(c<2.2)&(d[...,0]>-22))        # soft contact shadow on the floor
    m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3))); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5)))
    n,l,st,_=cv2.connectedComponentsWithStats(m); out=np.zeros_like(m)
    for i in range(1,n):
        if st[i,4]>4000: out[l==i]=1
    inv=1-out; n,l,st,_=cv2.connectedComponentsWithStats(inv)
    for i in range(1,n):
        if st[i,4]<900: out[l==i]=1
    return out
if __name__=='__main__':
    for f in sys.argv[1:]:
        im=cv2.imread(f); m=fg(im); k=f.split('/')[-1][:2]; cv2.imwrite(k+'m.png',m*255); v=im[:,:1010].copy(); v[m==0]=(255,0,255); cv2.imwrite(k+'v.png',v)
