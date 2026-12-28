import * as THREE from 'three';
import type { Look } from '../content/npcs';
import type { Act } from '../content/stations';
import { clamp, lerp, smooth, wrapAngle } from '../core/math';
import { hash2 } from '../core/rng';
import { charMat, crateGeo, rig, toolGeo, trayGeo, weaponGeo, type Tool } from './models';
import { B, BASIC, HP, HPAR, cast, finger, personGeo, personMaterial, tints, type Cast } from './people';

type V3 = readonly [number, number, number];
const TAU = Math.PI * 2;

/* ── The way somebody walks ─────────────────────────── */
/** Every person has their own gait: it follows from sex, age, build and a little chance. */
export interface Style { stride: number; bob: number; sway: number; arm: number; lean: number; toe: number; wide: number; lift: number; roll: number }
function styleOf(l: Look, c: Cast): Style {
  const h = c.n, h2 = hash2(l.coat % 877, l.pants % 911, 9), grey = ((l.hair >> 16) & 255) * 0.3 + ((l.hair >> 8) & 255) * 0.59 + (l.hair & 255) * 0.11 > 140, st = l.stout ?? 1;
  const s: Style = { stride: 1, bob: 1, sway: 1, arm: 1, lean: 0, toe: 0.13, wide: 0.1, lift: 1, roll: 1 };
  if (l.hero) return { ...s, arm: 0.86, sway: 1.1, toe: 0.12 };
  if (c.fem) Object.assign(s, { stride: 0.95, sway: 1.45, arm: 0.82, toe: 0.05, wide: 0.078, roll: 1.4 });
  if (grey) { s.stride *= 0.86; s.arm *= 0.66; s.lean += 0.09; s.lift = 0.7; s.bob = 0.7; }
  if (st > 1.12) { s.stride *= 0.95; s.wide += 0.025; s.sway *= 1.35; s.roll *= 0.8; s.toe += 0.06; }
  if (h < 0.18) { s.toe += 0.1; s.sway *= 1.35; s.arm *= 1.15; s.wide += 0.012; } // the rolling walk of somebody who lives in the saddle
  else if (h < 0.34) { s.stride *= 0.9; s.arm *= 0.7; s.lean += 0.04; } // small quick steps
  else if (h < 0.5) { s.lean += 0.075; s.arm *= 0.75; s.bob *= 0.8; } // stooped
  else if (h > 0.84) { s.stride *= 1.07; s.bob *= 1.25; s.arm *= 1.2; s.lean -= 0.025; } // long springy stride
  s.toe += (h2 - 0.5) * 0.1; s.sway *= 0.85 + h2 * 0.3; return s;
}
/** Metres covered by a full left-right cycle on foot. The phase of the walk is distance divided by this, so a planted foot stays where it is. */
export const strideOf = (v: number, k = 1): number => (0.95 + 0.36 * v) * lerp(k, 1, smooth(2.4, 4.5, v));

/* ── People ─────────────────────────────────────────── */
interface Plant { x: number; z: number; yaw: number; t: number; fx: number; fz: number; fyaw: number; tx: number; tz: number; tyaw: number }
export interface Human {
  root: THREE.Group; bones: THREE.Bone[]; near: THREE.SkinnedMesh; far: THREE.SkinnedMesh; v: Float32Array; from: Float32Array; state: string; blend: number; skirt: boolean; tool?: THREE.Mesh | undefined; toolId: string; crate?: THREE.Mesh | undefined; mats: THREE.Material[]; k: number;
  style: Style; seed: number; fem: boolean; near1: boolean; /** Casts the shadow of the plain model while the close one is drawn. */ thin: boolean; loose: [THREE.Object3D, THREE.Object3D][];
  /** Weight of the planted legs, and of the walk within them. */ legs: number; move: number; plant: [Plant, Plant]; set: boolean;
  /** Weight of each hand on its target. */ reach: [number, number]; fing: Float32Array;
  face: Float32Array; blink: number; lid: number; gaze: THREE.Vector3; look: [yaw: number, pitch: number, weight: number]; saccade: [t: number, x: number, y: number];
  cloth: [aF: number, vF: number, aB: number, vB: number]; talk: number; level: number; foot: [number, number];
}
export function makeHuman(l: Look): Human {
  const root = new THREE.Group(), bones = rig(root, HP, HPAR), c = cast(l), T = tints(l, c), gaze = new THREE.Vector3(), mats = T.map((t) => personMaterial(t, gaze)), all = new THREE.Skeleton(bones), few = new THREE.Skeleton(bones.slice(0, BASIC));
  const mk = (s: 1 | 3, sk: THREE.Skeleton) => { const { geo, split } = personGeo(l, c, s); geo.clearGroups(); geo.addGroup(0, split, 0); geo.addGroup(split, geo.index!.count - split, 1); const m = new THREE.SkinnedMesh(geo, mats); m.castShadow = true; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7); root.add(m); m.bind(sk, new THREE.Matrix4()); return m; };
  const near = mk(1, all), far = mk(3, few); far.visible = false;
  const k = l.scale ?? (c.fem ? 0.94 : 1); root.scale.setScalar(k);
  // Bones that only the close model uses leave the scene graph while it is hidden
  const loose: Human['loose'] = []; for (let i = BASIC; i < bones.length; i++) if (HPAR[i]! < BASIC) loose.push([bones[i]!, bones[HPAR[i]!]!]);
  const pl = (): Plant => ({ x: 0, z: 0, yaw: 0, t: 1, fx: 0, fz: 0, fyaw: 0, tx: 0, tz: 0, tyaw: 0 });
  return { root, bones, near, far, v: new Float32Array(26), from: new Float32Array(26), state: '', blend: 1, skirt: !!l.skirt, toolId: '', mats, k, style: styleOf(l, c), seed: c.n, fem: c.fem, near1: true, thin: false, loose, legs: 1, move: 0, plant: [pl(), pl()], set: false, reach: [0, 0], fing: new Float32Array(10).fill(0.4), face: new Float32Array(12), blink: Math.random() * 4, lid: 0, gaze, look: [0, 0, 0], saccade: [0, 0, 0], cloth: [0, 0, 0, 0], talk: 0, level: 0, foot: [0, 0] };
}
/** Switches between the close and the distant model. */
const GHOST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }), GHOSTS = [GHOST, GHOST];
/** `thin`: a few steps away nobody can tell which model threw the shadow, so the plain one does, and the close one is drawn once instead of twice. */
export function detail(h: Human, near: boolean, thin = false) {
  thin &&= near; if (thin !== h.thin) { h.thin = thin; h.near.castShadow = !thin; h.far.material = thin ? GHOSTS : h.mats; h.far.receiveShadow = !thin; }
  h.near.visible = near; h.far.visible = !near || thin; if (near === h.near1) return; h.near1 = near;
  for (const [b, p] of h.loose) if (near) p.add(b); else b.removeFromParent();
}

