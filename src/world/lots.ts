import type { BKind, Building, PropKind } from './layout';
import type { Dir } from './worldDefinition';
import { hash2 } from '../core/rng';
import { OUTPOSTS, OUT_POIS, SITES } from './outlands';

/** Building lots of the 1.2 towns. Each row follows one side of one street, so every front faces a road. */
export type Style = 'cottage' | 'shopfront' | 'workshop' | 'brick' | 'log' | 'dock' | 'barn';
type Extra = Partial<Pick<Building, 'name' | 'sign' | 'h' | 'doorW' | 'enter' | 'color' | 'trim' | 'roof' | 'floors' | 'horse' | 'style' | 'home' | 'story'>>;
type Lot = [id: string, at: number, kind: BKind, w: number, d: number, extra?: Extra];

const PALETTE: Record<string, { walls: number[]; trims: number[]; style: Style }> = {
  last_ember: { walls: [0x9b8059, 0xa86f4e, 0x7f8a72, 0xb9a176, 0x8a6a8a, 0x6f8288, 0xc0ab80], trims: [0x5b4330, 0xe6d6b2, 0x3f4a44], style: 'cottage' },
  copper_bend: { walls: [0x7d6247, 0x6f5a44, 0x8a5a3e, 0x77573d, 0x5f5a52, 0x94704a], trims: [0x33302c, 0x4a3a2e, 0xb9a07a], style: 'workshop' },
  willow_crossing: { walls: [0xb9a176, 0x8f7450, 0x9aa07a, 0xa8875a, 0xc9bfa0, 0x7f6a48], trims: [0xe6d6b2, 0x4c5a3a, 0x5b4330], style: 'cottage' },
  mercy_station: { walls: [0xa38d63, 0xb8a47c, 0x86948a, 0x93775a, 0xc4b48c], trims: [0x5c8d92, 0x4a5a5c, 0xe6d6b2], style: 'cottage' },
  rivermark: { walls: [0x7f97a0, 0xb8a88a, 0x9a7a5e, 0x6f8a86, 0xc7bfa6, 0x8f6a55, 0xa8b0a0], trims: [0xe8e0c8, 0x2f4650, 0x5a4634], style: 'dock' },
  juniper: { walls: [0x7a5a3c, 0x6a4e34, 0x86694b, 0x5f4a36, 0x8c7350], trims: [0x3f3022, 0x4f6a58, 0xb08a5a], style: 'log' },
  slatewater: { walls: [0x9a5b45, 0xa87a5a, 0x7f858a, 0xb5936a, 0x8a4f40, 0x9c9080], trims: [0xd9c79f, 0x2f3438, 0x6b5a45], style: 'brick' },
};
export const LOTS: Building[] = [];
/** `at` is the lower map coordinate of the lot along the street, `face` the line of the front wall. */
function row(poi: string, door: Dir, face: number, lots: Lot[], district: string) {
  const p = PALETTE[poi] ?? PALETTE['willow_crossing']!;
  for (const [id, at, kind, w, d, e = {}] of lots) {
    const x = door === 's' || door === 'n' ? at + w / 2 : door === 'e' ? face - d / 2 : face + d / 2, z = door === 's' ? face - d / 2 : door === 'n' ? face + d / 2 : at + w / 2;
    const r = (k: number) => hash2(Math.round(x), Math.round(z), k), enter = kind !== 'deco', floors = e.floors ?? 1, home = !enter && !e.style && !e.sign;
    LOTS.push({
      id, poi, kind, x, z, w, d, door, name: '', doorW: 2.2, enter, floors, h: floors === 2 ? 6 : 3.3 + Math.round(r(1) * 5) / 10, color: p.walls[Math.floor(r(2) * p.walls.length)]!, trim: p.trims[Math.floor(r(3) * p.trims.length)]!,
      roof: home || kind === 'hall' || kind === 'school' ? (r(4) > 0.72 ? 'hip' : 'gable') : r(4) > 0.8 ? 'hip' : 'front', style: p.style, district, home, ...e,
    });
  }
}
const barn = { roof: 'gable', doorW: 5, horse: true, h: 4.6 } as const, two = { floors: 2, h: 6 } as const;
const shop = (sign: string, name: string, e: Extra = {}): Extra => ({ name, sign, ...e });
const store = (label: string, style: Style = 'shopfront', e: Extra = {}): Extra => ({ story: label, style, roof: 'front', ...e });

