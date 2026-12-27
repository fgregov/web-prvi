import * as THREE from 'three';
import type { Look } from '../content/npcs';
import type { Act } from '../content/stations';
import { clamp, lerp, smooth } from '../core/math';
import { hash2, noise2 } from '../core/rng';
import { gaitFor, STRIDE, type Gait } from '../systems/Sim';
import { Geo, MAT, surfaceMaterial, type Bind, type Col, type Ring } from './geo';

/** Shared by people, animals and small objects. */
export const charMat = surfaceMaterial();
const dk = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();
const TAU = Math.PI * 2;
type V3 = [number, number, number];

/** Bones are placed at their bind position in model space; every vertex is weighted to one or more of them. */
function rig(root: THREE.Object3D, at: V3[], parent: number[]): THREE.Bone[] {
  const b = at.map(() => new THREE.Bone());
  at.forEach((p, i) => { const q = parent[i]! >= 0 ? at[parent[i]!]! : [0, 0, 0]; b[i]!.position.set(p[0] - q[0]!, p[1] - q[1]!, p[2] - q[2]!); (parent[i]! >= 0 ? b[parent[i]!]! : root).add(b[i]!); });
  root.updateMatrixWorld(true);
  return b;
}
function skin(root: THREE.Object3D, g: Geo, sk: THREE.Skeleton, h: number, r: number): THREE.SkinnedMesh {
  const m = new THREE.SkinnedMesh(g.build(), charMat); m.castShadow = true; m.receiveShadow = true;
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h, 0), r); root.add(m); m.bind(sk, new THREE.Matrix4());
  return m;
}

/* ── People ─────────────────────────────────────────── */
const enum B { hips, chest, head, uaL, uaR, faL, faR, thL, thR, shL, shR }
const HP: V3[] = [[0, 0.92, 0], [0, 1.08, 0], [0, 1.5, 0], [0.215, 1.41, 0], [-0.215, 1.41, 0], [0.225, 1.14, 0], [-0.225, 1.14, 0], [0.1, 0.9, 0], [-0.1, 0.9, 0], [0.1, 0.49, 0], [-0.1, 0.49, 0]];
const HPAR = [-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8];
export interface Human { root: THREE.Group; bones: THREE.Bone[]; near: THREE.SkinnedMesh; far: THREE.SkinnedMesh; v: Float32Array; from: Float32Array; state: string; blend: number; skirt: boolean; tool?: THREE.Mesh | undefined; toolId: string; crate?: THREE.Mesh | undefined; seatY: number }

