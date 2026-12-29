import * as THREE from 'three';
import type { Look } from '../content/npcs';
import { clamp, lerp, smooth } from '../core/math';
import { hash2 } from '../core/rng';
import { Geo, MAT } from './geo';
import { DITHER, fileBytes, fileUrl, light, litMaterial, loadImage } from './material';
import { photos } from './photos';

/** Bones of the human rig. The first 19 carry every level of detail; lips, brows, cheeks, toes, coat tails and single fingers belong to people who are close. */
export const enum B { hips, chest, head, uaL, uaR, faL, faR, thL, thR, shL, shR, jaw, lid, ftL, ftR, hdL, hdR, fgL, fgR, lipU, lipD, cnL, cnR, brL, brR, ckL, ckR, toL, toR, clF, clB, f0 }
/** Bones shared by both levels of detail. */
export const BASIC = 19;
/** Finger bone: side 0 left / 1 right, finger 0 index … 3 little, 4 thumb, joint 0 or 1. */
export const finger = (side: number, f: number, j: number): number => B.f0 + side * 10 + f * 2 + j;
/** First and second joint of index, middle, ring, little finger and thumb, measured on the model of the hand. */
const FJ = [[[0.1964, 0.801, 0.0237], [0.1878, 0.7739, 0.0275]], [[0.202, 0.8016, -0.005], [0.1884, 0.7666, -0.0103]], [[0.2026, 0.8084, -0.0264], [0.1914, 0.7788, -0.0366]], [[0.1964, 0.8189, -0.047], [0.1875, 0.7995, -0.0564]], [[0.1988, 0.8732, 0.022], [0.1746, 0.8614, 0.0435]]];
type V3 = [number, number, number];
export const HP: V3[] = [[0, 0.94, 0], [0, 1.09, -0.005], [0, 1.52, -0.008], [0.198, 1.435, -0.008], [-0.198, 1.435, -0.008], [0.202, 1.175, -0.008], [-0.202, 1.175, -0.008], [0.095, 0.92, 0], [-0.095, 0.92, 0], [0.095, 0.5, 0], [-0.095, 0.5, 0], [0, 1.642, 0.012], [0, 1.675, 0.05], [0.095, 0.09, -0.01], [-0.095, 0.09, -0.01], [0.202, 0.915, -0.005], [-0.202, 0.915, -0.005], [0.202, 0.838, 0.004], [-0.202, 0.838, 0.004],
  [0, 1.613, 0.09], [0, 1.603, 0.09], [0.024, 1.608, 0.08], [-0.024, 1.608, 0.08], [0.03, 1.698, 0.085], [-0.03, 1.698, 0.085], [0.045, 1.64, 0.07], [-0.045, 1.64, 0.07], [0.095, 0.02, 0.1], [-0.095, 0.02, 0.1], [0, 0.95, 0.08], [0, 0.95, -0.08]];
for (const e of [1, -1]) for (const f of FJ) for (const p of f) HP.push([e * p[0]!, p[1]!, p[2]!]);
export const HPAR = [-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8, 2, 2, 9, 10, 5, 6, 15, 16, 2, 11, 2, 2, 2, 2, 2, 2, 13, 14, 0, 0];
for (const i of [0, 1]) for (let f = 0; f < 5; f++) HPAR.push(15 + i, B.f0 + i * 10 + f * 2);

