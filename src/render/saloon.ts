import * as THREE from 'three';
import type { Act } from '../content/stations';
import { clamp, dist2, lerp, smooth, wrapAngle } from '../core/math';
import { hash2, hashStr } from '../core/rng';
import type { Table } from '../systems/CardTables';
import type { Sim } from '../systems/Sim';
import type { Actor } from '../systems/types';
import { BUILDINGS, L, doorYaw, furnOf, tuckOf, type Building } from '../world/layout';
import type { World } from '../world/World';
import { strideOf, type Grip, type HandPose, type Human, type Pose } from './human';
import { keyX, type Playing } from './keys';
import { B, HP } from './people';
import { BOTTLES, CUPS, type Cup } from './props';

/**
 * Hands with something to do. Everything here is worked out from the thing and not from the arm: first where the glass, the card
 * or the key is, then where a hand has to be to hold it, and the arm follows. All positions are metres in the axes of the person:
 * x to their left, y up from the floor, z forward.
 */
export type V = [number, number, number];
interface Hand { p: V; f: V; n: V; hand: HandPose | readonly number[]; el?: V }
export interface Thing { /** Foot of the glass or bottle. */ p: V; /** Tilt toward the drinker and toward their left. */ a: number; b: number; /** Turn about its own axis. */ s: number }
export interface Glass { k: Cup; bottle: number; level: number; rest: V; at: Thing; /** On its way along the bar, in the world. */ out?: { x: number; y: number; z: number; s: number } | undefined; want?: boolean; sent?: boolean }
export interface Spot { id: string; b: Building; kind: 'bar' | 'table' | 'card' | 'seat'; x: number; z: number; yaw: number; tuck: number; top: number; edge: number; /** Who sits here. */ by?: string | undefined; glass?: Glass | undefined; jug?: { k: number; level: number; rest: V; at: Thing; open: boolean } | undefined; pour?: number }
export interface Bar { b: Building; /** In the axes of the house. */ back: number; shelf: number; x: number; half: number; top: number; keg: number }

const v3 = (a: V, b: V, k: number): V => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], add = (a: V, x: number, y: number, z: number): V => [a[0] + x, a[1] + y, a[2] + z], ease = (u: number) => u * u * (3 - 2 * u);
const turn = ([x, y, z]: V, a: number, b: number): V => { const y1 = y * Math.cos(a) + z * Math.sin(a), z1 = -y * Math.sin(a) + z * Math.cos(a); return [x * Math.cos(b) + y1 * Math.sin(b), -x * Math.sin(b) + y1 * Math.cos(b), z1]; };
const between = (a: Hand, b: Hand, u: number, arc = 0): Hand => { const k = ease(u), p = v3(a.p, b.p, k); p[1] += Math.sin(Math.PI * k) * arc; const el = v3(a.el ?? ELB, b.el ?? ELB, k); return { p, f: v3(a.f, b.f, k), n: v3(a.n, b.n, k), hand: k > 0.45 ? b.hand : a.hand, el }; };
const ELB: V = [-0.45, -0.85, -0.3];
/** Right hand closed around an upright thing: `up` metres above its foot, `r` its radius there, `phi` how far the hand comes round from the side. */
export function around(t: Thing, up: number, r: number, phi: number, hand: Hand['hand'] = 'glass', el: V = ELB): Hand {
  const f = turn([Math.sin(phi), 0, Math.cos(phi)], t.a, t.b), n = turn([Math.cos(phi), 0, -Math.sin(phi)], t.a, t.b), c = turn([0, up, 0], t.a, t.b), k = 0.016 + r;
  return { p: [t.p[0] + c[0] - f[0] * 0.088 - n[0] * k, t.p[1] + c[1] - f[1] * 0.088 - n[1] * k, t.p[2] + c[2] - f[2] * 0.088 - n[2] * k], f, n, hand, el };
}
const PINCH = [0.72, 0.8, 0.95, 1.05, 0.62] as const;
/** Fingertips at a point. */
const pinch = (c: V, f: V, n: V): Hand => { const lf = Math.hypot(...f), ln = Math.hypot(...n); return { p: [c[0] - (f[0] / lf) * 0.108 - (n[0] / ln) * 0.052, c[1] - (f[1] / lf) * 0.108 - (n[1] / ln) * 0.052, c[2] - (f[2] / lf) * 0.108 - (n[2] / ln) * 0.052], f, n, hand: PINCH, el: [-0.5, -0.8, -0.2] }; };
const holdOf = (g: Glass, t: Thing, phi: number, el?: V): Hand => { const c = CUPS[g.k]; if (g.k === 'mug') { t.s = phi + Math.PI; return around(t, c.rest, 0.064, phi, 'grip', el); } return around(t, g.k === 'wine' ? 0.05 : c.rest, g.k === 'wine' ? 0.006 : c.r - 0.002, phi, 'glass', el); };

interface Step { d: number; f: (u: number) => void }
/** What one person is in the middle of. */
class Body {
  steps: Step[] = []; u = 0; R: Hand; Lf: Hand; from: Hand; idle = 1; mood = 0; add: NonNullable<Pose['add']> = {}; want: NonNullable<Pose['add']> = {}; to: Hand | null = null; prop = false; seen = 0; look: V | undefined; n = 0;
  constructor(r: Hand, l: Hand) { this.R = this.from = r; this.Lf = l; }
  then(d: number, f: (u: number) => void) { this.steps.push({ d, f }); return this; }
  /** Moves the right hand to a place that is worked out anew every frame, because the thing may move. */
  reach(d: number, to: () => Hand, arc = 0.03) { let from: Hand | undefined; return this.then(d, (u) => { from ??= this.R; this.R = between(from, to(), u, arc); }); }
  run(dt: number) { const s = this.steps[0]; if (!s) return false; this.u += dt / s.d; const u = Math.min(1, this.u); s.f(u); if (u >= 1) { this.steps.shift(); this.u = 0; } return true; }
  clear() { this.steps = []; this.u = 0; }
}
/** A barkeeper walks a little way along the bar; this is only seen, the person is still found where they work. */
interface Keeper { body: Body; x: number; z: number; yaw: number; sp: number; ph: number; bottle: { k: number; at: Thing } | null; rag: boolean; glass: Thing | null; serve?: Spot | undefined; beer?: Thing | null; last: number; /** Where they stand as seen. */ frame?: { x: number; y: number; z: number; yaw: number } }

