/**
 * The country added in 1.3 around the old county: six regions, the places in them and the roads that join them.
 * Everything here lies outside the ground of 1.2 or on its empty edge; no older coordinate or id is touched.
 */
import type { PropKind } from './layout';
import type { Poi } from './worldDefinition';

type Poly = [number, number][];
export type Region = 'hollow' | 'north' | 'longgrass' | 'riverlands' | 'plains' | 'redstone';
export const REGIONS: { id: Region; name: string; desc: string }[] = [
  { id: 'north', name: 'North Timberlands', desc: 'Fir, fog and saws. The camps move on; the stumps stay.' },
  { id: 'hollow', name: 'High Hollow', desc: 'Bare ridges and early frost. People here wave from one mountain to the next.' },
  { id: 'longgrass', name: 'Longgrass Basin', desc: 'Grass to the stirrups and sky down to the ground.' },
  { id: 'riverlands', name: 'Ravenwash Riverlands', desc: 'The river takes its time here, and so does everyone who lives beside it.' },
  { id: 'plains', name: 'Slatewater Plains', desc: 'Wheat, rails and a wind that knows your name by evening.' },
  { id: 'redstone', name: 'Redstone Escarpment', desc: 'Red walls, old mines and echoes with better manners than their owners.' },
];
/** How a place is laid out: `stead` has a house, a barn and a pen; `lodge` rooms, a stable and a yard; the rest are drawn by hand. */
export interface Outpost { id: string; region: Region; form: 'stead' | 'lodge' | 'wild'; side?: 1 | -1; crop?: 'corn' | 'wheat' | 'cabbage'; pen?: 'cow' | 'sheep' | 'hen'; color?: number; roof?: 'gable' | 'hip'; style?: 'log' | 'cottage' | 'dock' | 'shopfront'; sign?: string }
type Row = [id: string, region: Region, form: Outpost['form'], name: string, x: number, z: number, r: number, safe: [number, number], desc: string, extra?: Omit<Outpost, 'id' | 'region' | 'form'>];
const ROWS: Row[] = [
  // North Timberlands
  ['blackfir', 'north', 'wild', 'Black Fir Camp', 126, -1752, 44, [92, -1730], 'Thirty stumps, four tents and the longest crosscut saw in the county.'],
  ['lindqvist', 'north', 'stead', 'Lindqvist Clearing', -62, -2166, 42, [-20, -2136], 'A farm cut out of the forest one tree at a time.', { side: -1, crop: 'cabbage', pen: 'sheep', color: 0x7f5a3a, roof: 'gable', style: 'log' }],
  ['mosswater', 'north', 'wild', 'Mosswater Cabin', -872, -1950, 40, [-862, -1912], 'Nobody has lived here for years. Somebody still sweeps the step.'],
  ['highsaw', 'north', 'wild', 'High Saw Camp', 812, -1910, 44, [780, -1874], 'Loggers on the steep side. They tie themselves to the trees and then to each other.'],
  ['northgate', 'north', 'lodge', 'Northgate Trading Post', 428, -2420, 48, [386, -2384], 'The last shelves before the map runs out. Beds, coffee, nails, rumors.', { side: 1, color: 0x6a4e34, roof: 'gable', style: 'log', sign: 'NORTHGATE' }],
  ['ravenledge', 'north', 'wild', 'Raven Ledge', 962, -2660, 40, [926, -2622], 'A rock shelf above the forest. The ravens were here first and say so.'],
  ['longburn', 'north', 'wild', 'The Long Burn', -900, -2704, 52, [-918, -2656], 'A mile of black trunks with fireweed growing between them.'],
  // High Hollow
  ['snowline', 'hollow', 'lodge', 'Snowline Lodge', -1990, -1722, 48, [-1944, -1686], 'A stone hearth at the edge of the frost. The stew never leaves the fire.', { side: -1, color: 0x74583e, roof: 'gable', style: 'log', sign: 'SNOWLINE LODGE' }],
  ['coldspring', 'hollow', 'wild', 'Cold Spring', -2350, -2058, 42, [-2320, -2022], 'The spring is warm. The man who named it had a sense of humor.'],
  ['lastlamp', 'hollow', 'wild', 'Last Lamp Hut', -2664, -2566, 42, [-2632, -2532], 'The highest roof in the county. A lamp burns in the window when the pass is open.'],
  ['eagleseat', 'hollow', 'wild', "Eagle's Seat", -1756, -2372, 38, [-1782, -2334], 'A bare summit with a view of two countries, one of them this one.'],
  ['silverthread', 'hollow', 'wild', 'Silverthread Mine', -2784, -1660, 44, [-2742, -1640], 'Three men found a thread of silver here and argued about it for nine years.'],
  // Longgrass Basin
  ['tinker', 'longgrass', 'wild', "Tinkers' Halt", -1112, -300, 40, [-1080, -272], 'Painted wagons, a kettle and a man who will mend anything except his ways.'],
  ['halfmoon', 'longgrass', 'lodge', 'Halfmoon Stage Inn', -1704, -206, 48, [-1662, -172], 'The stage changes horses here. Passengers change their minds.', { side: 1, color: 0xa8875a, roof: 'gable', style: 'cottage', sign: 'HALFMOON INN' }],
  ['wheeler', 'longgrass', 'stead', 'Wheeler Ranch', -2204, -496, 42, [-2162, -462], 'Two hundred head and one very patient dog.', { side: 1, pen: 'cow', color: 0x8a6a4a, roof: 'gable' }],
  ['applegate', 'longgrass', 'stead', 'Applegate Farm', -2004, 402, 42, [-1962, 378], 'Everything here is planted in straight lines except the family.', { side: -1, crop: 'corn', pen: 'hen', color: 0xc9bfa0, roof: 'hip' }],
  ['windrow', 'longgrass', 'stead', 'Windrow Farm', -2606, 156, 42, [-2562, 178], 'Hay to the horizon, turned twice and prayed over once.', { side: 1, crop: 'wheat', pen: 'sheep', color: 0xb9a176, roof: 'gable' }],
  ['oldfort', 'longgrass', 'wild', 'Fort Marrow', -2540, 1226, 50, [-2578, 1196], 'A fort that never fired a shot and fell down out of boredom.'],
  ['bonemeadow', 'longgrass', 'wild', 'Bone Meadow', -2066, 1704, 44, [-2062, 1662], 'Old bones, very white, very large. The grass grows best here.'],
  // Ravenwash Riverlands
  ['reedhaven', 'riverlands', 'lodge', 'Reedhaven', 154, 1904, 48, [112, 1872], 'A fishing hamlet on dry legs. Beds upstairs, eels downstairs.', { side: -1, color: 0x7f97a0, roof: 'hip', style: 'dock', sign: 'REEDHAVEN HOUSE' }],
  ['carrow', 'riverlands', 'stead', 'Carrow Farm', 836, 1748, 42, [800, 1788], 'Good black soil, borrowed from the river and returned every spring.', { side: 1, crop: 'cabbage', pen: 'cow', color: 0x93775a, roof: 'hip' }],
  ['marshlight', 'riverlands', 'wild', 'Marshlight', 566, 2112, 42, [542, 2082], 'Lights over the water on warm nights. The lamp on the post is ours. The others are not.'],
  ['oldferry', 'riverlands', 'wild', 'The Old Ferry', -372, 2470, 42, [-400, 2424], 'The bridge put the ferry out of work. The ferryman still comes in every morning.'],
  ['saltlick', 'riverlands', 'wild', 'Salt Lick Camp', 1006, 2606, 42, [962, 2562], "A hunters' camp by an old salt lick. Everyone here speaks quietly, even to each other."],
  ['countyline', 'riverlands', 'wild', 'The County Line', 246, 2892, 40, [204, 2866], 'A stone, a gate without a fence, and a notice nobody has replaced since 1871.'],
  // Slatewater Plains
  ['relay9', 'plains', 'lodge', 'Relay Station Nine', 1806, 606, 48, [1762, 648], 'There were never eight others. The man who painted the sign liked the number.', { side: 1, color: 0x9a7a5e, roof: 'gable', style: 'shopfront', sign: 'RELAY STATION' }],
  ['harlan', 'plains', 'stead', 'Harlan Wheat Farm', 2252, 408, 42, [2222, 452], 'Wheat, more wheat, and a daughter who wants to see the ocean.', { side: -1, crop: 'wheat', pen: 'hen', color: 0xd8d0b8, roof: 'gable' }],
  ['siding', 'plains', 'wild', 'Prairie Siding', 2516, 772, 44, [2484, 762], 'A platform, a water tank and one freight car that is always about to leave.'],
  ['mesquite', 'plains', 'stead', 'Mesquite Ranch', 1992, 1236, 42, [1950, 1270], 'Longhorns, thorn bushes and hands with matching scratches.', { side: 1, pen: 'cow', color: 0x8c6a48, roof: 'gable' }],
  ['brokenwheel', 'plains', 'wild', 'Broken Wheel', 2696, 1346, 42, [2662, 1332], 'Four wagons went south in 1866 and stopped here. The letters did not.'],
  ['chapel', 'plains', 'wild', 'Plains Chapel', 2374, 1806, 42, [2402, 1772], 'A white chapel in the middle of nothing, full every Sunday.'],
  // Redstone Escarpment
  ['redgate', 'redstone', 'lodge', 'Red Gate Post', 1786, -516, 48, [1782, -466], 'Two red pillars, a store between them and shade until noon.', { side: -1, color: 0xa86f4e, roof: 'hip', style: 'shopfront', sign: 'RED GATE' }],
  ['sunfall', 'redstone', 'stead', 'Sunfall Ranch', 2066, -72, 42, [2032, -34], 'Goats, dust and the best evenings in the county.', { side: 1, pen: 'sheep', color: 0xc48a5a, roof: 'hip' }],
  ['coppertooth', 'redstone', 'wild', 'Coppertooth Mine', 2306, -908, 46, [2264, -896], 'The company left the headframe because it would not come down.'],
  ['windowrock', 'redstone', 'wild', 'Window Rock', 2626, -424, 44, [2592, -410], 'A hole in a wall of stone. In June the sun sets inside it.'],
  ['echo', 'redstone', 'wild', 'Echo Camp', 1928, -1412, 42, [1896, -1384], 'Prospectors who talk to the canyon because it answers.'],
  ['skybench', 'redstone', 'wild', 'Sky Bench', 2706, -1642, 40, [2664, -1604], 'The far edge of the escarpment. Sit down before you look.'],
];
const LODGES = new Set(ROWS.filter((r) => r[2] === 'lodge').map((r) => r[0])), LOGIC: Record<Outpost['form'], Poi['kind']> = { stead: 'farm', lodge: 'inn', wild: 'wild' };
const PEOPLED = new Set(['blackfir', 'highsaw', 'tinker', 'saltlick', 'echo', 'siding', 'lastlamp', 'oldferry']);
export const OUT_POIS: Poi[] = ROWS.map(([id, , form, name, x, z, r, safe, desc]): Poi => ({ id, kind: LOGIC[form], name, x, z, r, blend: 46, ...(form !== 'wild' || PEOPLED.has(id) ? { town: true } : {}), hitch: [safe[0] + 5, safe[1] - 4], safe, desc }));
export const OUTPOSTS: Outpost[] = ROWS.map(([id, region, form, , , , , , , e]) => ({ id, region, form, ...e }));
export const isLodge = (id: string) => LODGES.has(id);