/* ── Last Ember ── */
row('last_ember', 'n', 4.4, [['le_feed', -77, 'deco', 9, 8, store('Feed and seed store', 'workshop')], ['le_bakery', -64, 'bakery', 10, 8, shop('FERRO BAKERY', 'Ferro Bakery', { color: 0xc99a6a })], ['le_tailor', -50, 'tailor', 9, 8, shop('TAILOR', 'Quill & Thread', { color: 0x7a5a7a, trim: 0xe6d6b2 })], ['le_cafe', -18.4, 'cafe', 11, 8, shop('THE BLUE KETTLE', 'The Blue Kettle', { color: 0x4f7a8a, trim: 0xe6d6b2 })], ['le_press', -4, 'press', 10, 8, shop('THE EMBER COURIER', 'The Ember Courier', { color: 0x6a6a5a, trim: 0xe6d6b2 })], ['le_barber', 12, 'barber', 9, 8, shop('BARBER', 'Harker Barber Shop', { color: 0xd0c4a8, trim: 0x9a3b2c })], ['le_dry', 44, 'deco', 11, 8, store('Dry goods warehouse', 'brick', two)], ['le_saddler', 60, 'deco', 10, 8, store('Saddler, back on Thursday')]], 'Commercial Quarter');
row('last_ember', 's', -8.4, [['le_board', -72, 'inn', 15, 11, shop('SHAW BOARDING HOUSE', 'Shaw Boarding House', { roof: 'hip', color: 0x8a6f5a, trim: 0xe6d6b2, h: 3.8 })], ['le_n3', -50, 'deco', 9, 8], ['le_carp', -20, 'workshop', 11, 9, shop('MERCER CARPENTRY', 'Mercer Carpentry', { doorW: 3, color: 0xa88659, h: 4 })], ['le_grain', 45, 'deco', 12, 9, store('Grain exchange, closed between market days', 'workshop', two)], ['le_n6', 63, 'deco', 10, 9]], 'Market Square');
row('last_ember', 'n', -30, [['le_c1', -78, 'deco', 9, 7.5], ['le_c2', -60, 'deco', 9, 7.5], ['le_c3', -44, 'deco', 9, 7.5], ['le_c4', -16, 'deco', 9, 7.5], ['le_c5', 48, 'deco', 9, 7.5], ['le_c6', 66, 'deco', 9, 7.5]], 'Residential Quarter');
row('last_ember', 's', -42, [['le_c7', -62, 'deco', 10, 8], ['le_c8', -44, 'deco', 9, 8], ['le_c9', -18, 'deco', 9, 8, two], ['le_home', 2, 'home', 10, 8, { name: 'Mercer House', roof: 'gable' }], ['le_c10', 22, 'deco', 9, 8], ['le_c11', 42, 'deco', 10, 8]], 'Residential Quarter');
row('last_ember', 'n', 76.5, [['le_school', -73, 'school', 11, 10, shop('SCHOOL', 'Last Ember School', { color: 0xb5503c, trim: 0xf0e6cc, h: 4 })], ['le_records', -57, 'office', 11, 9, shop('RECORDS OFFICE', 'County Records Office', { style: 'brick', color: 0x9a5b45, trim: 0xd9c79f })], ['le_k1', -21.5, 'deco', 7, 8], ['le_court', 20, 'court', 14, 12, shop('COURTHOUSE', 'Ravenwash Courthouse', { floors: 2, h: 6.6, style: 'brick', roof: 'hip', color: 0xc7bda0, trim: 0xf0e6cc })], ['le_k3', 40, 'deco', 10, 8, store('Notary and land titles', 'shopfront', two)], ['le_k4', 56, 'deco', 9, 8]], 'Civic Quarter');
row('last_ember', 's', 100, [['le_m1', -62, 'deco', 9, 7.5], ['le_m2', -44, 'deco', 9, 7.5], ['le_m3', 26, 'deco', 13, 7.5, store("Millers' storehouse", 'workshop', { roof: 'gable', h: 4.8 })], ['le_m4', 48, 'deco', 9, 7.5]], 'Residential Quarter');
row('last_ember', 'n', 111.5, [['le_m5', -30, 'deco', 9, 8], ['le_m6', 6, 'deco', 9, 8]], 'Residential Quarter');
row('last_ember', 'e', -90, [['le_smithy', -8, 'smithy', 11, 9, shop('BLACKSMITH', 'Stable Road Smithy', { doorW: 4, color: 0x5a4a40, h: 4 })], ['le_wagon', 10, 'deco', 11, 8, store('Wagon and wheel shed', 'workshop', { roof: 'gable' })]], 'Stable and Trades Quarter');
row('last_ember', 'w', 91, [['le_depot', -20, 'depot', 16, 10, shop('STAGE LINE', 'Last Ember Stage Office', { doorW: 3, color: 0x4f6a58, trim: 0xe6d6b2, h: 4 })], ['le_freight', 4, 'deco', 13, 10, store('Freight shed of the stage line', 'workshop', { roof: 'gable', h: 4.6 })], ['le_e3', 48, 'deco', 9, 8], ['le_e4', 82, 'deco', 9, 8]], 'Stable and Trades Quarter');

