import { hash2 } from '../core/rng';
import { furnOf, type BKind, type Building } from '../world/layout';
import { Geo, MAT } from './geo';

/** An opening in a wall. `side` is seen from inside, facing the entrance: f(ront), b(ack), l(eft), r(ight); `c` runs along x or z. */
export interface Hole { side: 'f' | 'b' | 'l' | 'r'; c: number; w: number; y0: number; y1: number; door?: boolean }
const BARN = new Set<BKind>(['stable', 'warehouse', 'sawmill', 'smithy', 'workshop', 'shed']);
/** Barns and mills show their rafters; everything else has a boarded ceiling. */
export const openRoof = (b: Building) => BARN.has(b.kind) && b.roof === 'gable';
/** Height of the ceiling above the ground of the building. Upper storeys are real, so a two-storey house has a slab between them. */
export const ceiling = (b: Building) => b.ceil ?? (b.floors === 2 ? 3.36 : b.h - 0.1);

/** Every door and window of an enterable building; walls, linings, frames and curtains are all made from this one list. */
export function holes(b: Building): Hole[] {
  const { w, d } = b, hw = w / 2, hd = d / 2, out: Hole[] = [{ side: 'f', c: 0, w: b.doorW, y0: 0, y1: 2.6, door: true }];
  if (b.back) out.push({ side: 'b', c: 0, w: b.doorW, y0: 0, y1: 2.6, door: true });
  if (b.kind === 'mine') return out;
  const add = (side: Hole['side'], c: number) => {
    // A shelf or a bar standing against the wall leaves no room for a window behind it
    const tall = furnOf(b).some((f) => f.h > 1.2 && !f.soft && f.k !== 'stairs' && (side === 'f' ? f.z + f.d / 2 > hd - 1 && Math.abs(f.x - c) < f.w / 2 + 0.7 : (side === 'l' ? f.x - f.w / 2 < -hw + 1 : f.x + f.w / 2 > hw - 1) && Math.abs(f.z - c) < f.d / 2 + 0.7));
    if (!tall) out.push({ side, c, w: 1, y0: 1.075, y1: 2.325 });
  };
  const fx = (hw + b.doorW / 2) / 2; if (b.kind !== 'stable' || w > 14) { add('f', -fx); add('f', fx); }
  for (const s of ['l', 'r'] as const) { add(s, -d * 0.18); if (d > 10) add(s, d * 0.24); }
  return out;
}
/** One side of the house as solid pieces around its openings. `off` moves the skin inward from the wall's centre line. */
export function wallSide(g: Geo, b: Building, side: Hole['side'], list: Hole[], y0: number, y1: number, T: number, off: number, color: number, v?: 1) {
  const front = side === 'f' || side === 'b', half = front ? b.w / 2 : b.d / 2, at = (front ? b.d / 2 : b.w / 2) - off, sgn = side === 'f' || side === 'r' ? 1 : -1;
  const put = (a: number, c: number, lo: number, hi: number) => { if (c - a < 0.01 || hi - lo < 0.01) return; if (front) g.bx((a + c) / 2, lo, sgn * at, c - a, hi - lo, T, color, v ? { v } : undefined); else g.bx(sgn * at, lo, (a + c) / 2, T, hi - lo, c - a, color, v ? { v } : undefined); };
  let x = -half; const edge = off > 0 ? off : 0; x += edge;
  for (const h of list.filter((q) => q.side === side).sort((p, q) => p.c - q.c)) { const a = h.c - h.w / 2, c = h.c + h.w / 2; put(x, a, y0, y1); put(a, c, y0, Math.min(y1, Math.max(y0, h.y0))); put(a, c, Math.max(y0, h.y1), y1); x = c; }
  put(x, half - edge, y0, y1);
}
interface Style { low: [number, number] | null; high: [number, number]; ceil: number; beam: number; floor: number; curtain?: number; lamp: 'lamp' | 'wheel' | 'lantern' }
const D = 0x4a3222;
export function styleOf(b: Building): Style {
  const pick = <T,>(l: T[]) => l[Math.floor(hash2(b.x, b.z, 17) * l.length)]!;
  const S = (low: Style['low'], high: Style['high'], o: Partial<Style> = {}): Style => ({ low, high, ceil: 0x766856, beam: D, floor: 0x7d6248, lamp: 'lamp', ...o });
  switch (b.kind) {
    case 'salon': return b.id === 'saloon' ? S([MAT.plank, 0x5a4636], [MAT.paper, 0x84745c], { ceil: 0x6a5644, beam: 0x392c24, floor: 0x6a543e, curtain: 0x5c423a, lamp: 'wheel' }) : S([MAT.plank, 0x4f4032], [MAT.paper, 0x4f6259], { ceil: 0x74593f, floor: 0x6a5440, curtain: 0x2f4a46, lamp: 'wheel' });
    case 'tavern': return S([MAT.plank, 0x604630], [MAT.plank, 0x8c7050], { ceil: 0x66503a, floor: 0x6a5038, curtain: 0x5a4a30 });
    case 'hotel': return S([MAT.plank, 0x6a4830], pick([[MAT.paper, 0x8f9a78], [MAT.paper, 0xa08a68], [MAT.paper, 0x7a8a92]]), { ceil: 0xb0a184, floor: 0x7a5c40, curtain: pick([0x5c3a34, 0x3f5a52, 0x7a6a4a]) });
    case 'inn': return S([MAT.plank, 0x6e5036], [MAT.plaster, 0xc4b594], { curtain: 0x7a4a34 });
    case 'home': return S([MAT.plank, pick([0x6f5a44, 0x7a6248, 0x5e6a5c])], pick([[MAT.paper, 0xb8a988], [MAT.paper, 0x93a19a], [MAT.paper, 0xb49a86], [MAT.plaster, 0xc9bea2]]), { ceil: 0x9a8262, curtain: pick([0xc9bc9c, 0x6a7a80, 0x8a4a3c]) });
    case 'store': case 'gunsmith': case 'tailor': case 'bakery': return S(null, [MAT.plank, b.kind === 'gunsmith' ? 0x75604a : 0x9a8264], { ceil: 0x7a6c58 });
    case 'cafe': return S([MAT.plank, 0x5a6e72], [MAT.plaster, 0xcabf9f], { ceil: 0xa89470, curtain: 0xb9ab88 });
    case 'doctor': case 'barber': return S([MAT.paint, 0x7f938c], [MAT.plaster, 0xcfc8b2], { ceil: 0xb7ab90, curtain: 0xd8d0ba });
    case 'sheriff': return S([MAT.plank, 0x5a4634], [MAT.plaster, 0xa89a80], { ceil: 0x6e573e, beam: 0x3c2a1c, lamp: 'lantern' });
    case 'court': case 'hall': case 'school': case 'depot': case 'telegraph': case 'post': case 'press': return S([MAT.plank, 0x6a5038], [MAT.paint, pick([0xb3a688, 0xa2a68e, 0xb09a78])], { ceil: 0x977d5c });
    case 'office': return S([MAT.plank, 0x4a3a2e], [MAT.plank, 0x6e5c48], { ceil: 0x5e4a38 });
    case 'mine': return S(null, [MAT.sandstone, 0x6a5446], { ceil: 0x5a4638, beam: 0x3f2d20, floor: 0x5e4c3c, lamp: 'lantern' });
    default: return S(null, [MAT.plank, 0x846a4e], { ceil: 0x6e583f, floor: 0x72593f, lamp: 'lantern' });
  }
}
/** Linings, ceiling, beams, frames, curtains and lamps of a room. Returns where its lamps hang, in the building's own axes. */
export function room(b: Building, g: Geo, gl: Geo): [number, number, number][] {
  const { w, d, h } = b, hw = w / 2, hd = d / 2, S = styleOf(b), list = holes(b), top = ceiling(b), base = 0.14, open = openRoof(b), sides = ['f', 'b', 'l', 'r'] as const, upper = b.floors === 2 ? h - 0.1 : 0;
  // Two skins: wainscot below, paper, plaster or boards above. They sit just proud of the wall's inner face.
  for (const s of sides) {
    const v = S.high[0] === MAT.plank && (b.kind !== 'store') ? 1 as const : undefined;
    if (S.low) { g.use(S.low[0]); wallSide(g, b, s, list, base, 1.02, 0.03, 0.15, S.low[1], 1); g.use(MAT.plank); wallSide(g, b, s, list, 1.02, 1.08, 0.06, 0.15, S.beam); }
    g.use(S.high[0]); wallSide(g, b, s, list, S.low ? 1.08 : base, open ? h : top, 0.02, 0.15, S.high[1], v);
    g.use(MAT.plank); wallSide(g, b, s, list, base, base + 0.13, 0.05, 0.16, S.beam); if (!open) wallSide(g, b, s, list, top - 0.16, top, 0.06, 0.16, S.beam);
    if (upper) { g.use(S.high[0]); wallSide(g, b, s, [], top + 0.16, upper, 0.02, 0.15, S.high[1]); }
  }
  const step = Math.max(1.8, d / Math.max(2, Math.round(d / 2.3))), stairs = furnOf(b).find((f) => f.k === 'stairs');
  g.use(MAT.plank);
  if (open) {
    // King-post trusses under the real roof boards
    const rh = w * 0.3, n = Math.max(2, Math.round(d / 3.4)); for (const e of [-1, 1]) g.gable(0, h - 0.02, e * (hd - 0.3), w - 0.3, rh - 0.1, 0.02, S.high[1]);
    for (let i = 0; i <= n; i++) { const z = -hd + 0.25 + (i * (d - 0.5)) / n; g.box(0, h - 0.1, z, w - 0.2, 0.2, 0.18, S.beam).box(0, h + rh / 2 - 0.1, z, 0.16, rh - 0.1, 0.16, S.beam); for (const s of [-1, 1]) g.box(s * hw * 0.5, h + rh / 2 - 0.2, z, Math.hypot(hw, rh), 0.16, 0.14, S.beam, { rz: -s * Math.atan2(rh, hw) }).box(s * w * 0.14, h + rh * 0.3, z, 0.12, w * 0.24, 0.12, S.beam, { rz: -s * 0.9 }); }
    for (const s of [-1, 1]) for (const k of [0.3, 0.68]) g.box(s * hw * k, h + rh * (1 - k) - 0.14, 0, 0.12, 0.14, d - 0.1, S.beam, { rz: -s * Math.atan2(rh, hw) });
  } else {
    const slab = (x0: number, x1: number, z0: number, z1: number, y: number) => { if (x1 - x0 > 0.02 && z1 - z0 > 0.02) g.bx((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.14, z1 - z0, S.ceil); };
    if (stairs) {
      // The slab leaves a well above the stairs, with a rail around it on the upper landing
      const a = stairs.x - stairs.w / 2 - 0.1, c = stairs.x + stairs.w / 2 + 0.05, z0 = stairs.z - stairs.d / 2, z1 = stairs.z + stairs.d * 0.2;
      slab(-hw, a, -hd, hd, top); slab(c, hw, -hd, hd, top); slab(a, c, -hd, z0, top); slab(a, c, z1, hd, top);
      g.bx(a - 0.03, top - 0.2, (z0 + z1) / 2, 0.08, 0.36, z1 - z0, S.beam).bx((a + c) / 2, top - 0.2, z1 + 0.03, c - a, 0.36, 0.08, S.beam);
      for (let z = z0; z < z1; z += 0.34) g.bx(a - 0.05, top + 0.14, z, 0.05, 0.85, 0.05, S.beam); g.bx(a - 0.05, top + 0.96, (z0 + z1) / 2, 0.08, 0.07, z1 - z0, S.beam);
    } else slab(-hw, hw, -hd, hd, top);
    if (upper) { g.bx(0, upper, 0, w, 0.1, d, S.ceil); gl.box(hw - 0.17, 4.6, -d * 0.2, 0.04, 1.25, 1, 0xffffff); }
    for (let z = -hd + step; z < hd - 0.6; z += step) { const cut = stairs && z > stairs.z - stairs.d / 2 && z < stairs.z + stairs.d * 0.22 ? stairs.x - stairs.w / 2 - 0.15 : hw - 0.15; g.box((cut - hw + 0.15) / 2, top - 0.1, z, cut + hw - 0.15, 0.2, 0.17, S.beam); }
    if (w > 12) for (const s of [-1, 1]) if (!stairs || s < 0) g.box(s * w * 0.25, top - 0.22, 0, 0.2, 0.1, d - 0.4, S.beam);
  }
  // Frames, sills and curtains on the inside of every opening
  for (const o of list) {
    const front = o.side === 'f' || o.side === 'b', s = o.side === 'f' || o.side === 'r' ? 1 : -1, at = s * ((front ? hd : hw) - 0.17), T = S.beam, put = (c: number, y: number, n: number, ww: number, hh: number, dd: number, color: number) => (front ? g.box(c, y, at - s * n, ww, hh, dd, color) : g.box(at - s * n, y, c, dd, hh, ww, color));
    g.use(MAT.plank); const lo = Math.max(base, o.y0), H = o.y1 - lo; for (const e of [-1, 1]) put(o.c + e * (o.w / 2 + 0.05), lo + H / 2, 0, 0.11, H + 0.2, 0.05, T); put(o.c, o.y1 + 0.05, 0, o.w + 0.2, 0.11, 0.06, T);
    if (!o.door) {
      put(o.c, o.y0 - 0.03, 0.05, o.w + 0.28, 0.05, 0.16, T);
      if (S.curtain) { g.use(MAT.cloth); put(o.c, o.y1 + 0.03, 0.07, o.w + 0.34, 0.16, 0.05, S.curtain); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) put(o.c + e * (o.w / 2 + 0.05 - i * 0.09), o.y1 - 0.62, 0.06 + (i % 2) * 0.025, 0.1, 1.3, 0.035, S.curtain); }
    }
  }
  if (b.kind === 'salon') { g.use(MAT.plank); for (const e of [-1, 1]) { const x = e * b.doorW * 0.36, r = e * 0.32; g.box(x, 1.3, hd - 0.32, b.doorW * 0.24, 0.12, 0.05, 0x5a3422, { ry: r }).box(x, 0.72, hd - 0.32, b.doorW * 0.24, 0.12, 0.05, 0x5a3422, { ry: r }); for (let i = 0; i < 5; i++) g.box(x, 0.84 + i * 0.09, hd - 0.32, b.doorW * 0.22, 0.05, 0.03, 0x6d4630, { ry: r, rx: 0.4 }); g.box(e * (b.doorW / 2 - 0.05), 1.02, hd - 0.2, 0.08, 0.8, 0.08, 0x4a2a1a); } }
  return lamps(b, g, gl, S, open ? h - 0.2 : top);
}
function lamps(b: Building, g: Geo, gl: Geo, S: Style, top: number): [number, number, number][] {
  const { w, d } = b, out: [number, number, number][] = [], I = 0x4a4642, nx = w > 14 ? 2 : 1, nz = d > 11 ? 2 : 1, y = Math.min(2.55, top - 0.7);
  if (b.kind === 'hotel') out.push([-5.5, y, 3], [2, y, 3], [-6, y, -4], [0, y, -4], [6, y, -4]);
  else if (b.kind === 'inn') out.push([-3, y, 2], [4, y, 2.6], [-4.8, y, -3.2], [0.6, y, -3.2]);
  else for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) out.push([nx > 1 ? (i - 0.5) * w * 0.46 : 0, y, nz > 1 ? (k - 0.5) * d * 0.46 + 0.6 : 0.3]);
  for (const [x, ly, z] of out) {
    g.use(MAT.iron).cyl(x, (ly + top) / 2 + 0.14, z, 0.012, 0.012, top - ly - 0.2, I, {}, 5);
    if (S.lamp === 'wheel') { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.use(MAT.plank).box(x + Math.sin(a) * 0.62, ly + 0.02, z + Math.cos(a) * 0.62, 0.34, 0.08, 0.07, D, { ry: a }); if (i % 2 === 0) { g.use(MAT.iron).cyl(x + Math.sin(a) * 0.62, ly + 0.1, z + Math.cos(a) * 0.62, 0.05, 0.035, 0.05, I); gl.cyl(x + Math.sin(a) * 0.62, ly + 0.2, z + Math.cos(a) * 0.62, 0.028, 0.042, 0.15, 0xffffff, {}, 7); } } g.use(MAT.plank).box(x, ly + 0.02, z, 1.2, 0.05, 0.06, D).box(x, ly + 0.02, z, 0.06, 0.05, 1.2, D); for (const a of [0.8, 2.9, 5]) g.use(MAT.iron).cyl(x + Math.sin(a) * 0.3, ly + 0.3, z + Math.cos(a) * 0.3, 0.008, 0.008, 0.82, I, { rx: Math.cos(a) * 0.82, rz: -Math.sin(a) * 0.82 }, 4); }
    else if (S.lamp === 'lantern') { g.use(MAT.iron).cyl(x, ly - 0.16, z, 0.1, 0.12, 0.05, I).cyl(x, ly + 0.16, z, 0.03, 0.13, 0.12, I); for (const a of [0.7, 2.3, 3.8, 5.4]) g.cyl(x + Math.sin(a) * 0.1, ly, z + Math.cos(a) * 0.1, 0.008, 0.008, 0.3, I, {}, 4); gl.cyl(x, ly - 0.02, z, 0.07, 0.07, 0.24, 0xffffff, {}, 9); }
    else { g.use(MAT.iron).cyl(x, ly - 0.05, z, 0.13, 0.07, 0.16, 0x8a6c3a, {}, 12).cyl(x, ly + 0.3, z, 0.05, 0.3, 0.14, 0x5f6a62, {}, 14); gl.cyl(x, ly + 0.11, z, 0.045, 0.07, 0.2, 0xffffff, {}, 9); }
  }
  return out;
}
/** Extent of a room in world axes, inside its walls. */
export function roomBox(b: Building): [number, number, number, number] { const s = b.door === 'e' || b.door === 'w', hw = (s ? b.d : b.w) / 2 - 0.12, hd = (s ? b.w : b.d) / 2 - 0.12; return [b.x - hw, b.z - hd, b.x + hw, b.z + hd]; }