/** New roads. Every end or shared corner uses the exact coordinate of the road it meets. */
export const OUT_ROADS: { name: string; pts: Poly }[] = [
  { name: 'Timberline Road', pts: [[0, -1170], [-12, -1260], [30, -1420], [60, -1600], [90, -1730], [70, -1900], [40, -2040], [-18, -2134]] },
  { name: 'Northgate Road', pts: [[40, -2040], [150, -2240], [270, -2330], [384, -2382], [640, -2440], [860, -2540], [926, -2620]] },
  { name: 'High Saw Road', pts: [[90, -1730], [320, -1800], [600, -1850], [780, -1872], [1080, -1800], [1480, -1580], [1700, -1470], [1894, -1382]] },
  { name: 'Saddleback Road', pts: [[500, -840], [720, -960], [900, -1200], [880, -1520], [780, -1872]] },
  { name: 'Hollow Road', pts: [[-550, -860], [-760, -920], [-1050, -1050], [-1350, -1260], [-1650, -1480], [-1942, -1684], [-2030, -1696], [-2064, -1764], [-2140, -1860], [-2318, -2020], [-2480, -2280], [-2630, -2530]] },
  { name: 'Silverthread Trail', pts: [[-1942, -1684], [-2140, -1610], [-2440, -1650], [-2740, -1638]] },
  { name: 'Ridge Trail', pts: [[-1942, -1684], [-1880, -1940], [-1780, -2332], [-1400, -2250], [-1100, -2060], [-860, -1910]] },
  { name: 'Log Bridge Road', pts: [[-860, -1910], [-720, -1950], [-580, -1950], [-500, -1950], [-300, -2030], [-18, -2134]] },
  { name: 'Burn Trail', pts: [[-860, -1910], [-960, -2280], [-916, -2654]] },
  { name: 'Longgrass Road', pts: [[-600, -330], [-780, -330], [-1078, -270], [-1380, -210], [-1660, -170], [-1860, -260], [-2160, -460]] },
  { name: 'Basin Road', pts: [[-1660, -170], [-1780, 80], [-1960, 376], [-2250, 290], [-2560, 180], [-2620, 480], [-2620, 760], [-2620, 840], [-2580, 1194]] },
  { name: 'Wheeler Cutoff', pts: [[-2160, -460], [-2400, -200], [-2560, 180]] },
  { name: 'Marrow Trail', pts: [[-2580, 1194], [-2360, 1480], [-2060, 1660], [-1700, 2070], [-1200, 2220], [-800, 2310], [-400, 2422]] },
  { name: 'Lower Ferry Road', pts: [[-400, 2422], [-300, 2440], [-140, 2440], [60, 2470]] },
  { name: 'Westbank Low Road', pts: [[-262, 1240], [-340, 1400], [-360, 1640], [-420, 1860], [-420, 2050], [-420, 2110], [-400, 2422]] },
  { name: 'Riverlands Road', pts: [[0, 1200], [30, 1320], [20, 1480], [60, 1680], [110, 1870], [150, 2090], [90, 2300], [60, 2470], [60, 2610], [60, 2670], [120, 2790], [202, 2864]] },
  { name: 'Marsh Road', pts: [[150, 2090], [350, 2100], [540, 2080], [690, 1920], [798, 1790], [882, 1786], [990, 1690], [1350, 1560], [1700, 1390], [1948, 1272]] },
  { name: 'Salt Trail', pts: [[540, 2080], [532, 2130], [600, 2186], [760, 2320], [960, 2560]] },
  { name: 'Plains Road', pts: [[1000, 740], [1120, 700], [1400, 660], [1760, 650], [2000, 560], [2220, 454], [2420, 600], [2482, 760], [2600, 1060], [2660, 1330], [2560, 1600], [2404, 1770], [2160, 1560], [1948, 1272], [1840, 980], [1760, 650]] },
  { name: 'Redstone Road', pts: [[890, -180], [1100, -250], [1400, -340], [1780, -464], [2100, -430], [2420, -400], [2590, -408]] },
  { name: 'Sunfall Road', pts: [[1760, 650], [1840, 340], [1960, 110], [2030, -32], [1960, -240], [1780, -464]] },
  { name: 'Coppertooth Road', pts: [[1780, -464], [2080, -660], [2262, -894], [2100, -1120], [1894, -1382]] },
  { name: 'Sky Bench Trail', pts: [[2262, -894], [2460, -1200], [2662, -1602]] },
];
/** The river above and below the old county. The first two and last two points repeat the old ends. */
export const RIVER_NORTH: Poly = [[-600, -3260], [-560, -2920], [-560, -2600], [-600, -2300], [-540, -2060], [-540, -1840]];
export const RIVER_SOUTH: Poly = [[-130, 1860], [-250, 2060], [-220, 2300], [-220, 2540], [-280, 2760], [-240, 3000], [-300, 3260]];
/** Smaller water: `w` divides the width of the big river. */
export const CREEKS: { name: string; w: number; pts: Poly }[] = [
  { name: 'Longgrass Creek', w: 2, pts: [[-3260, 900], [-2960, 800], [-2560, 800], [-2200, 900], [-1960, 1140], [-1700, 1560], [-1240, 1900], [-780, 2080], [-420, 2080], [-242, 2090]] },
  { name: 'Heron Fork', w: 1.6, pts: [[1080, 3260], [900, 2960], [700, 2760], [420, 2640], [-160, 2640], [-258, 2660]] },
];
export const OUT_BRIDGES = [
  { x0: -561, x1: -519, z0: -1953, z1: -1947, y: 0.35 }, { x0: -241, x1: -199, z0: 2437, z1: 2443, y: 0.35 },
  { x0: -2623, x1: -2617, z0: 786, z1: 814, y: 0.35 }, { x0: -423, x1: -417, z0: 2066, z1: 2094, y: 0.35 }, { x0: 57, x1: 63, z0: 2624, z1: 2656, y: 0.35 },
];

