import * as THREE from 'three';
import { hash2 } from '../core/rng';
import { type Building } from '../world/layout';
import { Geo, MAT } from './geo';
import { holes, type Hole } from './interior';

/** The timber, stone and paint of the county. Every building colour is drawn toward the nearest of these. */
export const OLD = { darkWood: 0x392c24, oak: 0x89694b, weathered: 0x8c8980, red: 0x8d493b, stone: 0xa39983, brick: 0x925d48, rust: 0x51473c, shingle: 0x625a4c, plaster: 0xc1b29a, floor: 0x604a36 } as const;
const HUES = [OLD.darkWood, OLD.oak, OLD.weathered, OLD.red, OLD.stone, OLD.brick, OLD.plaster].map((h) => new THREE.Color(h)), A = new THREE.Color(), B = new THREE.Color();
/** Paint and timber that have stood in the sun: whatever colour a house once had has gone most of the way back to the palette. */
export function aged(c: number, k = 0.5): number {
  A.set(c); let best = HUES[0]!, d = 1e9; for (const h of HUES) { const e = (Math.sqrt(A.r) - Math.sqrt(h.r)) ** 2 + (Math.sqrt(A.g) - Math.sqrt(h.g)) ** 2 + (Math.sqrt(A.b) - Math.sqrt(h.b)) ** 2; if (e < d) { d = e; best = h; } }
  const l = A.r * 0.3 + A.g * 0.59 + A.b * 0.11; return A.lerp(B.setScalar(l), 0.22).lerp(best, k).getHex();
}
const H = (b: Building, n: number) => hash2(Math.round(b.x * 3), Math.round(b.z * 3), n);
const pick = <T,>(l: readonly T[], r: number): T => l[Math.min(l.length - 1, Math.floor(r * l.length))]!;
/** How a house is clad. Everything that is not stone, brick or logs is boards or plaster, and never the same twice in a row. */
export type Skin = 'lap' | 'batten' | 'plaster' | 'brick' | 'stone' | 'log' | 'none';
export function skinOf(b: Building): Skin {
  if (b.kind === 'mine') return 'none'; if (b.style === 'brick' || b.id === 'd_bank') return 'brick'; if (b.kind === 'sheriff') return 'stone'; if (b.style === 'log') return 'log';
  if (['stable', 'warehouse', 'shed', 'barracks', 'sawmill', 'workshop', 'smithy'].includes(b.kind) || b.style === 'barn' || b.style === 'workshop') return H(b, 41) < 0.72 ? 'batten' : 'lap';
  const r = H(b, 41); return b.kind === 'church' || b.kind === 'school' ? 'lap' : r < 0.6 ? 'lap' : r < 0.78 ? 'batten' : ['deco', 'home', 'cafe', 'bakery', 'doctor', 'office', 'telegraph'].includes(b.kind) ? 'plaster' : 'lap';
}
export const skinMat = (b: Building): number => ({ lap: b.trim > 0xa0a0a0 || H(b, 42) < 0.72 ? MAT.paint : MAT.plank, batten: MAT.plank, plaster: MAT.plaster, brick: MAT.brick, stone: MAT.stone, log: MAT.plank, none: MAT.plank })[skinOf(b)];
/** 0 a house that is looked after … 1 one that is only still standing. */
export const wearOf = (b: Building): number => Math.min(1, (b.story ? 0.25 : 0) + H(b, 43) ** 2 * (b.enter ? 0.55 : 0.95) + (['shed', 'mine', 'warehouse'].includes(b.kind) ? 0.2 : 0));
/** Nobody has lived here for years: boarded windows, boards gone, a door that no longer shuts. */
export const derelict = (b: Building): boolean => !b.enter && !b.home && !b.story && !b.sign && b.kind === 'deco' && b.id !== 'd_bank' && H(b, 44) < 0.16;
/** Tin roofs came with the railway; the rest is split shingle. */
export const roofOf = (b: Building): [mat: number, color: number] => (b.roof !== 'front' && b.kind !== 'church' && H(b, 45) < 0.24 ? [MAT.tin, pick([0x7d7a74, 0x6f655a, 0x857a6c], H(b, 46))] : [MAT.shingle, b.kind === 'church' ? 0x5a5a56 : pick([OLD.shingle, 0x6e6250, 0x574e42, 0x6a5c4c], H(b, 47))]);

