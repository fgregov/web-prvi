import type { Dir } from './worldDefinition';

/** Zgrade i rekviziti. Fasada (w) je duž ulične strane, d je dubina; `door` je smjer ulaza. */
export type BKind = 'deco' | 'salon' | 'store' | 'sheriff' | 'post' | 'doctor' | 'stable' | 'warehouse' | 'office' | 'hall' | 'barracks' | 'mine' | 'church' | 'shed';
export interface Building {
  id: string; poi: string; name: string; sign?: string; x: number; z: number; w: number; d: number; h: number;
  door: Dir; doorW: number; kind: BKind; enter: boolean; back?: boolean; horse?: boolean;
  color: number; trim: number; roof: 'front' | 'gable'; floors: number;
}
type Opt = Partial<Omit<Building, 'id' | 'poi' | 'x' | 'z' | 'w' | 'd' | 'door' | 'kind'>>;
const b = (poi: string, id: string, kind: BKind, x: number, z: number, w: number, d: number, door: Dir, o: Opt = {}): Building => ({
  id, poi, kind, x, z, w, d, door, name: o.name ?? '', h: o.h ?? (o.floors === 2 ? 6 : 3.5), doorW: o.doorW ?? 2.2,
  enter: o.enter ?? kind !== 'deco', color: o.color ?? 0x9b8059, trim: o.trim ?? 0x5b4330, roof: o.roof ?? 'front', floors: o.floors ?? 1, ...o,
});