/* ── What stands at the places without a farmyard: buildings [kind, x, z, w, d, door, options] and things, all from the centre of the place ── */
type B = [suffix: string, kind: 'deco' | 'home' | 'church' | 'mine' | 'shed' | 'office', x: number, z: number, w: number, d: number, door: 'n' | 's' | 'e' | 'w', o: { name?: string; color?: number; trim?: number; roof?: 'gable' | 'hip' | 'front'; h?: number; enter?: boolean; style?: 'log' | 'cottage' | 'workshop'; story?: string; sign?: string; home?: boolean; doorW?: number }];
type P = [PropKind, number, number, number?, number?];
export const SITES: Record<string, { b?: B[]; p: P[] }> = {
  blackfir: { b: [['cook', 'home', 4, -14, 11, 8, 's', { name: 'Black Fir Cookhouse', color: 0x6a4e34, trim: 0x3f3022, roof: 'gable', style: 'log' }]], p: [['tent', 18, -4], ['tent', 22, 6], ['tent', 16, 14], ['campfire', 8, 4], ['log', 5, 6], ['log', 11, 7], ['logpile', -28, -8], ['logpile', -24, -14], ['logpile', -14, 6], ['firewood', 12, -9], ['bench', -4, -9], ['wagon', -14, -8, 1.2], ['cart', 0, 16, 0.4], ['trough', -8, -3], ['lamp', 11, -8], ['signpost', -26, 22], ['barrel', 10.8, -11.8], ['sacks', -2.6, -8.6], ['scaffold', -26, 10]] },
  highsaw: { b: [['cook', 'home', -4, -14, 11, 8, 's', { name: 'High Saw Cookhouse', color: 0x5f4a36, trim: 0xb08a5a, roof: 'gable', style: 'log' }]], p: [['tent', 14, -8], ['tent', 18, 2], ['tent', 12, 12], ['campfire', 3, 5], ['log', 0, 7], ['log', 6, 8], ['logpile', -14, 4], ['logpile', -12, 12], ['firewood', 5, -10], ['tower', 22, -18], ['wagon', -18, -6, 0.3], ['bench', -12, -9], ['trough', -8, 0], ['lamp', 3, -8], ['well', 8, -18], ['sacks', -10, -9]] },
  mosswater: { b: [['cabin', 'home', 8, -14, 10, 8, 's', { name: 'Mosswater Cabin', color: 0x6d6a52, trim: 0x3f3022, roof: 'gable', style: 'log' }]], p: [['spring', -14, 6, 0, 1.2], ['firewood', 15, -12], ['well', 13, 2], ['bench', -5, -4.6], ['boat', -9, 12, 0.6], ['garden', 14, -14, 0, 1], ['rainbarrel', 7.8, -5], ['tree', -10, -12], ['pinetree', 18, -20], ['pinetree', -18, -8], ['stones', -20, 18]] },
  ravenledge: { p: [['cairn', 6, -4], ['bench', 2, 2, 2.4], ['campfire', -6, -2], ['log', -9, -1], ['signpost', -22, 24], ['pinetree', 14, 8], ['snag', 12, -10], ['stones', 20, -14], ['notice', -14, 16, 2.4]] },
  longburn: { b: [['hut', 'deco', 14, -14, 8, 6, 's', { color: 0x2f2a26, trim: 0x1c1815, roof: 'gable', style: 'log' }]], p: [...([[-20, -20], [-12, -28], [-4, -14], [4, -30], [-26, -6], [-14, 2], [22, 4], [28, -10], [10, 6], [-6, 14], [18, 20], [-28, 14], [32, -26], [2, 26], [-34, -18], [24, -30], [-18, 26], [38, 8]] as const).map(([x, z], i): P => ['snag', x, z, i * 1.3, 0.8 + ((i * 7) % 5) / 9]), ['notice', -14, 40, 2.6], ['cairn', 4, -4], ['wagon', -8, -8, 0.7], ['log', 8, -4], ['log', -16, -10]] },
  coldspring: { p: [['spring', 0, 0, 0, 2.2], ['spring', 11, -8, 1, 1.2], ['spring', -9, -10, 2, 0.9], ['bench', 0, 8, Math.PI], ['bench', -8, 5, 2.4], ['tent', 16, 8], ['campfire', 11, 7], ['log', 9, 9], ['cairn', -14, 0], ['laundry', 18, -2], ['stones', -20, -16], ['signpost', 22, 24], ['hitch', 27, 13]] },
  lastlamp: { b: [['hut', 'home', 4, -10, 10, 8, 's', { name: 'Last Lamp Hut', color: 0x74583e, trim: 0xe6d6b2, roof: 'gable', style: 'log' }]], p: [['lamp', -2.4, -4.4], ['lamp', 12, -4], ['firewood', 11.6, -9], ['firewood', 11.6, -12], ['bench', 7.6, -4.6], ['cairn', -10, 4], ['well', -8, -12], ['trough', 14, 6], ['hitch', 18, 14], ['signpost', 24, 26], ['tower', -16, -14], ['cratestack', -3.6, -12], ['sacks', 0, -4.4]] },
  eagleseat: { p: [['cairn', 0, 0, 0, 1.5], ['cairn', 6, 5], ['bench', 0, 5, Math.PI], ['bench', -5, 1, 1.57], ['stones', 12, -10], ['notice', -14, 22, 2.4], ['campfire', 9, 11], ['log', 7, 13]] },
  silverthread: { b: [['shaft', 'mine', 8, -16, 7, 16, 's', { name: 'Silverthread Shaft', color: 0x5f5648, trim: 0x3f342a, roof: 'gable', h: 4 }], ['office', 'shed', -12, -8, 9, 7, 's', { name: 'Claim Office', sign: 'CLAIMS', color: 0x7d6a55, roof: 'gable', doorW: 2.2 }]], p: [['headframe', 20, 0], ['cart', 8, -2, 0.2], ['cart', 4, 2, 1.4], ['cratestack', -4, -10], ['barrel', 1.4, -7], ['lamp', 2.6, -6.6], ['log', 14, 4], ['notice', -6, -1.6], ['wagon', -16, 4, 0.5], ['firewood', -18.6, -8], ['signpost', 34, 14], ['stones', -26, -18]] },
  tinker: { p: [['wagon', 6, -6, 0.6], ['wagon', -6, -8, 2.2], ['wagon', 14, 4, 1.9], ['tent', -12, 0], ['tent', 6, 10], ['campfire', 2, 1], ['log', -1, 3], ['log', 5, 4], ['laundry', -8, -14], ['stand', 14, 14, 0.8], ['anvil', -4, 6], ['trough', 18, -4], ['hay', 20, -6], ['barrel', 9, -8], ['sacks', -9, -5], ['firewood', -14, 6], ['bench', -3, 9, 3.1], ['signpost', 26, 22], ['hitch', 22, 16]] },
  oldfort: { b: [['store', 'shed', 12, -12, 9, 7, 'w', { name: 'Powder House', color: 0x8b8276, trim: 0x3f342a, roof: 'gable', doorW: 2.2 }]], p: [['ruin', -14, -14], ['ruin', 14, 12, 1.6], ['ruin', -16, 10, 0.8], ['ruin', 0, -20, 2.4], ['tower', -20, -20], ['tower', 22, 18], ['stones', 0, 0], ['well', 4, 6], ['cart', -6, 4, 0.8], ['log', 2, -8], ['notice', -10, 24, 0.4], ['grave', 24, -20], ['grave', 28, -20], ['campfire', 4, 16], ['log', 7, 17]] },
  bonemeadow: { p: [['bones', 0, 0, 0.4, 1.4], ['bones', 14, 8, 2, 1], ['bones', -12, 12, 4, 1.1], ['bones', 6, 22, 1.1, 0.9], ['cairn', 4, -8], ['tent', -14, -8], ['campfire', -8, -10], ['log', -10, -12], ['cratestack', -18, -4], ['notice', 2, -22], ['tree', 22, -10], ['cart', -20, -10, 0.7]] },
  marshlight: { b: [['hut', 'deco', 14, -10, 8, 7, 'w', { color: 0x6f8a86, trim: 0x2f4650, roof: 'gable', story: 'Reed cutter, back at dusk' }]], p: [['lamp', 0, -6], ['lamp', -12, 6], ['lamp', 12, 8], ['spring', 0, 4, 0, 1.8], ['spring', -14, -6, 1, 1.4], ['spring', 10, 16, 2, 1.6], ['boat', -5, 9, 0.8], ['boat', 7, 2, 2.2], ['bench', 5, -8], ['snag', -20, 10], ['snag', 22, 14, 2, 0.8], ['signpost', -21, -21], ['barrel', 9, -6]] },
  oldferry: { b: [['house', 'home', -2, -14, 10, 8, 's', { name: "Ferryman's House", color: 0x7f97a0, trim: 0xe8e0c8, roof: 'hip' }]], p: [['boat', 14, 2, 1.4, 1.5], ['boat', 18, 12, 1.2], ['crane', 20, -6], ['bollard', 24, 2], ['bollard', 24, 8], ['bench', 12, -6, 1.57], ['lamp', 5, -8], ['cratestack', 12, -14], ['barrel', 4.4, -8.6], ['laundry', -14, -18], ['well', -14, -6], ['notice', 6, 6], ['firewood', -9.6, -14], ['signpost', -20, -34]] },
  saltlick: { p: [['tent', -8, -8], ['tent', 0, -12], ['tent', 10, -8], ['campfire', 0, 0], ['log', -3, 2], ['log', 4, 2], ['stones', 18, 12], ['trough', -16, -2], ['hitch', -18, -10], ['wagon', 16, -12, 0.4], ['cratestack', 6, -14], ['firewood', -12, 4], ['laundry', 12, 6], ['bench', -6, -3, 0.6], ['tree', -20, 12], ['barrel', 3, -8], ['signpost', -34, -34]] },
  countyline: { b: [['toll', 'shed', 12, -10, 8, 7, 'w', { name: 'Old Toll Office', color: 0x8d8272, trim: 0x3f342a, roof: 'gable', sign: 'TOLL', doorW: 2.2 }]], p: [['stones', 0, 0], ['cairn', -8, 6, 0, 1.4], ['notice', 2, -10, 5], ['hitch', 4, 8], ['bench', 5, -14, -1.57], ['lamp', 6, -5], ['ruin', -16, -12], ['signpost', -30, -22]] },
  siding: { b: [['shed', 'shed', -4, -12, 10, 8, 's', { name: 'Siding Office', sign: 'PRAIRIE SIDING', color: 0xa87a5a, trim: 0x2f3438, roof: 'gable' }]], p: [['railcar', 14, 31.5, Math.PI / 2], ['railcar', 22, 31.7, Math.PI / 2], ['watertank', 0, 22], ['cratestack', 10, 24], ['cratestack', 14, 22, 0.8], ['barrel', 6, 22], ['crane', 18, 22], ['bench', -4, -5.6], ['lamp', 3, -5], ['lamp', 12, 26], ['wagon', 16, -6, 0.6], ['trough', -14, -4], ['hitch', -14, 0], ['sacks', 2.4, -6], ['well', -16, -14], ['tent', 16, -16], ['notice', -10, -5.8]] },
  brokenwheel: { p: [['wagon', 0, 0, 0.4], ['wagon', 10, -8, 1.8], ['wagon', -12, -10, 2.7], ['wagon', 8, 12, 0.9], ['grave', -4, 14], ['grave', 0, 15], ['grave', 4, 16], ['cairn', 0, 20], ['log', -8, 2], ['cratestack', 4, -4], ['bones', 18, 4, 0.8, 0.7], ['campfire', -5, -4], ['sacks', 2.4, 3], ['notice', -20, 6, 1.6], ['tree', 20, -16]] },
  chapel: { b: [['church', 'church', 0, -14, 9, 13, 's', { name: 'Plains Chapel', enter: false, color: 0xe6dfcc, trim: 0x4c4439, roof: 'gable', h: 4.6 }], ['manse', 'home', -18, -8, 10, 8, 's', { name: "Preacher's House", color: 0xd8d0b8, trim: 0x5c6d5a, roof: 'gable' }]], p: [['bench', -6, -5], ['bench', 6, -5], ['bench', 6, 2, Math.PI], ['bench', -4, 2, Math.PI], ['tree', 14, -4], ['tree', -10, 10], ['grave', 16, -16], ['grave', 20, -16], ['grave', 16, -22], ['grave', 20, -22], ['well', -8, 4], ['hitch', 14, 12], ['lamp', 3.4, -5.6], ['garden', -28, -16, 0, 1], ['planter', -3, -6], ['notice', 8, 8, 3.1], ['outhouse', -28, -4]] },
  coppertooth: { b: [['shaft', 'mine', -10, -18, 7, 16, 's', { name: 'Coppertooth Shaft', color: 0x6a4a3a, trim: 0x33302c, roof: 'gable', h: 4 }], ['bunk', 'deco', 14, -16, 13, 8, 's', { color: 0x5f5a52, trim: 0x33302c, roof: 'gable', story: 'Bunkhouse, boards over the door' }]], p: [['headframe', 4, -2], ['headframe', 26, 10], ['cart', -8, -4, 0.2], ['cart', -12, 2, 1.2], ['cart', 2, 8, 2], ['cratestack', 20, -8], ['barrel', 8, -10], ['logpile', -22, -6], ['notice', -24, 14, 1.4], ['ruin', 22, 24], ['lamp', -4.4, -9], ['log', 10, 6], ['snag', 30, -10]] },
  windowrock: { p: [['arch', 9, -5, 1.25, 1.6], ['stones', -14, -12], ['bench', -4, 14, 2.8], ['cairn', -10, 8], ['campfire', -14, 16], ['log', -16, 14], ['notice', -24, 10, 1.7], ['tent', -20, 20]] },
  echo: { p: [['tent', 6, -8], ['tent', 14, -2], ['tent', -4, -12], ['campfire', 4, 2], ['log', 1, 4], ['log', 7, 5], ['cart', 14, 8, 0.8], ['cratestack', -10, -8], ['barrel', 10, -8], ['trough', -14, 2], ['hitch', -16, 8], ['firewood', -8, 2], ['scaffold', 18, -14], ['anvil', -2, -4], ['bench', -6, 8, 2.6], ['lamp', 0, -8], ['well', -14, -14], ['signpost', -30, 24]] },
  skybench: { p: [['bench', 0, 0, 2.3], ['bench', 3, -3, 2.3], ['cairn', 8, 6], ['stones', 14, -8], ['notice', -14, 14, 2.3], ['campfire', -6, 6], ['log', -8, 4], ['arch', 22, 14, 1.2, 0.6]] },
};