const trunk: Bind = (_x, y) => { const k = clamp((y - 1) / 0.14, 0, 1); return [[B.chest, k], [B.hips, 1 - k]]; };
const only = (b: number): Bind => () => [[b, 1]];
/** Skirts and coat tails hang from the hips and are carried along by the legs beneath them. */
const drape = (hold: number): Bind => (x, y) => {
  const l = smooth(-0.13, 0.13, x);
  if (y > 0.86) return trunk(x, y, 0);
  if (y > 0.47) { const t = clamp((0.86 - y) / 0.36, 0, 1) * hold; return [[B.hips, 1 - t], [B.thL, t * l], [B.thR, t * (1 - l)]]; }
  const s = clamp((0.47 - y) / 0.3, 0, 1) * 0.75; return [[B.thL, (1 - s) * l], [B.thR, (1 - s) * (1 - l)], [B.shL, s * l], [B.shR, s * (1 - l)]];
};
function strap(g: Geo, side: number, rx: number, rz: number, c: number, w: number, shells: boolean) {
  const N = 11;
  for (const f of [1, -1]) for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, x = lerp(side * 0.125, -side * rx * 0.93, t), y = lerp(1.455, 1.0, t), z = f * (Math.sqrt(Math.max(0.03, 1 - (x / (rx + 0.02)) ** 2)) * (rz + 0.012)), a = Math.atan2(side * (0.125 + rx * 0.93), 0.455), yaw = Math.asin(clamp(x / (rx + 0.03), -0.95, 0.95)) * f;
    g.box(x, y, z, w, 0.056, 0.012, c, { rz: -a, ry: yaw * 0.9 });
    if (shells && f > 0) g.cyl(x, y, z + 0.012, 0.008, 0.008, w * 0.92, 0xc79a48, { rz: -a + Math.PI / 2, ry: yaw * 0.9 }, 5);
  }
}
function humanGeo(l: Look, hi: boolean): Geo {
  const g = new Geo(), fem = !!l.skirt, seg = hi ? 14 : 7, st = l.stout ?? 0, shirt = l.shirt ?? 0xd8ccb0, leather = 0x4a3020, boot = 0x33261d, skinC = l.skin;
  const waistcoat = l.vest !== undefined && !!l.rolled, coat = !fem && !waistcoat, vest = l.vest ?? dk(l.coat, 0.6);
  // Torso
  const T: Ring[] = fem ? [[0.86, 0.17, 0.125], [0.95, 0.158, 0.118], [1.05, 0.126, 0.098], [1.16, 0.142, 0.112, 0.008], [1.28, 0.16, 0.128, 0.018], [1.37, 0.165, 0.102, 0.004], [1.435, 0.12, 0.075, -0.005], [1.475, 0.055, 0.055]]
    : [[0.86, 0.165, 0.12], [0.96, 0.163, 0.118], [1.08, 0.162, 0.118, 0.004], [1.2, 0.178, 0.13, 0.008], [1.32, 0.198, 0.13, 0.004], [1.405, 0.19, 0.105, -0.006], [1.45, 0.12, 0.08, -0.006], [1.49, 0.06, 0.06]];
  const fat: Ring[] = T.map(([y, a, b, o = 0]) => { const k = st * smooth(1.36, 1.05, y); return [y, a * (1 + k * 0.35), b * (1 + k * 0.6), o + k * 0.03]; });
  const grow = (d: number, y0: number, y1: number): Ring[] => fat.filter((r) => r[0] >= y0 - 1e-6 && r[0] <= y1 + 1e-6).map(([y, a, b, o = 0]) => [y, a + d, b + d, o]);
  const stripe = (a: number, b: number): Col => (x, _y, z) => (Math.sin(Math.atan2(x, z) * 11) > 0.25 ? b : a);
  const front = (y: number, z: number) => z > 0.02 && y < 1.47;
  g.use(MAT.cloth); g.bind = trunk;
  if (fem) {
    const dress: Col = l.coat, sk: Col = l.stripes !== undefined ? stripe(l.pants, l.stripes) : (_x, y) => (y < 0.12 ? dk(l.pants, 0.7) : l.pants);
    const neck: Ring[] = [...fat.slice(0, 6), [1.402, 0.143, 0.089, 0], [1.404, 0.143, 0.089, 0], ...fat.slice(6)];
    g.loft(0, 0, 0, neck, (_x, y) => (y > 1.403 ? skinC : dress), undefined, seg);
    if (l.bodice !== undefined) {
      g.loft(0, 0, 0, grow(0.012, 0.95, 1.3), l.bodice, undefined, seg);
      if (hi) for (let i = 0; i < 5; i++) { const y = 1.03 + i * 0.05, z = 0.112 + i * 0.008; g.box(0, y, z + 0.012, 0.06, 0.006, 0.006, 0xe6d6b2, { rz: 0.5 }).box(0, y, z + 0.012, 0.06, 0.006, 0.006, 0xe6d6b2, { rz: -0.5 }); }
    }
    g.bind = drape(0.85);
    const folds: Ring[] = [[0.05, 0.33, 0.33], [0.1, 0.325, 0.325], [0.45, 0.27, 0.255], [0.75, 0.21, 0.185], [0.9, 0.168, 0.135], [1.02, 0.134, 0.106]];
    g.loft(0, 0, 0, folds, l.apron ? (x, y, z) => (z > 0 && Math.abs(x) < 0.06 + (1 - y) * 0.13 && y > 0.22 ? 0xe4dac2 : typeof sk === 'function' ? sk(x, y, z) : sk) : sk, undefined, seg + 6);
    g.bind = trunk;
    if (l.apron) g.loft(0, 0, 0, [[1.0, 0.07, 0.03, 0.078], [1.05, 0.074, 0.035, 0.078], [1.16, 0.08, 0.035, 0.1], [1.27, 0.082, 0.035, 0.124], [1.33, 0.078, 0.03, 0.118]], 0xe4dac2, undefined, hi ? 12 : 6).loft(0, 0, 0, [[0.985, 0.152, 0.122], [1.03, 0.142, 0.114]], 0xd2c6a8, undefined, seg);
  } else {
    g.loft(0, 0, 0, fat, (x, y, z) => (front(y, z) && Math.abs(x) < 0.05 ? (l.tie !== undefined && Math.abs(x) < 0.022 ? l.tie : shirt) : waistcoat || Math.abs(x) < 0.12 ? (y > 1.44 ? shirt : vest) : shirt), undefined, hi ? 22 : 8);
    if (coat) {
      const tails: Ring[] = [[0.6, 0.245 + st * 0.05, 0.2 + st * 0.06, -0.01], [0.78, 0.215 + st * 0.05, 0.168 + st * 0.06, -0.006], ...grow(0.022, 0.86, 1.45)];
      g.bind = drape(0.6);
      // Open at the front: vertices there sink into the shirt so the lapels end in a clean edge.
      g.loft(0, 0, -0.012, tails, (x, y, z) => (z > 0.05 && Math.abs(x) < 0.07 ? (y < 0.88 ? dk(l.coat, 0.45) : vest) : l.coat), undefined, hi ? 22 : 8);
      g.bind = trunk;
      if (hi) for (const s of [-1, 1]) g.box(s * 0.082, 1.32, 0.134, 0.045, 0.2, 0.014, dk(l.coat, 1.22), { rz: s * 0.24, rx: -0.1 }).box(s * 0.13, 0.98, 0.128 + st * 0.06, 0.08, 0.02, 0.012, dk(l.coat, 0.72), { ry: s * 0.6 });
    }
    if (hi) for (let i = 0; i < 4; i++) g.ell(0.012, 1.08 + i * 0.075, 0.133 + (i > 2 ? 0 : 0.004) + st * 0.05 * (1 - i / 4), 0.007, 0.007, 0.005, 0xc7a765, {}, 5);
    g.use(MAT.plain).loft(0, 0, 0, [[0.9, 0.176 + st * 0.05, 0.13 + st * 0.07, st * 0.02], [0.945, 0.176 + st * 0.05, 0.13 + st * 0.07, st * 0.02]], leather, undefined, seg).box(0, 0.923, 0.136 + st * 0.09, 0.055, 0.042, 0.012, 0xc7a04e);
    g.bind = only(B.hips); g.box(-0.205, 0.84, 0.01, 0.05, 0.2, 0.09, leather, { rx: 0.1, rz: -0.06 }).box(-0.2, 0.93, -0.03, 0.03, 0.08, 0.035, 0x7a4a28, { rx: 0.5 });
    g.bind = trunk;
    if (l.apron) { const o = st * 0.06; g.use(MAT.cloth).loft(0, 0, 0, [[0.95, 0.15, 0.05, 0.098 + o], [1.08, 0.13, 0.05, 0.102 + o], [1.2, 0.115, 0.05, 0.108 + o * 0.6], [1.36, 0.1, 0.04, 0.1]], 0xd9cfb6, undefined, hi ? 14 : 7); g.bind = drape(0.8); g.loft(0, 0, 0, [[0.52, 0.2, 0.09, 0.098 + o], [0.75, 0.185, 0.075, 0.1 + o], [0.955, 0.16, 0.055, 0.098 + o]], 0xd9cfb6, undefined, hi ? 14 : 7); g.bind = trunk; }
  }
  g.use(MAT.plain);
  if (l.strap) strap(g, 1, fat[3]![1] + 0.022, fat[3]![2] + 0.024, 0x5a3a22, 0.034, false);
  if (l.bandolier) for (const s of [1, -1]) strap(g, s, fat[3]![1] + (coat ? 0.022 : 0), fat[3]![2] + (coat ? 0.024 : 0), 0x4a2f1c, 0.048, hi);
  if (l.badge) g.cyl(0.095, 1.3, 0.146, 0.034, 0.034, 0.012, 0xe2bd62, { rx: Math.PI / 2 }, 5).cyl(0.095, 1.3, 0.15, 0.018, 0.018, 0.012, 0xb08a38, { rx: Math.PI / 2 }, 8);
  if (l.pendant) g.ell(0, 1.335, 0.128, 0.012, 0.016, 0.007, 0xd8a94a, {}, 6).box(0.03, 1.39, 0.104, 0.004, 0.11, 0.004, 0xd8a94a, { rz: -0.5 }).box(-0.03, 1.39, 0.104, 0.004, 0.11, 0.004, 0xd8a94a, { rz: 0.5 });
  if (l.rifle) { g.bind = only(B.chest); g.box(0.03, 1.22, -0.19, 0.028, 0.72, 0.03, 0x45484d, { rz: 0.7 }).box(0.29, 0.93, -0.19, 0.045, 0.3, 0.05, 0x6f4426, { rz: 0.72 }).box(0.16, 1.07, -0.19, 0.04, 0.24, 0.045, 0x6f4426, { rz: 0.7 }); }
  // Neck and head
  g.root.makeTranslation(0, fem ? -0.032 : -0.014, 0);
  g.bind = (_x, y) => { const k = clamp((y - 1.44) / 0.08, 0, 1); return [[B.head, k], [B.chest, 1 - k]]; };
  g.loft(0, 0, 0, [[1.42, 0.068, 0.062, -0.004], [1.5, 0.052, 0.054, -0.002], [1.6, 0.05, 0.055, 0]], skinC, undefined, hi ? 10 : 6);
  if (l.scarf !== undefined) { g.use(MAT.cloth).loft(0, 0, 0, [[1.425, 0.1, 0.092], [1.46, 0.092, 0.088], [1.495, 0.068, 0.068]], l.scarf, undefined, hi ? 10 : 6).box(0.015, 1.415, 0.102, 0.05, 0.055, 0.03, l.scarf, { rz: 0.5 }).box(-0.02, 1.38, 0.112, 0.035, 0.08, 0.012, dk(l.scarf, 0.85), { rz: -0.25, rx: -0.2 }).use(MAT.plain); }
  else if (!fem) g.use(MAT.cloth).loft(0, 0, 0, [[1.44, 0.082, 0.074], [1.492, 0.064, 0.064]], shirt, undefined, hi ? 10 : 6).use(MAT.plain);
  g.bind = only(B.head);
  const jaw = fem ? 0.9 : 1, hair = l.hair, face: Col = l.freckles && hi ? (x, y, z) => (z > 0.06 && y > 1.64 && y < 1.7 && hash2(Math.round(x * 300), Math.round(y * 300), 3) > 0.7 ? dk(skinC, 0.82) : skinC) : (_x, y, z) => (z > 0.05 && y > 1.62 && y < 1.68 ? skinC : skinC);
  g.loft(0, 0, 0, [[1.568, 0.03 * jaw, 0.035, 0.05], [1.582, 0.05 * jaw, 0.056, 0.036], [1.612, 0.071 * jaw, 0.08, 0.018], [1.65, 0.081 * jaw, 0.093, 0.008], [1.69, 0.085, 0.1, 0.002], [1.735, 0.087, 0.104, -0.003], [1.78, 0.08, 0.098, -0.008], [1.815, 0.055, 0.07, -0.012], [1.83, 0.015, 0.02, -0.012]], face, undefined, hi ? 14 : 8);
  if (hi) {
    const dkS = dk(skinC, 0.78), lip = new THREE.Color(skinC).lerp(new THREE.Color(0x8a3a34), fem ? 0.5 : 0.3).getHex();
    g.box(0, 1.685, 0.104, 0.017, 0.045, 0.02, skinC, { rx: -0.28 }).ell(0, 1.664, 0.113, 0.014, 0.011, 0.014, dk(skinC, 0.95), {}, 6);
    g.ell(0, 1.625, 0.092, 0.024, 0.0055, 0.01, lip, {}, 6).ell(0, 1.616, 0.09, 0.02, 0.006, 0.01, dk(lip, 1.08), {}, 6);
    for (const s of [-1, 1]) {
      g.ell(s * 0.033, 1.702, 0.088, 0.0135, 0.0075, 0.009, 0xeee6d8, {}, 7).ell(s * 0.033, 1.702, 0.0955, 0.0062, 0.0068, 0.0032, 0x2a1c14, {}, 6).box(s * 0.033, 1.7112, 0.094, 0.029, 0.0045, 0.01, dkS, { rz: -s * 0.08 }).box(s * 0.034, 1.725, 0.0955, 0.034, fem ? 0.005 : 0.0085, 0.01, dk(hair, 0.9), { rz: -s * 0.1, ry: s * 0.25 });
      g.ell(s * 0.087, 1.69, -0.005, 0.011, 0.026, 0.017, dk(skinC, 0.93), {}, 6);
    }
    if (l.glasses) for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.box(s * 0.034 + Math.cos(a) * 0.0205, 1.7 + Math.sin(a) * 0.0185, 0.106, 0.004, 0.017, 0.004, 0x5a4a2c, { rz: a }); } g.box(s * 0.073, 1.704, 0.05, 0.004, 0.005, 0.1, 0x8a7a52, { ry: s * 0.18 }).box(0, 1.705, 0.108, 0.026, 0.004, 0.004, 0x8a7a52); }
  }
  if (l.moustache || l.beard) for (const s of [-1, 1]) g.ell(s * 0.02, 1.641, 0.101, 0.026, 0.0095, 0.012, hair, { rz: -s * 0.32 }, 6);
  if (l.beard) g.loft(0, 0, 0, [[1.532, 0.02, 0.018, 0.075], [1.556, 0.05, 0.05, 0.047], [1.585, 0.07, 0.074, 0.028], [1.618, 0.08, 0.089, 0.012], [1.655, 0.086, 0.074, -0.012]], (_x, y, z) => (y > 1.606 && z > 0.085 ? dk(hair, 0.8) : hair), undefined, hi ? 12 : 7);
  // Hair: a cap that leaves the brow free, plus style
  g.loft(0, 0, 0, [[1.64, 0.07, 0.05, -0.055], [1.69, 0.091, 0.072, -0.042], [1.74, 0.0945, 0.092, -0.024], [1.785, 0.0905, 0.106, -0.012], [1.825, 0.066, 0.082, -0.014], [1.846, 0.02, 0.03, -0.016]], hair, undefined, hi ? 12 : 7);
  if (fem && !l.headscarf) for (const s of [-1, 1]) g.ell(s * 0.055, 1.79, 0.05, 0.045, 0.03, 0.055, hair, { rz: -s * 0.5 }, 7);
  if (l.bun) g.ell(0, 1.77, -0.128, 0.046, 0.044, 0.04, hair, {}, 8);
  if (l.longHair) { g.bind = (_x, y) => { const k = clamp((y - 1.4) / 0.2, 0, 1); return [[B.head, k], [B.chest, 1 - k]]; }; g.loft(0, 0, 0, [[1.27, 0.045, 0.02, -0.115], [1.36, 0.085, 0.032, -0.12], [1.5, 0.092, 0.042, -0.095], [1.66, 0.092, 0.05, -0.07]], hair, undefined, 8); g.bind = only(B.head); }
  if (l.headscarf !== undefined) g.use(MAT.cloth).loft(0, 0, 0, [[1.6, 0.05, 0.03, -0.085], [1.67, 0.098, 0.076, -0.04], [1.74, 0.101, 0.102, -0.022], [1.79, 0.097, 0.116, -0.01], [1.835, 0.07, 0.088, -0.014], [1.855, 0.02, 0.03, -0.018]], l.headscarf, undefined, hi ? 12 : 7).box(0.02, 1.58, -0.115, 0.05, 0.12, 0.02, dk(l.headscarf, 0.85), { rz: 0.3, rx: 0.2 }).use(MAT.plain);
  if (l.hat !== undefined) hat(g.use(MAT.cloth), l.hatStyle ?? 'wide', l.hat, hi);
  g.root.identity();
  // Arms: one smooth sleeve over both bones, hands with a thumb
  for (const [i, s] of [[0, 1], [1, -1]] as const) {
    const u = B.uaL + i, f = B.faL + i, x = s * (fem ? 0.186 : 0.212), sl = fem ? l.coat : coat ? l.coat : shirt, r = fem ? 0.86 : 1;
    g.bind = (_x, y) => { if (y > 1.36) { const k = clamp((y - 1.36) / 0.1, 0, 1) * 0.4; return [[u, 1 - k], [B.chest, k]]; } const k = clamp((1.19 - y) / 0.1, 0, 1); return [[f, k], [u, 1 - k]]; };
    const cut = l.rolled ? 1.13 : 0.905;
    g.use(MAT.cloth).loft(x, 0, 0, [[cut, l.rolled ? 0.05 * r : 0.04 * r, l.rolled ? 0.052 * r : 0.042 * r], ...(l.rolled ? [] : [[0.94, 0.041 * r, 0.043 * r], [1.06, 0.05 * r, 0.052 * r]] as Ring[]), [1.15, 0.051 * r, 0.054 * r], [1.27, 0.059 * r, 0.063 * r], [1.34, 0.064 * r, 0.069 * r, 0, -s * 0.004], [1.385, 0.062 * r, 0.068 * r, -0.002, -s * 0.014], [1.415, 0.05 * r, 0.056 * r, -0.004, -s * 0.034], [1.43, 0.02, 0.026, -0.005, -s * 0.055]], sl, undefined, hi ? 10 : 6);
    if (l.rolled) g.loft(x, 0, 0, [[1.115, 0.054 * r, 0.056 * r], [1.15, 0.055 * r, 0.058 * r]], dk(sl, 0.86), undefined, hi ? 10 : 6).use(MAT.plain).loft(x, 0, 0, [[0.89, 0.026, 0.031], [0.98, 0.034 * r, 0.037 * r], [1.08, 0.043 * r, 0.045 * r], [1.14, 0.044 * r, 0.046 * r]], skinC, undefined, hi ? 10 : 6);
    else g.loft(x, 0, 0, [[0.9, 0.044 * r, 0.046 * r], [0.94, 0.046 * r, 0.048 * r]], coat ? dk(l.coat, 0.75) : fem ? 0xe6dcc4 : dk(shirt, 0.86), undefined, hi ? 10 : 6);
    g.use(MAT.plain); g.bind = only(f);
    g.ell(x, 0.862, 0.004, 0.02, 0.042, 0.035, skinC, {}, hi ? 8 : 5);
    if (hi) g.ell(x - s * 0.004, 0.812, 0.012, 0.014, 0.034, 0.028, skinC, { rx: -0.35 }, 7).ell(x - s * 0.01, 0.862, 0.036, 0.011, 0.028, 0.012, skinC, { rx: -0.5 }, 6);
  }
  // Legs and boots
  for (const [i, s] of [[0, 1], [1, -1]] as const) {
    const t = B.thL + i, h = B.shL + i, x = s * 0.092;
    g.bind = (_x, y) => { if (y > 0.84) { const k = clamp((y - 0.84) / 0.1, 0, 1) * 0.6; return [[t, 1 - k], [B.hips, k]]; } const k = clamp((0.54 - y) / 0.1, 0, 1); return [[h, k], [t, 1 - k]]; };
    if (!fem) g.use(MAT.cloth).loft(x, 0, 0, [[0.24, 0.052, 0.058, -0.008], [0.38, 0.06, 0.068, -0.012], [0.49, 0.06, 0.066, 0], [0.66, 0.073, 0.082, 0.004], [0.82, 0.085, 0.1, 0], [0.93, 0.075, 0.1, 0]], l.pants, undefined, hi ? 10 : 6);
    g.use(MAT.plain).loft(x, 0, 0, [[0.05, 0.043, 0.052, 0], [0.12, 0.042, 0.048, -0.006], [0.24, 0.056, 0.063, -0.01], [0.34, 0.066, 0.072, -0.012]], boot, undefined, hi ? 10 : 6);
    g.bind = only(h); g.loft(x, 0.043, -0.055, [[0, 0.036, 0.04], [0.06, 0.043, 0.043], [0.13, 0.046, 0.036, 0.008], [0.2, 0.038, 0.025, 0.018], [0.225, 0.02, 0.014, 0.022]], boot, { rx: Math.PI / 2 }, hi ? 9 : 6).box(x, 0.012, -0.03, 0.062, 0.024, 0.062, 0x1c1511).box(x, 0.008, 0.09, 0.078, 0.014, 0.14, 0x1c1511);
  }
  return g;
}
function hat(g: Geo, style: NonNullable<Look['hatStyle']>, c: number, hi: boolean) {
  const n = hi ? 16 : 9, band = dk(c, 0.45), Y = 1.775;
  const brim = (rx: number, rz: number, curl: number) => { g.loft(0, 0, 0, [[Y, 0.09, 0.105, -0.006], [Y - 0.006, rx * 0.8, rz * 0.8, -0.006], [Y + curl * 0.3, rx, rz, -0.006], [Y + 0.012 + curl * 0.3, rx, rz, -0.006], [Y + 0.014, rx * 0.78, rz * 0.8, -0.006], [Y + 0.02, 0.09, 0.105, -0.006]], c, { rx: -0.04 }, n); if (curl) for (const s of [-1, 1]) g.ell(s * (rx - 0.012), Y + 0.022, -0.006, 0.01, 0.026, rz * 0.62, c, { rz: -s * 0.55 }, hi ? 8 : 6); };
  const bandAt = (r: number, d: number) => g.loft(0, 0, 0, [[Y + 0.015, r, d, -0.006], [Y + 0.042, r - 0.001, d - 0.001, -0.006]], band, undefined, n);
  switch (style) {
    case 'wide': brim(0.185, 0.21, 0.05); g.loft(0, 0, 0, [[Y, 0.094, 0.112, -0.006], [Y + 0.06, 0.089, 0.108, -0.008], [Y + 0.105, 0.074, 0.098, -0.012], [Y + 0.118, 0.05, 0.08, -0.014], [Y + 0.1, 0.016, 0.055, -0.014]], c, undefined, n); bandAt(0.0965, 0.1145); break;
    case 'flat': brim(0.17, 0.19, 0); g.loft(0, 0, 0, [[Y, 0.094, 0.111, -0.006], [Y + 0.085, 0.088, 0.105, -0.006], [Y + 0.093, 0.08, 0.097, -0.006]], c, undefined, n); bandAt(0.0965, 0.1135); break;
    case 'bowler': brim(0.128, 0.15, 0.02); g.loft(0, 0, 0, [[Y, 0.093, 0.11, -0.006], [Y + 0.05, 0.091, 0.107, -0.006], [Y + 0.088, 0.071, 0.085, -0.006], [Y + 0.106, 0.036, 0.045, -0.006], [Y + 0.11, 0.008, 0.01, -0.006]], c, undefined, n); bandAt(0.0955, 0.1125); break;
    case 'straw': g.use(MAT.straw); brim(0.2, 0.215, 0); g.loft(0, 0, 0, [[Y, 0.094, 0.111, -0.006], [Y + 0.06, 0.087, 0.103, -0.006], [Y + 0.085, 0.06, 0.075, -0.006], [Y + 0.09, 0.02, 0.03, -0.006]], c, undefined, n); g.use(MAT.cloth); g.loft(0, 0, 0, [[Y + 0.015, 0.0965, 0.1135, -0.006], [Y + 0.04, 0.094, 0.11, -0.006]], 0x7a3a2c, undefined, n); break;
    case 'bonnet': g.loft(0, 0, 0, [[1.61, 0.05, 0.03, -0.08], [1.68, 0.1, 0.085, -0.04], [1.75, 0.106, 0.108, -0.025], [1.81, 0.095, 0.105, -0.02], [1.855, 0.05, 0.06, -0.025], [1.865, 0.01, 0.01, -0.025]], c, undefined, n); g.box(0, 1.825, 0.105, 0.17, 0.012, 0.1, c, { rx: 0.22 }); for (const s of [-1, 1]) g.box(s * 0.096, 1.755, 0.085, 0.012, 0.15, 0.1, c, { rz: s * 0.14, rx: 0.12 }); break;
  }
  g.use(MAT.plain);
}

