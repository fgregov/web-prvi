import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { fileBytes, fileUrl, light, litMaterial, surfaceMaterial } from './material';
import { join, raw, stack, type Mesh, type Part } from './people';
import { photos } from './photos';

/** The cow is lofted through sections measured on a side view and wears that photograph; the horse is a scan. */
const tex = { value: null as THREE.DataArrayTexture | null };
type V3 = [number, number, number];
interface HorseMeta { near: Part; far: Part; saddle: Part; saddleFar: Part; tack: Part; /** Body, neck, head, tail, four upper and four lower legs, four fetlocks. */ at: V3[]; eye: V3; ear: V3; horn: V3; coat: V3; dark: V3 }
export let steed: HorseMeta; let SD: ArrayBuffer; const uHc = { value: null as THREE.Texture | null }, uHn = { value: null as THREE.Texture | null };
/** For tests: the horse without its photographs. */
export const useHorse = (m: unknown, b: ArrayBuffer) => { steed = m as HorseMeta; SD = b; };
export async function loadAnimals(size: 512 | 1024 | 2048): Promise<void> {
  if (!steed) { const [m, b] = await Promise.all([fetch(fileUrl('people/horse.json')).then((r) => r.json()), fileBytes('people/horse.bin')]); useHorse(m, b); }
  const two = (n: string) => [0, 1].map((i) => [{ url: `people/${n}${i}.webp` }]), [cow, c, n] = await Promise.all([stack('people/animals.webp', size > 1024 ? 1024 : size, 2, true), photos({ name: 'horse', size, layers: two('horse') }), photos({ name: 'horse relief', size: size > 1024 ? 1024 : size, normal: true, layers: two('horsen') })]);
  tex.value?.dispose(); uHc.value?.dispose(); uHn.value?.dispose(); tex.value = cow; uHc.value = c; uHn.value = n;
}
const horses = new Map<string, THREE.BufferGeometry>();
/** The body, with saddle and bridle when it is ridden; shared by all horses. */
export function horseGeo(tack: boolean, far: boolean): THREE.BufferGeometry { const k = `${tack}${far}`; let g = horses.get(k); if (!g) horses.set(k, (g = join([raw(far ? steed.far : steed.near, 0, SD), ...(tack ? [raw(far ? steed.saddleFar : steed.saddle, 1, SD), raw(steed.tack, 1, SD)] : [])]))); return g; }

