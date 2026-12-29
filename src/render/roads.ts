import { clamp, dist2, smooth } from '../core/math';
import { hash2, noise2 } from '../core/rng';
import { OUT_ROADS } from '../world/outlands';
import { COUNTY_ROADS, STREETS, type StreetType } from '../world/streets';
import { BUILDINGS } from '../world/layout';
import { RAIL, ROADS, type Poly } from '../world/worldDefinition';

/**
 * What wheels, hooves and boots have made of the ground. Nobody drew these roads: every surface point asks how far it is
 * from the middle of a way that wanders, narrows and widens, and how much of the earth there has been worn bare. Wheel
 * tracks are separate journeys of single wagons, each with its own line, depth and beginning and end.
 * Collision, the map and the streets of the residents go on using the straight lines of the world data.
 */
interface Way { pts: Poly; /** Typical width of the worn ground. */ w: number; town: number; /** Wagons whose tracks can still be seen side by side. */ n: number; seed: number }
interface Seg { ax: number; az: number; bx: number; bz: number; w: number; town: number }
/** Main streets are bare from porch to porch; country roads are as wide as one wagon needs, sometimes two. */
export const WORN: Record<StreetType, number> = { avenue: 13, road: 8.5, street: 8.5, lane: 5.4 };
const N = 256, FINE = new Float32Array(N * N), STEP = 0.2, REACH = 5.2;
/** A piece of rough ground that repeats every 51 m: two readings of it at different scales never line up. */
function rough() {
  if (FINE[0]) return; const per = (x: number, z: number, p: number, s: number) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), h = (i: number, j: number) => hash2(((i % p) + p) % p, ((j % p) + p) % p, s), a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) FINE[j * N + i] = 1e-6 + per(i / 16, j / 16, 16, 301) * 0.42 + per(i / 8, j / 8, 32, 302) * 0.28 + per(i / 4, j / 4, 64, 303) * 0.18 + per(i / 2, j / 2, 128, 304) * 0.12;
}
const fine = (x: number, z: number) => FINE[((Math.floor(z / STEP) & 255) << 8) | (Math.floor(x / STEP) & 255)]!;
const warpX = (x: number, z: number) => (noise2(x / 31, z / 31, 311) - 0.5) * 3.4 + (noise2(x / 9.5, z / 9.5, 312) - 0.5) * 1.1, warpZ = (x: number, z: number) => (noise2(x / 31, z / 31, 313) - 0.5) * 3.4 + (noise2(x / 9.5, z / 9.5, 314) - 0.5) * 1.1;
const wide = (x: number, z: number) => 0.68 + 0.62 * noise2(x / 24, z / 24, 315), soft = (x: number, z: number) => 0.7 + 1.5 * noise2(x / 13, z / 13, 316);
/** Corners were cut long ago: nobody turns a wagon on the spot. */
function rounded(p: Poly, most: number): Poly {
  let l = p; for (let k = 0; k < 3; k++) { const o: Poly = [l[0]!]; for (let i = 1; i < l.length - 1; i++) { const a = l[i - 1]!, b = l[i]!, c = l[i + 1]!, la = dist2(a[0], a[1], b[0], b[1]), lc = dist2(b[0], b[1], c[0], c[1]), m = most / 2 ** k, ta = Math.min(m, la * 0.3) / la, tc = Math.min(m, lc * 0.3) / lc; o.push([b[0] + (a[0] - b[0]) * ta, b[1] + (a[1] - b[1]) * ta], [b[0] + (c[0] - b[0]) * tc, b[1] + (c[1] - b[1]) * tc]); } o.push(l[l.length - 1]!); l = o; }
  return l;
}
const CELL = 50;
export class Roads {
  private ways: Way[] = []; private grid = new Map<number, Seg[]>(); private rail: Seg[] = [];
  constructor() {
    rough(); let seed = 1; const add = (pts: Poly, wd: number, town: number, n: number) => this.ways.push({ pts: rounded(pts, 14), w: wd, town, n, seed: seed++ });
    for (const s of STREETS) add(s.pts, WORN[s.type], 1, { avenue: 9, road: 5, street: 5, lane: 2 }[s.type]);
    for (const r of ROADS.slice(0, 12)) add(r, 5, 0, 4);
    const out = new Set(OUT_ROADS.map((r) => r.name)); for (const r of COUNTY_ROADS) add(r.pts, /Trail|Pass|Cutoff/.test(r.name) ? 3.3 : out.has(r.name) ? 4.2 : 4.8, 0, /Trail|Pass|Cutoff/.test(r.name) ? 2 : 3);
    // The way from a door to the road, as wide as one person
    const segs = this.ways.flatMap((v) => v.pts.slice(1).map((b, i) => [v.pts[i]!, b] as const));
    for (const b of BUILDINGS) {
      if (!b.door || !b.doorW) continue; const s = b.door === 'e' || b.door === 'w', hw = (s ? b.d : b.w) / 2, hd = (s ? b.w : b.d) / 2, x = b.x + (b.door === 'e' ? hw + 0.6 : b.door === 'w' ? -hw - 0.6 : 0), z = b.z + (b.door === 's' ? hd + 0.6 : b.door === 'n' ? -hd - 0.6 : 0);
      let best = 46, bx = 0, bz = 0; for (const [a, c] of segs) { const dx = c[0] - a[0], dz = c[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = dist2(x, z, a[0] + dx * t, a[1] + dz * t); if (d < best) { best = d; bx = a[0] + dx * t; bz = a[1] + dz * t; } }
      if (best > 3 && best < 46) this.ways.push({ pts: [[x, z], [(x + bx) / 2 + (hash2(x, z, 5) - 0.5) * best * 0.2, (z + bz) / 2 + (hash2(x, z, 6) - 0.5) * best * 0.2], [bx, bz]], w: 1.15, town: 0, n: 0, seed: seed++ });
    }
    const put = (s: Seg) => { const m = s.w * 0.7 + REACH + 2.4; for (let i = Math.floor((Math.min(s.ax, s.bx) - m) / CELL); i <= Math.floor((Math.max(s.ax, s.bx) + m) / CELL); i++) for (let j = Math.floor((Math.min(s.az, s.bz) - m) / CELL); j <= Math.floor((Math.max(s.az, s.bz) + m) / CELL); j++) { const k = i * 4096 + j, l = this.grid.get(k); if (l) l.push(s); else this.grid.set(k, [s]); } };
    for (const v of this.ways) for (let i = 1; i < v.pts.length; i++) put({ ax: v.pts[i - 1]![0], az: v.pts[i - 1]![1], bx: v.pts[i]![0], bz: v.pts[i]![1], w: v.w, town: v.town });
    for (let i = 1; i < RAIL.length; i++) this.rail.push({ ax: RAIL[i - 1]![0], az: RAIL[i - 1]![1], bx: RAIL[i]![0], bz: RAIL[i]![1], w: 4.2, town: 0 });
  }
  /** How bare the ground is at a place: 0 untouched, 1 nothing but earth. Grass and stones ask the same question as the ground's colour. */
  wear(x: number, z: number): number {
    const l = this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (!l) return 0;
    const px = x + warpX(x, z), pz = z + warpZ(x, z), k = wide(x, z) * 0.5, sf = soft(x, z); let e = -9;
    for (const s of l) { const v = (s.w * k - far(s, px, pz)) / (s.w < 2 ? 0.4 : sf); if (v > e) e = v; }
    return e < -3 ? 0 : smooth(-1, 1, e + ragged(x, z));
  }
  /**
   * The ground of one square of the world as a picture for the shader. Red: bare earth. Green: depth of wheel tracks.
   * Blue: ballast of the railway. Alpha: the relief, 0.5 being level: crowns, hollows, the earth pushed up beside a wheel.
   */
  *map(x0: number, z0: number, M: number, S: number): Generator<undefined, Uint8Array | undefined> {
    const ed = REACH + 3, inBox = (s: Seg) => Math.min(s.ax, s.bx) - s.w < x0 + M + ed && Math.max(s.ax, s.bx) + s.w > x0 - ed && Math.min(s.az, s.bz) - s.w < z0 + M + ed && Math.max(s.az, s.bz) + s.w > z0 - ed;
    const segs = new Set<Seg>(); for (let i = Math.floor(x0 / CELL); i * CELL < x0 + M; i++) for (let j = Math.floor(z0 / CELL); j * CELL < z0 + M; j++) for (const s of this.grid.get(i * 4096 + j) ?? []) if (inBox(s)) segs.add(s);
    const rail = this.rail.filter(inBox); if (!segs.size && !rail.length) return undefined;
    // The slow swings of a road are worked out on a coarse grid and read between its points
    const G = 1.5625, gn = Math.ceil(M / G) + 2, gx = new Float32Array(gn * gn), gz = new Float32Array(gn * gn), gw = new Float32Array(gn * gn), gs = new Float32Array(gn * gn), c = M / S;
    for (let j = 0; j < gn; j++) { if (j % 24 === 23) yield; for (let i = 0; i < gn; i++) { const x = x0 + i * G, z = z0 + j * G, q = j * gn + i; gx[q] = warpX(x, z); gz[q] = warpZ(x, z); gw[q] = wide(x, z) * 0.5; gs[q] = soft(x, z); } }
    const E = new Float32Array(S * S).fill(-9), town = new Uint8Array(S * S), tr = new Float32Array(S * S), hm = new Float32Array(S * S), bl = new Float32Array(S * S); let left = 9e4;
    for (const s of [...segs, ...rail]) {
      const own = s.w === 4.2 && rail.includes(s), m = s.w * 0.66 + REACH, i0 = clamp(Math.floor((Math.min(s.ax, s.bx) - m - x0) / c), 0, S), i1 = clamp(Math.ceil((Math.max(s.ax, s.bx) + m - x0) / c), 0, S), j0 = clamp(Math.floor((Math.min(s.az, s.bz) - m - z0) / c), 0, S), j1 = clamp(Math.ceil((Math.max(s.az, s.bz) + m - z0) / c), 0, S), dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1, m2 = (m + 2.3) * (m + 2.3);
      for (let j = j0; j < j1; j++) {
        // Of a slanting road only the part of each row that lies near it
        const z = z0 + (j + 0.5) * c; let a = i0, b = i1; if (Math.abs(dz) > 1) { const ta = clamp((z - m - 2.3 - s.az) / dz, 0, 1), tb = clamp((z + m + 2.3 - s.az) / dz, 0, 1), xa = s.ax + dx * ta, xb = s.ax + dx * tb; a = Math.max(a, Math.floor((Math.min(xa, xb) - m - 2.3 - x0) / c)); b = Math.min(b, Math.ceil((Math.max(xa, xb) + m + 2.3 - x0) / c)); }
        const vz = (z - z0) / G, jz = Math.floor(vz), fz = vz - jz; if ((left -= Math.max(0, b - a)) < 0) { left = 9e4; yield; }
        for (let i = a; i < b; i++) {
          const x = x0 + (i + 0.5) * c, ux = (x - x0) / G, ix = Math.floor(ux), fx = ux - ix, q = jz * gn + ix, w0 = (1 - fx) * (1 - fz), w1 = fx * (1 - fz), w2 = (1 - fx) * fz, w3 = fx * fz, k = j * S + i;
          if (own) { const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / L2, 0, 1), d = Math.sqrt((x - s.ax - dx * t) ** 2 + (z - s.az - dz * t) ** 2), v = smooth(2.9, 1.5, d + (fine(x, z) - 0.5) * 1.6); if (v > bl[k]!) bl[k] = v; continue; }
          const px = x + gx[q]! * w0 + gx[q + 1]! * w1 + gx[q + gn]! * w2 + gx[q + gn + 1]! * w3, pz = z + gz[q]! * w0 + gz[q + 1]! * w1 + gz[q + gn]! * w2 + gz[q + gn + 1]! * w3, t = ((px - s.ax) * dx + (pz - s.az) * dz) / L2, tt = t < 0 ? 0 : t > 1 ? 1 : t, ex = px - s.ax - dx * tt, ez = pz - s.az - dz * tt, d2 = ex * ex + ez * ez; if (d2 > m2) continue;
          const v = (s.w * (gw[q]! * w0 + gw[q + 1]! * w1 + gw[q + gn]! * w2 + gw[q + gn + 1]! * w3) - Math.sqrt(d2)) / (s.w < 2 ? 0.4 : gs[q]! * w0 + gs[q + 1]! * w1 + gs[q + gn]! * w2 + gs[q + gn + 1]! * w3); if (v > E[k]!) { E[k] = v; town[k] = s.town; }
        }
      }
    }
    yield;
    // Wagons, one after another: where each one drove, how deep it cut, and where its track has been trodden flat again
    const dab = (x: number, z: number, r: number, v: number) => { const ci = (x - x0) / c, cj = (z - z0) / c, R = (r * 2.1) / c; if (ci < -R || cj < -R || ci > S + R || cj > S + R) return; for (let j = Math.max(0, Math.ceil(cj - R - 0.5)); j <= Math.min(S - 1, Math.floor(cj + R - 0.5)); j++) for (let i = Math.max(0, Math.ceil(ci - R - 0.5)); i <= Math.min(S - 1, Math.floor(ci + R - 0.5)); i++) { const d = (Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * c) / r, k = j * S + i, t = v * smooth(1.05, 0.25, d), rim = v * 0.5 * smooth(0.55, 0, Math.abs(d - 1.45)); if (t > tr[k]!) tr[k] = t; if (rim > hm[k]!) hm[k] = rim; } };
    let work = 0; for (const v of this.ways) {
      if (!v.n) continue; let run = 0; for (let i = 1; i < v.pts.length; i++) {
        const [ax, az] = v.pts[i - 1]!, [bx, bz] = v.pts[i]!, L = dist2(ax, az, bx, bz); if (!inBox({ ax, az, bx, bz, w: v.w + 4, town: 0 })) { run += L; continue; }
        const tx = (bx - ax) / L, tz = (bz - az) / L; for (let s = 0; s < L; s += 0.28) {
          const cx = ax + tx * s, cz = az + tz * s; if (cx < x0 - 12 || cx > x0 + M + 12 || cz < z0 - 12 || cz > z0 + M + 12) continue; if (++work % 1500 === 0) yield;
          const u = run + s, ox = warpX(cx, cz), oz = warpZ(cx, cz);
          for (let k = 0; k < v.n; k++) {
            const id = v.seed * 37 + k * 11, env = smooth(v.town ? 0.5 : 0.44, v.town ? 0.68 : 0.64, noise2(u / (v.town ? 13 : 27), k * 7.7, id)); if (env <= 0.02) continue;
            const o = (v.n > 1 ? ((k + 0.5) / v.n - 0.5) * v.w * 0.72 : 0) + (noise2(u / 21, 3.3, id + 1) - 0.5) * (v.town ? 4.4 : 1.7) + (noise2(u / 6.5, 5.1, id + 2) - 0.5) * 0.5;
            for (const side of [-0.71, 0.71]) { const l = o + side, e = env * smooth(0.22, 0.5, noise2(u / 5.2, side * 9 + 4, id + 3)) * (0.35 + 0.65 * noise2(u / 1.7, side * 5, id + 4)) * (0.45 + 0.55 * hash2(k, v.seed, 9)); if (e > 0.06) dab(cx - ox - tz * l, cz - oz + tx * l, 0.17 + 0.1 * noise2(u / 3.3, side, id + 5), e); }
          }
        }
        run += L;
      }
    }
    yield;
    const px = new Uint8Array(S * S * 4); let busy = 0;
    for (let j = 0; j < S; j++) { const z = z0 + (j + 0.5) * c; if (busy > 5e4) { busy = 0; yield; } for (let i = 0; i < S; i++) {
      const k = j * S + i, p = k * 4; px[p + 2] = bl[k]! * 255; const e = E[k]!; if (e < -3) { px[p + 3] = 128; continue; } busy++;
      const x = x0 + (i + 0.5) * c, f = ragged(x, z), hollow = fine(x * 0.31 + 5, z * 0.31), t = tr[k]!; let b = smooth(-1, 1, e + f);
      // On a country road grass comes back between the wheels and on every stretch nobody uses
      if (!town[k] && b > 0) b *= 1 - 0.75 * smooth(0.5, 0.66, fine(x * 0.6 - 3, z * 0.6 + 8)) * (1 - smooth(0, 0.35, t)) * smooth(2.6, 0.4, e); b = Math.max(b, smooth(0.12, 0.5, t) * 0.9 * smooth(-2.4, -0.6, e));
      const bed = smooth(-1.6, 1.4, e); px[p] = b * 255; px[p + 1] = t * smooth(-2.6, -0.8, e) * 255; px[p + 3] = clamp(0.5 - bed * 0.1 + (hollow - 0.5) * 0.62 * bed + hm[k]! * 0.5 - t * 0.42 + (fine(x, z) - 0.5) * 0.22 * bed, 0, 1) * 255;
    } }
    return px;
  }
}
const ragged = (x: number, z: number) => (fine(x, z) - 0.5) * 3.1 + (fine(x * 0.37 + 11, z * 0.37 - 7) - 0.5) * 2.7;
const far = (s: Seg, x: number, z: number) => { const dx = s.bx - s.ax, dz = s.bz - s.az, t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t); };