/* ── Tools and weapons (shared geometry) ── */
const shared = new Map<string, THREE.BufferGeometry>();
const once = (k: string, f: (g: Geo) => void) => { let q = shared.get(k); if (!q) { const g = new Geo(); g.use(MAT.plain); f(g); q = g.build(); q.userData['shared'] = true; shared.set(k, q); } return q; };
/** Weapons point along +z with their top along +y. */
export function weaponGeo(id: string): THREE.BufferGeometry {
  return once('w_' + id, (g) => {
    const st = 0x54585e, dkS = 0x34373b, wd = 0x7a4a28, br = 0xb98a4a;
    const revolver = (len: number, fat: number, metal: number, grip: number, trim?: number) => {
      g.cyl(0, 0.018, 0.07 + len / 2, 0.009 * fat, 0.01 * fat, len, metal, { rx: Math.PI / 2 }, 8).box(0, 0.004, 0.05 + len * 0.36, 0.011, 0.012, len * 0.7, metal).cyl(0, 0.008, 0.038, 0.021 * fat, 0.021 * fat, 0.052, trim ?? dkS, { rx: Math.PI / 2 }, 8).box(0, 0.026, 0.02, 0.013, 0.012, 0.1, metal).box(0, -0.018, 0.012, 0.014, 0.024, 0.05, metal).box(0, -0.05, -0.028, 0.026 * fat, 0.085, 0.034, grip, { rx: 0.4 }).box(0, 0.034, -0.026, 0.008, 0.024, 0.012, metal, { rx: -0.5 }).box(0, 0.034, 0.06 + len, 0.004, 0.012, 0.01, trim ?? metal);
      g.box(0, -0.034, 0.03, 0.006, 0.006, 0.046, metal);
    };
    const long = (o: { b: number; n?: number; stock: number; metal: number; tube?: boolean; lever?: boolean; scope?: boolean; trim?: number }) => {
      const L0 = 0.18; for (let i = 0; i < (o.n ?? 1); i++) g.cyl((o.n ?? 1) > 1 ? (i - 0.5) * 0.028 : 0, 0.02, L0 + o.b / 2, 0.0115, 0.013, o.b, o.metal, { rx: Math.PI / 2 }, 8);
      if (o.tube) g.cyl(0, -0.006, L0 + o.b * 0.42, 0.01, 0.01, o.b * 0.82, o.metal, { rx: Math.PI / 2 }, 7).box(0, 0.006, L0 + o.b * 0.8, 0.032, 0.046, 0.016, o.trim ?? o.metal);
      g.box(0, 0.002, 0.1, 0.034, 0.058, 0.2, o.trim ?? o.metal).box(0, -0.008, L0 + o.b * 0.2, 0.034, 0.036, o.b * 0.42, o.stock).box(0, -0.034, -0.1, 0.034, 0.058, 0.24, o.stock, { rx: 0.2 }).box(0, -0.066, -0.27, 0.036, 0.11, 0.16, o.stock, { rx: 0.14 }).box(0, -0.075, -0.352, 0.037, 0.118, 0.012, dkS, { rx: 0.14 });
      if (o.lever) g.box(0, -0.05, 0.06, 0.008, 0.006, 0.13, dkS).box(0, -0.036, 0.122, 0.008, 0.03, 0.006, dkS).box(0, -0.066, -0.01, 0.008, 0.036, 0.006, dkS, { rx: 0.4 }); else g.box(0, -0.04, 0.055, 0.007, 0.006, 0.06, dkS);
      if (o.scope) g.cyl(0, 0.064, 0.14, 0.012, 0.012, 0.34, br, { rx: Math.PI / 2 }, 9).box(0, 0.046, 0.05, 0.01, 0.022, 0.014, dkS).box(0, 0.046, 0.24, 0.01, 0.022, 0.014, dkS);
      g.box(0, 0.038, L0 + o.b - 0.02, 0.005, 0.014, 0.01, br);
    };
    switch (id) {
      case 'trail_warden': revolver(0.1, 0.92, 0x7d8186, 0xd8ccb0); break;
      case 'black_mesa': revolver(0.21, 1.14, 0x26282c, 0x2c1a12, 0xc79a48); break;
      case 'copper_carbine': long({ b: 0.46, stock: 0x8a5530, metal: st, trim: 0xb5743c, lever: true }); break;
      case 'dust_twin': long({ b: 0.5, n: 2, stock: 0x5f3a20, metal: 0x4a4038 }); break;
      case 'iron_creek': long({ b: 0.58, stock: 0x6a3f22, metal: dkS, tube: true, lever: true, trim: 0x6d7176 }); break;
      case 'silver_ridge': long({ b: 0.76, stock: 0x3f2818, metal: 0x8d9298, scope: true, trim: 0xb8bcc0 }); break;
      default: revolver(0.15, 1, st, wd);
    }
  });
}
type Tool = 'hoe' | 'broom' | 'axe' | 'hammer' | 'cup' | 'brush' | 'bucket' | 'rag' | 'pen' | 'spoon';
const TOOL: Partial<Record<Act, Tool>> = { hoe: 'hoe', sweep: 'broom', chop: 'axe', hammer: 'hammer', drink: 'cup', brush: 'brush', feed: 'bucket', counter: 'rag', wash: 'rag', write: 'pen', cook: 'spoon' };
function toolGeo(t: Tool): THREE.BufferGeometry {
  return once('t_' + t, (g) => {
    const W = 0x8f6a42, I = 0x44484c, stick = (a: number) => g.cyl(0, -0.02, -0.18, 0.013, 0.014, 1.35, W, { rx: a }, 7);
    switch (t) {
      case 'hoe': stick(1.15); g.box(0, -0.3, -0.76, 0.15, 0.1, 0.012, I, { rx: 0.35 }); break;
      case 'broom': stick(1.15); g.use(MAT.straw).loft(0, -0.27, -0.72, [[0, 0.03, 0.03], [-0.12, 0.06, 0.04], [-0.26, 0.1, 0.045]], 0xc9a24a, { rx: 1.15 }, 8); break;
      case 'axe': g.cyl(0, -0.2, 0, 0.014, 0.016, 0.78, W, {}, 7).box(0, -0.55, 0.055, 0.022, 0.085, 0.14, I); break;
      case 'hammer': g.cyl(0, -0.06, 0.02, 0.013, 0.013, 0.34, W, { rx: 1.2 }, 7).box(0, -0.0, 0.17, 0.04, 0.09, 0.045, I, { rx: 1.2 }); break;
      case 'cup': g.cyl(0, 0.01, 0.045, 0.036, 0.03, 0.1, 0xb9a27a, { rx: 1.5 }, 9); break;
      case 'brush': g.box(0, -0.02, 0.03, 0.055, 0.12, 0.03, W).box(0, -0.02, 0.055, 0.05, 0.11, 0.022, 0x2c211a); break;
      case 'bucket': g.cyl(0, -0.2, 0, 0.13, 0.1, 0.24, 0x8d6f4c, {}, 10).cyl(0, -0.1, 0, 0.118, 0.118, 0.02, 0xc9a24a, {}, 10).cyl(0, -0.16, 0, 0.131, 0.128, 0.02, I, {}, 10); break;
      case 'rag': g.use(MAT.cloth).box(0, -0.05, 0.02, 0.13, 0.02, 0.1, 0xe8dfc8, { rx: 1.2, rz: 0.2 }); break;
      case 'pen': g.cyl(0, -0.04, 0.03, 0.003, 0.005, 0.15, 0xefe6d2, { rx: 0.9 }, 5); break;
      case 'spoon': g.cyl(0, -0.1, 0.02, 0.008, 0.008, 0.3, W, { rx: 0.4 }, 6).ell(0, -0.24, -0.04, 0.022, 0.03, 0.012, W, {}, 6); break;
    }
  });
}
const crateGeo = () => once('crate', (g) => { g.use(MAT.plank).box(0, 0, 0, 0.44, 0.3, 0.32, 0xa88252).box(0, 0.1, 0, 0.46, 0.05, 0.34, 0x6b4a30).box(0, -0.1, 0, 0.46, 0.05, 0.34, 0x6b4a30); });