/* ── Copper Bend ── */
row('copper_bend', 's', -409.5, [['cb_coop', 328, 'hall', 13, 10, shop("MINERS' COOPERATIVE", "Miners' Cooperative", { roof: 'gable', color: 0x8a5a3e, trim: 0xd9c79f, h: 4.2 })], ['cb_l2', 347, 'deco', 9, 8]], 'Administration');
row('copper_bend', 'n', -396.5, [['cb_board', 328, 'inn', 15, 11, shop('WARD BOARDING HOUSE', 'Ward Boarding House', { roof: 'gable', color: 0x7d6247, trim: 0xd9c79f, h: 3.8 })], ['cb_l3', 349, 'deco', 10, 8, store('Assay office, records moved to the cooperative')]], 'Commercial Street');
row('copper_bend', 'e', 315, [['cb_m1', -462, 'deco', 9, 7], ['cb_m2', -446, 'deco', 9, 7], ['cb_m3', -430, 'deco', 9, 7], ['cb_m4', -414, 'deco', 9, 7], ['cb_m5', -398, 'deco', 9, 7], ['cb_m6', -382, 'deco', 9, 7], ['cb_m7', -366, 'deco', 9, 7]], "Workers' Neighborhood");
row('copper_bend', 'w', 329, [['cb_clinic', -378, 'doctor', 10, 9, shop('CLINIC', 'Copper Bend Aid Station', { color: 0xc9bda0, trim: 0x4a7a80 })], ['cb_e2', -362, 'deco', 9, 7], ['cb_e3', -434, 'deco', 9, 7], ['cb_e4', -452, 'deco', 9, 7]], "Workers' Neighborhood");
row('copper_bend', 's', -342.5, [['cb_a1', 342, 'deco', 9, 7]], "Workers' Neighborhood");
row('copper_bend', 's', -401, [['cb_p1', 426, 'deco', 10, 8, store('Lamp and tool store of the mine', 'workshop')]], 'Commercial Street');
row('copper_bend', 'n', -388, [['cb_tavern', 426, 'tavern', 12, 10, shop('THE TIN LAMP', 'The Tin Lamp', { color: 0x6a4a3a, trim: 0xb9a07a, h: 4 })]], 'Commercial Street');
row('copper_bend', 'w', 457, [['cb_foundry', -442, 'smithy', 11, 9, shop('FOUNDRY', 'Pike Workshop', { doorW: 4, color: 0x4f4a44, trim: 0x8a5a3e, h: 4.4 })], ['cb_f2', -425, 'deco', 12, 9, store('Ore sorting shed', 'workshop', { roof: 'gable', h: 5 })], ['cb_f3', -407, 'deco', 9, 7], ['cb_f4', -391, 'deco', 9, 7], ['cb_f5', -375, 'deco', 9, 7], ['cb_f6', -359, 'deco', 9, 7]], 'Mining and Freight Yard');
row('copper_bend', 'e', 443, [['cb_g1', -370, 'deco', 9, 7], ['cb_g2', -355, 'deco', 9, 7]], "Workers' Neighborhood");

/* ── Willow Crossing ── */
row('willow_crossing', 's', -391.5, [['wc_store', -536, 'store', 12, 10, shop('FARROW FARM GOODS', 'Farrow Farm Goods', { color: 0x9aa07a, trim: 0xe6d6b2 })], ['wc_inn', -518, 'inn', 15, 11, shop('THE PLOUGH INN', 'The Plough Inn', { roof: 'gable', color: 0xb9a176, trim: 0x4c5a3a, h: 3.8 })], ['wc_aid', -497, 'doctor', 10, 9, shop('AID STATION', 'Willow Aid Station', { color: 0xc9bfa0, trim: 0x5c8d92 })], ['wc_h2', -476, 'deco', 9, 8], ['wc_smithy', -458, 'smithy', 11, 9, shop('FARRIER', 'Willow Farrier', { doorW: 4, color: 0x6f5a44, h: 4 })]], 'Haymarket');
row('willow_crossing', 'n', -378.5, [['wc_h4', -532, 'deco', 9, 8], ['wc_h5', -514, 'deco', 9, 8], ['wc_h6', -474, 'deco', 9, 8]], 'Haymarket');
row('willow_crossing', 'n', -323.5, [['wc_r1', -596, 'deco', 10, 8]], 'River Road');
row('willow_crossing', 's', -336.5, [['wc_r3', -584, 'deco', 9, 8], ['wc_hall', -532, 'hall', 13, 10, shop('GRANGE HALL', 'Willow Grange Hall', { roof: 'gable', color: 0xd8d0b8, trim: 0x5c6d5a, h: 4.2 })]], 'River Road');
row('willow_crossing', 'e', -546.5, [['wc_o1', -374, 'deco', 9, 8], ['wc_o3', -318, 'deco', 9, 8], ['wc_o4', -300, 'deco', 9, 8]], 'Orchard Lane');
row('willow_crossing', 'w', -533.5, [['wc_o5', -364, 'deco', 9, 8], ['wc_o6', -314, 'deco', 9, 8]], 'Orchard Lane');
row('willow_crossing', 'n', -273.5, [['wc_w2', -534, 'deco', 9, 8], ['wc_w3', -492, 'deco', 9, 8], ['wc_barn2', -474, 'stable', 17, 13, shop('COMMUNITY BARN', 'Community Barn', { ...barn, color: 0x7a4632, trim: 0xe6d6b2 })], ['wc_w4', -450, 'deco', 9, 8]], "Ranchers' Way");
row('willow_crossing', 's', -286.5, [['wc_w5', -447, 'deco', 9, 8]], "Ranchers' Way");
row('willow_crossing', 'e', -434.5, [['wc_b1', -372, 'deco', 9, 8], ['wc_b2', -312, 'deco', 9, 8]], 'Bridge Street');