/** Height of the eyes; glasses and headgear are modelled for 1.703 and moved with it. */
const HEAD = 1.675;
/** One mesh of the binary file: how many vertices and indices, and where each attribute starts. */
export interface Part { n: number; i: number; p: number; q: number; u: number; b: number; w: number; x: number; c: number; k?: number }
type RGB = [number, number, number];
interface BodyDef { name: string; near: Part; far: Part; ring: number[][]; mean: (RGB | null)[] }
interface HeadDef { name: string; fem: boolean; near: Part; far: Part; m: number; skin: RGB; hair: RGB }
export type HatName = 'slouch' | 'wide' | 'flat' | 'bowler' | 'tophat' | 'straw';
interface Meta { bodies: BodyDef[]; heads: HeadDef[]; hats: Record<HatName, { col: RGB; near: Part; far: Part }>; hands: Record<'male' | 'female', { near: Part; far: Part }>; morphs: string[]; morph: { max: number[]; n: number; at: number } }
let meta: Meta, D: ArrayBuffer;
/** Expressions the heads were given; the order of the weights in `Person.face`. */
export const enum Ex { jaw, up, lo, wide, pucker, press, smile, brow, frown, squint, blink }
const MORPHS = 11, MW = 4096;
/** What a vertex belongs to. */
const enum K { skin, hair, card, eye, mouth, cloth, hand, hat }
const uPc = { value: null as THREE.Texture | null }, uPn = { value: null as THREE.Texture | null }, uReg = { value: null as THREE.DataArrayTexture | null }, uMorph = { value: null as THREE.DataTexture | null }, uMax = { value: new Array<number>(MORPHS).fill(0) };
/** For tests: the scanned bodies without their photographs. */
export const usePeople = (m: unknown, b: ArrayBuffer) => { meta = m as Meta; D = b; uMax.value = meta.morph.max; };
const quarter = (i: number): [number, number, number, number] => [(i % 2) * 0.5, (i >> 1) * 0.5, 0.5, 0.5];
/** Loads the scanned people: meshes once, photographs again for every change of texture quality. */
export async function loadPeople(size: 512 | 1024 | 2048): Promise<void> {
  if (!meta) { const [m, b] = await Promise.all([fetch(fileUrl('people/cast.json')).then((r) => r.json()), fileBytes('people/cast.bin')]); usePeople(m, b); }
  if (!uMorph.value) {
    // Offsets of every vertex for every expression; the vertex shader reads only those that are in use
    const n = meta.morph.n * MORPHS, h = Math.ceil(n / MW), px = new Uint8Array(MW * h * 4), src = new Int8Array(D, meta.morph.at, n * 3); for (let i = 0; i < n; i++) { px[i * 4] = src[i * 3]! + 128; px[i * 4 + 1] = src[i * 3 + 1]! + 128; px[i * 4 + 2] = src[i * 3 + 2]! + 128; px[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(px, MW, h); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; uMorph.value = t;
  }
  const H = meta.heads.length, b = (n: number) => `people/${n}.webp`, hair = (p: string, last: string | undefined) => Array.from({ length: Math.ceil((H + (last ? 1 : 0)) / 4) }, (_, l) => [0, 1, 2, 3].filter((q) => l * 4 + q < H + (last ? 1 : 0)).map((q) => ({ url: b(l * 4 + q < H ? (p + (l * 4 + q)) as unknown as number : (last as unknown as number)), to: quarter(q) })));
  const [c, n, z] = await Promise.all([
    photos({ name: 'people', size, cover: true, layers: [...meta.bodies.map((_, i) => [{ url: `people/body${i}.webp` }]), ...meta.heads.map((_, i) => [{ url: `people/head${i}.webp` }]), ...hair('hair', 'strand'), [{ url: 'people/hats.webp' }]] }),
    photos({ name: 'people relief', size: Math.min(1024, size), normal: true, layers: [...meta.bodies.map((_, i) => [{ url: `people/relief${i}.webp` }]), ...hair('hairn', undefined)] }),
    uReg.value ?? stack('people/zones.png', 512, 8, false),
  ]);
  uPc.value?.dispose(); uPn.value?.dispose(); uPc.value = c; uPn.value = n; uReg.value = z;
}
export async function stack(file: string, size: number, layers: number, colour: boolean): Promise<THREE.DataArrayTexture> {
  const im = await loadImage(file), data = new Uint8Array(size * size * layers * (colour ? 4 : 1)), c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingEnabled = colour;
  for (let l = 0; l < layers; l++) { x.drawImage(im, 0, (l * im.height) / layers, im.width, im.height / layers, 0, 0, size, size); const d = x.getImageData(0, 0, size, size).data; if (colour) data.set(d, l * size * size * 4); else for (let i = 0; i < size * size; i++) data[l * size * size + i] = d[i * 4]!; }
  const t = new THREE.DataArrayTexture(data, size, size, layers);
  if (colour) { t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; } else { t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; }
  t.needsUpdate = true; return t;
}

/** Everything about one person that the shader needs: dyes, the direction of the eyes, the expression and the build of face and body. */
export interface Person { tint: THREE.Vector3[]; gaze: THREE.Vector3; face: Float32Array; /** First vertex in the table of expressions, 0 for none. */ morph: number; layer: THREE.Vector2; /** Girth, covered crown, usual brightness of the photographed hair. */ shape: THREE.Vector3; /** Width of the jaw, nose, length of the face, cheeks. */ own: THREE.Vector4; /** Usual brightness of the hat in its picture. */ hat: number; /** Usual brightness of the face in its picture. */ skin: number }
/** Photographed skin, cloth and hair. Regions are dyed to the person; the skin lets light through, the eyes turn and shine, hair is cut out of its pictures. */
export function personMaterial(o: Person): THREE.MeshStandardMaterial {
  // Layers of the pictures: bodies, heads, hair four to a sheet with the strands after the last, hats
  const H = meta.heads.length, L0 = 8 + H, L1 = L0 + Math.ceil((H + 1) / 4);
  const m = litMaterial({ side: THREE.DoubleSide }, 'person', (s) => {
    Object.assign(s.uniforms, { uPc, uPn, uReg, uMorph, uMax, uBump: light.uBump, uTint: { value: o.tint }, uGaze: { value: o.gaze }, uFc: { value: o.face }, uLy: { value: o.layer }, uShape: { value: o.shape }, uOwn: { value: o.own }, uOwn2: { value: o.hat }, uSkin: { value: o.skin } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float kd;attribute vec4 pc;varying float vKd;varying vec4 vPc;varying vec2 vSu;varying vec3 vRest;uniform sampler2D uMorph;uniform float uFc[${MORPHS}],uMax[${MORPHS}];uniform vec3 uShape;uniform vec4 uOwn;uniform vec2 uLy;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vKd=kd;vPc=pc;vSu=uv;
if(kd<4.5){
#ifdef FACE
for(int i=0;i<${MORPHS};i++){float w=uFc[i];if(w>.003){int a=(int(uLy.y)+gl_VertexID)*${MORPHS}+i;vec3 q=(texelFetch(uMorph,ivec2(a%${MW},a/${MW}),0).xyz*255.-128.)/127.;transformed+=q*abs(q)*uMax[i]*w;}}
#endif
float lo=smoothstep(1.668,1.6,transformed.y)*smoothstep(1.505,1.56,transformed.y);transformed.x*=1.+uOwn.x*lo;transformed.y-=uOwn.z*lo;if(kd<.5&&uShape.y>-.5){float sc=max(smoothstep(1.735,1.76,transformed.y),smoothstep(-.02,-.045,transformed.z)*smoothstep(1.64,1.665,transformed.y));transformed=mix(transformed,vec3(0.,1.68,-.01),sc*.045);}if(mod(uLy.x+.5,16.)>6.&&mod(uLy.x+.5,16.)<7.)transformed.z-=smoothstep(1.53,1.48,transformed.y)*step(0.,transformed.z)*.06;
vec3 q=transformed-vec3(0.,1.636,.104);transformed.z+=uOwn.y*exp(-dot(q,q)/.0004);q=vec3(abs(transformed.x)-.046,transformed.yz-vec2(1.632,.062));transformed+=vec3(sign(transformed.x),0.,.5)*uOwn.w*exp(-dot(q,q)/.0008);
if(uShape.y>.5&&transformed.y>1.685){float c=smoothstep(1.685,1.71,transformed.y);if(kd>1.5&&kd<2.5)transformed=vec3(0.,1.68,-.01);else{vec2 e=vec2(transformed.x/.08,(transformed.z+.008)/.097);float l=length(e);if(l>1.)transformed.xz=mix(transformed.xz,vec2(e.x/l*.08,e.y/l*.097-.008),c);transformed.y=min(transformed.y,uShape.y>1.5?1.704:1.8);}}
}else if(kd<5.5){float g=uShape.x-1.,w=smoothstep(1.5,1.3,transformed.y)*smoothstep(.72,.98,transformed.y),arm=smoothstep(.13,.2,abs(transformed.x))*smoothstep(.8,.9,transformed.y);transformed.x+=transformed.x*g*.7*mix(w,.8,arm)*(1.-arm)+sign(transformed.x)*g*.12*arm;transformed.z*=1.+g*(transformed.z>0.?1.5:.8)*w*(1.-arm);}
else if(kd<6.5)transformed.x+=sign(transformed.x)*(uShape.x-1.)*.12;
vRest=transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;varying float vKd;varying vec4 vPc;varying vec2 vSu;varying vec3 vRest;uniform sampler2DArray uPc,uPn,uReg;uniform vec3 uTint[11],uGaze,uShape;uniform float uOwn2,uSkin;uniform vec2 uLy;uniform float uBump;float skn,rgh,hairy;float h3(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f*=f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}vec3 dye(ivec2 q,int l,int n){q=clamp(q,ivec2(0),ivec2(n-1));return uTint[int(texelFetch(uReg,ivec3(q,l),0).r*8.+.4)];}`)
      .replace('#include <color_fragment>', `int kk=int(vKd+.5),bl=int(uLy.x+.5)%16,hd=int(uLy.x+.5)/16;vec2 su=vSu;float pl=float(8+hd);skn=0.;rgh=.9;hairy=0.;
if(kk==5)pl=float(bl);else if(kk==1||kk==2){int h=kk==1?hd:${H};pl=float(${L0}+h/4);su=su*.5+vec2(h%2,(h/2)%2)*.5;}else if(kk==7)pl=${L1}.;else if(kk==3){vec2 g=vec2(-uGaze.x,uGaze.y)/.0244*.13;su+=g;su=(su-vec2(.822,.066))*1.14+vec2(.822,.066);}
float occ=vPc.a;vec4 sf=texture(uPc,vec3(su,pl));vec3 px=sf.rgb;if((kk==1||kk==2)&&sf.a<.32+.36*${DITHER})discard;
if(kk==5){int n=textureSize(uReg,0).x;vec2 f=su*float(n)-.5;ivec2 q=ivec2(floor(f));f=fract(f);px*=mix(mix(dye(q,bl,n),dye(q+ivec2(1,0),bl,n),f.x),mix(dye(q+ivec2(0,1),bl,n),dye(q+ivec2(1,1),bl,n),f.x),f.y);int z=int(texelFetch(uReg,ivec3(clamp(ivec2(su*float(n)),ivec2(0),ivec2(n-1)),bl),0).r*8.+.4);skn=z==1?1.:0.;rgh=z==1?.52:z==6?.58:.92;
// The road is on everybody's boots, trouser legs and hems, and a little of it has reached the shoulders and elbows
if(z!=1){vec3 dp=vRest+vec3(uShape.x*37.);float a=n3(dp*vec3(8.,4.,8.)),b=n3(dp*34.),du=smoothstep(.85,.03,vRest.y)*(.3+.7*a)*.62+smoothstep(.5,.95,a)*.1;px=mix(px,vec3(.36,.27,.175)*(.55+.7*b),du*(.55+.45*b));rgh=mix(rgh,.96,du);px*=1.-.3*smoothstep(.62,.9,n3(dp*vec3(5.,3.,5.)+9.))*smoothstep(1.,.2,vRest.y);}}
else if(kk==0||kk==6){px*=uTint[8];skn=1.;rgh=.5;if(kk==0&&uShape.y>-.5){float sc=max(smoothstep(1.735,1.752,vRest.y),smoothstep(-.02,-.04,vRest.z)*smoothstep(1.655,1.67,vRest.y));sc=max(sc,smoothstep(1.7,1.715,vRest.y)*smoothstep(.55,.3,dot(px,vec3(.3,.59,.11))/uSkin));if(sc>.01){vec2 hu=vec2(fract(atan(vRest.x,vRest.z+.01)*1.9),clamp((vRest.y-1.6)*4.,.02,.98))*.46+vec2(${(H % 2) * 0.5 + 0.02},${((H >> 1) % 2) * 0.5 + 0.02});vec4 st=texture(uPc,vec3(hu,${L0 + (H >> 2)}.));px=mix(px,uTint[9]*(.55+1.1*st.a*min(1.,dot(st.rgb,vec3(1.)))),sc);occ=mix(occ,max(occ,.75),sc);}skn-=sc;}}else if(kk<3){float hl=dot(px,vec3(.3,.59,.11))/uShape.z;px=mix(uTint[9],uTint[9]*px/max(dot(px,vec3(.3,.59,.11)),.0004),.12)*(1.8*hl/(1.+.8*hl));if(!gl_FrontFacing)px*=.6;hairy=1.;rgh=.68;}else if(kk==3){rgh=.07;float ir=length((su-vec2(.822,.066))/.065),iz=smoothstep(.43,.37,ir);px*=mix(1.18,.58*(1.-.45*smoothstep(.3,.4,ir)),iz);px=mix(px,vec3(dot(px,vec3(.3,.59,.11))),.5*iz);}else if(kk==4)rgh=.32;else px=uTint[10]*pow(dot(px,vec3(.3,.59,.11))/uOwn2,.72);
float lum=dot(px,vec3(.3,.59,.11));px=mix(vec3(lum),px,skn>.5?.8:kk==3?.62:kk==5?.94:1.);diffuseColor.rgb=px*mix(vPc.rgb,vec3(1.),kk==0?step(1.735,vRest.y):0.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rgh+(skn>.5?.16*(.3-lum):.0),.05,1.);if(skn>.5&&kk==0&&abs(vRest.x)<.03&&vRest.y<1.622&&vRest.y>1.595)roughnessFactor-=.1;')
      .replace('#include <normal_fragment_maps>', `if(uBump>0.&&(kk==5||kk==1)){float nl=kk==5?float(bl):float(8+hd/4);vec2 rn=texture(uPn,vec3(su,nl)).rg*2.-1.;vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 t0=dFdx(su),t1=dFdy(su);vec3 p1=cross(q1,normal),p0=cross(normal,q0),Tt=p1*t0.x+p0*t1.x,Bt=p1*t0.y+p0*t1.y;float dm=max(dot(Tt,Tt),dot(Bt,Bt));if(dm>0.)normal=normalize(normal*sqrt(max(.05,1.-dot(rn,rn)))+(Tt*rn.x-Bt*rn.y)*inversesqrt(dm)*uBump);}
if(uBump>0.&&skn>.5){float hx=dFdx(lum),hy=dFdy(lum);vec3 sp=-vViewPosition,ax=dFdx(sp),ay=dFdy(sp),R1=cross(ay,normal),R2=cross(normal,ax);float dt=dot(ax,R1);normal=normalize(abs(dt)*normal-sign(dt)*(hx*R1+hy*R2)*.0045*uBump*(1.-smoothstep(2.,7.,length(vViewPosition))));}`)
      .replace('#include <lights_fragment_end>', `irradiance*=occ;
#ifdef STANDARD
radiance*=occ*occ;
#endif
#include <lights_fragment_end>
if(hairy>.5){reflectedLight.directSpecular*=.14;reflectedLight.indirectSpecular*=.2;}
#if NUM_DIR_LIGHTS>0
{float nl=dot(geometryNormal,directionalLights[0].direction);vec3 L=directionalLights[0].color*rmSun;
if(skn>.5){float w=smoothstep(-.42,.12,nl)*(1.-smoothstep(.0,.42,nl));reflectedLight.directDiffuse+=diffuseColor.rgb*L*w*vec3(.034,.0125,.008);reflectedLight.indirectDiffuse*=vec3(1.04,1.,.97);}
if(hairy>.5){vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),T=normalize(up-geometryNormal*dot(up,geometryNormal)+1e-4),H=normalize(directionalLights[0].direction+geometryViewDir);float th=dot(T,H),sn=sqrt(max(0.,1.-th*th));reflectedLight.directSpecular+=directLight.color*saturate(nl+.25)*(pow(sn,90.)*.035+pow(sn,18.)*.02*diffuseColor.rgb*4.);}}
#endif`);
  });
  if (o.morph >= 0) { m.defines = { ...m.defines, FACE: '' }; m.customProgramCacheKey = () => 'person face'; } m.name = 'person'; return m;
}

/** Which scanned body and head a look is dressed from. */
export interface Cast { body: number; head: number; fem: boolean; n: number; hat?: HatName | undefined }
export const enum Body { hero, coat, hand, barman, drifter, lady, hostess, granny }
/** The first eleven are lent to everybody; the rest belong to one person each, as the first does to Elias. */
const enum Face { hero, sheriff, native, young, barman, gent, cattleman, lady, hostess, rosa, granny, ruth }
const lum = (h: number) => ((h >> 16) & 255) * 0.3 + ((h >> 8) & 255) * 0.59 + (h & 255) * 0.11;
export function cast(l: Look): Cast {
  const fem = !!l.skirt || !!l.fem, n = hash2(l.coat % 9973, l.hair % 7919, l.pants % 6101), n2 = hash2(l.hair % 997, l.skin % 883, l.coat % 661), tone = lum(l.skin), grey = lum(l.hair) > 140;
  const body = l.hero ? Body.hero : l.skirt ? (l.apron || l.headscarf !== undefined ? (grey || n < 0.55 ? Body.granny : Body.lady) : l.pendant && (l.scarf !== undefined || n < 0.22) ? Body.hostess : Body.lady) : l.fem ? (l.vest !== undefined ? Body.hero : Body.drifter)
    : l.apron ? Body.barman : l.tie !== undefined ? Body.coat : l.rolled || l.strap ? Body.hand : l.vest !== undefined ? (n < 0.45 ? Body.coat : n < 0.75 ? Body.hero : Body.hand) : n < 0.5 ? Body.drifter : Body.hand;
  const own = l.face ? meta.heads.findIndex((h) => h.name === l.face) : -1, head = own >= 0 ? own : l.hero ? Face.hero : fem ? (tone < 118 ? Face.ruth : grey ? Face.granny : n2 > 0.5 ? Face.hostess : Face.lady) : tone < 84 ? Face.cattleman : tone < 118 ? (n2 > 0.55 ? Face.native : Face.cattleman)
    : grey ? Face.sheriff : l.beard ? (n2 > 0.48 ? Face.sheriff : Face.gent) : l.moustache ? (n2 > 0.5 ? Face.barman : Face.gent) : n2 > 0.6 && lum(l.hair) < 60 ? Face.native : Face.young;
  const hat: HatName | undefined = l.hat === undefined || l.hatStyle === 'bonnet' ? undefined : l.hero ? 'slouch' : l.hatStyle === 'bowler' ? (n2 > 0.82 ? 'tophat' : 'bowler') : l.hatStyle === 'flat' ? 'flat' : l.hatStyle === 'straw' ? 'straw' : lum(l.hat) > 105 && n < 0.7 ? 'wide' : n > 0.85 ? 'flat' : 'slouch';
  return { body, head, fem, n, hat };
}
const bright = (c: RGB) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
/** Dyes for the eight zones of the clothes, then skin, hair and hat, each relative to what was photographed. */
export function tints(l: Look, c: Cast): THREE.Vector3[] {
  const T = new THREE.Color(), one = () => new THREE.Vector3(1, 1, 1), to = (hex: number | undefined, m: RGB | null | undefined, k = 0.9, soft = 0, lo = 0.12, hi = 7) => { const v = one(); if (hex === undefined || !m) return v; T.set(hex); if (soft) { const y = T.r * 0.3 + T.g * 0.59 + T.b * 0.11; T.r = lerp(T.r, y, soft); T.g = lerp(T.g, y, soft); T.b = lerp(T.b, y, soft); } [T.r, T.g, T.b].forEach((q, i) => v.setComponent(i, clamp(Math.exp(Math.log(Math.max(q, 0.003) / Math.max(m[i]!, 0.003)) * k), lo, hi))); return v; };
  const M = meta.bodies[c.body]!.mean, H = meta.heads[c.head]!, skin = l.hero || l.face ? one() : to(l.skin, H.skin, 0.4, 0.15, 0.55, 1.35), flat = (h: number, m: RGB, k: number, soft: number) => { T.set(h); const y = bright([T.r, T.g, T.b]), v = new THREE.Vector3(); [T.r, T.g, T.b].forEach((q, i) => v.setComponent(i, lerp(m[i]!, lerp(q, y, soft), k))); return v; }, hat = l.hat === undefined || !c.hat ? one() : flat(l.hat, meta.hats[c.hat].col, 0.7, 0.25);
  // Bare arms and necks on the clothed scans take the colour of this person's own face
  const arms = one(); if (M[1]) for (let i = 0; i < 3; i++) arms.setComponent(i, (H.skin[i]! * 0.9 * skin.getComponent(i)) / M[1][i]!);
  if (l.hero) { const b = Array.from({ length: 8 }, one); if (l.heroCoat !== undefined) b[3] = to(l.heroCoat, M[3], 0.85); return [...b, one(), new THREE.Vector3(...H.hair), hat]; }
  const shade = (h: number, f: number) => new THREE.Color(h).multiplyScalar(f).getHex(), shirt = l.shirt ?? 0xb8ab90, B0 = c.body;
  // Dyes of the period: strong enough to tell people apart, never brighter than worn cloth
  const outer = B0 === Body.barman || B0 === Body.granny ? 0xc9bb9f : l.coat, under = B0 === Body.lady ? (l.bodice ?? shirt) : B0 === Body.hostess ? shade(l.coat, 0.5) : B0 === Body.granny ? l.coat : B0 === Body.hand ? (l.vest === undefined ? l.coat : shirt) : shirt, low = B0 === Body.lady ? l.coat : l.pants;
  return [one(), arms, to(l.vest ?? shade(l.coat, 0.7), M[2], 0.8, 0.25), to(outer, M[3], 0.8, 0.25), to(under, M[4], B0 === Body.hostess ? 1 : 0.8, B0 === Body.hostess ? 0 : 0.22), to(low, M[5], 0.75, 0.28), to(shade(0x5a3c28, 0.7 + c.n * 0.5), M[6], 0.5), to(l.tie ?? l.scarf ?? l.bodice ?? 0x5a4a3a, M[7], 0.8, 0.15), skin, flat(l.hair, H.hair, l.face ? 0.35 : 0.7, 0.15), hat];
}
/** Variation that keeps two people with the same scan from looking like twins. */
export const build = (l: Look, c: Cast): { shape: THREE.Vector3; own: THREE.Vector4; hat: number; skin: number } => { const h = (a: number, b: number, s: number) => hash2(a % 5003, b % 4001, s) - 0.5, on = l.hero || l.face ? 0 : 1, st = clamp(l.stout ?? 1, 0.9, 1.35); return { skin: bright(meta.heads[c.head]!.skin), hat: c.hat ? bright(meta.hats[c.hat].col) : 1, shape: new THREE.Vector3(l.hero ? 1 : 0.97 + (st - 1) * 1.1 + c.n * 0.05, /* a felt crown is narrower than the skull of the scan, so the head ends at its brim */ c.hat === 'slouch' || c.hat === 'wide' ? 2 : l.hat !== undefined || l.headscarf !== undefined ? 1 : /* a bald crown stays skin */ l.face === 'vale' ? -1 : 0, Math.max(0.004, bright(meta.heads[c.head]!.hair))), own: new THREE.Vector4(on * (h(l.hair, l.coat, 3) * 0.13 + (st - 1) * 0.25), on * h(l.skin, l.coat, 6) * 0.009, on * h(l.coat, l.pants, 4) * 0.012, on * (h(l.pants, l.hair, 5) * 0.004 + (st - 1) * 0.012)) }; };

/* ── Meshes, shared by everybody who wears them ── */
const cache = new Map<string, THREE.BufferGeometry>();
export interface Raw { n: number; p: Float32Array; q: Int8Array; u: Uint16Array; b: Uint8Array; w: Uint8Array; c: Uint8Array; k: Uint8Array; x: Uint16Array }
export function raw(a: Part, kind: number, D: ArrayBuffer): Raw { const q = new Int16Array(D, a.p, a.n * 3), p = new Float32Array(a.n * 3); for (let i = 0; i < p.length; i++) p[i] = q[i]! / 16000; return { n: a.n, p, q: new Int8Array(D, a.q, a.n * 3), u: new Uint16Array(D, a.u, a.n * 2), b: new Uint8Array(D, a.b, a.n * 4), w: new Uint8Array(D, a.w, a.n * 4), c: new Uint8Array(D, a.c, a.n * 4), k: a.k === undefined ? new Uint8Array(a.n).fill(kind) : new Uint8Array(D, a.k, a.n), x: new Uint16Array(D, a.x, a.i) }; }
/** The other hand: mirrored, with the bones of the other side. */
const mirror = (r: Raw): Raw => { const p = r.p.slice(), q = r.q.slice(), b = r.b.slice(), x = r.x.slice(); for (let i = 0; i < r.n; i++) { p[i * 3] = -p[i * 3]!; q[i * 3] = -q[i * 3]!; } for (let i = 0; i < b.length; i++) { const v = b[i]!; b[i] = v >= B.f0 ? v + 10 : v + 1; } for (let i = 0; i < x.length; i += 3) { const t = x[i + 1]!; x[i + 1] = x[i + 2]!; x[i + 2] = t; } return { ...r, p, q, b, x }; };
export function join(list: Raw[]): THREE.BufferGeometry {
  const n = list.reduce((a, r) => a + r.n, 0), m = list.reduce((a, r) => a + r.x.length, 0), g = new THREE.BufferGeometry(), all = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(out: T, k: 'p' | 'q' | 'u' | 'b' | 'w' | 'c' | 'k'): T => { let o = 0; for (const r of list) { out.set(r[k], o); o += r[k].length; } return out; };
  g.setAttribute('position', new THREE.BufferAttribute(all(new Float32Array(n * 3), 'p'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(all(new Int8Array(n * 3), 'q'), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(all(new Uint16Array(n * 2), 'u'), 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(all(new Uint8Array(n * 4), 'b'), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(all(new Uint8Array(n * 4), 'w'), 4, true)); g.setAttribute('pc', new THREE.BufferAttribute(all(new Uint8Array(n * 4), 'c'), 4, true)); g.setAttribute('kd', new THREE.BufferAttribute(all(new Uint8Array(n), 'k'), 1));
  const x = n > 65535 ? new Uint32Array(m) : new Uint16Array(m); let o = 0, v = 0; for (const r of list) { for (let i = 0; i < r.x.length; i++) x[o + i] = r.x[i]! + v; o += r.x.length; v += r.n; } g.setIndex(new THREE.BufferAttribute(x, 1)); g.userData['shared'] = true; return g;
}
const shared = (k: string, f: () => Raw[]) => { let g = cache.get(k); if (!g) cache.set(k, (g = join(f()))); return g; };
const hands = (h: number, lv: 'near' | 'far') => { const r = raw(meta.hands[meta.heads[h]!.fem ? 'female' : 'male'][lv], K.hand, D); r.k = new Uint8Array(r.n).fill(K.hand); return [r, mirror(r)]; };
/** Up close clothes, head with hands, and hat are separate meshes that people share; far away they are one. */
export const nearGeos = (c: Cast): THREE.BufferGeometry[] => [shared('b' + c.body, () => [raw(meta.bodies[c.body]!.near, K.cloth, D)]), shared('h' + c.head, () => [raw(meta.heads[c.head]!.near, K.skin, D), ...hands(c.head, 'near')]), ...(c.hat ? [shared('t' + c.hat, () => [raw(meta.hats[c.hat!].near, K.hat, D)])] : [])];
export const farGeo = (c: Cast): THREE.BufferGeometry => shared(`f${c.body}.${c.head}.${c.hat ?? ''}`, () => [raw(meta.bodies[c.body]!.far, K.cloth, D), raw(meta.heads[c.head]!.far, K.skin, D), ...hands(c.head, 'far'), ...(c.hat ? [raw(meta.hats[c.hat].far, K.hat, D)] : [])]);
export const morphBase = (c: Cast): number => meta.heads[c.head]!.m;
/** Whatever is modelled on top of the scans: a badge, a strap, glasses, a headscarf. Undefined when there is nothing. */
export function extras(l: Look, c: Cast): Geo | undefined {
  const g = new Geo(), R = meta.bodies[c.body]!.ring, at = (y: number, a: number): number => { const r = clamp((y - 0.94) / 0.02, 0, R.length - 1.001), i = Math.floor(r), f = r - i, k = (((a / 6.28319) % 1) + 1) % 1 * 16, j = Math.floor(k), h = k - j, v = (q: number) => lerp(R[q]![j]!, R[q]![(j + 1) % 16]!, h); return lerp(v(i), v(i + 1), f); };
  dress(g, l, c, true, (x, y, f) => { let bz = 0.12 * f, bd = 9; for (let k = -16; k <= 16; k++) { const a = (k / 16) * 1.5 + (f > 0 ? 0 : Math.PI), r = at(y, a), d = Math.abs(Math.sin(a) * r - x); if (d < bd) { bd = d; bz = Math.cos(a) * r; } } return bz; });
  return g.empty ? undefined : g;
}
type W = [number, number][];
/** Collects textured grid pieces with their bone weights. */
export class Mesh {
  p: number[] = []; n: number[] = []; u: number[] = []; l: number[] = []; f: number[] = []; si: number[] = []; sw: number[] = []; i: number[] = [];
  grid(R: number[], K: number[], at: (r: number, c: number) => V3, uv: (r: number, c: number) => [number, number], layer: number, w: (x: number, y: number, z: number, r: number) => W, flip = false, skip?: (r: number, c: number) => boolean, fc?: (r: number, c: number) => [number, number]) {
    const o = this.p.length / 3, nr = R.length, nc = K.length, P: V3[] = []; for (const r of R) for (const c of K) P.push(at(r, c));
    const a = new THREE.Vector3(), b = new THREE.Vector3(), closed = Math.hypot(P[0]![0] - P[nc - 1]![0], P[0]![2] - P[nc - 1]![2]) < 0.002;
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      const c0 = c ? c - 1 : closed ? nc - 2 : c, c1 = c < nc - 1 ? c + 1 : closed ? 1 : c, u0 = P[Math.max(0, r - 1) * nc + c]!, u1 = P[Math.min(nr - 1, r + 1) * nc + c]!, l = P[r * nc + c0]!, m = P[r * nc + c1]!, v = P[r * nc + c]!, g = uv(R[r]!, K[c]!);
      a.set(m[0] - l[0], m[1] - l[1], m[2] - l[2]); b.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); a.cross(b).normalize(); if (flip) a.negate(); if (!(a.lengthSq() > 0.5)) a.set(0, 1, 0);
      this.p.push(...v); this.n.push(a.x, a.y, a.z); this.u.push(...g); this.l.push(layer); if (fc) this.f.push(...fc(R[r]!, K[c]!)); else this.f.push(9, 9); const q = w(v[0], v[1], v[2], R[r]!); for (let k = 0; k < 4; k++) { this.si.push(q[k]?.[0] ?? 0); this.sw.push(q[k]?.[1] ?? 0); }
      if (r < nr - 1 && c < nc - 1 && !skip?.(R[r]!, K[c]!)) { const A = o + r * nc + c, B = A + 1, C = A + nc, E = C + 1; if (flip) this.i.push(A, E, B, A, C, E); else this.i.push(A, B, E, A, E, C); }
    }
  }
  build(g: Geo): THREE.BufferGeometry {
    const x = g.build(), n = x.getAttribute('position').count, m = this.p.length / 3, out = new THREE.BufferGeometry(), J = (mine: number[], k: string, s: number) => { const a = new Float32Array((m + n) * s); a.set(mine); if (n) a.set(x.getAttribute(k).array as Float32Array, m * s); return new THREE.BufferAttribute(a, s); };
    out.setAttribute('position', J(this.p, 'position', 3)); out.setAttribute('normal', J(this.n, 'normal', 3)); out.setAttribute('uv', J(this.u, 'uv', 2)); out.setAttribute('color', J(new Array(m * 3).fill(1), 'color', 3)); out.setAttribute('mt', J(new Array(m).fill(4), 'mt', 1));
    const l = new Float32Array(m + n).fill(-1); l.set(this.l); out.setAttribute('ly', new THREE.BufferAttribute(l, 1)); const f = new Float32Array((m + n) * 2).fill(9); f.set(this.f); out.setAttribute('fc', new THREE.BufferAttribute(f, 2));
    const si = new Uint16Array((m + n) * 4); si.set(this.si); if (n) si.set(x.getAttribute('skinIndex').array as Uint16Array, m * 4); out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); out.setAttribute('skinWeight', J(this.sw, 'skinWeight', 4));
    const id = new Uint32Array(this.i.length + n); id.set(this.i); for (let k = 0; k < n; k++) id[this.i.length + k] = m + k; out.setIndex(new THREE.BufferAttribute(id, 1)); out.addGroup(0, id.length, 0); return out;
  }
}

const trunk = (y: number): W => { const k = smooth(0.98, 1.2, y); return [[B.chest, k], [B.hips, 1 - k]]; };
/** Hats, badges, belts and other pieces that are modelled rather than photographed. */
function dress(g: Geo, l: Look, c: Cast, hi: boolean, surf: (x: number, y: number, f: number) => number) {
  const dk = (h: number, f: number) => new THREE.Color(h).multiplyScalar(f).getHex(), head = () => { g.bind = () => [[B.head, 1]]; g.root.makeTranslation(0, HEAD - 1.703 * 1.035, 0).scale(new THREE.Vector3(1.035, 1.035, 1.035)); }, coat = c.body === 1, z0 = coat ? 0.155 : c.body === 2 ? 0.12 : 0.135; g.use(MAT.cloth);
  g.bind = (_x, y) => trunk(y);
  if (l.badge) g.use(MAT.iron).cyl(0.095, 1.33, z0 + 0.012, 0.034, 0.034, 0.012, 0xe2bd62, { rx: Math.PI / 2 }, 5).cyl(0.095, 1.33, z0 + 0.016, 0.018, 0.018, 0.012, 0xb08a38, { rx: Math.PI / 2 }, 8);
  if (l.pendant && c.body !== 6) g.use(MAT.iron).ell(0, 1.36, 0.128, 0.012, 0.016, 0.007, 0xd8a94a, {}, 6);
  // A band that lies on the cloth all the way: it bridges the hollows between lapels instead of falling into them
  const strap = (side: number, col: number, w: number, shells: boolean) => {
    const N = hi ? 22 : 6, rx = 0.172, P = (t: number): [number, number] => [lerp(side * 0.118, -side * rx, t), lerp(1.475, 1.0, t)], a = Math.atan2(side * (0.118 + rx), 0.475), ux = Math.cos(a), uy = Math.sin(a);
    for (const f of [1, -1]) {
      const raw = Array.from({ length: N + 1 }, (_, i) => { const [x, y] = P(i / N); return surf(x, y, f) * f; }), top = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - 3), i + 4))), Z = top.map((_, i) => { const q = top.slice(Math.max(0, i - 2), i + 3); return (q.reduce((s, v) => s + v, 0) / q.length + 0.008) * f; });
      g.use(MAT.leather).sheet(N, hi ? 2 : 1, (r, k) => { const [x, y] = P(r / N), v = (k / (hi ? 2 : 1) - 0.5) * w * f; return [x + ux * v, y - uy * v, Z[r]! + (hi && k === 1 ? 0.004 * f : 0)]; }, col);
      if (shells && f > 0) for (let i = 1; i < N; i++) { const [x, y] = P(i / N), rz = -a + Math.PI / 2; g.use(MAT.leather).cyl(x, y, Z[i]! + 0.006, 0.0085, 0.0085, w * 0.46, dk(col, 1.25), { rz }, 6).use(MAT.iron).cyl(x, y, Z[i]! + 0.006, 0.0055, 0.0055, w * 0.98, 0xb08a42, { rz }, 6); }
    }
  };
  if (l.bandolier) for (const e of [1, -1]) strap(e, 0x4a2f1c, 0.048, hi);
  if (l.rifle) { g.bind = () => [[B.chest, 1]]; g.use(MAT.iron).box(0.03, 1.26, -0.17, 0.028, 0.72, 0.03, 0x45484d, { rz: 0.7 }).use(MAT.plank).box(0.29, 0.97, -0.17, 0.045, 0.3, 0.05, 0x6f4426, { rz: 0.72 }).box(0.16, 1.11, -0.17, 0.04, 0.24, 0.045, 0x6f4426, { rz: 0.7 }); }
  head();
  if (l.glasses && hi) { g.use(MAT.iron); for (const e of [-1, 1]) { for (let i = 0; i < 18; i++) { const a = (i * Math.PI) / 9; g.box(e * 0.0275 + Math.cos(a) * 0.0175, 1.7 + Math.sin(a) * 0.0155, 0.078, 0.0014, 0.0066, 0.0016, 0x6a5a34, { rz: a }); } g.box(e * 0.058, 1.703, 0.034, 0.0016, 0.0024, 0.092, 0x8a7a52, { ry: e * -0.24 }).box(0, 1.705, 0.079, 0.02, 0.003, 0.003, 0x8a7a52); } }
  if (l.headscarf !== undefined) { // cotton tied behind the neck: follows the skull, free of the forehead, with folds
    const S = l.headscarf, n = hi ? 11 : 5, m = hi ? 26 : 10; g.use(MAT.cloth); const fold = (a: number, t: number) => 1 + Math.sin(a * 9 + t * 5) * 0.012 * (1 - t);
    g.sheet(n, m, (r, k) => { const t = r / n, a = (k / m) * Math.PI * 2, c = Math.cos(a), low = lerp(1.632, 1.752, Math.max(0, c) ** 0.55), el = t * Math.PI * 0.5, f = fold(a, t), q = Math.cos(el) ** 0.8; return [Math.sin(a) * 0.101 * q * f, lerp(low, 1.832, Math.sin(el)), -0.016 + c * (c > 0 ? 0.107 : 0.124) * q * f]; }, S);
    g.ell(0, 1.65, -0.142, 0.022, 0.018, 0.016, dk(S, 0.85), {}, 8).box(0.022, 1.59, -0.146, 0.034, 0.11, 0.006, dk(S, 0.9), { rz: 0.22, rx: 0.12 }).box(-0.02, 1.6, -0.148, 0.03, 0.09, 0.006, dk(S, 0.8), { rz: -0.25, rx: 0.16 });
  }
  if (l.hat !== undefined && l.hatStyle === 'bonnet') bonnet(g.use(MAT.plain), l.hat);
}
function bonnet(g: Geo, c: number) { const n = 24; g.loft(0, 0, 0, [[1.63, 0.05, 0.03, -0.09], [1.69, 0.098, 0.085, -0.045], [1.75, 0.104, 0.108, -0.026], [1.81, 0.095, 0.105, -0.02], [1.85, 0.055, 0.065, -0.025], [1.862, 0.01, 0.01, -0.025]], c, undefined, n); g.box(0, 1.83, 0.11, 0.17, 0.01, 0.1, c, { rx: 0.22 }); for (const s of [-1, 1]) g.box(s * 0.097, 1.76, 0.09, 0.01, 0.15, 0.1, c, { rz: s * 0.14, rx: 0.12 }); }
