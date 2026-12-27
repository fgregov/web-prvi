import { clamp } from '../core/math';

export interface Box { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; id?: string; off?: boolean }
export interface Circ { x: number; z: number; r: number; y0: number; y1: number }
export interface Floor { x0: number; z0: number; x1: number; z1: number; y: number }

const CELL = 12;
const key = (i: number, j: number) => (i + 512) * 1024 + (j + 512);

/** Statične kolizije: AABB i cilindri u prostornom hashu. */
export class CollisionWorld {
  private boxes = new Map<number, Box[]>();
  private circs = new Map<number, Circ[]>();
  private floors = new Map<number, Floor[]>();
  readonly byId = new Map<string, Box>();

  private each(x0: number, z0: number, x1: number, z1: number, fn: (k: number) => void) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) fn(key(i, j));
  }
  addBox(b: Box) {
    if (b.id) this.byId.set(b.id, b);
    this.each(b.x0, b.z0, b.x1, b.z1, (k) => { const l = this.boxes.get(k); if (l) l.push(b); else this.boxes.set(k, [b]); });
  }
  addCirc(c: Circ) {
    this.each(c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r, (k) => { const l = this.circs.get(k); if (l) l.push(c); else this.circs.set(k, [c]); });
  }
  addFloor(f: Floor) { this.each(f.x0, f.z0, f.x1, f.z1, (k) => { const l = this.floors.get(k); if (l) l.push(f); else this.floors.set(k, [f]); }); }
  floorAt(x: number, z: number): number | undefined {
    const l = this.floors.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (l) for (const f of l) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return f.y;
    return undefined;
  }
  setOff(id: string, off: boolean) { const b = this.byId.get(id); if (b) b.off = off; }

  /** Izgurava krug iz prepreka; vraća ispravljenu poziciju. */
  resolve(x: number, z: number, r: number, y: number): [number, number, boolean] {
    let hit = false;
    const lo = y + 0.35, hi = y + 1.7;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      this.each(x - r, z - r, x + r, z + r, (k) => {
        for (const b of this.boxes.get(k) ?? []) {
          if (b.off || b.y1 < lo || b.y0 > hi) continue;
          const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1);
          const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
          if (d >= r) continue;
          if (d > 1e-6) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; }
          else {
            const l = x - b.x0, rr = b.x1 - x, t = z - b.z0, bb = b.z1 - z, m = Math.min(l, rr, t, bb);
            if (m === l) x = b.x0 - r; else if (m === rr) x = b.x1 + r; else if (m === t) z = b.z0 - r; else z = b.z1 + r;
          }
          moved = hit = true;
        }
        for (const c of this.circs.get(k) ?? []) {
          if (c.y1 < lo || c.y0 > hi) continue;
          const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), R = r + c.r;
          if (d >= R) continue;
          if (d > 1e-6) { x = c.x + (dx / d) * R; z = c.z + (dz / d) * R; } else x = c.x + R;
          moved = hit = true;
        }
      });
      if (!moved) break;
    }
    return [x, z, hit];
  }
  free(x: number, z: number, r: number, y: number): boolean {
    const lo = y + 0.35, hi = y + 1.7;
    let ok = true;
    this.each(x - r, z - r, x + r, z + r, (k) => {
      if (!ok) return;
      for (const b of this.boxes.get(k) ?? []) {
        if (b.off || b.y1 < lo || b.y0 > hi) continue;
        if (Math.hypot(x - clamp(x, b.x0, b.x1), z - clamp(z, b.z0, b.z1)) < r) { ok = false; return; }
      }
      for (const c of this.circs.get(k) ?? []) {
        if (c.y1 < lo || c.y0 > hi) continue;
        if (Math.hypot(x - c.x, z - c.z) < r + c.r) { ok = false; return; }
      }
    });
    return ok;
  }
  /** Zraka a→b; vraća parametar t prvog pogotka (0..1) ili 1. */
  ray(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    let best = 1;
    const seen = new Set<number>();
    const steps = Math.ceil(Math.hypot(dx, dz) / (CELL * 0.45)) + 1;
    for (let s = 0; s <= steps; s++) {
      const px = ax + (dx * s) / steps, pz = az + (dz * s) / steps;
      this.each(px - CELL * 0.3, pz - CELL * 0.3, px + CELL * 0.3, pz + CELL * 0.3, (k) => {
        if (seen.has(k)) return;
        seen.add(k);
        for (const b of this.boxes.get(k) ?? []) {
          if (b.off) continue;
          let t0 = 0, t1 = best;
          const ax3 = [[ax, dx, b.x0, b.x1], [ay, dy, b.y0, b.y1], [az, dz, b.z0, b.z1]] as const;
          let ok = true;
          for (const [o, d, lo, hi] of ax3) {
            if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
            let u = (lo - o) / d, v = (hi - o) / d;
            if (u > v) [u, v] = [v, u];
            if (u > t0) t0 = u;
            if (v < t1) t1 = v;
            if (t0 > t1) { ok = false; break; }
          }
          if (ok && t0 < best) best = t0;
        }
        for (const c of this.circs.get(k) ?? []) {
          const ox = ax - c.x, oz = az - c.z;
          const A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - c.r * c.r;
          const D = B * B - A * C;
          if (A < 1e-9 || D < 0) continue;
          const t = (-B - Math.sqrt(D)) / A;
          if (t < 0 || t >= best) continue;
          const y = ay + dy * t;
          if (y >= c.y0 && y <= c.y1) best = t;
        }
      });
    }
    return best;
  }
}