const SPOTS: Spot[] = [], BARS: Bar[] = [];
export function spots(): readonly Spot[] {
  if (SPOTS.length) return SPOTS;
  for (const b of BUILDINGS) if (b.enter) {
    const f = furnOf(b), y0 = doorYaw[b.door], bar = f.find((q) => q.k === 'counter'), shelf = f.find((q) => q.k === 'bottles'); if (bar && shelf) BARS.push({ b, back: bar.z - bar.d / 2 - 0.07, shelf: shelf.z + shelf.d / 2, x: bar.x, half: bar.w / 2, top: bar.h + 0.03 - 0.14, keg: bar.x - bar.w * 0.12 });
    for (const q of f) if (q.k === 'chair' || q.k === 'stool' || q.k === 'pianostool') {
      const a = q.rot ?? 0, t = tuckOf(b, q), tb = q.k === 'chair' ? f.find((k) => (k.k === 'table' || k.k === 'cardtable') && Math.hypot(k.x - q.x, k.z - q.z) < 1.7 && Math.sin(a) * (k.x - q.x) + Math.cos(a) * (k.z - q.z) > 0.8) : undefined, [x, z] = L(b, q.x + Math.sin(a) * t, q.z + Math.cos(a) * t), id = `${b.id}:${q.x}:${q.z}`;
      if (q.k === 'stool' && bar) SPOTS.push({ id, b, kind: 'bar', x, z, yaw: a + y0, tuck: 0, top: bar.h + 0.03 - 0.14, edge: q.z - (bar.z + bar.d / 2 + 0.07) }); else SPOTS.push({ id, b, kind: tb ? (tb.k === 'cardtable' ? 'card' : 'table') : 'seat', x, z, yaw: a + y0, tuck: t, top: tb ? tb.h + (tb.k === 'cardtable' ? 0.036 : 0.0305) - 0.14 : 0, edge: tb ? Math.hypot(tb.x - q.x, tb.z - q.z) - t - tb.w / 2 : 0 });
    }
  }
  return SPOTS;
}
export const bars = () => (spots(), BARS);

const REST_L = (s: Spot): Hand => ({ p: [0.15, s.top + 0.026, s.edge + 0.1], f: [-0.55, -0.05, 0.8], n: [0, -1, -0.05], hand: 'flat', el: [0.6, -0.6, -0.3] }), REST_R = (s: Spot): Hand => ({ p: [-0.19, s.top + 0.026, s.edge + 0.07], f: [0.5, -0.05, 0.85], n: [0, -1, -0.05], hand: 'flat', el: [-0.6, -0.6, -0.3] });
const LAP = (e: number, hip: number): Hand => ({ p: [e * 0.13, hip + 0.105, 0.27], f: [-e * 0.16, -0.12, 1], n: [0, -1, -0.12], hand: 'relax', el: [e * 0.7, -0.6, -0.4] });
const X = new THREE.Vector3(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), EU = new THREE.Euler();
export interface CardAt { card: number; p: THREE.Vector3; q: THREE.Quaternion }
/** A card seen only from behind. */
const BACK = 104;
const FAN = 0.2;
/** How far apart cards of a seat lie, all in the axes of the person sitting there. */
const PLACE = (s: Spot): V => [0, s.top, s.edge + 0.53], PILE = (s: Spot): V => [0.03, s.top, s.edge + 0.13], TRICK = (s: Spot, k: number): V => [-0.09 - k * 0.012, s.top + k * 0.003, s.edge + 0.14 + k * 0.004];

export class Saloon {
  private bodies = new Map<string, Body>(); readonly keepers = new Map<string, Keeper>(); /** Cards seen this frame. */ cards: CardAt[] = []; stream: { x: number; y0: number; y1: number; z: number; c: number }[] = []; private near: Spot[] = []; private tick = 0;
  constructor(private w: World) { spots(); }
  spotAt(x: number, z: number): Spot | undefined { let best: Spot | undefined, d = 0.75; for (const s of spots()) { const dx = Math.abs(s.x - Math.sin(s.yaw) * s.tuck - x), dz = Math.abs(s.z - Math.cos(s.yaw) * s.tuck - z); if (dx < 0.3 && dz < 0.3 && dx + dz < d) { d = dx + dz; best = s; } } return best; }
  private body(id: string, s: Spot): Body { let b = this.bodies.get(id); if (!b) { b = new Body(REST_R(s), REST_L(s)); b.idle = 1 + hash2(hashStr(id), 3, 1) * 4; this.bodies.set(id, b); } if (s.by !== id) { this.leave(s); b.clear(); b.to = null; s.by = id; } b.seen = this.tick; return b; }
  /** Nothing stays in the air when somebody gets up. */
  private leave(s: Spot) { if (s.glass && !s.glass.sent) this.settle(s.glass); if (s.jug) { s.jug.at.p = [...s.jug.rest]; s.jug.at.a = s.jug.at.b = 0; } s.by = undefined; }
  /** Lips of somebody, from last frame's head. */
  private mouth(h: Human): V { M2.copy(h.root.matrixWorld).invert(); X.set(0, 1.606 - HP[B.head]![1], 0.106 - HP[B.head]![2]).applyMatrix4(h.bones[B.head]!.matrixWorld).applyMatrix4(M2); return [X.x * h.k, X.y * h.k, X.z * h.k]; }
  private grip(h: Hand, k: number): Grip { return { p: [h.p[0] / k, h.p[1] / k, h.p[2] / k], f: h.f, n: h.n, hand: h.hand, el: h.el }; }
  /** Begin of a frame: which seats are close enough to matter. */
  begin(px: number, pz: number) { this.tick++; this.cards = []; this.stream = []; this.near = spots().filter((s) => dist2(s.x, s.z, px, pz) < 26); if (this.tick % 60 === 0) { for (const [k, b] of this.bodies) if (b.seen < this.tick - 30) this.bodies.delete(k); for (const s of spots()) if (s.glass && dist2(s.x, s.z, px, pz) > 40) { s.glass = undefined; s.jug = undefined; } for (const [k, q] of this.keepers) if (q.last < this.tick - 60) this.keepers.delete(k); } for (const s of this.near) { s.pour = 0; if (s.by && (this.bodies.get(s.by)?.seen ?? 0) < this.tick - 2) this.leave(s); } }
  get around() { return this.near; }