/** Openings of the outer walls, upper floor and closed houses included: the cladding is cut around them. */
export function openings(b: Building): Hole[] {
  const { w, d } = b, hd = d / 2, out: Hole[] = b.enter ? holes(b).map((h) => ({ ...h, y0: h.door ? h.y0 : h.y0 - 0.1, y1: h.y1 + 0.08, w: h.w + (h.door ? 0.1 : 0.2) })) : [], fx = b.enter ? (w / 2 + b.doorW / 2) / 2 : (w / 2) * 0.58, W = (side: Hole['side'], c: number, y = 1.7, ww = 1.2, hh = 1.5) => out.push({ side, c, w: ww, y0: y - hh / 2, y1: y + hh / 2 });
  if (!b.enter) { out.push({ side: 'f', c: 0, w: b.kind === 'church' ? 1.8 : 1.3, y0: 0, y1: b.kind === 'church' ? 2.8 : 2.5, door: true }); if (b.kind !== 'stable' || w > 14) for (const s of [-1, 1]) if (b.style === 'shopfront') W('f', s * fx, 1.55, 1.95, 2.4); else W('f', s * fx); for (const s of ['l', 'r'] as const) { W(s, -d * 0.18); if (d > 10) W(s, d * 0.24); } }
  if (b.floors === 2) for (const x of [-fx, 0, fx]) W('f', x, 4.6); if (b.kind === 'hotel') for (const s of ['l', 'r'] as const) W(s, -d * 0.2, 4.6, 1.4, 1.65); if (b.kind === 'church') for (const s of ['l', 'r'] as const) W(s, 1, 2.2, 1.0, 2.25);
  void hd; return out;
}
/** Boards of one wall. `at` is where the wall's face lies, `half` its half width; `side` is seen from inside as in interior.ts. */
function clad(g: Geo, b: Building, side: Hole['side'], half: number, y0: number, y1: number, at: number, list: Hole[], color: number, wear: number, seed: number, skin: 'lap' | 'batten') {
  const front = side === 'f' || side === 'b', sg = side === 'f' || side === 'r' ? 1 : -1, ry = side === 'f' ? 0 : side === 'b' ? Math.PI : side === 'r' ? Math.PI / 2 : -Math.PI / 2, own = list.filter((h) => h.side === side), r = (i: number, j: number) => hash2(i + seed * 131, j + seed * 17, 47);
  const put = (c: number, y: number, len: number, hh: number, t: number, col: number, tilt: number, v?: 1) => { const x = front ? c : sg * at, z = front ? sg * at : c; g.lap(x, y, z, len, hh, t, col, { ry, rz: tilt, ...(v ? { v } : {}) }); };
  const shade = (i: number, j: number) => { A.set(color); const k = r(i, j); A.offsetHSL(0, 0, (r(j, i + 3) - 0.5) * 0.07); if (k < 0.03 + wear * 0.12) A.lerp(B.set(k < 0.02 ? OLD.oak : OLD.weathered), 0.7); return A.getHex(); };
  if (skin === 'batten') { const n = Math.round((half * 2) / 0.34); for (let i = 0; i <= n; i++) { const c = -half + (i / n) * half * 2; if (r(i, 1) < wear * 0.1) continue; let lo = y0; const cuts = own.filter((h) => Math.abs(h.c - c) < h.w / 2 + 0.05).sort((p, q) => p.y0 - q.y0); for (const h of [...cuts, { y0: y1, y1 }]) { if (h.y0 - lo > 0.15) put(c, (lo + h.y0) / 2, 0.055 + r(i, 2) * 0.02, h.y0 - lo, 0.026, shade(i, 3), (r(i, 4) - 0.5) * 0.012 * (1 + wear * 3), 1); lo = Math.max(lo, h.y1); } } return; }
  const e = 0.165 + H(b, 48) * 0.075, rows = Math.ceil((y1 - y0) / e);
  for (let j = 0; j < rows; j++) {
    const lo = y0 + j * e, hh = Math.min(e * 1.07, y1 - lo); if (hh < 0.04) break; let x = -half; const cuts = own.filter((h) => h.y0 < lo + e * 0.75 && h.y1 > lo + e * 0.25).sort((p, q) => p.c - q.c), free: [number, number][] = []; for (const h of cuts) { free.push([x, h.c - h.w / 2]); x = h.c + h.w / 2; } free.push([x, half]);
    for (const [a, c] of free) { let p = a, i = 0; while (c - p > 0.05) { const l = Math.min(c - p, 1.9 + r(j * 7 + i, 11 + Math.round(a)) * 2.6), len = c - p - l < 0.5 ? c - p : l, q = r(j * 13 + i, 5 + Math.round(a * 2)); i++; if (q > wear * 0.055) put(p + len / 2, lo + hh / 2, len - 0.012, hh, 0.02 + r(j, i) * 0.013, shade(j, i + 20), q > 1 - wear * 0.05 ? (q - 0.5) * 0.06 : (r(j, i + 9) - 0.5) * 0.0035); p += len; } }
  }
}
/** Cladding, corner stones, cracked plaster and gable boards: the walls as they are seen from the street. */
export function dress(g: Geo, b: Building, T: number) {
  const { w, d, h } = b, hw = w / 2, hd = d / 2, c = aged(b.color), trim = aged(b.trim, 0.4), skin = skinOf(b), wear = derelict(b) ? 1 : wearOf(b), list = openings(b), sides = ['f', 'b', 'l', 'r'] as const, dark = A.set(c).multiplyScalar(0.86).getHex();
  if (skin === 'lap' || skin === 'batten') {
    g.use(skinMat(b)); sides.forEach((s, i) => clad(g, b, s, (s === 'f' || s === 'b' ? hw : hd) + T / 2, 0.02, h, (s === 'f' || s === 'b' ? hd : hw) + T / 2, list, s === 'f' || s === 'b' ? c : dark, wear, i + 1, skin));
    if (b.roof === 'front') clad(g, b, 'f', hw + 0.24, h + 0.02, h + 1.84, hd + 0.25, [], c, wear, 9, skin);
    else if (b.roof === 'gable') { // Boards in the gable, each row a little shorter than the one below
      const rh = w * 0.3, e = 0.2; for (const s of ['f', 'b'] as const) for (let y = 0; y < rh - 0.15; y += e) clad(g, b, s, hw * (1 - (y + e) / rh), h + y, h + y + e, hd + 0.005, y > rh * 0.45 - 0.5 && y < rh * 0.45 + 0.42 && s === 'f' && b.kind !== 'church' ? [{ side: 'f', c: 0, w: b.kind === 'stable' ? 1.8 : 0.9, y0: 0, y1: 99 }] : [], s === 'f' ? c : dark, wear, 12 + Math.round(y * 9), 'lap');
    }
  } else if (skin === 'brick') { // Corner stones and a stone course above every opening
    g.use(MAT.stone); for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = 0.05, i = 0; y < h - 0.3; y += 0.36, i++) { const l = i % 2 ? 0.52 : 0.34; g.bx(sx * (hw + T / 2 - l / 2 + 0.05), y, sz * (hd + T / 2 + 0.012), l, 0.33, 0.06, OLD.stone, { j: (hash2(i, sx + sz * 3, 5) - 0.5) * 0.07 }).bx(sx * (hw + T / 2 + 0.012), y, sz * (hd + T / 2 - (i % 2 ? 0.34 : 0.52) / 2 + 0.05), 0.06, 0.33, i % 2 ? 0.34 : 0.52, OLD.stone, { j: (hash2(i, sx - sz * 3, 6) - 0.5) * 0.07 }); }
    for (const o of list) { const f = o.side === 'f' || o.side === 'b', s = o.side === 'f' || o.side === 'r' ? 1 : -1, a = (f ? hd : hw) + T / 2 + 0.02; if (o.y1 < h - 0.35) for (let i = -2; i <= 2; i++) { const p = o.c + (i * (o.w + 0.3)) / 5; if (f) g.bx(p, o.y1 + 0.1 + (i === 0 ? 0.03 : 0), s * a, (o.w + 0.3) / 5 - 0.02, 0.3, 0.07, OLD.stone, { j: i * 0.012 }); else g.bx(s * a, o.y1 + 0.1, p, 0.07, 0.3, (o.w + 0.3) / 5 - 0.02, OLD.stone, { j: i * 0.012 }); } }
  } else if (skin === 'plaster') { // Beam ends of the ceiling show under the eaves, the foot of the wall is thickened
    g.use(MAT.plaster).bx(0, 0, 0, w + T + 0.12, 0.42, d + T + 0.12, dark); for (const o of list) if (o.door && o.side === 'f') g.bx(o.c, 0, hd + T / 2, o.w + 0.05, 0.43, 0.14, OLD.darkWood); g.use(MAT.plank); for (let x = -hw + 0.5; x < hw - 0.2; x += 0.95) g.cyl(x, h - 0.42, hd + T / 2 + 0.12, 0.075, 0.08, 0.34, OLD.oak, { rx: Math.PI / 2, j: (hash2(Math.round(x * 9), 3, 8) - 0.5) * 0.08 }, 7);
  }
  g.use(MAT.plank); void trim;
}
/** Door of a closed house: panels, a frame with a transom or a hood, a knob and a worn step. */
export function door(g: Geo, gl: Geo, b: Building, z: number) {
  const v = Math.floor(H(b, 51) * 4), c = pick([OLD.darkWood, 0x5b4632, 0x4d5348, 0x6b3b30, 0x4a4f55], H(b, 52)), trim = aged(b.trim, 0.4), W = 1.04, off = derelict(b) ? 0.16 : 0;
  g.use(MAT.paint).bx(-W / 2 - 0.09, 0.05, z, 0.14, 2.3, 0.14, trim).bx(W / 2 + 0.09, 0.05, z, 0.14, 2.3, 0.14, trim).bx(0, 2.32, z + 0.02, W + 0.4, 0.14, 0.18, trim);
  g.use(MAT.plank).bx(off, 0.1, z + off * 0.5, W, 2.2, 0.07, c, { ry: off * 2, v: 1 }); const P = A.set(c).multiplyScalar(0.72).getHex(), Q = A.set(c).multiplyScalar(1.25).getHex();
  if (off) return; g.use(MAT.paint); if (v === 0) for (const s of [-1, 1]) g.box(s * 0.25, 0.62, z + 0.045, 0.36, 0.72, 0.03, P).box(s * 0.25, 1.62, z + 0.045, 0.36, 0.96, 0.03, P); else if (v === 1) { g.box(0, 0.62, z + 0.045, 0.8, 0.7, 0.03, P); gl.box(0, 1.62, z + 0.05, 0.72, 0.9, 0.02, glow(b, 90)); g.box(0, 1.62, z + 0.065, 0.04, 0.9, 0.02, Q).box(0, 1.62, z + 0.065, 0.72, 0.04, 0.02, Q); } else if (v === 2) { for (let i = 0; i < 6; i++) g.box(-0.42 + i * 0.168, 1.2, z + 0.042, 0.012, 2.1, 0.012, P); g.box(0, 0.5, z + 0.055, 0.96, 0.13, 0.03, Q).box(0, 1.9, z + 0.055, 0.96, 0.13, 0.03, Q).box(0, 1.2, z + 0.05, 1.62, 0.12, 0.025, Q, { rz: 0.98 }); } else for (let i = 0; i < 4; i++) g.box(0, 0.42 + i * 0.52, z + 0.045, 0.78, 0.36, 0.03, P);
  g.use(MAT.iron).ell(W / 2 - 0.1, 1.08, z + 0.09, 0.03, 0.03, 0.03, 0x9a7a42, {}, 8).box(W / 2 - 0.1, 1.06, z + 0.045, 0.06, 0.2, 0.012, OLD.rust); for (const y of [0.42, 1.2, 1.98]) g.box(-W / 2 + 0.06, y, z + 0.045, 0.14, 0.05, 0.012, OLD.rust);
}
/** Brightness code of a pane: 1 burns all night, anything less goes out at its own hour (see the glass material). */
export function glow(b: Building, n: number): number { const v = Math.round((0.06 + H(b, 60 + n) * 0.86) * 255); return (v << 16) | (v << 8) | v; }
/** Two to five small things nobody else's house has in the same place. All of them hug the wall, so nobody walks into them. */
export function extras(g: Geo, gl: Geo, b: Building, porch: boolean) {
  const { w, d, h } = b, hw = w / 2, hd = d / 2, T = 0.14, f = hd + T, R = (n: number) => H(b, 70 + n), I = OLD.rust, trim = aged(b.trim, 0.4), side = R(0) < 0.5 ? -1 : 1, sx = side * (hw + T), list: (() => void)[] = [
    () => { g.use(MAT.tin).cyl(side * (hw + 0.24), h / 2, -hd + 0.4, 0.055, 0.055, h, 0x7f786c, {}, 8).cyl(side * (hw + 0.24), 0.12, -hd + 0.52, 0.05, 0.055, 0.3, 0x7f786c, { rx: -1 }, 8); for (const y of [0.8, h - 0.6]) g.box(side * (hw + 0.2), y, -hd + 0.4, 0.14, 0.04, 0.14, I); },
    () => { g.use(MAT.plank); for (const s of [-0.2, 0.2]) g.box(side * (hw + 0.34), h * 0.52, d * 0.05 + s, 0.05, h * 1.02, 0.05, OLD.oak, { rz: side * 0.1 }); for (let i = 0; i < Math.floor(h / 0.36); i++) g.box(side * (hw + 0.34 + (h * 0.5 - i * 0.36) * 0.1), 0.24 + i * 0.36, d * 0.05, 0.035, 0.035, 0.42, OLD.oak); },
    () => { g.use(MAT.bark); for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - (r % 2); i++) g.cyl(side * (hw + 0.42), 0.1 + r * 0.16, -d * 0.36 + i * 0.17 + (r % 2) * 0.085, 0.075 + hash2(i, r, 4) * 0.015, 0.08, 0.5, 0x7a6248, { rz: Math.PI / 2, j: (hash2(r, i, 6) - 0.5) * 0.1 }, 7); },
    () => { g.use(MAT.iron).cyl(sx + side * 0.12, h * 0.56, -d * 0.36, 0.07, 0.07, h * 0.9, 0x3f3a35, {}, 9).cyl(sx, h * 0.12 + 0.4, -d * 0.36, 0.07, 0.07, 0.3, 0x3f3a35, { rz: Math.PI / 2 }, 9).cyl(sx + side * 0.12, h * 1.02 + 0.1, -d * 0.36, 0.16, 0.05, 0.12, 0x3f3a35, {}, 9); },
    () => { g.use(MAT.paper); for (let i = 0; i < 3; i++) g.box(-0.98 - i * 0.02 + (i % 2) * 0.3 - (b.enter ? b.doorW / 2 - 0.4 : 0), 1.45 + (i % 2) * 0.24 - i * 0.05, f + 0.05 + i * 0.003, 0.24, 0.32, 0.006, pick([0xd2c39c, 0xc4b48c, 0xddd0ae], R(i + 5)), { rz: (hash2(i, 2, 3) - 0.5) * 0.16 }); g.use(MAT.plain); for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) g.box(-0.98 - i * 0.02 + (i % 2) * 0.3 - (b.enter ? b.doorW / 2 - 0.4 : 0), 1.55 + (i % 2) * 0.24 - i * 0.05 - k * 0.055, f + 0.055 + i * 0.003, k ? 0.17 : 0.2, k ? 0.012 : 0.035, 0.003, 0x3a2f26); },
    () => { g.use(MAT.iron); const x = (b.enter ? b.doorW / 2 : 0.55) + 0.32; g.box(x, 2.14, f + 0.12, 0.04, 0.04, 0.26, I).cyl(x, 1.94, f + 0.22, 0.075, 0.085, 0.03, I, {}, 8).cyl(x, 2.12, f + 0.22, 0.02, 0.085, 0.06, I, {}, 8); gl.cyl(x, 2.02, f + 0.22, 0.05, 0.055, 0.14, 0xffffff, {}, 9); },
    () => { g.use(MAT.plank).bx(-hw * 0.3, 0.42, porch ? hd + 0.42 : f + 0.3, 1.5, 0.05, 0.34, OLD.oak); for (const s of [-1, 1]) g.bx(-hw * 0.3 + s * 0.6, 0.08, porch ? hd + 0.42 : f + 0.3, 0.06, 0.35, 0.28, OLD.darkWood); if (hw < 3) return; g.box(-hw * 0.3, 0.76, porch ? hd + 0.26 : f + 0.13, 1.5, 0.24, 0.04, OLD.oak); },
    () => { g.use(MAT.tin).box(side * hw * 0.35, 1.0, -f - 0.05, 1.3, 0.75, 0.02, 0x857a6c, { rz: 0.03 }).use(MAT.iron); for (const p of [-0.6, 0.6]) for (const q of [-0.33, 0.33]) g.cyl(side * hw * 0.35 + p, 1.0 + q, -f - 0.065, 0.014, 0.014, 0.01, I, { rx: Math.PI / 2 }, 6); },
    () => { g.use(MAT.iron); const y = b.enter ? 2.72 : 2.5; for (let i = 0; i < 9; i++) { const a = -0.6 + (i / 8) * 4.34; g.box(Math.cos(a) * 0.075, y + 0.06 + Math.sin(a) * 0.09 * -1, f + 0.06, 0.028, 0.034, 0.014, 0x5f5a54, { rz: -a }); } },
    () => { g.use(MAT.plank); const n = 3 + Math.floor(R(8) * 3); for (let i = 0; i < n; i++) g.box(side * (hw + T + 0.08 + i * 0.045), 1.15, d * 0.33 - i * 0.05, 0.03, 2.3, 0.16, pick([OLD.oak, OLD.weathered, 0x9c7f5c], hash2(i, n, 3)), { rz: side * (0.1 + i * 0.012) }); },
    () => { g.use(MAT.leather); for (let i = 0; i < 2; i++) { const z = d * 0.36 - i * 0.5; for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283; g.box(sx + side * 0.05, 1.5 + Math.cos(a) * 0.2, z + Math.sin(a) * 0.13, 0.03, 0.055, 0.03, 0x4a3322, { rx: a }); } g.use(MAT.iron).cyl(sx + side * 0.03, 1.72, z, 0.012, 0.012, 0.1, I, { rz: Math.PI / 2 }, 5).use(MAT.leather); } },
  ];
  const n = 3 + Math.floor(R(1) * 3); let i = Math.floor(R(2) * list.length); const st = 1 + Math.floor(R(3) * 4); for (let k = 0; k < n; k++) { list[i % list.length]!(); i += st; if (k === 5) i++; } void trim; g.use(MAT.paint);
}
/** Boards nailed across a window nobody looks out of any more. */
export function boardUp(g: Geo, x: number, y: number, z: number, side: boolean, seed: number) { const o = side ? Math.sign(x) : 1; g.use(MAT.boards); for (let i = 0; i < 4; i++) { const t = (hash2(seed, i, 3) - 0.5) * 0.24, yy = y - 0.48 + i * 0.32, c = i % 2 ? OLD.weathered : 0x7d7464; if (side) g.box(x + o * 0.23, yy, z, 0.03, 0.17, 1.5, c, { rx: t }); else g.box(x, yy, z + 0.23, 1.5, 0.17, 0.03, c, { rz: t }); } g.use(MAT.paint); }