/* ── Things in the hand ─────────────────────────────── */
const TOOL: Partial<Record<Act, Tool>> = { hoe: 'hoe', sweep: 'broom', chop: 'axe', hammer: 'hammer', drink: 'cup', bar: 'cup', brush: 'brush', feed: 'bucket', counter: 'rag', wash: 'rag', write: 'pen', cook: 'spoon' };
/** Puts a weapon or a work tool into the right hand; geometry is shared, only the mesh is per person. */
export function hold(h: Human, id: string) {
  if (h.toolId === id) return;
  if (h.tool) { h.tool.removeFromParent(); h.tool = undefined; }
  h.toolId = id;
  if (!id) return;
  const wp = id.startsWith('w_'), m = new THREE.Mesh(wp ? weaponGeo(id.slice(2)) : toolGeo(id as Tool), charMat);
  m.castShadow = true; m.position.set(0.017, -0.085, 0.012); if (wp) m.rotation.x = Math.PI / 2;
  h.bones[B.hdR]!.add(m); h.tool = m;
}
export const toolFor = (a: Act | undefined) => (a && TOOL[a]) || '';
export function load(h: Human, on: boolean, tray = false) {
  if (on === !!h.crate) return;
  if (h.crate) { h.crate.removeFromParent(); h.crate = undefined; return; }
  h.crate = new THREE.Mesh(tray ? trayGeo() : crateGeo(), charMat); h.crate.castShadow = true; h.crate.position.set(0, tray ? 0.02 : 0.06, tray ? 0.4 : 0.36); h.bones[B.chest]!.add(h.crate);
}