/* ── Shape of the land ── */
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export type Mix = Record<Region, number>;
const ZERO: Mix = { hollow: 0, north: 0, longgrass: 0, riverlands: 0, plains: 0, redstone: 0 }, out: Mix = { ...ZERO };
/** Share of every region at a point (0 to 1 each, 0 everywhere inside the old county). The result object is reused. */
export function regionMix(x: number, z: number): Mix {
  Object.assign(out, ZERO); if (Math.max(Math.abs(x), Math.abs(z)) < 1440) return out;
  const w = Math.sin(z / 230) * 60 + Math.sin(x / 310 + 1) * 50, W = step(1460, 1760, -x + w), E = step(1460, 1760, x + w), N = step(1460, 1760, -z + w), S = step(1460, 1760, z + w);
  const up = step(-950, -1250, z + w), low = step(240, 60, z + w * 0.6), far = step(1500, 1800, x + w * 0.5);
  out.hollow = W * up; out.longgrass = W * (1 - up);
  out.north = N * (1 - W) * (1 - far); out.redstone = Math.max(E * low, N * far); out.plains = E * (1 - low) * (1 - S * (1 - far)); out.riverlands = S * (1 - W) * (1 - far);
  return out;
}
const NAMES = Object.fromEntries(REGIONS.map((r) => [r.id, r.name])) as Record<Region, string>;
export function regionId(x: number, z: number): Region | undefined { const m = regionMix(x, z); let best: Region | undefined, v = 0.45; for (const k of Object.keys(ZERO) as Region[]) if (m[k] > v) { v = m[k]; best = k; } return best; }
export function regionName(x: number, z: number): string | undefined { const r = regionId(x, z); return r && NAMES[r]; }