  /** Hands, feet and posture of somebody sitting; nothing for people this does not know how to help. */
  seated(a: Pick<Actor, 'id' | 'act'>, h: Human, s: Spot | undefined, act: Act, g: Sim, dt: number, still: boolean, music: Playing | undefined): Partial<Pose> {
    const k = h.k, stool = s?.kind === 'bar' || act === 'bar', feet: Pose['feet'] = stool ? [[0.12, 0.325 / k, 0.17], [-0.12, 0.325 / k, 0.15]] : [[0.115, 0.09, 0.36 + (h.seed % 0.1)], [-0.125, 0.09, 0.31 + ((h.seed * 7) % 0.12)]];
    if (act === 'piano') return { ...this.piano(h, music), feet: [[0.13, 0.09, 0.3], [-0.07, 0.09, 0.42]] };
    if (!s || !s.top || !['bar', 'drink', 'cards', 'sit', 'chat', 'rest', 'write'].includes(act)) { if (act !== 'sit' && act !== 'stand') return { feet }; return { feet, gL: this.grip(LAP(1, 0.58 * k), k), gR: this.grip(LAP(-1, 0.58 * k), k) }; }
    const b = this.body(a.id, s); b.want = {}; b.mood = 0; let left = REST_L(s); b.look = undefined;
    if (act === 'cards' && s.kind === 'card') left = this.player(a, h, s, b, g, dt, still); else if (act === 'write') return { feet }; else left = this.guest(a, h, s, b, g, dt, still, act);
    const q = Math.min(1, dt * 5.5); b.Lf = { ...left, p: v3(b.Lf.p, left.p, q), f: v3(b.Lf.f, left.f, q), n: v3(b.Lf.n, left.n, q) }; for (const i of ['cx', 'cy', 'cz', 'nx', 'ny'] as const) b.add[i] = lerp(b.add[i] ?? 0, b.want[i] ?? 0, Math.min(1, dt * 4));
    return { feet, gL: this.grip(b.Lf, k), gR: this.grip(b.R, k), add: b.add, ...(b.look ? { look: b.look } : {}), ...(b.mood ? { mood: b.mood > 0 ? { smile: b.mood, brow: 0.3, frown: 0, squint: 0.2 } : { smile: 0, brow: 0, frown: -b.mood, squint: 0.1 } } : {}) };
  }
  private glassFor(s: Spot, id: string, act: Act): Glass {
    if (s.glass) return s.glass; const r = (n: number) => hash2(hashStr(id) % 9973, hashStr(s.id) % 9973, n), beer = s.kind === 'bar' && r(1) < 0.42, wine = !beer && r(2) < 0.22, k: Cup = beer ? 'mug' : wine ? 'wine' : r(3) < 0.2 && s.kind === 'bar' ? 'shot' : 'tumbler', bottle = beer ? 2 : wine ? (r(4) < 0.5 ? 3 : 4) : [0, 1, 5, 6][Math.floor(r(5) * 4)]!;
    const rest: V = act === 'cards' ? [-0.3, s.top, s.edge + 0.13] : [-0.085, s.top, s.edge + 0.15 + r(6) * 0.03]; s.glass = { k, bottle, level: act === 'cards' || r(7) > 0.3 ? 0.35 + r(8) * 0.5 : 0.1, rest, at: { p: [...rest], a: 0, b: 0, s: r(9) * 6 } };
    if (s.kind === 'table') { const jr: V = [-0.29, s.top, s.edge + 0.2]; s.jug = { k: bottle, level: 0.35 + r(10) * 0.5, rest: jr, at: { p: [...jr], a: 0, b: 0, s: 0.4 }, open: true }; } return s.glass;
  }
  /** One swallow: grasp, lift, tilt until the drink reaches the lips, and set down again. */
  private sip(b: Body, h: Human, s: Spot, g: Glass) {
    const c = CUPS[g.k], t = g.at, rest = g.rest, full = g.level, atLips = (a: number): V => { const m = this.mouth(h), ca = Math.cos(a), sa = Math.sin(a), rim = g.k === 'wine' ? 0.03 : c.out[c.out.length - 4]?.[0] ?? c.r; return [m[0], m[1] - ca * c.h + sa * rim, m[2] + sa * c.h + ca * rim + 0.004]; }, up: V = [-0.75, -0.6, 0.1]; let start: V = rest, a0 = 0;
    b.reach(0.55, () => holdOf(g, t, 0.62)).then(0.16, () => { b.R = holdOf(g, t, 0.62); start = [...t.p]; })
      .then(1.05, (u) => { const e = ease(u), to = atLips(0.3), p = v3(start, to, e); p[2] += Math.sin(Math.PI * e) * 0.05; t.p = p; t.a = 0.3 * ease(clamp(u * 1.6 - 0.6, 0, 1)); b.R = holdOf(g, t, lerp(0.62, 1.2, e), [lerp(ELB[0], up[0], e), lerp(ELB[1], up[1], e), lerp(ELB[2], up[2], e)]); b.want = { cx: 0.05 * e }; })
      .then(1.5, (u) => { const need = clamp(0.5 + (1 - g.level) * 0.72, 0.5, 1.2), e = Math.sin(clamp(u * 1.25, 0, 1) * Math.PI); t.a = lerp(0.3, need, clamp(e * 1.5, 0, 1)); a0 = t.a; t.p = atLips(t.a); b.R = holdOf(g, t, 1.2, up); g.level = Math.max(0.04, full - 0.19 * smooth(0.25, 0.7, u)); b.want = { cx: 0.04, nx: -0.24 * clamp(e * 1.4, 0, 1) }; })
      .then(1.05, (u) => { const e = ease(u); if (u < 0.05) start = [...t.p]; const p = v3(start, rest, e); p[2] += Math.sin(Math.PI * e) * 0.05; t.p = p; t.a = a0 * (1 - ease(clamp(u * 1.7, 0, 1))); b.R = holdOf(g, t, lerp(1.2, 0.62, e), [lerp(up[0], ELB[0], e), lerp(up[1], ELB[1], e), lerp(up[2], ELB[2], e)]); })
      .then(0.2, () => { t.p = [...rest]; t.a = 0; b.R = holdOf(g, t, 0.62); });
  }
  private pourOwn(b: Body, s: Spot, g: Glass) {
    const l0 = g.level, j0 = s.jug!.level, j = s.jug!, B0 = BOTTLES[j.k]!, r = B0.body[0] + 0.003, over = (b1: number): V => { const top = CUPS[g.k].h + s.top + 0.022, sx = g.rest[0] - 0.012; return [sx - Math.sin(b1) * B0.h, top - Math.cos(b1) * B0.h + 0.004, g.rest[2]]; }, hold = () => around(j.at, B0.body[2] * 0.62, r, 0.7, 'glass', [-0.8, -0.5, -0.1]);
    b.reach(0.6, hold).then(0.95, (u) => { const e = ease(u); j.at.b = e * 1.05; const p = v3(j.rest, over(j.at.b), e); p[1] += Math.sin(Math.PI * e) * 0.06; j.at.p = p; b.R = hold(); })
      .then(1.7, (u) => { j.at.b = 1.05 + 0.62 * Math.sin(clamp(u, 0, 1) * Math.PI) ** 0.6; j.at.p = over(j.at.b); b.R = hold(); if (u > 0.16 && u < 0.86) { const e = (u - 0.16) / 0.7; s.pour = 1; g.level = lerp(l0, g.k === 'shot' ? 0.85 : 0.6, e); j.level = Math.max(0.08, j0 - 0.13 * e); } b.want = { cz: 0.05 }; })
      .then(0.95, (u) => { const e = ease(u); j.at.b = 1.05 * (1 - e); const p = v3(over(1.05), j.rest, e); p[1] += Math.sin(Math.PI * e) * 0.06; j.at.p = p; b.R = hold(); }).then(0.15, () => { j.at.p = [...j.rest]; j.at.b = 0; b.R = hold(); });
  }
  /** A guest at the bar or at a table with a glass. Returns where the left hand belongs. */
  private guest(a: Pick<Actor, 'id'>, h: Human, s: Spot, b: Body, g: Sim, dt: number, still: boolean, act: Act): Hand {
    const drinks = act === 'bar' || act === 'drink' || s.kind === 'bar', gl = drinks ? this.glassFor(s, a.id, act) : undefined, t = g.time, r = (n: number) => hash2(hashStr(a.id) % 9973, b.n, n);
    if (b.idle < 0 && !b.steps.length) b.idle = 0;
    if (b.run(dt)) { if (!b.steps.length) { b.idle = 2.5 + r(1) * 7; b.n++; b.prop = r(2) < 0.34; b.to = null; } } else {
      b.idle -= dt; const rest = gl && !gl.out && !gl.sent && r(3) < 0.62 ? holdOf(gl, { ...gl.at }, 0.62) : REST_R(s); b.R = between(b.R, rest, Math.min(1, dt * 7)); b.R.hand = rest.hand;
      if (b.idle <= 0 && gl && !still) { if (gl.out || gl.sent) b.idle = 1; else if (gl.level > 0.12) this.sip(b, h, s, gl); else if (s.jug && s.jug.level > 0.12) this.pourOwn(b, s, gl); else if (s.kind === 'bar' && !gl.want) { gl.want = true; const hi: Hand = { p: [-0.27, s.top + 0.42, s.edge + 0.02], f: [0.1, 1, 0.12], n: [0.15, 0, 1], hand: 'point', el: [-0.7, -0.7, 0] }; b.reach(0.6, () => hi, 0).then(1.3, (u) => { b.R = { ...hi, p: add(hi.p, Math.sin(u * 14) * 0.02, 0, 0) }; }).reach(0.6, () => REST_R(s), 0); } else b.idle = 4; } else if (b.idle <= 0) { b.idle = 4 + r(4) * 6; b.n++; b.prop = r(5) < 0.3; }
    }
    b.want.cx = (b.want.cx ?? 0) + (s.kind === 'bar' ? 0.05 : 0.1) + Math.sin(t * 0.21 + h.seed * 9) * 0.03; b.want.cy = Math.sin(t * 0.17 + h.seed * 20) * 0.09;
    if (b.prop && !still) { const m = this.mouth(h); b.want.cx += 0.13; b.want.cz = 0.07; b.want.nx = (b.want.nx ?? 0) + 0.06; return { p: [m[0] + 0.078, m[1] - 0.078, m[2] - 0.062], f: [-0.05, 1, 0.16], n: [-1, 0, 0.12], hand: 'flat', el: [0.3, -1, 0.55] }; }
    return REST_L(s);
  }

