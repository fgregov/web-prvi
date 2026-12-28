import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { hash2, noise2 } from '../core/rng';
import { gaitFor, STRIDE, type Gait } from '../systems/Sim';
import { Geo, MAT, surfaceMaterial, type Bind, type Col, type Ring } from './geo';
import { COW, HORSE, animalMaterial, beast, ear, mane, place } from './animals';
import { Mesh } from './people';

/** Shared by people, animals and small objects. */
export const charMat = surfaceMaterial();
export const dk = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();
const TAU = Math.PI * 2, tmp = new Float32Array(26);
type V3 = [number, number, number];

/** Bones are placed at their bind position in model space; every vertex is weighted to one or more of them. */
export function rig(root: THREE.Object3D, at: V3[], parent: number[]): THREE.Bone[] {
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
export type Tool = 'hoe' | 'broom' | 'axe' | 'hammer' | 'cup' | 'brush' | 'bucket' | 'rag' | 'pen' | 'spoon';
export function toolGeo(t: Tool): THREE.BufferGeometry {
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
export const crateGeo = () => once('crate', (g) => { g.use(MAT.plank).box(0, 0, 0, 0.44, 0.3, 0.32, 0xa88252).box(0, 0.1, 0, 0.46, 0.05, 0.34, 0x6b4a30).box(0, -0.1, 0, 0.46, 0.05, 0.34, 0x6b4a30); });

export const trayGeo = () => once('tray', (g) => { g.use(MAT.plank).cyl(0, 0, 0, 0.19, 0.17, 0.02, 0x6b4630, {}, 16).use(MAT.plain); for (const [x, z, q] of [[-0.07, 0.03, 0xc9a35a], [0.08, 0.06, 0x8a5a2c], [0.02, -0.08, 0xd8d2c0]] as const) g.cyl(x, 0.07, z, 0.034, 0.028, 0.11, q, {}, 9); });
const only = (b: number): Bind => () => [[b, 1]];
/* ── Four-legged animals ────────────────────────────── */
export interface Quad { root: THREE.Group; body: THREE.Bone; neck: THREE.Bone; head: THREE.Bone; tail: THREE.Bone; up: THREE.Bone[]; lo: THREE.Bone[]; k: number; gait: Gait; blend: number; from: Float32Array; v: Float32Array; by: number; graze: number }
const QPAR = [-1, 0, 1, 0, 0, 0, 0, 0, 4, 5, 6, 7];
/** Order: right fore, left fore, right hind, left hind. The bones are 4…7 (upper) and 8…11 (lower). */
function photo(at: V3[], f: (g: Geo, m: Mesh) => void, mat: THREE.Material, k: number, h: number, r: number): Quad {
  const root = new THREE.Group(), b = rig(root, at, QPAR), sk = new THREE.Skeleton(b), g = new Geo(), q = new Mesh(); g.use(MAT.plain); f(g, q);
  const geo = q.build(g); geo.clearGroups(); const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h, 0), r); root.add(m); m.bind(sk, new THREE.Matrix4());
  return { root, body: b[0]!, neck: b[1]!, head: b[2]!, tail: b[3]!, up: b.slice(4, 8), lo: b.slice(8, 12), k, gait: 'idle', blend: 1, from: new Float32Array(13), v: new Float32Array(13), by: at[0]![1], graze: 0 };
}
function quad(at: V3[], f: (g: Geo) => void, k: number, h: number, r: number): Quad {
  const root = new THREE.Group(), b = rig(root, at, QPAR), sk = new THREE.Skeleton(b), g = new Geo(); g.use(MAT.plain); f(g); skin(root, g, sk, h, r);
  return { root, body: b[0]!, neck: b[1]!, head: b[2]!, tail: b[3]!, up: b.slice(4, 8), lo: b.slice(8, 12), k, gait: 'idle', blend: 1, from: new Float32Array(13), v: new Float32Array(13), by: at[0]![1], graze: 0 };
}
const joint = (u: number, l: number, y: number): Bind => (_x, q) => { const k = clamp((y + 0.05 - q) / 0.1, 0, 1); return [[l, k], [u, 1 - k]]; };
export interface HorseLook { color: number; mane: number; saddle: boolean; pattern?: 'solid' | 'socks' | 'dapple' | 'paint'; blanket?: number; harness?: boolean }
export function makeHorse(o: HorseLook): Quad {
  const { color } = o, seed = color % 97;
  return photo([[0, 1.2, 0], [0, 1.32, 0.56], [0, 1.88, 1.17], [0, 1.42, -0.88], [-0.142, 1.05, 0.5], [0.142, 1.05, 0.5], [-0.158, 1.12, -0.66], [0.158, 1.12, -0.66], [-0.142, 0.55, 0.51], [0.142, 0.55, 0.51], [-0.158, 0.63, -0.83], [0.158, 0.63, -0.83]], (g, m) => {
    beast(m, HORSE, 0.56, 1.88); mane(m, HORSE, -1, (i, j) => hash2(i + seed, j, 8));
    for (const s of [-1, 1]) { ear(m, 0, [s * 0.052, 1.925, 1.205], [s * 0.28, 1, 0.12], 0.155, 0.036, s); const [ez, ey] = place(HORSE, 440, 85); g.bind = only(2); g.ell(s * 0.0865, ey, ez, 0.013, 0.02, 0.023, 0x0c0806, {}, 9); }
    const hx = 2.24, P = (px: number, py: number) => place(HORSE, px, py);
    if (!o.saddle && !o.harness) return;
    const L = 0x3c2618, tan = 0x74451f;
    // Bridle: straps wrapped around the measured sections of the head
    g.bind = only(2); { const band = (q: number, w: number) => { const S = HORSE.torso, a = S[Math.floor(q)]!, c = S[Math.floor(q) + 1]!, f = q % 1, [tz, ty] = P(lerp(a[0], c[0], f), lerp(a[1], c[1], f)), [bz, by] = P(lerp(a[2], c[2], f), lerp(a[3], c[3], f)), hw = lerp(a[4], c[4], f) + 0.005, hl = Math.hypot(ty - by, tz - bz) / 2 + 0.005, an = Math.atan2(tz - bz, ty - by); g.loft(0, (ty + by) / 2, (tz + bz) / 2, [[-w, hw, hl], [w, hw, hl]], L, { rx: an + Math.PI / 2 }, 16); };
      band(20.6, 0.01); band(17.7, 0.011); const [z1, y1] = P(418, 118), [z2, y2] = P(466, 62); for (const s of [-1, 1]) { g.box(s * 0.088, (y1 + y2) / 2, (z1 + z2) / 2, 0.008, Math.hypot(y2 - y1, z2 - z1), 0.02, L, { rx: Math.atan2(z2 - z1, y2 - y1), ry: 0, rz: -s * 0.12 }); const [rz, ry] = P(408, 158); g.cyl(s * 0.064, ry, rz, 0.02, 0.02, 0.01, 0xb9b2a0, { rz: Math.PI / 2 }, 10); } } void hx;
    if (o.harness) { g.bind = only(0); g.loft(0, 1.2, 0, [[0.56, 0.235, 0.33, -0.02], [0.66, 0.2, 0.3, -0.04]], L, { rx: Math.PI / 2 }, 14).loft(0, 1.2, 0, [[-0.02, 0.292, 0.32, 0.034], [0.04, 0.292, 0.322, 0.034]], L, { rx: Math.PI / 2 }, 14); for (const s of [-1, 1]) g.box(s * 0.29, 1.12, -0.5, 0.02, 0.045, 2.3, L); return; }
    // Reins run from the bit along the neck to the pommel
    g.bind = (_x, _y, z) => (z > 1.1 ? [[2, 1]] : z > 0.75 ? [[1, 1]] : [[1, clamp((z - 0.2) / 0.55, 0, 1)], [0, 1 - clamp((z - 0.2) / 0.55, 0, 1)]]);
    for (const s of [-1, 1]) { const q: V3[] = [[408, 158, 0.07], [450, 150, 0.105], [520, 128, 0.112], [580, 122, 0.142], [650, 128, 0.215], [710, 128, 0.17], [742, 122, 0.05]].map(([px, py, w]) => { const [z, y] = P(px!, py!); return [s * w!, y, z] as V3; }); for (let i = 0; i < q.length - 1; i++) { const a = new THREE.Vector3(...q[i]!), c = new THREE.Vector3(...q[i + 1]!), b = new THREE.BoxGeometry(0.007, 0.019, a.distanceTo(c) + 0.01), e = new THREE.Object3D(); e.position.copy(a).lerp(c, 0.5); e.lookAt(c); e.updateMatrix(); b.applyMatrix4(e.matrix); g.raw(b, 0, 0, 0, L); } }
    g.bind = only(0);
    g.use(MAT.cloth).loft(0, 1.36, 0, [[-0.36, 0.293, 0.182], [-0.34, 0.3, 0.19], [0.3, 0.292, 0.196], [0.32, 0.285, 0.188]], o.blanket ?? 0x8c3f2c, { rx: Math.PI / 2 }, 20); for (const z of [-0.345, -0.3, 0.27, 0.305]) g.loft(0, 1.36, 0, [[z - 0.008, 0.302, 0.193, z > 0 ? 0.002 : 0], [z + 0.008, 0.302, 0.193, z > 0 ? 0.002 : 0]], 0xd7b06d, { rx: Math.PI / 2 }, 20); g.use(MAT.leather); g.tile = 2.5; g.loft(0, 1.4, 0, [[-0.27, 0.3, 0.15, -0.004], [-0.25, 0.309, 0.158], [0.16, 0.303, 0.162], [0.2, 0.292, 0.152]], dk(tan, 0.85), { rx: Math.PI / 2 }, 20);
    g.loft(0, 1.545, 0, [[-0.27, 0.16, 0.045, -0.04], [-0.2, 0.185, 0.045, -0.01], [0, 0.165, 0.04, 0], [0.16, 0.14, 0.05, -0.012], [0.22, 0.1, 0.04, -0.02]], tan, { rx: Math.PI / 2 }, 14).loft(0, 1.6, -0.25, [[0, 0.16, 0.022], [0.06, 0.145, 0.018, -0.016], [0.085, 0.09, 0.012, -0.022]], tan, undefined, 12).cyl(0, 1.64, 0.2, 0.016, 0.022, 0.09, L, {}, 8).ell(0, 1.69, 0.2, 0.032, 0.014, 0.032, L, {}, 8);
    g.loft(0, 1.2, 0, [[0.1, 0.29, 0.322, 0.02], [0.16, 0.288, 0.323, 0.02]], L, { rx: Math.PI / 2 }, 14);
    for (const s of [-1, 1]) {
      g.loft(s * 0.3, 1.32, 0.03, [[0, 0.012, 0.1], [-0.2, 0.012, 0.085, 0.01, s * 0.022], [-0.36, 0.01, 0.05, 0.02, s * 0.028]], tan, undefined, 8).box(s * 0.33, 0.93, 0.06, 0.012, 0.16, 0.04, L).box(s * 0.335, 0.83, 0.06, 0.085, 0.016, 0.1, 0x6a5a48).box(s * 0.295, 0.88, 0.06, 0.012, 0.11, 0.05, 0x6a5a48).box(s * 0.375, 0.88, 0.06, 0.012, 0.11, 0.05, 0x6a5a48);
      g.box(s * 0.325, 1.26, -0.42, 0.1, 0.27, 0.27, 0x6a4226, { rz: s * 0.1 }).box(s * 0.372, 1.35, -0.42, 0.02, 0.12, 0.28, 0x54331c, { rz: s * 0.1 }).box(s * 0.385, 1.27, -0.42, 0.01, 0.03, 0.03, 0xc7a04e);
    }
    g.use(MAT.cloth).cyl(0, 1.6, -0.42, 0.085, 0.085, 0.52, 0x5c7d82, { rz: Math.PI / 2 }, 10).use(MAT.plain); for (const s of [-0.15, 0.15]) g.cyl(s, 1.6, -0.42, 0.09, 0.09, 0.022, L, { rz: Math.PI / 2 }, 10);
  }, animalMaterial(color, o.mane, o.pattern ?? 'solid', seed), 1, 1.2, 1.9);
}
export function makeDeer(): Quad {
  const h = makeHorse({ color: 0x9a6b42, mane: 0x8a5d38, saddle: false }), g = new Geo(); g.use(MAT.plain); g.bind = only(0);
  for (const s of [-1, 1]) g.cyl(s * 0.12, 0.3, -0.02, 0.012, 0.022, 0.42, 0xd8c8a0, { rz: -s * 0.45 }, 5).cyl(s * 0.24, 0.5, 0.04, 0.008, 0.014, 0.24, 0xd8c8a0, { rx: 0.6 }, 5).cyl(s * 0.17, 0.38, 0.06, 0.008, 0.014, 0.2, 0xd8c8a0, { rx: 0.9 }, 5);
  const m = new THREE.Mesh(g.build(), charMat); m.castShadow = true; h.head.add(m);
  h.tail.scale.set(0.8, 0.3, 0.8); h.root.scale.set(0.62, 0.74, 0.66); h.k = 0.7;
  return h;
}
export function makeCow(seed: number): Quad {
  const base = [0x5e2c18, 0x5e2c18, 0x7a4526, 0x2a201c, 0x8a5a34][Math.floor(hash2(seed, 1, 1) * 5)]!, h = 0.72;
  return photo([[0, 1, 0], [0, 1.1, 0.72], [0, 1.2, 1.1], [0, 1.24, -0.83], [-0.19, 0.85, 0.57], [0.19, 0.85, 0.57], [-0.2, 0.86, -0.62], [0.2, 0.86, -0.62], [-0.19, 0.33, 0.57], [0.19, 0.33, 0.57], [-0.2, 0.42, -0.72], [0.2, 0.42, -0.72]], (g, m) => {
    beast(m, COW, 0.72, 1.2); for (const s of [-1, 1]) {
      ear(m, 1, [s * 0.1, 1.33, 1.14], [s * 1, -0.02, -0.1], 0.17, 0.055, s); const [ez, ey] = place(COW, 1110, 88); g.bind = only(2); g.ell(s * 0.108, ey, ez, 0.012, 0.017, 0.02, 0x100a08, {}, 8);
      g.cyl(s * 0.125, 1.43, 1.17, 0.021, 0.028, 0.12, 0xb7a27c, { rz: -s * 1.35 }, 8).cyl(s * 0.215, 1.468, 1.17, 0.014, 0.021, 0.1, 0xc9b68e, { rz: -s * 0.95 }, 8).cyl(s * 0.275, 1.53, 1.17, 0.003, 0.014, 0.1, 0x8d7a58, { rz: -s * 0.4 }, 8);
    }
    g.bind = only(0); g.ell(0, 0.62, -0.42, 0.14, 0.11, 0.15, 0xc79684, {}, 10); for (const s of [-1, 1]) for (const z of [-0.47, -0.37]) g.cyl(s * 0.055, 0.5, z, 0.014, 0.011, 0.07, 0xc08a78, {}, 7);
  }, animalMaterial(base, undefined, 'solid', seed, true), h, 0.95, 1.7);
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
      else { const s = (q - d) / (1 - d), e = s * s * (3 - 2 * s), f = Math.sin(Math.min(1, s * 1.15) * Math.PI); up = lerp(A, -A, e) - f * (fore ? 0.22 : 0.34) * (0.5 + A); lo = f * (fore ? 1.0 : 0.6) * (0.55 + A * 1.3); }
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