export const BUILDINGS: Building[] = [
  // Last Ember – glavna ulica istok-zapad uz z=40
  b('last_ember', 'sheriff', 'sheriff', -54, 27, 10, 8, 's', { name: "Sheriff's Office", sign: 'SHERIFF', color: 0x7d6a55, trim: 0x3f342a }),
  b('last_ember', 'post', 'post', -37, 27, 9, 8, 's', { name: 'Post Office', sign: 'POST OFFICE', color: 0x8a5f43, trim: 0xd9c79f }),
  b('last_ember', 'saloon', 'salon', -13, 24, 18, 14, 's', { name: 'The Hollow Bell', sign: 'THE HOLLOW BELL', color: 0xa3563a, trim: 0xe6d6b2, h: 4.2 }),
  b('last_ember', 'store', 'store', 12, 26, 12, 10, 's', { name: "Miller's General Store", sign: "MILLER'S STORE", color: 0x5c8d92, trim: 0xe6d6b2 }),
  b('last_ember', 'd_hotel', 'deco', 31, 25.5, 11, 11, 's', { floors: 2, color: 0xb99a63, trim: 0x5b4330 }),
  b('last_ember', 'd_h1', 'deco', 48, 26, 9, 9, 's', { roof: 'gable', color: 0x9b8059 }),
  b('last_ember', 'd_h2', 'deco', 64, 24, 9, 8, 's', { roof: 'gable', color: 0x8d6a4d }),
  b('last_ember', 'stable', 'stable', -50, 55, 17, 13, 'n', { name: 'Flint & Hoof Stable', sign: 'FLINT & HOOF', doorW: 5, horse: true, roof: 'gable', color: 0x8c4a32, trim: 0xe6d6b2, h: 4.4 }),
  b('last_ember', 'doctor', 'doctor', -27, 53, 10, 9, 'n', { name: "Dr. Vale's Clinic", sign: 'DR. VALE', color: 0xcdbf9d, trim: 0x4a5a5c }),
  b('last_ember', 'd_barber', 'deco', -13, 52.5, 8, 8, 'n', { color: 0x7f8a72 }),
  b('last_ember', 'd_bank', 'deco', 3, 54, 12, 11, 'n', { floors: 2, color: 0x9a5b45, trim: 0xd9c79f }),
  b('last_ember', 'church', 'church', 28, 55, 9, 14, 'n', { enter: false, roof: 'gable', color: 0xe0d5ba, trim: 0x6b5a45, h: 5 }),
  b('last_ember', 'd_h3', 'deco', 46, 53, 9, 8, 'n', { roof: 'gable', color: 0xa67c52 }),
  b('last_ember', 'd_h4', 'deco', -30, 80, 9, 8, 'n', { roof: 'gable', color: 0x8a7355 }),
  b('last_ember', 'd_h5', 'deco', 10, 84, 10, 8, 'n', { roof: 'gable', color: 0x9d6b48 }),
  // Copper Bend – ulica sjever-jug uz x=390
  b('copper_bend', 'cb_store', 'store', 374, -372, 11, 9, 'e', { name: 'Hollis Dry Goods', sign: 'HOLLIS DRY GOODS', color: 0x8f6b3d, trim: 0xd9c79f }),
  b('copper_bend', 'cb_office', 'office', 374, -392, 11, 9, 'e', { name: 'Company Office', sign: 'GRAY LANTERN CO.', color: 0x4d5558, trim: 0xb9b19b }),
  b('copper_bend', 'cb_ware', 'warehouse', 372, -416, 15, 13, 'e', { name: 'Warehouse', sign: 'WAREHOUSE', doorW: 3, color: 0x6f5a44, h: 4.4 }),
  b('copper_bend', 'cb_shed', 'shed', 350, -444, 9, 8, 'e', { name: 'Side Shed', color: 0x5e4c3a, roof: 'gable' }),
  b('copper_bend', 'cb_d1', 'deco', 407, -370, 10, 9, 'w', { color: 0x9b6a48 }),
  b('copper_bend', 'cb_d2', 'deco', 408, -386, 11, 10, 'w', { floors: 2, color: 0x7d6247 }),
  b('copper_bend', 'cb_d3', 'deco', 407, -404, 9, 9, 'w', { roof: 'gable', color: 0x8a7a5c }),
  b('copper_bend', 'cb_d4', 'deco', 407, -420, 9, 8, 'w', { roof: 'gable', color: 0x77573d }),
  // Willow Crossing
  b('willow_crossing', 'wc_house', 'deco', -492, -354, 12, 9, 's', { roof: 'gable', color: 0xb9a176, trim: 0xe6d6b2 }),
  b('willow_crossing', 'wc_barn', 'stable', -462, -354, 16, 13, 's', { name: 'Ranch Stable', sign: 'WILLOW', doorW: 5, horse: true, roof: 'gable', color: 0x8c4a32, trim: 0xe6d6b2, h: 4.6 }),
  b('willow_crossing', 'wc_d1', 'deco', -510, -314, 9, 8, 'n', { roof: 'gable', color: 0x8f7450 }),
  // Mercy Station
  b('mercy_station', 'ms_clinic', 'doctor', -486, 352, 11, 9, 's', { name: 'Mercy Clinic', sign: 'CLINIC', color: 0xd8cba8, trim: 0x5c8d92, roof: 'gable' }),
  b('mercy_station', 'ms_hall', 'hall', -462, 350, 13, 10, 's', { name: 'Common Hall', sign: 'MERCY', color: 0xa88659, trim: 0x5c8d92, roof: 'gable', h: 4 }),
  b('mercy_station', 'ms_d1', 'deco', -500, 388, 9, 8, 'n', { roof: 'gable', color: 0x93775a }),
  b('mercy_station', 'ms_d2', 'deco', -482, 391, 8, 8, 'n', { roof: 'gable', color: 0xa38d63 }),
  b('mercy_station', 'ms_d3', 'deco', -448, 394, 9, 8, 'n', { roof: 'gable', color: 0x86694b }),
  // Ashfall – napušteni rudnik ima dva ulaza
  b('ashfall', 'mine', 'mine', 526, 292, 7, 26, 's', { name: 'Abandoned Mine', back: true, doorW: 3, color: 0x4a3b2e, trim: 0x2f2620, roof: 'gable', h: 3.6 }),
  b('ashfall', 'af_station', 'deco', 482, 322, 10, 7, 'n', { roof: 'gable', color: 0x5d5346 }),
  // Pineglass
  b('pineglass', 'pg_cabin', 'deco', 96, -654, 9, 7, 's', { roof: 'gable', color: 0x6f5237, trim: 0x3f3022 }),
  // Gray Lantern Yards
  b('gray_lantern', 'gl_barracks', 'barracks', 600, -114, 18, 9, 's', { name: "Workers' Barracks", color: 0x5b5c58, trim: 0x33302c, roof: 'gable' }),
  b('gray_lantern', 'gl_office', 'office', 645, -47, 11, 9, 'n', { name: "Overseer's Office", sign: 'OVERSEER', color: 0x454d50, trim: 0xb9b19b }),
  b('gray_lantern', 'gl_ware', 'deco', 645, -108, 18, 14, 's', { color: 0x54524c, h: 5.5 }),
  b('gray_lantern', 'gl_mill', 'deco', 590, -46, 14, 12, 'n', { floors: 2, color: 0x4f4a44 }),
  // Widow's Ford, Crow's Rest
  b('widows_ford', 'wf_hut', 'deco', -190, 594, 9, 7, 's', { roof: 'gable', color: 0x7a654a }),
  b('crows_rest', 'cr_station', 'office', -612, 26, 10, 8, 'e', { name: 'Abandoned Station', sign: 'CROW’S REST', color: 0x5f5648, trim: 0x3f342a }),
  b('crows_rest', 'cr_chapel', 'church', -612, 58, 8, 12, 'e', { enter: false, roof: 'gable', color: 0x9b927c, trim: 0x4c4439, h: 4.4 }),
  b('crows_rest', 'cr_hut', 'deco', -572, 62, 8, 7, 'w', { roof: 'gable', color: 0x6d5a43 }),
];
export const buildingById = (id: string): Building => {
  const f = BUILDINGS.find((q) => q.id === id);
  if (!f) throw new Error('Unknown building ' + id);
  return f;
};
/** Lokalno (+z = ulaz) → svijet. */
export function L(bd: Building | string, lx: number, lz: number): [number, number] {
  const q = typeof bd === 'string' ? buildingById(bd) : bd;
  switch (q.door) {
    case 's': return [q.x + lx, q.z + lz];
    case 'n': return [q.x - lx, q.z - lz];
    case 'e': return [q.x + lz, q.z - lx];
    case 'w': return [q.x - lz, q.z + lx];
  }
}
export const doorYaw: Record<Dir, number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
export const doorPoint = (id: string, out = 2.2): [number, number] => { const q = buildingById(id); return L(q, 0, q.d / 2 + out); };

