import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';

/**
 * The air over the county. Sunlight is scattered by molecules, dust and ozone along the line of sight (a table of the whole
 * sky, refilled when the sun has moved), clouds are marched through a layer of 3D noise into a picture of the sky dome, and
 * haze, sun colour, ambient light and reflections are all taken from the same source.
 */
export const SUN = 6.4;
type V3 = [number, number, number];
const RAY: V3 = [5.802e-3, 13.558e-3, 33.1e-3], OZ: V3 = [0.65e-3, 1.881e-3, 0.085e-3], MIE = 3.996e-3, MIEX = 4.44e-3, RG = 6360, RT = 6430;
/** What is left of light that comes in at this height above the horizon (sine), in three colours. */
export function transmit(mu: number, dust: number): V3 {
  const r0 = RG + 0.3, b = r0 * mu, len = -b + Math.sqrt(Math.max(0, b * b - r0 * r0 + RT * RT)), n = 40; let r = 0, m = 0, o = 0;
  for (let i = 0; i < n; i++) { const t0 = (i / n) ** 2 * len, t1 = ((i + 1) / n) ** 2 * len, t = (t0 + t1) / 2, h = Math.max(0, Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * mu) - RG), d = t1 - t0; r += Math.exp(-h / 8) * d; m += Math.exp(-h / 1.2) * d; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * d; }
  return [0, 1, 2].map((k) => Math.exp(-(RAY[k]! * r + MIEX * dust * m + OZ[k]! * o))) as V3;
}
/** Light of the sky in one direction (single scattering plus an even share of the rest): the same sum as in the sky table, on the processor. */
export function skyLight(d: V3, s: V3, m: V3, dust: number, moon: number): V3 {
  const r0 = RG + 0.25, b = r0 * d[1], L = -b + Math.sqrt(Math.max(0, b * b - r0 * r0 + RT * RT)), cs = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], cm = d[0] * m[0] + d[1] * m[1] + d[2] * m[2], T = [1, 1, 1], S: V3 = [0.0005, 0.0013, 0.0032], N = 9; let p = 0;
  const hg = (c: number, g: number) => (0.0795775 * (1 - g * g)) / Math.pow(1 + g * g - 2 * g * c, 1.5), ms = 0.055 * smooth(-0.14, 0.25, s[1]), mm = 0.055 * smooth(-0.14, 0.25, m[1]);
  for (let i = 0; i < N; i++) { const t1 = ((i + 1) / N) ** 2 * L, t = (p + t1) / 2, dt = t1 - p; p = t1; const x = d[0] * t, y = r0 + d[1] * t, z = d[2] * t, r = Math.hypot(x, y, z), h = Math.max(0, r - RG), dr = Math.exp(-h / 8), dm = Math.exp(-h / 1.2) * dust, dz = Math.max(0, 1 - Math.abs(h - 25) / 15), q = Math.exp(-h / 8), ms1 = (x * s[0] + y * s[1] + z * s[2]) / r, mu2 = (x * m[0] + y * m[1] + z * m[2]) / r, a = ms1 < -0.02 - Math.sqrt(2 * h / RG) ? [0, 0, 0] : transmit(ms1, dust).map((v) => Math.pow(v, q)), c = mu2 < 0 ? [0, 0, 0] : transmit(mu2, dust).map((v) => Math.pow(v, q));
    for (let k = 0; k < 3; k++) { const sr = RAY[k]! * dr, sm = MIE * dm, e = RAY[k]! * dr + MIEX * dm + OZ[k]! * dz, st = Math.exp(-e * dt), I = ((sr * 0.0596831 * (1 + cs * cs) + sm * (hg(cs, 0.76) * 0.92 + hg(cs, -0.3) * 0.08)) * a[k]! + (sr + sm) * ms) * SUN + ((sr * 0.0596831 * (1 + cm * cm) + sm * hg(cm, 0.7)) * c[k]! + (sr + sm) * mm) * moon; S[k] = S[k]! + (T[k]! * I * (1 - st)) / Math.max(e, 1e-7); T[k] = T[k]! * st; } }
  return S;
}
/** Uniforms that the lit materials, the sky and the picture chain share. */
export const air = {
  uSky: { value: null as THREE.Texture | null }, uDome: { value: null as THREE.Texture | null }, uDome0: { value: null as THREE.Texture | null }, uDomeK: { value: 1 }, uWx: { value: null as THREE.Texture | null },
  uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunL: { value: new THREE.Color() }, uMoonD: { value: new THREE.Vector3(0, 1, 0) }, uMoonL: { value: new THREE.Color() },
  /** Drift of the clouds in metres, share of the sky they cover, how much of the sun a cloud lets through. */ uCloud: { value: new THREE.Vector4(0, 0, 0.4, 0.3) },
  /** Sun or moon on the ground, and the light of the whole sky from above. */ uSunG: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  uNight: { value: 0 }, uDust: { value: 1 }, uTime: { value: 0 }, uPhase: { value: 0.5 },
};
/** Looks up the sky table; needs `uniform sampler2D uSky`. */
export const SKYLUT = `vec3 skyAt(vec3 d){float el=asin(clamp(d.y,-1.,1.));return texture(uSky,vec2(atan(d.z,d.x)*.15915494+.5,.5+.5*sign(el)*sqrt(abs(el)*.63661977))).rgb;}`;
/** Where a direction lies in the picture of the dome. */
export const DOMEUV = 'vec2 domeUv(vec3 d){return d.xz/(1.+max(d.y,0.))*.49+.5;}';
const FS = 'out vec2 vUv;void main(){vUv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(vUv*2.-1.,0.,1.);}';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); tri.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
/** One full-screen step of the picture chain. */
export class Pass {
  readonly m: THREE.RawShaderMaterial; private readonly s = new THREE.Scene(); private static readonly cam = new THREE.Camera();
  constructor(fs: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, string | number> = {}, blending: THREE.Blending = THREE.NoBlending) {
    this.m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;' + FS, fragmentShader: 'precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DShadow;in vec2 vUv;layout(location=0) out vec4 o;\n' + fs, uniforms, defines, depthTest: false, depthWrite: false, blending });
    const q = new THREE.Mesh(tri, this.m); q.frustumCulled = false; this.s.add(q);
  }
  run(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) { r.setRenderTarget(to); r.render(this.s, Pass.cam); }
  /** One slice of a volume. */ run3(r: THREE.WebGLRenderer, to: THREE.WebGL3DRenderTarget, slice: number) { r.setRenderTarget(to, slice); r.render(this.s, Pass.cam); }
  dispose() { this.m.dispose(); }
}
export const target = (w: number, h: number, o: THREE.RenderTargetOptions = {}) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o }); return t; };
const HASH = `float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}`;
const SKY = `uniform vec3 uSunD,uMoonD;uniform vec3 uSunL,uMoonL;uniform float uDust;
const vec3 R=vec3(${RAY.join(',')}),OZ=vec3(${OZ.join(',')});const float RG=${RG}.,RT=${RT}.;
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.2)*uDust,max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 d){return R*d.x+${MIEX}*d.y+OZ*d.z;}
vec3 toSun(vec3 p,vec3 s){float b=dot(p,s),c=dot(p,p)-RG*RG;if(b<0.&&b*b-c>0.)return vec3(0.);float L=-b+sqrt(b*b-dot(p,p)+RT*RT);vec3 a=vec3(0.);for(int i=0;i<8;i++){float t0=float(i)/8.,t1=float(i+1)/8.;t0*=t0;t1*=t1;vec3 q=p+s*(t0+t1)*.5*L;a+=dens(max(0.,length(q)-RG))*(t1-t0)*L;}return exp(-ext(a));}
float hg(float c,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
void main(){float az=(vUv.x-.5)*6.2831853,e=vUv.y*2.-1.;e=sign(e)*e*e*1.5707963;vec3 d=vec3(cos(az)*cos(e),sin(e),sin(az)*cos(e)),p0=vec3(0.,RG+.25,0.);
float b=dot(p0,d),L=-b+sqrt(b*b-dot(p0,p0)+RT*RT);float g=b*b-dot(p0,p0)+RG*RG;bool ground=b<0.&&g>0.;if(ground)L=-b-sqrt(g);
vec3 T=vec3(1.),S=vec3(0.),M=vec3(0.);float cs=dot(d,uSunD),cm=dot(d,uMoonD);const int N=28;float prev=0.;
for(int i=0;i<N;i++){float t1=float(i+1)/float(N);t1*=t1*L;float t=(prev+t1)*.5,dt=t1-prev;prev=t1;vec3 p=p0+d*t;float h=max(0.,length(p)-RG);vec3 q=dens(h),sr=R*q.x,sm=vec3(${MIE})*q.y,ex=ext(q),st=exp(-ex*dt),I;
vec3 ts=toSun(p,uSunD),tm=toSun(p,uMoonD);float ms=.055*smoothstep(-.14,.25,uSunD.y),mm=.055*smoothstep(-.14,.25,uMoonD.y);
vec3 a=(sr*.0596831*(1.+cs*cs)+sm*(hg(cs,.76)*.92+hg(cs,-.3)*.08))*ts+(sr+sm)*ms,bm=(sr*.0596831*(1.+cm*cm)+sm*hg(cm,.7))*tm+(sr+sm)*mm;
I=(a*uSunL+bm*uMoonL);S+=T*(I-I*st)/max(ex,vec3(1e-7));T*=st;}
if(ground){vec3 n=normalize(p0+d*L);S+=T*vec3(.30,.24,.17)*.3183*(toSun(p0+d*L,uSunD)*uSunL*max(0.,n.y*uSunD.y)+toSun(p0+d*L,uMoonD)*uMoonL*max(0.,uMoonD.y));}
o=vec4(S+vec3(.0005,.0013,.0032),1.);}`;
const NOISE3 = `uniform float uZ;${HASH}
float wor(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);float d=1.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=vec3(x,y,z);vec3 q=g+h3(mod(i+g,n)+n)-f;d=min(d,dot(q,q));}return 1.-sqrt(d);}
float per(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);float r=0.;for(int k=0;k<8;k++){vec3 g=vec3(k&1,(k>>1)&1,k>>2),w=mix(1.-u,u,g);r+=w.x*w.y*w.z*dot(h3(mod(i+g,n)+n*7.)*2.-1.,f-g);}return r*.9+.5;}
void main(){vec3 p=vec3(vUv,uZ);float pf=per(p,4.)*.55+per(p,8.)*.3+per(p,16.)*.15,w=wor(p,4.)*.6+wor(p,8.)*.28+wor(p,16.)*.12;o=vec4(clamp(mix(pf,1.,w*.6)-.25,0.,1.)*1.2,w,wor(p,8.)*.6+wor(p,16.)*.3+wor(p,28.)*.1,pf);}`;
const WX = `${HASH}vec2 g2(vec2 i){float a=h1(i+3.1)*6.2831853;return vec2(cos(a),sin(a));}float n2(vec2 p,float m){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return .5+.72*mix(mix(dot(g2(mod(i,m)),f),dot(g2(mod(i+vec2(1,0),m)),f-vec2(1,0)),u.x),mix(dot(g2(mod(i+vec2(0,1),m)),f-vec2(0,1)),dot(g2(mod(i+1.,m)),f-1.),u.x),u.y);}
void main(){vec2 q=vUv+vec2(n2(vUv*6.,6.),n2(vUv*6.+.5,6.))*.05;float a=0.,w=.5,m=7.;for(int i=0;i<6;i++){a+=w*n2(q*m,m);w*=.5;m*=2.;}float b=n2(q*3.,3.)*.6+n2(q*5.,5.)*.4;o=vec4(clamp((a-.5)*1.5+.5,0.,1.),b,0.,1.);}`;
/** Cloud cover at a place on the ground plane of the cloud layer; the same picture shades the land. */
export const COVER = 'float cover(vec2 p){vec4 w=texture(uWx,(p+uCloud.xy)*.000052);float c=smoothstep(.86-uCloud.z*.72,1.12-uCloud.z*.62,w.r*.86+w.g*.3-.03);return max(0.,(c-.16)/.84);}';
const CLOUD = `uniform sampler3D uN3;uniform sampler2D uWx,uSky;uniform vec4 uCloud;uniform vec3 uSunD,uMoonD,uLitC,uLitM;uniform float uSeed,uAcc;uniform sampler2D uLast;${SKYLUT}${COVER}${HASH}
const float B=1400.,H=1700.;
float den(vec3 p,bool fine){float h=(p.y-B)/H;if(h<0.||h>1.)return 0.;float c=cover(p.xz);if(c<=.01)return 0.;float top=mix(.16,1.,c*c);float prof=smoothstep(0.,.05,h)*smoothstep(top,top*.3,h);vec3 q=(p+vec3(uCloud.x,0.,uCloud.y))*vec3(1.,1.15,1.);vec4 n=texture(uN3,q*.00031);float d=clamp(n.r-(1.-c*prof),0.,1.)/max(c,.05);if(d<=0.)return 0.;if(fine){vec4 e=texture(uN3,q*.0016+vec3(n.g*.07));d=clamp(d-mix(1.-e.b,e.b,clamp(h*4.,0.,1.))*.55*(1.-d*.7),0.,1.);}return d*mix(.55,1.5,h);}
float hg(float c,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
vec3 lit(vec3 p,float d,vec3 s,vec3 L,float cs){float od=0.,st=70.;vec3 q=p;for(int i=0;i<LS;i++){q+=s*st;od+=den(q,i<2)*st;st*=1.75;}od*=.034;float E=0.,a=1.,b=1.,g=1.;for(int k=0;k<3;k++){E+=b*exp(-od*a)*mix(hg(cs,.78*g),hg(cs,-.22*g),.35);a*=.28;b*=.52;g*=.5;}return L*E*(1.-.55*exp(-d*70.));}
void main(){vec2 q=(vUv-.5)/.49;float r2=dot(q,q);if(r2>1.05){o=vec4(0.,0.,0.,1.);return;}r2=min(r2,.9994);vec3 dir=normalize(vec3(2.*q.x,1.-r2,2.*q.y)/(1.+r2));dir.y=max(dir.y,.004);
const float R=6.36e6;float t0=-R*dir.y+sqrt(R*R*dir.y*dir.y+2.*R*B+B*B),t1=-R*dir.y+sqrt(R*R*dir.y*dir.y+2.*R*(B+H)+(B+H)*(B+H));t1=min(t1,t0+13000.);
float T=1.,dt=(t1-t0)/float(NS),t=t0+dt*h1(gl_FragCoord.xy+uSeed);vec3 S=vec3(0.);float cs=dot(dir,uSunD),cm=dot(dir,uMoonD),far=0.,fw=0.;vec3 amb=skyAt(vec3(.0,1.,.0))*1.15+skyAt(normalize(vec3(-uSunD.x,.35,-uSunD.z)))*.55,hz=skyAt(normalize(vec3(dir.x,.03,dir.z)));
for(int i=0;i<NS;i++){if(T<.012)break;vec3 p=dir*t;p.y=length(p+vec3(0.,R,0.))-R;float d=den(p,true);if(d>.002){float h=clamp((p.y-B)/H,0.,1.),se=d*.034,tr=exp(-se*dt);vec3 I=lit(p,d,uSunD,uLitC,cs)*3.6+lit(p,d,uMoonD,uLitM,cm)*3.+amb*(.36+.64*h)*.42;S+=T*(1.-tr)*I;fw+=T*(1.-tr);far+=T*(1.-tr)*t;T*=tr;}t+=dt;}
float fd=fw>0.?exp(-pow(far/fw/26000.,1.35)):1.;S=mix(hz*(1.-T),S,fd);
float ci=0.;{vec2 p=dir.xz/dir.y*7500.;if(dir.y>.05){vec4 a=texture(uWx,(p*vec2(.35,1.)+uCloud.xy*1.7)*.00003),b=texture(uWx,(p*vec2(1.6,.5)+uCloud.xy*2.)*.00013);ci=smoothstep(.46,.95,a.r*.75+b.r*.35)*smoothstep(.05,.3,dir.y)*.2;}}
vec3 cc=uLitC*(hg(cs,.6)*2.2+.09)+uLitM*(hg(cm,.6)*2.+.09)+amb*.18;S+=T*ci*cc;T*=1.-ci*.72;
o=vec4(S,T);if(any(isnan(o)))o=vec4(0.,0.,0.,1.);if(uAcc<1.)o=mix(texture(uLast,vUv),o,uAcc);}`;

