import { FARM_FENCES, FARM_FIELDS, FARM_PENS, FARM_PROPS, LOTS, type Style } from './lots';
import { TOWN_PROPS } from './townProps';
import type { Dir } from './worldDefinition';

/** Zgrade i rekviziti. Fasada (w) je duž ulične strane, d je dubina; `door` je smjer ulaza. */
export type BKind = 'deco' | 'salon' | 'store' | 'sheriff' | 'post' | 'doctor' | 'stable' | 'warehouse' | 'office' | 'hall' | 'barracks' | 'mine' | 'church' | 'shed' | 'hotel' | 'inn' | 'gunsmith'
  | 'home' | 'cafe' | 'bakery' | 'tailor' | 'barber' | 'court' | 'press' | 'tavern' | 'school' | 'depot' | 'telegraph' | 'sawmill' | 'smithy' | 'workshop';
export interface Building {
  id: string; poi: string; name: string; sign?: string; x: number; z: number; w: number; d: number; h: number;
  door: Dir; doorW: number; kind: BKind; enter: boolean; back?: boolean; horse?: boolean;
  color: number; trim: number; roof: 'front' | 'gable' | 'hip'; floors: number; ceil?: number;
  /** Construction style; decides materials and details, not walls or doors. */
  style?: Style; district?: string;
  /** A private house: residents live here and answer a knock. */
  home?: boolean;
  /** What a closed working building honestly is. */
  story?: string;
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
  b('last_ember', 'saloon', 'salon', -13, 24, 18, 14, 's', { name: 'The Hollow Bell', sign: 'THE HOLLOW BELL', color: 0xa3563a, trim: 0xe6d6b2, h: 6.6, floors: 2, ceil: 4.1 }),
  b('last_ember', 'store', 'store', 12, 26, 12, 10, 's', { name: "Miller's General Store", sign: "MILLER'S STORE", color: 0x5c8d92, trim: 0xe6d6b2 }),
  b('last_ember', 'hotel', 'hotel', 31, 24, 18, 14, 's', { name: 'Marigold Hotel', sign: 'MARIGOLD HOTEL', floors: 2, h: 6.4, color: 0xb99a63, trim: 0x5b4330 }),
  b('last_ember', 'd_h1', 'deco', 48, 26, 9, 9, 's', { roof: 'gable', color: 0x9b8059 }),
  b('last_ember', 'd_h2', 'deco', 64, 24, 9, 8, 's', { roof: 'gable', color: 0x8d6a4d }),
  b('last_ember', 'stable', 'stable', -50, 55, 17, 13, 'n', { name: 'Flint & Hoof Stable', sign: 'FLINT & HOOF', doorW: 5, horse: true, roof: 'gable', color: 0x8c4a32, trim: 0xe6d6b2, h: 4.4 }),
  b('last_ember', 'doctor', 'doctor', -27, 53, 10, 9, 'n', { name: "Dr. Vale's Clinic", sign: 'DR. VALE', color: 0xcdbf9d, trim: 0x4a5a5c }),
  b('last_ember', 'gunsmith', 'gunsmith', -13, 53, 10, 9, 'n', { name: 'Calloway Gunsmith', sign: 'GUNSMITH', color: 0x7f8a72, trim: 0x3f342a }),
  b('last_ember', 'd_bank', 'deco', 3, 54, 12, 11, 'n', { floors: 2, color: 0x9a5b45, trim: 0xd9c79f }),
  b('last_ember', 'church', 'church', 28, 55, 9, 14, 'n', { enter: false, roof: 'gable', color: 0xe0d5ba, trim: 0x6b5a45, h: 5 }),
  b('last_ember', 'd_h3', 'deco', 46, 53, 9, 8, 'n', { roof: 'gable', color: 0xa67c52 }),
  b('last_ember', 'd_h4', 'deco', -30, 80, 9, 8, 'n', { roof: 'gable', color: 0x8a7355 }),
  b('last_ember', 'd_h5', 'deco', 10, 84, 10, 8, 'n', { roof: 'gable', color: 0x9d6b48 }),
  // Halfway Inn
  b('halfway', 'inn', 'inn', 250, -30, 15, 11, 's', { name: 'Halfway Inn', sign: 'HALFWAY INN', roof: 'gable', h: 3.8, color: 0x8a6a48, trim: 0xe6d6b2 }),
  b('halfway', 'in_barn', 'deco', 271, -32, 10, 9, 's', { roof: 'gable', color: 0x7a4632, h: 4 }),
  // Farms and ranches
  b('bellweather', 'bw_house', 'deco', 305, -226, 12, 9, 's', { roof: 'gable', floors: 2, h: 5.6, color: 0xd8d0b8, trim: 0x5c6d5a }),
  b('bellweather', 'bw_barn', 'stable', 328, -227, 16, 13, 's', { name: 'Bellweather Barn', sign: 'BELLWEATHER', doorW: 5, horse: true, roof: 'gable', color: 0x8c4a32, trim: 0xe6d6b2, h: 4.8 }),
  b('sweetwater', 'sw_house', 'deco', -36, 278, 12, 9, 's', { roof: 'gable', color: 0xc9bfa0, trim: 0x7a4a34 }),
  b('sweetwater', 'sw_barn', 'stable', -13, 276, 15, 12, 's', { name: 'Sweetwater Cider Barn', sign: 'SWEETWATER', doorW: 5, horse: true, roof: 'gable', color: 0x6f7a55, trim: 0xe6d6b2, h: 4.6 }),
  b('tanner', 'tr_house', 'deco', -27, -193, 12, 9, 's', { roof: 'gable', color: 0xa8875a, trim: 0x4a3626 }),
  b('tanner', 'tr_barn', 'stable', 0, -196, 17, 13, 's', { name: 'Tanner Barn', sign: 'TANNER', doorW: 5, horse: true, roof: 'gable', color: 0x7c4030, trim: 0xe6d6b2, h: 4.8 }),
  b('tanner', 'tr_bunk', 'deco', 24, -190, 10, 7, 's', { roof: 'gable', color: 0x86694b }),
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
  ...LOTS,
];
const BY_ID = new Map(BUILDINGS.map((q) => [q.id, q]));
export const buildingById = (id: string): Building => {
  const f = BY_ID.get(id);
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

/** `soft` furniture is drawn but does not collide (chairs, rugs), so seats stay reachable. */
export interface Furn { k: string; x: number; z: number; w: number; d: number; h: number; soft?: boolean; rot?: number }
const f = (k: string, x: number, z: number, w: number, d: number, h: number): Furn => ({ k, x, z, w, d, h });
const c = (x: number, z: number, rot = 0): Furn => ({ k: 'chair', x, z, w: 0.5, d: 0.5, h: 0.95, soft: true, rot });
const stool = (x: number, z: number, rot: number, k = 'stool'): Furn => ({ k, x, z, w: 0.4, d: 0.4, h: 0.7, soft: true, rot });
const soft = (k: string, x: number, z: number, w: number, d: number, h: number): Furn => ({ k, x, z, w, d, h, soft: true });
/** Interior partition along local z with a 1.4 m opening centred on `gap`. */
const part = (z: number, x0: number, x1: number, gap: number): Furn[] => [f('iwall', (x0 + gap - 1) / 2, z, gap - 1 - x0, 0.14, 3), f('iwall', (gap + 1 + x1) / 2, z, x1 - gap - 1, 0.14, 3), { k: 'lintel', x: gap, z, w: 2, d: 0.14, h: 2.3, soft: true }];
export const FURN: Partial<Record<BKind, Furn[]>> = {
  // The Hollow Bell: counter on the left, piano on the left wall, two card tables, and a small guest room behind a wall
  salon: [f('counter', -3.5, -4, 9, 0.9, 1.1), f('bottles', -3.5, -6.6, 8, 0.5, 2.2), ...part(-3.62, 2.3, 9, 3.6), f('iwall', 2.3, -5.2, 0.14, 3.2, 3), f('bed', 7.6, -5.2, 1.5, 2.5, 0.6), f('washstand', 5.2, -6.5, 0.8, 0.6, 0.9),
    f('cardtable', 5.2, -1.6, 1.4, 1.4, 0.8), f('cardtable', 5.2, 3.2, 1.4, 1.4, 0.8), f('table', -5.2, 1.8, 1.4, 1.4, 0.8), f('table', -5.4, 5.3, 1.3, 1.3, 0.8), { ...f('piano', -8.5, -1, 0.9, 1.6, 1.35), rot: -Math.PI / 2 }, stool(-7.6, -1, -Math.PI / 2, 'pianostool'),
    c(5.2, -2.9, 0), c(5.2, -0.3, Math.PI), c(3.7, -1.6, Math.PI / 2), c(6.7, -1.6, -Math.PI / 2), c(5.2, 1.9, 0), c(5.2, 4.5, Math.PI), c(3.7, 3.2, Math.PI / 2), c(6.7, 3.2, -Math.PI / 2), c(-5.2, 0.4, 0), c(-5.2, 3.2, Math.PI), c(-6.6, 1.8, Math.PI / 2), c(-6.7, 5.3, Math.PI / 2), c(-4.1, 5.3, -Math.PI / 2),
    ...[-7.4, -6.3, -5.2, -1.6, -0.5, 0.6].map((x) => stool(x, -3.05, Math.PI)), f('shelf', 8.6, 0.8, 0.5, 1.8, 1.9), f('column', 4.5, 0.8, 0.24, 0.24, 3.2), f('column', -4.5, -0.9, 0.24, 0.24, 3.2), f('gclock', -8.62, 1, 0.42, 0.62, 2.2), f('stove', 8.2, 5.3, 0.8, 0.8, 1.05), f('cask', -8.3, 6.2, 0.7, 0.7, 1), f('cask', 2.9, 6.3, 0.66, 0.66, 1), f('table', 1.1, -0.3, 1.2, 1.2, 0.8), c(1.1, -1.6, 0), c(1.1, 1, Math.PI), c(-0.2, -0.3, Math.PI / 2), c(2.4, -0.3, -Math.PI / 2), soft('rug', 0, 3.4, 2.4, 3.4, 0.02)],
  hotel: [
    ...part(-1.7, -9, -3, -5.5), ...part(-1.7, -3, 3, 0.5), ...part(-1.7, 3, 9, 5.5), f('iwall', -3, -4.35, 0.14, 5.2, 3), f('iwall', 3, -4.35, 0.14, 5.2, 3),
    f('bed', -7.6, -5.4, 1.5, 2.4, 0.6), f('bed', -1.6, -5.4, 1.5, 2.4, 0.6), f('bed', 7.5, -5.3, 1.9, 2.6, 0.65), f('washstand', -4, -6.4, 0.9, 0.6, 0.9), f('washstand', 1.9, -6.4, 0.9, 0.6, 0.9), f('washstand', 4.2, -6.4, 0.9, 0.6, 0.9), f('wardrobe', 3.6, -3.6, 0.7, 1.4, 2),
    f('counter', -5.8, 2, 4.4, 0.8, 1.1), f('keys', -5.8, -1.4, 2.4, 0.2, 2.1), f('stairs', 7.9, 2.2, 1.9, 5.6, 2.8), f('table', 3.6, 1.2, 1.3, 1.3, 0.8), f('table', 3.6, 4.6, 1.3, 1.3, 0.8), f('plant', -8.2, 6.1, 0.6, 0.6, 1.2),
    c(3.6, 0, 0), c(3.6, 2.4, Math.PI), c(3.6, 5.8, Math.PI), c(2.3, 4.6, Math.PI / 2), c(-7.6, 5, Math.PI / 2), soft('rug', 0, 3.6, 2.6, 4.4, 0.02), soft('rug', 6, -4, 2, 1.4, 0.02),
  ],
  inn: [
    ...part(-1.1, -7.5, -2, -4.5), ...part(-1.1, -2, 3, 0.5), ...part(-1.1, 3, 7.5, 5.5), f('iwall', -2, -3.3, 0.14, 4.4, 3), f('iwall', 3, -3.3, 0.14, 4.4, 3),
    f('bed', -6.5, -4, 1.4, 2.3, 0.6), f('bed', -0.9, -4, 1.4, 2.3, 0.6), f('washstand', -2.7, -4.9, 0.8, 0.6, 0.9), f('washstand', 2.3, -4.9, 0.8, 0.6, 0.9), f('stove', 6.7, -4.6, 1, 1, 1.6), f('shelf', 4.1, -5, 1.6, 0.5, 2.1),
    f('counter', 4.4, 1.4, 2.4, 0.8, 1.1), f('table', -4.4, 1.8, 1.4, 1.4, 0.8), c(-4.4, 0.6, 0), c(-4.4, 3, Math.PI), c(-5.8, 1.8, Math.PI / 2), c(-3, 1.8, -Math.PI / 2), soft('rug', 0, 3, 2.4, 2, 0.02),
  ],
  gunsmith: [f('counter', 0, -0.9, 5.4, 0.9, 1.1), f('gunrack', 0, -4.1, 7, 0.4, 2.3), f('gunrack', -4.6, 0.6, 0.4, 3.4, 2.3), f('workbench', 3.9, 2.2, 1, 2.2, 0.95), f('crate', -3.8, 3.4, 0.9, 0.9, 0.9)],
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
  // Added in 1.2
  home: [...part(-0.8, -5, 5, -1), f('bed', -3.9, -2.6, 1.4, 2.3, 0.6), f('wardrobe', 4.3, -2.4, 0.7, 1.3, 1.9), f('washstand', 1.6, -3.4, 0.8, 0.6, 0.9), f('stove', 4.1, 0.4, 0.9, 0.9, 1.5), f('table', -2.6, 1.6, 1.3, 1.3, 0.8), c(-2.6, 0.5, 0), c(-2.6, 2.7, Math.PI), c(-3.8, 1.6, Math.PI / 2), f('shelf', 4.4, 2.6, 0.5, 1.6, 1.8), soft('rug', 1, 1.8, 2.2, 1.8, 0.02)],
  cafe: [f('counter', -0.7, -1.5, 4.2, 0.6, 1.1), f('shelf', -1, -3.78, 4, 0.4, 2.1), f('stove', 3.4, -3.3, 1, 1, 1.6), f('table', -3.6, 1.4, 1.3, 1.3, 0.8), f('table', 3.6, 1.4, 1.3, 1.3, 0.8), c(-3.6, 0.3, 0), c(-3.6, 2.5, Math.PI), c(-4.8, 1.4, Math.PI / 2), c(3.6, 0.3, 0), c(3.6, 2.5, Math.PI), c(4.8, 1.4, -Math.PI / 2)],
  bakery: [f('counter', 0.4, -0.4, 5, 0.8, 1.1), f('oven', -3.4, -2.9, 1.8, 1.5, 1.9), f('workbench', 0.8, -3.4, 2.6, 0.8, 0.95), f('shelf', 4.4, -1.6, 0.5, 2.6, 2.1), f('sacks', 3.9, 2.9, 1.2, 1, 0.8), f('table', -3.6, 1.9, 1.1, 1.1, 0.8), c(-3.6, 0.9, 0), c(-3.6, 2.9, Math.PI)],
  tailor: [f('counter', -1, -1, 4.4, 0.8, 1.05), f('bolts', 0, -3.5, 6, 0.5, 2.2), f('dummy', 3.2, 1.6, 0.5, 0.5, 1.7), f('dummy', 3.4, -0.2, 0.5, 0.5, 1.7), f('mirror', -4.1, 1.4, 0.3, 1, 2), soft('rug', -1.2, 2, 2.2, 1.6, 0.02)],
  barber: [f('barberchair', -1.6, -0.8, 0.8, 0.9, 1.2), f('barberchair', 1.2, -0.8, 0.8, 0.9, 1.2), f('mirror', -1.6, -3.5, 1.2, 0.3, 2.1), f('mirror', 1.2, -3.5, 1.2, 0.3, 2.1), f('shelf', 4, -1.4, 0.5, 2.4, 1.9), c(-3.8, 1.4, Math.PI / 2), c(-3.8, 2.4, Math.PI / 2), f('washstand', -3.8, -2.6, 0.8, 0.6, 0.9)],
  court: [f('bench_high', 0, -4.6, 4, 1, 1.5), f('desk', -4, -2.6, 2, 0.9, 0.9), f('desk', 4, -2.6, 2, 0.9, 0.9), f('rail', -3.6, -0.7, 4.6, 0.14, 0.95), f('rail', 3.6, -0.7, 4.6, 0.14, 0.95), f('pew', -3.6, 1.2, 4, 0.6, 0.9), f('pew', 3.6, 1.2, 4, 0.6, 0.9), f('pew', -3.6, 3.2, 4, 0.6, 0.9), f('pew', 3.6, 3.2, 4, 0.6, 0.9), f('flagstand', -6.2, -5.1, 0.4, 0.4, 2.6), f('shelf', 6.4, -4.2, 0.5, 2.4, 2.4)],
  press: [f('press', -2.6, -1.4, 1.8, 1.5, 2), f('desk', 2.4, -2.2, 2.2, 1, 0.9), f('shelf', 0.4, -3.6, 3, 0.5, 2.2), f('counter', 2.6, 1.2, 3, 0.7, 1.05), f('crate', -4.1, 2.6, 0.9, 0.9, 0.9), f('papers', -4.2, 0.9, 0.9, 1.2, 0.7)],
  tavern: [f('counter', -1.6, -2.3, 6, 0.9, 1.1), f('bottles', -1.6, -4.6, 6, 0.5, 2.2), f('stove', 4.9, -3.9, 1, 1, 1.6), f('table', 3.8, -0.4, 1.4, 1.4, 0.8), f('table', -3.8, 2, 1.4, 1.4, 0.8), f('table', 3.8, 3, 1.4, 1.4, 0.8), c(3.8, -1.6, 0), c(5, -0.4, -Math.PI / 2), c(2.6, -0.4, Math.PI / 2), c(-3.8, 0.8, 0), c(-3.8, 3.2, Math.PI), c(-5, 2, Math.PI / 2), c(3.8, 1.8, 0), c(5, 3, -Math.PI / 2), c(2.6, 3, Math.PI / 2)],
  school: [f('desk', 0, -3.2, 2.2, 0.9, 0.9), f('slate', 0, -4.7, 3.6, 0.2, 2.3), f('pew', -2.9, -0.4, 3, 0.6, 0.9), f('pew', 2.9, -0.4, 3, 0.6, 0.9), f('pew', -2.9, 1.6, 3, 0.6, 0.9), f('pew', 2.9, 1.6, 3, 0.6, 0.9), f('stove', 4.6, -3.8, 0.9, 0.9, 1.5), f('shelf', -5, -3, 0.5, 2.2, 2)],
  depot: [f('counter', 4.6, -1.8, 5, 0.8, 1.1), f('shelf', 5, -4.6, 5, 0.5, 2.1), f('timetable', -1, -4.75, 2.6, 0.2, 2.2), f('pew', -5, -2, 4, 0.6, 0.9), f('pew', -5, 0.6, 4, 0.6, 0.9), f('crates', 6.4, 2.8, 1.8, 1.8, 1.4), f('stove', -7.1, -4.2, 0.9, 0.9, 1.5)],
  telegraph: [f('counter', 0, -0.4, 5.6, 0.8, 1.1), f('telegraph', 1.4, -3, 2.2, 0.9, 0.95), f('shelf', -3, -3.6, 2.6, 0.5, 2.2), c(1.4, -1.9, Math.PI), c(-4.1, 2.4, Math.PI / 2)],
  sawmill: [f('sawtable', 0, -1.6, 2, 5.4, 1), f('logpile', -5.6, -2, 2.6, 5, 1.6), f('planks', 5.4, -3, 2.4, 4, 1.4), f('planks', 5.8, 3.4, 2, 2, 1), f('workbench', -5.8, 3.6, 2.4, 0.9, 0.95)],
  smithy: [f('forge', -2.6, -2.9, 2.2, 1.6, 1.3), f('anvil', 0.4, -1.2, 0.9, 0.5, 0.9), f('workbench', 4.4, -1, 0.9, 3, 0.95), f('trough', -4.4, 0.8, 0.8, 1.8, 0.7), f('shelf', 1.8, -4, 3, 0.5, 2.1), f('crate', 4.2, 2.9, 0.9, 0.9, 0.9)],
  workshop: [f('workbench', -2.6, -3.3, 4, 0.9, 0.95), f('workbench', 4.4, -0.8, 0.9, 3.4, 0.95), f('planks', -4.3, 1.6, 1.6, 3, 1.1), f('shelf', 2.2, -4, 3, 0.5, 2.1), f('sawtable', 0.8, -0.4, 1.4, 2.4, 0.9)],
};

const BAR = [f('counter', -1.6, -2.3, 6, 0.9, 1.1), f('bottles', -1.6, -4.6, 6, 0.5, 2.2), f('stove', 4.9, -3.9, 1, 1, 1.6)], bar = (...x: number[]) => x.map((q) => stool(q, -1.35, Math.PI));
/** Rooms that are furnished differently from others of their kind. */
const FURN_OF: Record<string, Furn[]> = {
  // The Tin Lamp: a miners' room, piano against the right wall
  cb_tavern: [...BAR, ...bar(-4.2, -3.2, 0.1, 1.1), { ...f('piano', 5.5, 0.1, 0.9, 1.6, 1.35), rot: Math.PI / 2 }, stool(4.6, 0.1, Math.PI / 2, 'pianostool'), f('cardtable', -3.8, 2.4, 1.4, 1.4, 0.8), f('cardtable', 3.4, 3.1, 1.4, 1.4, 0.8), c(-3.8, 1.1, 0), c(-3.8, 3.7, Math.PI), c(-5.2, 2.4, Math.PI / 2), c(-2.4, 2.4, -Math.PI / 2), c(3.4, 1.8, 0), c(4.8, 3.1, -Math.PI / 2), c(2, 3.1, Math.PI / 2)],
  // The Heron's Leg: river trade, long tables by the window, piano on the left
  rm_tavern: [...BAR, ...bar(-4.2, -3.2, 0.1, 1.1), { ...f('piano', -5.5, 1, 0.9, 1.6, 1.35), rot: -Math.PI / 2 }, stool(-4.6, 1, -Math.PI / 2, 'pianostool'), f('cardtable', 3.8, -0.3, 1.4, 1.4, 0.8), f('cardtable', 3.8, 3.2, 1.4, 1.4, 0.8), c(3.8, -1.6, 0), c(5.2, -0.3, -Math.PI / 2), c(2.4, -0.3, Math.PI / 2), c(3.8, 1.9, 0), c(5.2, 3.2, -Math.PI / 2), c(2.4, 3.2, Math.PI / 2), f('table', -3.6, 3.6, 1.2, 1.2, 0.8), c(-4.8, 3.6, Math.PI / 2), c(-2.4, 3.6, -Math.PI / 2)],
  // The Last Whistle: travelers between trains, piano beside the door
  sj_saloon: [...BAR, ...bar(-4.2, -3.2, 0.1, 1.1), { ...f('piano', -3.7, 4.5, 1.6, 0.9, 1.35), rot: 0 }, stool(-3.7, 3.6, 0, 'pianostool'), f('cardtable', 3.8, -0.3, 1.4, 1.4, 0.8), f('cardtable', 3.8, 3.2, 1.4, 1.4, 0.8), c(3.8, -1.6, 0), c(5.2, -0.3, -Math.PI / 2), c(2.4, -0.3, Math.PI / 2), c(3.8, 1.9, 0), c(5.2, 3.2, -Math.PI / 2), c(2.4, 3.2, Math.PI / 2), f('table', -4.2, 0.9, 1.2, 1.2, 0.8), c(-4.2, -0.2, 0), c(-5.3, 0.9, Math.PI / 2), c(-3.1, 0.9, -Math.PI / 2)],
  // The Crosscut: loggers around the stove, no piano
  jr_tavern: [...BAR, ...bar(-4.2, -3.2, 0.1, 1.1), f('cardtable', 3.8, -0.3, 1.4, 1.4, 0.8), f('table', -3.8, 2.2, 1.4, 1.4, 0.8), f('table', 3.8, 3.2, 1.4, 1.4, 0.8), c(3.8, -1.6, 0), c(5.2, -0.3, -Math.PI / 2), c(2.4, -0.3, Math.PI / 2), c(-3.8, 0.9, 0), c(-3.8, 3.5, Math.PI), c(-5.2, 2.2, Math.PI / 2), c(3.8, 1.9, 0), c(5.2, 3.2, -Math.PI / 2), c(2.4, 3.2, Math.PI / 2)],
};
export const furnOf = (b: Building): Furn[] => FURN_OF[b.id] ?? FURN[b.kind] ?? [];
export type PropKind = 'barrel' | 'crate' | 'well' | 'watertower' | 'wagon' | 'hay' | 'lamp' | 'board' | 'campfire' | 'tent' | 'grave' | 'cart' | 'headframe' | 'pole' | 'log' | 'trough' | 'hitch' | 'signpost' | 'tower' | 'cratestack' | 'boat' | 'garden' | 'scaffold' | 'bench' | 'rainbarrel' | 'windmill' | 'appletree' | 'scarecrow' | 'stand' | 'beehive' | 'firewood' | 'outhouse' | 'laundry' | 'coop' | 'anvil' | 'sacks' | 'streetsign' | 'planter' | 'tree' | 'pinetree' | 'logpile' | 'bollard' | 'railcar' | 'engine' | 'watertank' | 'crane' | 'stones' | 'ruin' | 'cairn' | 'notice' | 'arch' | 'spring' | 'snag' | 'bones';
export interface Prop { k: PropKind; x: number; z: number; rot: number; s: number }
/** r, visina kolizije */
export const PROP_COL: Record<PropKind, [number, number]> = {
  barrel: [0.45, 1.1], crate: [0.65, 1.1], well: [1.2, 1.2], watertower: [1.9, 9], wagon: [1.5, 2.2], hay: [0.9, 1.2], lamp: [0.15, 3.4], board: [0.6, 2.2], campfire: [0.6, 0.5], tent: [1.5, 2.2], grave: [0.35, 1], cart: [0.9, 1.4], headframe: [2.4, 10], pole: [0.2, 7], log: [0.5, 0.6], trough: [0.8, 0.8], hitch: [0.5, 1.1], signpost: [0.2, 2.4], tower: [1.6, 8], cratestack: [1.05, 2], boat: [1, 0.8], garden: [0, 0], scaffold: [1.6, 5],
  bench: [0.45, 0.6], rainbarrel: [0.48, 1.2], windmill: [1.5, 9], appletree: [0.35, 4], scarecrow: [0.2, 2], stand: [1.2, 2.4], beehive: [0.4, 1.1], firewood: [0.8, 1], outhouse: [0.85, 2.4], laundry: [0.1, 1.9], coop: [1, 1.4], anvil: [0.4, 0.9], sacks: [0.6, 0.9],
  streetsign: [0.12, 3], planter: [0.4, 0.8], tree: [0.35, 4], pinetree: [0.35, 5], logpile: [1.3, 1.3], bollard: [0.3, 1], railcar: [1.7, 3], engine: [1.7, 3.4], watertank: [1.6, 6], crane: [1.1, 6], stones: [1, 2.4], ruin: [1.4, 2.6], cairn: [0.7, 1.4], notice: [0.5, 2.2], arch: [0, 9], spring: [0, 0.2], snag: [0.3, 5], bones: [0.7, 1.2],
};
const P: Record<string, [PropKind, number, number, number?, number?][]> = {
  last_ember: [['well', 20, 47.5], ['watertower', 72, 58], ['wagon', 38, 45.5, 1.5], ['barrel', -23.4, 33.2], ['barrel', -2.6, 33], ['crate', 6.8, 33], ['barrel', 19.4, 33], ['crate', -41, 33], ['lamp', -44, 34], ['lamp', -26, 34], ['lamp', 0, 34], ['lamp', 22, 34], ['lamp', 42, 34], ['lamp', -36, 46.5], ['lamp', -5, 46.5], ['lamp', 14, 46.5], ['lamp', 38, 47], ['board', -46.4, 33.6, 0], ['trough', -65, 34], ['hitch', -59, 34], ['hay', -60.5, 48.5], ['hay', -62, 51], ['cart', 58, 47, 0.4], ['signpost', -78, 46], ['signpost', 78, 33], ['crate', -6, 60], ['barrel', -7, 61],
    ['bench', -20.6, 32.9], ['bench', -6.4, 32.9], ['bench', 25, 32.9], ['bench', 37.5, 32.9], ['bench', 7.5, 32.9], ['bench', -30.5, 47.1, Math.PI], ['rainbarrel', 5.4, 32.6], ['rainbarrel', -31.6, 32.3], ['rainbarrel', -49.6, 32.6], ['firewood', -24, 60.5], ['laundry', 18, 60], ['outhouse', 40, 66], ['outhouse', -20, 14], ['anvil', -56, 46.5], ['sacks', 17.2, 33], ['barrel', 41, 33]],
  halfway: [['signpost', 214, 4], ['bench', 245, -23.2], ['bench', 255, -23.2], ['trough', 236, -20], ['hitch', 233, -17], ['lamp', 247, -21], ['lamp', 238, -8], ['wagon', 264, -20, 1.2], ['rainbarrel', 258.6, -24], ['firewood', 260.5, -33], ['well', 262, -14], ['barrel', 241.4, -26], ['outhouse', 240, -44], ['hay', 268, -25.6]],
  bellweather: [['signpost', 288, -190], ['stand', 297, -209, 1.57], ['windmill', 345, -222], ['hay', 338, -218], ['hay', 340, -216.5], ['scarecrow', 330, -196], ['trough', 317, -218], ['coop', 312, -214], ['well', 303, -216], ['cart', 319, -213, 0.8], ['bench', 302, -220.4], ['firewood', 296, -227], ['outhouse', 292, -234], ['lamp', 299, -214], ['sacks', 336.6, -219.5], ['rainbarrel', 311.6, -221]],
  sweetwater: [['signpost', -62, 286], ['stand', -51, 299, 1.57], ['beehive', 10, 284], ['beehive', 12, 287], ['beehive', 10, 290], ['well', -26, 287], ['cart', -20, 288, 1.2], ['crate', -7, 284], ['crate', -6, 285.4], ['bench', -39, 283.4], ['firewood', -44, 278], ['outhouse', -46, 268], ['lamp', -42, 288], ['barrel', -20.6, 283.4], ['barrel', -21.8, 283.2], ['laundry', -46, 283],
    ...[-36, -28, -20, -12, -4, 4].flatMap((x) => [298, 306, 314, 322, 330].map((z): [PropKind, number, number, number, number] => ['appletree', x, z, (x * z) % 6, 0.9 + ((x * 7 + z * 3) & 7) / 30]))],
  tanner: [['signpost', -50, -158], ['windmill', 16, -183], ['trough', -14, -168], ['trough', 12, -160], ['hay', -11, -187], ['hay', -13, -189], ['wagon', -34, -180, 0.7], ['well', -19, -184], ['anvil', 10.6, -186], ['firewood', -36, -190], ['bench', -29, -187.4], ['lamp', -21, -186], ['outhouse', 34, -196], ['log', 20, -183], ['rainbarrel', -20.4, -188]],
  copper_bend: [['headframe', 424, -446], ['cart', 412, -438, 0.5], ['cart', 416, -431, 1.2], ['cratestack', 384, -430], ['cratestack', 383.5, -427], ['barrel', 382, -379], ['lamp', 383, -382], ['lamp', 398, -396], ['lamp', 383, -408], ['lamp', 398, -412], ['wagon', 399.5, -430, 0], ['board', 383, -362, 1.57], ['hitch', 386, -350, 1.57], ['cratestack', 358, -434], ['barrel', 357, -451], ['scaffold', 432, -432], ['crate', 420, -424], ['signpost', 396, -338], ['bench', 380.6, -366.4, 1.57], ['bench', 400.4, -388, -1.57], ['rainbarrel', 380.6, -397.4], ['laundry', 418, -396], ['firewood', 414, -412], ['outhouse', 420, -378], ['sacks', 380.4, -423.4]],
  willow_crossing: [['hay', -474, -344], ['hay', -450, -343], ['trough', -478, -346], ['wagon', -500, -338, 0.8], ['lamp', -472, -336], ['lamp', -448, -336], ['signpost', -436, -324], ['barrel', -484, -348], ['garden', -508, -344, 0, 1], ['trough', -466, -309], ['bench', -489, -348.4], ['coop', -500, -346], ['windmill', -512, -334], ['firewood', -499, -354]],
  mercy_station: [['well', -475, 372.5], ['garden', -500, 368, 0, 1], ['garden', -500, 376, 0, 1], ['tent', -438, 372], ['tent', -434, 380], ['campfire', -442, 380], ['lamp', -478, 361], ['lamp', -456, 361], ['lamp', -460, 380], ['barrel', -453, 357], ['crate', -492, 358.5], ['wagon', -430, 366, 0.3], ['signpost', -418, 346], ['hitch', -424, 361], ['bench', -470, 356.4], ['bench', -455.6, 356.4], ['laundry', -490, 384], ['firewood', -474, 393], ['anvil', -446, 374.5], ['coop', -506, 382]],
  ashfall: [['campfire', 512, 310], ['tent', 505, 316], ['tent', 516, 319], ['cratestack', 519, 308], ['cratestack', 508, 303.5], ['cratestack', 533, 312], ['barrel', 518, 315], ['cart', 531, 309, 0.6], ['lamp', 521, 306.5], ['signpost', 460, 256], ['wagon', 490, 312, 0.9], ['log', 509, 308]],
  pineglass: [['campfire', 74, -650], ['tent', 66, -654], ['log', 71, -648], ['log', 78, -648], ['signpost', 74, -612], ['crate', 101, -648], ['barrel', 91, -648.5], ['hitch', 72, -608]],
  gray_lantern: [['tower', 572, -122], ['tower', 658, -38], ['cratestack', 622, -92], ['cratestack', 626, -60], ['cratestack', 606, -66], ['cratestack', 580, -92], ['cratestack', 634, -76], ['cart', 612, -72, 0.7], ['lamp', 572, -72], ['lamp', 572, -88], ['lamp', 610, -104], ['lamp', 640, -58], ['lamp', 625, -96], ['wagon', 526, -44, 0.5], ['barrel', 591, -107], ['barrel', 657, -58], ['signpost', 534, -72], ['log', 520, -40], ['cratestack', 545, -98], ['cratestack', 556, -62]],
  widows_ford: [['campfire', -166, 616], ['tent', -175, 622], ['tent', -158, 622], ['log', -169, 614], ['boat', -128, 590, 0.4], ['boat', -126, 596, 0.9], ['wagon', -182, 612, 1.2], ['signpost', -140, 618], ['barrel', -184, 600], ['lamp', -178, 602]],
  crows_rest: [['grave', -598, 60], ['grave', -595, 60], ['grave', -592, 60], ['grave', -598, 66], ['grave', -595, 66], ['grave', -592, 66], ['grave', -598, 72], ['grave', -595, 72], ['grave', -592, 72], ['lamp', -601, 46], ['signpost', -580, 12], ['cart', -603, 18, 0.9], ['barrel', -604.5, 33], ['log', -580, 50]],
};
/** Ograde: [poi, x0,z0,x1,z1, visoka, id?] – osno poravnate. */
export const FENCES: [string, number, number, number, number, boolean, string?][] = [
  ['willow_crossing', -478, -318, -452, -318, false], ['willow_crossing', -478, -300, -452, -300, false], ['willow_crossing', -478, -318, -478, -300, false], ['willow_crossing', -452, -318, -452, -312, false], ['willow_crossing', -452, -306, -452, -300, false],
  ['tanner', -10, -179, 22, -179, false], ['tanner', -10, -151, 22, -151, false], ['tanner', 22, -179, 22, -151, false], ['tanner', -10, -179, -10, -168, false], ['tanner', -10, -164, -10, -151, false],
  ['bellweather', 333, -184, 353, -184, false], ['bellweather', 333, -167, 353, -167, false], ['bellweather', 353, -184, 353, -167, false], ['bellweather', 333, -184, 333, -177, false], ['bellweather', 333, -173, 333, -167, false],
  ['gray_lantern', 565, -130, 565, -84, true], ['gray_lantern', 565, -76, 565, -30, true], ['gray_lantern', 565, -84, 565, -76, true, 'gate_main'],
  ['gray_lantern', 565, -130, 618, -130, true], ['gray_lantern', 622, -130, 665, -130, true], ['gray_lantern', 618, -130, 622, -130, true, 'gate_side'],
  ['gray_lantern', 665, -130, 665, -30, true], ['gray_lantern', 565, -30, 665, -30, true],
  ...FARM_FENCES,
  ['crows_rest', -600, 54, -600, 78, false], ['crows_rest', -600, 78, -590.4, 78, false], ['crows_rest', -590.4, 58, -590.4, 78, false],
];
/** Farm fields: drawn as instanced crops, always walkable. */
export const FIELDS: { poi: string; crop: 'corn' | 'wheat' | 'cabbage'; x0: number; z0: number; x1: number; z1: number }[] = [
  { poi: 'bellweather', crop: 'corn', x0: 312, z0: -206, x1: 328, z1: -186 },
  { poi: 'bellweather', crop: 'wheat', x0: 332, z0: -208, x1: 352, z1: -186 },
  { poi: 'bellweather', crop: 'cabbage', x0: 304, z0: -180, x1: 330, z1: -170 },
  { poi: 'tanner', crop: 'corn', x0: -34, z0: -152, x1: -16, z1: -138 },
  { poi: 'sweetwater', crop: 'cabbage', x0: 9, z0: 298, x1: 20, z1: 316 },
  { poi: 'willow_crossing', crop: 'wheat', x0: -600, z0: -378, x1: -566, z1: -352 },
  ...FARM_FIELDS,
];
/** Livestock areas: bounds in which animals graze. */
export const PENS: { poi: string; kind: 'cow' | 'hen' | 'sheep'; n: number; x0: number; z0: number; x1: number; z1: number }[] = [
  { poi: 'tanner', kind: 'cow', n: 7, x0: -9, z0: -178, x1: 21, z1: -152 },
  { poi: 'willow_crossing', kind: 'cow', n: 3, x0: -476, z0: -316, x1: -454, z1: -302 },
  { poi: 'willow_crossing', kind: 'hen', n: 4, x0: -503, z0: -346, x1: -495, z1: -339 },
  { poi: 'bellweather', kind: 'hen', n: 6, x0: 306, z0: -218, x1: 315, z1: -210 },
  { poi: 'bellweather', kind: 'sheep', n: 5, x0: 334, z0: -183, x1: 352, z1: -168 },
  { poi: 'sweetwater', kind: 'hen', n: 5, x0: -32, z0: 284, x1: -24, z1: 293 },
  { poi: 'mercy_station', kind: 'hen', n: 4, x0: -508, z0: 379, x1: -500, z1: 385 },
  ...FARM_PENS,
];
const HAND_PROPS = [...Object.values(P).flat(), ...FARM_PROPS];
export const PROPS: Prop[] = [HAND_PROPS, TOWN_PROPS(BUILDINGS, HAND_PROPS)].flatMap((l) => l.map(([k, x, z, rot, s]) => ({ k, x, z, rot: rot ?? 0, s: s ?? 1 })));

/** Chairs stand a step back from their table so that people can walk past. Whoever sits down draws the chair up; this is how far, in metres. */
export function tuckOf(b: Building, f: Furn): number {
  if (f.k !== 'chair') return f.k === 'pianostool' ? 0.1 : 0; const a = f.rot ?? 0, t = furnOf(b).find((q) => (q.k === 'table' || q.k === 'cardtable') && Math.hypot(q.x - f.x, q.z - f.z) < 1.7 && Math.sin(a) * (q.x - f.x) + Math.cos(a) * (q.z - f.z) > 0.8);
  return t ? Math.max(0, Math.hypot(t.x - f.x, t.z - f.z) - t.w / 2 - 0.29) : 0;
}
