import * as THREE from 'three';
import type { Look } from '../content/npcs';
import { clamp, lerp, smooth } from '../core/math';
import { hash2 } from '../core/rng';
import { Geo, MAT } from './geo';
import { fileBytes, fileUrl, light, loadImage, surfaceMaterial } from './material';

/** Bones of the human rig. The first 19 carry every level of detail; lips, brows, cheeks, toes, coat tails and single fingers belong to people who are close. */
export const enum B { hips, chest, head, uaL, uaR, faL, faR, thL, thR, shL, shR, jaw, lid, ftL, ftR, hdL, hdR, fgL, fgR, lipU, lipD, cnL, cnR, brL, brR, ckL, ckR, toL, toR, clF, clB, f0 }
/** Bones shared by both levels of detail. */
export const BASIC = 19;
/** Finger bone: side 0 left / 1 right, finger 0 index … 3 little, 4 thumb, joint 0 or 1. */
export const finger = (side: number, f: number, j: number): number => B.f0 + side * 10 + f * 2 + j;
const FZ = [0.037, 0.0147, -0.0077, -0.03], FL = [0.07, 0.08, 0.075, 0.058];
type V3 = [number, number, number];
export const HP: V3[] = [[0, 0.94, 0], [0, 1.09, -0.005], [0, 1.52, -0.008], [0.198, 1.435, -0.008], [-0.198, 1.435, -0.008], [0.202, 1.175, -0.008], [-0.202, 1.175, -0.008], [0.095, 0.92, 0], [-0.095, 0.92, 0], [0.095, 0.5, 0], [-0.095, 0.5, 0], [0, 1.642, 0.012], [0, 1.675, 0.05], [0.095, 0.09, -0.01], [-0.095, 0.09, -0.01], [0.202, 0.915, -0.005], [-0.202, 0.915, -0.005], [0.202, 0.838, 0.004], [-0.202, 0.838, 0.004],
  [0, 1.613, 0.09], [0, 1.603, 0.09], [0.024, 1.608, 0.08], [-0.024, 1.608, 0.08], [0.03, 1.698, 0.085], [-0.03, 1.698, 0.085], [0.045, 1.64, 0.07], [-0.045, 1.64, 0.07], [0.095, 0.02, 0.1], [-0.095, 0.02, 0.1], [0, 0.95, 0.08], [0, 0.95, -0.08]];
for (const e of [1, -1]) { for (let f = 0; f < 4; f++) HP.push([e * 0.2, 0.84, FZ[f]!], [e * 0.197, 0.84 - FL[f]! * 0.5, FZ[f]!]); HP.push([e * 0.194, 0.89, 0.03], [e * 0.194, 0.862, 0.042]); }
export const HPAR = [-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8, 2, 2, 9, 10, 5, 6, 15, 16, 2, 11, 2, 2, 2, 2, 2, 2, 13, 14, 0, 0];
for (const i of [0, 1]) for (let f = 0; f < 5; f++) HPAR.push(15 + i, B.f0 + i * 10 + f * 2);

/** Height of the eyes; hats and glasses are modelled for 1.703 and moved with it. */
const HEAD = 1.675;
interface Part { n: string; r: number; c: number; p: number; u: number }
interface HeadDef { r: number; c: number; p: number; u: number; lip: number; l: number; y: [mouth: number, nose: number, chin: number, top: number]; w: number }
let meta: { body: Part[][]; head: HeadDef[]; mean: (number[] | null)[][]; hand: [number, number, number] }, D: Int16Array;
const tex = { value: null as THREE.DataArrayTexture | null }, reg = { value: null as THREE.DataArrayTexture | null };
export const LAYERS = 8;
/** For tests: the measured bodies without their photographs. */
export const usePeople = (m: unknown, b: ArrayBuffer) => { meta = m as typeof meta; D = new Int16Array(b); };
/** Loads the meshes and photographs baked by tools/people.py. */
export async function loadPeople(size: 512 | 1024): Promise<void> {
  if (!meta) { const [m, b] = await Promise.all([fetch(fileUrl('people/people.json')).then((r) => r.json()), fileBytes('people/people.bin')]); meta = m; D = new Int16Array(b); }
  tex.value?.dispose(); tex.value = await stack('people/people.webp', size, LAYERS, true); reg.value ??= await stack('people/regions.png', 512, LAYERS, false);
}
export async function stack(file: string, size: number, layers: number, colour: boolean): Promise<THREE.DataArrayTexture> {
  const im = await loadImage(file), data = new Uint8Array(size * size * layers * (colour ? 4 : 1)), c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingEnabled = colour;
  for (let l = 0; l < layers; l++) { x.drawImage(im, 0, (l * im.height) / layers, im.width, im.height / layers, 0, 0, size, size); const d = x.getImageData(0, 0, size, size).data; if (colour) data.set(d, l * size * size * 4); else for (let i = 0; i < size * size; i++) data[l * size * size + i] = d[i * 4]!; }
  const t = new THREE.DataArrayTexture(data, size, size, layers);
  if (colour) { t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; } else { t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; }
  t.needsUpdate = true; return t;
}
/** Skin, cloth and hair from the photographs, each region tinted to the person; attached pieces use the shared surfaces. */
export function personMaterial(tint: THREE.Vector3[], gaze: THREE.Vector3 = new THREE.Vector3()): THREE.MeshStandardMaterial {
  const m = surfaceMaterial({ side: THREE.DoubleSide }), first = m.onBeforeCompile; m.name = 'person';
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r); Object.assign(s.uniforms, { uPeople: tex, uReg: reg, uTint: { value: tint }, uGaze: { value: gaze } });
    s.vertexShader = s.vertexShader.replace('attribute float mt;', 'attribute float mt,ly;attribute vec2 fc;varying float vLy;varying vec2 vFc;').replace('vMt=mt;', 'vMt=mt;vLy=ly;vFc=fc;');
    // Eyes: the iris of the photograph slides under the lids, and the eyeball is wet. Regions are tinted with soft borders. Light passes a little into skin
    s.fragmentShader = s.fragmentShader.replace('uniform mediump sampler2DArray uSurf;', `uniform mediump sampler2DArray uSurf,uPeople,uReg;uniform vec3 uTint[8],uGaze;varying float vLy;varying vec2 vFc;float eyeW;
vec3 tn(ivec2 q,int l,int n){q=clamp(q,ivec2(0),ivec2(n-1));return uTint[int(texelFetch(uReg,ivec3(q,l),0).r*8.5+.5)];}`)
      .replace('vec4 sf=texture(uSurf,vec3(vSu,float(li)));diffuseColor.rgb*=sf.rgb*4.;', `bool photo=vLy>-.5;float pl=floor(vLy+.5);vec2 su=vSu;eyeW=0.;
if(photo&&vFc.x<1.){vec2 e=vec2(abs(vFc.x)-.032,vFc.y-.0005);float d=length(e/vec2(.0148,.0068));eyeW=1.-smoothstep(.72,1.02,d);float k=1.-smoothstep(.35,1.,d);vec2 ax=dFdx(vFc),ay=dFdy(vFc),ux=dFdx(vSu),uy=dFdy(vSu);float dt=ax.x*ay.y-ax.y*ay.x;if(abs(dt)>1e-14){vec2 g=-uGaze.xy*k;vec2 q=vec2(g.x*ay.y-g.y*ay.x,ax.x*g.y-ax.y*g.x)/dt;su+=clamp(ux*q.x+uy*q.y,vec2(-.02),vec2(.02));}}
vec4 sf=photo?texture(uPeople,vec3(su,pl)):texture(uSurf,vec3(vSu,float(li)));int rg=photo?int(texture(uReg,vec3(su,pl)).r*8.5+.5):0;float skn=0.;
if(photo){int n=textureSize(uReg,0).x;vec2 f=su*float(n)-.5;ivec2 q=ivec2(floor(f));f=fract(f);int l=int(pl);vec3 t=mix(mix(tn(q,l,n),tn(q+ivec2(1,0),l,n),f.x),mix(tn(q+ivec2(0,1),l,n),tn(q+ivec2(1,1),l,n),f.x),f.y);if(eyeW>.5)t=vec3(1.12);
sf.a=dot(sf.rgb,vec3(.5));diffuseColor.rgb*=sf.rgb*t;skn=rg==1?1.:0.;}else diffuseColor.rgb*=sf.rgb*4.;`)
      .replace('float roughnessFactor=', 'float roughnessFactor=photo?(eyeW>.5?.06:rg==1?.5+.14*sf.a:rg==6?.6:rg==2?.62:.93):').replace('float metalnessFactor=', 'float metalnessFactor=photo?0.:')
      .replace('if(uBump>0.){', 'if(photo){float hx=dFdx(sf.a),hy=dFdy(sf.a);vec3 sp=-vViewPosition,px=dFdx(sp),py=dFdy(sp),R1=cross(py,normal),R2=cross(normal,px);float dt=dot(px,R1),bk=(1.-eyeW)*uBump*(rg==1?.006:.016)*(1.-smoothstep(4.,16.,length(vViewPosition)));normal=normalize(abs(dt)*normal-sign(dt)*(hx*R1+hy*R2)*bk);}else if(uBump>0.){')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS>0