  /* ── Cards ───────────────────────────── */
  private put(card: number, p: THREE.Vector3, q: THREE.Quaternion) { this.cards.push({ card, p: p.clone(), q: q.clone() }); }
  private world(s: Spot, p: V, out = X): THREE.Vector3 { const y = this.floor(s), S = Math.sin(s.yaw), C = Math.cos(s.yaw); return out.set(s.x + p[0] * C + p[2] * S, y + p[1], s.z - p[0] * S + p[2] * C); }
  floor(s: Spot) { return this.w.ground(s.x, s.z); }
  private local(s: Spot, p: THREE.Vector3): V { const y = this.floor(s), S = Math.sin(s.yaw), C = Math.cos(s.yaw), x = p.x - s.x, z = p.z - s.z; return [x * C - z * S, p.y - y, x * S + z * C]; }
  private lie(s: Spot, p: V, ry: number, down: boolean): [THREE.Vector3, THREE.Quaternion] { return [this.world(s, [p[0], p[1] + 0.0014, p[2]], new THREE.Vector3()), new THREE.Quaternion().setFromEuler(EU.set(down ? Math.PI : 0, s.yaw + ry, 0, 'YXZ'))]; }
  /** Card number k of a fan of n between the thumb and the fingers of the left hand. */
  private fan(h: Human, k: number, n: number): [THREE.Vector3, THREE.Quaternion] { const m = h.bones[B.hdL]!.matrixWorld, a = (k - (n - 1) / 2) * FAN, dy = -Math.sin(a), dz = Math.cos(a); M.makeBasis(new THREE.Vector3(0, dz, -dy), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, dy, dz)).setPosition(-0.03 - k * 0.0013, -0.094 + dy * 0.055, 0.006 + dz * 0.055).premultiply(m); const p = new THREE.Vector3(), q = new THREE.Quaternion(); M.decompose(p, q, new THREE.Vector3()); return [p, q]; }
  private deck(h: Human, k: number, s: Spot): [THREE.Vector3, THREE.Quaternion] { M.makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)).setPosition(-0.026 - k * 0.0022, -0.088, 0.006).premultiply(h.bones[B.hdL]!.matrixWorld); const p = new THREE.Vector3(), q = new THREE.Quaternion(); M.decompose(p, q, new THREE.Vector3()); p.y = Math.max(p.y, this.floor(s) + s.top + 0.002 + k * 0.0022); return [p, q]; }
  private cross(A: [THREE.Vector3, THREE.Quaternion], C: [THREE.Vector3, THREE.Quaternion], u: number, arc = 0): [THREE.Vector3, THREE.Quaternion] { const e = ease(clamp(u, 0, 1)), p = A[0].clone().lerp(C[0], e); p.y += Math.sin(Math.PI * e) * arc; return [p, A[1].clone().slerp(C[1], e)]; }
  private seatSpot(t: Table, i: number): Spot | undefined { const q = t.seats[i]; return q && this.spotAt(q.x, q.z); }
  /** Where a card thrown by a seat comes to rest: in a loose heap in the middle, all of them within reach of whoever wins it. */
  private heap(s: Spot, card: number, k: number): V { return [((card % 5) - 2) * 0.012, s.top + k * 0.0018, s.edge + 0.62]; }
  private player(a: Pick<Actor, 'id'>, h: Human, s: Spot, b: Body, g: Sim, dt: number, still: boolean): Hand {
    const t = [...g.tables.tables.values()].find((q) => q.seats.some((e) => e.id === a.id)), fan: Hand = { p: [0.1, s.top + 0.25, s.edge + 0.1], f: [-0.8, 0.34, 0.34], n: [-0.05, 0.34, -0.94], hand: 'cards', el: [0.55, -0.85, 0.1] }, gl = this.glassFor(s, a.id, 'cards');
    if (!t || t.phase === 'wait') { this.sober(b, h, s, gl, dt, still); return REST_L(s); }
    const i = t.seats.findIndex((e) => e.id === a.id), me = t.seats[i]!, n = me.hand.length, mine = (t.lead + t.turn) % t.seats.length === i, rest = REST_R(s); let left: Hand = n ? fan : REST_L(s), busy = false;
    b.want.cx = 0.1 + Math.sin(g.time * 0.23 + h.seed * 9) * 0.03;
    const free = () => { if (!busy) this.sober(b, h, s, gl, dt, still || mine); };
    if (t.phase === 'deal') {
      if (i === t.dealer) {
        b.clear(); this.settle(gl); left = { p: [0.09, s.top + 0.13, s.edge + 0.1], f: [-0.62, 0, 0.78], n: [0.05, 1, -0.05], hand: 'cards', el: [0.6, -0.8, 0] }; for (let k = 0; k < 6; k++) this.put(BACK, ...this.deck(h, k, s)); const to = this.seatSpot(t, (t.lead + t.dealt) % t.seats.length), u = clamp(1 - t.t / 0.42, 0, 1), top = this.deck(h, 6, s), from = this.local(s, top[0]);
        if (to) { const goal = this.local(s, this.world(to, PILE(to))), dx = goal[0] - from[0], dz = goal[2] - from[2], l = Math.hypot(dx, dz) || 1, r = Math.min(0.2, l), fl: V = [from[0] + (dx / l) * r, s.top + 0.06, from[2] + (dz / l) * r], c = u < 0.5 ? v3(from, fl, ease(u * 2)) : v3(fl, from, ease(u * 2 - 1)); b.R = pinch(c, [0.5, -0.25, 0.8], [0.35, -0.85, -0.3]); busy = true; const [q0, e0] = this.lie(to, PILE(to), 0.1, true); if (u < 0.5) this.put(BACK, this.world(s, c, new THREE.Vector3()), top[1].clone().slerp(e0, u * 2)); else this.put(BACK, ...this.cross([this.world(s, fl, new THREE.Vector3()), e0], [q0, e0], u * 2 - 1, 0.02)); }
      } else left = REST_L(s);
      for (let k = 0; k < n; k++) this.put(me.hand[k]!, ...this.lie(s, add(PILE(s), 0, k * 0.0022, 0), 0.1 + (k - 1.5) * 0.09, true)); free(); return left;
    }
    // After the deal everybody picks up what lies in front of them
    const fresh = t.fresh ?? 0; if (fresh > 0 && n) { const u = 1 - fresh / 1.3; if (u < 0.5) left = { ...REST_L(s), p: add(PILE(s), 0.09, 0.03, -0.05), f: [-0.8, -0.1, 0.5], hand: 'cards' }; for (let k = 0; k < n; k++) this.put(me.hand[k]!, ...this.cross(this.lie(s, add(PILE(s), 0, k * 0.0022, 0), 0.1 + (k - 1.5) * 0.09, true), this.fan(h, k, n), (u - 0.5) * 2, 0.02)); }
    else { const beat = t.phase === 'play' && mine && t.t < 1.5, pick = beat ? me.hand.indexOf(t.pick ?? -1) : -1, u = beat ? 1 - t.t / 1.5 : 0;
      for (let k = 0; k < n; k++) if (k !== pick || u < 0.36) this.put(me.hand[k]!, ...this.fan(h, k, n));
      if (pick >= 0) { // take one out of the fan, reach across, let it go
        b.clear(); this.settle(gl); busy = true; const at = this.fan(h, pick, n), edge = this.local(s, at[0].clone().add(new THREE.Vector3(0, 0, 0.03).applyQuaternion(at[1]))), plucked = pinch(edge, [0.72, 0.1, 0.68], [0.45, -0.72, -0.5]), k = t.down.length, goal = this.heap(s, t.pick!, k), let_: V = [goal[0] - 0.02, s.top + 0.03, s.edge + 0.42], laid = pinch(let_, [0.22, -0.3, 0.92], [0.05, -0.92, -0.32]), away = this.lie(s, goal, ((t.pick! % 7) - 3) * 0.09, false);
        if (u < 0.36) { if (b.to === null) b.to = b.R; b.R = between(b.to, plucked, u / 0.32 > 1 ? 1 : u / 0.32); } else if (u < 0.8) { b.to = null; const e = (u - 0.36) / 0.44; b.R = between(plucked, laid, e, 0.05); const c = pinchPoint(b.R), from: [THREE.Vector3, THREE.Quaternion] = [at[0], at[1]]; const q = from[1].clone().slerp(away[1], ease(e)), off = new THREE.Vector3(0, 0, 0.03).applyQuaternion(q); this.put(t.pick!, this.world(s, c, new THREE.Vector3()).sub(off.multiplyScalar(1 - ease(e))), q); } else { const e = (u - 0.8) / 0.2; b.R = between(laid, rest, e * 0.45, 0.03); this.put(t.pick!, ...this.cross([this.world(s, let_, new THREE.Vector3()), away[1]], away, e)); }
        b.want = { cx: 0.12 + 0.3 * smooth(0.3, 0.7, u) * (1 - smooth(0.85, 1, u)), cy: 0.2 * smooth(0.3, 0.7, u) * (1 - smooth(0.85, 1, u)) }; }
      else if (b.to) b.to = null; }
    if (t.phase === 'take' && t.winner === i) { const u = 1 - t.t / 1.5, c = this.heap(s, 2, 0), hand = pinch(add(c, 0, 0.02, -0.02), [0.15, -0.28, 0.95], [0.05, -0.93, -0.3]); if (u > 0.2) { b.clear(); this.settle(gl); busy = true; const home = pinch(add(TRICK(s, me.tricks), 0, 0.02, 0), [0.35, -0.3, 0.9], [0.1, -0.92, -0.3]); if (u < 0.45) { if (b.to === null) b.to = b.R; b.R = between(b.to, hand, (u - 0.2) / 0.25); } else if (u < 0.88) b.R = between(hand, home, (u - 0.45) / 0.43, 0); else { b.R = between(home, rest, (u - 0.88) / 0.12); b.to = null; } } b.mood = 0.6; b.want = { cx: 0.12 + 0.36 * smooth(0.15, 0.45, u) * (1 - smooth(0.5, 0.9, u)), cy: 0.12 * smooth(0.15, 0.45, u) * (1 - smooth(0.5, 0.9, u)) }; }
    if (t.phase === 'show' || (t.phase === 'rest' && t.t > 2.5)) { const won = t.winner === i; b.mood = won ? 1 : -(0.35 + (h.seed % 0.5)); b.want.cx = won ? -0.06 : 0.16; if (!won) b.want.nx = 0.14; }
    const eye = (j: number) => { const q = this.seatSpot(t, j); return q && ([q.x, this.floor(q) + 1.18, q.z] as V); }, w = Math.sin(g.time * 0.33 + h.seed * 30), turnOf = t.phase === 'play' ? (t.lead + t.turn) % t.seats.length : t.winner; if (!still) b.look = busy || (w > 0.35 && n) ? undefined : turnOf >= 0 && turnOf !== i && w > -0.4 ? eye(turnOf) : eye((i + 1 + (h.seed > 0.5 ? 1 : 0)) % t.seats.length === i ? (i + 1) % t.seats.length : (i + 1 + (h.seed > 0.5 ? 1 : 0)) % t.seats.length);
    free(); return left;
  }
  /** A card player drinks only while nothing else needs that hand. */
  private sober(b: Body, h: Human, s: Spot, gl: Glass, dt: number, no: boolean) { if (b.run(dt)) { if (!b.steps.length) { b.idle = 9 + hash2(hashStr(s.id) % 997, b.n++, 1) * 16; } return; } b.idle -= dt; b.R = between(b.R, REST_R(s), Math.min(1, dt * 7)); b.R.hand = 'flat'; if (b.idle <= 0 && !no && gl.level > 0.12) this.sip(b, h, s, gl); }
  private settle(g: Glass) { g.at.p = [...g.rest]; g.at.a = g.at.b = 0; }
  /** Everything on the card tables that is in nobody's hand. */
  table(t: Table) {
    const s0 = this.seatSpot(t, 0) ?? this.near.find((s) => s.kind === 'card' && dist2(s.x, s.z, t.def.x, t.def.z) < 1.3); if (!s0) return; const n = t.seats.length;
    t.down.forEach((d, k) => { const s = this.seatSpot(t, d.seat), w = this.seatSpot(t, t.winner); if (!s) return; let at = this.lie(s, this.heap(s, d.card, k), ((d.card % 7) - 3) * 0.09, false); if (t.phase === 'take' && w) { const u = 1 - t.t / 1.5; at = this.cross(at, this.lie(w, add(this.heap(w, 2, k), 0, 0, -0.02), k * 0.05, false), u / 0.42); at = this.cross(at, this.lie(w, add(TRICK(w, t.seats[t.winner]!.tricks), 0, k * 0.001, 0), 0.2 + k * 0.03, true), (u - 0.45) / 0.43); } this.put(d.card, ...at); });
    const mid = (k: number) => this.lie(s0, [0.05, s0.top + k * 0.0022, s0.edge + 0.7], 0.4, true), up = t.phase === 'rest' ? (4.5 - t.t) / 1.4 : 0; if (t.phase === 'wait' || (t.phase === 'rest' && up >= 1)) for (let k = 0; k < 6; k++) this.put(BACK, ...mid(k));
    for (let i = 0; i < n; i++) { const s = this.seatSpot(t, i); if (!s) continue; const q = t.seats[i]!; if (t.phase !== 'rest' || up < 1) for (let k = 0; k < q.tricks; k++) this.put(BACK, ...this.cross(this.lie(s, TRICK(s, k), 0.3 + k * 0.4, true), mid(k + i), up)); }
  }

  /* ── Piano ───────────────────────────── */
  /** Wrists above the keys, and exactly those fingers down whose keys sound. */
  private piano(h: Human, m: Playing | undefined): Partial<Pose> {
    const k = h.k, f = h.fem ? 0.88 : 1, top = 0.734 / k, Z = (PIANO_Z - 0.03) / k; if (!m) return { gL: this.grip(LAP(1, 0.58 * k), k), gR: this.grip(LAP(-1, 0.58 * k), k), add: { cx: 0.02 } };
    const q = m.hands, out: Partial<Pose> = {}, both = (q.lx + q.rx) / 2; for (const i of [0, 1] as const) {
      const e = i ? -1 : 1, hx = (i ? q.rx : q.lx) / k, up = i ? q.rl : q.ll, curl = [0.56, 0.54, 0.55, 0.6, 0.16], toe = clamp(e * (hx - e * 0.18) * 0.7, -0.3, 0.35); let any = 0;
      for (const key of m.down) { const dx = (keyX(key) / k - hx) * e; if (Math.abs(keyX(key) - q.lx) < Math.abs(keyX(key) - q.rx) !== (i === 0) || Math.abs(dx) > 0.13) continue; let best = 0, bd = 9; for (let n = 0; n < 5; n++) { const d = Math.abs(-FX[n]! * f - dx); if (d < bd) { bd = d; best = n; } } curl[best]! += best === 4 ? 0.35 : 0.13; any = 1; }
      const g: Grip = { p: [hx, top + 0.05 * f + up * 0.35 + (any ? 0 : 0.004), Z - 0.136 * f], f: [e * toe, -0.06, 1], n: [0, -1, -0.06], hand: curl, el: [e * 0.62, -0.75, -0.25] }; if (i) out.gR = g; else out.gL = g; }
    out.add = { cx: 0.06 + Math.abs(q.lx - q.rx) * 0.03, cz: clamp(-both * 0.2, -0.1, 0.1), ny: clamp(both * 0.8, -0.35, 0.35), nx: 0.05 }; return out;
  }

  /* ── Behind the bar ──────────────────── */
  barOf(a: Pick<Actor, 'x' | 'z'>): Bar | undefined { return bars().find((q) => { const [x, z] = houseAxes(q.b, a.x, a.z); return z < q.back && z > q.shelf && Math.abs(x - q.x) < q.half + 0.3; }); }
  /** Wiping, polishing, pouring and sending glasses down the bar. Moves the person as they are seen by up to a step or two. */
  keeper(a: Actor, h: Human, bar: Bar, g: Sim, dt: number, held: boolean): Partial<Pose> & { dx: number; dz: number; yaw: number; rag: boolean } {
    const [ax, az] = houseAxes(bar.b, a.x, a.z), y0 = doorYaw[bar.b.door], home = bar.back - az - 0.21, back = bar.shelf - az + 0.27, k = h.k, T0 = bar.top; let q = this.keepers.get(a.id);
    if (!q) { q = { body: new Body({ p: [-0.18, T0 + 0.03, 0.3], f: [0.3, -0.1, 0.9], n: [0, -1, -0.1], hand: 'flat' }, { p: [0.2, T0 + 0.03, 0.27], f: [-0.3, -0.1, 0.9], n: [0, -1, -0.1], hand: 'flat' }), x: 0, z: home, yaw: 0, sp: 0, ph: 0, bottle: null, rag: true, glass: null, last: 0 }; this.keepers.set(a.id, q); }
    const K = q, b = q.body, r = (n: number) => hash2(hashStr(a.id) % 9973, b.n, n), flatL: Hand = { p: [0.19, T0 + 0.026, 0.3], f: [-0.35, -0.08, 0.9], n: [0, -1, -0.08], hand: 'flat', el: [0.7, -0.6, -0.3] }, flatR: Hand = { p: [-0.19, T0 + 0.026, 0.3], f: [0.35, -0.08, 0.9], n: [0, -1, -0.08], hand: 'flat', el: [-0.7, -0.6, -0.3] }; K.last = this.tick; K.sp = 0; b.want = { cx: 0.1 }; let left: Hand = flatL; const setL = (l: Hand) => { left = l; };
    const lo = bar.x - bar.half - ax + 0.6, hi = bar.x + bar.half - ax - 0.6, walk = (x: number, z: number, yaw: number) => { let x0 = 0, z0 = 0, w0 = 0, D = 0, on = false; b.then(1, () => undefined); const st = b.steps[b.steps.length - 1]!; st.f = (u) => { if (!on) { on = true; x0 = K.x; z0 = K.z; w0 = K.yaw; D = Math.hypot(x - x0, z - z0); st.d = Math.max(0.45, D / 0.95, Math.abs(wrapAngle(yaw - w0)) / 3.6); return; } const e = ease(u); K.x = lerp(x0, x, e); K.z = lerp(z0, z, e); K.yaw = w0 + wrapAngle(yaw - w0) * e; K.sp = D > 0.25 ? (D / st.d) * 6 * u * (1 - u) : 0; b.R = K.bottle ? carry() : K.beer ? holdOf(K.serve!.glass!, K.beer, 0.9) : between(b.R, { p: [-0.2, 0.92, 0.12], f: [0.1, -1, 0.3], n: [1, 0, 0], hand: 'relax' }, Math.min(1, dt * 6)); setL({ p: [0.21, 0.92, 0.1], f: [-0.1, -1, 0.3], n: [-1, 0, 0], hand: 'relax' }); }; return b; };
    const bk = () => BOTTLES[K.bottle!.k]!, gripB = () => around(K.bottle!.at, bk().body[2] * 0.6, bk().body[0] + 0.003, 0.75, 'glass'), carry = () => { const t = K.bottle!.at; t.p = v3(t.p, [-0.17, 1.02, 0.27], Math.min(1, dt * 6)); t.a = t.b = 0; return gripB(); };
    if (held) { if (!K.bottle && !K.beer) b.clear(); b.R = between(b.R, K.bottle ? carry() : K.beer ? holdOf(K.serve!.glass!, K.beer, 0.9) : flatR, Math.min(1, dt * 6)); K.rag = false; } else if (!b.run(dt)) {
      b.n++; K.rag = false; K.glass = null; const want = spots().filter((s) => s.b === bar.b && s.kind === 'bar' && s.glass?.want && !s.glass.out);
      if (want.length) {
        const s = want[Math.floor(r(1) * want.length)]!, gl = s.glass!, [sx] = houseAxes(bar.b, s.x, s.z), beer = gl.k === 'mug', x = clamp(sx - ax, Math.max(lo, -1.3), Math.min(hi, 1.3)), S = Math.sin(y0), C = Math.cos(y0), put = (lx: number, lz: number) => { const px = ax + lx, pz = az + lz; return { x: bar.b.x + px * C + pz * S, z: bar.b.z - px * S + pz * C }; }, fl = this.floor(s), mineL: V = [-0.03, T0, 0.36], mine = put(x + mineL[0], home + mineL[2]), theirs = this.world(s, gl.rest, new THREE.Vector3()).clone(); K.serve = s; gl.sent = true;
        const slide = (A: { x: number; z: number }, Z: { x: number; z: number }, d: number) => b.then(d, (u) => { const e = 1 - (1 - u) ** 2.2; gl.out = { x: lerp(A.x, Z.x, e), y: fl + T0, z: lerp(A.z, Z.z, e), s: gl.at.s }; b.R = between(b.R, flatR, Math.min(1, dt * 5)); });
        if (beer) { // the mug goes under the tap of the little barrel
          const kx = clamp(bar.keg - ax, lo, hi); walk(x, home, 0); slide(theirs, mine, 0.8); K.beer = null; b.reach(0.45, () => holdOf(gl, { p: [...mineL], a: 0, b: 0, s: 0 }, 0.9)).then(0.1, () => { gl.out = undefined; gl.at.p = [0, -9, 0]; K.beer = { p: [...mineL], a: 0, b: 0, s: 0 }; }).then(0.5, (u) => { K.beer!.p = v3(mineL, [-0.12, T0 + 0.12, 0.27], ease(u)); b.R = holdOf(gl, K.beer!, 0.9); }); walk(kx, home, 0);
          const under: V = [0, T0 - 0.055, 0.1]; b.then(0.7, (u) => { K.beer!.p = v3([-0.12, T0 + 0.12, 0.27], under, ease(u)); b.R = holdOf(gl, K.beer!, 0.9); }).then(2.4, (u) => { K.beer!.p = [...under]; K.beer!.a = 0.18; b.R = holdOf(gl, K.beer!, 0.9); gl.level = lerp(0.05, 0.97, u); const p = put(kx, home + 0.12); if (u < 0.94) this.stream.push({ x: p.x, z: p.z, y0: fl + T0 - 0.03, y1: fl + T0 + 0.075, c: BOTTLES[2]!.drink }); b.want = { cx: 0.16, nx: 0.2 }; setL({ p: [0.09, T0 + 0.13, 0.12], f: [-0.8, 0, 0.5], n: [0, -1, 0], hand: 'gun', el: [0.8, -0.4, -0.2] }); }).then(0.6, (u) => { K.beer!.a = 0.18 * (1 - u); K.beer!.p = v3(under, [-0.12, T0 + 0.12, 0.27], ease(u)); b.R = holdOf(gl, K.beer!, 0.9); }); walk(x, home, 0);
          b.then(0.5, (u) => { K.beer!.p = v3([-0.12, T0 + 0.12, 0.27], mineL, ease(u)); b.R = holdOf(gl, K.beer!, 0.9); }).then(0.1, () => { gl.at.s = K.beer?.s ?? 0; K.beer = null; gl.out = { x: mine.x, y: fl + T0, z: mine.z, s: gl.at.s }; });
        } else { // fetch the right bottle, pour, set it down
          const kind = gl.bottle, onShelf: V = [-0.08, 0.825, 0.27 + 0.21]; walk(x, back, Math.PI); b.reach(0.6, () => around({ p: [...onShelf], a: 0, b: 0, s: 0 }, BOTTLES[kind]!.body[2] * 0.6, BOTTLES[kind]!.body[0] + 0.003, 0.75)).then(0.15, () => { K.bottle ??= { k: kind, at: { p: [...onShelf], a: 0, b: 0, s: 0 } }; b.R = gripB(); }).then(0.5, () => { b.R = carry(); }); slide(theirs, mine, 0.7); b.steps[b.steps.length - 1]!.f = ((f) => (u: number) => { f(u); b.R = carry(); })(b.steps[b.steps.length - 1]!.f); walk(x, home, 0);
          const over = (t: number): V => { const B0 = bk(); return [mineL[0] - 0.012 - Math.sin(t) * B0.h, T0 + CUPS[gl.k].h + 0.03 - Math.cos(t) * B0.h, mineL[2]]; }, set: V = [-0.27, T0, 0.36]; let p0: V = [-0.17, 1.02, 0.27];
          b.then(0.8, (u) => { const t = K.bottle!.at; if (u < 0.05) p0 = [...t.p]; const e = ease(u); t.b = e; t.p = v3(p0, over(e), e); t.p[1] += Math.sin(Math.PI * e) * 0.05; b.R = gripB(); }).then(1.7, (u) => { const t = K.bottle!.at; t.b = 1 + 0.66 * Math.sin(u * Math.PI) ** 0.6; t.p = over(t.b); b.R = gripB(); if (u > 0.16 && u < 0.86) { gl.level = Math.min(0.8, gl.level + dt * 0.65); this.stream.push({ x: mine.x, z: mine.z, y0: fl + T0 + 0.012, y1: fl + T0 + CUPS[gl.k].h + 0.034, c: BOTTLES[kind]!.drink }); } b.want = { cx: 0.16, nx: 0.16 }; }).then(0.7, (u) => { const t = K.bottle!.at, e = ease(u); t.b = 1 - e; t.p = v3(over(1), set, e); b.R = gripB(); }).then(0.12, () => { K.bottle!.at.p = [...set]; b.R = gripB(); });
        }
        const push = (dz: number): Hand => ({ p: [mineL[0] - 0.01, T0 + 0.05, mineL[2] - 0.155 + dz], f: [0, 0.35, 1], n: [0, -0.4, 0.95], hand: 'open', el: [-0.6, -0.7, -0.3] }); b.reach(0.4, () => push(0)); slide(mine, theirs, 0.95); { const st = b.steps[b.steps.length - 1]!, f = st.f; st.f = (u) => { f(u); b.R = u < 0.3 ? push(Math.min(0.2, (1 - (1 - u) ** 2.2) * 0.5)) : between(b.R, flatR, Math.min(1, dt * 5)); b.want = { cx: 0.1 + 0.14 * Math.sin(Math.PI * clamp(u * 2, 0, 1)) }; }; }
        b.then(0.05, () => { gl.out = undefined; gl.want = gl.sent = false; this.settle(gl); K.serve = undefined; });
        if (!beer) { const onShelf: V = [-0.08, 0.825, 0.27 + 0.21]; b.reach(0.45, gripB).then(0.4, () => { b.R = carry(); }); walk(x, back, Math.PI); b.then(0.6, (u) => { const t = K.bottle!.at; t.p = v3([-0.17, 1.02, 0.27], onShelf, ease(u)); b.R = gripB(); }).then(0.05, () => { K.bottle = null; }); walk(0, home, 0); }
      } else if (r(2) < 0.42) { const x = clamp((r(3) - 0.5) * 2, Math.max(lo, -1.1), Math.min(hi, 1.1)), d = 5 + r(4) * 4; walk(x, home, 0); b.then(d, (u) => { K.rag = true; const w = u * d; b.R = { p: [-0.1 + Math.sin(w * 2.7) * 0.15, T0 + 0.034, 0.36 + Math.cos(w * 2.7) * 0.055], f: [0.2, -0.05, 1], n: [0, -1, -0.05], hand: 'flat', el: [-0.7, -0.5, -0.3] }; b.want = { cx: 0.2, cy: Math.sin(w * 2.7) * 0.07, nx: 0.12 }; }); }
      else if (r(2) < 0.8) { const d = 6 + r(4) * 5; walk(clamp((r(3) - 0.5) * 1.4, lo, hi), home - 0.06, (r(5) - 0.5) * 0.5); b.then(d, (u) => { K.rag = true; const w = u * d, look = Math.max(0, Math.sin(w * 0.7)), gp: Thing = { p: [0.055, 1.08 + look * 0.1, 0.27], a: 0.25 - look * 0.5, b: 0.5, s: w * 1.4 }; K.glass = gp; const tw = Math.sin(w * 4.2), rim = turn([0, 0.075, 0], gp.a, gp.b); b.R = { p: [gp.p[0] + rim[0] - 0.012 - 0.09 * 0.9, gp.p[1] + rim[1] + 0.05, gp.p[2] + rim[2] - 0.05 + tw * 0.012], f: [0.86, -0.42, 0.3 + tw * 0.2], n: [-0.25, -0.86, -0.3 + tw * 0.25], hand: 'glass', el: [-0.8, -0.6, -0.1] }; setL(polish(gp)); b.want = { cx: 0.02, nx: 0.2 - look * 0.25 }; }); }
      else b.then(3 + r(6) * 4, () => { b.R = between(b.R, flatR, Math.min(1, dt * 5)); b.want = { cx: 0.13, ny: Math.sin(g.time * 0.5) * 0.4 }; });
    }
    if (K.sp > 0.05) K.ph += (K.sp * dt) / strideOf(K.sp); const e = Math.min(1, dt * 7); b.Lf = { ...left, p: v3(b.Lf.p, left.p, e), f: v3(b.Lf.f, left.f, e), n: v3(b.Lf.n, left.n, e) }; for (const i of ['cx', 'cy', 'cz', 'nx', 'ny'] as const) b.add[i] = lerp(b.add[i] ?? 0, b.want[i] ?? 0, Math.min(1, dt * 4));
    const S = Math.sin(y0), C = Math.cos(y0), wx = a.x + K.x * C + K.z * S, wz = a.z - K.x * S + K.z * C; K.frame = { x: wx, y: this.w.ground(a.x, a.z), z: wz, yaw: y0 + K.yaw }; return { dx: K.x * C + K.z * S, dz: -K.x * S + K.z * C, yaw: y0 + K.yaw, rag: K.rag, speed: K.sp, phase: K.ph * Math.PI * 2, dir: 0, gL: this.grip(b.Lf, k), gR: this.grip(b.R, k), add: b.add };
  }
}
/** Left hand under a glass that is being polished. */
function polish(t: Thing): Hand { const f = turn([-0.86, 0, 0.5], t.a, t.b), n = turn([-0.5, 0, -0.86], t.a, t.b), c = turn([0, 0.03, 0], t.a, t.b), k = 0.046; return { p: [t.p[0] + c[0] - f[0] * 0.085 - n[0] * k, t.p[1] + c[1] - f[1] * 0.085 - n[1] * k, t.p[2] + c[2] - f[2] * 0.085 - n[2] * k], f, n, hand: 'glass', el: [0.75, -0.7, -0.1] }; }
/** The point between thumb and finger of a hand made by `pinch`. */
function pinchPoint(h: Hand): V { const lf = Math.hypot(...h.f), ln = Math.hypot(...h.n); return [h.p[0] + (h.f[0] / lf) * 0.108 + (h.n[0] / ln) * 0.052, h.p[1] + (h.f[1] / lf) * 0.108 + (h.n[1] / ln) * 0.052, h.p[2] + (h.f[2] / lf) * 0.108 + (h.n[2] / ln) * 0.052]; }
/** World to house axes. */
export function houseAxes(b: Building, x: number, z: number): [number, number] { const a = doorYaw[b.door], S = Math.sin(a), C = Math.cos(a), dx = x - b.x, dz = z - b.z; return [dx * C - dz * S, dx * S + dz * C]; }
/** Middle of the white keys in front of the pianist, and how far each finger lies from the middle of the hand toward the thumb. */
export const PIANO_Z = 0.5; const FX = [0.037, 0.0147, -0.0077, -0.03, 0.056] as const;