export class Air {
  private lut = target(256, 160, { wrapS: THREE.RepeatWrapping }); private wx: THREE.WebGLRenderTarget; private n3: THREE.WebGL3DRenderTarget; private domes: THREE.WebGLRenderTarget[] = [];
  private sky = new Pass(SKY, air as unknown as Record<string, THREE.IUniform>); private cloud: Pass | undefined; private key = ''; private tile = 0; private size = 0; private made = false; private readonly own = { uN3: { value: null as THREE.Texture | null }, uLitC: { value: new THREE.Color() }, uLitM: { value: new THREE.Color() }, uSeed: { value: 0 }, uAcc: { value: 1 }, uLast: { value: null as THREE.Texture | null } };
  constructor(private readonly r: THREE.WebGLRenderer) {
    this.wx = target(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); air.uWx.value = this.wx.texture;
    this.n3 = new THREE.WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false }); const t = this.n3.texture; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.format = THREE.RGBAFormat;
    this.own.uN3.value = t; air.uSky.value = this.lut.texture; this.noise();
  }
  /** Draws the maps the clouds are made from; once at the start and again after a lost graphics context. */
  private noise() {
    const r = this.r, w = new Pass(WX, {}), z = { value: 0 }, p = new Pass(NOISE3, { uZ: z }), N = 64; w.run(r, this.wx); w.dispose();
    for (let i = 0; i < N; i++) { z.value = (i + 0.5) / N; p.run3(r, this.n3, i); } p.dispose(); r.setRenderTarget(null);
  }
  /** Size of the picture of the clouds and the number of steps through them. */
  quality(size: number, steps: number, light: number) {
    if (size === this.size) return; this.size = size; for (const d of this.domes) d.dispose(); this.domes = [0, 1, 2].map(() => target(size, size)); this.cloud?.dispose();
    this.cloud = new Pass(CLOUD, { ...air, ...this.own } as unknown as Record<string, THREE.IUniform>, { NS: steps, LS: light }); this.made = false; air.uDome0.value = this.domes[0]!.texture; air.uDome.value = this.domes[1]!.texture;
  }
  /** Sun and moon for the hour, and the light that reaches the ground from each. */
  set(h: number, day: number, cloud: number, dust: number, dt: number) {
    const a = ((h - 6) / 13.4) * Math.PI, s = air.uSunD.value, m = air.uMoonD.value; s.set(Math.cos(a) * 0.95, Math.sin(a), 0.42).normalize(); if (h < 4 || h > 21.4) s.y = Math.min(s.y, -0.3); s.normalize();
    const b = ((h + (h < 12 ? 24 : 0) - 18.2) / 12.4) * Math.PI; m.set(Math.cos(b) * 0.8, Math.max(-0.4, Math.sin(b) * 0.86), 0.5).normalize(); air.uPhase.value = ((day + 9) % 29.5) / 29.5;
    const T = transmit(s.y, dust), full = 0.35 + 0.65 * Math.abs(Math.cos((air.uPhase.value - 0.5) * Math.PI)), up = smooth(-0.075, 0.01, s.y); air.uDust.value = dust; air.uSunL.value.setRGB(SUN, SUN, SUN); air.uMoonL.value.setRGB(0.62, 0.78, 1.05).multiplyScalar(0.15 * full * smooth(0.1, -0.1, s.y)); air.uNight.value = smooth(0.05, -0.16, s.y);
    this.sunC.setRGB(T[0], T[1], T[2]).multiplyScalar(SUN * up); const N = transmit(Math.max(0.02, m.y), 1); this.moonC.setRGB(N[0] * 0.8, N[1] * 0.92, N[2] * 1.12).multiplyScalar(0.36 * full * smooth(-0.02, 0.12, m.y) * smooth(0.02, -0.12, s.y));
    const C = air.uCloud.value; C.x += dt * 7; C.y += dt * 3; C.z = cloud; C.w = lerp(0.4, 0.5, smooth(0.5, 1, cloud)); air.uTime.value += dt;
    const high = transmit(clamp(s.y + 0.025, -0.02, 1), dust * 0.4), hu = smooth(-0.09, -0.01, s.y); this.own.uLitC.value.setRGB(high[0], high[1], high[2]).multiplyScalar(SUN * hu); this.own.uLitM.value.copy(air.uMoonL.value).multiplyScalar(1.6);
  }
  /** What the sky gives to a level surface, to a wall, and how it looks along the horizon. */
  readonly up = new THREE.Color(); readonly side = new THREE.Color(); readonly rim = new THREE.Color(); private ak = '';
  ambient(cloud: number) {
    const s = air.uSunD.value, m = air.uMoonD.value, k = [s.x, s.y, m.y, cloud, air.uDust.value * 0.3].map((v) => Math.round(v * 90)).join(); if (k === this.ak) return; this.ak = k; const u = [0, 0, 0], w = [0, 0, 0], ml = air.uMoonL.value.g; let uw = 0, ww = 0;
    for (const [e, n] of [[0.09, 6], [0.42, 6], [0.9, 5], [1.4, 1]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + e, d: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], c = skyLight(d, [s.x, s.y, s.z], [m.x, m.y, m.z], air.uDust.value, ml), g = Math.cos(e) / n; uw += g * d[1]; if (e < 0.6) ww += g; c.forEach((v, q) => { u[q] = u[q]! + v * g * d[1]; if (e < 0.6) w[q] = w[q]! + v * g; }); }
    this.up.setRGB(u[0]! / uw, u[1]! / uw, u[2]! / uw).multiplyScalar(Math.PI); this.rim.setRGB(w[0]! / ww, w[1]! / ww, w[2]! / ww); this.side.copy(this.rim).multiplyScalar(Math.PI * 0.5);
    // Clouds even out the light: less blue, and a part of what they take from the sun comes back from all sides
    const f = this.sunC.clone().multiplyScalar(Math.max(0, s.y) * lerp(0.05, 0.26, cloud)); this.up.lerp(new THREE.Color().setScalar((this.up.r + this.up.g + this.up.b) / 3), cloud * 0.6).add(f);
    air.uSunG.value.copy(s.y > -0.03 ? this.sunC : this.moonC); air.uAmb.value.copy(this.up);
  }
  /** Colour of sun and moon on the ground. */ readonly sunC = new THREE.Color(); readonly moonC = new THREE.Color();
  /** Refills the table of the sky when the sun has moved, and draws the next piece of the clouds. */
  render(all = false) {
    const s = air.uSunD.value, m = air.uMoonD.value, k = [s.x, s.y, m.y, air.uDust.value * 0.2].map((v) => Math.round(v * 260)).join(); if (k !== this.key) { this.key = k; this.sky.run(this.r, this.lut); }
    if (!this.cloud) return; const n = 5, w = Math.ceil(this.size / n);
    if (all || !this.made) { // Everything at once, three times over with other offsets, so that no grain is left
      this.made = true; for (let i = 0; i < 3; i++) { const d = this.domes[2]!; d.scissorTest = false; this.own.uSeed.value = i * 31.7; this.own.uAcc.value = 1 / (i + 1); this.own.uLast.value = this.domes[1]!.texture; this.cloud.run(this.r, d); this.flip(); } air.uDome0.value = air.uDome.value; air.uDomeK.value = 1; this.tile = 0; return;
    }
    const d = this.domes[2]!; if (this.tile === 0) { this.own.uSeed.value = Math.random() * 90; this.own.uAcc.value = 0.3; this.own.uLast.value = this.domes[1]!.texture; }
    const i = this.tile % n, j = Math.floor(this.tile / n); d.scissorTest = true; d.scissor.set(i * w, j * w, w, w); this.cloud.run(this.r, d); this.tile++; air.uDomeK.value = this.tile / (n * n);
    if (this.tile >= n * n) { this.tile = 0; d.scissorTest = false; this.flip(); air.uDomeK.value = 0; }
  }
  /** The one before, the newest, and the one that is being drawn. */
  private flip() { this.domes.push(this.domes.shift()!); air.uDome0.value = this.domes[0]!.texture; air.uDome.value = this.domes[1]!.texture; }
  /** Draws everything anew after a lost graphics context. */
  restore() { this.noise(); this.made = false; this.key = ''; }
}
/** Sky, sun, moon in its phase, stars and the picture of the clouds, for the dome and for reflections. */
export function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { ...air, uDisc: { value: 1 } } as unknown as Record<string, THREE.IUniform>, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vD;void main(){vD=(modelMatrix*vec4(position,0.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D uSky,uDome,uDome0;uniform vec3 uSunD,uMoonD,uSunL,uMoonL;uniform vec3 uSunG,uAmb;uniform float uDomeK,uNight,uTime,uDisc,uPhase;varying vec3 vD;${SKYLUT}${DOMEUV}${HASH}
vec3 stars(vec3 d){float a=uTime*.00007;d.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*d.xy;vec3 c=vec3(0.);vec3 A=abs(d);int f=A.x>A.y&&A.x>A.z?0:A.y>A.z?1:2;vec2 p=f==0?d.yz/A.x:f==1?d.xz/A.y:d.xy/A.z;float k=float(f)*17.+(f==0?d.x:f==1?d.y:d.z)*3.;
for(int l=0;l<2;l++){float n=l==0?46.:120.;vec2 q=p*n,i=floor(q);vec2 r=vec2(h1(i+k),h1(i+k+31.7));vec2 e=fract(q)-.2-r*.6;float m=h1(i+k+77.),b=m>(l==0?.86:.72)?pow(h1(i+k+9.),l==0?5.:3.)*(l==0?1.6:.35):0.;float tw=.75+.25*sin(uTime*(3.+6.*r.x)+r.y*40.);c+=b*tw*exp(-dot(e,e)*(l==0?190.:75.))*mix(vec3(1.,.82,.66),vec3(.72,.84,1.2),h1(i+k+5.));}
vec3 gn=normalize(vec3(.45,.35,.82));float g=dot(d,gn),w=0.,s=.5;vec3 q=d*3.;for(int i=0;i<4;i++){vec3 u=floor(q),v=fract(q);v=v*v*(3.-2.*v);float z=0.;for(int o=0;o<8;o++){vec3 h=vec3(o&1,(o>>1)&1,o>>2),W=mix(1.-v,v,h);z+=W.x*W.y*W.z*h3(u+h).x;}w+=s*z;s*=.5;q*=2.1;}c+=vec3(.5,.55,.72)*exp(-g*g*16.)*smoothstep(.32,.75,w)*.075;return c;}
float mn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float rg(vec2 p,int n){float a=.5,s=0.,w=1.;for(int i=0;i<n;i++){float r=1.-abs(mn(p)*2.-1.);r*=r*w;w=clamp(r*2.4,0.,1.);s+=a*r;a*=.56;p=mat2(1.6,1.2,-1.2,1.6)*p+7.;}return s;}
/** Ranges beyond the edge of the county, 20 to 70 km away: ridges, faces towards and away from the sun, and the air in between. */
vec4 ranges(vec3 d){vec2 a=normalize(d.xz);float el=d.y/length(d.xz);vec4 o=vec4(0.);if(el>.17||el<-.05)return o;vec3 hz=skyAt(normalize(vec3(d.x,.012,d.z)));
for(int k=0;k<3;k++){float f=k==0?3.1:k==1?2.3:1.7,big=mn(a*f*.8+float(k)*13.+4.),top=(k==0?.032:k==1?.066:.1)*smoothstep(.2,.7,big)*(.35+1.1*rg(a*f*3.+float(k)*5.,6))+(k==0?.006:.004);if(el<top){float t=clamp(el/top,0.,1.);vec2 q=vec2(atan(a.y,a.x)*f*8.+el*17.,el*(k==0?70.:46.));vec2 e=vec2(.06,0.);float h0=rg(q,5),hx=rg(q+e,5);vec2 sd=normalize(uSunD.xz+1e-4);float side=dot(sd,vec2(-a.y,a.x)),face=clamp(.45+(h0-hx)*side*9.+uSunD.y*.35-dot(sd,a)*.25,.04,1.);
vec3 al=mix(vec3(.115,.085,.06),vec3(.2,.145,.105),h0);al=mix(al,vec3(.05,.065,.045),(1.-t)*.6*smoothstep(.2,.6,mn(q*.7)));al=mix(al,vec3(.55,.57,.6),smoothstep(.1,.125,el+h0*.03)*step(1.5,float(k)));
float T=exp(-(k==0?.2:k==1?.42:.68)*(1.35-.7*t))*smoothstep(.012,.085,el);vec3 c=al*(uSunG*face*max(.25,smoothstep(-.02,.2,uSunD.y))+uAmb*3.1416*.9)*.3183;o=vec4(mix(hz,c,T),1.);break;}}return o;}
void main(){vec3 d=normalize(vD);vec3 c=skyAt(d);float s=dot(d,uSunD),low=smoothstep(-.012,.004,d.y);vec4 mt=ranges(d);
vec2 uv=domeUv(d);vec4 cl=d.y>-.02?mix(texture(uDome0,uv),texture(uDome,uv),uDomeK):vec4(0.,0.,0.,1.);cl.a=mix(1.,cl.a,smoothstep(-.01,.03,d.y));cl.rgb*=smoothstep(-.01,.03,d.y);
if(uDisc>.5){vec3 tr=clamp(c/max(max(c.r,c.g),max(c.b,1e-4)),0.,1.);float r=acos(clamp(s,-1.,1.))/.0068;if(r<1.)c+=mix(vec3(1.,.55,.25),vec3(1.,.96,.88),smoothstep(0.,.3,uSunD.y))*420.*pow(1.-r*r*.86,.45)*low*smoothstep(-.02,.0,uSunD.y);
float mc=dot(d,uMoonD);if(mc>.9997&&uMoonD.y>-.1){vec3 X=normalize(cross(vec3(0.,1.,0.),uMoonD)),Y=cross(uMoonD,X);vec2 q=vec2(dot(d,X),dot(d,Y))/.0165;float rr=dot(q,q);if(rr<1.){vec3 n=vec3(q,sqrt(1.-rr));float a=(uPhase-.5)*6.2831853,li=smoothstep(-.03,.25,dot(n,vec3(sin(a),.08,cos(a))));float mr=0.,w=.5;vec2 z=q*2.2+3.;for(int i=0;i<4;i++){vec2 I=floor(z),F=fract(z);F=F*F*(3.-2.*F);mr+=w*mix(mix(h1(I),h1(I+vec2(1,0)),F.x),mix(h1(I+vec2(0,1)),h1(I+1.),F.x),F.y);w*=.5;z*=2.3;}c=mix(c,vec3(1.,.97,.9)*mix(.42,1.05,smoothstep(.3,.62,mr))*(.02+li)*1.5*(.12+.88*uNight),smoothstep(1.,.93,rr)*low);}else c+=vec3(.6,.7,.9)*exp(-(rr-1.)*.35)*.02*uNight;}
if(uNight>.01)c+=stars(d)*uNight*low*smoothstep(0.,.22,d.y)*(mc>.99986?0.:1.);}
c=c*cl.a+cl.rgb;if(mt.a>.5)c=mt.rgb;gl_FragColor=vec4(c,1.);}` });
}