export interface Furn { k: string; x: number; z: number; w: number; d: number; h: number }
const f = (k: string, x: number, z: number, w: number, d: number, h: number): Furn => ({ k, x, z, w, d, h });
export const FURN: Partial<Record<BKind, Furn[]>> = {
  salon: [f('counter', -3.5, -4, 9, 0.9, 1.1), f('bottles', -3.5, -6.6, 8, 0.5, 2.2), f('table', 5.2, -1.6, 1.4, 1.4, 0.8), f('table', 5.2, 3.2, 1.4, 1.4, 0.8), f('table', -5.2, 1.8, 1.4, 1.4, 0.8), f('piano', -8.2, -1, 0.9, 2, 1.4), f('bed', 7.6, -5.2, 1.5, 2.5, 0.6)],
  store: [f('counter', 0, -1.6, 6, 0.9, 1.1), f('shelf', -5.4, -0.6, 0.7, 6, 2.2), f('shelf', 5.4, -0.6, 0.7, 6, 2.2), f('shelf', 0, -4.5, 8, 0.5, 2.2), f('crate', 4, 3.4, 1, 1, 1)],
  sheriff: [f('desk', 1.6, -1, 2.4, 1, 0.9), f('cell', -3.2, -2.2, 3, 3, 2.6), f('shelf', 4.5, -1.6, 0.5, 3, 2)],
  post: [f('counter', 0, -0.8, 5, 0.8, 1.1), f('shelf', 0, -3.6, 7, 0.5, 2.2), f('crate', -3.4, 2.4, 1, 1, 1)],
  doctor: [f('desk', 2.2, -1.4, 2, 0.9, 0.9), f('bed', -3.6, -2.4, 1.3, 2.4, 0.6), f('bed', -3.6, 1.6, 1.3, 2.4, 0.6), f('shelf', 1.5, -3.9, 4, 0.5, 2.1)],
  stable: [f('stall', -4.2, -3, 0.2, 5, 1.4), f('stall', -7.4, -3, 0.2, 5, 1.4), f('stall', 4.2, -3, 0.2, 5, 1.4), f('hay', 6.4, -4.4, 2, 1.6, 1.2), f('trough', 6.6, 2.6, 0.8, 2, 0.7)],
  warehouse: [f('crates', -5.4, -4, 2.6, 2.6, 2.1), f('crates', -5.6, 1.4, 2, 2, 1.7), f('crates', 5.6, 2, 2, 2.4, 2), f('desk', 3, -3.8, 2.2, 1, 0.9), f('shelf', 0, -6, 7, 0.5, 2.4)],
  shed: [f('desk', 1.6, -2, 2, 0.9, 0.9), f('crates', -2.8, -2, 1.8, 1.8, 1.7)],
  office: [f('desk', 1.6, -1.6, 2.2, 1, 0.9), f('shelf', -3.4, -3.4, 2.6, 0.5, 2.2), f('safe', 3.9, -3, 0.9, 0.9, 1.2)],
  hall: [f('longtable', -2.6, -1, 1.2, 5, 0.8), f('longtable', 2.6, -1, 1.2, 5, 0.8), f('stove', 5.4, -3.6, 1, 1, 1.6)],
  barracks: [f('bed', -7.4, -2.6, 1.2, 2.3, 0.5), f('bed', -4.8, -2.6, 1.2, 2.3, 0.5), f('bed', 4.8, -2.6, 1.2, 2.3, 0.5), f('bed', 7.4, -2.6, 1.2, 2.3, 0.5), f('stove', 0, -3.4, 0.9, 0.9, 1.5)],
  mine: [f('post', -2.6, -7, 0.4, 0.4, 3.2), f('post', 2.6, -7, 0.4, 0.4, 3.2), f('post', -2.6, 0, 0.4, 0.4, 3.2), f('post', 2.6, 0, 0.4, 0.4, 3.2), f('post', -2.6, 7, 0.4, 0.4, 3.2), f('post', 2.6, 7, 0.4, 0.4, 3.2), f('crates', -2.1, 3.4, 1.6, 1.8, 1.6), f('ore', 2.2, -4, 1.4, 2, 1)],
};

