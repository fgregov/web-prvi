import type { Roads } from './roads';
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { hash2, noise2 } from '../core/rng';
import { BUILDINGS, doorYaw, FIELDS } from '../world/layout';
import { regionMix } from '../world/outlands';
import type { PlantKind, World } from '../world/World';

import { bladesGeo, cardGeo, tuftGeo, flowerGeo, grassMaterial, leafMaterial, pebbleGeo, plantGeo } from './flora';
import { litMaterial, surfaceMaterial, veg } from './material';

/** The six countries of the county, by what grows there. */
export const BIOMES = ['plains', 'dry', 'meadow', 'river', 'desert', 'autumn'] as const;
export type Biome = (typeof BIOMES)[number];
/** Shadow, dark, base, highlight and dry tips. Muted and earthy on purpose: no lawn anywhere. */
export const PALETTE: Record<Biome, readonly [number, number, number, number, number]> = {
  plains: [0x354326, 0x536437, 0x77864b, 0xa3a46b, 0xc1b486], dry: [0x474228, 0x6b6238, 0x918750, 0xb3a167, 0xcab78a], meadow: [0x2f3f26, 0x4b5f35, 0x6b7f49, 0x939e63, 0xb5ad7d],
  river: [0x2d3e25, 0x485d31, 0x687d43, 0x8f9d58, 0xb0ab76], desert: [0x55472f, 0x776640, 0x988658, 0xb7a274, 0xcebb91], autumn: [0x483a23, 0x6e552f, 0x937542, 0xb38d50, 0xc7ab7a],
};
/** How much a place belongs to each biome; the shares add up to one. */
export function biomeAt(w: World, x: number, z: number, out: Float32Array<ArrayBuffer> = new Float32Array(6)): Float32Array<ArrayBuffer> {
  const q = regionMix(x, z), m = Math.min(1, q.north + q.hollow + q.longgrass + q.riverlands + q.plains + q.redstone), inner = 1 - m;
  const east = clamp((x - 40) / 380, 0, 1) * clamp((z + 380) / 280, 0, 1) * (1 - smooth(780, 1000, z) * (1 - smooth(380, 660, x))), north = clamp((-z - 170) / 420, 0, 1), n = noise2(x / 190, z / 190, 61), rv = w.terrain.riverAt(x, z), wet = 0.8 * (1 - smooth(16, 74, rv));
  const desert = q.redstone + inner * east * 0.85, dry = q.plains * 0.62 + inner * (1 - east) * 0.25 + q.longgrass * 0.12, high = q.north + q.hollow * 0.8 + inner * north * (1 - east), autumn = Math.min(1, high + q.riverlands * 0.35) * smooth(0.5, 0.63, n), meadow = high * (1 - smooth(0.5, 0.63, n)) * 0.85, river = q.riverlands * 0.6, sum = desert + dry + autumn + meadow + river, k = (1 - wet) / Math.max(1, sum);
  out[1] = dry * k; out[2] = meadow * k; out[3] = river * k + wet; out[4] = desert * k; out[5] = autumn * k; out[0] = Math.max(0, 1 - out[1] - out[2] - out[3] - out[4] - out[5]); return out;
}
const COLS = BIOMES.map((b) => PALETTE[b].map((h) => new THREE.Color(h)));
/** One step of the palette (0 shadow … 4 dry tips, fractions blend) in the mix of biomes given. */
export function tone(b: Float32Array, step: number, out: THREE.Color): THREE.Color {
  const i = Math.min(3, Math.floor(step)), t = step - i; let r = 0, g = 0, bl = 0;
  for (let k = 0; k < 6; k++) { const w = b[k]!; if (w <= 0) continue; const p = COLS[k]![i]!, q = COLS[k]![i + 1]!; r += w * lerp(p.r, q.r, t); g += w * lerp(p.g, q.g, t); bl += w * lerp(p.b, q.b, t); }
  return out.setRGB(r, g, bl);
}
/** Shares of grass, rock and leaf litter on the ground. The painted earth and the plants on it read the same numbers. */
export function shareAt(w: World, x: number, z: number, rd = w.terrain.roadAt(x, z), rv = w.terrain.riverAt(x, z)): [number, number, number] {
  const sl = w.terrain.slope(x, z), p = w.poiAt(x, z), east = clamp((x - 40) / 380, 0, 1) * clamp((z + 380) / 280, 0, 1) * (1 - smooth(780, 1000, z) * (1 - smooth(380, 660, x))), k = noise2(x / 38, z / 38, 23), q = regionMix(x, z), far = Math.min(1, q.north + q.hollow + q.longgrass + q.riverlands + q.plains + q.redstone);
  const rock = smooth(0.42, 0.85, sl), bare = Math.max(smooth(4.5, 0.5, rd + (noise2(x / 6, z / 6, 29) - 0.5) * 5) * 0.75, smooth(18, 13, rv), p ? smooth(p.r, p.r * 0.72, Math.hypot(x - p.x, z - p.z)) * 0.8 : 0), leaf = lerp(clamp((-z - 250) / 420, 0, 1), q.north + q.hollow * 0.6 + q.riverlands * 0.35, far) * smooth(0.45, 0.7, noise2(x / 120, z / 120, w.seed + 40)) * (1 - bare) * (1 - rock);
  const grass = clamp(0.85 - lerp(east, q.redstone * 0.9 + q.plains * 0.16 + q.hollow * 0.3 - q.longgrass * 0.15 - q.riverlands * 0.2, far) * 1.25 + (k - 0.5) * 1.1 + (rv < 70 ? 0.35 : 0), 0, 1) * (1 - bare) * (1 - rock) * (1 - leaf);
  return [grass, rock, leaf];
}

