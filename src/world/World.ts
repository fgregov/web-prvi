import { clamp, dist2 } from '../core/math';
import { Rng, hash2, noise2 } from '../core/rng';
import { CollisionWorld } from './collision';
import { BUILDINGS, FENCES, furnOf, L, PROPS, PROP_COL, type Building, type Prop } from './layout';
import { regionMix, regionName } from './outlands';
import { COUNTY_ROADS } from './streets';
import { Terrain } from './terrain';
import { BRIDGES, FORD, POIS, ROADS, WORLD, type Poi } from './worldDefinition';

export type PlantKind = 'pine' | 'oak' | 'cactus' | 'rock' | 'bush' | 'dead';
export interface Plant { k: PlantKind; x: number; z: number; s: number; rot: number }

const FLOOR = 0.14, NONE: readonly Building[] = [];

/** Nepromjenjivi svijet + kolizije. Jedna instanca dijeli se između sesija; vrata/kapije se prekidaju zastavicama. */
export class World {
  readonly terrain: Terrain;
  readonly col = new CollisionWorld();
  readonly plants: Plant[] = [];
  readonly props: Prop[] = [...PROPS];

  constructor(readonly seed: number = WORLD.seed) {
    this.terrain = new Terrain(seed);
    for (const br of BRIDGES) {
      this.col.addFloor({ x0: br.x0, z0: br.z0, x1: br.x1, z1: br.z1, y: br.y });
      if (br.dock) continue;
      if (br.z1 - br.z0 > br.x1 - br.x0) { for (const x of [br.x0 - 0.3, br.x1]) this.col.addBox({ x0: x, x1: x + 0.3, z0: br.z0 + 5, z1: br.z1 - 5, y0: -3, y1: br.y + 1.2 }); continue; }
      this.col.addBox({ x0: br.x0 + 5, x1: br.x1 - 5, z0: br.z0 - 0.3, z1: br.z0, y0: -3, y1: br.y + 1.2 });
      this.col.addBox({ x0: br.x0 + 5, x1: br.x1 - 5, z0: br.z1, z1: br.z1 + 0.3, y0: -3, y1: br.y + 1.2 });
    }
    this.buildings();
    this.poles();
    for (const p of this.props) {
      const [r, h] = PROP_COL[p.k];
      if (p.k === 'arch') { const y = this.terrain.height(p.x, p.z), c = Math.cos(p.rot), n = Math.sin(p.rot); for (const [o, q] of [[-5.4, 2.7], [5.3, 2.4], [-9, 1.8], [8.6, 1.5]] as const) this.col.addCirc({ x: p.x + c * o * p.s, z: p.z - n * o * p.s, r: q * p.s, y0: y - 1, y1: y + 9 }); continue; }
      if (r > 0) { const y = this.terrain.height(p.x, p.z); this.col.addCirc({ x: p.x, z: p.z, r: r * p.s, y0: y - 1, y1: y + h * p.s }); }
    }
    for (const [, x0, z0, x1, z1, tall, id] of FENCES) {
      const y = this.terrain.height((x0 + x1) / 2, (z0 + z1) / 2);
      this.col.addBox({ x0: Math.min(x0, x1) - 0.12, x1: Math.max(x0, x1) + 0.12, z0: Math.min(z0, z1) - 0.12, z1: Math.max(z0, z1) + 0.12, y0: y - 2, y1: y + (tall ? 2.8 : 1.25), ...(id ? { id } : {}) });
    }
    this.scatter();
  }