export type PropKind = 'barrel' | 'crate' | 'well' | 'watertower' | 'wagon' | 'hay' | 'lamp' | 'board' | 'campfire' | 'tent' | 'grave' | 'cart' | 'headframe' | 'pole' | 'log' | 'trough' | 'hitch' | 'signpost' | 'tower' | 'cratestack' | 'boat' | 'garden' | 'scaffold';
export interface Prop { k: PropKind; x: number; z: number; rot: number; s: number }
/** r, visina kolizije */
export const PROP_COL: Record<PropKind, [number, number]> = {
  barrel: [0.45, 1.1], crate: [0.65, 1.1], well: [1.2, 1.2], watertower: [1.9, 9], wagon: [1.5, 2.2], hay: [0.9, 1.2], lamp: [0.15, 3.4], board: [0.6, 2.2], campfire: [0.6, 0.5], tent: [1.5, 2.2], grave: [0.35, 1], cart: [0.9, 1.4], headframe: [2.4, 10], pole: [0.2, 7], log: [0.5, 0.6], trough: [0.8, 0.8], hitch: [0.5, 1.1], signpost: [0.2, 2.4], tower: [1.6, 8], cratestack: [1.05, 2], boat: [1, 0.8], garden: [0, 0], scaffold: [1.6, 5],
};
const P: Record<string, [PropKind, number, number, number?, number?][]> = {
  last_ember: [['well', 20, 47.5], ['watertower', 72, 58], ['wagon', 38, 45.5, 1.5], ['barrel', -23.4, 33.2], ['barrel', -2.6, 33], ['crate', 6.8, 33], ['barrel', 19.4, 33], ['crate', -41, 33], ['lamp', -44, 34], ['lamp', -26, 34], ['lamp', 0, 34], ['lamp', 22, 34], ['lamp', 42, 34], ['lamp', -36, 46.5], ['lamp', -5, 46.5], ['lamp', 14, 46.5], ['lamp', 38, 47], ['board', -46.4, 33.6, 0], ['trough', -65, 34], ['hitch', -59, 34], ['hay', -60.5, 48.5], ['hay', -62, 51], ['cart', 58, 47, 0.4], ['signpost', -78, 46], ['signpost', 78, 33], ['crate', -6, 60], ['barrel', -8, 61]],
  copper_bend: [['headframe', 424, -446], ['cart', 412, -438, 0.5], ['cart', 416, -431, 1.2], ['cratestack', 384, -430], ['cratestack', 383.5, -427], ['barrel', 382, -379], ['lamp', 383, -382], ['lamp', 398, -396], ['lamp', 383, -408], ['lamp', 398, -412], ['wagon', 399.5, -430, 0], ['board', 383, -362, 1.57], ['hitch', 386, -350, 1.57], ['cratestack', 358, -434], ['barrel', 357, -451], ['scaffold', 432, -432], ['crate', 420, -424], ['signpost', 396, -338]],
  willow_crossing: [['hay', -474, -344], ['hay', -450, -343], ['trough', -478, -346], ['wagon', -500, -338, 0.8], ['lamp', -472, -336], ['lamp', -448, -336], ['signpost', -436, -324], ['barrel', -484, -348], ['garden', -508, -344, 0, 1]],
  mercy_station: [['well', -475, 372.5], ['garden', -500, 368, 0, 1], ['garden', -500, 376, 0, 1], ['tent', -438, 372], ['tent', -434, 380], ['campfire', -442, 380], ['lamp', -478, 361], ['lamp', -456, 361], ['lamp', -460, 380], ['barrel', -453, 357], ['crate', -492, 358.5], ['wagon', -430, 366, 0.3], ['signpost', -418, 346], ['hitch', -424, 361]],
  ashfall: [['campfire', 512, 310], ['tent', 505, 316], ['tent', 516, 319], ['cratestack', 519, 308], ['cratestack', 508, 303.5], ['cratestack', 533, 312], ['barrel', 518, 315], ['cart', 531, 309, 0.6], ['lamp', 521, 306.5], ['signpost', 460, 256], ['wagon', 490, 312, 0.9], ['log', 509, 308]],
  pineglass: [['campfire', 74, -650], ['tent', 66, -654], ['log', 71, -648], ['log', 78, -648], ['signpost', 74, -612], ['crate', 101, -648], ['barrel', 91, -648.5], ['hitch', 72, -608]],
  gray_lantern: [['tower', 572, -122], ['tower', 658, -38], ['cratestack', 622, -92], ['cratestack', 626, -60], ['cratestack', 606, -66], ['cratestack', 580, -92], ['cratestack', 634, -76], ['cart', 612, -72, 0.7], ['lamp', 572, -72], ['lamp', 572, -88], ['lamp', 610, -104], ['lamp', 640, -58], ['lamp', 625, -96], ['wagon', 526, -44, 0.5], ['barrel', 591, -107], ['barrel', 657, -58], ['signpost', 534, -72], ['log', 520, -40], ['cratestack', 545, -98], ['cratestack', 556, -62]],
  widows_ford: [['campfire', -166, 616], ['tent', -175, 622], ['tent', -158, 622], ['log', -169, 614], ['boat', -128, 590, 0.4], ['boat', -126, 596, 0.9], ['wagon', -182, 612, 1.2], ['signpost', -140, 618], ['barrel', -184, 600], ['lamp', -178, 602]],
  crows_rest: [['grave', -594, 60], ['grave', -590, 60], ['grave', -586, 60], ['grave', -594, 66], ['grave', -590, 66], ['grave', -586, 66], ['grave', -594, 72], ['grave', -590, 72], ['grave', -586, 72], ['lamp', -601, 46], ['signpost', -580, 12], ['cart', -603, 18, 0.9], ['barrel', -604.5, 33], ['log', -580, 50]],
};
/** Ograde: [poi, x0,z0,x1,z1, visoka, id?] – osno poravnate. */
export const FENCES: [string, number, number, number, number, boolean, string?][] = [
  ['willow_crossing', -478, -318, -452, -318, false], ['willow_crossing', -478, -300, -452, -300, false], ['willow_crossing', -478, -318, -478, -300, false], ['willow_crossing', -452, -318, -452, -312, false], ['willow_crossing', -452, -306, -452, -300, false],
  ['gray_lantern', 565, -130, 565, -84, true], ['gray_lantern', 565, -76, 565, -30, true], ['gray_lantern', 565, -84, 565, -76, true, 'gate_main'],
  ['gray_lantern', 565, -130, 618, -130, true], ['gray_lantern', 622, -130, 665, -130, true], ['gray_lantern', 618, -130, 622, -130, true, 'gate_side'],
  ['gray_lantern', 665, -130, 665, -30, true], ['gray_lantern', 565, -30, 665, -30, true],
  ['crows_rest', -598, 54, -598, 78, false], ['crows_rest', -598, 78, -582, 78, false], ['crows_rest', -582, 58, -582, 78, false],
];
export const PROPS: Prop[] = Object.values(P).flatMap((l) => l.map(([k, x, z, rot, s]) => ({ k, x, z, rot: rot ?? 0, s: s ?? 1 })));
