import { dist2 } from '../core/math';
import type { World } from './World';
import { cross } from './streets';
import { POIS, ROADS, type Poi } from './worldDefinition';

export type Path = [number, number][];
/** Half size of a settlement's walking grid in metres. */
export const halfOf = (p: Poi) => Math.max(100, Math.ceil(p.r) + 14);

class Heap {
  private a: number[] = []; private p: number[] = [];
  get size() { return this.a.length; }
  push(v: number, pr: number) {
    const { a, p } = this; let i = a.length; a.push(v); p.push(pr);
    while (i > 0) { const j = (i - 1) >> 1; if (p[j]! <= p[i]!) break; this.swap(i, j); i = j; }
  }
  pop(): number {
    const { a, p } = this, r = a[0]!, lv = a.pop()!, lp = p.pop()!;
    if (a.length) {
      a[0] = lv; p[0] = lp; let i = 0;
      for (;;) { let m = i; const l = 2 * i + 1; if (l < a.length && p[l]! < p[m]!) m = l; if (l + 1 < a.length && p[l + 1]! < p[m]!) m = l + 1; if (m === i) break; this.swap(i, m); i = m; }
    }
    return r;
  }
  private swap(i: number, j: number) { const { a, p } = this; [a[i], a[j]] = [a[j]!, a[i]!]; [p[i], p[j]] = [p[j]!, p[i]!]; }
}

/** A* na lokalnoj mreži od 1 m unutar naselja + graf cesta za duga putovanja. */
export class Nav {
  private grids = new Map<string, Uint8Array>();
  readonly nodes: { x: number; z: number; e: [number, number][] }[] = [];

