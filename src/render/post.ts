import * as THREE from 'three';
import { air, Pass, SKYLUT, target } from './air';
import { light } from './material';

/** What the picture chain does at each preset; every field has its own control in the settings. */
export interface Look {
  aa: 'off' | 'fxaa' | 'msaa' | 'taa'; /** Slices and steps of the occlusion search; 0 turns it off. */ ao: 0 | 1 | 2 | 3; /** Light that bounces off what is on the screen. */ bounce: boolean;
  /** Steps of light shafts through the air; 0 = none. */ shafts: number; /** Steps of screen-space reflections. */ ssr: number; bloom: boolean; blur: boolean; dof: boolean; sharp: number;
}
/** The picture of the frame before, which the lit materials read for occlusion, bounced light and reflections. */
export const screen = {
  uPrevC: { value: null as THREE.Texture | null }, uPrevZ: { value: null as THREE.Texture | null }, uGi: { value: null as THREE.Texture | null }, uPrevVP: { value: new THREE.Matrix4() },
  /** 1 while there is a frame before, 0 after a cut. */ uPrevOk: { value: 0 }, uGiOn: { value: 0 }, uSsr: { value: 0 }, uFrame: { value: 0 }, uTaps: { value: 8 }, uRes: { value: new THREE.Vector2(1, 1) },
};
const COMMON = `float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
const DOWN = `layout(location=1) out vec4 oz;uniform sampler2D uC,uZ;uniform vec2 uNF;void main(){ivec2 p=ivec2(gl_FragCoord.xy)*2;float a=texelFetch(uZ,p,0).r,b=texelFetch(uZ,p+ivec2(1,0),0).r,c=texelFetch(uZ,p+ivec2(0,1),0).r,d=texelFetch(uZ,p+1,0).r;bool e=((int(gl_FragCoord.x)+int(gl_FragCoord.y))&1)==0;float z=e?min(min(a,b),min(c,d)):max(max(a,b),max(c,d));oz=vec4(z>=1.?1e5:uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)),0.,0.,1.);vec3 q=texture(uC,vUv).rgb;o=vec4(min(q,vec3(60.)),1.);}`;
/** Visibility over the hemisphere in 32 sectors for each slice: what covers the sky occludes, and gives back the light it carries itself. */
const GI = `uniform sampler2D uC,uZ;uniform vec2 uTan,uSize;uniform float uF;${COMMON}
vec3 vp(vec2 uv){float z=texture(uZ,uv).r;return vec3((uv*2.-1.)*uTan*z,-z);}
float fac(float x){float r=(-.1565827*abs(x)+1.5707963)*sqrt(1.-abs(x));return x>=0.?r:3.1415927-r;}
uint bc(uint v){v=v-((v>>1u)&0x55555555u);v=(v&0x33333333u)+((v>>2u)&0x33333333u);return ((v+(v>>4u)&0xF0F0F0Fu)*0x1010101u)>>24u;}
void main(){vec3 p=vp(vUv);if(-p.z>220.){o=vec4(0.,0.,0.,1.);return;}vec2 px=1./uSize;vec3 a=vp(vUv+vec2(px.x,0.))-p,b=p-vp(vUv-vec2(px.x,0.)),c=vp(vUv+vec2(0.,px.y))-p,d=p-vp(vUv-vec2(0.,px.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)),V=normalize(-p);
float n0=ign(gl_FragCoord.xy+5.588238*mod(uF,64.)),n1=fract(n0*7.13+uF*.618034),R=2.6,pr=min(R/(uTan.y*-p.z)*.5*uSize.y,uSize.y*.33),th=.38;float ao=0.;vec3 gi=vec3(0.);p+=N*.004*-p.z;
for(int s=0;s<SL;s++){float ph=(float(s)+n0)*3.1415927/float(SL);vec2 w=vec2(cos(ph),sin(ph));vec3 dv=vec3(w,0.),od=dv-dot(dv,V)*V,ax=normalize(cross(dv,V)),pn=N-ax*dot(N,ax);float ln=length(pn),sg=sign(dot(od,pn)),nn=sg*fac(clamp(dot(pn,V)/max(ln,1e-4),-1.,1.));uint oc=0u;
for(int sd=-1;sd<2;sd+=2)for(int k=0;k<ST;k++){float t=(float(k)+n1)/float(ST);t=t*t*pr+1.2;vec2 uv=vUv+float(sd)*w*t*px;if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;vec3 q=vp(uv),D=q-p;float l2=dot(D,D);if(l2>R*R*2.)continue;vec3 dn=D*inversesqrt(l2+1e-6),bk=normalize(D-V*th);
vec2 fb=vec2(fac(clamp(dot(dn,V),-1.,1.)),fac(clamp(dot(bk,V),-1.,1.)));fb=clamp((float(sd)*fb-nn+1.5707963)/3.1415927,0.,1.);fb=fb.x<fb.y?fb:fb.yx;uint st=uint(fb.x*32.),cn=uint(ceil((fb.y-fb.x)*32.));uint m=cn>0u?(cn>=32u?0xFFFFFFFFu:((1u<<cn)-1u)<<st):0u,nw=m&~oc;oc|=m;
#ifdef BOUNCE
if(nw!=0u)gi+=float(bc(nw))/32.*max(0.,dot(dn,N))*min(texture(uC,uv).rgb,vec3(9.));
#endif
}ao+=1.-float(bc(oc))/32.;}
o=vec4(gi*3.1415927/float(SL),ao/float(SL));}`;
const GIT = `uniform sampler2D uRaw,uOld,uZ,uOldZ;uniform vec2 uTan,uSize;uniform mat4 uInvV,uOldVP;uniform float uOk;
void main(){vec2 px=1./uSize;float z=texture(uZ,vUv).r;vec4 s=vec4(0.);float w=0.;for(int x=-2;x<3;x++)for(int y=-2;y<3;y++){vec2 q=vUv+vec2(x,y)*px;float zz=texture(uZ,q).r,k=exp(-abs(zz-z)/(z*.012+.02)*1.3)*exp(-float(x*x+y*y)*.17);s+=texture(uRaw,q)*k;w+=k;}s/=w;
vec3 wp=(uInvV*vec4((vUv*2.-1.)*uTan*z,-z,1.)).xyz;vec4 c=uOldVP*vec4(wp,1.);vec2 u=c.xy/c.w*.5+.5;float a=1.;if(uOk>.5&&c.w>0.&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))){float oz=texture(uOldZ,u).r;if(abs(oz-c.w)<.05*c.w+.06)a=.09;}o=mix(texture(uOld,u),s,a);if(any(isnan(o)))o=vec4(0.,0.,0.,1.);}`;
/** Sunlight scattered towards the eye by dust between the shadows, and the halo of every lamp and fire near by. */
const SHAFT = `uniform sampler2D uZ;uniform sampler2DShadow uS0,uS1;uniform mat4 uM0,uM1,uInvV;uniform vec2 uTan;uniform vec3 uEyeP,uSunD,uSunC;uniform vec4 uRoom[4],uRoomY[4];uniform vec4 uL[6];uniform vec3 uLC[6];uniform float uF,uDens,uIn,uMist,uMistY,uHas;${COMMON}
void main(){float z=min(texture(uZ,vUv).r,400.);vec3 v=vec3((vUv*2.-1.)*uTan,-1.);float ln=length(v),L=z*ln;vec3 d=normalize((uInvV*vec4(v,0.)).xyz);float M=min(L,75.),j=ign(gl_FragCoord.xy+5.588238*mod(uF,64.)),c=dot(d,uSunD),ph=.0795775*(1.-.5625)/pow(1.5625-1.5*c,1.5)*.8+.0795775*.35;vec3 S=vec3(0.);float T=0.,pv=0.;
if(uHas>.5)for(int i=0;i<NS;i++){float a=(float(i)+j)/float(NS);a=a*a;float t=a*M,dt=t-pv;pv=t;if(i==0)dt=t;vec3 p=uEyeP+d*t;float den=uDens*(1.+uMist*exp(-max(0.,p.y-uMistY)*.55));for(int k=0;k<4;k++){vec4 r=uRoom[k],q=uRoomY[k];if(p.x>r.x&&p.x<r.z&&p.z>r.y&&p.z<r.w&&p.y>q.x&&p.y<q.y)den=uIn;}
vec3 s=(uM0*vec4(p,1.)).xyz;float vis=1.;if(all(lessThan(abs(s.xy-.5),vec2(.495))))vis=texture(uS0,s);else{s=(uM1*vec4(p,1.)).xyz;if(all(lessThan(abs(s.xy-.5),vec2(.495))))vis=texture(uS1,s);}T+=den*vis*dt;}
S+=uSunC*ph*T;
for(int i=0;i<6;i++){if(uL[i].w<=0.)continue;vec3 q=uEyeP-uL[i].xyz;float b=dot(q,d),s=1./sqrt(max(dot(q,q)-b*b,.012)),I=s*(atan((min(L,60.)+b)*s)-atan(b*s));S+=uLC[i]*I*uL[i].w*.0795775;}
o=vec4(S,1.);}`;
/** Joins the shafts, then blends the frame with those before it: every frame is taken a fraction of a pixel aside. */
/** How many moving people, horses and carts the smoothing in time follows. */
export const OTHERS = 14;
const TAA = `uniform sampler2D uC,uD,uOld,uShaft,uZ;uniform vec2 uSize,uTan,uNF;uniform mat4 uInvV,uOldVP;uniform vec4 uBody,uOthers[OTHERS];uniform vec3 uMove,uTheir[OTHERS];uniform sampler2D uOldZ;uniform float uK,uHasS;
vec3 toY(vec3 c){c=c/(1.+max(c.r,max(c.g,c.b)));return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 fromY(vec3 y){vec3 c=vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z);return max(c,0.)/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
float lz(float z){return z>=1.?1e5:uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}
vec3 cub(vec2 uv){vec2 p=uv*uSize,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,t0=(c-1.)/uSize,t3=(c+2.)/uSize,t=(c+w2/w)/uSize;vec4 r=vec4(texture(uOld,vec2(t.x,t0.y)).rgb,1.)*w.x*w0.y+vec4(texture(uOld,vec2(t0.x,t.y)).rgb,1.)*w0.x*w.y+vec4(texture(uOld,t).rgb,1.)*w.x*w.y+vec4(texture(uOld,vec2(t3.x,t.y)).rgb,1.)*w3.x*w.y+vec4(texture(uOld,vec2(t.x,t3.y)).rgb,1.)*w.x*w3.y;return max(r.rgb/r.a,0.);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),mx=ivec2(uSize)-1;vec3 raw=texelFetch(uC,p,0).rgb,sh=vec3(0.);
if(uHasS>.5){float z0=lz(texelFetch(uD,p,0).r),w=0.;vec2 hs=uSize*.5,q=vUv*hs-.5,b=floor(q);for(int i=0;i<4;i++){vec2 u=(b+vec2(i&1,i>>1)+.5)/hs;float k=1./(.02+abs(texture(uZ,u).r-z0)/z0);sh+=texture(uShaft,u).rgb*k;w+=k;}sh/=w;raw+=sh;}
#ifndef TEMPORAL
o=vec4(raw,1.);return;
#else
vec3 m1=vec3(0.),m2=vec3(0.),cur=toY(raw);float dz=2.;ivec2 dp=p;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){ivec2 q=clamp(p+ivec2(x,y),ivec2(0),mx);vec3 c=x==0&&y==0?cur:toY(texelFetch(uC,q,0).rgb+sh);m1+=c;m2+=c*c;float z=texelFetch(uD,q,0).r;if(z<dz){dz=z;dp=q;}}
m1/=9.;vec3 sg=sqrt(max(m2/9.-m1*m1,0.));float z=lz(dz);vec2 uv=(vec2(dp)+.5)/uSize;vec3 w=(uInvV*vec4((uv*2.-1.)*uTan*z,-z,1.)).xyz;vec3 q=w-uBody.xyz;if(length(q.xz)<uBody.w&&q.y>.06&&q.y<3.)w-=uMove;else if(z<70.)for(int i=0;i<OTHERS;i++){if(uOthers[i].w<=0.)break;q=w-uOthers[i].xyz;if(q.y>.06&&q.y<3.&&dot(q.xz,q.xz)<uOthers[i].w){w-=uTheir[i];break;}}
vec4 c=uOldVP*vec4(w,1.);vec2 ou=vUv+(c.xy/c.w*.5+.5-uv);if(uK>=1.||c.w<=0.||any(lessThan(ou,vec2(0.)))||any(greaterThan(ou,vec2(1.)))){o=vec4(raw,1.);return;}
vec3 h=toY(cub(ou)),e=sg*1.25+.002,r=h-m1,a=abs(r/e);float mm=max(a.x,max(a.y,a.z));if(mm>1.)h=m1+r/mm;float mv=length((ou-vUv)*uSize),k=mix(uK,.2,clamp(mv*.03,0.,1.));if(z<400.){vec2 hp=1.6/uSize;float nd=min(abs(texture(uOldZ,ou).r-c.w),min(min(abs(texture(uOldZ,ou+hp).r-c.w),abs(texture(uOldZ,ou-hp).r-c.w)),min(abs(texture(uOldZ,ou+hp*vec2(1.,-1.)).r-c.w),abs(texture(uOldZ,ou+hp*vec2(-1.,1.)).r-c.w))));k=max(k,.45*smoothstep(.03,.09,nd/c.w));}o=vec4(fromY(mix(h,cur,k)),1.);if(any(isnan(o)))o=vec4(raw,1.);
#endif
}`;
const BDOWN = `uniform sampler2D uC;uniform vec2 uPx;uniform float uFirst;vec3 g(vec2 q){vec3 c=min(texture(uC,vUv+q*uPx).rgb,vec3(400.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.04):c;}void main(){vec3 a=g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)),b=g(vec2(-2,-2))+g(vec2(2,-2))+g(vec2(-2,2))+g(vec2(2,2)),c=g(vec2(0,-2))+g(vec2(0,2))+g(vec2(-2,0))+g(vec2(2,0));o=vec4(a*.125+b*.03125+c*.0625+g(vec2(0))*.125,1.);}`;
const BUP = `uniform sampler2D uC,uB;uniform vec2 uPx;uniform float uR;void main(){vec3 s=vec3(0.);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)s+=texture(uC,vUv+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.);o=vec4(mix(texture(uB,vUv).rgb,s/16.,uR),1.);}`;
/** The eye gets used to the light: a mean of the picture, the middle counting most, followed quickly into the light and slowly into the dark. */
const EXPO = `uniform sampler2D uC,uOld;uniform float uDt,uBias,uSnap;void main(){float s=0.,w=0.;for(int x=0;x<12;x++)for(int y=0;y<8;y++){vec2 u=(vec2(x,y)+.5)/vec2(12.,8.);float k=exp(-dot(u-.5,u-.5)*3.5);s+=log(max(dot(texture(uC,u).rgb,vec3(.2126,.7152,.0722)),1e-4))*k;w+=k;}float L=exp(s/w),e=clamp(.6*pow(L+.004,-.58),.34,4.2)*uBias,p=texture(uOld,vec2(.5)).r;o=vec4(uSnap>.5||!(p>0.)?e:p+(e-p)*(1.-exp(-uDt*(e<p?2.6:1.1))),0.,0.,1.);}`;
const DOF = `uniform sampler2D uC,uD;uniform vec2 uSize,uNF;uniform float uFoc,uMax;float lz(vec2 u){float z=texture(uD,u).r;return z>=1.?1e4:uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}float coc(float z){return clamp((z-uFoc)/z*uMax*(z>uFoc?1.:1.6),-uMax*.7,uMax);}
void main(){float z=lz(vUv),c=coc(z);vec3 s=texture(uC,vUv).rgb;float w=1.;for(int i=1;i<34;i++){float r=sqrt(float(i)/33.),a=float(i)*2.3999632;vec2 u=vUv+vec2(cos(a),sin(a))*r*uMax/uSize;float cz=abs(coc(lz(u))),q=lz(u)>z+.4?min(cz,abs(c)):cz;float k=smoothstep(r*uMax-1.2,r*uMax+.6,q);s+=min(texture(uC,u).rgb,vec3(20.))*k;w+=k;}o=vec4(s/w,1.);}`;
const FINAL = `uniform sampler2D uC,uB,uE,uD;uniform vec2 uSize,uTan,uNF;uniform float uBloom,uSharp,uF,uGrain,uMblur;uniform mat4 uInvV,uOldVP;uniform vec4 uBody;
#define saturate(a) clamp(a,0.,1.)
${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', 'const float toneMappingExposure=1.;')}
${COMMON}
vec3 at(vec2 u){return texture(uC,u).rgb;}float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}vec3 ld(vec3 c,float e){c*=e;return c/(1.+lu(c));}
void main(){vec2 px=1./uSize;float e=texture(uE,vec2(.5)).r;vec3 c=at(vUv);
#ifdef MBLUR
{float z=texture(uD,vUv).r;z=z>=1.?1e4:uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));vec3 w=(uInvV*vec4((vUv*2.-1.)*uTan*z,-z,1.)).xyz;if(length(w.xz-uBody.xz)>uBody.w){vec4 q=uOldVP*vec4(w,1.);vec2 v=(vUv-(q.xy/q.w*.5+.5))*uMblur;float l=length(v*uSize);if(l>1.5&&q.w>0.){v*=min(1.,uSize.y*.03/l);float n=ign(gl_FragCoord.xy+uF)-.5;vec3 s=vec3(0.);for(int i=0;i<9;i++)s+=at(vUv+v*((float(i)+n)/8.-.5));c=s/9.;}}}
#endif
#ifdef FXAA
{vec3 a=ld(at(vUv+px*vec2(-1,-1)),e),b=ld(at(vUv+px*vec2(1,-1)),e),d=ld(at(vUv+px*vec2(-1,1)),e),f=ld(at(vUv+px),e);float A=lu(a),B=lu(b),D=lu(d),F=lu(f),M=lu(ld(c,e)),lo=min(M,min(min(A,B),min(D,F))),hi=max(M,max(max(A,B),max(D,F)));if(hi-lo>max(.03,hi*.1)){vec2 v=vec2(-((A+B)-(D+F)),(A+D)-(B+F));float r=max((A+B+D+F)*.03125,.0078);v=clamp(v/(min(abs(v.x),abs(v.y))+r),-8.,8.)*px;vec3 q=.5*(at(vUv+v*(1./3.-.5))+at(vUv+v*(2./3.-.5))),g=q*.5+.25*(at(vUv-v*.5)+at(vUv+v*.5));float G=lu(ld(g,e));c=G<lo||G>hi?q:g;}}
#endif
if(uSharp>0.){vec3 n=at(vUv+vec2(0.,px.y)),s=at(vUv-vec2(0.,px.y)),l=at(vUv-vec2(px.x,0.)),r=at(vUv+vec2(px.x,0.)),lo=min(c,min(min(n,s),min(l,r))),hi=max(c,max(max(n,s),max(l,r)));c=clamp(c+(c-(n+s+l+r)*.25)*uSharp,mix(lo,c,.4),mix(hi,c,.4));}
if(uBloom>0.)c=mix(c,texture(uB,vUv).rgb,uBloom);vec2 v=vUv-.5;c*=e*(1.-dot(v,v)*.42);
c*=vec3(.945,1.,1.105);c=AgXToneMapping(c);float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.13));c=max(vec3(0.),mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.2));
c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy+mod(uF,97.)*1.7,vec2(12.9898,78.233)))*43758.5453)-.5)*(uGrain+.004);o=vec4(c,1.);}`;

type U = Record<string, THREE.IUniform>;
const u = <T>(value: T) => ({ value });
const HALTON = Array.from({ length: 8 }, (_, i) => { const f = (b: number) => { let r = 0, q = 1 / b; for (let n = i + 1; n > 0; n = Math.floor(n / b)) { r += (n % b) * q; q /= b; } return r - 0.5; }; return [f(2), f(3)] as const; });
/** The chain from the drawn scene to the screen. */
export class Post {
  private hdr!: THREE.WebGLRenderTarget; private hist: THREE.WebGLRenderTarget[] = []; private half: THREE.WebGLRenderTarget[] = []; private raw: THREE.WebGLRenderTarget | undefined; private gi: THREE.WebGLRenderTarget[] = []; private shaft: THREE.WebGLRenderTarget | undefined; private mips: THREE.WebGLRenderTarget[] = []; private ups: THREE.WebGLRenderTarget[] = []; private focus: THREE.WebGLRenderTarget | undefined;
  private expo = [target(1, 1), target(1, 1)]; private p = new Map<string, Pass>(); private look!: Look; private w = 0; private h = 0; private i = 0; private n = 0; private cut = true; private snap = true; private lastT = 0;
  private readonly c = { uC: u<THREE.Texture | null>(null), uD: u<THREE.Texture | null>(null), uZ: u<THREE.Texture | null>(null), uOldZ: u<THREE.Texture | null>(null), uOld: u<THREE.Texture | null>(null), uRaw: u<THREE.Texture | null>(null), uShaft: u<THREE.Texture | null>(null), uB: u<THREE.Texture | null>(null), uE: u<THREE.Texture | null>(null),
    uTan: u(new THREE.Vector2()), uSize: u(new THREE.Vector2()), uNF: u(new THREE.Vector2(0.12, 5200)), uInvV: u(new THREE.Matrix4()), uOldVP: u(new THREE.Matrix4()), uOk: u(0), uF: screen.uFrame, uBody: u(new THREE.Vector4(0, 0, 0, 0)), uMove: u(new THREE.Vector3()), uOthers: u(Array.from({ length: OTHERS }, () => new THREE.Vector4())), uTheir: u(Array.from({ length: OTHERS }, () => new THREE.Vector3())), uK: u(0.1), uHasS: u(0), uPx: u(new THREE.Vector2()), uFirst: u(0), uR: u(0.6), uDt: u(0), uBias: u(1), uSnap: u(1), uBloom: u(0.045), uSharp: u(0.3), uGrain: u(0.012), uMblur: u(0.5), uFoc: u(3), uMax: u(7) };
  /** Air for the shafts: density outdoors and indoors, river mist and its height. */
  readonly s = { uS0: u<THREE.Texture | null>(null), uS1: u<THREE.Texture | null>(null), uM0: u(new THREE.Matrix4()), uM1: u(new THREE.Matrix4()), uEyeP: u(new THREE.Vector3()), uSunD: u(new THREE.Vector3()), uSunC: u(new THREE.Color()), uRoom: light.uRoom, uRoomY: light.uRoomY, uL: u(Array.from({ length: 6 }, () => new THREE.Vector4())), uLC: u(Array.from({ length: 6 }, () => new THREE.Color())), uDens: u(0.002), uIn: u(0.01), uMist: u(0), uMistY: u(-2), uHas: u(0) };
  private readonly clean = new THREE.Matrix4(); private readonly vp = new THREE.Matrix4(); private readonly oldVP = new THREE.Matrix4(); private readonly oldGi = new THREE.Matrix4();
  constructor(private readonly r: THREE.WebGLRenderer) {}
  private pass(k: string, fs: string, d: Record<string, string | number> = {}): Pass { const id = k + JSON.stringify(d); let p = this.p.get(id); if (!p) this.p.set(id, (p = new Pass(fs, { ...this.c, ...this.s } as unknown as U, d))); return p; }
  /** Bytes of video memory the chain holds. */
  bytes() { const b = (t: THREE.WebGLRenderTarget | undefined, k: number) => (t ? t.width * t.height * k : 0); const s = this.look?.aa === 'msaa' ? 4 : 1; return b(this.hdr, 12 + (s > 1 ? 48 : 0)) + [...this.hist, ...this.gi, ...this.mips, ...this.ups, this.raw, this.shaft, this.focus].reduce((a, t) => a + b(t, 8), 0) + this.half.reduce((a, t) => a + b(t, 12), 0); }
  setup(look: Look, w: number, h: number) {
    w = Math.max(16, w); h = Math.max(16, h); if (this.look === look && w === this.w && h === this.h) return; this.free(); this.look = look; this.w = w; this.h = h; const hw = w >> 1, hh = h >> 1, dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.hdr = target(w, h, { depthBuffer: true, depthTexture: dt, samples: look.aa === 'msaa' ? 4 : 0 }); this.hist = (look.aa === 'taa' ? [0, 1] : [0]).map(() => target(w, h));
    this.half = [0, 1].map(() => { const t = target(hw, hh, { count: 2 }); const z = t.textures[1]!; z.format = THREE.RedFormat; z.type = THREE.FloatType; z.minFilter = z.magFilter = THREE.NearestFilter; return t; });
    if (look.ao) { this.raw = target(hw, hh); this.gi = [target(hw, hh), target(hw, hh)]; } if (look.shafts) this.shaft = target(hw, hh); if (look.dof) this.focus = target(w, h);
    for (let a = w >> 1, b = h >> 1, k = 0; k < 6 && Math.min(a, b) > 6; k++, a >>= 1, b >>= 1) { this.mips.push(target(a, b)); if (look.bloom) this.ups.push(target(a, b)); }
    this.reset(); screen.uSsr.value = look.ssr; screen.uRes.value.set(w, h); screen.uGiOn.value = 0;
  }
  private free() { this.hdr?.depthTexture?.dispose(); for (const t of [this.hdr, ...this.hist, ...this.half, ...this.gi, ...this.mips, ...this.ups, this.raw, this.shaft, this.focus]) t?.dispose(); this.hist = []; this.half = []; this.gi = []; this.mips = []; this.ups = []; this.raw = this.shaft = this.focus = undefined; }
  /** After a cut nothing of the frames before may be used. */
  reset(snap = true) { this.cut = true; this.snap ||= snap; screen.uPrevOk.value = 0; }
  /** Moves the picture by a part of a pixel and points the materials at the frame before. */
  begin(cam: THREE.PerspectiveCamera) {
    this.n++; screen.uFrame.value = this.look.aa === 'taa' ? this.n % 64 : 0; cam.updateMatrixWorld(); this.clean.copy(cam.projectionMatrix); if (this.look.aa === 'taa') { const j = HALTON[this.n % 8]!; cam.projectionMatrix.elements[8]! += (j[0] * 2) / this.w; cam.projectionMatrix.elements[9]! += (j[1] * 2) / this.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
    const c = this.c; c.uTan.value.set(1 / this.clean.elements[0]!, 1 / this.clean.elements[5]!); c.uNF.value.set(cam.near, cam.far); c.uSize.value.set(this.w, this.h);
  }
  /** Draws everything solid, copies it, then whatever has to see it: water, and what flies about. */
  scene(solid: THREE.Scene, after: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r; r.setRenderTarget(this.hdr); r.render(solid, cam);
    const d = this.half[this.i]!; this.c.uC.value = this.hdr.texture; this.c.uD.value = this.c.uZ.value = this.hdr.depthTexture; this.pass('down', DOWN).run(r, d);
    screen.uPrevC.value = d.textures[0]!; screen.uPrevZ.value = d.textures[1]!; screen.uPrevVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); screen.uPrevOk.value = 1;
    const ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.hdr); r.render(after, cam); r.autoClear = ac; r.shadowMap.autoUpdate = sh;
  }
  /** Occlusion, shafts, smoothing in time, exposure and the picture on the screen. */
  finish(cam: THREE.PerspectiveCamera, dt: number, opt: { grain: number; blur: number; focus: number; bias: number }) {
    const r = this.r, c = this.c, L = this.look, now = this.half[this.i]!, was = this.half[this.i ^ 1]!, hw = this.w >> 1, hh = this.h >> 1; cam.projectionMatrix.copy(this.clean); cam.projectionMatrixInverse.copy(this.clean).invert();
    this.vp.multiplyMatrices(this.clean, cam.matrixWorldInverse); c.uInvV.value.copy(cam.matrixWorld); c.uOk.value = this.cut ? 0 : 1; this.s.uEyeP.value.setFromMatrixPosition(cam.matrixWorld);
    c.uZ.value = now.textures[1]!; c.uOldZ.value = was.textures[1]!;
    if (L.ao && this.raw) {
      c.uSize.value.set(hw, hh); c.uC.value = now.textures[0]!; this.pass('gi', GI, { SL: L.ao === 1 ? 1 : L.ao === 2 ? 2 : 3, ST: L.ao === 1 ? 4 : L.ao === 2 ? 5 : 8, ...(L.bounce ? { BOUNCE: 1 } : {}) }).run(r, this.raw);
      c.uRaw.value = this.raw.texture; c.uOld.value = this.gi[this.i ^ 1]!.texture; c.uOldVP.value.copy(this.oldVP); this.pass('git', GIT).run(r, this.gi[this.i]!); screen.uGi.value = this.gi[this.i]!.texture; screen.uGiOn.value = 1;
    }
    c.uHasS.value = this.shaft ? 1 : 0; if (this.shaft) { this.pass('shaft', SHAFT, { NS: L.shafts }).run(r, this.shaft); c.uShaft.value = this.shaft.texture; }
    const T = L.aa === 'taa', h = this.hist[T ? this.i : 0]!; c.uSize.value.set(this.w, this.h); c.uC.value = this.hdr.texture; c.uOld.value = T ? this.hist[this.i ^ 1]!.texture : null; c.uOldVP.value.copy(this.oldVP); c.uK.value = this.cut ? 1 : 0.085; this.pass('taa', TAA, T ? { TEMPORAL: 1, OTHERS } : { OTHERS }).run(r, h);
    let pic: THREE.WebGLRenderTarget = h; if (this.focus && opt.focus > 0) { c.uC.value = h.texture; c.uFoc.value = opt.focus; c.uMax.value = this.h / 110; this.pass('dof', DOF).run(r, this.focus); pic = this.focus; }
    let src = pic; this.mips.forEach((m, k) => { c.uC.value = src.texture; c.uPx.value.set(1 / src.width, 1 / src.height); c.uFirst.value = k ? 0 : 1; this.pass('bd', BDOWN).run(r, m); src = m; });
    const e = this.expo[this.i]!; c.uC.value = src.texture; c.uOld.value = this.expo[this.i ^ 1]!.texture; c.uDt.value = dt; c.uBias.value = opt.bias; c.uSnap.value = this.snap ? 1 : 0; this.pass('ex', EXPO).run(r, e);
    if (L.bloom) { let up: THREE.WebGLRenderTarget = this.mips[this.mips.length - 1]!; for (let k = this.mips.length - 2; k >= 0; k--) { c.uC.value = up.texture; c.uB.value = this.mips[k]!.texture; c.uPx.value.set(1 / up.width, 1 / up.height); this.pass('bu', BUP).run(r, this.ups[k]!); up = this.ups[k]!; } c.uB.value = up.texture; }
    c.uBloom.value = L.bloom ? 0.05 : 0; c.uSharp.value = L.sharp; c.uGrain.value = opt.grain; c.uMblur.value = opt.blur; c.uC.value = pic.texture; c.uE.value = e.texture;
    this.pass('fin', FINAL, { ...(L.aa === 'fxaa' ? { FXAA: 1 } : {}), ...(opt.blur > 0 && !this.cut ? { MBLUR: 1 } : {}) }).run(r, null);
    this.oldVP.copy(this.vp); this.i ^= 1; this.cut = false; this.snap = false;
  }
  /** Where the player is and how far they came since the frame before, so that they stay sharp while the world runs past. */
  /** Whoever else moves: `r2` is the square of the radius. Nearest first. */
  others(l: { x: number; y: number; z: number; r2: number; mx: number; my: number; mz: number }[]) { for (let i = 0; i < OTHERS; i++) { const o = l[i], a = this.c.uOthers.value[i]!; if (!o) { a.w = 0; break; } a.set(o.x, o.y, o.z, o.r2); this.c.uTheir.value[i]!.set(o.mx, o.my, o.mz); } }
  body(x: number, y: number, z: number, rad: number, mv: THREE.Vector3) { this.c.uBody.value.set(x, y, z, rad); this.c.uMove.value.copy(mv); }
}
/** Chunks for the lit materials: occlusion and bounce from the frame before, reflections of what is on the screen, haze from the sky table, shade of the clouds. */
export const SCREEN = `uniform sampler2D uPrevC,uPrevZ,uGi,uSky,uWx;uniform mat4 uPrevVP;uniform float uPrevOk,uGiOn,uFrame;uniform int uSsr,uTaps;uniform vec3 uSunD;uniform vec4 uCloud,uHaze;
${SKYLUT}
float dith(){return fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uFrame,vec2(.06711056,.00583715))));}
vec4 screenGi(vec3 w){if(uGiOn<.5||uPrevOk<.5)return vec4(0.,0.,0.,1.);vec4 c=uPrevVP*vec4(w,1.);vec2 u=c.xy/c.w*.5+.5;if(c.w<=0.||any(lessThan(u,vec2(.002)))||any(greaterThan(u,vec2(.998))))return vec4(0.,0.,0.,1.);float z=texture(uPrevZ,u).r;return mix(texture(uGi,u),vec4(0.,0.,0.,1.),smoothstep(.04,.12,abs(z-c.w)/c.w));}
vec4 mirror(vec3 w,vec3 d,float far){if(uSsr==0||uPrevOk<.5)return vec4(0.);float st=pow(far/.12,1./float(uSsr)),t=.1*(1.+dith()*(st-1.)),pt=0.;for(int i=0;i<uSsr;i++){vec3 p=w+d*t;vec4 c=uPrevVP*vec4(p,1.);if(c.w<.1)return vec4(0.);vec2 u=c.xy/c.w*.5+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return vec4(0.);float z=texture(uPrevZ,u).r;if(c.w>z+.02&&z<9e4){float a=pt,b=t;for(int k=0;k<4;k++){float m=(a+b)*.5;c=uPrevVP*vec4(w+d*m,1.);u=c.xy/c.w*.5+.5;z=texture(uPrevZ,u).r;if(c.w>z)b=m;else a=m;}if(c.w-z<.25+.06*t){vec2 e=smoothstep(vec2(0.),vec2(.12,.08),u)*smoothstep(vec2(1.),vec2(.88,.92),u);return vec4(min(texture(uPrevC,u).rgb,vec3(12.)),e.x*e.y);}}pt=t;t*=st;}return vec4(0.);}
float cloudShade(vec3 w){vec2 q=(w.xz+uSunD.xz/max(uSunD.y,.12)*1500.+uCloud.xy)*.000052;vec4 c=texture(uWx,q);return 1.-uCloud.w*2.*smoothstep(.86-uCloud.z*.72,1.12-uCloud.z*.62,c.r*.86+c.g*.3-.03);}
/** Haze: thicker near the ground, in the colour of the sky behind it. */
vec3 hazed(vec3 c,vec3 w){vec3 v=w-cameraPosition;float d=length(v);vec3 n=v/max(d,1e-3);float h=exp(-max(0.,(w.y+cameraPosition.y)*.5-uHaze.w)*uHaze.z),t=exp(-pow(d*uHaze.x,uHaze.y)*h);vec3 s=skyAt(normalize(vec3(n.x,max(n.y,.012),n.z)));s=mix(s,vec3(dot(s,vec3(.3,.5,.2)))*vec3(.98,1.,1.03),.85*smoothstep(.55,.9,uCloud.z));return mix(s,c,t);}`;
/** Uniforms for `SCREEN`. */
export const haze = { uHaze: { value: new THREE.Vector4(0.0007, 1.5, 0.004, 0) } };
export const lookAt = () => ({ ...screen, uSky: air.uSky, uWx: air.uWx, uSunD: air.uSunD, uCloud: air.uCloud, uHaze: haze.uHaze });
