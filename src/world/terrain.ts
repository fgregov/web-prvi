import { clamp, dist2, lerp, segDist, smooth } from '../core/math';
import { fbm, noise2 } from '../core/rng';
import { FORD, POIS, RAIL, RIVER, ROADS, WORLD, type Poly } from './worldDefinition';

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
export const riverDist = (x: number, z: number) => polyDist(RIVER, x, z);
/** Distance to the nearest line, written only within `reach`; far cells keep `reach`. */
function stamp(arr: Float32Array, n: number, cell: number, lines: Poly[], reach: number) {
  arr.fill(reach);
  for (const l of lines) for (let k = 0; k < l.length - 1; k++) {
    const [ax, az] = l[k]!, [bx, bz] = l[k + 1]!, H = WORLD.half, i0 = clamp(Math.floor((Math.min(ax, bx) - reach + H) / cell), 0, n - 1), i1 = clamp(Math.ceil((Math.max(ax, bx) + reach + H) / cell), 0, n - 1), j0 = clamp(Math.floor((Math.min(az, bz) - reach + H) / cell), 0, n - 1), j1 = clamp(Math.ceil((Math.max(az, bz) + reach + H) / cell), 0, n - 1);
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * cell - H - ax, z = j * cell - H - az, t = clamp((x * dx + z * dz) / L2, 0, 1), d = Math.hypot(x - dx * t, z - dz * t), q = j * n + i;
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
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * this.cell - WORLD.half, z = j * this.cell - WORLD.half;
      const rd = this.road[j * n + i]!, rv = this.river[j * n + i]!;
      this.h[j * n + i] = this.raw(x, z, rd, rv, poiBase);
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
    return h * m;
  }

  private raw(x: number, z: number, rd: number, rv: number, poiBase: number[]): number {
    let h = this.base(x, z, rv);
    const off = smooth(5, 26, rd);
    if (off > 0) h += (fbm(x / 46, z / 46, this.seed + 5, 3) - 0.45) * 5 * off * smooth(18, 60, rv);
    // Stolovi (mesa) – jaki u istočnim kanjonima, rijetki drugdje; ceste ih prirodno usijecaju.
    const canyon = Math.max(clamp(1.15 - dist2(x, z, 500, 300) / 260, 0, 1), clamp(1.1 - dist2(x, z, 760, 440) / 300, 0, 0.9), clamp(1.05 - dist2(x, z, 1240, 640) / 380, 0, 0.8));
    const region = Math.max(canyon, smooth(0, 500, x) * 0.35, 0.18);
    const mesaMask = smooth(16, 34, rd) * smooth(60, 110, rv);
    const mn = mesaMask && noise2(x / 82 + 11, z / 82 - 4, this.seed + 9) + canyon * 0.22;
    let mesa = (smooth(0.7, 0.78, mn) * 13 + smooth(0.86, 0.93, mn) * 9) * smooth(0.1, 0.3, region) * mesaMask;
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
      const ford = 1 - smooth(FORD.r * 0.6, FORD.r, dist2(x, z, FORD.x, FORD.z));
      const bed = lerp(-3.6, -1.65, ford);
      h = lerp(bed, h, smooth(5, 15, rv));
    }
    // Prirodni rub doline.
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > 1500) h += smooth(1535, 1600, e + noise2(x / 40, z / 40, 3) * 14) * 70;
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
