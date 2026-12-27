import { OUT_ROADS } from './outlands';
import type { Poly } from './worldDefinition';

/** Named streets of the seven towns. The same lines carve the terrain, carry riders and residents, and appear on the map. */
export type StreetType = 'avenue' | 'street' | 'lane' | 'road';
export interface Street { id: string; town: string; name: string; type: StreetType; pts: Poly }
/** Visible surface width in metres. */
export const STREET_WIDTH: Record<StreetType, number> = { avenue: 8, road: 6.5, street: 6, lane: 4.4 };
const T = (town: string, l: [id: string, name: string, type: StreetType, ...pts: [number, number][]][]): Street[] => l.map(([id, name, type, ...pts]) => ({ id: `${town}.${id}`, town, name, type, pts }));

export const STREETS: Street[] = [
  ...T('last_ember', [
    ['founders', 'Founders Avenue', 'avenue', [-80, 40], [0, 40], [84, 39]],
    ['bell', 'Bell Street', 'street', [-27.5, 40], [-27.5, -36]],
    ['market', 'Market Street', 'street', [-84.2, -2], [84, -2]],
    ['cedar', 'Cedar Row', 'lane', [-87.6, -36], [84, -36]],
    ['courthouse', 'Courthouse Lane', 'street', [-77.9, 70], [82, 70]],
    ['millers', "Millers' Walk", 'lane', [-75.3, 106], [80, 106]],
    ['stable', 'Stable Road', 'road', [-87.6, -36], [-80, 40], [-75.3, 106]],
    ['station', 'Station Road', 'road', [84, -36], [84, 39], [82, 70], [80, 106]],
    ['well', 'Well Lane', 'lane', [-38.5, 40], [-38.5, 70]],
    ['chandlers', "Chandlers' Lane", 'lane', [-10, 70], [-10, 106]],
  ]),
  ...T('copper_bend', [
    ['copper', 'Copper Avenue', 'avenue', [390, -345], [390, -476]],
    ['ledger', 'Ledger Street', 'street', [390, -403], [322, -403]],
    ['mill', 'Mill Road', 'road', [322, -337], [322, -503.5]],
    ['prospectors', "Prospectors' Row", 'lane', [390, -394.5], [450, -394.5]],
    ['foundry', 'Foundry Lane', 'street', [450, -470], [450, -345], [421.3, -305]],
    ['assay', 'Assay Row', 'lane', [322, -337], [385, -335]],
    ['mine', 'Mine Road', 'lane', [390, -476], [450, -470]],
  ]),
  ...T('willow_crossing', [
    ['river', 'River Road', 'avenue', [-428, -330], [-600, -330]],
    ['bridge', 'Bridge Street', 'street', [-428, -385], [-428, -280]],
    ['haymarket', 'Haymarket Street', 'street', [-428, -385], [-540, -385]],
    ['ranchers', "Ranchers' Way", 'road', [-428, -280], [-540, -280]],
    ['orchard', 'Orchard Lane', 'lane', [-540, -385], [-540, -280]],
    ['meadow', 'Meadow Lane', 'lane', [-481, -330], [-481, -385]],
  ]),
  ...T('mercy_station', [
    ['mercy', 'Mercy Lane', 'street', [-520, 366], [-470, 370], [-420, 352]],
    ['lantern', 'Lantern Walk', 'lane', [-520, 366], [-526, 330], [-508, 314], [-440, 314], [-420, 352]],
    ['garden', 'Garden Road', 'lane', [-520, 366], [-526, 410], [-516, 427], [-430, 427], [-412, 400], [-420, 352]],
    ['haven', 'Haven Court', 'lane', [-465, 368.2], [-465, 427]],
  ]),
  ...T('rivermark', [
    ['riverfront', 'Riverfront Road', 'road', [-190, 1066], [-190, 1240]],
    ['dock', 'Dock Street', 'street', [-150, 1100], [-150, 1240]],
    ['exchange', 'Exchange Avenue', 'avenue', [-190, 1150], [0, 1150]],
    ['watermill', 'Watermill Lane', 'lane', [-190, 1100], [0, 1100]],
    ['pearl', 'Pearl Row', 'lane', [-190, 1200], [0, 1200]],
    ['ferry', 'Ferry Road', 'road', [-262, 1240], [-60, 1240]],
    ['heron', 'Heron Lane', 'lane', [-60, 1100], [-60, 1240]],
    ['hill', 'Hill Street', 'street', [0, 1100], [0, 1200]],
  ]),
  ...T('juniper', [
    ['ridge', 'Ridge Road', 'avenue', [-46, -1120], [140, -1120]],
    ['timber', 'Timber Street', 'road', [110, -1170], [110, -1066]],
    ['pine', 'Pine Lane', 'lane', [0, -1170], [110, -1170]],
    ['saddle', 'Saddle Way', 'street', [0, -1170], [0, -1066]],
    ['chapel', 'Chapel Lane', 'lane', [0, -1066], [110, -1066]],
    ['cut', "Loggers' Cut", 'lane', [55, -1170], [55, -1066]],
  ]),
  ...T('slatewater', [
    ['depot', 'Depot Avenue', 'avenue', [800, 740], [1000, 740]],
    ['freight', 'Freight Road', 'road', [800, 790], [950, 790]],
    ['exchange', 'Exchange Street', 'street', [800, 690], [980, 690]],
    ['telegraph', 'Telegraph Street', 'street', [850, 645], [850, 790]],
    ['stagecoach', 'Stagecoach Lane', 'road', [950, 645], [950, 790]],
    ['slate', 'Slate Row', 'lane', [850, 645], [950, 645]],
    ['cutters', "Cutters' Lane", 'lane', [800, 690], [800, 790]],
  ]),
];