  private buildings() {
    for (const b of BUILDINGS) {
      const y = this.terrain.height(b.x, b.z), hw = b.w / 2, hd = b.d / 2, T = 0.14;
      const rect = (lx0: number, lz0: number, lx1: number, lz1: number) => {
        const [ax, az] = L(b, lx0, lz0), [bx, bz] = L(b, lx1, lz1);
        return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
      };
      const top = y + b.h;
      if (!b.enter) { this.col.addBox({ ...rect(-hw, -hd, hw, hd), y0: y - 2, y1: top + 1 }); continue; }
      this.col.addFloor({ ...rect(-hw, -hd, hw, hd + 0.1), y: y + FLOOR });
      const wall = (a: number, c: number, d: number, e: number, y0 = y - 2) => this.col.addBox({ ...rect(a, c, d, e), y0, y1: top });
      wall(-hw - T, -hd, -hw + T, hd); wall(hw - T, -hd, hw + T, hd);
      const g = b.doorW / 2;
      const gap = (z: number) => { wall(-hw, z - T, -g, z + T); wall(g, z - T, hw, z + T); wall(-g, z - T, g, z + T, y + 2.6); };
      // The slab over the room: nothing, the camera included, passes up through it
      this.col.addBox({ ...rect(-hw, -hd, hw, hd), y0: y + (b.ceil ?? (b.floors === 2 ? 3.36 : b.h - 0.1)), y1: top + 0.4 });
      gap(hd);
      if (b.back) gap(-hd); else wall(-hw, -hd - T, hw, -hd + T);
      for (const f of furnOf(b)) if (!f.soft) this.col.addBox({ ...rect(f.x - f.w / 2, f.z - f.d / 2, f.x + f.w / 2, f.z + f.d / 2), y0: y - 1, y1: y + f.h });
    }
  }
  /** Telegrafski stupovi uz glavne ceste. */
  private poles() {
    for (const r of [ROADS[1]!, ROADS[2]!, ROADS[5]!, ...['Freight Corridor', 'Canyon Road', 'South River Road'].map((n) => COUNTY_ROADS.find((q) => q.name === n)!.pts)]) {
      let acc = 20;
      for (let i = 0; i < r.length - 1; i++) {
        const [ax, az] = r[i]!, [bx, bz] = r[i + 1]!, len = dist2(ax, az, bx, bz);
        for (; acc < len; acc += 42) {
          const t = acc / len, nx = -(bz - az) / len, nz = (bx - ax) / len;
          const x = ax + (bx - ax) * t + nx * 7, z = az + (bz - az) * t + nz * 7;
          if (this.terrain.riverAt(x, z) > 20 && this.terrain.roadAt(x, z) > 5 && !this.poiAt(x, z, 4)) this.props.push({ k: 'pole', x, z, rot: Math.atan2(bx - ax, bz - az), s: 1 });
        }
        acc -= len;
      }
    }
  }
  private scatter() {
    const rng = new Rng(this.seed ^ 0x5bd1e995), step = 13, spots: [number, number, number, number, number][] = [];
    // The old valley keeps its exact plants; the country added in 1.2 is hashed per cell
    for (let gx = -790; gx < 790; gx += step) for (let gz = -790; gz < 790; gz += step) spots.push([gx + rng.next() * step, gz + rng.next() * step, rng.next(), 0.75 + rng.next() * 0.6, rng.next() * 6.28]);
    const wide = 14.5, H = 1580;
    for (let i = 0; i * wide < H * 2; i++) for (let j = 0; j * wide < H * 2; j++) {
      const x = -H + (i + hash2(i, j, 71)) * wide, z = -H + (j + hash2(i, j, 72)) * wide;
      if (Math.max(Math.abs(x), Math.abs(z)) < 796) continue;
      spots.push([x, z, hash2(i, j, 73), 0.75 + hash2(i, j, 74) * 0.6, hash2(i, j, 75) * 6.28]);
    }
    // The country of 1.3 has its own wider grid
    const big = 17, F = WORLD.half - 24; for (let i = 0; i * big < F * 2; i++) for (let j = 0; j * big < F * 2; j++) { const x = -F + (i + hash2(i, j, 171)) * big, z = -F + (j + hash2(i, j, 172)) * big; if (Math.max(Math.abs(x), Math.abs(z)) > 1584) spots.push([x, z, hash2(i, j, 173), 0.8 + hash2(i, j, 174) * 0.7, hash2(i, j, 175) * 6.28]); }
    for (const [x, z, roll, s, rot] of spots) {
      const rd = this.terrain.roadAt(x, z), rv = this.terrain.riverAt(x, z);
      if (rd < 6.5 || rv < 17 || this.poiAt(x, z, -4)) continue;
      const slope = this.terrain.slope(x, z);
      const north = clamp((-z - 120) / 500, 0, 1), east = clamp((x - 60) / 420, 0, 1) * clamp((z + 330) / 260, 0, 1) * (z > 790 ? clamp((x - 380) / 300, 0, 1) : 1);
      const wood = noise2(x / 120, z / 120, this.seed + 40);
      let k: PlantKind | undefined; const q = regionMix(x, z), wild = q.hollow + q.north + q.longgrass + q.riverlands + q.plains + q.redstone;
      if (wild > 0.5 && slope <= 0.75) {
        const pine = q.north * (0.5 + wood * 0.45) + q.hollow * (0.05 + wood * 0.34), oak = q.riverlands * (0.1 + wood * 0.36) + q.longgrass * wood * 0.09 + q.plains * wood * 0.05 + (rv < 60 ? 0.24 : 0), t = hash2(Math.round(x), Math.round(z), 88);
        if (roll < pine) k = 'pine'; else if (roll < pine + oak) k = 'oak'; else if (t < q.redstone * 0.2 + q.hollow * 0.13 + 0.035) k = 'rock'; else if (t < q.redstone * 0.36 + 0.035) k = 'cactus'; else if (t > 1 - (0.1 + q.riverlands * 0.24 + q.longgrass * 0.1 + q.plains * 0.05 + q.north * 0.08)) k = 'bush'; else if (t > 0.5 && t < 0.5 + 0.02 + q.plains * 0.012 + q.redstone * 0.03) k = 'dead';
      } else if (slope > 0.75) { if (roll < 0.1) k = 'rock'; }
      else if (rv < 60 && roll < 0.3) k = 'oak';
      else if (roll < north * (0.2 + wood * 0.75)) k = 'pine';
      else if (roll > 0.94) k = 'rock';
      else if (roll > 0.94 - east * 0.1) k = 'cactus';
      else if (roll > 0.74) k = 'bush';
      else if (roll > 0.725) k = 'dead';
      else if (roll < 0.05 + wood * 0.08 && east < 0.4) k = wood > 0.6 ? 'pine' : 'oak';
      if (!k) continue;
      this.plants.push({ k, x, z, s, rot });
      if (k !== 'bush') {
        const y = this.terrain.height(x, z);
        const r = k === 'rock' ? 1.1 * s : k === 'cactus' ? 0.35 : 0.42 * s;
        this.col.addCirc({ x, z, r, y0: y - 2, y1: y + (k === 'rock' ? 1.3 * s : k === 'cactus' ? 2.6 * s : 5) });
      }
    }
  }
  poiAt(x: number, z: number, pad = 0): Poi | undefined { return POIS.find((p) => dist2(x, z, p.x, p.z) < p.r + pad); }
  region(x: number, z: number): string {
    const p = this.poiAt(x, z, 20);
    if (p) return p.name;
    const far = regionName(x, z); if (far) return far;
    if (this.terrain.riverAt(x, z) < 45) return 'Black Willow River';
    if (z < -820) return 'Juniper Highlands';
    if (z > 800 && x < 420) return 'Southern Lowlands';
    if (x > 700 && z < -100) return 'East Range';
    if (x > 560 && z > 380) return 'Slatewater Flats';
    if (z < -300) return 'Northern Woods';
    if (x > 280) return 'Eastern Canyons';
    if (x < -280) return 'Western Meadows';
    return 'Ravenwash Valley';
  }
  /** Visina tla uključujući podove i mostove. */
  ground(x: number, z: number): number {
    const t = this.terrain.height(x, z), f = this.col.floorAt(x, z);
    return f !== undefined && f > t - 0.5 ? Math.max(f, t) : t;
  }
  waterDepth(x: number, z: number): number {
    if (this.terrain.riverAt(x, z) > 17) return 0;
    return Math.max(0, WORLD.waterY - this.ground(x, z));
  }
  buildingAt(x: number, z: number) {
    return this.near(x, z).find((b) => {
      const s = b.door === 'e' || b.door === 'w', hw = (s ? b.d : b.w) / 2, hd = (s ? b.w : b.d) / 2;
      return b.enter && Math.abs(x - b.x) < hw && Math.abs(z - b.z) < hd;
    });
  }
  private hash = new Map<number, Building[]>();
  /** Buildings around a point, from a 32 m grid. */
  near(x: number, z: number): readonly Building[] {
    if (!this.hash.size) for (const b of BUILDINGS) { const h = Math.max(b.w, b.d) / 2 + 3; for (let i = Math.floor((b.x - h) / 32); i <= Math.floor((b.x + h) / 32); i++) for (let j = Math.floor((b.z - h) / 32); j <= Math.floor((b.z + h) / 32); j++) { const k = i * 1000 + j, l = this.hash.get(k); if (l) l.push(b); else this.hash.set(k, [b]); } }
    return this.hash.get(Math.floor(x / 32) * 1000 + Math.floor(z / 32)) ?? NONE;
  }
  inBounds(x: number, z: number) { return Math.max(Math.abs(x), Math.abs(z)) < WORLD.playable; }
  walkable(x: number, z: number, r = 0.45): boolean {
    const y = this.ground(x, z);
    return this.inBounds(x, z) && this.waterDepth(x, z) < 1.05 && this.col.free(x, z, r, y) && (this.terrain.slope(x, z) < 0.95 || this.col.floorAt(x, z) !== undefined);
  }
  /** Pomak kruga s kliženjem, padinama i dubokom vodom. */
  move(x: number, z: number, dx: number, dz: number, r: number, horse = false): [number, number, boolean] {
    const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / (r * 0.6)));
    let blocked = false;
    const sx = dx / n, sz = dz / n;
    for (let i = 0; i < n; i++) {
      const y = this.ground(x, z);
      const ok = (nx: number, nz: number) => {
        const d = Math.hypot(nx - x, nz - z);
        if (d < 1e-7) return true;
        if (!this.inBounds(nx, nz)) return false;
        const ny = this.ground(nx, nz);
        if (ny - y > d * 1.05 + 0.02 && !(ny - y < 0.5 && (this.col.floorAt(nx, nz) !== undefined))) return false;
        if (this.waterDepth(nx, nz) > 1.05 && this.waterDepth(nx, nz) >= this.waterDepth(x, z)) return false;
        if (horse) { const b = this.buildingAt(nx, nz); if (b && !b.horse) return false; }
        return true;
      };
      let nx = x + sx, nz = z + sz;
      if (!ok(nx, nz)) { blocked = true; if (ok(x + sx, z)) nz = z; else if (ok(x, z + sz)) nx = x; else break; }
      const [rx, rz, hit] = this.col.resolve(nx, nz, r, this.ground(nx, nz));
      if (hit) blocked = true;
      if (hit && !ok(rx, rz)) break;
      x = rx; z = rz;
    }
    return [x, z, blocked];
  }
  /** Prva prepreka (zid, drvo, teren) na segmentu, 0..1. */
  ray(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    let t = this.col.ray(ax, ay, az, bx, by, bz);
    const len = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(len / 1.5);
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      if (u >= t) break;
      const x = ax + (bx - ax) * u, z = az + (bz - az) * u;
      if (ay + (by - ay) * u < this.terrain.height(x, z)) { t = Math.max(0, u - 0.5 / n); break; }
    }
    return t;
  }
  los(ax: number, az: number, bx: number, bz: number, ha = 1.5, hb = 1.3): boolean {
    return this.ray(ax, this.ground(ax, az) + ha, az, bx, this.ground(bx, bz) + hb, bz) >= 0.999;
  }
  /** Nađi slobodnu točku u blizini (spirala). */
  freeNear(x: number, z: number, r = 0.5, max = 14): [number, number] | undefined {
    if (this.walkable(x, z, r)) return [x, z];
    for (let d = 1; d <= max; d += 0.8) for (let a = 0; a < 12; a++) {
      const nx = x + Math.cos((a * Math.PI) / 6) * d, nz = z + Math.sin((a * Math.PI) / 6) * d;
      if (this.walkable(nx, nz, r)) return [nx, nz];
    }
    return undefined;
  }
  isFord(x: number, z: number) { return dist2(x, z, FORD.x, FORD.z) < FORD.r; }
}