export type Pattern = 'solid' | 'socks' | 'dapple' | 'paint' | 'mirror';
const PAT: Record<Pattern, number> = { solid: 0, socks: 1, dapple: 2, paint: 3, mirror: 4 };
/** `coat` replaces the red-brown hair, `points` the dark legs, mane and tail; white markings stay white. */
export function animalMaterial(coat: number, points: number | undefined, pattern: Pattern, seed = 0, cow = false): THREE.MeshStandardMaterial {
  const m = surfaceMaterial({ side: THREE.DoubleSide }), first = m.onBeforeCompile, C = new THREE.Color(coat), P = new THREE.Color(points ?? 0x2a2320), mean = cow ? [0.1076, 0.0299, 0.0117] : [0.1177, 0.0357, 0.0144];
  const ct = new THREE.Vector3(C.r / mean[0]!, C.g / mean[1]!, C.b / mean[2]!), pt = points === undefined ? new THREE.Vector3(1, 1, 1) : new THREE.Vector3(P.r / 0.018, P.g / 0.0145, P.b / 0.0122), look = new THREE.Vector2(PAT[pattern], seed); m.name = 'person';
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r); Object.assign(s.uniforms, { uAnimal: tex, uCoat: { value: ct }, uPoint: { value: pt }, uLook: { value: look } });
    s.vertexShader = s.vertexShader.replace('attribute float mt;', 'attribute float mt,ly;varying float vLy;varying vec3 vB;').replace('vMt=mt;', 'vMt=mt;vLy=ly;vB=position;');
    s.fragmentShader = s.fragmentShader.replace('uniform mediump sampler2DArray uSurf;', 'uniform mediump sampler2DArray uSurf,uAnimal;uniform vec3 uCoat,uPoint;uniform vec2 uLook;varying float vLy;varying vec3 vB;')
      .replace('vec4 sf=texture(uSurf,vec3(vSu,float(li)));diffuseColor.rgb*=sf.rgb*4.;', `bool photo=vLy>-.5;vec4 sf=photo?texture(uAnimal,vec3(vSu,floor(vLy+.5))):texture(uSurf,vec3(vSu,float(li)));
if(photo){vec3 c=sf.rgb;float hi=max(c.r,max(c.g,c.b)),sat=(hi-min(c.r,min(c.g,c.b)))/max(hi,.004),k=smoothstep(${cow ? '.76,.86' : '.52,.74'},sat)*smoothstep(.012,.035,hi),dark=${cow ? '0.' : '(1.-k)*(1.-smoothstep(.05,.12,hi))'};float lum=dot(c,vec3(.3,.59,.11));
vec3 even=mix(c,vec3(${mean.join(',')})*lum/${(mean[0]! * 0.3 + mean[1]! * 0.59 + mean[2]! * 0.11).toFixed(4)},${cow ? '.45' : '.75'});vec3 o=mix(c,min(even*uCoat,vec3(1.)),k);o=mix(o,min(c*uPoint,vec3(1.)),dark);
float W=0.,n=vn(vB.zy*3.1+vec2(vB.x>0.?7.:1.,uLook.y))*.7+vn(vB.zy*9.+3.)*.3;if(uLook.x==1.&&(vB.x>0.||vB.z<0.))W=smoothstep(.44,.38,vB.y+n*.1);if(vB.z<-.98&&abs(vB.x)<.13&&vB.y>.19)W=0.;else if(uLook.x==3.)W=smoothstep(.53,.56,n)*(vB.y>.5?1.:.8);if(uLook.x==2.)o*=mix(1.,.72+.75*smoothstep(.35,.75,vn(vB.zy*17.+vB.x*6.)),k);
if(W>0.)o=mix(o,vec3(.62,.56,.47)*clamp(.55+lum*(k>.5?9.:14.),.6,1.25),W);sf=vec4(o,lum*(k>.5?5.:12.)*.5+.2);diffuseColor.rgb*=o;}else diffuseColor.rgb*=sf.rgb*4.;`)
      .replace('float roughnessFactor=', `float roughnessFactor=photo?${cow ? '.88' : '.56'}:`).replace('float metalnessFactor=', 'float metalnessFactor=photo?0.:')
      .replace('if(uBump>0.){', 'if(photo){float hx=dFdx(sf.a),hy=dFdy(sf.a);vec3 sp=-vViewPosition,px=dFdx(sp),py=dFdy(sp),R1=cross(py,normal),R2=cross(normal,px);float dt=dot(px,R1),bk=uBump*.006*(1.-smoothstep(4.,14.,length(vViewPosition)));normal=normalize(abs(dt)*normal-sign(dt)*(hx*R1+hy*R2)*bk);}else if(uBump>0.){');
  };
  m.customProgramCacheKey = () => (cow ? 'cow' : 'horse'); return m;
}
/** Coat, points and markings of one horse over the photographed one; leather and blanket keep their pictures, the blanket is dyed. */
export function horseMaterial(coat: number, points: number | undefined, pattern: Pattern, blanket: number | undefined, seed: number): THREE.MeshStandardMaterial {
  const C = new THREE.Color(coat), P = new THREE.Color(points ?? 0x1f1712), B = new THREE.Color(blanket ?? 0x8c3f2c), M = steed.coat, d = steed.dark, soft = (c: number, m: number) => Math.min(9, c / m), v = (a: THREE.Color, m: V3) => new THREE.Vector3(soft(a.r, m[0]), soft(a.g, m[1]), soft(a.b, m[2]));
  const own = { uHc, uHn, uBump: light.uBump, uCoat: { value: new THREE.Vector3(C.r, C.g, C.b) }, uPoint: { value: v(P, d) }, uBlanket: { value: v(B, [0.2, 0.045, 0.055]) }, uLook: { value: new THREE.Vector2(PAT[pattern], seed) } };
  const m = litMaterial({ side: THREE.DoubleSide }, 'steed', (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kd;attribute vec4 pc;varying float vKd;varying float vOc;varying vec2 vSu;varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKd=kd;vOc=pc.a;vSu=uv;vB=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;varying float vKd;varying float vOc;varying vec2 vSu;varying vec3 vB;uniform sampler2DArray uHc,uHn;uniform vec3 uCoat,uPoint,uBlanket;uniform vec2 uLook;uniform float uBump;float rgh,sheen;
float hn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}`)
      .replace('#include <color_fragment>', `vec3 c=texture(uHc,vec3(vSu,floor(vKd+.5))).rgb;sheen=0.;
if(vKd<.5){float hi=max(c.r,max(c.g,c.b)),sat=(hi-min(c.r,min(c.g,c.b)))/max(hi,.004),k=smoothstep(.6,.82,sat)*smoothstep(.012,.04,hi),dk=(1.-k)*(1.-smoothstep(.035,.075,hi)),lum=dot(c,vec3(.3,.59,.11)),ml=${(steed.coat[0] * 0.3 + steed.coat[1] * 0.59 + steed.coat[2] * 0.11).toFixed(4)};
vec3 o=mix(c,min(uCoat*pow(lum/ml,.8),vec3(.8)),k);o=mix(o,min(c*uPoint,vec3(.75)),dk);
float n=hn(vB.zy*3.1+vec2(vB.x>0.?7.:1.,uLook.y))*.7+hn(vB.zy*9.+3.)*.3,W=0.;if(uLook.x==1.&&(vB.x>0.||vB.z<0.))W=smoothstep(.44,.38,vB.y+n*.1);if(vB.z<-.98&&abs(vB.x)<.13&&vB.y>.19)W=0.;else if(uLook.x==3.)W=smoothstep(.53,.56,n)*(vB.y>.5?1.:.8);if(uLook.x==2.)o*=mix(1.,.72+.75*smoothstep(.35,.75,hn(vB.zy*13.+vB.x*5.)),k*smoothstep(.8,1.05,vB.y));
if(W>0.)o=mix(o,vec3(.62,.56,.47)*clamp(.5+lum*(k>.5?9.:14.),.55,1.2),W);c=o;rgh=mix(.62,.5,k);sheen=k;vec3 e=vec3(abs(vB.x),vB.yz)-vec3(${steed.eye.map((q) => q.toFixed(3)).join(',')});if(dot(e,e)<.0009&&hi<.05)rgh=.12;}
else{float bl=smoothstep(.75,1.,c.b/max(c.g,.002))*smoothstep(1.8,2.6,c.r/max(c.g,.002));c=mix(c,min(c*uBlanket,vec3(.8)),bl);rgh=mix(.55,.95,max(bl,smoothstep(.1,.2,c.b)));}
diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <normal_fragment_maps>', `if(uBump>0.){vec2 rn=texture(uHn,vec3(vSu,floor(vKd+.5))).rg*2.-1.;vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 t0=dFdx(vSu),t1=dFdy(vSu);vec3 p1=cross(q1,normal),p0=cross(normal,q0),Tt=p1*t0.x+p0*t1.x,Bt=p1*t0.y+p0*t1.y;float dm=max(dot(Tt,Tt),dot(Bt,Bt));if(dm>0.)normal=normalize(normal*sqrt(max(.05,1.-dot(rn,rn)))+(Tt*rn.x-Bt*rn.y)*inversesqrt(dm)*uBump);}`)
      .replace('#include <lights_fragment_end>', 'irradiance*=vOc;\n#ifdef STANDARD\nradiance*=vOc*vOc;\n#endif\n#include <lights_fragment_end>\nreflectedLight.directSpecular*=mix(vec3(1.),1.6*mix(vec3(1.),diffuseColor.rgb*4.,.6),sheen);');
  }); m.name = 'person'; return m;
}
type W = [number, number][];
/** Top x, y and bottom x, y in pixels of the sheet, half width in metres. */
type Sec = [number, number, number, number, number];
/** Height, front edge, back edge in pixels, half width in metres. */
type Limb = [number, number, number, number];
export interface Beast { layer: number; box: [number, number, number, number]; ppm: number; ground: number; mid: number; dir: 1 | -1; torso: Sec[]; head: number; tail: Sec[]; fore: Limb[]; hind: Limb[]; sx: [number, number]; joints: [number, number]; /** Height of the fetlock. */ fetlock: number }
export const COW: Beast = {
  layer: 1, box: [382, 8, 808, 492], ppm: 315, ground: 494, mid: 690, dir: 1, head: 15,
  torso: [[420, 112, 428, 200, 0.05], [432, 80, 440, 290, 0.16], [452, 61, 470, 290, 0.225], [492, 49, 520, 286, 0.26], [542, 51, 560, 300, 0.285], [602, 63, 612, 312, 0.33], [672, 69, 672, 328, 0.37], [742, 71, 742, 320, 0.372], [802, 69, 800, 306, 0.34], [850, 64, 846, 312, 0.3], [890, 63, 882, 328, 0.27], [930, 60, 915, 334, 0.215], [966, 60, 952, 310, 0.165], [1000, 60, 988, 262, 0.138], [1032, 56, 1018, 212, 0.12], [1056, 46, 1045, 188, 0.118], [1086, 33, 1070, 178, 0.12], [1112, 53, 1095, 176, 0.112], [1134, 86, 1115, 174, 0.092], [1154, 112, 1135, 172, 0.078], [1172, 130, 1152, 170, 0.075], [1182, 144, 1165, 167, 0.062], [1183, 155, 1174, 163, 0.02]],
  tail: [[420, 84, 436, 112, 0.03], [414, 112, 432, 122, 0.028], [408, 165, 424, 165, 0.02], [403, 250, 420, 250, 0.018], [396, 310, 422, 310, 0.032], [391, 350, 418, 350, 0.034], [396, 395, 412, 395, 0.02], [402, 418, 406, 418, 0.004]],
  fore: [[262, 836, 924, 0.1], [310, 839, 910, 0.1], [350, 844, 893, 0.076], [385, 850, 890, 0.062], [413, 853, 886, 0.05], [440, 851, 889, 0.052], [462, 853, 893, 0.055], [478, 863, 905, 0.058], [492, 869, 911, 0.066]],
  hind: [[190, 440, 530, 0.06], [245, 430, 528, 0.125], [290, 436, 514, 0.125], [328, 437, 489, 0.09], [358, 439, 479, 0.066], [393, 444, 479, 0.055], [428, 447, 477, 0.05], [458, 456, 481, 0.054], [476, 457, 494, 0.058], [492, 459, 501, 0.066]],
  sx: [0.19, 0.2], joints: [0.33, 0.42], fetlock: 0.13,
};
/** Position of a pixel of the sheet in the model: depth z and height y. */
export const place = (b: Beast, x: number, y: number): [z: number, y: number] => [((x - b.mid) * b.dir) / b.ppm, (b.ground - y) / b.ppm];
const HR = 800 / 1024;
/** Fills `m` with the animal. Bones: 0 body, 1 neck, 2 head, 3 tail, 4…7 upper legs, 8…11 lower legs (right fore first), 12…15 pasterns with the hooves, 16 and 17 rest of the tail, 18 and 19 ears, 20 mane, 21 belly, 22 reins, 23 eyelids. */
export function beast(m: Mesh, b: Beast, neck: number, headJoint: number) {
  const uv = (x: number, y: number): [number, number] => [clamp((x - b.box[0]) / b.box[2], 0.002, 0.998), clamp((y - b.box[1]) / b.box[3], 0.004, 0.996) * HR], K = Array.from({ length: 21 }, (_, i) => i), P = (s: Sec, a: number, e: number): [number, number, number] => {
    const t = (a / 20) * 2 * Math.PI, c = Math.cos(t), sn = Math.sin(t), q = 2 / e, u = 0.5 - 0.5 * Math.sign(c) * Math.abs(c) ** q; return [Math.sign(sn) * Math.abs(sn) ** q, u, t > Math.PI ? 2 - t / Math.PI : t / Math.PI];
  };
  // sections are resampled with a smooth curve, so that muscles run into each other
  const fine = (S: Sec[], n: number) => { const o: Sec[] = []; for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < n; j++) { const t = j / n, p = [S[Math.max(0, i - 1)]!, S[i]!, S[i + 1]!, S[Math.min(S.length - 1, i + 2)]!]; o.push([0, 1, 2, 3, 4].map((k) => { const [a, b1, c, d] = p.map((q) => q[k]!) as [number, number, number, number]; return 0.5 * (2 * b1 + (c - a) * t + (2 * a - 5 * b1 + 4 * c - d) * t * t + (3 * b1 - a - 3 * c + d) * t ** 3); }) as Sec); } o.push(S[S.length - 1]!); return o; };
  const T = fine(b.torso, 2), nz = place(b, b.torso[b.head]![0], 0)[0];
  const tube = (S: Sec[], e: number, w: (x: number, y: number, z: number, r: number) => W, inset: number) => m.grid(S.map((_, i) => i), K, (r, k) => { const s = S[r]!, [px, u] = P(s, k, e), [z, y] = place(b, lerp(s[0], s[2], u), lerp(s[1], s[3], u)); return [px * Math.max(0.002, s[4]) * (b.dir), y, z]; }, (r, k) => { const s = S[r]!, [, u, f] = P(s, k, e), v = lerp(inset, 1 - inset, f * 0.6 + u * 0.4); return uv(lerp(s[0], s[2], v), lerp(s[1], s[3], v)); }, b.layer, w, b.dir > 0);
  tube(T, 2.25, (_x, y, z, r) => { if (r / 2 >= b.head - 1) { const k = clamp((r / 2 - b.head + 1.5) / 2, 0, 1); return [[2, k], [1, 1 - k]]; } const q = z + (y - 1.2) * 0.45, k = clamp((q - neck + 0.14) / 0.42, 0, 1), bl = Math.max(0, 1 - Math.abs(z + 0.08) / 0.42) * clamp((1.32 - y) / 0.2, 0, 1) * (1 - k); return [[1, k], [0, 1 - k - bl], [21, bl]]; }, 0.045); void nz; void headJoint;
  tube(fine(b.tail, 2), 2, (_x, y, _z, r) => { const k = clamp(r / 3, 0, 1), top = place(b, 0, b.tail[1]![1])[1], a = clamp((top * 0.86 - y) / (top * 0.2), 0, 1), c = clamp((top * 0.6 - y) / (top * 0.2), 0, 1); return a > 0 ? [[3, 1 - a], [16, a - c], [17, c]] : [[3, k], [0, 1 - k]]; }, 0.1);
  for (const s of [-1, 1]) for (const f of [0, 1]) {
    const L = f ? b.hind : b.fore, sx = b.sx[f]!, j = b.joints[f]!, up = 4 + f * 2 + (s > 0 ? 1 : 0), S = fine(L.map(([y, x0, x1, w]) => [x0, y, x1, y, w] as Sec), 2);
    m.grid(S.map((_, i) => i), K, (r, k) => { const q = S[r]!, [px, u] = P(q, k, 2.1), [z, y] = place(b, lerp(q[0], q[2], u), q[1]); return [s * sx * (1 - clamp((y - 0.9) / 1.2, 0, 0.2)) + px * q[4], y, z]; }, (r, k) => { const q = S[r]!, [, u, g] = P(q, k, 2.1), v = lerp(0.1, 0.9, g * 0.5 + u * 0.5); return uv(lerp(q[0], q[2], v), q[1]); }, b.layer, (_x, y) => { const k = clamp((j + 0.06 - y) / 0.12, 0, 1), t = clamp((b.fetlock + 0.035 - y) / 0.07, 0, 1), h = clamp((y - (f ? 0.92 : 0.86)) / 0.3, 0, 0.85); return t > 0 ? [[up + 8, t], [up + 4, 1 - t]] : k > 0 ? [[up + 4, k], [up, 1 - k]] : [[up, 1 - h], [0, h]]; }, true);
  }
}
/** Centre of a limb at a height: where the pastern joint sits. */
export const ankleOf = (b: Beast, hind: boolean): V => { const L = hind ? b.hind : b.fore, py = b.ground - b.fetlock * b.ppm; let i = 0; while (i < L.length - 2 && L[i + 1]![0] < py) i++; const a = L[i]!, c = L[i + 1]!, t = (py - a[0]) / (c[0] - a[0]); return [b.sx[hind ? 1 : 0], b.fetlock, place(b, lerp((a[1] + a[2]) / 2, (c[1] + c[2]) / 2, t), py)[0]]; };
type V = [number, number, number];
/** An ear: a folded leaf, brown outside and dark inside. */
export function ear(m: Mesh, layer: number, at: [number, number, number], dir: [number, number, number], len: number, w: number, s: number, bone = 2) {
  const D = new THREE.Vector3(...dir).normalize(), F = new THREE.Vector3(0, 0, 1).addScaledVector(D, -D.z).normalize(), X = new THREE.Vector3().crossVectors(D, F);
  for (const inner of [0, 1]) m.grid([0, 1, 2, 3, 4], [0, 1, 2, 3, 4], (r, k) => { const g = r / 4, a = (k / 4 - 0.5) * 2, q = Math.sin(Math.min(1, 0.25 + g * 0.8) * Math.PI) ** 0.7 * w * (g === 1 ? 0.05 : 1), v = new THREE.Vector3(...at).addScaledVector(D, g * len).addScaledVector(X, a * q).addScaledVector(F, -(1 - a * a) * w * 0.55 + inner * 0.004); return [v.x, v.y, v.z]; }, (r, k) => (inner ? [0.6 + k * 0.02, 0.85 + r * 0.02] : [0.05 + k * 0.03, 0.82 + r * 0.03]), layer, () => [[bone, 1]], s > 0 !== !!inner);
}