export function makeHuman(l: Look): Human {
  const root = new THREE.Group(), bones = rig(root, HP, HPAR), sk = new THREE.Skeleton(bones);
  const near = skin(root, humanGeo(l, true), sk, 1, 1.7), far = skin(root, humanGeo(l, false), sk, 1, 1.7); far.visible = false;
  root.scale.setScalar(l.scale ?? (l.skirt ? 0.94 : 1));
  return { root, bones, near, far, v: new Float32Array(26), from: new Float32Array(26), state: '', blend: 1, skirt: !!l.skirt, toolId: '', seatY: 0 };
}
/** Puts a weapon or a work tool into the right hand; geometry is shared, only the mesh is per person. */
export function hold(h: Human, id: string) {
  if (h.toolId === id) return;
  if (h.tool) { h.tool.removeFromParent(); h.tool = undefined; }
  h.toolId = id;
  if (!id) return;
  const wp = id.startsWith('w_'), m = new THREE.Mesh(wp ? weaponGeo(id.slice(2)) : toolGeo(id as Tool), charMat);
  m.castShadow = true; m.position.set(0, -0.3, 0.018); if (wp) m.rotation.x = Math.PI / 2;
  h.bones[B.faR]!.add(m); h.tool = m;
}
export const toolFor = (a: Act | undefined) => (a && TOOL[a]) || '';
export function load(h: Human, on: boolean) {
  if (on === !!h.crate) return;
  if (h.crate) { h.crate.removeFromParent(); h.crate = undefined; return; }
  h.crate = new THREE.Mesh(crateGeo(), charMat); h.crate.castShadow = true; h.crate.position.set(0, 0.06, 0.36); h.bones[B.chest]!.add(h.crate);
}