/** County roads added beyond the original valley. Every new town has at least two ways in. */
export const COUNTY_ROADS: { name: string; pts: Poly }[] = [
  { name: 'South River Road', pts: [[-62, 600], [-22, 660], [10, 760], [4, 880], [0, 1000], [0, 1100]] },
  { name: 'Westbank Trail', pts: [[-480, 427], [-508, 560], [-480, 740], [-420, 920], [-330, 1130], [-262, 1240]] },
  { name: 'Freight Corridor', pts: [[0, 1150], [120, 1140], [300, 1120], [470, 1040], [640, 920], [760, 800], [800, 740]] },
  { name: 'Canyon Road', pts: [[500, 300], [590, 420], [690, 560], [770, 670], [800, 690]] },
  { name: 'East Range Road', pts: [[480, -230], [620, -290], [770, -310], [890, -180], [950, 40], [948, 300], [910, 500], [900, 645]] },
  { name: 'Pineglass Pass', pts: [[80, -640], [118, -760], [86, -900], [58, -990], [55, -1066]] },
  { name: 'High Timber Road', pts: [[110, -1066], [230, -1060], [380, -990], [500, -840], [520, -660], [470, -540], [450, -470]] },
  { name: 'Northwest Trail', pts: [[-540, -385], [-590, -520], [-600, -700], [-550, -860], [-486, -940], [-422, -940], [-300, -980], [-170, -1080], [-46, -1120]] },
  ...OUT_ROADS,
];
/** Decorative railway through Slatewater Junction; the bed is kept level like a road. */
export const RAIL: Poly = [[806, 816], [1010, 816], [1180, 790], [1380, 800], [1590, 780], [1900, 800], [2300, 804], [2700, 804], [3260, 830]];

export const streetById = (id: string) => STREETS.find((s) => s.id === id);
/** Points where two streets of one town meet: signs stand here and residents turn. */
export const JUNCTIONS: { x: number; z: number; streets: Street[] }[] = [];
for (let i = 0; i < STREETS.length; i++) for (let j = i + 1; j < STREETS.length; j++) {
  const a = STREETS[i]!, b = STREETS[j]!; if (a.town !== b.town) continue;
  const hit = meet(a.pts, b.pts); if (!hit) continue;
  const o = JUNCTIONS.find((q) => Math.hypot(q.x - hit[0], q.z - hit[1]) < 4);
  if (o) { for (const s of [a, b]) if (!o.streets.includes(s)) o.streets.push(s); } else JUNCTIONS.push({ x: hit[0], z: hit[1], streets: [a, b] });
}
/** First crossing or touching point of two polylines (within 1.2 m). */
export function meet(p: Poly, q: Poly): [number, number] | undefined {
  for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < q.length - 1; j++) { const h = cross(p[i]!, p[i + 1]!, q[j]!, q[j + 1]!); if (h) return h; }
  return undefined;
}
export function cross(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): [number, number] | undefined {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx, tol = 1.2;
  if (Math.abs(den) > 1e-6) {
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den, L = Math.hypot(rx, rz), M = Math.hypot(sx, sz);
    if (t * L > -tol && t * L < L + tol && u * M > -tol && u * M < M + tol) { const k = Math.min(1, Math.max(0, t)); return [a[0] + rx * k, a[1] + rz * k]; }
    return undefined;
  }
  for (const p of [a, b]) for (const q of [c, d]) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < tol) return [p[0], p[1]];
  return undefined;
}
