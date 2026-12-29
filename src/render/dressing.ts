import { hash2 } from '../core/rng';
import type { Building } from '../world/layout';
import type { Geo } from './geo';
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
/** A stack of shipping crates filling a block of the given size. */
export function crates(g: Geo, x: number, y: number, z: number, w: number, h: number, d: number, seed: number, ry = 0): boolean {
  const rows = Math.max(1, Math.round(h / 0.46)), along = d >= w, L = along ? d : w, D = along ? w : d, cols = Math.max(1, Math.round(D / 0.5)); let ok = true;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const j = (hash2(seed, r * 7 + c, 5) - 0.5) * 0.05, o = -D / 2 + ((c + 0.5) * D) / cols, C = Math.cos(ry), S = Math.sin(ry), lx = along ? o : 0, lz = along ? 0 : o; ok = scan(g, 'wooden_crate_02', x + lx * C + lz * S, y + (r * h) / rows, z - lx * S + lz * C, { s: [D / cols - 0.02, h / rows - 0.004, L * (0.94 + j)], ry: ry + j + (along ? 0 : Math.PI / 2) + (hash2(seed, r + c, 6) < 0.5 ? Math.PI : 0), tint: [0xffffff, 0xe8dccb, 0xd4c8ba][(r + c + seed) % 3]! }) && ok; }
  return ok;
}