  constructor(private w: World) {
    const add = (x: number, z: number) => {
      const i = this.nodes.findIndex((n) => dist2(n.x, n.z, x, z) < 1);
      if (i >= 0) return i;
      this.nodes.push({ x, z, e: [] });
      return this.nodes.length - 1;
    };
    // Roads and streets are joined wherever they cross or touch, so the network has real junctions
    const lines = ROADS.map((r) => r.map((q): [number, number] => [q[0], q[1]]));
    const cuts = lines.map((r) => r.map(() => [] as [number, number][]));
    for (let a = 0; a < lines.length; a++) for (let b = a + 1; b < lines.length; b++) for (let i = 0; i < lines[a]!.length - 1; i++) for (let j = 0; j < lines[b]!.length - 1; j++) {
      const h = cross(lines[a]![i]!, lines[a]![i + 1]!, lines[b]![j]!, lines[b]![j + 1]!); if (h) { cuts[a]![i]!.push(h); cuts[b]![j]!.push(h); }
    }
    for (const r of lines.map((l, a) => l.flatMap((q, i) => { const n = l[i + 1], c = cuts[a]![i]!; return n ? [q, ...c.filter((h) => dist2(h[0], h[1], q[0], q[1]) > 1 && dist2(h[0], h[1], n[0], n[1]) > 1).sort((h, k) => dist2(h[0], h[1], q[0], q[1]) - dist2(k[0], k[1], q[0], q[1]))] : [q]; }))) for (let i = 0; i < r.length - 1; i++) {
      const [ax, az] = r[i]!, [bx, bz] = r[i + 1]!, L = dist2(ax, az, bx, bz), n = Math.max(1, Math.round(L / 22));
      let prev = add(ax, az);
      for (let k = 1; k <= n; k++) {
        const cur = add(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
        const d = dist2(this.nodes[prev]!.x, this.nodes[prev]!.z, this.nodes[cur]!.x, this.nodes[cur]!.z);
        this.nodes[prev]!.e.push([cur, d]); this.nodes[cur]!.e.push([prev, d]);
        prev = cur;
      }
    }
  }
  invalidate(poi: string) { this.grids.delete(poi); this.half.delete(poi); }
  prebuild(id: string) { this.grid(POIS.find((p) => p.id === id)!); }
  private half = new Map<string, { g: Uint8Array; row: number }>();
  /** Works out a few rows of a town's grid ahead of time, so arriving there never stalls a frame. */
  warm(p: Poi, rows: number): boolean {
    if (this.grids.has(p.id)) return true;
    const H = halfOf(p), N = H * 2, w = this.half.get(p.id) ?? { g: new Uint8Array(N * N), row: 0 }; this.half.set(p.id, w);
    for (const end = Math.min(N, w.row + rows); w.row < end; w.row++) for (let i = 0; i < N; i++) if (this.w.walkable(p.x - H + i + 0.5, p.z - H + w.row + 0.5, 0.42)) w.g[w.row * N + i] = 1;
    if (w.row < N) return false;
    this.half.delete(p.id); this.grids.set(p.id, w.g); return true;
  }
  private grid(p: Poi): Uint8Array {
    let g = this.grids.get(p.id);
    if (!g) { this.warm(p, 1e9); g = this.grids.get(p.id)!; }
    return g;
  }
  poiFor(x: number, z: number): Poi | undefined {
    return POIS.find((p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < halfOf(p) - 2);
  }
  private nearCell(g: Uint8Array, N: number, i: number, j: number): number {
    for (let r = 0; r < 6; r++) {
      let best = -1, bd = 1e9;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const x = i + a, y = j + b;
        if (x < 0 || y < 0 || x >= N || y >= N || !g[y * N + x]) continue;
        const d = a * a + b * b;
        if (d < bd) { bd = d; best = y * N + x; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  local(p: Poi, ax: number, az: number, bx: number, bz: number): Path | undefined {
    const g = this.grid(p), HALF = halfOf(p), N = HALF * 2, ox = p.x - HALF, oz = p.z - HALF;
    const s = this.nearCell(g, N, Math.floor(ax - ox), Math.floor(az - oz)), t = this.nearCell(g, N, Math.floor(bx - ox), Math.floor(bz - oz));
    if (s < 0 || t < 0) return undefined;
    const cost = new Float64Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), heap = new Heap();
    const tx = t % N, ty = Math.floor(t / N), closed = new Uint8Array(N * N);
    cost[s] = 0; heap.push(s, 0);
    let found = false;
    while (heap.size) {
      const c = heap.pop();
      if (c === t) { found = true; break; }
      if (closed[c]) continue;
      closed[c] = 1;
      const cx = c % N, cy = Math.floor(c / N);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const x = cx + a, y = cy + b;
        if (x < 0 || y < 0 || x >= N || y >= N || !g[y * N + x]) continue;
        if (a && b && (!g[cy * N + x] || !g[y * N + cx])) continue;
        const nc = cost[c]! + (a && b ? 1.414 : 1), k = y * N + x;
        if (nc < cost[k]!) { cost[k] = nc; from[k] = c; heap.push(k, nc + Math.hypot(x - tx, y - ty)); }
      }
    }
    if (!found) return undefined;
    const cells: number[] = [];
    for (let c = t; c !== -1; c = from[c]!) cells.push(c);
    cells.reverse();
    const pts: Path = cells.map((c) => [ox + (c % N) + 0.5, oz + Math.floor(c / N) + 0.5]);
    // Zatezanje niti
    const out: Path = []; let i = 0;
    while (i < pts.length - 1) {
      let j = Math.min(pts.length - 1, i + 30);
      while (j > i + 1 && !this.clear(g, N, pts[i]!, pts[j]!, ox, oz)) j--;
      out.push(pts[j]!); i = j;
    }
    // Someone standing tight against a post first steps into the open cell the path was worked out from
    if (out.length && !this.clear(g, N, [ax, az], out[0]!, ox, oz)) out.unshift(pts[0]!);
    if (this.w.walkable(bx, bz, 0.4)) out.push([bx, bz]);
    return out.length ? out : [[bx, bz]];
  }
  private clear(g: Uint8Array, N: number, a: [number, number], b: [number, number], ox: number, oz: number): boolean {
    const d = dist2(a[0], a[1], b[0], b[1]), n = Math.ceil(d * 4), nx = (-(b[1] - a[1]) / (d || 1)) * 0.35, nz = ((b[0] - a[0]) / (d || 1)) * 0.35;
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n - ox, z = a[1] + ((b[1] - a[1]) * i) / n - oz;
      for (const s of [-1, 1]) if (!g[Math.floor(z + nz * s) * N + Math.floor(x + nx * s)]) return false;
    }
    return true;
  }
  private route(a: number, b: number): Path {
    const n = this.nodes.length, cost = new Float64Array(n).fill(1e9), from = new Int32Array(n).fill(-1), h = new Heap();
    cost[a] = 0; h.push(a, 0);
    while (h.size) {
      const c = h.pop();
      if (c === b) break;
      for (const [k, d] of this.nodes[c]!.e) if (cost[c]! + d < cost[k]!) { cost[k] = cost[c]! + d; from[k] = c; h.push(k, cost[k]!); }
    }
    const out: Path = [];
    for (let c = b; c !== -1; c = from[c]!) out.unshift([this.nodes[c]!.x, this.nodes[c]!.z]);
    return out;
  }
  /** Road-only route between two graph nodes. */
  road(a: number, b: number): Path { return this.route(a, b); }
  nearestNode(x: number, z: number): number {
    let best = 0, bd = 1e9;
    this.nodes.forEach((q, i) => { const d = dist2(q.x, q.z, x, z); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  find(ax: number, az: number, bx: number, bz: number): Path | undefined {
    const pa = this.poiFor(ax, az), pb = this.poiFor(bx, bz);
    if (pa && pb && pa === pb) return this.local(pa, ax, az, bx, bz);
    if (dist2(ax, az, bx, bz) < 40 && !pa && !pb) return [[bx, bz]];
    const na = this.nearestNode(ax, az), nb = this.nearestNode(bx, bz);
    let road = this.route(na, nb);
    if (pa) {
      // Izađi iz naselja do prvog čvora izvan jezgre
      const k = road.findIndex(([x, z]) => dist2(x, z, pa.x, pa.z) > pa.r - 6);
      if (k > 0) road = road.slice(k);
      const ex = road[0]!;
      const pre = this.local(pa, ax, az, ex[0], ex[1]);
      if (pre) road = [...pre, ...road.slice(1)];
    }
    if (pb) {
      let k = road.length - 1;
      while (k > 0 && dist2(road[k]![0], road[k]![1], pb.x, pb.z) < pb.r - 6) k--;
      const en = road[k]!, post = this.local(pb, en[0], en[1], bx, bz);
      road = post ? [...road.slice(0, k + 1), ...post] : [...road, [bx, bz]];
    } else road.push([bx, bz]);
    return road;
  }
}