/** Values of one body pose; two of them can be blended, which is how every state change is eased. */
const enum J { hy, hz, hx, cx, cy, cz, nx, ny, uL, uLz, uR, uRz, fL, fLz, fR, fRz, tL, tLz, tR, tRz, sL, sR, rx, hr, ry }
export interface Pose {
  speed: number; phase: number; t: number; aim: number; ride: boolean; gait: number; down: number; hurt: number; talk: boolean; act?: Act | undefined; seat: boolean; carry: boolean; surrender: boolean; long: boolean; reload: number; dodge: number; turn: number; tired: boolean;
  /** Mounting progress 0…1 (1 = in the saddle) and the side it happens on. */
  mount?: { k: number; side: number } | undefined;
}
/** Metres covered by a full left-right cycle on foot, so feet do not slide. */
export const strideOf = (v: number) => 0.95 + 0.36 * v;
export const poseState = (p: Pose): string => (p.down > 0 ? 'downed' : p.mount ? 'mount' : p.surrender ? 'surrender' : p.dodge > 0 ? 'dodge' : p.ride ? (p.aim > 0.5 ? 'rideAim' : 'mounted') : p.reload > 0 ? 'reload' : p.aim > 0.5 ? 'aim' : p.carry ? 'carry' : p.speed > 0.15 ? 'move' : p.talk ? 'talk' : p.act ? p.act + (p.seat ? '_seat' : '') : 'idle');
const pulse = (t: number, a: number, b: number) => smooth(a, a + 0.12, t) * (1 - smooth(b - 0.12, b, t));
function target(v: Float32Array, p: Pose, skirt: boolean) {
  v.fill(0);
  const t = p.t, br = Math.sin(t * 1.7) * 0.014, sp = p.speed, run = smooth(2.4, 5.4, sp), amp = clamp(sp / 1.2, 0, 1), s = Math.sin(p.phase), c = Math.cos(p.phase);
  // Locomotion layer: walk → jog → sprint in one continuous blend
  const A = (0.36 + 0.34 * run + 0.06 * clamp(sp - 5, 0, 2)) * amp * (skirt ? 0.7 : 1);
  v[J.tL] = -A * s - 0.12 * run * amp; v[J.tR] = A * s - 0.12 * run * amp;
  v[J.sL] = (0.08 + Math.max(0, c + 0.15) * (0.75 + run * 0.85)) * amp; v[J.sR] = (0.08 + Math.max(0, -c + 0.15) * (0.75 + run * 0.85)) * amp;
  v[J.hy] = -(1 - Math.cos(A * s)) * 0.72 - 0.012 * amp + Math.abs(c) * 0.045 * run * amp; v[J.hr] = 0.1 * s * amp; v[J.cy] = -0.16 * s * amp;
  v[J.cx] = 0.03 * amp + run * 0.17 * amp + br * 0.4 + (p.tired ? 0.1 : 0); v[J.cz] = clamp(p.turn, -1, 1) * -0.12 * amp; v[J.nx] = -run * 0.12 * amp + br; v[J.ny] = Math.sin(t * 0.6) * 0.14 * (1 - amp);
  v[J.uL] = A * 0.85 * s + br; v[J.uR] = -A * 0.85 * s + br; v[J.uLz] = 0.09 + run * 0.05; v[J.uRz] = -v[J.uLz]!; v[J.fL] = -0.2 - run * 1.05 * amp; v[J.fR] = v[J.fL]!;
  if (sp < 0.15) { v[J.hz] = Math.sin(t * 0.33) * 0.008; v[J.cz] = Math.sin(t * 0.33) * 0.018; }
  const both = (u: number, uz: number, f: number, fz = 0) => { v[J.uL] = v[J.uR] = u; v[J.uLz] = uz; v[J.uRz] = -uz; v[J.fL] = v[J.fR] = f; v[J.fLz] = fz; v[J.fRz] = -fz; };
  const R = (u: number, uz: number, f: number, fz = 0) => { v[J.uR] = u; v[J.uRz] = -uz; v[J.fR] = f; v[J.fRz] = -fz; };
  const Lf = (u: number, uz: number, f: number, fz = 0) => { v[J.uL] = u; v[J.uLz] = uz; v[J.fL] = f; v[J.fLz] = fz; };
  const sit = (drop = 0.36) => { v[J.hy] = -drop; v[J.tL] = v[J.tR] = -1.42; v[J.tLz] = 0.13; v[J.tRz] = -0.13; v[J.sL] = 1.42; v[J.sR] = 1.38; both(-0.42, 0.02, -0.75, -0.18); };
  const act = p.talk ? undefined : sp > 0.15 ? undefined : p.act;
  if (p.seat && sp < 0.15) sit();
  switch (act) {
    case 'sit': if (!p.seat) sit(); break;
    case 'rest': if (p.seat) { v[J.nx] = 0.4; v[J.cx] = 0.12; } else { v[J.nx] = 0.2; both(-0.3, -0.05, -0.9, -0.4); } break;
    case 'drink': { const k = pulse((t * 0.13) % 1, 0.1, 0.42); if (!p.seat) { v[J.cx] = 0.12; Lf(-0.55, 0.12, -1.0, -0.2); } R(lerp(-0.6, -1.05, k), 0.02, lerp(-0.95, -2.05, k), -0.12); v[J.nx] = -0.18 * k; break; }
    case 'counter': { const w = Math.sin(t * 2.6); v[J.cx] = 0.16; R(-0.85, 0.12 + w * 0.22, -0.55); Lf(-0.6, 0.12, -0.75); v[J.nx] = 0.14; break; }
    case 'sweep': { const q = Math.sin(t * 2.3); v[J.cx] = 0.2; v[J.cy] = q * 0.25; R(-0.75 + q * 0.18, -0.1, -0.6); Lf(-0.95 + q * 0.18, -0.24, -0.35); v[J.nx] = 0.2; break; }
    case 'hoe': { const u = (t * 0.55) % 1, k = u < 0.45 ? smooth(0, 0.45, u) : 1 - smooth(0.45, 0.62, u); v[J.cx] = 0.5 - k * 0.32; R(-0.72 - k * 0.75, -0.08, -0.55); Lf(-1.0 - k * 0.7, -0.24, -0.3); v[J.tL] = -0.3; v[J.sL] = 0.32; v[J.tR] = 0.12; v[J.hy] = -0.045; v[J.nx] = 0.12; break; }
    case 'chop': { const u = (t * 0.42) % 1, k = u < 0.55 ? smooth(0.1, 0.5, u) : 1 - smooth(0.55, 0.66, u); v[J.cx] = 0.52 - k * 0.68; both(-0.75 - k * 2.0, -0.2, -0.25 - k * 0.7); v[J.tL] = -0.2; v[J.sL] = 0.25; v[J.hy] = -0.03; break; }
    case 'hammer': { const u = (t * 1.25) % 1, k = u < 0.6 ? smooth(0, 0.6, u) : 1 - smooth(0.6, 0.76, u), pause = Math.sin(t * 0.6) > -0.4 ? 1 : 0; v[J.cx] = 0.3; R(-0.75 - k * 0.55 * pause, 0, -0.6 - k * 0.9 * pause); Lf(-0.9, -0.12, -0.5); v[J.nx] = 0.2; break; }
    case 'wash': { const q = Math.sin(t * 5); v[J.cx] = 0.58; both(-0.95, -0.1, -0.35); v[J.fL] = -0.35 + q * 0.2; v[J.fR] = -0.35 - q * 0.2; v[J.nx] = 0.15; v[J.tL] = v[J.tR] = -0.22; v[J.sL] = v[J.sR] = 0.3; v[J.hy] = -0.03; break; }
    case 'write': v[J.cx] = 0.18; Lf(-0.6, 0.02, -0.95, -0.2); R(-0.7 + Math.sin(t * 7) * 0.02, -0.02 + Math.sin(t * 1.1) * 0.05, -0.95 + Math.sin(t * 9) * 0.03, -0.1); v[J.nx] = 0.32; break;
    case 'cook': v[J.cx] = 0.12; R(-0.85 + Math.sin(t * 2.6) * 0.12, Math.cos(t * 2.6) * 0.14, -0.75); Lf(-0.4, 0.2, -1.1, -0.4); v[J.nx] = 0.2; break;
    case 'brush': { const q = Math.sin(t * 2.4); R(-1.25 + q * 0.32, 0.08, -0.35 - q * 0.2); Lf(-1.0, 0.1, -0.3); v[J.cx] = 0.08; v[J.cy] = q * 0.08; break; }
    case 'feed': { const k = pulse((t * 0.3) % 1, 0.15, 0.6); Lf(-0.5 - k * 0.6, 0.15 + k * 0.4, -0.7 + k * 0.4); R(-0.15, 0.12, -0.35); v[J.cx] = 0.12 + k * 0.12; v[J.nx] = 0.18; break; }
    case 'pick': { const k = Math.sin(t * 0.9); R(-2.35 - k * 0.3, 0.1, -0.35); Lf(-2.35 + k * 0.3, 0.1, -0.35); v[J.nx] = -0.35; v[J.cx] = -0.05; break; }
    case 'milk': { const q = Math.sin(t * 6); sit(0.5); v[J.tL] = v[J.tR] = -1.7; v[J.sL] = v[J.sR] = 1.9; v[J.cx] = 0.35; both(-0.85, -0.08, -0.4); v[J.fL] = -0.4 + q * 0.16; v[J.fR] = -0.4 - q * 0.16; break; }
    case 'lean': v[J.cx] = -0.05; v[J.tR] = -0.42; v[J.sR] = 0.85; both(-0.45, -0.06, -1.35, -0.95); v[J.ny] = Math.sin(t * 0.4) * 0.35; break;
    case 'patrol': Lf(0.08, 0.32, -1.0, -0.4); R(0.05, 0.14, -0.25); v[J.ny] = Math.sin(t * 0.5) * 0.5; break;
    case 'chat': { const q = Math.sin(t * 0.37) > -0.1; if (q) R(-0.55 + Math.sin(t * 2.3) * 0.2, 0.06, -1.05 + Math.sin(t * 3.1) * 0.22); else both(-0.42, -0.04, -1.3, -0.8); v[J.nx] = Math.sin(t * 1.6) * 0.06; v[J.ny] = Math.sin(t * 0.7) * 0.12; break; }
    default: break;
  }
  if (p.talk) { R(-0.5 + Math.sin(t * 2.2) * 0.2, 0.05, -1 + Math.sin(t * 2.9) * 0.24); v[J.nx] = Math.sin(t * 1.8) * 0.05; }
  if (p.carry) { both(-0.62, 0.02, -0.98, -0.08); v[J.cx] = -0.04 + run * 0.06; }
  if (p.ride) {
    const g = p.gait, b = Math.sin(p.phase); v[J.hy] = 0.015 + g * 0.05 + Math.max(0, b) * 0.02 * g; v[J.hr] = v[J.cy] = 0; v[J.cx] = 0.02 + g * 0.42 + b * 0.03 * g; v[J.nx] = -g * 0.32;
    v[J.tL] = v[J.tR] = -0.95 - g * 0.16; v[J.tLz] = 0.5; v[J.tRz] = -0.5; v[J.sL] = v[J.sR] = 0.95 + g * 0.3; both(-0.2 - g * 0.5 + b * 0.08 * g, 0.03, -0.95 + g * 0.3, -0.14);
  }
  if (p.aim > 0) {
    if (p.long) { R(-1.02 * p.aim, 0.28, -0.62); Lf(-1.42 * p.aim, -0.38, -0.12); v[J.cy] = -0.22 * p.aim; v[J.ny] = 0.18 * p.aim; v[J.nx] = 0.06; } else { R(-1.5 * p.aim, -0.05, -0.06); if (!p.ride) Lf(-0.1, 0.12, -0.4); v[J.cy] = 0.18 * p.aim; v[J.ny] = -0.14 * p.aim; }
  }
  if (p.reload > 0) { R(-0.75, 0, -1.05); Lf(-0.72, -0.12, -1.15 + Math.sin(t * 12) * 0.16); v[J.nx] = 0.3; }
  if (p.surrender) { both(-2.7, 0.32, -0.5); v[J.nx] = 0.1; }
  if (p.dodge > 0) { const k = Math.sin(clamp(p.dodge, 0, 1) * Math.PI); v[J.cx] = 0.6 * k; v[J.hy] = -0.3 * k; v[J.tL] = v[J.tR] = -1.0 * k; v[J.sL] = v[J.sR] = 1.35 * k; both(-0.9 * k, 0.2, -1.1 * k); }
  if (p.hurt > 0) { v[J.cx]! -= p.hurt * 0.5; v[J.nx]! -= p.hurt * 0.4; v[J.cy]! += p.hurt * 0.35; v[J.hy]! -= p.hurt * 0.06; v[J.sR]! += p.hurt * 0.3; }
  if (p.mount) {
    // Stirrup → push off → swing the far leg over → settle. Dismounting plays the same curve backwards.
    const k = p.mount.k, near = p.mount.side > 0 ? 0 : 1, far = 1 - near, up = smooth(0.35, 0.52, k), push = smooth(0.52, 0.72, k), seat = smooth(0.8, 1, k), sw = smooth(0.56, 0.72, k) * (1 - smooth(0.82, 0.97, k)), sg = near ? -1 : 1;
    both(-1.55 * up + seat * 1.05, 0.05, -0.55 * up - 0.4 * seat); v[J.cx] = 0.28 * push * (1 - seat) + 0.05;
    v[J.tL + near * 2] = -1.5 * up * (1 - push) - 0.95 * seat - 0.1; v[J.sL + near] = 1.5 * up * (1 - push) + 0.95 * seat + 0.05; v[J.tLz + near * 2] = sg * 0.5 * seat;
    v[J.tL + far * 2] = 0.35 * sw - 0.95 * seat; v[J.tLz + far * 2] = -sg * (1.15 * sw + 0.5 * seat); v[J.sL + far] = 0.35 * sw + 0.95 * seat; v[J.hy] = 0; v[J.hr] = v[J.cy] = 0;
  }
  if (p.down > 0) { const d = smooth(0, 1, clamp(p.down * 1.7, 0, 1)), m = Math.sin(d * Math.PI); v.fill(0); v[J.rx] = -1.52 * d; v[J.ry] = 0.13 * d; v[J.hy] = -0.3 * m; v[J.tL] = -0.9 * m - 0.12; v[J.tR] = -0.6 * m; v[J.sL] = 1.4 * m + 0.25; v[J.sR] = 1.1 * m + 0.05; both(-0.3 * m, 0.25 + d * 0.75, -0.3); v[J.nx] = -0.2 * m; v[J.ny] = 0.4 * d; }
}
const tmp = new Float32Array(26);
/** Shorter for reactions, longer for sitting down or standing up. */
const EASE: Record<string, number> = { aim: 0.12, reload: 0.15, dodge: 0.06, downed: 0.08, mount: 0.12, mounted: 0.14, rideAim: 0.12, move: 0.16 };
export function poseHuman(h: Human, p: Pose, dt: number) {
  const st = poseState(p), v = h.v;
  if (st !== h.state) { h.from.set(v); h.blend = h.state ? 0 : 1; const seated = st.endsWith('_seat') || h.state.endsWith('_seat'); h.state = st; h.root.userData['ease'] = seated ? 0.6 : EASE[st] ?? 0.32; }
  h.blend = Math.min(1, h.blend + dt / ((h.root.userData['ease'] as number) || 0.3));
  target(tmp, p, h.skirt);
  const k = h.blend * h.blend * (3 - 2 * h.blend);
  for (let i = 0; i < v.length; i++) v[i] = k >= 1 ? tmp[i]! : lerp(h.from[i]!, tmp[i]!, k);
  const b = h.bones, hp = HP[0]!;
  b[B.hips]!.position.set(v[J.hz]!, hp[1] + v[J.hy]!, 0); b[B.hips]!.rotation.set(v[J.hx]!, v[J.hr]!, 0); b[B.chest]!.rotation.set(v[J.cx]!, v[J.cy]!, v[J.cz]!); b[B.head]!.rotation.set(v[J.nx]!, v[J.ny]!, 0);
  b[B.uaL]!.rotation.set(v[J.uL]!, 0, v[J.uLz]!); b[B.uaR]!.rotation.set(v[J.uR]!, 0, v[J.uRz]!); b[B.faL]!.rotation.set(v[J.fL]!, 0, v[J.fLz]!); b[B.faR]!.rotation.set(v[J.fR]!, 0, v[J.fRz]!);
  b[B.thL]!.rotation.set(v[J.tL]!, 0, v[J.tLz]!); b[B.thR]!.rotation.set(v[J.tR]!, 0, v[J.tRz]!); b[B.shL]!.rotation.x = v[J.sL]!; b[B.shR]!.rotation.x = v[J.sR]!;
  h.root.rotation.x = v[J.rx]!; h.root.position.y += v[J.ry]!;
}