/* ── Mercy Station ── */
row('mercy_station', 's', 307.5, [['ms_inn', -505, 'inn', 15, 11, shop("TRAVELERS' REST", "Travelers' Rest", { roof: 'gable', color: 0xb8a47c, trim: 0x5c8d92, h: 3.8 })], ['ms_l1', -485, 'deco', 9, 7.5], ['ms_kitchen', -471, 'cafe', 11, 9, shop('COMMUNITY KITCHEN', 'Community Kitchen', { roof: 'gable', color: 0xa88659, trim: 0x5c8d92 })], ['ms_l2', -455, 'deco', 9, 7.5]], 'Lantern Walk');
row('mercy_station', 'n', 320.5, [['ms_l3', -496, 'deco', 9, 7.5], ['ms_store', -481, 'store', 12, 10, shop('MERCY STORE', 'Mercy Common Store', { color: 0x86948a, trim: 0xe6d6b2 })], ['ms_l4', -463, 'deco', 9, 7.5]], 'Lantern Walk');
row('mercy_station', 's', 420.5, [['ms_g1', -514, 'deco', 9, 7.5], ['ms_work', -500, 'workshop', 11, 9, shop('WORKSHOP', 'Mercy Workshop', { doorW: 3, roof: 'gable', color: 0x93775a })], ['ms_g3', -456, 'deco', 9, 7.5]], 'Garden Road');
row('mercy_station', 'n', 433.5, [['ms_g4', -512, 'deco', 9, 7.5], ['ms_g5', -499, 'deco', 9, 7.5], ['ms_g6', -472, 'deco', 9, 7.5], ['ms_g7', -450, 'deco', 9, 7.5]], 'Haven Court');

