import { clamp, dist2, lerp, segDist, smooth } from '../core/math';
import { fbm, noise2 } from '../core/rng';
import { FORD, POIS, RIVER, ROADS, WORLD, type Poly } from './worldDefinition';

function polyDist(p: Poly, x: number, z: number): number {
  let m = 1e9;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!, b = p[i + 1]!;
    const d = segDist(x, z, a[0], a[1], b[0], b[1])[0];
    if (d < m) m = d;
  }
  return m;
}
export const roadDist = (x: number, z: number) => ROADS.reduce((m, r) => Math.min(m, polyDist(r, x, z)), 1e9);
export const riverDist = (x: number, z: number) => polyDist(RIVER, x, z);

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
    const poiBase = POIS.map((p) => this.base(p.x, p.z, riverDist(p.x, p.z)));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * this.cell - WORLD.half, z = j * this.cell - WORLD.half;
      const rd = roadDist(x, z), rv = riverDist(x, z);
      this.road[j * n + i] = rd;
      this.river[j * n + i] = rv;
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
    return h * m;
  }

  private raw(x: number, z: number, rd: number, rv: number, poiBase: number[]): number {
    let h = this.base(x, z, rv);
    const off = smooth(5, 26, rd);
    h += (fbm(x / 46, z / 46, this.seed + 5, 3) - 0.45) * 5 * off * smooth(18, 60, rv);
    // Stolovi (mesa) – jaki u istočnim kanjonima, rijetki drugdje; ceste ih prirodno usijecaju.
    const canyon = clamp(1.15 - dist2(x, z, 500, 300) / 260, 0, 1);
    const region = Math.max(canyon, smooth(0, 500, x) * 0.35, 0.18);
    const mn = noise2(x / 82 + 11, z / 82 - 4, this.seed + 9) + canyon * 0.22;
    const mesaMask = smooth(16, 34, rd) * smooth(60, 110, rv);
    let mesa = (smooth(0.7, 0.78, mn) * 13 + smooth(0.86, 0.93, mn) * 9) * smooth(0.1, 0.3, region) * mesaMask;
    // Zaravnaj naselja.
    for (let k = 0; k < POIS.length; k++) {
      const p = POIS[k]!;
      const d = dist2(x, z, p.x, p.z);
      if (d < p.r * 1.7) {
        const t = smooth(p.r, p.r * 1.6, d);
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
    h += smooth(735, 800, e + noise2(x / 40, z / 40, 3) * 14) * 70;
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