/* ── Four-legged animals ────────────────────────────── */
export interface Quad { root: THREE.Group; body: THREE.Bone; neck: THREE.Bone; head: THREE.Bone; tail: THREE.Bone; up: THREE.Bone[]; lo: THREE.Bone[]; k: number; gait: Gait; blend: number; from: Float32Array; v: Float32Array; by: number; graze: number }
const QPAR = [-1, 0, 1, 0, 0, 0, 0, 0, 4, 5, 6, 7];
/** Order: right fore, left fore, right hind, left hind. The bones are 4…7 (upper) and 8…11 (lower). */
function quad(at: V3[], f: (g: Geo) => void, k: number, h: number, r: number): Quad {
  const root = new THREE.Group(), b = rig(root, at, QPAR), sk = new THREE.Skeleton(b), g = new Geo(); g.use(MAT.plain); f(g); skin(root, g, sk, h, r);
  return { root, body: b[0]!, neck: b[1]!, head: b[2]!, tail: b[3]!, up: b.slice(4, 8), lo: b.slice(8, 12), k, gait: 'idle', blend: 1, from: new Float32Array(13), v: new Float32Array(13), by: at[0]![1], graze: 0 };
}
const joint = (u: number, l: number, y: number): Bind => (_x, q) => { const k = clamp((y + 0.05 - q) / 0.1, 0, 1); return [[l, k], [u, 1 - k]]; };
export interface HorseLook { color: number; mane: number; saddle: boolean; pattern?: 'solid' | 'socks' | 'dapple' | 'paint'; blanket?: number; harness?: boolean }
export function makeHorse(o: HorseLook): Quad {
  const { color, mane } = o, pat = o.pattern ?? 'solid', low = dk(color, 0.45), white = 0xe9e0d0;
  const coat: Col = (x, y, z) => { if (pat === 'dapple') return dk(color, 0.88 + 0.4 * Math.max(0, noise2(x * 9 + 5, (y + z) * 9, 5) - 0.45)); if (pat === 'paint' && noise2(z * 2.3 + (x > 0 ? 7 : 0), y * 2.6, 9) > 0.56) return white; return dk(color, y < 1.02 ? 0.86 : 1.02); };
  const leg: Col = (x, y, z) => (pat === 'socks' && y < 0.42 && (x > 0 || z < 0) ? white : y < 0.55 ? low : dk(color, 0.92));
  return quad([[0, 1.2, 0], [0, 1.32, 0.6], [0, 1.95, 1.02], [0, 1.4, -0.86], [-0.15, 1.08, 0.5], [0.15, 1.08, 0.5], [-0.16, 1.12, -0.58], [0.16, 1.12, -0.58], [-0.15, 0.55, 0.5], [0.15, 0.55, 0.5], [-0.16, 0.6, -0.69], [0.16, 0.6, -0.69]], (g) => {
    g.bind = only(0);
    g.loft(0, 1.2, 0, [[-0.94, 0.05, 0.07, -0.13], [-0.87, 0.17, 0.2, -0.07], [-0.7, 0.265, 0.3, -0.035], [-0.45, 0.28, 0.3, -0.005], [-0.1, 0.285, 0.31, 0.035], [0.22, 0.275, 0.315, 0.02], [0.48, 0.24, 0.32, -0.01], [0.68, 0.17, 0.26, -0.05], [0.79, 0.08, 0.13, -0.08]], coat, { rx: Math.PI / 2 }, 16);
    for (const s of [-1, 1]) g.ell(s * 0.14, 1.14, 0.5, 0.115, 0.24, 0.17, coat, { rx: 0.25 }, 9).ell(s * 0.145, 1.2, -0.6, 0.14, 0.27, 0.23, coat, { rx: -0.2 }, 9);
    // Neck: wide at the shoulder, bending from the withers
    g.bind = (_x, y) => { const k = clamp((y - 1.22) / 0.26, 0, 1); return [[1, k], [0, 1 - k]]; };
    const ax = 0.57, sa = Math.sin(ax), ca = Math.cos(ax), N: Ring[] = [[-0.08, 0.13, 0.27], [0.14, 0.12, 0.225], [0.36, 0.1, 0.175], [0.58, 0.082, 0.132], [0.78, 0.07, 0.108], [0.88, 0.05, 0.07]];
    g.loft(0, 1.26, 0.56, N, coat, { rx: ax }, 12);
    for (let i = 0; i < 9; i++) { const s = 0.06 + i * 0.1, d = 0.215 - i * 0.0145, y = 1.26 + ca * s + sa * d, z = 0.56 + sa * s - ca * d; g.ell(-0.028, y - 0.04, z + 0.015, 0.036, 0.115, 0.075, mane, { rx: 0.5, j: (i % 2) * 0.02 }, 6); }
    // Head: straight nose, round jaw, soft muzzle
    g.bind = only(2); const hx = 2.24, hs = Math.sin(hx), hc = Math.cos(hx), P = (s: number, d: number): [number, number] => [1.985 + hc * s - hs * d, 1.0 + hs * s + hc * d];
    g.loft(0, 1.985, 1.0, [[-0.05, 0.05, 0.06], [0.03, 0.082, 0.11, -0.012], [0.14, 0.086, 0.125, -0.02], [0.27, 0.066, 0.092, -0.004], [0.4, 0.053, 0.067], [0.5, 0.057, 0.064], [0.57, 0.045, 0.047], [0.595, 0.015, 0.018]], (x, y, z) => { const d = (z - 1.0) * hc - (y - 1.985) * hs; const s = (y - 1.985) * hc + (z - 1) * hs; return s > 0.48 ? dk(color, 0.5) : pat !== 'dapple' && Math.abs(x) < 0.022 + (pat === 'paint' ? 0.02 : 0) && Math.abs(d) > 0.045 && z > 1.12 - (y - 1.7) * 0.4 && s > 0.08 ? white : dk(color, 0.96); }, { rx: hx }, 14);
    for (const s of [-1, 1]) {
      const [ey, ez] = P(0.13, -0.045), [ny, nz] = P(0.52, -0.02); g.ell(s * 0.079, ey, ez, 0.014, 0.02, 0.023, 0x120d0a, {}, 7).ell(s * 0.083, ey + 0.021, ez, 0.012, 0.008, 0.028, dk(color, 0.8), {}, 6).ell(s * 0.043, ny, nz, 0.014, 0.015, 0.012, 0x140e0b, {}, 6);
      g.loft(s * 0.05, 2.03, 0.985, [[0, 0.028, 0.02], [0.06, 0.026, 0.013, 0.004], [0.145, 0.004, 0.004, 0.01]], dk(color, 0.95), { rz: -s * 0.18, rx: 0.12 }, 7);
    }
    g.ell(0, 2.03, 1.06, 0.03, 0.03, 0.05, mane, {}, 6).ell(0.004, 1.97, 1.12, 0.026, 0.075, 0.02, mane, { rx: -0.65 }, 6);
    // Legs with a real knee in front and a hock behind
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      g.bind = joint(4 + i, 8 + i, 0.55); g.loft(s * 0.15, 0, 0.5, [[0.12, 0.042, 0.05, 0.005], [0.17, 0.034, 0.04], [0.34, 0.032, 0.04], [0.47, 0.042, 0.047], [0.55, 0.05, 0.055, 0.004], [0.63, 0.046, 0.054], [0.82, 0.064, 0.084], [1.0, 0.08, 0.12]], leg, undefined, 9);
      g.cyl(s * 0.15, 0.055, 0.515, 0.047, 0.064, 0.11, 0x2b221b, { rx: -0.08 }, 9);
      g.bind = joint(6 + i, 10 + i, 0.6); g.loft(s * 0.16, 0, -0.6, [[0.12, 0.042, 0.05, -0.075], [0.17, 0.035, 0.042, -0.085], [0.36, 0.034, 0.045, -0.095], [0.53, 0.042, 0.055, -0.1], [0.61, 0.046, 0.066, -0.1], [0.7, 0.052, 0.07, -0.07], [0.86, 0.078, 0.12, -0.015], [1.02, 0.105, 0.17, 0.01]], leg, undefined, 9);
      g.cyl(s * 0.16, 0.055, -0.665, 0.047, 0.064, 0.11, 0x2b221b, { rx: -0.08 }, 9);
    }
    g.bind = only(3); g.loft(0, 1.4, -0.9, [[0.02, 0.03, 0.03], [-0.12, 0.05, 0.045, -0.025], [-0.4, 0.07, 0.06, -0.045], [-0.66, 0.05, 0.04, -0.03], [-0.82, 0.01, 0.01, -0.02]], mane, undefined, 8);
    if (!o.saddle && !o.harness) return;
    const L = 0x3c2618, tan = 0x74451f;
    g.bind = only(2); { const [y1, z1] = P(0.36, 0), [y2, z2] = P(0.07, 0); g.loft(0, 1.985, 1.0, [[0.345, 0.064, 0.083], [0.372, 0.062, 0.08]], L, { rx: hx }, 12).loft(0, 1.985, 1.0, [[0.045, 0.089, 0.122, -0.013], [0.07, 0.09, 0.125, -0.014]], L, { rx: hx }, 12); for (const s of [-1, 1]) g.box(s * 0.083, (y1 + y2) / 2, (z1 + z2) / 2, 0.008, 0.3, 0.02, L, { rx: hx, rz: 0 }).cyl(s * 0.062, y1 - 0.05, z1 + 0.05, 0.018, 0.018, 0.01, 0xb9b2a0, { rz: Math.PI / 2 }, 8); }
    if (o.harness) { g.bind = only(0); g.loft(0, 1.2, 0, [[0.56, 0.235, 0.33, -0.02], [0.66, 0.2, 0.3, -0.04]], L, { rx: Math.PI / 2 }, 14).loft(0, 1.2, 0, [[-0.02, 0.292, 0.32, 0.034], [0.04, 0.292, 0.322, 0.034]], L, { rx: Math.PI / 2 }, 14); for (const s of [-1, 1]) g.box(s * 0.29, 1.12, -0.5, 0.02, 0.045, 2.3, L); return; }
    g.bind = (_x, _y, z) => { const k = clamp((z - 0.35) / 0.3, 0, 1); return [[1, k], [0, 1 - k]]; };
    for (const s of [-1, 1]) g.box(s * 0.13, 1.6, 0.72, 0.01, 0.018, 1.0, L, { rx: 0.05, ry: -s * 0.09 });
    g.bind = only(0);
    g.use(MAT.cloth).loft(0, 1.36, 0, [[-0.36, 0.293, 0.182], [-0.34, 0.3, 0.19], [0.3, 0.292, 0.196], [0.32, 0.285, 0.188]], (x, y) => (Math.abs(((x * 0 + y) * 14) % 1) < 0.18 ? 0xd7b06d : o.blanket ?? 0x8c3f2c), { rx: Math.PI / 2 }, 16).use(MAT.plain);
    g.loft(0, 1.545, 0, [[-0.27, 0.16, 0.045, -0.04], [-0.2, 0.185, 0.045, -0.01], [0, 0.165, 0.04, 0], [0.16, 0.14, 0.05, -0.012], [0.22, 0.1, 0.04, -0.02]], tan, { rx: Math.PI / 2 }, 14).loft(0, 1.6, -0.25, [[0, 0.16, 0.022], [0.06, 0.145, 0.018, -0.016], [0.085, 0.09, 0.012, -0.022]], tan, undefined, 12).cyl(0, 1.64, 0.2, 0.016, 0.022, 0.09, L, {}, 8).ell(0, 1.69, 0.2, 0.032, 0.014, 0.032, L, {}, 8);
    g.loft(0, 1.2, 0, [[0.1, 0.29, 0.322, 0.02], [0.16, 0.288, 0.323, 0.02]], L, { rx: Math.PI / 2 }, 14);
    for (const s of [-1, 1]) {
      g.box(s * 0.265, 1.34, 0.02, 0.022, 0.34, 0.26, tan, { rz: s * 0.22 }).box(s * 0.325, 1.06, 0.06, 0.016, 0.42, 0.045, L, { rz: s * 0.04 }).box(s * 0.335, 0.83, 0.06, 0.085, 0.016, 0.1, 0x6a5a48).box(s * 0.295, 0.88, 0.06, 0.012, 0.11, 0.05, 0x6a5a48).box(s * 0.375, 0.88, 0.06, 0.012, 0.11, 0.05, 0x6a5a48);
      g.box(s * 0.325, 1.26, -0.42, 0.1, 0.27, 0.27, 0x6a4226, { rz: s * 0.1 }).box(s * 0.372, 1.35, -0.42, 0.02, 0.12, 0.28, 0x54331c, { rz: s * 0.1 }).box(s * 0.385, 1.27, -0.42, 0.01, 0.03, 0.03, 0xc7a04e);
    }
    g.use(MAT.cloth).cyl(0, 1.6, -0.42, 0.085, 0.085, 0.52, 0x5c7d82, { rz: Math.PI / 2 }, 10).use(MAT.plain); for (const s of [-0.15, 0.15]) g.cyl(s, 1.6, -0.42, 0.09, 0.09, 0.022, L, { rz: Math.PI / 2 }, 10);
  }, 1, 1.2, 1.9);
}
export function makeDeer(): Quad {
  const h = makeHorse({ color: 0x9a6b42, mane: 0x8a5d38, saddle: false }), g = new Geo(); g.use(MAT.plain); g.bind = only(0);
  for (const s of [-1, 1]) g.cyl(s * 0.12, 0.3, -0.02, 0.012, 0.022, 0.42, 0xd8c8a0, { rz: -s * 0.45 }, 5).cyl(s * 0.24, 0.5, 0.04, 0.008, 0.014, 0.24, 0xd8c8a0, { rx: 0.6 }, 5).cyl(s * 0.17, 0.38, 0.06, 0.008, 0.014, 0.2, 0xd8c8a0, { rx: 0.9 }, 5);
  const m = new THREE.Mesh(g.build(), charMat); m.castShadow = true; h.head.add(m);
  h.tail.scale.set(0.8, 0.3, 0.8); h.root.scale.set(0.62, 0.74, 0.66); h.k = 0.7;
  return h;
}
export function makeCow(seed: number): Quad {
  const base = [0x6b3f28, 0x2e2622, 0xa8693c, 0xe6dcc8][Math.floor(hash2(seed, 1, 1) * 4)]!, spot = base === 0xe6dcc8 ? 0x5a3828 : 0xe8dfcf, coat: Col = (x, y, z) => (noise2(z * 1.7 + seed * 3 + (x > 0 ? 5 : 0), y * 1.9, 4) > 0.6 ? spot : base);
  return quad([[0, 1, 0], [0, 1.15, 0.66], [0, 1.2, 0.98], [0, 1.22, -0.88], [-0.19, 0.85, 0.52], [0.19, 0.85, 0.52], [-0.2, 0.9, -0.6], [0.2, 0.9, -0.6], [-0.19, 0.42, 0.52], [0.19, 0.42, 0.52], [-0.2, 0.46, -0.66], [0.2, 0.46, -0.66]], (g) => {
    g.bind = only(0); g.loft(0, 1, 0, [[-0.92, 0.1, 0.12, -0.12], [-0.84, 0.25, 0.27, -0.03], [-0.55, 0.31, 0.33, 0], [-0.1, 0.35, 0.36, 0.05], [0.3, 0.31, 0.36, 0.03], [0.6, 0.23, 0.32, 0], [0.76, 0.14, 0.22, -0.05]], coat, { rx: Math.PI / 2 }, 14).ell(0, 0.66, -0.42, 0.14, 0.1, 0.16, 0xd9a894, {}, 8);
    g.bind = (_x, _y, z) => { const k = clamp((z - 0.6) / 0.2, 0, 1); return [[1, k], [0, 1 - k]]; }; g.loft(0, 1.08, 0.55, [[0, 0.16, 0.26], [0.25, 0.13, 0.2, -0.02], [0.48, 0.1, 0.14, -0.05]], coat, { rx: 1.3 }, 10);
    g.bind = only(2); g.loft(0, 1.27, 0.95, [[0, 0.09, 0.09], [0.08, 0.115, 0.13], [0.25, 0.09, 0.11], [0.42, 0.07, 0.08], [0.5, 0.075, 0.07], [0.54, 0.04, 0.04]], (x, y) => (y < 0.99 ? 0xd9a894 : Math.abs(x) < 0.04 ? spot : base), { rx: 2.25 }, 12);
    for (const s of [-1, 1]) g.ell(s * 0.1, 1.2, 1.06, 0.015, 0.02, 0.022, 0x120d0a, {}, 6).ell(s * 0.17, 1.26, 0.95, 0.09, 0.022, 0.045, base, { rz: s * 0.2 }, 7).cyl(s * 0.13, 1.37, 0.96, 0.02, 0.024, 0.12, 0xd8ccb0, { rz: -s * 1.1 }, 6).cyl(s * 0.2, 1.43, 0.97, 0.005, 0.02, 0.13, 0xe6dcc4, { rz: -s * 0.3 }, 6);
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; g.bind = joint(4 + i, 8 + i, 0.42); g.loft(s * 0.19, 0, 0.52, [[0.1, 0.05, 0.055], [0.3, 0.04, 0.045], [0.42, 0.055, 0.06], [0.6, 0.07, 0.09], [0.85, 0.09, 0.13]], coat, undefined, 8).cyl(s * 0.19, 0.05, 0.53, 0.05, 0.062, 0.1, 0x2b221b, {}, 8); g.bind = joint(6 + i, 10 + i, 0.46); g.loft(s * 0.2, 0, -0.6, [[0.1, 0.05, 0.055, -0.06], [0.32, 0.042, 0.05, -0.08], [0.46, 0.055, 0.07, -0.08], [0.66, 0.09, 0.13, -0.02], [0.92, 0.12, 0.18, 0]], coat, undefined, 8).cyl(s * 0.2, 0.05, -0.65, 0.05, 0.062, 0.1, 0x2b221b, {}, 8); }
    g.bind = only(3); g.loft(0, 1.24, -0.92, [[0, 0.025, 0.025], [-0.5, 0.014, 0.014, -0.03], [-0.6, 0.045, 0.045, -0.03], [-0.74, 0.01, 0.01, -0.03]], dk(base, 0.8), undefined, 6);
  }, 0.72, 0.95, 1.7);
}
export function makeSheep(): Quad {
  const wool = 0xe2d8c2, face = 0x3a312b;
  return quad([[0, 0.6, 0], [0, 0.72, 0.36], [0, 0.78, 0.5], [0, 0.7, -0.46], [-0.12, 0.45, 0.25], [0.12, 0.45, 0.25], [-0.12, 0.45, -0.28], [0.12, 0.45, -0.28], [-0.12, 0.23, 0.25], [0.12, 0.23, 0.25], [-0.12, 0.23, -0.28], [0.12, 0.23, -0.28]], (g) => {
    g.bind = only(0); g.use(MAT.straw).loft(0, 0.62, 0, [[-0.5, 0.1, 0.12, -0.04], [-0.42, 0.21, 0.23], [-0.1, 0.255, 0.27], [0.2, 0.24, 0.25], [0.38, 0.15, 0.17, -0.05]], wool, { rx: Math.PI / 2 }, 12); for (let i = 0; i < 16; i++) g.ell((hash2(i, 1, 4) - 0.5) * 0.36, 0.72 + hash2(i, 2, 4) * 0.12, (hash2(i, 3, 4) - 0.5) * 0.7, 0.1, 0.08, 0.1, wool, { j: hash2(i, 4, 4) * 0.05 - 0.02 }, 6);
    g.use(MAT.plain); g.bind = only(2); g.loft(0, 0.86, 0.42, [[0, 0.06, 0.07], [0.1, 0.07, 0.08], [0.25, 0.045, 0.05], [0.31, 0.02, 0.025]], face, { rx: 2 }, 9).use(MAT.straw).ell(0, 0.88, 0.42, 0.08, 0.07, 0.08, wool, {}, 7).use(MAT.plain); for (const s of [-1, 1]) g.ell(s * 0.1, 0.83, 0.46, 0.055, 0.015, 0.028, face, { rz: -s * 0.3 }, 6);
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, z = i < 2 ? 0.25 : -0.28; g.bind = joint(4 + i, 8 + i, 0.23); g.loft(s * 0.12, 0, z, [[0.0, 0.028, 0.032], [0.23, 0.026, 0.03], [0.5, 0.045, 0.05]], face, undefined, 6); }
    g.bind = only(3); g.ell(0, 0.66, -0.5, 0.05, 0.08, 0.04, wool, {}, 6);
  }, 0.45, 0.6, 0.9);
}
export function makeHen(seed: number): THREE.Group {
  const r = new THREE.Group(), g = new Geo(), c = [0x9a4a28, 0xe8dcc4, 0x3a2c26, 0xb97a3c][Math.floor(hash2(seed, 5, 2) * 4)]!; g.use(MAT.straw);
  g.ell(0, 0.2, 0, 0.09, 0.09, 0.13, c, {}, 9).loft(0, 0.22, 0.07, [[0, 0.06, 0.06], [0.1, 0.035, 0.035], [0.16, 0.032, 0.034], [0.19, 0.012, 0.014]], c, { rx: 0.35 }, 8).box(0, 0.29, -0.13, 0.02, 0.15, 0.11, dk(c, 0.7), { rx: -0.5 }); for (const s of [-1, 1]) g.ell(s * 0.08, 0.21, -0.02, 0.022, 0.055, 0.1, dk(c, 0.85), {}, 7);
  g.use(MAT.plain).box(0, 0.425, 0.125, 0.01, 0.04, 0.05, 0xc23a2a).cyl(0, 0.38, 0.185, 0.002, 0.012, 0.045, 0xd9a03c, { rx: 1.5 }, 5).box(0, 0.35, 0.165, 0.012, 0.035, 0.016, 0xc23a2a); for (const s of [-1, 1]) g.cyl(s * 0.035, 0.06, 0.01, 0.007, 0.007, 0.13, 0xd9a03c, {}, 5).box(s * 0.035, 0.005, 0.025, 0.035, 0.008, 0.05, 0xd9a03c);
  const m = new THREE.Mesh(g.build(), charMat); m.castShadow = true; r.add(m); return r;
}
export function makeRabbit(): THREE.Group {
  const r = new THREE.Group(), c = 0xa08a6a, g = new Geo(); g.use(MAT.plain);
  g.ell(0, 0.16, -0.03, 0.09, 0.11, 0.16, c).ell(0, 0.26, 0.13, 0.06, 0.065, 0.08, c).ell(-0.03, 0.37, 0.1, 0.014, 0.08, 0.02, c, { rx: -0.2 }, 6).ell(0.03, 0.37, 0.1, 0.014, 0.08, 0.02, c, { rx: -0.2 }, 6).ell(0, 0.17, -0.19, 0.04, 0.04, 0.04, 0xf0e8d8);
  const m = new THREE.Mesh(g.build(), charMat); m.castShadow = true; r.add(m); return r;
}
/** Farm cart that follows behind its horse. */
export function makeCart(): { root: THREE.Group; wheels: THREE.Group[] } {
  const root = new THREE.Group(), g = new Geo(), W = 0x94704a, D = 0x553823;
  g.bx(0, 0.72, 0, 1.15, 0.08, 1.9, W).bx(-0.58, 0.8, 0, 0.05, 0.34, 1.9, W).bx(0.58, 0.8, 0, 0.05, 0.34, 1.9, W).bx(0, 0.8, -0.95, 1.15, 0.34, 0.05, W).bx(0, 0.98, 0.72, 1.1, 0.06, 0.36, D).box(0, 0.6, 0, 1.3, 0.08, 0.08, D);
  for (const s of [-1, 1]) g.box(s * 0.45, 0.86, 2.0, 0.06, 0.06, 2.6, D, { rx: -0.06 });
  g.use(MAT.straw).bx(0, 0.8, -0.35, 1, 0.42, 1, 0xc9a24a).use(MAT.plank).bx(0.2, 1.2, -0.4, 0.45, 0.32, 0.4, 0x9a7446, { ry: 0.3 });
  const body = new THREE.Mesh(g.build(), charMat); body.castShadow = true; root.add(body);
  const wheels = [-1, 1].map((s) => { const w = new THREE.Group(), q = new Geo(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; q.box(0, Math.cos(a) * 0.54, Math.sin(a) * 0.54, 0.07, 0.07, 0.3, D, { rx: a }); if (i % 2) q.box(0, Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.045, 0.5, 0.045, W, { rx: a }); } q.cyl(0, 0, 0, 0.09, 0.09, 0.16, D, { rz: Math.PI / 2 }, 8); const m = new THREE.Mesh(q.build(), charMat); m.castShadow = true; w.add(m); w.position.set(s * 0.72, 0.58, 0); root.add(w); return w; });
  return { root, wheels };
}

