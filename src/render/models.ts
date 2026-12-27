import * as THREE from 'three';
import type { Look } from '../content/npcs';
import type { Act } from '../content/stations';
import { clamp, lerp, smooth } from '../core/math';
import { hash2, noise2 } from '../core/rng';
import { gaitFor, STRIDE, type Gait } from '../systems/Sim';
import { Geo, MAT, surfaceMaterial, type Bind, type Col, type Ring } from './geo';
import { B, HP, HPAR, cast, personGeo, personMaterial, tints } from './people';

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

/* ── People: see people.ts for the reconstructed bodies ── */
export interface Human { root: THREE.Group; bones: THREE.Bone[]; near: THREE.SkinnedMesh; far: THREE.SkinnedMesh; v: Float32Array; from: Float32Array; state: string; blend: number; skirt: boolean; tool?: THREE.Mesh | undefined; toolId: string; crate?: THREE.Mesh | undefined; seatY: number; mats: THREE.Material[]; talk: number; blink: number; k: number; grip: number; fl: number; fr: number }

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
  const root = new THREE.Group(), bones = rig(root, HP, HPAR), sk = new THREE.Skeleton(bones), c = cast(l), T = tints(l, c), mats = T.map(personMaterial);
  const mk = (s: 1 | 2 | 3) => { const { geo, split } = personGeo(l, c, s); geo.clearGroups(); geo.addGroup(0, split, 0); geo.addGroup(split, geo.index!.count - split, 1); const m = new THREE.SkinnedMesh(geo, mats); m.castShadow = true; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7); root.add(m); m.bind(sk, new THREE.Matrix4()); return m; };
  const near = mk(1), far = mk(3); far.visible = false;
  const k = l.scale ?? (c.fem ? 0.94 : 1); root.scale.setScalar(k);
  return { root, bones, near, far, v: new Float32Array(26), from: new Float32Array(26), state: '', blend: 1, skirt: !!l.skirt, toolId: '', seatY: 0, mats, talk: 0, blink: Math.random() * 4, k, grip: 0.4, fl: 0, fr: 0 };
}
/** Puts a weapon or a work tool into the right hand; geometry is shared, only the mesh is per person. */
export function hold(h: Human, id: string) {
  if (h.toolId === id) return;
  if (h.tool) { h.tool.removeFromParent(); h.tool = undefined; }
  h.toolId = id;
  if (!id) return;
  const wp = id.startsWith('w_'), m = new THREE.Mesh(wp ? weaponGeo(id.slice(2)) : toolGeo(id as Tool), charMat);
  m.castShadow = true; m.position.set(0.012, -0.07, 0.014); if (wp) m.rotation.x = Math.PI / 2;
  h.bones[B.hdR]!.add(m); h.tool = m;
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
  /** Height of the ground under the left and right foot, relative to the body. */
  fl?: number; fr?: number;
  /** Direction of travel relative to the body (0 = forward), for walking backwards or sideways while aiming. */
  dir?: number; lean?: number;
}
/** Metres covered by a full left-right cycle on foot, so feet do not slide. */
export const strideOf = (v: number) => 0.95 + 0.36 * v;
export const poseState = (p: Pose): string => (p.down > 0 ? 'downed' : p.mount ? 'mount' : p.surrender ? 'surrender' : p.dodge > 0 ? 'dodge' : p.ride ? (p.aim > 0.5 ? 'rideAim' : 'mounted') : p.reload > 0 ? 'reload' : p.aim > 0.5 ? 'aim' : p.carry ? 'carry' : p.speed > 0.15 ? 'move' : p.talk ? 'talk' : p.act ? p.act + (p.seat ? '_seat' : '') : 'idle');
const pulse = (t: number, a: number, b: number) => smooth(a, a + 0.12, t) * (1 - smooth(b - 0.12, b, t));
function target(v: Float32Array, p: Pose, skirt: boolean) {
  v.fill(0);
  const t = p.t, br = Math.sin(t * 1.7) * 0.014, sp = p.speed, run = smooth(2.4, 5.4, sp), amp = clamp(sp / 1.2, 0, 1), s = Math.sin(p.phase), c = Math.cos(p.phase);
  // Locomotion layer: walk → jog → sprint in one continuous blend. The front leg reaches with a nearly straight knee, takes the weight, and the back leg folds as it swings through
  const back = p.dir !== undefined && Math.abs(p.dir) > 1.9 ? -1 : 1, st = p.dir === undefined ? 0 : clamp(back > 0 ? p.dir : p.dir - Math.sign(p.dir) * Math.PI, -0.9, 0.9), lean = p.lean ?? 0;
  const A = (0.4 + 0.3 * run + 0.06 * clamp(sp - 5, 0, 2)) * amp * (skirt ? 0.72 : 1) * lerp(0.75, 1, smooth(0.6, 1.6, sp));
  v[J.tL] = -A * s * back - 0.16 * run * amp; v[J.tR] = A * s * back - 0.16 * run * amp;
  const knee = (k: number) => 0.07 + Math.max(0, k) ** 1.4 * (0.92 + run * 0.72) + Math.max(0, -k) * 0.13 * (1 + run); v[J.sL] = knee(c * back) * amp; v[J.sR] = knee(-c * back) * amp;
  v[J.hy] = -(1 - Math.cos(A * s)) * 0.7 - (0.014 + 0.03 * run) * amp + Math.abs(c) * 0.05 * run * amp; v[J.hr] = (0.11 * s + st) * amp; v[J.cy] = (-0.17 * s - st) * amp; v[J.hz] = c * 0.018 * amp * (1 - run * 0.6);
  v[J.cx] = 0.035 * amp + run * 0.2 * amp + br * 0.4 + (p.tired ? 0.1 : 0) + clamp(lean * 0.028, -0.2, 0.2); v[J.cz] = clamp(p.turn, -1, 1) * -0.14 * amp + c * 0.02 * amp; v[J.nx] = -run * 0.14 * amp + br - clamp(lean * 0.014, -0.1, 0.1); v[J.ny] = Math.sin(t * 0.6) * 0.14 * (1 - amp);
  v[J.uL] = A * 0.8 * s * back + br; v[J.uR] = -A * 0.8 * s * back + br; v[J.uLz] = 0.12 + run * 0.06; v[J.uRz] = -v[J.uLz]!; v[J.fL] = -0.22 - run * 1.1 * amp - Math.max(0, -s) * 0.22 * amp; v[J.fR] = -0.22 - run * 1.1 * amp - Math.max(0, s) * 0.22 * amp;
  if (sp < 0.15) { v[J.hz] = Math.sin(t * 0.33) * 0.012; v[J.tLz] = 0.05; v[J.tRz] = -0.05; v[J.cz] = Math.sin(t * 0.33) * 0.018; }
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
  // Feet: flat on the ground while they carry weight, pointed as they leave it, and set at the height of the ground under each of them
  const still = p.speed < 0.3 && !p.ride && !p.mount && p.down <= 0 && !p.seat, dl = still ? clamp(p.fl ?? 0, -0.35, 0.35) : 0, dr = still ? clamp(p.fr ?? 0, -0.35, 0.35) : 0; h.fl += (dl - h.fl) * Math.min(1, dt * 9); h.fr += (dr - h.fr) * Math.min(1, dt * 9);
  const low = Math.min(h.fl, h.fr, 0); if (h.fl || h.fr) { b[B.hips]!.position.y += low; for (const [e, th, sh] of [[h.fl - low, B.thL, B.shL], [h.fr - low, B.thR, B.shR]] as const) if (e > 0.004) { const a = Math.acos(clamp(1 - e / 0.83, -1, 1)); b[th]!.rotation.x -= a; b[sh]!.rotation.x += a * 2; } }
  const run = smooth(2.4, 5.4, p.speed), amp = clamp(p.speed / 1.2, 0, 1), sn = Math.sin(p.phase), free = p.down > 0;
  for (const [ft, th, sh, e] of [[B.ftL, B.thL, B.shL, sn], [B.ftR, B.thR, B.shR, -sn]] as const) b[ft]!.rotation.x = free ? 0.35 : clamp(-(b[th]!.rotation.x + b[sh]!.rotation.x) - v[J.hx]!, -0.75, 0.6) * (1 - run * 0.35 * amp) + amp * (Math.max(0, -e) * 0.55 - Math.max(0, e) * 0.22);
  const wants = h.toolId ? 1.25 : p.carry ? 0.5 : p.down > 0 ? 0.25 : p.speed > 3 ? 0.95 : 0.42; h.grip += (wants - h.grip) * Math.min(1, dt * 8);
  b[B.fgR]!.rotation.z = h.grip; b[B.fgL]!.rotation.z = -(h.toolId && p.long ? 1.1 : p.ride ? 1.1 : p.speed > 3 ? 0.95 : 0.42); b[B.hdL]!.rotation.set(p.ride ? 0.25 : 0.06, 0, 0.05); b[B.hdR]!.rotation.set(p.ride && p.aim < 0.5 ? 0.25 : 0.06, 0, h.toolId ? 0 : -0.05);
  // Speech opens the jaw with the loudness of the voice; the eyes blink every few seconds
  h.blink -= dt; if (h.blink < -0.16) h.blink = 1.6 + ((h.root.id * 7919 + Math.floor(p.t * 10)) % 40) / 10; const lid = p.down > 0.6 ? 1 : h.blink < 0 ? Math.sin((-h.blink / 0.16) * Math.PI) : 0;
  b[B.jaw]!.rotation.x = h.talk * 0.2; b[B.lid]!.position.z = HP[B.lid]![2] - HP[B.head]![2] + lid * 0.0212;
  h.root.rotation.x = v[J.rx]!; h.root.position.y += v[J.ry]!;
}

const only = (b: number): Bind => () => [[b, 1]];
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