/** Trodden grass: a small map around the player that people, horses and cattle press down and that stands up again. */
export class Press {
  static readonly N = 128; static readonly CELL = 0.35;
  private f = new Float32Array(Press.N * Press.N * 3); private px = new Uint8Array(Press.N * Press.N * 4).fill(128); private ox = NaN; private oz = NaN; private busy = 0;
  readonly tex: THREE.DataTexture;
  constructor() { const t = (this.tex = new THREE.DataTexture(this.px, Press.N, Press.N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; for (let i = 2; i < this.px.length; i += 4) this.px[i] = 0; t.needsUpdate = true; veg.uPress.value = t; }
  private at(i: number, j: number) { const n = Press.N; return (((j % n) + n) % n) * n + (((i % n) + n) % n); }
  /** Something of radius `r` stands or steps here, moving by (vx, vz). */
  stamp(x: number, z: number, r: number, k = 1, vx = 0, vz = 0) {
    const C = Press.CELL, i0 = Math.floor((x - r) / C), i1 = Math.ceil((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.ceil((z + r) / C), sp = Math.hypot(vx, vz) || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) * C - x, dz = (j + 0.5) * C - z, d = Math.hypot(dx, dz); if (d > r + C * 0.5) continue; const w = k * Math.min(1, 1.5 * (1 - d / (r + C * 0.5))), q = this.at(i, j) * 3; if (w < this.f[q + 2]! * 0.8) continue; const l = d || 1; this.f[q] = dx / l * 0.75 + (vx / sp) * 0.55 * Math.min(1, sp); this.f[q + 1] = dz / l * 0.75 + (vz / sp) * 0.55 * Math.min(1, sp); this.f[q + 2] = Math.max(this.f[q + 2]!, w); }
    this.busy = 9;
  }
  /** How flat the grass is at a point, 0…1. */
  flat(x: number, z: number) { return this.f[this.at(Math.floor(x / Press.CELL), Math.floor(z / Press.CELL)) * 3 + 2]!; }
  update(dt: number, x: number, z: number) {
    const n = Press.N, h = n >> 1, ox = Math.floor(x / Press.CELL) - h, oz = Math.floor(z / Press.CELL) - h;
    // Rows that enter the window belong to new ground: whatever was pressed there was 45 m away
    if (ox !== this.ox || oz !== this.oz) { const a = Math.abs(ox - this.ox), b = Math.abs(oz - this.oz); if (!(a < n && b < n)) { this.f.fill(0); this.busy = Math.max(this.busy, 0.1); } else { for (let i = 0; i < a; i++) { const c = ox > this.ox ? this.ox + n + i : ox + i; for (let j = 0; j < n; j++) this.f[this.at(c, j) * 3 + 2] = 0; } for (let j = 0; j < b; j++) { const c = oz > this.oz ? this.oz + n + j : oz + j; for (let i = 0; i < n; i++) this.f[this.at(i, c) * 3 + 2] = 0; } } this.ox = ox; this.oz = oz; }
    if (this.busy <= 0) return; this.busy -= dt; const k = Math.exp(-dt / 1.9), f = this.f, p = this.px;
    for (let i = 0, q = 0, o = 0; i < n * n; i++, q += 3, o += 4) { let v = f[q + 2]!; if (v > 0) { v *= k; if (v < 0.012) v = 0; f[q + 2] = v; p[o] = 128 + f[q]! * 100; p[o + 1] = 128 + f[q + 1]! * 100; p[o + 2] = v * 255; } else if (p[o + 2]) p[o + 2] = 0; }
    this.tex.needsUpdate = true;
  }
}

/** What is placed at one node of a lattice. */
interface Spot { x: number; z: number; w: number; h: number; rot: number; tint: THREE.Color; tip: THREE.Color }
/** Instances on a grid that wraps around the player: moving only fills the rows that come in, and those start at the far edge where the shader has shrunk them to nothing. */
class Lattice {
  readonly mesh: THREE.InstancedMesh; private n: number; private ox = NaN; private oz = NaN; private tips: THREE.InstancedBufferAttribute; private m = new THREE.Matrix4(); private s: Spot = { x: 0, z: 0, w: 1, h: 1, rot: 0, tint: new THREE.Color(), tip: new THREE.Color() };
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly R: number, readonly step: number, private place: (ix: number, iz: number, st: number, s: Spot) => boolean, private y: (x: number, z: number) => number) {
    this.n = Math.ceil((R * 2) / step); const g = geo.clone(); this.tips = new THREE.InstancedBufferAttribute(new Float32Array(this.n * this.n * 3), 3); g.setAttribute('aTip', this.tips);
    this.mesh = new THREE.InstancedMesh(g, mat, this.n * this.n); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.n * this.n * 3), 3); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  /** Returns how many places were filled. */
  update(px: number, pz: number): number {
    const n = this.n, ox = Math.floor(px / this.step - n / 2), oz = Math.floor(pz / this.step - n / 2), dx = Math.abs(ox - this.ox), dz = Math.abs(oz - this.oz); if (dx < 2 && dz < 2) return 0;
    const all = !(dx < n && dz < n); let c = 0; const { m, s, mesh } = this;
    for (let i = ox; i < ox + n; i++) { const kept = !all && i >= this.ox && i < this.ox + n; for (let j = oz; j < oz + n; j++) {
      if (kept && j >= this.oz && j < this.oz + n) { if (oz === this.oz) break; const e = oz > this.oz ? this.oz + n - 1 : oz + n - 1; j = Math.min(e, oz + n - 1); continue; }
      const slot = (((i % n) + n) % n) * n + (((j % n) + n) % n); c++;
      if (this.place(i, j, this.step, s)) { const a = Math.cos(s.rot), b = Math.sin(s.rot); m.set(a * s.w, 0, b * s.w, s.x, 0, s.h, 0, this.y(s.x, s.z) - 0.03, -b * s.w, 0, a * s.w, s.z, 0, 0, 0, 1); mesh.setMatrixAt(slot, m); mesh.setColorAt(slot, s.tint); this.tips.setXYZ(slot, s.tip.r, s.tip.g, s.tip.b); } else mesh.setMatrixAt(slot, m.makeScale(0, 0, 0).setPosition(s.x, -90, s.z));
    } }
    this.ox = ox; this.oz = oz; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; this.tips.needsUpdate = true; return c;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
export interface GrassLevel { /** Radius and spacing of modelled blades. */ blades: number; bladeStep: number; /** Radius and spacing of the tufts beyond them. */ tufts: number; step: number; flowers: boolean }
/** Walls by cells of 16 m: half sizes along the axes and the side the door is on. */
const WALLS = new Map<number, [x: number, z: number, hx: number, hz: number, fx: number, fz: number][]>(), cellOf = (x: number, z: number) => Math.floor(x / 16) * 4096 + Math.floor(z / 16);
for (const b of BUILDINGS) { const y = doorYaw[b.door], fx = Math.round(Math.sin(y)), fz = Math.round(Math.cos(y)), hx = (fx ? b.d : b.w) / 2 + 0.14, hz = (fx ? b.w : b.d) / 2 + 0.14; for (let i = Math.floor((b.x - hx - 1) / 16); i <= Math.floor((b.x + hx + 1) / 16); i++) for (let j = Math.floor((b.z - hz - 1) / 16); j <= Math.floor((b.z + hz + 1) / 16); j++) { const k = i * 4096 + j; let l = WALLS.get(k); if (!l) WALLS.set(k, (l = [])); l.push([b.x, b.z, hx, hz, fx, fz]); } }
/** 1 at the foot of a side or back wall, where nobody treads and the roof drips, fading to 0 within a metre. */
export function wallFoot(x: number, z: number): number {
  const l = WALLS.get(cellOf(x, z)); if (!l) return 0; let m = 0;
  for (const [bx, bz, hx, hz, fx, fz] of l) { const dx = x - bx, dz = z - bz; if (dx * fx + dz * fz > (fx ? hx : hz)) continue; const qx = Math.abs(dx) - hx, qz = Math.abs(dz) - hz, d = Math.max(qx, qz); if (d > 0 && d < 0.95) m = Math.max(m, 1 - smooth(0.25, 0.95, d)); } return m;
}
/** Everything that covers the ground around the player: blades, four kinds of tuft, wild flowers and small stones. */
export class Meadow {
  readonly group = new THREE.Group(); readonly press = new Press(); private l: Lattice[] = []; private b = new Float32Array(6);
  constructor(private w: World, private roads: Roads) {}
  /** Room for a plant: it comes back into a road wherever the earth is not quite bare, more easily on lonely ones. */
  private open(x: number, z: number) { const T = this.w.terrain; if ((T.roadAt(x, z) < 17 && this.roads.wear(x, z) > 0.14 + 0.5 * hash2(Math.floor(x * 3), Math.floor(z * 3), 87)) || T.riverAt(x, z) < 12.4 || this.w.col.floorAt(x, z) !== undefined) return false; for (const f of FIELDS) if (x > f.x0 - 0.4 && x < f.x1 + 0.4 && z > f.z0 - 0.4 && z < f.z1 + 0.4) return false; return true; }
  /** Fills a spot for a tuft; `kind` shifts where it likes to grow. */
  private grass = (kind: number, size: number, thin = 1) => (ix: number, iz: number, st: number, s: Spot): boolean => {
    const x = (s.x = (ix + hash2(ix, iz, 1 + kind * 10)) * st), z = (s.z = (iz + hash2(ix, iz, 2 + kind * 10)) * st);
    const c = noise2(x / 5.2, z / 5.2, 31 + kind) * 0.55 + noise2(x / 17, z / 17, 33) * 0.6, r = hash2(ix, iz, 5 + kind * 10), foot = wallFoot(x, z); if (foot ? this.w.col.floorAt(x, z) !== undefined : c * 1.5 < 0.24 + r * 0.42 || !this.open(x, z)) return false; const g = shareAt(this.w, x, z)[0], p = this.w.poiAt(x, z, -10), want = Math.max((g * 1.15 + 0.1) * smooth(0.2, 0.62, c + g * 0.18) * (p ? 0.4 : 1) * thin, foot * smooth(0.25, 0.6, c + 0.12) * 0.8); if (r > want) return false;
    const b = biomeAt(this.w, x, z, this.b), arid = b[1]! * 0.6 + b[4]!, k = hash2(ix, iz, 3 + kind * 10), wet = b[3]!, height = (0.62 + k * 0.62) * (0.72 + c * 0.55) * (1 + wet * 0.35 - arid * 0.25 - b[2]! * 0.12) * (p ? 0.7 : 1) * size;
    s.w = 0.78 + hash2(ix, iz, 7 + kind * 10) * 0.55 + (kind === 1 ? 0.25 : 0); s.h = height; s.rot = hash2(ix, iz, 4 + kind * 10) * 6.28;
    const n = noise2(x / 9, z / 9, 41); tone(b, clamp(1.05 + n * 1.15 + (hash2(ix, iz, 6) - 0.5) * 0.7 + arid * 0.35, 0.8, 2.9), s.tint); tone(b, clamp(2.5 + n * 0.8 + k * 0.9 + arid * 0.4 - wet * 0.6, 2, 4), s.tip); return true;
  };
  private flower = (ix: number, iz: number, st: number, s: Spot): boolean => {
    const x = (s.x = (ix + hash2(ix, iz, 91)) * st), z = (s.z = (iz + hash2(ix, iz, 92)) * st), c = noise2(x / 7, z / 7, 93), r = hash2(ix, iz, 94); if (c < 0.52 || !this.open(x, z)) return false;
    const b = biomeAt(this.w, x, z, this.b), d = b[0]! * 0.3 + b[1]! * 0.12 + b[2]! * 0.62 + b[3]! * 0.4 + b[4]! * 0.07 + b[5]! * 0.14; if (r > d * smooth(0.52, 0.72, c) * (shareAt(this.w, x, z)[0] + 0.15)) return false;
    // Each patch is mostly one kind: the tip attribute carries which quarter of the painting is shown
    const kind = Math.floor((noise2(x / 26, z / 26, 95) * 5.2 + hash2(ix, iz, 96) * 0.9) % 4), q = 0.8 + hash2(ix, iz, 97) * 0.5; s.w = s.h = q; s.rot = hash2(ix, iz, 98) * 6.28; s.tint.setScalar(0.8 + hash2(ix, iz, 99) * 0.25); s.tip.setRGB(kind & 1, kind >> 1, 0); return true;
  };
  private stone = (ix: number, iz: number, st: number, s: Spot): boolean => {
    const x = (s.x = (ix + hash2(ix, iz, 71)) * st), z = (s.z = (iz + hash2(ix, iz, 72)) * st), T = this.w.terrain, rv = T.riverAt(x, z), rd = T.roadAt(x, z), c = noise2(x / 8, z / 8, 73), near = 1 - smooth(13, 21, rv); if ((rd < 17 && this.roads.wear(x, z) > 0.75) || rv < 11.2 || this.w.col.floorAt(x, z) !== undefined) return false;
    const [g, rock] = shareAt(this.w, x, z, rd, rv); if (hash2(ix, iz, 74) > 0.1 + (1 - g) * 0.2 * smooth(0.4, 0.7, c) + rock * 0.35 + near * 0.6 || (this.w.poiAt(x, z, 2) && hash2(ix, iz, 77) > 0.2)) return false;
    const q = 0.03 + hash2(ix, iz, 75) ** 3 * 0.13; s.w = q * (1 + hash2(ix, iz, 78) * 0.5); s.h = q; s.rot = hash2(ix, iz, 76) * 6.28; const b = biomeAt(this.w, x, z, this.b)[4]!; s.tint.setRGB(lerp(0.36, 0.44, b), lerp(0.33, 0.27, b), lerp(0.28, 0.18, b)).multiplyScalar(0.75 + hash2(ix, iz, 79) * 0.45); s.tip.copy(s.tint); return true;
  };
  setLevel(q: GrassLevel) {
    for (const l of this.l) { this.group.remove(l.mesh); l.dispose(); } this.l = []; const y = (x: number, z: number) => this.w.terrain.height(x, z), add = (g: THREE.BufferGeometry, m: THREE.Material, R: number, st: number, p: (ix: number, iz: number, st: number, s: Spot) => boolean) => { const l = new Lattice(g, m, R, st, p, y); this.l.push(l); this.group.add(l.mesh); };
    const { blades: B, tufts: R, step } = q; if (B) add(bladesGeo(), grassMaterial('blades', 0, B), B, q.bladeStep, this.grass(0, 1, 1.5));
    if (R) { add(cardGeo('grass', 0.76, 0.72, 3), grassMaterial('tall', B, R), R, step * 1.55, this.grass(1, 1)); add(tuftGeo('short', 0.5, 0.5, 5), grassMaterial('short', B, R * 0.86), R * 0.86, step * 1.2, this.grass(2, 1, 1.3)); add(cardGeo('seed', 0.8, 0.84, 2), grassMaterial('seed', B * 0.4, R), R, step * 2.3, this.grass(3, 0.95, 0.75)); }
    if (q.flowers) { add(flowerGeo(), grassMaterial('flower', 0, Math.min(R, 58)), Math.min(R, 58), 1.15, this.flower); add(pebbleGeo(), grassMaterial('stone', 0, Math.min(R, 44)), Math.min(R, 44), 1.9, this.stone); }
  }
  update(px: number, pz: number) { let n = 0; for (const l of this.l) n += l.update(px, pz); return n; }
  get count() { return this.l.reduce((s, l) => s + l.mesh.count, 0); }
}

/** Trees, rocks and snags of the whole county as pictures of their own models, for everything past the range of real leaves. */
const KINDS = ['pine', 'oak', 'cactus', 'rock', 'dead'] as const, FRAME: Record<(typeof KINDS)[number], [half: number, y0: number, h: number]> = { pine: [2.9, -0.3, 8.3], oak: [3.4, -0.3, 6.6], cactus: [1.1, -0.2, 3.1], rock: [1.9, -0.5, 2.1], dead: [2.2, -0.3, 4.2] };
export type Tree = { k: PlantKind; x: number; z: number; s: number; rot: number };
/** Colour of one plant: a little variety everywhere, rust and ochre where autumn has come. */
export function treeTint(w: World, p: Tree, b: Float32Array<ArrayBuffer>, c: THREE.Color): THREE.Color { const v = 0.84 + (p.rot / 6.28) * 0.28, a = p.k === 'oak' ? biomeAt(w, p.x, p.z, b)[5]! * (0.45 + hash2(Math.round(p.x * 7), Math.round(p.z * 7), 12) * 0.75) : 0; return c.setRGB(v * lerp(1, 1.75, a), v * lerp(1, 1.02, a), v * 0.97 * lerp(1, 0.55, a)); }
export class FarWoods {
  readonly group = new THREE.Group(); private mat: THREE.MeshStandardMaterial | undefined; private target: THREE.WebGLRenderTarget | undefined;
  constructor(private w: World, private all: readonly Tree[]) {}
  /** Photographs one of each kind, then stands the pictures up across the map. */
  bake(three: THREE.WebGLRenderer) {
    const S = 256, first = !this.target, rt = (this.target ??= new THREE.WebGLRenderTarget(S * KINDS.length, S, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 }));
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 60), wood = surfaceMaterial(), old = three.getRenderTarget(), cc = three.getClearColor(new THREE.Color()), ca = three.getClearAlpha(), auto = three.autoClear, sh = three.shadowMap.enabled; sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.7)); const d = new THREE.DirectionalLight(0xffffff, 1.3); d.position.set(0.4, 1, 0.7); sc.add(d);
    three.shadowMap.enabled = false; three.autoClear = false; three.setRenderTarget(rt); three.setClearColor(0x1b2314, 0); rt.viewport.set(0, 0, S * KINDS.length, S); rt.scissorTest = false; three.clear();
    KINDS.forEach((k, i) => { const [hw, y0, h] = FRAME[k], g = plantGeo(k, false), m = new THREE.Mesh(g, g.groups.length > 1 ? [wood, leafMaterial(0.012)] : wood); m.rotation.y = 0.6; sc.add(m); cam.left = -hw; cam.right = hw; cam.bottom = y0; cam.top = y0 + h; cam.position.set(0, 0, 30); cam.updateProjectionMatrix(); rt.viewport.set(i * S, 0, S, S); rt.scissor.set(i * S, 0, S, S); rt.scissorTest = true; three.setRenderTarget(rt); three.render(sc, cam); sc.remove(m); g.dispose(); });
    rt.scissorTest = false; three.setRenderTarget(old); three.setClearColor(cc, ca); three.autoClear = auto; three.shadowMap.enabled = sh; wood.dispose(); if (first) this.stand(rt.texture);
  }
  private stand(tex: THREE.Texture) {
    const n = KINDS.length, arr = (a: number[]) => `float[${n}](${a.map((v) => v.toFixed(3)).join(',')})`;
    this.mat = litMaterial({ map: tex, alphaTest: 0.34, roughness: 0.95 }, 'farwoods', (s) => {
      Object.assign(s.uniforms, { uEye: veg.uEye, uLod: veg.uLod });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iAt,iTint;uniform vec3 uEye;uniform vec4 uLod;varying vec3 vTi;varying float vFd;const float HW[${n}]=${arr(KINDS.map((k) => FRAME[k][0]))},Y0[${n}]=${arr(KINDS.map((k) => FRAME[k][1]))},HH[${n}]=${arr(KINDS.map((k) => FRAME[k][2]))};`)
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nint ki=int(iTint.w+.5);vMapUv=vec2((float(ki)+(fract(iAt.x*.37)>.5?uv.x:1.-uv.x)*.98+.01)/' + n.toFixed(1) + ',uv.y);')
        .replace('#include <beginnormal_vertex>', 'vec2 ed=normalize(cameraPosition.xz-iAt.xz);vec3 objectNormal=normalize(vec3(ed.x*.55,.8,ed.y*.55));')
        .replace('#include <begin_vertex>', 'vec3 transformed=iAt.xyz;vFd=distance(iAt.xz,uEye.xz);vTi=iTint.rgb;if(vFd>uLod.z-uLod.w){transformed+=vec3(ed.y,0.,-ed.x)*position.x*2.*HW[ki]*iAt.w;transformed.y+=(Y0[ki]+position.y*HH[ki])*iAt.w-.12;}');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uLod;varying vec3 vTi;varying float vFd;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vTi;if(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=smoothstep(uLod.z-uLod.w,uLod.z+uLod.w,vFd))discard;')
        .replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.+min(1.3,length(fwidth(vMapUv))*70.);\n#include <alphatest_fragment>').replace('#include <map_fragment>', 'vec4 sampledDiffuseColor=texture2D(map,vMapUv,-.7);diffuseColor*=sampledDiffuseColor;');
    });
    const T = 640, by = new Map<string, Tree[]>(); for (const p of this.all) { if (p.k === 'bush') continue; const k = `${Math.floor(p.x / T)}:${Math.floor(p.z / T)}`; const l = by.get(k); if (l) l.push(p); else by.set(k, [p]); }
    const c = new THREE.Color(), b = new Float32Array(6), quad = new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
    for (const l of by.values()) {
      const at = new Float32Array(l.length * 4), ti = new Float32Array(l.length * 4), box = new THREE.Box3(), v = new THREE.Vector3(); l.forEach((p, i) => { const s = p.s * (p.k === 'pine' ? 1.25 : 1), y = this.w.terrain.height(p.x, p.z); at.set([p.x, y, p.z, s], i * 4); treeTint(this.w, p, b, c); ti.set([c.r, c.g, c.b, KINDS.indexOf(p.k as (typeof KINDS)[number])], i * 4); box.expandByPoint(v.set(p.x, y, p.z)).expandByPoint(v.set(p.x, y + 9, p.z)); });
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(quad, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('iTint', new THREE.InstancedBufferAttribute(ti, 4)); g.instanceCount = l.length; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 6;
      this.group.add(new THREE.Mesh(g, this.mat));
    }
  }
}