/* ── Rivermark Landing ── */
row('rivermark', 'w', -183.5, [['rm_w4', 1076, 'deco', 14, 11, store('Cotton and hide warehouse', 'dock', { roof: 'gable', h: 5.2 })], ['rm_ware', 1107, 'warehouse', 15, 13, shop('LANDING WAREHOUSE', 'Landing Warehouse', { doorW: 3, color: 0x6f7a78, h: 4.8, trim: 0xe8e0c8 })], ['rm_ship', 1127, 'office', 11, 9, shop('EXCHANGE SHIPPING CO.', 'Exchange Shipping Office', { color: 0x2f4650, trim: 0xe8e0c8 })], ['rm_w2', 1157, 'deco', 15, 11, store('Chandlery, stock by appointment', 'dock', two)], ['rm_tavern', 1177, 'tavern', 12, 10, shop("THE HERON'S LEG", "The Heron's Leg", { color: 0x8f6a55, trim: 0xe8e0c8, h: 4 })], ['rm_w3', 1208, 'deco', 15, 11, store('Net loft and rope walk', 'dock', { roof: 'gable', h: 5 })]], 'Riverfront');
row('rivermark', 'e', -156.5, [['rm_d1', 1109, 'deco', 10, 8, two], ['rm_d2', 1128, 'deco', 10, 8, store('Cooper and barrel yard', 'workshop')], ['rm_d3', 1158, 'deco', 10, 8, store("Sailmaker's loft", 'dock', two)], ['rm_d5', 1208, 'deco', 9, 8]], 'Riverfront');
row('rivermark', 'w', -143.5, [['rm_post', 1108, 'post', 9, 8, shop('POST & PARCELS', 'Rivermark Post Office', { color: 0x7f97a0, trim: 0xe8e0c8 })], ['rm_law', 1158, 'sheriff', 10, 8, shop('CUSTOMS & CONSTABLE', 'Customs and Constable', { style: 'brick', color: 0x8f6a55, trim: 0xe8e0c8 })], ['rm_d7', 1174, 'deco', 9, 8, two]], 'Exchange');
row('rivermark', 's', 1143.5, [['rm_hotel', -128, 'hotel', 18, 14, shop('PEARL RIVER HOTEL', 'Pearl River Hotel', { floors: 2, h: 6.4, color: 0xc7bfa6, trim: 0x2f4650 })], ['rm_store', -106, 'store', 12, 10, shop('LANDING PROVISIONS', 'Landing Provisions', { color: 0x6f8a86, trim: 0xe8e0c8 })], ['rm_x1', -89, 'deco', 10, 9, store('Marine insurance and contracts', 'brick', two)], ['rm_x2', -75, 'deco', 9, 9, store('Glass and china, by the crate')], ['rm_clinic', -52, 'doctor', 10, 9, shop('CLINIC', 'Rivermark Clinic', { color: 0xc7bfa6, trim: 0x4a7a80 })], ['rm_x4', -24, 'deco', 12, 9, two]], 'Exchange');
row('rivermark', 'n', 1156.5, [['rm_x5', -128, 'deco', 12, 10, store('River Exchange: prices posted at noon', 'brick', { floors: 2, h: 6.4 })], ['rm_x6', -110, 'deco', 10, 9, store('Tea, coffee and spices')], ['rm_x8', -52, 'deco', 9, 8], ['rm_stable', -36, 'stable', 17, 13, shop('LANDING STABLE', 'Landing Stable', { ...barn, color: 0x6f8288, trim: 0xe8e0c8 })]], 'Exchange');
row('rivermark', 's', 1093.5, [['rm_mill', -141, 'sawmill', 16, 12, shop('WATERMILL', 'Heron Watermill', { doorW: 4, roof: 'gable', color: 0x8a7355, h: 5 })], ['rm_w6', -102, 'deco', 9, 8], ['rm_w7', -84, 'deco', 9, 8], ['rm_w8', -48, 'deco', 9, 8]], 'Watermill Hill');
row('rivermark', 'n', 1106.5, [['rm_w10', -84, 'deco', 9, 8], ['rm_w11', -30, 'deco', 9, 8]], 'Watermill Hill');
row('rivermark', 's', 1193.5, [['rm_p1', -126, 'deco', 9, 8], ['rm_p2', -108, 'deco', 10, 8, two], ['rm_p3', -90, 'deco', 9, 8], ['rm_p4', -48, 'deco', 9, 8]], 'Pearl Row');
row('rivermark', 'n', 1206.5, [['rm_p6', -126, 'deco', 9, 8], ['rm_p7', -106, 'deco', 9, 8], ['rm_p8', -86, 'deco', 10, 8], ['rm_p9', -50, 'deco', 9, 8]], 'Pearl Row');
row('rivermark', 's', 1233.5, [['rm_f1', -118, 'deco', 9, 7.5], ['rm_f2', -98, 'deco', 9, 7.5]], 'Ferry Road');

/* ── Juniper Reach ── */
row('juniper', 's', -1126.5, [['jr_stable', -34, 'stable', 17, 13, shop('SADDLE WAY STABLE', 'Saddle Way Stable', { ...barn, color: 0x6a4e34, trim: 0xb08a5a })], ['jr_store', 8, 'store', 12, 10, shop('JUNIPER TRADING', 'Juniper Trading Post', { roof: 'gable', color: 0x6a4e34, trim: 0xb08a5a })], ['jr_inn', 27, 'inn', 15, 11, shop('THE HIGH LANTERN', 'The High Lantern Inn', { roof: 'gable', color: 0x7a5a3c, trim: 0xb08a5a, h: 3.9 })], ['jr_tavern', 64, 'tavern', 12, 10, shop('THE CROSSCUT', 'The Crosscut', { roof: 'gable', color: 0x5f4a36, trim: 0x4f6a58, h: 4 })], ['jr_r1', 88, 'deco', 9, 8], ['jr_r2', 119, 'deco', 10, 8]], 'Ridge Road');
row('juniper', 'n', -1113.5, [['jr_post', 8, 'post', 9, 8, shop('MAIL STOP', 'Juniper Mail Stop', { roof: 'gable', color: 0x86694b, trim: 0x4f6a58 })], ['jr_clinic', 24, 'doctor', 10, 9, shop('MEDICAL STATION', 'Juniper Medical Station', { roof: 'gable', color: 0x8c7350, trim: 0x5c8d92 })], ['jr_r4', 66, 'deco', 9, 8], ['jr_r5', 84, 'deco', 9, 8], ['jr_r6', 119, 'deco', 10, 8], ['jr_r7', -26, 'deco', 9, 8]], 'Ridge Road');
row('juniper', 's', -1176.5, [['jr_p1', 8, 'deco', 9, 8], ['jr_p2', 28, 'deco', 9, 8], ['jr_p3', 66, 'deco', 9, 8], ['jr_p4', 86, 'deco', 9, 8]], 'Pine Lane');
row('juniper', 'n', -1163.5, [['jr_p5', 8, 'deco', 9, 8], ['jr_p6', 28, 'deco', 9, 8], ['jr_p7', 66, 'deco', 9, 8], ['jr_p8', 86, 'deco', 9, 8]], 'Pine Lane');
row('juniper', 'n', -1059.5, [['jr_hall', 10, 'hall', 13, 10, shop('MEETING HOUSE', 'Juniper Meeting House', { roof: 'gable', color: 0x8c7350, trim: 0xe6d6b2, h: 4.6 })], ['jr_c1', 30, 'deco', 9, 8], ['jr_c2', 68, 'deco', 9, 8], ['jr_c3', 88, 'deco', 9, 8]], 'Chapel Lane');
row('juniper', 's', -1072.5, [['jr_c4', 12, 'deco', 9, 8], ['jr_c6', 72, 'deco', 9, 8]], 'Chapel Lane');
row('juniper', 'w', 117, [['jr_mill', -1166, 'sawmill', 16, 12, shop('REACH TIMBER YARD', 'Reach Timber Yard', { doorW: 4, roof: 'gable', color: 0x86694b, trim: 0x3f3022, h: 5 })], ['jr_t1', -1104, 'deco', 9, 8], ['jr_t2', -1086, 'deco', 9, 8]], 'Timber Street');

