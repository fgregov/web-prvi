import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { surfaceMaterial } from './material';
import { stack, type Mesh } from './people';

/** The horse and the cow are lofted through sections measured on the supplied side views, and wear those photographs. */
const tex = { value: null as THREE.DataArrayTexture | null };
export async function loadAnimals(size: 512 | 1024): Promise<void> { tex.value?.dispose(); tex.value = await stack('people/animals.webp', size, 2, true); }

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
float W=0.,n=vn(vB.zy*3.1+vec2(vB.x>0.?7.:1.,uLook.y))*.7+vn(vB.zy*9.+3.)*.3;if(uLook.x==1.&&(vB.x>0.||vB.z<0.))W=smoothstep(.44,.38,vB.y+n*.1);if(uLook.x==3.)W=smoothstep(.53,.56,n)*(vB.y>.5?1.:.8);if(uLook.x==2.)o*=mix(1.,.72+.75*smoothstep(.35,.75,vn(vB.zy*17.+vB.x*6.)),k);
if(W>0.)o=mix(o,vec3(.62,.56,.47)*clamp(.55+lum*(k>.5?9.:14.),.6,1.25),W);sf=vec4(o,lum*(k>.5?5.:12.)*.5+.2);diffuseColor.rgb*=o;}else diffuseColor.rgb*=sf.rgb*4.;`)
      .replace('float roughnessFactor=', `float roughnessFactor=photo?${cow ? '.88' : '.56'}:`).replace('float metalnessFactor=', 'float metalnessFactor=photo?0.:')
      .replace('if(uBump>0.){', 'if(photo){float hx=dFdx(sf.a),hy=dFdy(sf.a);vec3 sp=-vViewPosition,px=dFdx(sp),py=dFdy(sp),R1=cross(py,normal),R2=cross(normal,px);float dt=dot(px,R1),bk=uBump*.006*(1.-smoothstep(4.,14.,length(vViewPosition)));normal=normalize(abs(dt)*normal-sign(dt)*(hx*R1+hy*R2)*bk);}else if(uBump>0.){');
  };
  m.customProgramCacheKey = () => (cow ? 'cow' : 'horse'); return m;
}
type W = [number, number][];
/** Top x, y and bottom x, y in pixels of the sheet, half width in metres. */
type Sec = [number, number, number, number, number];
/** Height, front edge, back edge in pixels, half width in metres. */
type Limb = [number, number, number, number];
export interface Beast { layer: number; box: [number, number, number, number]; ppm: number; ground: number; mid: number; dir: 1 | -1; torso: Sec[]; head: number; tail: Sec[]; fore: Limb[]; hind: Limb[]; sx: [number, number]; joints: [number, number]; /** Height of the fetlock. */ fetlock: number }
export const HORSE: Beast = {
  layer: 0, box: [366, 4, 756, 580], ppm: 280, ground: 580, mid: 806, dir: -1, head: 17,
  torso: [[1064, 205, 1062, 240, 0.03], [1052, 176, 1060, 290, 0.13], [1025, 153, 1045, 335, 0.2], [985, 135, 1000, 342, 0.255], [940, 129, 950, 325, 0.272], [890, 141, 912, 300, 0.268], [840, 156, 860, 320, 0.28], [790, 159, 800, 336, 0.29], [750, 150, 745, 341, 0.285], [718, 134, 692, 340, 0.26], [688, 116, 650, 332, 0.235], [652, 101, 612, 316, 0.195], [616, 83, 586, 284, 0.15], [580, 65, 571, 234, 0.118], [548, 49, 546, 189, 0.1], [515, 36, 519, 151, 0.086], [492, 30, 500, 131, 0.082], [474, 30, 490, 126, 0.088], [456, 36, 478, 131, 0.097], [440, 52, 460, 134, 0.094], [422, 78, 438, 139, 0.077], [405, 106, 425, 151, 0.062], [390, 131, 417, 171, 0.055], [379, 152, 413, 185, 0.058], [375, 166, 402, 188, 0.046], [382, 178, 393, 186, 0.014]],
  tail: [[1040, 170, 1060, 196, 0.03], [1058, 180, 1072, 200, 0.042], [1070, 215, 1086, 208, 0.05], [1064, 275, 1104, 270, 0.058], [1062, 345, 1112, 345, 0.06], [1064, 420, 1114, 420, 0.052], [1070, 480, 1108, 480, 0.034], [1084, 526, 1094, 526, 0.006]],
  fore: [[290, 622, 702, 0.07], [330, 626, 692, 0.082], [362, 634, 687, 0.066], [395, 644, 683, 0.052], [425, 644, 682, 0.052], [446, 648, 678, 0.042], [485, 652, 676, 0.036], [512, 654, 684, 0.042], [530, 655, 688, 0.043], [548, 650, 681, 0.041], [558, 641, 676, 0.05], [579, 631, 671, 0.06]],
  hind: [[215, 950, 1060, 0.05], [260, 946, 1062, 0.105], [300, 962, 1058, 0.115], [335, 984, 1046, 0.095], [368, 1000, 1046, 0.07], [394, 1010, 1060, 0.053], [424, 1015, 1060, 0.05], [452, 1024, 1056, 0.041], [488, 1030, 1058, 0.036], [514, 1030, 1067, 0.042], [540, 1034, 1062, 0.042], [558, 1019, 1056, 0.051], [580, 1009, 1055, 0.06]],
  sx: [0.142, 0.158], joints: [0.55, 0.63], fetlock: 0.17,
};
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
/** Locks of mane that fall to one side of the neck, and the forelock. */
export function mane(m: Mesh, b: Beast, side: number, rand: (i: number, j: number) => number) {
  const S = b.torso, n = 46;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), q = lerp(9.1, 17.4, t), a = S[Math.floor(q)]!, c = S[Math.min(S.length - 1, Math.floor(q) + 1)]!, f = q % 1, x = lerp(a[0], c[0], f), y = lerp(a[1], c[1], f), w = lerp(a[4], c[4], f), [z, h] = place(b, x, y), len = (0.13 + 0.14 * Math.sin(Math.min(1, t * 1.25) * Math.PI) + rand(i, 1) * 0.07) * (t > 0.95 ? 0.8 : 1), wd = 0.03 + rand(i, 2) * 0.015, sd = t > 0.93 ? (i % 2 ? 0.3 : -0.3) : side, u0 = 0.5 + 0.02 + rand(i, 3) * 0.18, fw = t > 0.93 ? 0.09 : 0, off = (rand(i, 4) - 0.5) * 0.012;
    m.grid([0, 1, 2, 3, 4], [0, 1, 2], (r, k) => { const g = r / 4, d = Math.sin(g * 1.5), e = (k - 1) * wd * (1 - g * g * 0.85); return [sd * (0.004 + (w * 0.86 + 0.012) * Math.min(1, d * 1.25)) + off + (k === 1 ? sd * 0.007 : 0), h + 0.012 - len * g ** 1.25 - 0.006 * (k !== 1 ? 1 : 0), z + e * (sd < 0 ? 1 : 1) + fw * Math.min(1, g * 1.6) - g * 0.03 * (rand(i, 5) - 0.2)]; }, (r, k) => [u0 + (k / 2) * 0.05, HR + 0.02 + (r / 4) * 0.17], b.layer, (_x, _y, _z, r) => { const g = (r / 4) ** 1.3 * 0.85, e = clamp((t - 0.02) * 6, 0.4, 1); return q >= b.head - 0.6 ? [[2, 1 - g * 0.5], [20, g * 0.5]] : [[1, e * (1 - g)], [0, (1 - e) * (1 - g)], [20, g]]; }, sd < 0);
  }
}
/** An ear: a folded leaf, brown outside and dark inside. */
export function ear(m: Mesh, layer: number, at: [number, number, number], dir: [number, number, number], len: number, w: number, s: number, bone = 2) {
  const D = new THREE.Vector3(...dir).normalize(), F = new THREE.Vector3(0, 0, 1).addScaledVector(D, -D.z).normalize(), X = new THREE.Vector3().crossVectors(D, F);
  for (const inner of [0, 1]) m.grid([0, 1, 2, 3, 4], [0, 1, 2, 3, 4], (r, k) => { const g = r / 4, a = (k / 4 - 0.5) * 2, q = Math.sin(Math.min(1, 0.25 + g * 0.8) * Math.PI) ** 0.7 * w * (g === 1 ? 0.05 : 1), v = new THREE.Vector3(...at).addScaledVector(D, g * len).addScaledVector(X, a * q).addScaledVector(F, -(1 - a * a) * w * 0.55 + inner * 0.004); return [v.x, v.y, v.z]; }, (r, k) => (inner ? [0.6 + k * 0.02, 0.85 + r * 0.02] : [0.05 + k * 0.03, 0.82 + r * 0.03]), layer, () => [[bone, 1]], s > 0 !== !!inner);
}
