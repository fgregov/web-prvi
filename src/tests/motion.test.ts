import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { NPCS } from '../content/npcs';
import { makeHuman, poseHuman, strideOf, type Pose } from '../render/human';
import { STRIDE, makeHorse, poseHorse } from '../render/models';
import { useHorse } from '../render/animals';
import { B, Ex, HP, usePeople } from '../render/people';
import { gaitFor, type Gait } from '../systems/Sim';

const hb = readFileSync('public/people/horse.bin'); useHorse(JSON.parse(readFileSync('public/people/horse.json', 'utf8')), hb.buffer.slice(hb.byteOffset, hb.byteOffset + hb.byteLength) as ArrayBuffer);
const bin = readFileSync('public/people/cast.bin'); usePeople(JSON.parse(readFileSync('public/people/cast.json', 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer);
const DT = 1 / 60, P: Pose = { speed: 0, phase: 0, t: 0, aim: 0, ride: false, gait: 0, down: 0, hurt: 0, talk: false, seat: false, carry: false, surrender: false, long: false, reload: 0, dodge: 0, turn: 0, tired: false }, at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
/** Metres that something slides per second while it is on the ground. */
function slide(n: number, step: (i: number) => THREE.Vector3[], floor: number): number { let last: THREE.Vector3[] = [], s = 0, c = 0; for (let i = 0; i < n; i++) { const p = step(i); if (i > 40) p.forEach((q, k) => { const l = last[k]; if (l && l.y < floor && q.y < floor) { s += Math.hypot(q.x - l.x, q.z - l.z); c++; } }); last = p; } expect(c).toBeGreaterThan(20); return s / (c * DT); }
const people = ['eleanor', 'ben', 'silas'].map((id) => NPCS.find((n) => n.id === id)!.look);
describe('feet stay where they are put', () => {
  it.each([0.7, 1.4, 2.2, 3.5, 5.5])('walking and running at %s m/s', (v) => {
    for (const l of people) { const h = makeHuman(l); let ph = 0; const s = slide(200, (i) => { ph += (v * DT) / (strideOf(v / h.k, h.style.stride) * h.k); h.root.position.set(0, 0, i * v * DT); poseHuman(h, { ...P, speed: v, phase: ph * Math.PI * 2, t: i * DT }, DT); h.root.updateMatrixWorld(true); return [at(h.bones[B.toL]!), at(h.bones[B.toR]!)]; }, (HP[B.toL]![1] + 0.006) * h.k); expect(s, `${v}`).toBeLessThan(v * 0.06); }
  });
  it('turning on the spot takes steps instead of spinning', () => {
    const h = makeHuman(people[1]!), a: THREE.Vector3[] = []; let moved = 0, still = 0; for (let i = 0; i < 240; i++) { h.root.rotation.y = Math.min(1.6, i * DT * 0.8); poseHuman(h, { ...P, t: i * DT }, DT); h.root.updateMatrixWorld(true); const q = at(h.bones[B.ftL]!); if (a.length) { if (q.distanceTo(a.at(-1)!) < 0.002) still++; else moved++; } a.push(q); }
    expect(moved).toBeGreaterThan(20); expect(still).toBeGreaterThan(moved);
  });
  it('feet find the ground on a slope and on a step', () => {
    const h = makeHuman(people[1]!), g = (_x: number, z: number) => (z > 0 ? 0.18 : 0); for (let i = 0; i < 90; i++) { h.root.rotation.y = Math.PI / 2; poseHuman(h, { ...P, t: 0, ground: g }, DT); } h.root.updateMatrixWorld(true); const y = [at(h.bones[B.ftL]!), at(h.bones[B.ftR]!)]; for (const q of y) expect(q.y - g(q.x, q.z)).toBeCloseTo(0.09, 1); expect(Math.abs(y[0]!.y - y[1]!.y)).toBeGreaterThan(0.12);
  });
  it.each([['walk', 1.9], ['trot', 4.2], ['canter', 7], ['gallop', 12], ['sprint', 13.7]] as [Gait, number][])('hooves at a %s', (gait, v) => {
    const q = makeHorse({ color: 0x5a3a28, mane: 0x1f1712, saddle: true }); if (gait !== 'sprint') expect(gaitFor(v)).toBe(gait); const base = q.more!.limbs[0]!.ank[1]; let n = 0;
    const s = slide(200, (i) => { n = i; q.root.position.set(0, 0, i * v * DT); q.root.updateMatrixWorld(true); poseHorse(q, { speed: v, gait, phase: (i * v * DT) / STRIDE[gait], t: i * DT, graze: 0 }, DT); q.root.updateMatrixWorld(true); return q.more!.ft.map(at); }, base + 0.012); expect(n).toBe(199); expect(s).toBeLessThan(v * 0.09);
  });
});
describe('hands reach what they hold', () => {
  it('puts the wrist on the target', () => { const h = makeHuman(people[0]!), p = [0.22, 1.15, 0.36] as const; for (let i = 0; i < 120; i++) poseHuman(h, { ...P, gL: { p, f: [0, 0, 1], n: [0, -1, 0], hand: 'keys' } }, DT); h.root.updateMatrixWorld(true); const q = h.root.worldToLocal(at(h.bones[B.hdL]!)); expect(q.distanceTo(new THREE.Vector3(...p))).toBeLessThan(0.02); const d = new THREE.Vector3(0, -1, 0).applyQuaternion(h.bones[B.hdL]!.getWorldQuaternion(new THREE.Quaternion())); expect(d.z).toBeGreaterThan(0.98); });
  it('never bends an elbow the wrong way', () => { const h = makeHuman(people[1]!); for (let x = -0.3; x <= 0.5; x += 0.1) for (let y = 0.7; y < 1.7; y += 0.12) for (let z = 0.15; z < 0.5; z += 0.12) { h.reach[0] = 1; poseHuman(h, { ...P, gL: { p: [x, y, z] } }, DT); const e = h.bones[B.faL]!.rotation.x; expect(e).toBeLessThanOrEqual(0.001); } });
});
describe('faces', () => {
  it('opens the jaw, purses the lips and follows with the eyes', () => { const h = makeHuman(people[0]!); for (let i = 0; i < 60; i++) poseHuman(h, { ...P, talk: true, look: [2, 1.6, 2], mouth: { jaw: 0.9, up: 0.3, lo: 0.5, wide: -1, press: 0, level: 0.6 } }, DT); expect(h.bones[B.jaw]!.rotation.x).toBeGreaterThan(0.12); expect(h.look[0]).toBeGreaterThan(0.5); const e = h.expr.slice(); expect(e[Ex.jaw]).toBeGreaterThan(0.7); expect(e[Ex.pucker]).toBeGreaterThan(0.6); for (let i = 0; i < 60; i++) poseHuman(h, { ...P, mouth: { jaw: 0, up: 0, lo: 0, wide: 1, press: 0, level: 0 } }, DT); expect(h.expr[Ex.wide]).toBeGreaterThan(0.5); expect(h.expr[Ex.pucker]).toBeLessThan(0.02); expect(h.expr[Ex.jaw]).toBeLessThan(0.02); expect(h.bones[B.jaw]!.rotation.x).toBeLessThan(0.01); });
});