/* ── Slatewater Junction ── */
row('slatewater', 's', 733.5, [['sj_a1', 808, 'deco', 10, 9, store('Barber and baths', 'brick')], ['sj_a2', 824, 'deco', 14, 10, store('Junction Bank, by appointment', 'brick', { floors: 2, h: 6.6 })], ['sj_hotel', 858, 'hotel', 18, 14, shop('GRAND JUNCTION HOTEL', 'Grand Junction Hotel', { floors: 2, h: 6.6, style: 'brick', color: 0x9a5b45, trim: 0xd9c79f })], ['sj_saloon', 881, 'tavern', 12, 10, shop('THE LAST WHISTLE', 'The Last Whistle', { color: 0x7f858a, trim: 0xd9c79f, h: 4.2 })], ['sj_gun', 897, 'gunsmith', 10, 9, shop('WARD GUNSMITH', 'Ward Gunsmith', { style: 'brick', color: 0x8a4f40, trim: 0x2f3438 })], ['sj_store', 912, 'store', 12, 10, shop('JUNCTION MERCANTILE', 'Junction Mercantile', { style: 'brick', color: 0xb5936a, trim: 0x2f3438 })], ['sj_a3', 930, 'deco', 14, 11, store('Drapery and dry goods', 'brick', { floors: 2, h: 6.6 })], ['sj_a4', 958, 'deco', 10, 9, two], ['sj_a5', 976, 'deco', 10, 9]], 'Commercial District');
row('slatewater', 'n', 746.5, [['sj_ware', 808, 'warehouse', 15, 13, shop('FREIGHT WAREHOUSE', 'Freight Warehouse No. 1', { doorW: 3, style: 'brick', color: 0x7f858a, h: 4.8 })], ['sj_a6', 858, 'deco', 14, 11, store('Stage line lodging', 'brick', two)], ['sj_a7', 880, 'deco', 10, 9, store('Clock and instrument maker')], ['sj_a8', 912, 'deco', 10, 9], ['sj_stage', 958, 'stable', 17, 13, shop('STAGE BARN', 'Junction Stage Barn', { ...barn, color: 0x8a4f40, trim: 0xd9c79f })]], 'Commercial District');
row('slatewater', 'n', 796.5, [['sj_f1', 812, 'deco', 18, 10, store('Freight house No. 2', 'brick', { roof: 'gable', h: 5.2 })], ['sj_depot', 880, 'depot', 16, 10, shop('SLATEWATER DEPOT', 'Slatewater Depot', { doorW: 3, style: 'brick', color: 0xa87a5a, trim: 0x2f3438, h: 4.4 })], ['sj_f3', 920, 'deco', 16, 10, store('Coal and water store', 'workshop', { roof: 'gable', h: 4.8 })]], 'Freight Yard');
row('slatewater', 's', 783.5, [['sj_f4', 858, 'deco', 15, 12, store('Freight sorting shed', 'workshop', { roof: 'gable', h: 5 })], ['sj_f5', 922, 'deco', 12, 10]], 'Freight Yard');
row('slatewater', 's', 683.5, [['sj_e1', 810, 'deco', 9, 8], ['sj_e2', 828, 'deco', 9, 8], ['sj_clinic', 858, 'doctor', 10, 9, shop('CLINIC', 'Junction Clinic', { style: 'brick', color: 0xb5936a, trim: 0x4a7a80 })], ['sj_e3', 874, 'deco', 9, 8], ['sj_e4', 912, 'deco', 9, 8], ['sj_e6', 960, 'deco', 9, 8]], 'Civic District');
row('slatewater', 'n', 696.5, [['sj_e7', 812, 'deco', 9, 8], ['sj_tele', 859, 'telegraph', 10, 8, shop('TELEGRAPH', 'Telegraph Office', { style: 'brick', color: 0x7f858a, trim: 0xd9c79f })], ['sj_records', 884, 'office', 11, 9, shop('CIVIC RECORDS', 'Junction Records Office', { style: 'brick', color: 0x9a5b45, trim: 0xd9c79f })], ['sj_e9', 960, 'deco', 9, 8]], 'Civic District');
row('slatewater', 's', 638.5, [['sj_s1', 858, 'deco', 9, 8], ['sj_s3', 879, 'deco', 9, 8], ['sj_s4', 912, 'deco', 9, 8], ['sj_s5', 930, 'deco', 9, 8]], 'Slate Row');
row('slatewater', 'n', 651.5, [['sj_s6', 860, 'deco', 9, 8], ['sj_s7', 894, 'deco', 9, 8], ['sj_s8', 928, 'deco', 9, 8]], 'Slate Row');

