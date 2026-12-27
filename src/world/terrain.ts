import { clamp, dist2, lerp, segDist, smooth } from '../core/math';
import { fbm, noise2 } from '../core/rng';
import { OUT_ROADS, regionMix } from './outlands';
import { CREEKS, FORD, POIS, RAIL, RIVER, ROADS, WORLD, type Poly } from './worldDefinition';

function polyDist(p: Poly, x: number, z: number): number {
  let m = 1e9;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!, b = p[i + 1]!;
    const d = segDist(x, z, a[0], a[1], b[0], b[1])[0];
    if (d < m) m = d;
  }
  return m;
}
export const roadDist = (x: number, z: number) => [...ROADS, RAIL].reduce((m, r) => Math.min(m, polyDist(r, x, z)), 1e9);
/** Distance to water. Creeks count double or so, which makes them narrower than the river. */
export const riverDist = (x: number, z: number) => CREEKS.reduce((m, c) => Math.min(m, polyDist(c.pts, x, z) * c.w), polyDist(RIVER, x, z));
/** Distance to the nearest line, written only within `reach`; far cells keep `reach`. */
function stamp(arr: Float32Array, n: number, cell: number, lines: Poly[], span: number, w = 1) {
  const reach = span / w; if (w === 1) arr.fill(span);
  for (const l of lines) for (let k = 0; k < l.length - 1; k++) {
    const [ax, az] = l[k]!, [bx, bz] = l[k + 1]!, H = WORLD.half, i0 = clamp(Math.floor((Math.min(ax, bx) - reach + H) / cell), 0, n - 1), i1 = clamp(Math.ceil((Math.max(ax, bx) + reach + H) / cell), 0, n - 1), j0 = clamp(Math.floor((Math.min(az, bz) - reach + H) / cell), 0, n - 1), j1 = clamp(Math.ceil((Math.max(az, bz) + reach + H) / cell), 0, n - 1);
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * cell - H - ax, z = j * cell - H - az, t = clamp((x * dx + z * dz) / L2, 0, 1), d = Math.hypot(x - dx * t, z - dz * t) * w, q = j * n + i;
      if (d < arr[q]!) arr[q] = d;
    }
  }
}

export class Terrain {
  readonly cell = 4;
  readonly n = (WORLD.half * 2) / 4 + 1;
  readonly h: Float32Array;
  readonly road: Float32Array;
  readonly river: Float32Array;