/* ── Poses ──────────────────────────────────────────── */
/** Values of one body pose; two of them can be blended, which is how every state change is eased. */
export const enum J { hy, hz, hx, cx, cy, cz, nx, ny, uL, uLz, uR, uRz, fL, fLz, fR, fRz, tL, tLz, tR, tRz, sL, sR, rx, hr, ry }
export type HandPose = 'relax' | 'grip' | 'gun' | 'point' | 'cards' | 'glass' | 'keys' | 'flat' | 'open' | 'reins' | 'fist';
/** Curl of index, middle, ring, little finger and thumb. */
const HAND: Record<HandPose, readonly number[]> = { relax: [0.3, 0.42, 0.5, 0.56, 0.25], grip: [1.08, 1.12, 1.16, 1.2, 0.9], gun: [0.55, 1.12, 1.2, 1.24, 0.8], point: [0.04, 1.15, 1.25, 1.3, 0.8], cards: [0.72, 0.84, 0.92, 1, 0.42], glass: [0.72, 0.76, 0.8, 0.86, 0.75], keys: [0.36, 0.38, 0.38, 0.42, 0.12], flat: [0.08, 0.06, 0.08, 0.12, 0.1], open: [0.16, 0.2, 0.24, 0.3, 0], reins: [0.95, 1.05, 1.12, 1.2, 0.7], fist: [1.25, 1.25, 1.25, 1.25, 1] };
/** A hand on something: where the wrist is, where the fingers point and where the palm faces, all in the person's own axes and at a scale of 1. */
export interface Grip { p: V3; f?: V3 | undefined; n?: V3 | undefined; w?: number | undefined; el?: V3 | undefined; hand?: HandPose | readonly number[] | undefined }
/** Shape of the mouth, 0…1 each; `wide` runs from pursed (-1) to spread (1). */
export interface Mouth { jaw: number; up: number; lo: number; wide: number; press: number; level: number }
export interface Mood { smile: number; brow: number; frown: number; squint: number }
export interface Pose {
  speed: number; phase: number; t: number; aim: number; ride: boolean; gait: number; down: number; hurt: number; talk: boolean; act?: Act | undefined; seat: boolean; carry: boolean; surrender: boolean; long: boolean; reload: number; dodge: number; turn: number; tired: boolean;
  /** Mounting progress 0…1 (1 = in the saddle) and the side it happens on. */ mount?: { k: number; side: number } | undefined;
  /** World height of the ground at a point; without it the ground is flat. */ ground?: ((x: number, z: number) => number) | undefined;
  /** Direction of travel relative to the body (0 = forward), for walking backwards or sideways while aiming. */ dir?: number; lean?: number;
  /** Hands of a pianist: metres to the left (+) or right (-) of the body, and how far each hand is lifted. */ hands?: { lx: number; rx: number; ll: number; rl: number } | undefined;
  /** Gesture at a card table. */ beat?: { k: 'deal' | 'play' | 'show' | 'take'; t: number } | undefined;
  /** What the eyes and then the head turn to, in the world. */ look?: V3 | undefined;
  mouth?: Mouth | undefined; mood?: Mood | undefined; /** Added to the posture: leaning to a glass, turning to a neighbour. */ add?: { cx?: number; cy?: number; cz?: number; nx?: number; ny?: number } | undefined; /** How much somebody moves their hands when they speak, 0…1. */ energy?: number;
  /** Hands with something to hold on to. */ gL?: Grip | undefined; gR?: Grip | undefined; /** Feet resting on something: stirrups, a rail, the floor in front of a chair. */ feet?: [V3, V3] | undefined; wind?: number;
}
export const poseState = (p: Pose): string => (p.down > 0 ? 'downed' : p.mount ? 'mount' : p.surrender ? 'surrender' : p.dodge > 0 ? 'dodge' : p.ride ? (p.aim > 0.5 ? 'rideAim' : 'mounted') : p.reload > 0 ? 'reload' : p.aim > 0.5 ? 'aim' : p.carry ? 'carry' : p.speed > 0.15 ? 'move' : p.act && !(p.talk && !p.seat) ? p.act + (p.seat ? '_seat' : '') : p.talk ? 'talk' : 'idle');
const pulse = (t: number, a: number, b: number) => smooth(a, a + 0.12, t) * (1 - smooth(b - 0.12, b, t));
/** How wide apart the feet stand for a task: forward offset of the left and of the right foot. */
const STANCE: Partial<Record<Act, [number, number]>> = { hoe: [0.24, -0.16], chop: [0.16, -0.12], hammer: [0.12, -0.12], sweep: [0.12, -0.1], wash: [0.1, -0.06], brush: [0.1, -0.06], cook: [0.05, -0.02], feed: [0.12, -0.06] };
function target(v: Float32Array, p: Pose, h: Human) {
  v.fill(0);
  const t = p.t, S = h.style, br = Math.sin(t * 1.55) * 0.014, sp = p.speed, run = smooth(2.2, 3.8, sp), amp = clamp(sp / 1.2, 0, 1), s = Math.sin(p.phase), c = Math.cos(p.phase), back = p.dir !== undefined && Math.abs(p.dir) > 1.9 ? -1 : 1, st = p.dir === undefined ? 0 : clamp(back > 0 ? p.dir : p.dir - Math.sign(p.dir) * Math.PI, -0.9, 0.9), lean = p.lean ?? 0;
  // Upper body of the walk. The legs are solved afterwards from where the feet have to be
  v[J.hr] = (-0.1 * S.roll * s * lerp(1, 1.2, run) * back + st * 0.8) * amp; v[J.cy] = (0.19 * s * back - st * 0.8) * amp; v[J.hz] = -c * 0.024 * S.sway * amp * (1 - run * 0.7);
  v[J.cx] = (0.03 + S.lean) * lerp(0.6, 1, amp) + run * lerp(0.12, 0.24, smooth(4, 7, sp)) * amp + br * 0.4 + (p.tired ? 0.1 : 0) + clamp(lean * 0.028, -0.2, 0.2); v[J.cz] = clamp(p.turn, -1, 1) * -0.14 * amp + c * 0.03 * S.sway * amp * (1 - run * 0.5); v[J.nx] = -S.lean * 0.7 - run * 0.16 * amp + br - clamp(lean * 0.014, -0.1, 0.1); v[J.ny] = -0.8 * v[J.cy]! + Math.sin(t * 0.6) * 0.1 * (1 - amp);
  const A = lerp(0.36, 0.62, run) * amp * S.arm * lerp(0.7, 1, smooth(0.6, 1.6, sp)); v[J.uL] = A * s * back + br + 0.04 - run * 0.1; v[J.uR] = -A * s * back + br + 0.04 - run * 0.1; v[J.uLz] = 0.1 + run * 0.08; v[J.uRz] = -v[J.uLz]!; v[J.fL] = -0.2 - run * 1.25 * amp - Math.max(0, -s) * 0.3 * amp; v[J.fR] = -0.2 - run * 1.25 * amp - Math.max(0, s) * 0.3 * amp; v[J.fLz] = -run * 0.35 * amp; v[J.fRz] = run * 0.35 * amp;
  if (sp < 0.15) { const w = Math.sin(t * 0.33 + h.seed * 9); v[J.hz] = clamp(w * 2.2, -1, 1) * 0.026; v[J.cz] = clamp(w * 2.2, -1, 1) * 0.03; v[J.hr] = clamp(w * 2, -1, 1) * 0.04; v[J.uL]! -= 0.02 * w; }
  const both = (u: number, uz: number, f: number, fz = 0) => { v[J.uL] = v[J.uR] = u; v[J.uLz] = uz; v[J.uRz] = -uz; v[J.fL] = v[J.fR] = f; v[J.fLz] = fz; v[J.fRz] = -fz; };
  const R = (u: number, uz: number, f: number, fz = 0) => { v[J.uR] = u; v[J.uRz] = -uz; v[J.fR] = f; v[J.fRz] = -fz; };
  const Lf = (u: number, uz: number, f: number, fz = 0) => { v[J.uL] = u; v[J.uLz] = uz; v[J.fL] = f; v[J.fLz] = fz; };
  const sit = (drop = 0.36) => { v[J.hy] = -drop; v[J.tL] = v[J.tR] = -1.42; v[J.tLz] = 0.13; v[J.tRz] = -0.13; v[J.sL] = 1.42; v[J.sR] = 1.38; both(-0.42, 0.02, -0.75, -0.18); };
  const act = p.talk && !p.seat ? undefined : sp > 0.15 ? undefined : p.act;
  if (p.seat && sp < 0.15) sit();
  switch (act) {
    case 'sit': if (!p.seat) sit(); break;
    case 'rest': if (p.seat) { v[J.nx] = 0.4; v[J.cx] = 0.12; } else { v[J.nx] = 0.2; both(-0.3, -0.05, -0.9, -0.4); } break;
    case 'drink': { const k = pulse((t * 0.13) % 1, 0.1, 0.42); if (!p.seat) { v[J.cx] = 0.12; Lf(-0.55, 0.12, -1.0, -0.2); } R(lerp(-0.6, -1.05, k), 0.02, lerp(-0.95, -2.05, k), -0.12); v[J.nx] = -0.18 * k; break; }
    case 'bar': { v[J.hy] = -0.17; v[J.tL] = -1.12; v[J.tR] = -1.18; v[J.tLz] = 0.16; v[J.tRz] = -0.16; v[J.sL] = 1.02; v[J.sR] = 1.14; v[J.cx] = 0.2; const k = pulse((t * 0.11) % 1, 0.1, 0.4); Lf(-0.62, 0.1, -0.95, -0.35); R(lerp(-0.62, -1.0, k), 0.04, lerp(-0.9, -2.05, k), -0.14); v[J.nx] = -0.2 * k + 0.02; v[J.ny] = Math.sin(t * 0.31) * 0.45 * (1 - k); v[J.cy] = Math.sin(t * 0.31) * 0.12; break; }
    case 'piano': { sit(); v[J.tL] = v[J.tR] = -1.38; v[J.sR] = 1.18; const q = p.hands; if (!q) { both(-0.35, 0, -0.85, -0.12); v[J.nx] = 0.1; v[J.ny] = Math.sin(t * 0.4) * 0.3; break; } v[J.cx] = 0.13 + Math.sin(t * 2.2) * 0.02; v[J.cz] = -clamp((q.lx + q.rx) * 0.14, -0.1, 0.1); v[J.cy] = clamp((q.lx + q.rx) * 0.16, -0.12, 0.12); both(-0.6, 0.1, -0.95); v[J.nx] = 0.26 + Math.sin(t * 2.2) * 0.045; v[J.ny] = clamp((q.lx + q.rx) * 0.35, -0.35, 0.35); break; }
    case 'cards': { sit(); v[J.cx] = 0.1; Lf(-0.5, 0.04, -1.42, -0.42); R(-0.62, 0.05, -0.86, -0.22); v[J.nx] = 0.2; v[J.ny] = Math.sin(t * 0.27) * 0.22; const q = p.beat; if (!q) break; const k = Math.sin(clamp(q.t, 0, 1) * Math.PI); if (q.k === 'play') v[J.cx] = 0.1 + k * 0.14; else if (q.k === 'take') v[J.cx] = 0.26 - q.t * 0.14; else if (q.k === 'show') { v[J.cx] = 0.1 - k * 0.16; v[J.nx] = -0.06 * k; } break; }
    case 'counter': { const w = Math.sin(t * 2.6); v[J.cx] = 0.16; R(-0.85, 0.12 + w * 0.22, -0.55); Lf(-0.6, 0.12, -0.75); v[J.nx] = 0.14; break; }
    case 'sweep': { const q = Math.sin(t * 2.3); v[J.cx] = 0.2; v[J.cy] = q * 0.25; R(-0.75 + q * 0.18, -0.1, -0.6); Lf(-0.95 + q * 0.18, -0.24, -0.35); v[J.nx] = 0.2; v[J.hy] = -0.03; v[J.hz] = q * 0.025; break; }
    case 'hoe': { const u = (t * 0.55) % 1, k = u < 0.45 ? smooth(0, 0.45, u) : 1 - smooth(0.45, 0.62, u); v[J.cx] = 0.5 - k * 0.32; R(-0.72 - k * 0.75, -0.08, -0.55); Lf(-1.0 - k * 0.7, -0.24, -0.3); v[J.hy] = -0.06 + k * 0.025; v[J.nx] = 0.12; break; }
    case 'chop': { const u = (t * 0.42) % 1, k = u < 0.55 ? smooth(0.1, 0.5, u) : 1 - smooth(0.55, 0.66, u); v[J.cx] = 0.52 - k * 0.68; both(-0.75 - k * 2.0, -0.2, -0.25 - k * 0.7); v[J.hy] = -0.06 + k * 0.045; break; }
    case 'hammer': { const u = (t * 1.25) % 1, k = u < 0.6 ? smooth(0, 0.6, u) : 1 - smooth(0.6, 0.76, u), pause = Math.sin(t * 0.6) > -0.4 ? 1 : 0; v[J.cx] = 0.3; R(-0.75 - k * 0.55 * pause, 0, -0.6 - k * 0.9 * pause); Lf(-0.9, -0.12, -0.5); v[J.nx] = 0.2; v[J.hy] = -0.03; break; }
    case 'wash': { const q = Math.sin(t * 5); v[J.cx] = 0.58; both(-0.95, -0.1, -0.35); v[J.fL] = -0.35 + q * 0.2; v[J.fR] = -0.35 - q * 0.2; v[J.nx] = 0.15; v[J.hy] = -0.05; break; }
    case 'write': v[J.cx] = 0.18; Lf(-0.6, 0.02, -0.95, -0.2); R(-0.7 + Math.sin(t * 7) * 0.02, -0.02 + Math.sin(t * 1.1) * 0.05, -0.95 + Math.sin(t * 9) * 0.03, -0.1); v[J.nx] = 0.32; break;
    case 'cook': v[J.cx] = 0.12; R(-0.85 + Math.sin(t * 2.6) * 0.12, Math.cos(t * 2.6) * 0.14, -0.75); Lf(-0.4, 0.2, -1.1, -0.4); v[J.nx] = 0.2; break;
    case 'brush': { const q = Math.sin(t * 2.4); R(-1.25 + q * 0.32, 0.08, -0.35 - q * 0.2); Lf(-1.0, 0.1, -0.3); v[J.cx] = 0.08; v[J.cy] = q * 0.08; break; }
    case 'feed': { const k = pulse((t * 0.3) % 1, 0.15, 0.6); Lf(-0.5 - k * 0.6, 0.15 + k * 0.4, -0.7 + k * 0.4); R(-0.15, 0.12, -0.35); v[J.cx] = 0.12 + k * 0.12; v[J.nx] = 0.18; break; }
    case 'pick': { const k = Math.sin(t * 0.9); R(-2.35 - k * 0.3, 0.1, -0.35); Lf(-2.35 + k * 0.3, 0.1, -0.35); v[J.nx] = -0.35; v[J.cx] = -0.05; break; }
    case 'milk': { const q = Math.sin(t * 6); sit(0.5); v[J.tL] = v[J.tR] = -1.7; v[J.sL] = v[J.sR] = 1.9; v[J.cx] = 0.35; both(-0.85, -0.08, -0.4); v[J.fL] = -0.4 + q * 0.16; v[J.fR] = -0.4 - q * 0.16; break; }
    case 'lean': v[J.cx] = -0.05; v[J.tR] = -0.42; v[J.sR] = 0.85; both(-0.45, -0.06, -1.35, -0.95); v[J.ny] = Math.sin(t * 0.4) * 0.35; break;
    case 'patrol': Lf(0.08, 0.32, -1.0, -0.4); R(0.05, 0.14, -0.25); v[J.ny] = Math.sin(t * 0.5) * 0.5; break;
    case 'chat': if (!p.talk) { const q = Math.sin(t * 0.37 + h.seed * 7) > -0.1; if (!q) both(-0.42, -0.04, -1.3, -0.8); v[J.nx] = Math.sin(t * 1.6) * 0.05; v[J.ny] = Math.sin(t * 0.7) * 0.12; if (q) gesture(v, t, h, 0.45); } break;
    default: break;
  }
  if (p.talk) { if (!p.seat) gesture(v, t, h, p.energy ?? 0.6); const e = h.level; v[J.nx]! += Math.sin(t * 1.8) * 0.025 + e * 0.05; v[J.cz]! += Math.sin(t * 0.9 + 1) * 0.015; v[J.cx]! += e * 0.02; }
  if (p.add) { v[J.cx]! += p.add.cx ?? 0; v[J.cy]! += p.add.cy ?? 0; v[J.cz]! += p.add.cz ?? 0; v[J.nx]! += p.add.nx ?? 0; v[J.ny]! += p.add.ny ?? 0; }
  if (p.carry) { both(-0.62, 0.02, -0.98, -0.08); v[J.cx] = -0.04 + run * 0.06; }
  if (p.ride) {
    const g = p.gait, b = Math.sin(p.phase); v[J.hy] = 0.015 + g * 0.05 + Math.max(0, b) * 0.025 * g; v[J.hr] = v[J.cy] = 0; v[J.cx] = 0.02 + g * 0.42 + b * 0.04 * g; v[J.nx] = -g * 0.32; v[J.hz] = Math.sin(p.phase * 0.5) * 0.008;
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
/** Hands of somebody who is talking: they rise, make a point and sink again, each time another way, more or less of it by temperament. */
function gesture(v: Float32Array, t: number, h: Human, energy: number) {
  const T = 2.7, n = Math.floor(t / T + h.seed * 31), u = (t / T + h.seed * 31) % 1, r = hash2(n, Math.floor(h.seed * 997), 5), k = smooth(0.02, 0.22, u) * (1 - smooth(0.74, 0.98, u)); if (r > 0.25 + energy * 0.75) return;
  const b = Math.sin(u * 17) * 0.1 * (0.6 + energy) * (u > 0.2 && u < 0.75 ? 1 : 0), pick = Math.floor(hash2(n, Math.floor(h.seed * 997), 6) * 7), mix = (i: number, to: number) => { v[i] = lerp(v[i]!, to, k); };
  const R = (u1: number, uz: number, f: number, fz: number) => { mix(J.uR, u1); mix(J.uRz, -uz); mix(J.fR, f); mix(J.fRz, -fz); }, L = (u1: number, uz: number, f: number, fz: number) => { mix(J.uL, u1); mix(J.uLz, uz); mix(J.fL, f); mix(J.fLz, fz); };
  switch (pick) {
    case 0: R(-0.42 + b, 0.16, -1.18 + b * 1.6, 0.18); break;
    case 1: L(-0.42 + b, 0.16, -1.18 + b * 1.6, 0.18); break;
    case 2: R(-0.38 + b, 0.2, -1.05 + b, 0.3); L(-0.38 + b, 0.2, -1.05 + b, 0.3); break;
    case 3: R(-0.75 + b, 0.05, -0.95 + b * 2, -0.1); mix(J.cy, v[J.cy]! + 0.06); break;
    case 4: L(0.22, 0.42, -1.3, -1.15); R(-0.35 + b, 0.12, -1.25 + b, 0); break;
    case 5: R(0.22, 0.42, -1.3, -1.15); break;
    default: L(-0.36, -0.02, -1.35, -0.75); R(-0.36, -0.02, -1.42, -0.75); break;
  }
}

/* ── Solving arms and legs ──────────────────────────── */
const X1 = new THREE.Vector3(), Y1 = new THREE.Vector3(), Z1 = new THREE.Vector3(), D1 = new THREE.Vector3(), P1 = new THREE.Vector3(), M1 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
const pH = new THREE.Vector3(), qH = new THREE.Quaternion(), pC = new THREE.Vector3(), qC = new THREE.Quaternion();
/** Orientation whose -y runs along `d` and whose z leans toward `pole`. */
function aim(d: THREE.Vector3, pole: THREE.Vector3, out: THREE.Quaternion) { Y1.copy(d).normalize().negate(); Z1.copy(pole).addScaledVector(Y1, -pole.dot(Y1)); if (Z1.lengthSq() < 1e-6) Z1.set(0, 0.01, 1); Z1.normalize(); X1.crossVectors(Y1, Z1); return out.setFromRotationMatrix(M1.makeBasis(X1, Y1, Z1)); }
const THIGH = 0.42, SHIN = 0.41, UPPER = 0.26, FORE = 0.26, ANKLE = 0.09;
/** Bends hip and knee so that the ankle comes to a point in the person's axes; the foot keeps the given pitch and heading. */
function leg(h: Human, i: 0 | 1, x: number, y: number, z: number, pitch: number, yaw: number, toe: number, w: number) {
  const e = i ? -1 : 1, b = h.bones, th = b[B.thL + i]!, sh = b[B.shL + i]!, ft = b[B.ftL + i]!; Q4.copy(qH).invert(); P1.set(e * 0.095, -0.02, 0).applyQuaternion(qH).add(pH); D1.set(x, y, z).sub(P1).applyQuaternion(Q4);
  const l = clamp(D1.length(), 0.22, THIGH + SHIN - 0.0012), al = Math.acos(clamp((THIGH * THIGH + l * l - SHIN * SHIN) / (2 * THIGH * l), -1, 1)), kn = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - l * l) / (2 * THIGH * SHIN), -1, 1));
  aim(D1, P1.set(Math.sin(yaw), 0, Math.cos(yaw)), Q1).multiply(Q2.setFromAxisAngle(AX, -al)); if (w < 1) th.quaternion.slerp(Q1, w); else th.quaternion.copy(Q1);
  sh.rotation.set(lerp(sh.rotation.x, kn, w), 0, 0); Q3.copy(qH).multiply(th.quaternion).multiply(sh.quaternion).invert(); Q1.setFromAxisAngle(AY, yaw).multiply(Q2.setFromAxisAngle(AX, pitch)); Q3.multiply(Q1); if (w < 1) ft.quaternion.slerp(Q3, w); else ft.quaternion.copy(Q3);
  if (h.near1) b[B.toL + i]!.rotation.x = -toe * w;
}
const PO = new THREE.Vector3();
/** Bends shoulder and elbow so that the wrist comes to a point; half of the turn of the hand happens in the forearm, as it does in a real one. */
function arm(h: Human, i: 0 | 1, g: Grip, w: number) {
  const e = i ? -1 : 1, b = h.bones, ua = b[B.uaL + i]!, fa = b[B.faL + i]!, hd = b[B.hdL + i]!; Q4.copy(qC).invert(); P1.set(e * 0.198, 0.345, -0.003).applyQuaternion(qC).add(pC); D1.set(g.p[0], g.p[1], g.p[2]).sub(P1).applyQuaternion(Q4);
  const l = clamp(D1.length(), 0.1, UPPER + FORE - 0.003), al = Math.acos(clamp((UPPER * UPPER + l * l - FORE * FORE) / (2 * UPPER * l), -1, 1)), fl = Math.PI - Math.acos(clamp((UPPER * UPPER + FORE * FORE - l * l) / (2 * UPPER * FORE), -1, 1));
  if (g.el) PO.set(...g.el); else PO.set(e * 0.45, -0.85, -0.3); PO.applyQuaternion(Q4).negate();
  aim(D1, PO, Q1).multiply(Q2.setFromAxisAngle(AX, al)); if (w < 1) ua.quaternion.slerp(Q1, w); else ua.quaternion.copy(Q1);
  Q1.setFromAxisAngle(AX, -fl);
  if (g.f && g.n) {
    Y1.set(g.f[0], g.f[1], g.f[2]).normalize().negate(); X1.set(g.n[0], g.n[1], g.n[2]).multiplyScalar(-e); X1.addScaledVector(Y1, -X1.dot(Y1)).normalize(); Z1.crossVectors(X1, Y1); Q3.setFromRotationMatrix(M1.makeBasis(X1, Y1, Z1));
    Q2.copy(qC).multiply(ua.quaternion).multiply(Q1).invert().multiply(Q3); const tw = wrapAngle(2 * Math.atan2(Q2.y, Q2.w)) * 0.55; Q1.multiply(Q3.setFromAxisAngle(AY, tw)); Q3.setFromAxisAngle(AY, -tw).multiply(Q2); if (w < 1) hd.quaternion.slerp(Q3, w); else hd.quaternion.copy(Q3);
  }
  if (w < 1) fa.quaternion.slerp(Q1, w); else fa.quaternion.copy(Q1);
}
/** One foot of the walk in units of the body: where it is along the direction of travel, how high, and how far the heel is raised. */
const F = { z: 0, y: 0, a: 0, toe: 0 };
function step(u: number, D: number, S: number, run: number, lift: number) {
  u -= Math.floor(u); const reach = D * S, zf = reach * lerp(0.45, 0.4, run), strike = -0.3 * (1 - run), off = lerp(0.72, 0.95, run) * lift, roll = (a: number, heel: boolean) => { const px = heel ? 0.06 : -0.1; F.z += px * Math.cos(a) + ANKLE * Math.sin(a) - px; F.y = -px * Math.sin(a) + ANKLE * Math.cos(a); F.a = a; };
  if (u < D) { const q = u / D; F.z = zf - reach * q; const r = smooth(lerp(0.52, 0.34, run), 1, q); F.toe = r * off * 0.8; if (q < 0.18) roll(strike * (1 - smooth(0, 0.18, q)), true); else roll(r * off, false); return; }
  // Swing: leaves from where the heel had risen, passes low under the body and reaches out for the next contact
  const q = (u - D) / (1 - D); F.z = zf - reach; F.y = 0; roll(off, false); const z0 = F.z, y0 = F.y; F.z = zf; roll(strike, true); const z1 = F.z, y1 = F.y, m = q * q * (3 - 2 * q), sl = -reach / D * (1 - D);
  // Cubic with the ground speed of the foot at both ends, so it neither jerks away nor lands skidding
  const h00 = 2 * q ** 3 - 3 * q * q + 1, h10 = q ** 3 - 2 * q * q + q, h01 = 1 - h00, h11 = q ** 3 - q * q; F.z = h00 * z0 + h10 * sl * 0.5 + h01 * z1 + h11 * sl * 0.7; F.y = lerp(y0, y1, m) + Math.sin(Math.PI * Math.min(1, q * 1.12) ** 0.8) * lerp(0.035, 0.26, run) * lift * (S > 1.1 ? 1 : 0.8); F.a = lerp(off * (1 + run * 0.5 * Math.sin(Math.PI * Math.min(1, q * 1.6))), strike, smooth(0.12, 0.92, q)); F.toe = off * 0.8 * (1 - smooth(0, 0.3, q));
}