/* ── Homesteads: one house, one barn, a field and animals each ── */
export interface Homestead { poi: string; x: number; z: number; crop?: 'corn' | 'wheat' | 'cabbage'; pen: 'cow' | 'sheep' | 'hen'; camp?: boolean; name?: string; side?: number; color?: number; roof?: 'gable' | 'hip'; style?: Style }
export const HOMESTEADS: Homestead[] = [
  { poi: 'redfern', x: 800, z: -362, pen: 'cow' }, { poi: 'drycreek', x: 1004, z: 120, crop: 'cabbage', pen: 'hen' }, { poi: 'ambrose', x: 56, z: 850, crop: 'wheat', pen: 'hen' }, { poi: 'larkspur', x: 256, z: 1080, crop: 'cabbage', pen: 'sheep' }, { poi: 'ellery', x: 520, z: 962, crop: 'corn', pen: 'cow' },
  { poi: 'cutbank', x: -548, z: 720, pen: 'cow' }, { poi: 'calder', x: -644, z: -640, crop: 'wheat', pen: 'hen' }, { poi: 'highmeadow', x: -262, z: -940, pen: 'sheep' }, { poi: 'threepines', x: 360, z: -1046, pen: 'hen', camp: true },
];
const POI_OF = Object.fromEntries(OUT_POIS.map((p) => [p.id, p]));
for (const o of OUTPOSTS) if (o.form === 'stead') { const p = POI_OF[o.id]!; HOMESTEADS.push({ poi: o.id, x: p.x, z: p.z, pen: o.pen ?? 'hen', name: p.name.replace(/ (Farm|Ranch|Clearing|Wheat Farm)$/, ''), ...(o.crop ? { crop: o.crop } : {}), ...(o.side ? { side: o.side } : {}), ...(o.color ? { color: o.color } : {}), ...(o.roof ? { roof: o.roof } : {}), ...(o.style ? { style: o.style as Style } : {}) }); }
const FARM_COLOR = [0xa8875a, 0xc9bfa0, 0xd8d0b8, 0x7f97a0, 0xb9a176, 0x93775a, 0x9aa07a, 0xc4b48c, 0x7a5a3c];
export const FARM_PROPS: [PropKind, number, number, number?, number?][] = [];
export const FARM_FENCES: [string, number, number, number, number, boolean, string?][] = [];
export const FARM_FIELDS: { poi: string; crop: 'corn' | 'wheat' | 'cabbage'; x0: number; z0: number; x1: number; z1: number }[] = [];
export const FARM_PENS: { poi: string; kind: 'cow' | 'hen' | 'sheep'; n: number; x0: number; z0: number; x1: number; z1: number }[] = [];
HOMESTEADS.forEach((h, i) => {
  const { poi, x, z } = h, s = h.side ?? (i % 2 ? -1 : 1), name = h.name ?? { redfern: 'Redfern', drycreek: 'Dry Creek', ambrose: 'Ambrose', larkspur: 'Larkspur', ellery: 'Ellery', cutbank: 'Cutbank', calder: 'Calder', highmeadow: 'Highmeadow', threepines: 'Three Pines' }[poi]!;
  row(poi, 's', z - 8, [[poi + '_house', x - s * 15 - 5.5, h.camp ? 'deco' : 'home', 11, 8, { name: name + ' House', color: h.color ?? FARM_COLOR[i]!, roof: h.roof ?? (i % 3 === 1 ? 'hip' : 'gable'), style: h.camp ? 'log' : h.style ?? 'cottage' }], [poi + '_barn', x + s * 13 - 8, 'stable', 16, 13, { name: name + ' Barn', ...barn, color: i % 2 ? 0x7a4632 : 0x8c4a32, trim: 0xe6d6b2, style: 'barn' }]], name);
  const px0 = x + s * 15 - 11, pz0 = z + 4, px1 = px0 + 22, pz1 = z + 22, gx = s > 0 ? px0 : px1;
  FARM_FENCES.push([poi, px0, pz0, px1, pz0, false], [poi, px0, pz1, px1, pz1, false], [poi, s > 0 ? px1 : px0, pz0, s > 0 ? px1 : px0, pz1, false], [poi, gx, pz0, gx, z + 11, false], [poi, gx, z + 15, gx, pz1, false]);
  FARM_PENS.push({ poi, kind: h.pen, n: h.pen === 'hen' ? 5 : 4, x0: px0 + 1, z0: pz0 + 1, x1: px1 - 1, z1: pz1 - 1 });
  if (h.crop) FARM_FIELDS.push({ poi, crop: h.crop, x0: x - s * 17 - 9, z0: z + 5, x1: x - s * 17 + 9, z1: z + 23 });
  else if (h.camp) FARM_PROPS.push(['tent', x - s * 22, z + 8], ['tent', x - s * 14, z + 14], ['campfire', x - s * 15, z + 7], ['log', x - s * 18, z + 5], ['log', x - s * 11, z + 6], ['cratestack', x - s * 24, z + 16], ['scaffold', x - s * 25, z + 22]);
  else FARM_PROPS.push(['hay', x - s * 14, z + 9], ['hay', x - s * 16, z + 11], ['hay', x - s * 13, z + 12], ['windmill', x - s * 22, z + 16]);
  FARM_PROPS.push(['well', x - s * 6, z - 3], ['firewood', x - s * 23.5, z - 11], ['bench', x - s * 19, z - 4.6], ['outhouse', x - s * 26, z - 20], ['lamp', x - s * 7.6, z - 7], ['trough', x + s * 3, z + 1], ['cart', x + s * 24, z - 3.5, 0.6], ['rainbarrel', x - s * 8.4, z - 9]);
});
/* ── Lodges of the new country: rooms, a stable, a yard for horses and wagons ── */
for (const o of OUTPOSTS) {
  const { x, z, name, id } = POI_OF[o.id]!, s = o.side ?? 1;
  if (o.form === 'lodge') {
    row(id, 's', z - 8, [[id + '_inn', x - s * 14 - 7.5, 'inn', 15, 11, { name, sign: o.sign ?? name.toUpperCase(), color: o.color ?? 0x8a6f5a, trim: 0xe6d6b2, roof: o.roof ?? 'gable', style: (o.style ?? 'cottage') as Style, h: 3.8 }], [id + '_barn', x + s * 14 - 8.5, 'stable', 17, 13, { name: name + ' Stable', ...barn, color: 0x6a4e34, trim: 0xb08a5a, style: 'barn' }]], name);
    const px = x + s * 22, pz = z + 1.5;
    FARM_FENCES.push([id, px - 8, pz, px + 8, pz, false], [id, px - 8, pz + 12, px + 8, pz + 12, false], [id, px + s * 8, pz, px + s * 8, pz + 12, false], [id, px - s * 8, pz, px - s * 8, pz + 5, false], [id, px - s * 8, pz + 9, px - s * 8, pz + 12, false]);
    FARM_PENS.push({ poi: id, kind: id === 'snowline' || id === 'halfmoon' ? 'sheep' : 'hen', n: 4, x0: px - 7, z0: pz + 1, x1: px + 7, z1: pz + 11 });
    FARM_PROPS.push(['well', x - s * 1.4, z - 10], ['bench', x - s * 18, z - 5.2], ['bench', x - s * 9.6, z - 5.2], ['firewood', x - s * 23.4, z - 13], ['outhouse', x - s * 20, z - 24], ['lamp', x - s * 5.6, z - 6.4], ['lamp', x + s * 3.4, z + 2], ['trough', x + s * 5, z - 3], ['hitch', x - s * 14, z - 1.4], ['wagon', x - s * 24, z + 2, 0.6], ['cratestack', x - s * 23, z - 7], ['barrel', x - s * 7, z - 9.6], ['sacks', x - s * 5.8, z - 11], ['hay', x + s * 25, z - 6], ['notice', x - s * 8, z + 6, 0.2], ['campfire', x - s * 14, z + 12], ['log', x - s * 17, z + 13], ['log', x - s * 11, z + 14], ['rainbarrel', x - s * 22.4, z - 9.4], [id === 'northgate' || id === 'snowline' ? 'pinetree' : 'tree', x - s * 27, z + 14], ['tree', x + s * 6, z - 22]);
  }
  const site = SITES[id]; if (!site) continue;
  for (const [suffix, kind, bx, bz, w, d, door, e] of site.b ?? []) LOTS.push({ id: id + '_' + suffix, poi: id, kind, x: x + bx, z: z + bz, w, d, door, name: '', doorW: 2.2, enter: kind !== 'deco' && kind !== 'church', floors: 1, h: 3.5, color: 0x8a7050, trim: 0x3f3022, roof: 'gable', style: 'cottage', ...e });
  for (const [k, px, pz, rot, k2] of site.p) FARM_PROPS.push([k, x + px, z + pz, rot, k2]);
}