  constructor(readonly seed: number) {
    const n = this.n;
    this.h = new Float32Array(n * n);
    this.road = new Float32Array(n * n);
    this.river = new Float32Array(n * n);
    const poiBase = POIS.map((p) => { const [x, z] = p.level ?? [p.x, p.z]; return this.base(x, z, riverDist(x, z)); });
    stamp(this.road, n, this.cell, [...ROADS, RAIL], 64); stamp(this.river, n, this.cell, [RIVER], 230);
    const big = this.river.slice(); for (const c of CREEKS) stamp(this.river, n, this.cell, [c.pts], 230, c.w);
    // The new country is worked out every 8 m and filled in between, except near roads, water and settlements
    const wide = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) > 1640, busy = (x: number, z: number) => POIS.some((p) => Math.abs(x - p.x) < p.r + 60 && Math.abs(z - p.z) < p.r + 60);
    const near = new Uint8Array(Math.ceil(n / 8) ** 2), nb = Math.ceil(n / 8); for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) { const x = (i * 8 + 4) * this.cell - WORLD.half, z = (j * 8 + 4) * this.cell - WORLD.half; if (busy(x, z)) near[j * nb + i] = 1; }
    const rough = (i: number, j: number) => wide(i * this.cell - WORLD.half, j * this.cell - WORLD.half) && this.road[j * n + i]! > 36 && this.river[j * n + i]! > 72 && !near[(j >> 3) * nb + (i >> 3)];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * this.cell - WORLD.half, z = j * this.cell - WORLD.half;
      if ((i & 1 || j & 1) && rough(i, j)) continue;
      const rd = this.road[j * n + i]!, rv = this.river[j * n + i]!;
      this.h[j * n + i] = this.raw(x, z, rd, rv, poiBase, rv < 18 && big[j * n + i]! > 18);
    }
    const H = this.h;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { if (!(i & 1 || j & 1) || !rough(i, j)) continue; const a = i & 1 ? 1 : 0, b = j & 1 ? n : 0, k = j * n + i; H[k] = a && b ? (H[k - n - 1]! + H[k - n + 1]! + H[k + n - 1]! + H[k + n + 1]!) / 4 : (H[k - a - b]! + H[k + a + b]!) / 2; }
    for (const r of OUT_ROADS) this.grade(r.pts);
  }
  /** Cuts and embankments: a road through the hills keeps a gradient a wagon can climb. */
  private grade(pts: Poly) {
    const n = this.n, H = this.h, step = 6, G = 0.17 * step, at: [number, number][] = [];
    for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1]!, [bx, bz] = pts[i]!, m = Math.ceil(Math.hypot(bx - ax, bz - az) / step); for (let k = i > 1 ? 1 : 0; k <= m; k++) at.push([ax + ((bx - ax) * k) / m, az + ((bz - az) * k) / m]); }
    const h = at.map(([x, z]) => this.height(x, z)), lo = h.slice(), hi = h.slice(), N = h.length;
    for (let i = 1; i < N; i++) { lo[i] = Math.min(lo[i]!, lo[i - 1]! + G); hi[i] = Math.max(hi[i]!, hi[i - 1]! - G); }
    for (let i = N - 2; i >= 0; i--) { lo[i] = Math.min(lo[i]!, lo[i + 1]! + G); hi[i] = Math.max(hi[i]!, hi[i + 1]! - G); }
    const free = (x: number, z: number) => { let w = smooth(20, 44, this.riverAt(x, z)) * smooth(1470, 1560, Math.max(Math.abs(x), Math.abs(z))); if (w > 0) for (const p of POIS) if (Math.abs(p.x - x) < 260 && Math.abs(p.z - z) < 260) w *= smooth(p.r, p.r + 18, dist2(x, z, p.x, p.z)); return w; };
    // Settlements, water and the old county stay as they are; the road climbs between them
    const L = at.map(([x, z], i) => (free(x, z) < 0.4 ? h[i]! : -1e9)), U = L.map((v) => (v < -1e8 ? 1e9 : v)), g = 0.24 * step;
    for (let i = 1; i < N; i++) { L[i] = Math.max(L[i]!, L[i - 1]! - g); U[i] = Math.min(U[i]!, U[i - 1]! + g); }
    for (let i = N - 2; i >= 0; i--) { L[i] = Math.max(L[i]!, L[i + 1]! - g); U[i] = Math.min(U[i]!, U[i + 1]! + g); }
    const line = at.map((_, i) => (L[i]! > U[i]! ? (L[i]! + U[i]!) / 2 : clamp((lo[i]! + hi[i]!) / 2, L[i]!, U[i]!)));
    const best = new Map<number, [number, number]>(), R = 40, c = Math.ceil(R / this.cell);
    at.forEach(([x, z], s) => {
      const y = line[s]!, i0 = Math.round((x + WORLD.half) / this.cell), j0 = Math.round((z + WORLD.half) / this.cell);
      for (let j = Math.max(0, j0 - c); j <= Math.min(n - 1, j0 + c); j++) for (let i = Math.max(0, i0 - c); i <= Math.min(n - 1, i0 + c); i++) { const d = Math.hypot(i * this.cell - WORLD.half - x, j * this.cell - WORLD.half - z), k = j * n + i, b = best.get(k); if (d < R && (!b || d < b[0])) best.set(k, [d, y]); }
    });
    for (const [k, [d, y]] of best) {
      const x = (k % n) * this.cell - WORLD.half, z = Math.floor(k / n) * this.cell - WORLD.half, w = (1 - smooth(6, R, d)) * free(x, z);
      if (w > 0) H[k] = lerp(H[k]!, y, w);
    }
  }

  /** Niskofrekventni reljef bez oštrih oblika, siguran za ceste. */
  private base(x: number, z: number, rv: number): number {
    const m = smooth(24, 170, rv);
    let h = fbm(x / 330 + 7, z / 330 + 3, this.seed, 2) * 26 - 4;
    h = Math.max(h, 0.4);
    const rx = x - 80, rz = z + 650;
    h += 30 * Math.exp(-(rx * rx + rz * rz) / (2 * 150 * 150));
    // The high country north of the old valley
    if (z < -820) h += 17 * smooth(820, 1010, -z) + 9 * smooth(1180, 1420, -z);
    const q = regionMix(x, z), wild = q.hollow + q.north + q.longgrass + q.riverlands + q.plains + q.redstone;
    if (wild) {
      const ridge = (l: number, s: number) => { const v = 1 - Math.abs(noise2(x / l + s, z / l - s, this.seed + 60) * 2 - 1); return v * v; }, roll = noise2(x / 190, z / 190, this.seed + 61);
      h = lerp(h, 0, q.riverlands * 0.72 + q.plains * 0.6 + q.longgrass * 0.45) + q.hollow * (22 + ridge(520, 3) * 58) + q.north * (6 + ridge(470, 9) * 34) + q.longgrass * roll * 13 + q.plains * roll * 6 + q.riverlands * (1 + roll * 4) + q.redstone * (10 + ridge(600, 5) * 26);
    }
    return h * m;
  }

  private raw(x: number, z: number, rd: number, rv: number, poiBase: number[], creek = false): number {
    let h = this.base(x, z, rv);
    const off = smooth(5, 26, rd);
    if (off > 0) h += (fbm(x / 46, z / 46, this.seed + 5, 3) - 0.45) * 5 * off * smooth(18, 60, rv);
    // Stolovi (mesa) – jaki u istočnim kanjonima, rijetki drugdje; ceste ih prirodno usijecaju.
    let canyon = Math.max(clamp(1.15 - dist2(x, z, 500, 300) / 260, 0, 1), clamp(1.1 - dist2(x, z, 760, 440) / 300, 0, 0.9), clamp(1.05 - dist2(x, z, 1240, 640) / 380, 0, 0.8));
    const q = regionMix(x, z), red = q.redstone; if (red) canyon = Math.max(canyon, red * 0.95);
    const region = Math.max(canyon, smooth(0, 500, x) * 0.35, 0.18);
    const mesaMask = smooth(16, 34, rd) * smooth(60, 110, rv);
    const mn = mesaMask && noise2(x / 82 + 11, z / 82 - 4, this.seed + 9) + canyon * 0.22;
    let mesa = (smooth(0.7, 0.78, mn) * 13 + smooth(0.86, 0.93, mn) * 9) * smooth(0.1, 0.3, region) * mesaMask;
    mesa *= 1 + red * 0.7 - (q.plains + q.riverlands + q.longgrass) * 0.85;
    // Zaravnaj naselja.
    for (let k = 0; k < POIS.length; k++) {
      if (Math.abs(x - POIS[k]!.x) > 200 || Math.abs(z - POIS[k]!.z) > 200) continue;
      const p = POIS[k]!;
      const d = dist2(x, z, p.x, p.z);
      const w = p.blend ?? p.r * 0.6;
      if (d < p.r + w * 1.2) {
        const t = smooth(p.r, p.r + w, d);
        h = lerp(poiBase[k]!, h, t);
        mesa *= smooth(p.r + 4, p.r + 26, d);
      }
    }
    h += mesa;
    // Rijeka i plitki prijelaz.
    if (rv < 18) {
      const ford = 1 - smooth(FORD.r * 0.6, FORD.r, dist2(x, z, FORD.x, FORD.z)), shallow = creek ? 1 : 0;
      const bed = lerp(-3.6, -1.65, Math.max(ford, shallow));
      h = lerp(bed, h, smooth(5, 15, rv));
    }
    // Prirodni rub doline.
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > 3080) h += smooth(3118, 3200, e + noise2(x / 40, z / 40, 3) * 14) * 80;
    return h;
  }

  private sample(arr: Float32Array, x: number, z: number): number {
    const n = this.n;
    const gx = clamp((x + WORLD.half) / this.cell, 0, n - 1.001), gz = clamp((z + WORLD.half) / this.cell, 0, n - 1.001);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const a = arr[j * n + i]!, b = arr[j * n + i + 1]!, c = arr[(j + 1) * n + i]!, d = arr[(j + 1) * n + i + 1]!;
    // Ista podjela na trokute kao u meshu, pa likovi ne lebde.
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  height(x: number, z: number) { return this.sample(this.h, x, z); }
  roadAt(x: number, z: number) { return this.sample(this.road, x, z); }
  riverAt(x: number, z: number) { return this.sample(this.river, x, z); }
  slope(x: number, z: number) {
    const e = 1.5;
    return Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
  }
}
