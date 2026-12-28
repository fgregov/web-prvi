import fs from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Music } from '../app/Music';
import { defaults } from '../app/Settings';
import { FOLK } from '../content/folk';
import { NPCS } from '../content/npcs';
import { CARD_TABLES, PIANOS } from '../content/stations';
import { makeHuman, poseHuman, type Human, type Pose } from '../render/human';
import { keyX } from '../render/keys';
import { B, finger, usePeople } from '../render/people';
import { CUPS } from '../render/props';
import { Saloon, bars, houseAxes, spots } from '../render/saloon';
import { newGameState } from '../state';
import { Sim } from '../systems/Sim';
import { NO_INTENT } from '../systems/types';
import { DT, nav, world } from './bot';

/* Hands and the things they hold, measured on the finished skeleton: whatever a picture shows has to be true in centimetres. */
(globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/' };
const bin = fs.readFileSync('public/people/people.bin'); usePeople(JSON.parse(fs.readFileSync('public/people/people.json', 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer);
const at = (x: number, z: number, minutes: number) => { const s = newGameState(3); s.world.timeMinutes = minutes; s.player.position = { x, y: 0, z }; return new Sim(world, nav, s); };
const P: Pose = { speed: 0, phase: 0, t: 0, aim: 0, ride: false, gait: 0, down: 0, hurt: 0, talk: false, seat: false, carry: false, surrender: false, long: false, reload: 0, dodge: 0, turn: 0, tired: false } as unknown as Pose;
const look = (id: string) => [...NPCS, ...FOLK].find((n) => n.id === id)!.look;
const tip = (h: Human, side: number, f: number) => { const fem = h.fem ? 0.88 : 1, V = new THREE.Vector3(0, f === 4 ? -0.034 * fem : -[0.07, 0.08, 0.075, 0.058][f]! * 0.5 * fem, 0); return V.applyMatrix4(h.bones[finger(side, f, 1)]!.matrixWorld); };
/** Runs a saloon the way the renderer does and hands every posed person to `see`. */
function watch(g: Sim, sec: number, see: (o: { id: string; act: string; h: Human; sal: Saloon; t: number; pose: Partial<Pose> }) => void, music?: Music) {
  const sal = new Saloon(world), hs = new Map<string, Human>(), dt = 1 / 30, p = g.s.player.position; let t = 0;
  for (; t < sec; t += dt) {
    g.update(DT, NO_INTENT); g.update(DT, NO_INTENT); music?.update(g, dt, false, 'saloon'); sal.begin(p.x, p.z);
    for (const a of g.actors) {
      if (a.hidden || a.moving || Math.hypot(a.x - p.x, a.z - p.z) > 20) continue; const act = a.act ?? '', s = sal.spotAt(a.x, a.z), bar = act === 'counter' ? sal.barOf(a) : undefined; if (!bar && !(s && ['bar', 'drink', 'cards', 'piano', 'sit'].includes(act))) continue;
      let h = hs.get(a.id); if (!h) hs.set(a.id, (h = makeHuman(look(a.id)))); const y = world.ground(a.x, a.z); let pose: Partial<Pose>;
      if (bar) { const k = sal.keeper(a, h, bar, g, dt, false); h.root.position.set(a.x + k.dx, y, a.z + k.dz); h.root.rotation.y = k.yaw; pose = k; } else { h.root.position.set(s!.x, y, s!.z); h.root.rotation.y = s!.yaw; pose = { ...sal.seated(a, h, s, a.act!, g, dt, false, act === 'piano' ? music?.view : undefined), act: a.act, seat: true }; }
      poseHuman(h, { ...P, t, ...pose }, dt); h.root.updateMatrixWorld(true); see({ id: a.id, act, h, sal, t, pose });
    }
    for (const q of g.tables.tables.values()) sal.table(q);
  }
  return sal;
}

describe('the saloon', () => {
  it('knows a seat for every chair and a bar behind every counter with bottles', () => { expect(bars().length).toBeGreaterThanOrEqual(4); expect(spots().length).toBeGreaterThan(60); for (const s of spots()) { expect(Number.isFinite(s.top + s.edge)).toBe(true); if (s.kind !== 'seat') { expect(s.edge).toBeGreaterThan(0.1); expect(s.edge).toBeLessThan(0.6); } } });
  it('has glasses in hands while they are lifted, and never drives a hand through the bar', () => {
    const g = at(-13, 25, 19.2 * 60); let sunk = 0, lifted = 0, worst = 0, low = 9, sips = 0, bad = 0, frames = 0, lips = 9; const lv = new Map<string, number>();
    watch(g, 50, ({ id, act, h, sal, t }) => {
      if (t < 2) return; frames++; for (const i of [B.hdL, B.hdR]) { const e = h.bones[i]!.matrixWorld.elements; if (!Number.isFinite(e[12]! + e[13]! + e[14]!)) bad++; }
      const a = g.actor(id)!, s = sal.spotAt(a.x, a.z); if (!s?.glass || act === 'counter' || s.glass.out) return; const gl = s.glass, S = Math.sin(s.yaw), C = Math.cos(s.yaw), y = sal.floor(s);
      const mid = new THREE.Vector3(s.x + gl.at.p[0] * C + gl.at.p[2] * S, y + gl.at.p[1] + CUPS[gl.k].rest * Math.cos(gl.at.a), s.z - gl.at.p[0] * S + gl.at.p[2] * C);
      const up = gl.at.p[1] - gl.rest[1]; { const v = tip(h, 1, 1).y - y - s.top; low = Math.min(low, v); if (v < -0.02) sunk++; }
      if (up > 0.05) { lifted++; const c = [0, 1, 2, 4].map((f) => tip(h, 1, f)).reduce((q, v) => q.add(v), new THREE.Vector3()).multiplyScalar(0.25); const d = c.distanceTo(mid); worst = Math.max(worst, d); if (gl.at.a > 0.6) lips = Math.min(lips, new THREE.Vector3(0, 1.606 - 1.52, 0.106 + 0.008).applyMatrix4(h.bones[B.head]!.matrixWorld).distanceTo(new THREE.Vector3(mid.x, y + gl.at.p[1] + CUPS[gl.k].h * Math.cos(gl.at.a), mid.z))); }
      const l = lv.get(s.id); if (l !== undefined && gl.level < l) sips++; lv.set(s.id, gl.level);
    });
     expect(bad).toBe(0); expect(lifted).toBeGreaterThan(30); expect(sips).toBeGreaterThan(5); expect(worst).toBeLessThan(0.1); expect(lips).toBeLessThan(0.1); expect(low).toBeGreaterThan(-0.05); expect(sunk / frames).toBeLessThan(0.002);
  });
  it('shows every held card in a hand and lays it on the cloth', () => {
    const def = CARD_TABLES.find((t) => t.building === 'saloon')!, g = at(def.x + 2, def.z + 2, 19.2 * 60); let fan = 0, far = 0, n = 0, under = 9; const phases = new Set<string>();
    watch(g, 60, ({ id, act, h, sal, t }) => { if (act !== 'cards' || t < 2) return; const tb = g.tables.tables.get(def.id); if (!tb) return; phases.add(tb.phase); const y = world.ground(def.x, def.z); for (const c of sal.cards) under = Math.min(under, c.p.y - y); const me = tb.seats.find((s) => s.id === id); if (!me || tb.phase !== 'play' || (tb.fresh ?? 0) > 0) return; const hand = tip(h, 0, 4); for (const c of sal.cards.filter((q) => me.hand.includes(q.card) && q.card !== tb.pick && Math.hypot(q.p.x - def.x, q.p.z - def.z) < 1.4)) { n++; const d = c.p.distanceTo(hand); far = Math.max(far, d); if (d < 0.12) fan++; } });    expect(n).toBeGreaterThan(100); expect(fan / n).toBeGreaterThan(0.97); expect(under).toBeGreaterThan(0.69);
  });
  it('puts the fingers of the pianist on the keys that sound', () => {
    const tracks = JSON.parse(fs.readFileSync(new URL('../../public/music/tracks.json', import.meta.url), 'utf8')) as unknown, set = defaults(), m = new Music({ ready: false } as never, () => set); (m as unknown as { tracks: unknown; loading: unknown }).tracks = tracks; (m as unknown as { loading: unknown }).loading = Promise.resolve();
    const pn = PIANOS.find((p) => p.building === 'saloon')!, g = at(pn.x + 2, pn.z - 2, 19.2 * 60), C = Math.cos(pn.yaw), S = Math.sin(pn.yaw); const dy: number[] = [], dx: number[] = [], el: number[] = []; let wr = 9; const on: number[] = [];
    watch(g, 40, ({ act, h, t }) => { const v = m.view; if (act !== 'piano' || !v || t < 4) return; const y = world.ground(pn.x - S, pn.z - C) + 0.732; const tips = [0, 1].flatMap((s) => [0, 1, 2, 3, 4].map((f) => tip(h, s, f))).map((q) => ({ x: (q.x - pn.x) * C - (q.z - pn.z) * S, y: q.y - y, z: (q.x - pn.x) * S + (q.z - pn.z) * C })); for (const q of tips) { dy.push(q.y); } for (const k of v.down) { const c = [...tips].sort((a, b) => Math.abs(a.x - keyX(k)) - Math.abs(b.x - keyX(k)))[0]!; dx.push(Math.abs(c.x - keyX(k))); on.push(c.y); } for (const [e, u, w] of [[1, B.faL, B.hdL], [-1, B.faR, B.hdR]] as const) { const E = new THREE.Vector3().setFromMatrixPosition(h.bones[u]!.matrixWorld), W = new THREE.Vector3().setFromMatrixPosition(h.bones[w]!.matrixWorld); wr = Math.min(wr, W.y - y); el.push(E.y - W.y); void e; } }, m);
    const q = (l: number[], k: number) => [...l].sort((a, b) => a - b)[Math.floor(l.length * k)]!;
    expect(dy.length).toBeGreaterThan(1000); expect(q(dy, 0.02)).toBeGreaterThan(-0.02); expect(q(dy, 0.5)).toBeLessThan(0.03); expect(q(dx, 0.5)).toBeLessThan(0.02); expect(Math.abs(q(on, 0.5))).toBeLessThan(0.012); expect(q(el, 0.99)).toBeLessThan(0.12); expect(wr).toBeGreaterThan(0.03);
  });
  it('keeps the barkeeper behind the bar and lets nobody wait for ever', () => {
    const g = at(-13, 22, 19.2 * 60); let asked = 0, served = 0, out = 0; const was = new Map<string, boolean>(), acts = new Set<string>();
    watch(g, 110, ({ act, h, sal, pose }) => { if (act === 'counter') { const b = bars().find((q) => q.b.id === 'saloon')!, [, z] = houseAxes(b.b, h.root.position.x, h.root.position.z); if (z > b.back || z < b.shelf) out++; for (const k of sal.keepers.values()) { if (k.bottle) acts.add('bottle'); if (k.glass) acts.add('polish'); if (k.beer) acts.add('beer'); if (k.rag && !k.glass) acts.add('wipe'); } void pose; } for (const s of spots()) if (s.glass) { const w = !!s.glass.want; if (w && !was.get(s.id)) asked++; if (!w && was.get(s.id)) served++; was.set(s.id, w); } });
    expect(out).toBe(0); expect(asked).toBeGreaterThan(0); expect(served).toBeGreaterThan(0);
  });
});