const tmp = new Float32Array(26);
/** Shorter for reactions, longer for sitting down or standing up. */
const EASE: Record<string, number> = { aim: 0.12, reload: 0.15, dodge: 0.06, downed: 0.08, mount: 0.12, mounted: 0.14, rideAim: 0.12, move: 0.2 };
const G: { gr: ((x: number, z: number) => number) | undefined } = { gr: undefined };
export function poseHuman(h: Human, p: Pose, dt: number) {
  const st = poseState(p), v = h.v, b = h.bones, S = h.style, near = h.near1;
  if (st !== h.state) { h.from.set(v); h.blend = h.state ? 0 : 1; const seated = st.endsWith('_seat') || h.state.endsWith('_seat'); h.state = st; h.root.userData['ease'] = seated ? 0.85 : EASE[st] ?? 0.34; }
  h.blend = Math.min(1, h.blend + dt / ((h.root.userData['ease'] as number) || 0.3));
  h.level += ((p.mouth?.level ?? 0) - h.level) * Math.min(1, dt * 7);
  target(tmp, p, h);
  const k = h.blend * h.blend * (3 - 2 * h.blend);
  for (let i = 0; i < v.length; i++) v[i] = k >= 1 ? tmp[i]! : lerp(h.from[i]!, tmp[i]!, k);
  const seat = p.seat && p.speed < 0.15, free = p.down > 0, grounded = !p.ride && !p.mount && !free && p.dodge <= 0 && !seat && !p.feet && p.act !== 'milk' && !(p.act === 'lean' && p.speed < 0.15 && !p.talk), rx = h.root.position.x, rz = h.root.position.z, ry = h.root.position.y, yaw = h.root.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw), K = h.k;
  h.legs += ((grounded ? 1 : 0) - h.legs) * Math.min(1, dt * (grounded ? 7 : 9)); const going = grounded && p.speed > 0.12; h.move += ((going ? 1 : 0) - h.move) * Math.min(1, dt * (going ? 9 : 12)); if (h.move < 0.01 && !going) h.move = 0;
  // ── hips: they rise over the standing leg and sink when both feet are down; at a run it is the other way round
  const run = smooth(2.2, 3.8, p.speed), D = lerp(0.62, 0.37, run), cyc = strideOf(p.speed / K, S.stride), amp = clamp(p.speed / 1.2, 0, 1), u = p.phase / TAU - 0.25, mid = Math.cos((u - D / 2) * 2 * TAU), hp = HP[0]!;
  let hy = v[J.hy]! + h.move * amp * (lerp(-0.03 + 0.017 * S.bob * mid, -0.062 - 0.036 * mid, run) - 0.012);
  const foot = [0, 1].map(() => [0, 0, 0, 0, 0, 0]) as [number[], number[]]; G.gr = p.ground;
  if (h.legs > 0.01) {
    const dir = p.dir ?? 0, dx = Math.sin(dir), dz = Math.cos(dir), sta = (p.speed < 0.15 && !p.talk && p.act && STANCE[p.act]) || undefined, wide = S.wide * lerp(1, 0.72, h.move * lerp(0.6, 1, run));
    if (!h.set) { h.set = true; for (const i of [0, 1] as const) h.plant[i].t = 2; }
    for (const i of [0, 1] as const) {
      const e = i ? -1 : 1, q = foot[i]!, P = h.plant[i], O = h.plant[1 - i]!, rest = sta?.[i] ?? (i ? -0.018 : 0.026) * (1 + S.bob), rsx = e * wide, rsz = rest - 0.01, turn = e * S.toe;
      const wx = rx + (cs * rsx + sn * rsz) * K, wz = rz + (-sn * rsx + cs * rsz) * K, off = Math.hypot(P.x - wx, P.z - wz);
      if (P.t > 1 || off > 0.9) { P.x = wx; P.z = wz; P.yaw = yaw; P.t = 1; }
      let up = 0, a0 = 0;
      if (!going && h.move < 0.5) { // standing: a foot stays where it is until the body has turned or moved too far from it, then it takes a step
        if (P.t >= 1 && O.t >= 1 && (off > 0.085 * K || Math.abs(wrapAngle(yaw - P.yaw)) > 0.42)) { P.t = 0; P.fx = P.x; P.fz = P.z; P.fyaw = P.yaw; }
        if (P.t < 1) { P.t = Math.min(1, P.t + dt / 0.3); const s = P.t * P.t * (3 - 2 * P.t), n = wrapAngle(yaw - P.fyaw) * s; P.x = lerp(P.fx, wx, s); P.z = lerp(P.fz, wz, s); P.yaw = P.fyaw + n; up = Math.sin(P.t * Math.PI) * 0.055; a0 = Math.sin(P.t * Math.PI) * 0.25; }
      }
      const lx = (P.x - rx) / K, lz = (P.z - rz) / K; let x = cs * lx - sn * lz, z = sn * lx + cs * lz, y = ANKLE + up, a = a0, tw = wrapAngle(P.yaw - yaw) + turn, toe = 0;
      if (h.move > 0) {
        step(u + i * 0.5, D, cyc, run, S.lift * lerp(0.55, 1, amp)); const m = h.move, gx = e * wide * 0.8 + F.z * dx, gz = F.z * dz - 0.015; x = lerp(x, gx, m); z = lerp(z, gz, m); y = lerp(y, F.y, m); a = lerp(a, F.a * dz, m); toe = F.toe * m * Math.max(0, dz); tw = lerp(tw, turn * (1 - run * 0.5), m);
        if (going) { P.x = rx + (cs * x + sn * z) * K; P.z = rz + (-sn * x + cs * z) * K; P.yaw = yaw; P.t = 1; }
      }
      // The ground under this foot, not under the body
      let gy = 0; if (G.gr) { const px = rx + (cs * x + sn * z) * K, pz = rz + (-sn * x + cs * z) * K; gy = clamp((G.gr(px, pz) - ry) / K, -0.42, 0.42); if (near) a -= clamp(Math.atan2(G.gr(px + sn * 0.12, pz + cs * 0.12) - G.gr(px - sn * 0.08, pz - cs * 0.08), 0.2), -0.45, 0.45) * (1 - clamp((y - ANKLE) * 9, 0, 1)); }
      h.foot[i] += (gy - h.foot[i]!) * Math.min(1, dt * 14); q[0] = x; q[1] = y + h.foot[i]!; q[2] = z; q[3] = a; q[4] = tw; q[5] = toe;
    }
    hy += Math.min(h.foot[0], h.foot[1], 0) * 0.92 * h.legs;
  } else h.set = false;
  b[B.hips]!.position.set(v[J.hz]!, hp[1] + hy, 0); b[B.hips]!.rotation.set(v[J.hx]!, v[J.hr]!, h.move * amp * (1 - run * 0.4) * 0.05 * S.sway * Math.cos((u - D / 2) * TAU)); b[B.chest]!.rotation.set(v[J.cx]!, v[J.cy]!, v[J.cz]! - b[B.hips]!.rotation.z * 0.8);
  // ── head and eyes: the eyes arrive first, the head follows, the shoulders help a little
  const L = h.look; let ty = 0, tp = 0, tw = 0; if (p.look && !free) { const X = (p.look[0] - rx) / K, Z = (p.look[2] - rz) / K, Y = (p.look[1] - ry) / K - 1.66 - hy, z = sn * X + cs * Z, x = cs * X - sn * Z, a = Math.atan2(x, z); if (Math.abs(a) < 2.2 || p.talk) { ty = clamp(a, -1.25, 1.25); tp = clamp(-Math.atan2(Y, Math.hypot(x, z)), -0.6, 0.6); tw = 1; } }
  const hs = Math.min(1, dt * 5.5); L[2] += (tw - L[2]) * hs; L[0] += (ty - L[0]) * hs * (tw ? 1 : 0.5); L[1] += (tp - L[1]) * hs; const cw = L[2] * 0.26; b[B.chest]!.rotation.y += L[0] * cw;
  const nx = lerp(v[J.nx]!, L[1] - v[J.cx]! * 0.8 + v[J.nx]! * 0.35, L[2]), ny = lerp(v[J.ny]!, L[0] * 0.74 - v[J.cy]! - v[J.hr]! + (p.talk ? v[J.ny]! * 0.3 : 0), L[2]); b[B.head]!.rotation.set(nx, ny, p.talk ? Math.sin(p.t * 0.8 + h.seed * 5) * 0.04 : p.talk === false && L[2] > 0.5 ? Math.sin(p.t * 0.31 + h.seed * 5) * 0.045 : 0);
  // ── limbs, first straight from the pose
  b[B.uaL]!.rotation.set(v[J.uL]!, 0, v[J.uLz]!); b[B.uaR]!.rotation.set(v[J.uR]!, 0, v[J.uRz]!); b[B.faL]!.rotation.set(v[J.fL]!, 0, v[J.fLz]!); b[B.faR]!.rotation.set(v[J.fR]!, 0, v[J.fRz]!);
  b[B.thL]!.rotation.set(v[J.tL]!, 0, v[J.tLz]!); b[B.thR]!.rotation.set(v[J.tR]!, 0, v[J.tRz]!); b[B.shL]!.rotation.set(v[J.sL]!, 0, 0); b[B.shR]!.rotation.set(v[J.sR]!, 0, 0);
  for (const i of [0, 1]) { b[B.ftL + i]!.rotation.set(free ? 0.35 : clamp(-(v[J.tL + i * 2]! + v[J.sL + i]!) - v[J.hx]!, -0.75, 0.6), 0, 0); if (near) b[B.toL + i]!.rotation.x = 0; }
  b[B.hdL]!.rotation.set(0.06, 0, 0.05); b[B.hdR]!.rotation.set(0.06, 0, h.toolId ? 0 : -0.05);
  // ── then with feet and hands put where they belong
  const H = b[B.hips]!, C = b[B.chest]!; pH.copy(H.position); qH.copy(H.quaternion); qC.copy(qH).multiply(C.quaternion); pC.set(HP[1]![0] - hp[0], HP[1]![1] - hp[1], HP[1]![2] - hp[2]).applyQuaternion(qH).add(pH);
  if (h.legs > 0.01) for (const i of [0, 1] as const) { const q = foot[i]!; leg(h, i, q[0]!, q[1]!, q[2]!, q[3]!, q[4]!, q[5]!, h.legs); }
  const fw = 1 - h.legs; if (p.feet && fw > 0.01) for (const i of [0, 1] as const) { const q = p.feet[i]!; leg(h, i, q[0], q[1], q[2], p.ride ? -0.12 : 0, (i ? -1 : 1) * (p.ride ? 0.28 : 0.14), 0, fw); }
  const relax: HandPose = p.speed > 3 ? 'fist' : 'relax'; const hands: (HandPose | readonly number[])[] = [h.toolId && p.long ? 'grip' : p.carry ? 'cards' : p.talk ? 'open' : relax, h.toolId.startsWith('w_') ? 'gun' : h.toolId ? 'grip' : p.carry ? 'cards' : p.talk ? 'open' : relax]; if (free) hands[0] = hands[1] = 'open';
  for (const i of [0, 1] as const) { const g = i ? p.gR : p.gL, r = h.reach[i]! + ((g ? g.w ?? 1 : 0) - h.reach[i]!) * Math.min(1, dt * 7); h.reach[i] = r; if (g && r > 0.01) { arm(h, i, g, r); if (g.hand && r > 0.4) hands[i] = g.hand; } }
  if (!near) { b[B.fgL]!.rotation.z = -0.6; b[B.fgR]!.rotation.z = h.toolId ? 1.2 : 0.6; h.root.rotation.x = v[J.rx]!; h.root.position.y += v[J.ry]!; speak(h, p, dt, false); return; }
  for (const i of [0, 1] as const) { const e = i ? 1 : -1, a = hands[i]!, C1 = typeof a === 'string' ? HAND[a] : a; for (let f = 0; f < 5; f++) { const n = i * 5 + f, g = (h.fing[n]! += (C1[f]! + Math.sin(p.t * 0.7 + f + i * 2) * 0.03 - h.fing[n]!) * Math.min(1, dt * (typeof a === 'string' ? 9 : 26))); if (f < 4) { b[finger(i, f, 0)]!.rotation.set((f - 1.5) * 0.045 * (1 - Math.min(1, g)), 0, e * g * 0.9); b[finger(i, f, 1)]!.rotation.set(0, 0, e * g * 1.25); } else { b[finger(i, 4, 0)]!.rotation.set(0.12 * g, e * 0.35 * g, e * (0.1 + g * 0.42)); b[finger(i, 4, 1)]!.rotation.set(0, 0, e * g * 0.6); } } }
  // ── loose cloth: coat tails and skirts lag behind the body, flap at speed and hang still when nobody moves
  const cl = h.cloth, spd = p.ride ? 2 + p.gait * 6 : p.speed, gust = (p.wind ?? 0.3) * (0.5 + 0.5 * Math.sin(p.t * 1.3 + h.seed * 9) * Math.sin(p.t * 0.41)), goB = clamp(spd * 0.075 + gust * 0.12 + Math.sin(p.phase * 2) * 0.05 * amp, -0.1, 0.75) - (p.lean ?? 0) * 0.02, goF = clamp(spd * 0.03 - gust * 0.06, -0.2, 0.2), h1 = Math.min(dt, 0.05);
  for (const [o, to] of [[0, goF], [2, goB]] as const) { cl[o + 1]! += ((to - cl[o]!) * 60 - cl[o + 1]! * 9) * h1; cl[o]! += cl[o + 1]! * h1; }
  const sat = (seat || p.act === 'milk' || !!p.mount || free) ? 1 : 0, thigh = (v[J.tL]! + v[J.tR]!) / 2; b[B.clF]!.rotation.x = sat ? thigh * 0.8 : p.ride ? -0.7 : cl[0]!; b[B.clB]!.rotation.x = sat ? thigh * 0.75 : p.ride ? 0.1 + cl[2]! * 0.4 : cl[2]!;
  speak(h, p, dt, true);
  h.root.rotation.x = v[J.rx]!; h.root.position.y += v[J.ry]!;
}
const enum M { jaw, up, lo, wide, press, smile, brow, frown, squint }
/** The face: speech, mood, blinking and the direction of the eyes. */
function speak(h: Human, p: Pose, dt: number, near: boolean) {
  const f = h.face, b = h.bones, m = p.mouth, o = p.mood, q = (i: M, to: number, rate: number) => { f[i]! += (to - f[i]!) * Math.min(1, dt * rate); };
  q(M.jaw, m?.jaw ?? 0, 28); b[B.jaw]!.rotation.x = f[M.jaw]! * 0.185; h.talk = f[M.jaw]!;
  h.blink -= dt; if (h.blink < -0.16) h.blink = (h.seed * 7919 + Math.floor(p.t * 10)) % 5 < 1 ? 0.12 : 1.4 + ((h.root.id * 7919 + Math.floor(p.t * 10)) % 42) / 10; const lid = p.down > 0.6 ? 1 : h.blink < 0 ? Math.sin((-h.blink / 0.16) * Math.PI) : 0; b[B.lid]!.position.set(0, HP[B.lid]![1] - HP[B.head]![1], HP[B.lid]![2] - HP[B.head]![2] + lid * 0.0212);
  if (!near) return;
  q(M.up, m?.up ?? 0, 24); q(M.lo, m?.lo ?? 0, 24); q(M.wide, m?.wide ?? 0, 20); q(M.press, m?.press ?? 0, 30); const e = m?.level ?? 0; q(M.smile, (o?.smile ?? 0) * (m ? 0.7 : 1), 4); q(M.brow, (o?.brow ?? 0) + e * 0.55 * Math.max(0, Math.sin(p.t * 1.9 + h.seed * 20)) + Math.max(0, Math.sin(p.t * 0.23 + h.seed * 40) - 0.92) * 6, 6); q(M.frown, o?.frown ?? 0, 4); q(M.squint, o?.squint ?? 0, 4);
  const at = (i: number, x: number, y: number, z: number) => { const a = HP[i]!, r = HP[HPAR[i]!]!; b[i]!.position.set(a[0] - r[0] + x, a[1] - r[1] + y, a[2] - r[2] + z); };
  const up = f[M.up]!, lo = f[M.lo]!, w = f[M.wide]!, pr = f[M.press]!, sm = f[M.smile]!, pk = Math.max(0, -w), wd = Math.max(0, w), br = f[M.brow]!, fr = f[M.frown]!, sq = f[M.squint]!;
  at(B.lipU, 0, up * 0.0036 - pr * 0.0016 + sm * 0.0008, pk * 0.0052 - pr * 0.0022 - wd * 0.001); at(B.lipD, 0, -lo * 0.0042 + pr * 0.0016 + sm * 0.0006, pk * 0.0048 - pr * 0.0022 - wd * 0.001 - (up > 0.3 && f[M.jaw]! < 0.14 ? 0.0015 : 0));
  for (const [i, s] of [[0, 1], [1, -1]] as const) { at(B.cnL + i, s * (wd * 0.0042 - pk * 0.0068 + sm * 0.0046), sm * 0.0056 - fr * 0.0034 + wd * 0.0008, pk * 0.0042 - wd * 0.0016 - sm * 0.0022); at(B.brL + i, s * -fr * 0.0026, br * 0.0052 - fr * 0.0032 - sq * 0.0012, 0); b[B.brL + i]!.rotation.z = s * (fr * 0.1 - br * 0.02); at(B.ckL + i, s * (sm * 0.0012), sm * 0.0036 + sq * 0.0022 - f[M.jaw]! * 0.0016, sm * 0.0026 - f[M.jaw]! * 0.0012); }
  // Eyes jump from point to point; when somebody is spoken to they rest on the other face, mostly on the eyes
  const s = h.saccade; s[0] -= dt; if (s[0] <= 0) { const n = Math.floor(p.t * 13), r1 = hash2(n, h.root.id, 1), r2 = hash2(n, h.root.id, 2), calm = h.look[2] > 0.5; s[0] = calm ? 0.5 + r1 * 1.8 : 0.8 + r1 * 2.6; s[1] = calm ? (r2 > 0.8 ? (r1 - 0.5) * 0.006 : (r1 - 0.5) * 0.0014) : (r1 - 0.5) * 0.009; s[2] = calm ? (r1 > 0.7 ? -0.0006 : 0.0002) : (r2 - 0.55) * 0.0026; }
  let gx = s[1], gy = s[2]; if (p.look && h.look[2] > 0.1) { const cx = clamp(Math.atan2(Math.sin(Math.atan2(p.look[0] - h.root.position.x, p.look[2] - h.root.position.z) - h.root.rotation.y), Math.cos(Math.atan2(p.look[0] - h.root.position.x, p.look[2] - h.root.position.z) - h.root.rotation.y)), -1.5, 1.5) - h.look[0]; gx += clamp(cx, -0.5, 0.5) * 0.0115; }
  gx = clamp(gx, -0.0052, 0.0052); gy = clamp(gy, -0.002, 0.002); const r = Math.min(1, dt * 26); h.gaze.x += (gx - h.gaze.x) * r; h.gaze.y += (gy - h.gaze.y) * r;
}
