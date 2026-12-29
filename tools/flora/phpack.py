"""Packs the pictures of phatlas.py into public/flora/leaves.webp (colour, alpha) and leaves_n.webp (normal x, y), 4 x 4 cells."""
import sys, numpy as np, cv2; from PIL import Image
out=sys.argv[1]; S=1024
CELLS=['leaf0','leaf1','pine0','pine1','grass','seed','short','reed','sage','sage2',('fl2','fl3','fl0','fl1'),'weed','leaf2','spray','grass','short']
lin=lambda a: np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4).astype(np.float32); srgb=lambda a: np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-6)**(1/2.4)-.055)
def get(n,s):
    im=[np.asarray(Image.open(f'fl/{n}{k}.png').convert('RGBA').resize((s,s),Image.LANCZOS),np.float32)/255 for k in ('','_n')]; c,q=im; a=c[:,:,3:].copy(); return c[:,:,:3]/np.maximum(a,.02),q[:,:,:3]/np.maximum(q[:,:,3:],.02),a[:,:,0]
C=np.zeros((4*S,4*S,3),np.float32); A=np.zeros((4*S,4*S),np.float32); Q=np.full((4*S,4*S,3),.5,np.float32)
for i,n in enumerate(CELLS):
    r,c=divmod(i,4)
    if isinstance(n,tuple):
        col=np.zeros((S,S,3),np.float32); nor=np.full((S,S,3),.5,np.float32); al=np.zeros((S,S),np.float32); h=S//2
        for k,m in enumerate(n): x,y=(k%2)*h,(k//2)*h; col[y:y+h,x:x+h],nor[y:y+h,x:x+h],al[y:y+h,x:x+h]=get(m,h)
        keep=True
    else: col,nor,al=get(n,S); keep=False
    if i>13: col,nor,al=col[:,::-1],nor[:,::-1]*np.array([-1,1,1])+np.array([1,0,0]),al[:,::-1]
    if n in ('leaf0','leaf1','leaf2'):   # only the main clump, no floating pieces
        k,lab,st,_=cv2.connectedComponentsWithStats((cv2.dilate(al,np.ones((9,9)))>.2).astype(np.uint8)); big=1+np.argmax(st[1:,4]); al=al*(lab==big)
    m=np.clip(al,0,1); col=np.clip(col,0,1); l=lin(col)
    if not keep:
        mean=(l*m[:,:,None]).sum((0,1))/m.sum(); d=l/np.maximum(mean,1e-3); g=d.mean(2,keepdims=True); l=(g+(d-g)*.75)*.36
        if n=='sage': l=l*.95
    # Colours run on past the outline, so that distant levels do not pick up dark rims
    for tgt in ('l','nor'):
        v=l if tgt=='l' else nor; w=(m>.35).astype(np.float32); acc=v*w[:,:,None]; res=acc.copy(); fill=w.copy()
        for s in (2,6,18,60,200):
            z=1 if s<4 else 4 if s<20 else 16; g=lambda a: cv2.resize(cv2.GaussianBlur(cv2.resize(a,(S//z,S//z),interpolation=cv2.INTER_AREA),(0,0),s/z),(S,S),interpolation=cv2.INTER_LINEAR); b=g(acc); bw=g(w); ok=(fill<.5)&(bw>1e-3); res[ok]=(b/np.maximum(bw,1e-6)[:,:,None])[ok]; fill[ok]=1
        if tgt=='l': l=res
        else: nor=np.where(fill[:,:,None]>.5,res,.5)
    y,x=r*S,c*S; C[y:y+S,x:x+S]=np.clip(srgb(l),0,1); A[y:y+S,x:x+S]=m; Q[y:y+S,x:x+S]=nor
print([round(float((A[r*S:r*S+S,c*S:c*S+S]>.42).mean()),4) for r in range(4) for c in range(4)])
Image.fromarray((C*255+.5).astype(np.uint8)).save(out+'/leaves.webp',quality=80,method=5); Image.fromarray((A*255+.5).astype(np.uint8)).save(out+'/leaves_a.webp',quality=70,method=5); q=np.dstack([Q[:,:,:2],np.full(A.shape,.5)]); Image.fromarray((np.clip(q,0,1)*255+.5).astype(np.uint8)).resize((2*S,2*S),Image.LANCZOS).save(out+'/leaves_n.webp',quality=78,method=5)
o=Image.new('RGB',(1600,1600),(130,120,100)); im=Image.open(out+'/leaves.webp').resize((1600,1600)); o.paste(im,(0,0),Image.open(out+'/leaves_a.webp').convert('L').resize((1600,1600))); o.save('x.jpg',quality=85)