if(skn>.5){float nl=dot(geometryNormal,directionalLights[0].direction),w=smoothstep(-.42,.12,nl)*(1.-smoothstep(.0,.42,nl));reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*rmSun*w*vec3(.075,.021,.011);reflectedLight.indirectDiffuse*=vec3(1.05,1.,.97);}
#endif`);
  };
  m.customProgramCacheKey = () => 'person'; return m;
}
void light;

/** Which reconstructed body and head a look is dressed from. */
export interface Cast { body: number; head: number; fem: boolean; n: number }
const lum = (h: number) => ((h >> 16) & 255) * 0.3 + ((h >> 8) & 255) * 0.59 + (h & 255) * 0.11;
export function cast(l: Look): Cast {
  const fem = !!l.skirt || !!l.fem, n = hash2(l.coat % 9973, l.hair % 7919, l.pants % 6101), n2 = hash2(l.hair % 997, l.skin % 883, l.coat % 661), dark = lum(l.skin) < 112, grey = lum(l.hair) > 140;
  const body = l.hero ? 0 : l.skirt ? 2 : l.fem ? (l.vest !== undefined ? 0 : 3) : l.apron ? 4 : l.vest !== undefined && (l.rolled || l.hero) ? 0 : l.vest === undefined && (l.rolled || l.strap) ? 3 : 1;
  let head = fem ? (grey ? 10 : dark ? 11 : n2 > 0.72 ? 11 : n2 > 0.38 ? 9 : n2 > 0.28 ? 10 : 2) : 2; if (!fem) { if (l.hero) head = 0; else if (l.beard) head = dark ? (n2 > 0.5 ? 4 : 3) : grey ? (n2 > 0.55 ? 0 : 1) : n2 > 0.68 ? 4 : n2 > 0.6 ? 1 : 0; else if (l.moustache) head = dark ? 3 : grey ? 1 : n2 > 0.5 ? 4 : n2 > 0.25 ? 3 : 1; else head = dark ? (n2 > 0.3 ? 7 : 8) : grey ? 6 : n2 > 0.62 ? 8 : n2 > 0.4 ? 7 : n2 > 0.3 ? 6 : 5; }
  return { body, head, fem, n };
}
/** Colour of each region relative to the photographed one. Without a wish the photograph stays as it is. */
export function tints(l: Look, c: Cast): [body: THREE.Vector3[], head: THREE.Vector3[]] {
  const T = new THREE.Color(), one = () => new THREE.Vector3(1, 1, 1), to = (hex: number | undefined, m: number[] | null | undefined, k = 0.9, soft = 0) => { const v = one(); if (hex === undefined || !m) return v; T.set(hex); if (soft) { const y = T.r * 0.3 + T.g * 0.59 + T.b * 0.11; T.r = lerp(T.r, y, soft); T.g = lerp(T.g, y, soft); T.b = lerp(T.b, y, soft); } [T.r, T.g, T.b].forEach((q, i) => v.setComponent(i, clamp(lerp(1, q / Math.max(m[i]!, 0.004), k), 0.12, 9))); return v; };
  const M = meta.mean[c.body]!, H = meta.mean[5 + c.head]!;
  if (l.hero) { const b = Array.from({ length: 8 }, one); if (l.heroCoat !== undefined) b[3] = to(l.heroCoat, M[3], 0.85); return [b, Array.from({ length: 8 }, one)]; }
  const shirt = l.shirt ?? (c.fem ? l.coat : 0xb8ab90), dk = (h: number, f: number) => new THREE.Color(h).multiplyScalar(f).getHex(), outer = [l.vest, l.coat, l.apron ? 0xc4b694 : l.pants, undefined, l.coat === undefined ? undefined : 0x5a3c28][c.body];
  // Dyes of the period: strong enough to tell people apart, never brighter than worn cloth
  const b = [one(), to(l.skin, M[1], 0.74), one(), to(outer, M[3], 0.8, 0.28), to(c.body === 2 ? l.coat : c.body === 3 && l.vest === undefined ? l.coat : shirt, M[4], 0.8, 0.25), to(l.pants, M[5], 0.75, 0.3), to(dk(0x4a3020, 0.75 + c.n * 0.5), M[6], 0.6), to(l.scarf ?? l.vest ?? 0x5a4a3a, M[7], 0.8, 0.2)];
  return [b, [one(), to(l.skin, H[1], 0.74), to(l.hair, H[2], 0.9), one(), to(l.coat, meta.mean[2]![4], 0.8, 0.25), one(), one(), one()]];
}
const q = (o: number) => D[o]! / 16000;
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
const every = (n: number, s: number) => { const l: number[] = []; for (let i = 0; i < n - 1; i += s) l.push(i); l.push(n - 1); return l; };
const trunk = (y: number): W => { const k = smooth(0.98, 1.2, y); return [[B.chest, k], [B.hips, 1 - k]]; };
const drape = (x: number, y: number, hold: number): W => {
  const l = smooth(-0.13, 0.13, x); if (y > 0.9) return trunk(y);
  if (y > 0.5) { const t = clamp((0.9 - y) / 0.36, 0, 1) * hold; return [[B.hips, 1 - t], [B.thL, t * l], [B.thR, t * (1 - l)]]; }
  const s = clamp((0.5 - y) / 0.3, 0, 1) * 0.75, h = 1 - hold; return [[B.hips, h], [B.thL, (1 - s) * l * hold], [B.thR, (1 - s) * (1 - l) * hold], [l > 0.5 ? B.shL : B.shR, s * hold]];
};
/** Up close the lower cloth also hangs from two free bones, front and back, that swing with movement and wind. */
const swing = (w: W, y: number, z: number, skirt: boolean): W => { const k = smooth(0.86, 0.5, y) * (skirt ? 0.3 : z < 0 ? 0.62 : 0.2); if (k <= 0) return w; return [...w.filter((q) => q[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b, v]): [number, number] => [b, v * (1 - k)]), [z < 0 ? B.clB : B.clF, k]]; };
/** Assembles one person. `s` thins the measured grids for people farther away. */
export function personGeo(l: Look, c: Cast, s: 1 | 2 | 3): { geo: THREE.BufferGeometry; split: number } {
  const m = new Mesh(), g = new Geo(), parts = meta.body[c.body]!, hd = meta.head[c.head]!, st = clamp(l.stout ?? 1, 0.85, 1.35), own = c.body === 1 ? 0.78 : c.body === 4 ? 0.9 : 1, wide = (c.fem && !l.skirt ? 0.88 : 1) * lerp(1, st, 0.6) * (c.body === 1 ? 0.88 : 1) * (l.hero ? 1 : 0.97 + c.n * 0.06);
  const fat = (y: number) => lerp(1, own * lerp(1, st, 1.4), smooth(1.42, 1.15, y) * smooth(0.7, 0.95, y)), X = (x: number, y: number) => x * lerp(1, wide, smooth(1.5, 1.3, y)), at = (p: Part, mir = 1) => (r: number, k: number): V3 => { const o = p.p + (r * p.c + k) * 3, y = q(o + 1), z = q(o + 2); return [q(o) * mir, y, z]; };
  const uv = (p: Part) => (r: number, k: number): [number, number] => { const o = p.u + (r * p.c + k) * 2; return [q(o), q(o + 1)]; };
  for (const p of parts) {
    const R = every(p.r, s), K = every(p.c, s), A = at(p);
    if (p.n === 'torso') m.grid(R, K, (r, k) => { const v = A(r, k); return [X(v[0], v[1]), v[1], v[2] * fat(v[1])]; }, uv(p), c.body, (_x, y) => trunk(y));
    else if (p.n === 'over') m.grid(R, K, (r, k) => { const v = A(r, k); return [X(v[0], v[1]) * (l.skirt ? 0.97 : 1), v[1], v[2] * (l.skirt ? 1 : fat(v[1]))]; }, uv(p), c.body, (x, y, z) => (s === 1 ? swing(drape(x, y, l.skirt ? 0.85 : 0.7), y, z, !!l.skirt) : drape(x, y, l.skirt ? 0.85 : 0.7)));
    else for (const mir of [1, -1]) {
      const i = mir > 0 ? 0 : 1, M = at(p, mir);
      if (p.n === 'arm') m.grid(R, K, (r, k) => { const v = M(r, k); return [v[0] + mir * ((wide - 1) * 0.15 + 0.002), v[1], v[2]]; }, uv(p), c.body, (_x, y) => { if (y > 1.38) { const k = smooth(1.38, 1.49, y) * 0.55; return [[B.uaL + i, 1 - k], [B.chest, k]]; } if (y > 1.0) { const k = smooth(1.235, 1.115, y); return [[B.faL + i, k], [B.uaL + i, 1 - k]]; } const k = smooth(0.95, 0.9, y) * 0.8; return [[B.hdL + i, k], [B.faL + i, 1 - k]]; }, mir < 0);
      else if (p.n === 'leg') { if (!l.skirt) m.grid(R, K, M, uv(p), c.body, (_x, y) => { if (y > 0.84) { const k = smooth(0.84, 0.98, y) * 0.75; return [[B.thL + i, 1 - k], [B.hips, k]]; } const k = smooth(0.575, 0.435, y); return [[B.shL + i, k], [B.thL + i, 1 - k]]; }, mir < 0); }
      else m.grid(R, K, M, uv(p), c.body, (_x, y, z) => { const k = smooth(0.17, 0.085, y), t = s === 1 ? smooth(0.085, 0.125, z) * k : 0; return [[B.toL + i, t], [B.ftL + i, k - t], [B.shL + i, 1 - k]]; }, mir < 0);
    }
  }
  const split = m.i.length;
  // ── head: the measured face, widened, narrowed or lengthened a little so that no two people share one
  const v1 = l.hero ? 0.5 : hash2(l.hair % 5003, l.coat % 4001, 3), v2 = l.hero ? 0.5 : hash2(l.coat % 5003, l.pants % 4001, 4), v3 = l.hero ? 0.5 : hash2(l.pants % 5003, l.hair % 4001, 5), HY = HEAD, HZ = 0.008, fw = (0.985 + v1 * 0.09) * (c.fem ? 0.98 : 1), fh = 0.99 + v2 * 0.07, jaw = 0.93 + v3 * 0.13, nose = 0.86 + hash2(l.skin % 5003, l.coat % 3001, 6) * 0.24, [my, ny, cy, ty] = hd.y, capped = l.hat !== undefined || l.headscarf !== undefined;
  /** Measured value at a row and a possibly fractional column. */
  const cell = (base: number, w: number, r: number, k: number, j: number) => { const k0 = Math.floor(k), f = k - k0, a = q(base + (r * hd.c + k0) * w + j); return f ? a + (q(base + (r * hd.c + k0 + 1) * w + j) - a) * f : a; };
  // Heads that were measured under a hat end in an open ring, the last three rows being the hat's own lining; without a hat the crown is closed with a dome of their own hair
  let open = 0; for (let k = 0; k < hd.c; k++) open = Math.max(open, Math.abs(cell(hd.p, 3, hd.r - 1, k, 0)));
  const bare = !capped && open > 0.02 ? 4 : 0, end = bare ? hd.r - 4 : hd.r - 1, ring = Array.from({ length: hd.c }, (_, k): V3 => [cell(hd.p, 3, end, k, 0), cell(hd.p, 3, end, k, 1), cell(hd.p, 3, end, k, 2)]), rz = ring.reduce((a, v) => a + v[2], 0) / hd.c;
  const H = (r: number, k: number): V3 => {
    if (r > end) { const f = 1 - (r - end) / bare, v = H(end, k), up = 0.012 * (1 - f * f), c0 = HZ + rz; return [v[0] * f, v[1] + up, c0 + (v[2] - c0) * f - 0.004 * (1 - f)]; }
    let x = cell(hd.p, 3, r, k, 0), y = cell(hd.p, 3, r, k, 1), z = cell(hd.p, 3, r, k, 2);
    if (!l.hero) { x *= fw * lerp(1, jaw, smooth(-0.02, -0.08, y) * smooth(-0.16, -0.12, y)); if (z > 0.06 && Math.abs(x) < 0.02 && y > ny - 0.012 && y < 0) z = 0.092 + (z - 0.092) * (z > 0.092 ? nose : 1); y *= fh; }
    // Under a hat the hair lies close to the skull, all the way down to the collar
    if (capped && y > -0.125) { const e = Math.hypot(x / 0.079, (z + 0.008) / 0.1), k1 = smooth(0.05, 0.02, z) * smooth(-0.125, -0.085, y); if (e > 1.02 && k1 > 0) { const lim = lerp(e, 1.02 + (e - 1.02) * 0.22, k1); x *= lim / e; z = -0.008 + ((z + 0.008) * lim) / e; } }
    if (capped && y > 0.045) { const e = Math.hypot(x / 0.084, (z + 0.008) / 0.1), lim = lerp(1.12, 0.94, smooth(0.045, 0.075, y)); if (e > lim) { x *= lim / e; z = -0.008 + ((z + 0.008) * lim) / e; } y = Math.min(y, 0.115); }
    return [x, HY + y, HZ + z];
  };
  const huv = (r0: number, k: number): [number, number] => { const r = r0 > end ? end - (r0 - end) * 0.4 : r0, lo = Math.floor(r), f = r - lo, at = (j: number) => (f ? lerp(cell(hd.u, 2, lo, k, j), cell(hd.u, 2, lo + 1, k, j), f) : cell(hd.u, 2, lo, k, j)); return [at(0), at(1)]; }, mid = (hd.c - 1) / 2;
  const R = s === 1 ? every(hd.r, 1) : every(hd.r, s).concat([hd.lip, hd.lip + 1]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b), crown = Array.from({ length: bare }, (_, i) => end + 1 + i).filter((_, i) => s === 1 || i % 2 === 1), K = s === 1 ? every(hd.c, 1).flatMap((k) => (Math.abs(k + 0.5 - mid) < 7 ? [k, k + 0.5] : [k])) : every(hd.c, s + 1);
  const bell = (d: number, w: number) => Math.exp(-((d / w) ** 2)), at0 = (r: number, k: number): [number, number] => (cell(hd.p, 3, r, k, 2) > 0.035 ? [cell(hd.p, 3, r, k, 0), cell(hd.p, 3, r, k, 1)] : [9, 9]);
  m.grid(R.filter((v) => v <= end).concat(crown), K, H, huv, hd.l, (x, y, z, r) => {
    const n = Math.max(smooth(1.49, 1.575, y), smooth(0.04, 0.062, z) * smooth(1.525, 1.548, y)); if (n < 0.999) return [[B.head, n], [B.chest, 1 - n]];
    const yy = (y - HY) / (l.hero ? 1 : fh), low = r <= hd.lip, ax = Math.abs(x), front = smooth(0.015, 0.05, z);
    if (s > 1) { if (!low || z < 0.01) return [[B.head, 1]]; const j = (1 - smooth(0.012, 0.03, ax) * smooth(my - 0.03, my, yy)) * smooth(0.01, 0.045, z) * smooth(cy - 0.03, cy - 0.008, yy) * (1 - smooth(0.045, 0.07, ax) * 0.7); return [[B.jaw, j], [B.head, 1 - j]]; }
    if (front <= 0) return [[B.head, 1]];
    const L = x > 0 ? 0 : 1, corner = bell(ax - 0.0265, 0.0095) * bell(yy - my, 0.013) * front, side = smooth(0.006, 0.027, ax);
    // Upper and lower lip meet at the corners: there both follow the jaw half way
    let j = low ? lerp(smooth(cy - 0.03, cy - 0.008, yy) * (1 - smooth(0.045, 0.075, ax) * 0.75), 0.46 * bell(Math.max(0, yy - my + 0.0), 0.02), side * smooth(my - 0.03, my, yy)) : side * 0.46 * bell(yy - my, 0.013) * smooth(0.05, 0.028, ax); j *= front;
    const u = low ? 0 : bell(x, 0.021) * bell(yy - my, 0.0105) * front, d = low ? bell(x, 0.021) * bell(yy - my, 0.0115) * front : 0, br = yy > 0.008 ? bell(ax - 0.031, 0.019) * bell(yy - 0.0225, 0.0105) * front : 0, ck = bell(ax - 0.046, 0.017) * bell(yy + 0.036, 0.019) * front * (1 - corner);
    const w: W = [[B.jaw, j * (1 - Math.max(corner, d))], [B.lipU, u * (1 - corner)], [B.lipD, d * (1 - corner)], [B.cnL + L, corner], [B.brL + L, br], [B.ckL + L, ck * 0.8]], t = w.reduce((a, e) => a + e[1], 0), o = w.map(([b, v]): [number, number] => [b, t > 1 ? v / t : v]).filter((e) => e[1] > 0.004); o.push([B.head, Math.max(0, 1 - t)]);
    o.sort((a, b) => b[1] - a[1]); o.length = Math.min(4, o.length); const sum = o.reduce((a, e) => a + e[1], 0); return o.map(([b, v]) => [b, v / sum]);
  }, false, s === 1 ? (r, k) => r === hd.lip && Math.abs(H(r, k)[0]) < 0.0235 && Math.abs(H(r, k === mid ? k : k)[0]) < 0.026 && Math.abs(k - mid) < 9 : undefined, s === 1 ? at0 : undefined);
  if (s === 1) {
    // Behind the lips: a dark hollow, two rows of teeth and a tongue, all following the curve of the mouth
    const ly = HY + my * (l.hero ? 1 : fh), S = 8, lipZ = Array.from({ length: 25 }, (_, i): V3 => H(hd.lip, mid - 9 + i * 0.75)).filter((v) => v[2] > 0).sort((a, b) => a[0] - b[0]);
    const arc = (t: number, back: number): [number, number] => { const x = t * 0.024, i = Math.max(1, lipZ.findIndex((v) => v[0] >= x)), a = lipZ[i - 1]!, b = lipZ[lipZ.findIndex((v) => v[0] >= x) < 0 ? lipZ.length - 1 : i]!, f = clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1); return [x, lerp(a[2], b[2], f) - back]; };
    const strip = (y0: number, y1: number, back0: number, back1: number, c0: number, half: number, bone: (y: number) => W) => { g.bind = (_x, y) => bone(y); for (let i = 0; i < S; i++) { const e0 = Math.abs(-1 + (2 * i + 1) / S), [xa, za] = arc((-1 + (2 * i) / S) * half, back0), [xb, zb] = arc((-1 + (2 * (i + 1)) / S) * half, back0), d = back1 - back0, b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([xa, y0, za, xb, y0, zb, xb, y1, zb - d, xa, y0, za, xb, y1, zb - d, xa, y1, za - d], 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2)); g.raw(b, 0, 0, 0, new THREE.Color(c0).multiplyScalar(1 - 0.8 * e0 ** 2.2).getHex()); } };
    const half = (y: number): W => { const k = clamp((ly + 0.012 - y) / 0.024, 0, 1); return [[B.jaw, k], [B.head, 1 - k]]; };
    g.use(MAT.plain); strip(ly - 0.021, ly + 0.02, 0.016, 0.016, 0x1a0806, 1.36, half); strip(ly - 0.0012, ly + 0.0085, 0.0112, 0.0118, 0x94876f, 0.72, () => [[B.head, 1]]); strip(ly - 0.0095, ly - 0.0012, 0.0142, 0.0132, 0x7f735f, 0.62, () => [[B.jaw, 1]]);
    const [, tz] = arc(0, 0.02); g.bind = () => [[B.jaw, 1]]; g.ell(0, ly - 0.0085, tz - 0.002, 0.0145, 0.0042, 0.014, 0x7d3a34, {}, 8);
    // Eyelids rest inside the head and slide over the eyes for a blink
    for (const e of [-1, 1]) { const col = mid + (e * 0.36) / 0.0775, uvE = huv(hd.r - 12, Math.round(col)); m.grid([0, 1, 2, 3], [0, 1, 2, 3, 4], (r, k) => { const a = (k / 4 - 0.5) * 2, b = r / 3; return [e * 0.032 + a * 0.0148, HY + 0.0078 - a * a * 0.0058 - b * 0.0148 * (1 - a * a * 0.86), HZ + 0.0815 - 0.02 - a * a * 0.0045 - Math.max(0, a * e) ** 2 * 0.0065 + Math.sin(b * 3.14) * 0.0022 - Math.abs(e * 0.032 + a * 0.0155) * 0.09 + faceZ(H, hd, mid)]; }, (r, k) => [uvE[0] + (k - 2) * 0.0035, uvE[1] + (r === 3 ? -0.004 : r * 0.0015)], hd.l, () => [[B.lid, 1]], true); }
  }
  // ── hands: palm, four fingers and a thumb
  for (const e of [1, -1]) {
    const i = e > 0 ? 0 : 1, f = c.fem ? 0.88 : 1, x = e * (HP[B.hdL]![0] + (wide - 1) * 0.15), sk = 0xffffff;
    const hg = new Geo(), sg = s === 1 ? 10 : 6; hg.use(MAT.plain); hg.bind = s === 1 ? () => [[B.hdL + i, 1]] : (_x, y) => { const k = smooth(0.85, 0.826, y); return [[B.fgL + i, k], [B.hdL + i, 1 - k]]; };
    // The heel of the hand, the ball of the thumb and the row of knuckles are what make a hand look like one
    hg.loft(x, 0, 0, [[0.836, 0.0085 * f, 0.0405 * f, 0.0035], [0.846, 0.0125 * f, 0.043 * f, 0.0035], [0.86, 0.0142 * f, 0.0425 * f, 0.004], [0.885, 0.0168 * f, 0.036 * f, 0], [0.912, 0.0205 * f, 0.028 * f, -0.004], [0.935, 0.0228 * f, 0.0295 * f, -0.005]], sk, undefined, sg);
    if (s === 1) {
      hg.ell(x - e * 0.0085, 0.881, 0.0225 * f, 0.0125 * f, 0.026, 0.0165 * f, sk, { rx: -0.3 }, 9);
      for (let k = 0; k < 4; k++) {
        const z = FZ[k]! * f, len = FL[k]!, w = [0.0088, 0.0092, 0.0086, 0.0075][k]! * f, b0 = finger(i, k, 0), b1 = finger(i, k, 1), md = 0.84 - len * 0.5;
        hg.bind = (_x, y) => { const a = smooth(0.85, 0.835, y), c1 = smooth(md + 0.007, md - 0.007, y); return [[B.hdL + i, 1 - a], [b0, a * (1 - c1)], [b1, a * c1]]; };
        hg.ell(x + e * 0.0045, 0.8415, z, 0.0085 * f, 0.0095, w * 0.95, sk, {}, 7);
        hg.loft(x - e * 0.002, 0, z, [[0.846, 0.0088 * f, w * 0.96], [0.84 - len * 0.24, 0.0079 * f, w * 0.9, 0, -e * 0.0008], [md + 0.0055, 0.0083 * f, w * 0.95, 0, -e * 0.002], [md - 0.0055, 0.0079 * f, w * 0.93, 0, -e * 0.003], [0.84 - len * 0.78, 0.0069 * f, w * 0.85, 0, -e * 0.005], [0.84 - len * 0.93, 0.006 * f, w * 0.74, 0, -e * 0.0063], [0.84 - len, 0.0022, w * 0.35, 0, -e * 0.007]], sk, undefined, 8);
        hg.ell(x + e * 0.0009, 0.84 - len * 0.9, z, 0.0042 * f, 0.0062, w * 0.66, 0xf3d9cc, {}, 6); // nail
      }
      const T0 = finger(i, 4, 0), T1 = finger(i, 4, 1); hg.bind = (_x, y, z) => { const a = smooth(0.026, 0.036, z), c1 = smooth(0.868, 0.856, y); return [[B.hdL + i, 1 - a], [T0, a * (1 - c1)], [T1, a * c1]]; };
      hg.loft(x - e * 0.008, 0.893, 0.0265 * f, [[0.004, 0.0105 * f, 0.0125 * f], [-0.016, 0.0102 * f, 0.0118 * f, 0.002], [-0.033, 0.0094 * f, 0.0106 * f, 0.004], [-0.042, 0.009 * f, 0.0104 * f, 0.0055], [-0.058, 0.0078 * f, 0.0092 * f, 0.0075], [-0.068, 0.0025, 0.0035, 0.0085]], sk, { rx: -0.42 }, 8);
    } else {
      for (let k = 0; k < 2; k++) { const z = lerp(0.026, -0.02, k) * f, len = [0.077, 0.07][k]!, w = 0.02 * f; hg.loft(x - e * 0.002, 0, z, [[0.84, 0.0095 * f, w], [0.84 - len * 0.5, 0.0085 * f, w * 0.95, 0, -e * 0.003], [0.84 - len * 0.92, 0.007 * f, w * 0.82, 0, -e * 0.009], [0.84 - len, 0.003, w * 0.4, 0, -e * 0.01]], sk, undefined, 4); }
      hg.bind = () => [[B.hdL + i, 1]]; hg.loft(x - e * 0.008, 0.89, 0.03 * f, [[0, 0.011 * f, 0.013 * f], [-0.03, 0.01 * f, 0.0115 * f, 0.004], [-0.058, 0.008 * f, 0.0095 * f, 0.008], [-0.068, 0.003, 0.004, 0.009]], sk, { rx: -0.42 }, 4);
    }
    const b = hg.build(), P = b.getAttribute('position'), N = b.getAttribute('normal'), I = b.getAttribute('skinIndex'), S = b.getAttribute('skinWeight'), o = m.p.length / 3, [hu, hv, hs] = meta.hand;
    const list: number[] = []; for (let k = 0; k < P.count; k++) { m.p.push(P.getX(k), P.getY(k), P.getZ(k)); m.n.push(N.getX(k), N.getY(k), N.getZ(k)); m.u.push(hu + hs * clamp(0.5 + P.getZ(k) * 5, 0.05, 0.95), hv + hs * clamp((0.94 - P.getY(k)) * 5.2, 0.05, 0.95)); m.l.push(c.body); m.f.push(9, 9); for (let j = 0; j < 4; j++) { m.si.push(I.getComponent(k, j)); m.sw.push(S.getComponent(k, j)); } list.push(o + k); }
    m.i.splice(split, 0, ...list); splitAdd += list.length;
  }
  const extra = splitAdd; splitAdd = 0;
  dress(g, l, c, s === 1, (x, y, f) => { const p = parts[0]!; let bz = 0.12 * f, bd = 9; for (let r = 0; r < p.r; r++) { const ry = q(p.p + r * p.c * 3 + 1); if (Math.abs(ry - y) > 0.03) continue; for (let k = 0; k < p.c; k++) { const o = p.p + (r * p.c + k) * 3, z = q(o + 2) * fat(ry); if (z * f <= 0) continue; const d = Math.abs(X(q(o), ry) - x) + Math.abs(ry - y); if (d < bd) { bd = d; bz = z; } } } return bz; }, (y, turn) => {
    // Where the trunk's skin is at this height in this direction; 0 is the front
    const p = parts[0]!, A = at(p); let r = p.r - 2; while (r > 0 && A(r, 0)[1] > y) r--; const f = clamp((y - A(r, 0)[1]) / (A(r + 1, 0)[1] - A(r, 0)[1] || 1), 0, 1), sx = Math.sin(turn * 6.283), sz = Math.cos(turn * 6.283); let best: [number, number] = [0, 0], bd = -9;
    for (let k = 0; k < p.c; k++) { const a = A(r, k), b = A(r + 1, k), x = X(lerp(a[0], b[0], f), y), z = lerp(a[2], b[2], f) * fat(y), d = (x * sx + z * sz) / (Math.hypot(x, z) || 1); if (d > bd) { bd = d; best = [x, z]; } } return best;
  });
  return { geo: m.build(g), split: split + extra };
}
let splitAdd = 0;
const faceZ = (H: (r: number, k: number) => V3, hd: HeadDef, mid: number) => { let z = 0; for (let k = 0; k < hd.c; k++) { const v = H(hd.r - 15, k); if (Math.abs(Math.abs(v[0]) - 0.032) < 0.006 && v[2] > 0) z = Math.max(z, v[2]); } void mid; return z ? z - 0.0865 + 0.0045 : 0; };
/** Hats, badges, belts and other pieces that are modelled rather than photographed. */
function dress(g: Geo, l: Look, c: Cast, hi: boolean, surf: (x: number, y: number, f: number) => number, neck: (y: number, turn: number) => [x: number, z: number]) {
  const dk = (h: number, f: number) => new THREE.Color(h).multiplyScalar(f).getHex(), head = () => { g.bind = () => [[B.head, 1]]; g.root.makeTranslation(0, HEAD - 1.703 * 1.035, 0).scale(new THREE.Vector3(1.035, 1.035, 1.035)); }, coat = c.body === 1, z0 = coat ? 0.155 : c.body === 2 ? 0.12 : 0.135; g.use(MAT.cloth);
  g.bind = (_x, y) => trunk(y);
  if (l.bun && l.hat === undefined && l.headscarf === undefined) { g.bind = () => [[B.head, 1]]; const h0 = dk(l.hair, 1.5); g.use(MAT.cloth).ell(0, HEAD + 0.035, -0.112, 0.036, 0.034, 0.028, h0, { rx: -0.3 }, hi ? 12 : 6); if (hi) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; g.ell(Math.cos(a) * 0.026, HEAD + 0.035 + Math.sin(a) * 0.024, -0.117, 0.014, 0.011, 0.02, dk(l.hair, i % 2 ? 1.35 : 1.7), { rz: a + 1.2 }, 6); } g.bind = (_x, y) => trunk(y); }
  if (l.badge) g.use(MAT.iron).cyl(0.095, 1.33, z0 + 0.012, 0.034, 0.034, 0.012, 0xe2bd62, { rx: Math.PI / 2 }, 5).cyl(0.095, 1.33, z0 + 0.016, 0.018, 0.018, 0.012, 0xb08a38, { rx: Math.PI / 2 }, 8);
  if (l.pendant) g.use(MAT.iron).ell(0, 1.36, 0.128, 0.012, 0.016, 0.007, 0xd8a94a, {}, 6);
  // A neckerchief is wound around the neck this body really has, whatever its collar
  if (l.scarf !== undefined && c.body !== 0) {
    const Q = [[1.494, 0.004], [1.501, 0.014], [1.513, 0.016], [1.527, 0.011], [1.538, 0.001]] as const, N = hi ? 18 : 8, pos: number[] = [], idx: number[] = [], pt = (y: number, d: number, i: number): V3 => { const [x, z] = neck(y, (i % N) / N), a = ((i % N) / N) * 6.283, w = 1 + 0.18 * Math.sin(a * 5 + y * 210); return [x + Math.sin(a) * d * w, y - 0.012 * Math.cos(a), z + Math.cos(a) * d * w]; };
    Q.forEach(([y, d]) => { for (let i = 0; i < N; i++) pos.push(...pt(y, d, i)); }); for (let r = 0; r < Q.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + ((i + 1) % N); idx.push(a, b, b + N, a, b + N, a + N); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 ? [] : [((i / 3) % N) * 0.09, Math.floor(i / 3 / N) * 0.06])), 2)); q.setIndex(idx); q.computeVertexNormals(); const zf = neck(1.5, 0)[1] + 0.014;
    g.use(MAT.cloth).raw(q, 0, 0, 0, l.scarf).ell(0.004, 1.491, zf, 0.013, 0.011, 0.01, dk(l.scarf, 0.92), {}, hi ? 8 : 5).box(0.018, 1.468, zf - 0.001, 0.02, 0.048, 0.006, dk(l.scarf, 0.95), { rz: 0.42, rx: -0.3 }).box(-0.014, 1.464, zf, 0.021, 0.054, 0.006, dk(l.scarf, 0.86), { rz: -0.3, rx: -0.3 });
  }
  const strap = (side: number, col: number, w: number, shells: boolean) => { const N = hi ? 13 : 5, rx = 0.185; for (const f of [1, -1]) for (let i = 0; i < N; i++) { const t = (i + 0.5) / N, x = lerp(side * 0.12, -side * rx * 0.93, t), y = lerp(1.49, 1.02, t), z = surf(x, y, f) + f * 0.017, a = Math.atan2(side * (0.12 + rx * 0.93), 0.47), yaw = Math.asin(clamp(x / (rx + 0.03), -0.95, 0.95)) * f; g.use(MAT.leather).box(x, y, z, w, hi ? 0.052 : 0.13, 0.012, col, { rz: -a, ry: yaw * 0.9 }); if (shells && f > 0) g.use(MAT.iron).cyl(x, y, z + 0.012, 0.008, 0.008, w * 0.92, 0xc79a48, { rz: -a + Math.PI / 2, ry: yaw * 0.9 }, 5); } };
  if (l.strap && c.body !== 3) strap(1, 0x5a3a22, 0.034, false); if (l.bandolier) for (const e of [1, -1]) strap(e, 0x4a2f1c, 0.048, hi);
  if (l.rifle) { g.bind = () => [[B.chest, 1]]; g.use(MAT.iron).box(0.03, 1.26, -0.17, 0.028, 0.72, 0.03, 0x45484d, { rz: 0.7 }).use(MAT.plank).box(0.29, 0.97, -0.17, 0.045, 0.3, 0.05, 0x6f4426, { rz: 0.72 }).box(0.16, 1.11, -0.17, 0.04, 0.24, 0.045, 0x6f4426, { rz: 0.7 }); }
  // Holster for whoever wears a gun belt
  if (l.hero || l.badge || l.bandolier) { g.bind = () => [[B.hips, 0.6], [B.thR, 0.4]]; g.use(MAT.leather).box(-0.178, 0.9, 0.0, 0.035, 0.21, 0.075, 0x4a3020, { rx: 0.1, rz: -0.06 }).box(-0.176, 0.995, -0.04, 0.026, 0.075, 0.032, 0x7a4a28, { rx: 0.5 }); }
  head();
  if (l.glasses && hi) { g.use(MAT.iron); for (const e of [-1, 1]) { for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5; g.box(e * 0.033 + Math.cos(a) * 0.021, 1.7 + Math.sin(a) * 0.019, 0.112, 0.0028, 0.0135, 0.003, 0x6a5a34, { rz: a }); } g.box(e * 0.072, 1.704, 0.055, 0.003, 0.004, 0.11, 0x8a7a52, { ry: e * 0.14 }).box(0, 1.705, 0.1145, 0.024, 0.003, 0.003, 0x8a7a52); } }
  if (l.longHair) { g.bind = (_x, y) => { const k = clamp((y - 1.44) / 0.2, 0, 1); return [[B.head, k], [B.chest, 1 - k]]; }; g.use(MAT.cloth); const back = (y: number) => (y > 1.52 ? lerp(-0.108, -0.092, smooth(1.52, 1.6, y)) : surf(0, y, -1) - 0.026);
    // A braid down the back: strands that cross left and right, thinner towards the ribbon
    if (hi) { g.loft(0, 0, 0, [1.29, 1.34, 1.39, 1.44, 1.48, 1.52, 1.56, 1.6, 1.62].map((y) => [y, 0.012, 0.007, back(y) + 0.007] as [number, number, number, number]), dk(l.hair, 0.5), undefined, 7); for (let i = 0; i < 20; i++) { const y = 1.61 - i * 0.0168, w = lerp(1.25, 0.8, i / 19), e = i % 2 ? 1 : -1; g.ell(e * 0.0085 * w, y, back(y), 0.0145 * w, 0.0225, 0.0135 * w, dk(l.hair, 0.6 + 0.1 * (i % 3)), { rz: e * 0.75 }, 8); } g.box(0, 1.282, back(1.282), 0.02, 0.012, 0.02, 0x3a2a24, {}).ell(0, 1.256, back(1.256), 0.0125, 0.028, 0.0105, dk(l.hair, 0.75), {}, 7); }
    else g.loft(0, 0, 0, [[1.24, 0.006, 0.005, back(1.24)], [1.29, 0.017, 0.012, back(1.29)], [1.45, 0.024, 0.016, back(1.45)], [1.62, 0.03, 0.018, back(1.62)]], dk(l.hair, 0.72), undefined, 5); head(); }
  if (l.headscarf !== undefined) g.use(MAT.plain).loft(0, 0, 0, [[1.62, 0.055, 0.03, -0.1], [1.67, 0.092, 0.078, -0.05], [1.735, 0.1, 0.1, -0.022], [1.79, 0.096, 0.112, -0.01], [1.83, 0.072, 0.088, -0.012], [1.852, 0.03, 0.04, -0.016]], l.headscarf, undefined, hi ? 16 : 7).box(0.02, 1.6, -0.125, 0.05, 0.12, 0.02, dk(l.headscarf, 0.85), { rz: 0.3, rx: 0.2 });
  if (l.hat !== undefined) hat(g.use(MAT.plain), l.hero ? 'hero' : l.hatStyle ?? 'wide', l.hat, hi);
}
function hat(g: Geo, style: NonNullable<Look['hatStyle']> | 'hero', c: number, hi: boolean) {
  const n = hi ? 24 : 10, dk = (h: number, f: number) => new THREE.Color(h).multiplyScalar(f).getHex(), band = dk(c, 0.45), Y = 1.752, T = { rx: -0.05 };
  // A brim is one curved sheet with a rolled edge: up at the sides, slightly down in front and behind
  const brim = (r: number, curl: number, dip: number) => {
    const rings = hi ? [0.088, 0.115, 0.15, r - 0.012, r, r - 0.002, r - 0.014, 0.15, 0.115, 0.088] : [0.088, r, r, 0.088], tilt = (a: number, q: number) => (curl * Math.sin(a) ** 2 - dip * Math.cos(a) ** 2) * ((q - 0.088) / (r - 0.088)) ** 1.7, pos: number[] = [], idx: number[] = [], half = rings.length / 2;
    rings.forEach((q, j) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; pos.push(Math.sin(a) * q, tilt(a, q) + (j >= half ? 0.007 : 0), Math.cos(a) * q * 1.14 - 0.006); } }); for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); idx.push(a, a + n, b + n, a, b + n, b); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); g.raw(q, 0, Y, 0, c, T);
  };
  const crown = (h: number, top: number, crease: number) => {
    const pos: number[] = [], idx: number[] = [], lv = hi ? [0, 0.02, 0.055, h * 0.72, h * 0.9, h, h - 0.004, h - 0.012, h - 0.016] : [0, h * 0.8, h, h - 0.012], rad = hi ? [1, 0.995, 0.965, top + 0.07, top + 0.02, top * 0.9, top * 0.62, top * 0.3, 0.02] : [1, top + 0.06, top * 0.9, 0.02];
    lv.forEach((y, j) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, s = Math.sin(a), k = Math.cos(a), hy = y / h, pinch = 1 - crease * 0.16 * smooth(0.45, 1, hy) * Math.max(0, k) * Math.abs(s) * 2, dent = crease * 0.02 * smooth(0.85, 1, hy) * Math.exp(-((s / 0.45) ** 2)) + (hy > 0.9 ? crease * 0.012 * k : 0); pos.push(s * 0.0915 * rad[j]! * pinch, y + 0.004 - dent * (rad[j]! < 0.75 ? 1 : 0.35), k * 0.109 * rad[j]! - 0.006); } });
    for (let j = 0; j < lv.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); idx.push(a, b, b + n, a, b + n, a + n); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); g.raw(q, 0, Y, 0, c, T); g.use(MAT.leather).loft(0, Y, 0, [[0.005, 0.0945, 0.112, -0.006], [0.028, 0.0925, 0.11, -0.006]], band, T, n).use(MAT.plain);
  };
  switch (style) {
    case 'hero': brim(0.2, 0.03, 0.022); crown(0.125, 0.8, 1); break;
    case 'wide': brim(0.182, 0.045, 0.012); crown(0.118, 0.78, 1); break;
    case 'flat': brim(0.165, 0.004, 0.004); crown(0.09, 0.93, 0); break;
    case 'bowler': brim(0.128, 0.022, 0.004); crown(0.105, 0.6, 0); break;
    case 'straw': g.use(MAT.straw); brim(0.2, 0.012, 0.02); g.use(MAT.straw); crown(0.088, 0.82, 0); break;
    case 'bonnet': g.loft(0, 0, 0, [[1.63, 0.05, 0.03, -0.09], [1.69, 0.098, 0.085, -0.045], [1.75, 0.104, 0.108, -0.026], [1.81, 0.095, 0.105, -0.02], [1.85, 0.055, 0.065, -0.025], [1.862, 0.01, 0.01, -0.025]], c, undefined, n); g.box(0, 1.83, 0.11, 0.17, 0.01, 0.1, c, { rx: 0.22 }); for (const s of [-1, 1]) g.box(s * 0.097, 1.76, 0.09, 0.01, 0.15, 0.1, c, { rz: s * 0.14, rx: 0.12 }); break;
  }
  g.use(MAT.plain);
}