/**
 * Footfalls inside one stride (0…1) for right fore, left fore, right hind, left hind. The same table drives
 * the legs and the hoof sounds: a four-beat walk, a two-beat trot, a three-beat canter, a four-beat gallop.
 */
export const BEATS: Record<Gait, [number, number, number, number]> = { idle: [0, 0, 0, 0], walk: [0.75, 0.25, 0.5, 0], trot: [0, 0.5, 0.5, 0], canter: [0.62, 0.33, 0.33, 0], gallop: [0.66, 0.5, 0.14, 0] };
const DUTY: Record<Gait, number> = { idle: 1, walk: 0.62, trot: 0.46, canter: 0.36, gallop: 0.27 }, SWING: Record<Gait, number> = { idle: 0, walk: 0.3, trot: 0.4, canter: 0.5, gallop: 0.66 };
export interface QuadPose { speed: number; phase: number; t: number; graze: number; pitch?: number; look?: number }
/** `phase` counts strides. */
export function poseHorse(h: Quad, p: QuadPose, dt: number) {
  const gait = gaitFor(p.speed / h.k), v = h.v;
  if (gait !== h.gait) { h.from.set(v); h.gait = gait; h.blend = 0; }
  h.blend = Math.min(1, h.blend + dt / 0.28);
  const k = h.blend, u = p.phase - Math.floor(p.phase), d = DUTY[gait], A = SWING[gait], T = BEATS[gait], w = u * TAU, rest = gait === 'idle';
  const now = tmp;
  for (let i = 0; i < 4; i++) {
    let q = u - T[i]!; if (q < 0) q += 1;
    const fore = i < 2; let up = 0, lo = 0;
    if (!rest) {
      if (q < d) { const s = q / d; up = lerp(-A, A, s); lo = 0.05 * Math.sin(s * Math.PI); }
      else { const s = (q - d) / (1 - d), e = s * s * (3 - 2 * s), f = Math.sin(Math.min(1, s * 1.15) * Math.PI); up = lerp(A, -A, e) - f * (fore ? 0.22 : 0.34) * (0.5 + A); lo = f * (fore ? 1.0 : 0.78) * (0.55 + A * 1.3); }
    } else if (!fore) { const c = Math.sin(p.t * 0.19) > 0.3 === (i === 2) ? 1 : 0; up = -0.1 * c; lo = 0.26 * c; }
    now[i * 2] = up; now[i * 2 + 1] = lo;
  }
  const g = gait === 'gallop' ? 1 : gait === 'canter' ? 0.65 : 0;
  now[8] = gait === 'trot' ? Math.abs(Math.sin(w)) * 0.055 - 0.02 : gait === 'walk' ? Math.cos(w * 2) * 0.012 : Math.sin(w - 1.2) * 0.06 * g - 0.02;
  now[9] = Math.sin(w + 0.7) * 0.075 * g;
  now[10] = g * 0.3 + (gait === 'walk' ? Math.sin(w * 2) * 0.05 : g ? Math.sin(w + 0.4) * 0.12 : 0) + (gait === 'trot' ? -0.06 : 0) + (rest ? Math.sin(p.t * 0.7) * 0.05 : 0);
  now[11] = 0.1 + (rest ? 0 : 0.15) + g * 0.75; now[12] = Math.sin(p.t * 1.9) * (rest ? 0.2 : 0.09);
  for (let i = 0; i < 13; i++) v[i] = k >= 1 ? now[i]! : lerp(h.from[i]!, now[i]!, k);
  h.graze += ((rest ? p.graze : 0) - h.graze) * Math.min(1, dt * 2.2);
  const gz = h.graze;
  for (let i = 0; i < 4; i++) { h.up[i]!.rotation.x = v[i * 2]!; h.lo[i]!.rotation.x = v[i * 2 + 1]!; }
  h.body.position.y = h.by + v[8]!; h.body.rotation.x = -v[9]!;
  h.neck.rotation.x = v[10]! + gz * 1.45; h.neck.rotation.y = Math.sin(p.t * 0.43) * 0.16 * (rest ? 1 - gz : 0) + (p.look ?? 0);
  h.head.rotation.x = -v[10]! * 0.7 - gz * 0.75 + (gz > 0.6 ? Math.sin(p.t * 5) * 0.03 : 0);
  h.tail.rotation.set(v[11]!, 0, v[12]!);
}
export { STRIDE };