/** Names, trades and boasts painted straight on a wall. All of them invented for this county. */
const ADS = ['HOLLIS & DANE|DRY GOODS · BOOTS · TWINE', "MAGPIE'S|STOMACH BITTERS", 'OLD CALLOWAY|STRAIGHT RYE', "BRANDT'S STOVE OIL|BURNS CLEAN", 'PELL & SONS|SEED · FEED · FENCE', 'BLUE HERON|FINE CUT TOBACCO', "WIDOW TARR'S|LYE SOAP", 'COUNTY ICE CO.|DELIVERED BY NOON'] as const;
export const adOf = (b: Building): string | undefined => (b.poi && !b.home && b.d > 8.5 && ['lap', 'brick'].includes(skinOf(b)) && !derelict(b) && H(b, 55) < 0.3 ? pick(ADS, H(b, 56)) : undefined);
const LETTERS = [{ bg: '#d3c6a4', fg: '#34241a', sh: '#a2432f', trim: '#6c3a2a' }, { bg: '#2f2923', fg: '#c9ab70', sh: '#5a4630', trim: '#a58a55' }, { bg: '#6f3529', fg: '#e2d3ae', sh: '#32180f', trim: '#d0b98a' }, { bg: '#c4b48f', fg: '#2f3d3c', sh: '#8d7a58', trim: '#2f3d3c' }, { bg: '#4b5447', fg: '#ddd0ac', sh: '#242b22', trim: '#b8a577' }, { bg: '#8b8472', fg: '#241d17', sh: '#b7ae97', trim: '#3a3026' }] as const;
/** A signboard as a man with a brush and a level eye would have made it: boards, two coats, a shadow on the letters and years of sun. */
export function paintSign(text: string, seed: number, W = 1024, Hh = 192, wall = false): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d')!, r = (i: number) => hash2(seed, i, 81), st = LETTERS[Math.floor(r(1) * LETTERS.length)]!, [head, sub] = text.split('|') as [string, string?], fg = wall ? pick(['#efe6cc', '#2b211a', '#e0cf9f'], r(2)) : st.fg;
  if (!wall) { x.fillStyle = st.bg; x.fillRect(0, 0, W, Hh); for (let j = 0; j < 4; j++) { x.fillStyle = `rgba(${r(j + 5) > 0.5 ? '255,240,210' : '20,12,6'},${0.03 + r(j + 9) * 0.06})`; x.fillRect(0, (j * Hh) / 4, W, Hh / 4); x.fillStyle = 'rgba(15,9,5,.5)'; x.fillRect(0, (j * Hh) / 4, W, 2); } }
  const line = (t: string, y: number, max: number, hh: number, big: boolean) => {
    const sp = big ? 1 + Math.floor(r(3) * 3) * 3 : 5; let size = hh; const font = () => (x.font = `${big ? 700 : 600} ${size}px "Old Standard TT", Rockwell, Georgia, serif`); font(); const wide = () => [...t].reduce((s, q) => s + x.measureText(q).width + sp, 0); while (wide() > max && size > 16) { size -= 2; font(); } let px = W / 2 - wide() / 2; x.textBaseline = 'middle'; x.textAlign = 'left';
    [...t].forEach((q, i) => { const a = (hash2(seed + i, t.length, 82) - 0.5) * 0.022, dy = (hash2(seed, i + 30, 83) - 0.5) * size * 0.035; x.save(); x.translate(px, y + dy); x.rotate(a); if (big && !wall) { x.fillStyle = st.sh; x.fillText(q, size * 0.055, size * 0.055); } x.fillStyle = fg; x.fillText(q, 0, 0); x.restore(); px += x.measureText(q).width + sp; });
  };
  if (!wall) { x.strokeStyle = st.trim; x.lineWidth = 6; x.strokeRect(12, 12, W - 24, Hh - 24); if (r(4) > 0.45) { x.lineWidth = 2; x.strokeRect(24, 24, W - 48, Hh - 48); } const v = Math.floor(r(6) * 3); if (v === 1) for (const s of [0, 1]) { x.save(); x.translate(s ? W - 62 : 62, Hh / 2); x.fillStyle = st.trim; for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(14, -12, 27, 0); x.quadraticCurveTo(14, 12, 0, 0); x.fill(); } x.restore(); } else if (v === 2) { x.fillStyle = st.trim; for (const s of [0, 1]) { x.save(); x.translate(s ? W - 66 : 66, Hh / 2); x.scale(s ? -1 : 1, 1); x.beginPath(); x.moveTo(-20, -5); x.lineTo(18, -5); x.lineTo(18, -14); x.lineTo(36, 0); x.lineTo(18, 14); x.lineTo(18, 5); x.lineTo(-20, 5); x.fill(); x.restore(); } } }
  if (sub) { line(head, Hh * 0.37, W * 0.88, Hh * 0.5, true); line(sub, Hh * 0.76, W * 0.84, Hh * 0.23, false); } else line(head, Hh * 0.53, W * (wall ? 0.9 : 0.8), Hh * 0.66, true);
  // Sun, sand and rain: scratches along the grain, runs of dirt, places where the coat has gone
  for (let i = 0; i < 260; i++) { const a = r(i + 100), y = r(i + 400) * Hh; x.fillStyle = wall ? 'rgba(0,0,0,1)' : `rgba(${a > 0.5 ? '226,214,186' : '40,30,22'},${0.05 + r(i + 700) * 0.22})`; if (wall) x.globalCompositeOperation = 'destination-out'; x.fillRect(a * W * 1.1 - 40, y, 10 + r(i + 900) * 90, 1 + r(i + 1100) * 2.4); } x.globalCompositeOperation = 'source-over';
  if (!wall) for (let i = 0; i < 9; i++) { const px = r(i + 1300) * W, g = x.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, 'rgba(35,24,14,.3)'); g.addColorStop(1, 'rgba(35,24,14,0)'); x.fillStyle = g; x.fillRect(px, 0, 5 + r(i + 1400) * 16, Hh); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
