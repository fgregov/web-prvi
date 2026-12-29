import { hash2 } from '../core/rng';
import type { Building } from '../world/layout';
import { MAT, type Geo } from './geo';
import { scan, type Put } from './scans';

/** Wood of painted white originals after sixty years in this county. */
export const STAIN = [0x8a5f3c, 0x9a7450, 0x6a4630, 0x7c5a3e] as const;
type Item = [id: string, dx: number, dz: number, y: number, o: Put];
const barrelAt = (dx: number, dz: number, k = 0): Item => ['wine_barrel_01', dx, dz, 0, { h: 0.86, ry: k }], crateAt = (dx: number, dz: number, y: number, ry: number, w = 0.44, h = 0.38, d = 0.7): Item => ['wooden_crate_02', dx, dz, y, { s: [w, h, d], ry }];
/** What each trade leaves standing along its front wall, in groups with a reason to be there. */
function group(kind: Building['kind'], r: number, k: (n: number) => number): Item[] {
  const box = crateAt(0, 0, 0, 1.57 + (k(1) - 0.5) * 0.2), low = ['wooden_crate_01', 0.05, 0.02, 0.38, { s: [0.62, 0.26, 0.34], ry: (k(2) - 0.5) * 0.5 }] as Item;
  switch (kind) {
    case 'store': case 'bakery': case 'cafe': return r < 0.5 ? [box, low, crateAt(0.72, 0, 0, 1.6, 0.4, 0.32, 0.6), ['wicker_basket_01', 0.72, 0, 0.32, { ry: 0.3, s: 1.1 }]] : [barrelAt(0, 0, 1), ['wicker_basket_02', 0.62, 0.02, 0, { s: 1.3, ry: 0.4 }], ['metal_jug', -0.55, -0.02, 0, { h: 0.52, ry: 2 }], ['wooden_broom', 1.02, -0.12, 0, { rx: -0.14, h: 1.42 }]];
    case 'salon': case 'tavern': return r < 0.6 ? [barrelAt(-0.36, 0, 0.4), barrelAt(0.4, 0.05, 2.2), ['wooden_bucket_01', 0.98, 0.1, 0, { h: 0.5, ry: 0.7 }]] : [box, crateAt(0.05, 0, 0.38, 1.7), barrelAt(0.82, 0, 1.1)];
    case 'stable': case 'smithy': return r < 0.5 ? [['wooden_bucket_02', 0, 0.05, 0, { ry: 1 }], ['rusted_spade_01', -0.55, -0.16, 0, { rx: -0.12, h: 1.2 }], ['picke_dirty_01', -0.95, -0.14, 0, { rx: -0.12 }]] : [barrelAt(0, 0, 2), ['wooden_bucket_01', 0.66, 0.05, 0, { h: 0.5, ry: 2 }], ['wooden_axe_02', -0.6, -0.14, 0, { rx: -0.16, ry: 1.57 }]];
    case 'warehouse': case 'depot': case 'sawmill': case 'workshop': case 'shed': return [box, crateAt(0.02, 0.02, 0.38, 1.5, 0.4, 0.34, 0.62), crateAt(0.8, 0, 0, 0.1, 0.44, 0.38, 0.5), ...(r < 0.5 ? [['rusted_spade_01', -0.75, -0.16, 0, { rx: -0.12, h: 1.2 }] as Item] : [barrelAt(-0.85, 0, 1)])];
    case 'hotel': case 'inn': return r < 0.5 ? [['Rockingchair_01', 0, 0.22, 0, { ry: 0.2 }], ['vintage_suitcase', 0.95, 0, 0, { ry: -0.1, s: 0.9 }]] : [['Rockingchair_01', 0, 0.2, 0, { ry: -0.25 }], ['wooden_broom', 0.75, -0.14, 0, { rx: -0.14, h: 1.42 }]];
    case 'home': case 'deco': return r < 0.34 ? [['Rockingchair_01', 0, 0.2, 0, { ry: 0.25 - k(3) * 0.5 }], ['wooden_bucket_01', 0.72, 0, 0, { h: 0.48, ry: k(4) * 6 }]] : r < 0.67 ? [['wooden_bucket_02', 0, 0.06, 0, { ry: 1 }], ['wooden_broom', 0.6, -0.14, 0, { rx: -0.14, h: 1.42 }], ['wicker_basket_01', -0.62, 0, 0, { ry: 0.4 }]] : [box, ['watering_can_metal_01', 0.02, 0, 0.38, { ry: 1.9, s: 1.15 }], ['metal_jug', 0.66, 0, 0, { h: 0.5 }]];
    case 'gunsmith': case 'post': case 'telegraph': case 'press': case 'tailor': return [box, low, ...(r < 0.5 ? [barrelAt(0.85, 0, 0.5)] : [])];
    case 'sheriff': case 'doctor': case 'barber': case 'office': return r < 0.5 ? [['wooden_bucket_01', 0.5, 0.02, 0, { h: 0.5, ry: 1 }], ['wooden_broom', 0, -0.14, 0, { rx: -0.14, h: 1.42 }]] : [barrelAt(0, 0, 1.6)];
    default: return [];
  }
}
/** Goods, tools and buckets along the front, close to the wall and clear of the door, so they are in nobody's way. */
export function dressing(g: Geo, b: Building) {
  const k = (n: number) => hash2(Math.round(b.x * 3), Math.round(b.z * 3), 200 + n), hw = b.w / 2, clear = (b.doorW ?? 1.2) / 2 + 1; if (hw - clear < 1.5) return;
  for (const s of [-1, 1]) { if (k(s + 5) > 0.72) continue; const x = s * (clear + 0.6 + k(s + 9) * Math.max(0, hw - clear - 2.1)); for (const [id, dx, dz, y, o] of group(b.kind, k(s + 13), (n) => k(n + s * 7))) scan(g, id, x + s * dx, 0.1 + y, b.d / 2 + 0.52 + dz, o); }
}
/** What stands beside the front, round the corner of the porch and out of the way: grain, hay, a wheel waiting for the smith, wood to split. */
export function yard(g: Geo, b: Building) {
  const k = (n: number) => hash2(Math.round(b.x * 3), Math.round(b.z * 3), 260 + n), hw = b.w / 2, hd = b.d / 2, farm = b.kind === 'stable' || b.kind === 'shed' || b.kind === 'smithy', shop = ['store', 'warehouse', 'depot', 'bakery', 'inn', 'hotel', 'tavern', 'salon'].includes(b.kind);
  const wheel = (x: number, z: number, r: number, s: number) => { g.use(MAT.plank); const n = 14, lean = 0.24; const at = (a: number, q: number): [number, number, number] => { const h = r + Math.cos(a) * q; return [x + s * (0.06 + (2 * r - h) * lean), h, z + Math.sin(a) * q]; }; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832; g.box(...at(a, r * 0.94), 0.055, 0.085, (6.2832 / n) * r * 0.98, 0x7a6248, { rx: a, rz: s * lean }); if (i % 2) g.box(...at(a, r * 0.5), 0.035, r * 0.86, 0.04, 0x84694c, { rx: a, rz: s * lean }); } g.box(...at(0, 0), 0.16, 0.17, 0.17, 0x5a4634, { rz: s * lean }); g.use(MAT.iron); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832; g.box(...at(a, r), 0.06, 0.012, (6.2832 / n) * r * 1.04, 0x4c423a, { rx: a, rz: s * lean }); } };
  const sack = (x: number, y: number, z: number, ry: number, c: number, up: boolean) => { g.use(MAT.cloth); if (up) g.loft(x, y, z, [[0, 0.19, 0.16], [0.05, 0.23, 0.19], [0.3, 0.225, 0.185], [0.46, 0.18, 0.14], [0.54, 0.06, 0.05], [0.6, 0.1, 0.08], [0.63, 0.09, 0.06]], c, { ry }, 12); else g.loft(x, y, z, [[0, 0.28, 0.18], [0.05, 0.34, 0.23], [0.13, 0.35, 0.24], [0.2, 0.3, 0.2], [0.235, 0.19, 0.11]], c, { ry }, 12); };
  const straw = (x: number, z: number, n: number, r: number) => { g.use(MAT.straw); for (let i = 0; i < n; i++) { const a = k(20 + i) * 6.28, q = Math.sqrt(k(50 + i)) * r; g.box(x + Math.sin(a) * q, 0.012 + (i % 3) * 0.006, z + Math.cos(a) * q, 0.2 + k(80 + i) * 0.22, 0.008, 0.035, 0xb39a5e, { ry: k(110 + i) * 6.28 }); } };
  for (const s of [-1, 1]) {
    const r = k(s + 1); if (r > (farm || shop ? 0.85 : 0.55)) continue; const x = s * (hw + 0.6), z = hd - 0.7 - k(s + 4) * Math.min(2, b.d * 0.2), q = k(s + 7);
    if (farm) { if (q < 0.5) { g.use(MAT.straw).bx(x, 0, z, 0.52, 0.42, 0.92, 0xa88f56, { ry: 0.08 }).bx(x + s * 0.04, 0.42, z - 0.05, 0.5, 0.4, 0.88, 0xb09760, { ry: -0.12 }); for (const e of [-0.24, 0.24]) g.box(x, 0.21, z + e, 0.535, 0.43, 0.014, 0x6a5834, { ry: 0.08 }); straw(x + s * 0.2, z + 0.2, 26, 1); } else { wheel(s * (hw + 0.17), z, 0.55, s); scan(g, 'wooden_bucket_01', x, 0, z + 0.95, { h: 0.46, ry: q * 6 }); straw(x, z + 0.5, 14, 0.9); } }
    else if (shop) { if (q < 0.45) { sack(x, 0, z, 0.2, 0xb8a47c, true); sack(x + s * 0.05, 0, z - 0.5, 1.2, 0xc0ac84, true); sack(x + s * 0.42, 0, z - 0.2, 1.5, 0xae9a72, false); sack(x + s * 0.4, 0.2, z - 0.22, 1.2, 0xbca880, false); } else if (q < 0.75) { crates(g, x + s * 0.05, 0, z - 0.2, 0.7, 0.9, 0.9, Math.round(q * 90), 0.06); scan(g, 'wine_barrel_01', x, 0, z + 0.72, { h: 0.86, ry: 1.3 }); } else { for (const [dx, dz, y] of [[0, 0, 0], [0.04, -0.72, 0], [0.02, -0.36, 0.84]] as const) scan(g, 'wine_barrel_01', x + s * dx, y, z + dz, { h: 0.84, ry: dz * 9 }); } }
    else if (q < 0.4) { wheel(s * (hw + 0.17), z, 0.5, s); } else if (q < 0.75) { g.use(MAT.bark).cyl(x + s * 0.1, 0.2, z, 0.2, 0.23, 0.4, 0x7a6248, {}, 12).use(MAT.plank); for (let i = 0; i < 6; i++) g.box(x + (k(130 + i) - 0.5) * 1, 0.05, z + 0.5 + k(140 + i) * 0.8, 0.09, 0.09, 0.4, 0x9a7c56, { ry: k(150 + i) * 6 }); scan(g, 'wooden_axe_02', x + s * 0.1, 0.38, z, { rx: -0.35, ry: 1.2 }); } else scan(g, 'wooden_bucket_02', x, 0, z, { ry: 1 });
  }
}
/** A stack of shipping crates filling a block of the given size. */
export function crates(g: Geo, x: number, y: number, z: number, w: number, h: number, d: number, seed: number, ry = 0): boolean {
  const rows = Math.max(1, Math.round(h / 0.46)), along = d >= w, L = along ? d : w, D = along ? w : d, cols = Math.max(1, Math.round(D / 0.5)); let ok = true;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const j = (hash2(seed, r * 7 + c, 5) - 0.5) * 0.05, o = -D / 2 + ((c + 0.5) * D) / cols, C = Math.cos(ry), S = Math.sin(ry), lx = along ? o : 0, lz = along ? 0 : o; ok = scan(g, 'wooden_crate_02', x + lx * C + lz * S, y + (r * h) / rows, z - lx * S + lz * C, { s: [D / cols - 0.02, h / rows - 0.004, L * (0.94 + j)], ry: ry + j + (along ? 0 : Math.PI / 2) + (hash2(seed, r + c, 6) < 0.5 ? Math.PI : 0), tint: [0xffffff, 0xe8dccb, 0xd4c8ba][(r + c + seed) % 3]! }) && ok; }
  return ok;
}
