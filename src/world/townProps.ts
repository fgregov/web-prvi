import type { Building, PropKind } from './layout';
import { hash2 } from '../core/rng';
import { COUNTY_SIGNS, LANDMARK_PROPS } from './landmarks';
import { OUTPOSTS } from './outlands';
import { JUNCTIONS, STREETS } from './streets';

export type PropRow = [PropKind, number, number, number?, number?];
/** Street furniture placed by hand where it tells what a place is for. */
const HAND: PropRow[] = [
  // Last Ember: market square
  ['stand', 10, -14], ['stand', 18, -14], ['stand', 26, -14], ['stand', 34, -14], ['wagon', 38, -20, 0.4], ['sacks', 14, -15], ['sacks', 22, -15.4], ['cratestack', 6, -20], ['barrel', 30, -15], ['notice', 3.4, -7.6], ['bench', 12, -8.4], ['bench', 30, -8.4], ['well', 22, -21], ['tree', 8, -25], ['tree', 36, -26],
  ['notice', 15, 75], ['bench', 17.6, 78.6], ['cart', -87, 27, 0.3], ['anvil', -87.4, -11.4], ['wagon', 99, 22, 1.4], ['cratestack', 88.6, 20], ['hitch', 89, 23, 1.57], ['trough', 88.8, -24],
  // Copper Bend
  ['railcar', 471, -447, 0], ['cratestack', 455, -428], ['cart', 455.6, -412, 0.3], ['logpile', 472, -431], ['notice', 344.4, -406.4], ['bench', 345, -398.4], ['well', 338, -426], ['garden', 300, -406, 0, 1], ['garden', 300, -374, 0, 1], ['bench', 440.6, -386.6], ['stones', 306, -490], ['watertank', 402, -468],
  // Willow Crossing
  ['stand', -482.6, -391.6], ['stand', -555, -384], ['wagon', -548, -392, 0.2], ['hay', -441, -391], ['hay', -439.6, -393], ['cart', -460, -375, 0.6], ['notice', -520, -392], ['bench', -499, -389.6], ['tree', -538, -345], ['wagon', -482, -262, 1.2], ['hay', -452, -262], ['hay', -455, -260], ['trough', -479, -285], ['anvil', -446, -392],
  ...[-600, -592, -584, -576].flatMap((x) => [-312, -304, -296].map((z): PropRow => ['appletree', x, z, (x * z) % 6, 1])),
  // Mercy Station
  ['notice', -459, 308.6], ['bench', -474.6, 306.4], ['garden', -478, 418, 0, 1], ['garden', -532, 398, 0, 1], ['logpile', -485.6, 417], ['tree', -530, 344], ['tree', -512, 334], ['bench', -468.6, 418, 1.57], ['well', -440, 418], ['planter', -471.4, 319.2], ['beehive', -428, 440], ['beehive', -426, 442], ['tree', -424, 430],
  // Rivermark Landing
  ['crane', -201, 1123], ['crane', -201, 1177], ['cratestack', -200, 1109], ['cratestack', -198, 1141], ['cratestack', -199.6, 1158.6], ['barrel', -198.6, 1144.4], ['barrel', -200, 1190], ['bollard', -205, 1113], ['bollard', -205, 1147], ['bollard', -205, 1153], ['bollard', -205, 1181], ['boat', -199, 1206, 0.4], ['boat', -199, 1211, 1.2], ['boat', -200, 1093, 0.8], ['wagon', -165, 1200 - 8, 1.57], ['cart', -170, 1099 - 5, 0.2],
  ['stand', -86, 1160], ['stand', -78, 1160], ['stand', -70, 1160], ['sacks', -82, 1161], ['bench', -92, 1157.6], ['notice', -66, 1158], ['well', -78, 1172], ['tree', -92, 1170], ['tree', -68, 1176], ['watertower', 18, 1128], ['hitch', 8, 1160, 1.57], ['trough', 9, 1166], ['bench', -193.6, 1136, 1.57], ['bench', -193.6, 1168, 1.57], ['sacks', -121, 1092], ['logpile', -145, 1086],
  // Juniper Reach
  ['logpile', 134, -1172], ['logpile', 134, -1150], ['logpile', 112, -1184], ['wagon', 104, -1150, 0.1], ['stand', 46, -1112], ['notice', 60, -1126], ['bench', 40, -1108], ['well', 44, -1140], ['hitch', 48, -1090, 1.57], ['trough', -14, -1124], ['hay', -38, -1140], ['hay', -36, -1142], ['tower', 138, -1090], ['campfire', 44, -1150], ['log', 41, -1150], ['log', 47, -1150], ['firewood', 25, -1138], ['cairn', -30, -1168], ['garden', 40, -1090, 0, 1],
  // Slatewater Junction
  ['engine', 892, 816, Math.PI / 2], ['railcar', 883.4, 816, Math.PI / 2], ['railcar', 876, 816, Math.PI / 2], ['railcar', 990, 816, Math.PI / 2], ['watertank', 946, 810], ['cratestack', 836, 806], ['cratestack', 838, 802], ['cratestack', 870, 800], ['wagon', 854, 806, 0.2], ['barrel', 872, 797], ['crane', 912, 809], ['notice', 877, 795.6], ['bench', 899, 796, 0], ['stand', 836, 750], ['stand', 844, 750], ['notice', 854.6, 698], ['well', 940, 700], ['tree', 936, 706], ['tree', 944, 706], ['hitch', 954, 746, 1.57], ['trough', 976.6, 744], ['wagon', 990, 752, 0.7], ['signpost', 794, 744], ['watertower', 1000, 716],
];
/** Lamps, corner signs and yards; every item keeps clear of walls, doorways and streets. */
export function TOWN_PROPS(buildings: readonly Building[], base: readonly (readonly [PropKind, number, number, number?, number?])[]): PropRow[] {
  const out: PropRow[] = [], all: [number, number][] = [...base.map((q): [number, number] => [q[1], q[2]])];
  const loc = (b: Building, x: number, z: number): [number, number] => (b.door === 's' ? [b.x + x, b.z + z] : b.door === 'n' ? [b.x - x, b.z - z] : b.door === 'e' ? [b.x + z, b.z - x] : [b.x - z, b.z + x]);
  const inv = (b: Building, x: number, z: number): [number, number] => { const dx = x - b.x, dz = z - b.z; return b.door === 's' ? [dx, dz] : b.door === 'n' ? [-dx, -dz] : b.door === 'e' ? [-dz, dx] : [dz, -dx]; };
  const seg = (x: number, z: number, a: readonly [number, number], c: readonly [number, number]) => { const dx = c[0] - a[0], dz = c[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const street = (x: number, z: number) => { let m = 1e9; for (const s of STREETS) for (let i = 0; i < s.pts.length - 1; i++) m = Math.min(m, seg(x, z, s.pts[i]!, s.pts[i + 1]!)); return m; };
  const near = (x: number, z: number) => buildings.filter((b) => Math.abs(b.x - x) < 22 && Math.abs(b.z - z) < 22);
  /** Free of buildings (with a margin), doorways, streets and other props. */
  const ok = (x: number, z: number, r: number, road: number, gap = 1.9) => street(x, z) > road && !near(x, z).some((b) => { const [lx, lz] = inv(b, x, z); return (Math.abs(lx) < b.w / 2 + r && lz > -b.d / 2 - r && lz < b.d / 2 + r) || (Math.abs(lx) < b.doorW / 2 + 0.8 + r && lz > 0 && lz < b.d / 2 + 6); }) && !all.some(([a, c]) => Math.hypot(a - x, c - z) < r + gap);
  const put = (k: PropKind, x: number, z: number, r: number, road: number, rot = 0, s = 1) => { if (!ok(x, z, r, road)) return false; all.push([x, z]); out.push([k, x, z, rot, s]); return true; };
  for (const h of HAND) { all.push([h[1], h[2]]); out.push(h); }
  // Corner signs
  for (const j of JUNCTIONS) { let done = false; for (const o of [3.9, 4.8, 6]) for (const [a, c] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) if (!done && put('streetsign', j.x + a * o, j.z + c * o, 0.25, 2.9)) done = true; }
  // Street lamps every 26 m on alternating sides
  for (const s of STREETS) {
    if (['last_ember.founders', 'copper_bend.copper', 'mercy_station.mercy'].includes(s.id)) continue;
    let acc = 13, side = 1;
    for (let i = 0; i < s.pts.length - 1; i++) {
      const [ax, az] = s.pts[i]!, [bx, bz] = s.pts[i + 1]!, L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L, off = s.type === 'lane' ? 3 : 4;
      for (; acc < L; acc += 26) { const x = ax + ((bx - ax) * acc) / L, z = az + ((bz - az) * acc) / L; if (!put('lamp', x + nx * off * side, z + nz * off * side, 0.2, off - 0.3)) put('lamp', x - nx * off * side, z - nz * off * side, 0.2, off - 0.3); side = -side; }
      acc -= L;
    }
  }
  // Yards behind the houses, wares beside the shops
  for (const b of buildings) {
    if (!b.district || b.poi === 'threepines' || OUTPOSTS.some((o) => o.id === b.poi)) continue;
    const h = (k: number) => hash2(Math.round(b.x), Math.round(b.z), 60 + k), hw = b.w / 2, hd = b.d / 2, P = (k: PropKind, x: number, z: number, r: number, rot = 0, road = 3.2) => { const [X, Z] = loc(b, x, z); return put(k, X, Z, r, road, rot + { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[b.door]); };
    if (b.home) {
      const back = ([['firewood', 0.9], ['laundry', 1.6], ['outhouse', 1], ['garden', 1.7], [b.poi === 'juniper' ? 'pinetree' : 'tree', 1], ['coop', 1.1], ['rainbarrel', 0.5]] as [PropKind, number][]);
      const o = Math.floor(h(1) * back.length); let n = 0;
      for (let i = 0; i < back.length && n < 3; i++) { const [k, r] = back[(o + i * 3) % back.length]!; if (P(k, (h(2 + i) - 0.5) * (b.w - 2), -hd - 1.6 - h(9 + i) * 2.4, r)) n++; }
      if (h(20) > 0.45) P(h(21) > 0.5 ? 'planter' : 'rainbarrel', hw - 0.7, hd + 3, 0.45);
      if (h(22) > 0.6) P('bench', -hw + 1.4, hd + 2.9, 0.4);
    } else if (b.poi !== 'last_ember' || b.district) {
      const ware = (['barrel', 'crate', 'sacks', 'barrel', 'planter'] as PropKind[]);
      P(ware[Math.floor(h(3) * 5)]!, hw - 0.7, hd + 2.9, 0.5); if (h(4) > 0.4) P(ware[Math.floor(h(5) * 5)]!, -hw + 0.7, hd + 2.9, 0.5);
      if (h(6) > 0.5) P('bench', -hw * 0.55, hd + 2.9, 0.4); if (h(7) > 0.4) P('crate', (h(8) - 0.5) * b.w * 0.8, -hd - 1.3, 0.8);
      if (h(10) > 0.7) P('outhouse', (h(11) - 0.5) * b.w * 0.8, -hd - 2.6, 1);
    }
  }
  for (const [k, x, z] of COUNTY_SIGNS) if (!buildings.some((b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + 2.5)) out.push([k, x, z, 0]);
  for (const [k, x, z, rot] of LANDMARK_PROPS) out.push([k, x, z, rot ?? 0]);
  return out;
}
