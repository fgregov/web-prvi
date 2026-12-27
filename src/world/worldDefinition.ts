/** Izvor istine za svijet: X istok, Z jug, Y visina. 1 jedinica = 1 m. */
import { CREEKS, OUT_BRIDGES, OUT_POIS, RIVER_NORTH, RIVER_SOUTH } from './outlands';
import { COUNTY_ROADS, RAIL, STREETS } from './streets';

export const WORLD = { half: 3200, playable: 3140, seed: 1871, waterY: -1.1 };

export type Dir = 'n' | 's' | 'e' | 'w';
export interface Poi {
  id: string; name: string; x: number; z: number; r: number; desc: string;
  /** Shape of the community: decides map icons and how people live there. */
  kind: 'town' | 'village' | 'farm' | 'inn' | 'wild';
  town?: boolean; hitch: [number, number]; safe: [number, number];
  /** Point whose natural height the levelled ground takes; defaults to the centre. */
  level?: [number, number];
  /** Width of the transition from levelled to natural ground. */
  blend?: number;
}
/** hitch = privez/povratna točka konja, safe = siguran dolazak (brzo putovanje, oporavak). */
export const POIS: Poi[] = [
  { id: 'last_ember', kind: 'town', name: 'Last Ember', x: 0, z: 40, r: 124, blend: 44, town: true, hitch: [-62, 38], safe: [-66, 42], desc: 'The county seat. Ten streets of shops, homes, workshops and offices around old Founders Avenue.' },
  { id: 'copper_bend', kind: 'town', name: 'Copper Bend', x: 390, z: -400, r: 112, blend: 44, town: true, hitch: [386, -346], safe: [391, -342], desc: 'A mining town of timber, iron and red dust. The company built it; the miners live in it.' },
  { id: 'willow_crossing', kind: 'town', name: 'Willow Crossing', x: -505, z: -330, r: 110, level: [-480, -330], blend: 40, town: true, hitch: [-440, -326], safe: [-444, -331], desc: 'A farming town by the Black Willow bridge: hay, horses, orchards and a Saturday market.' },
  { id: 'mercy_station', kind: 'village', name: 'Mercy Station', x: -470, z: 372, r: 94, level: [-470, 370], blend: 40, town: true, hitch: [-424, 356], safe: [-420, 353], desc: 'A community built by the people who live in it. Clinic, kitchen, workshop and an open door.' },
  { id: 'ashfall', kind: 'wild', name: 'Ashfall Canyon', x: 500, z: 300, r: 58, hitch: [470, 268], safe: [464, 264], desc: "Canyons, an abandoned mine and smugglers' trails." },
  { id: 'pineglass', kind: 'wild', name: 'Pineglass Ridge', x: 80, z: -640, r: 50, hitch: [70, -604], safe: [68, -600], desc: 'Pine woods and an overlook above the whole valley.' },
  { id: 'gray_lantern', kind: 'wild', name: 'Gray Lantern Yards', x: 610, z: -80, r: 96, hitch: [532, -84], safe: [526, -78], desc: "The company's fenced labor compound." },
  { id: 'widows_ford', kind: 'wild', name: "Widow's Ford", x: -170, z: 610, r: 48, hitch: [-140, 604], safe: [-138, 612], desc: 'A riverbank where travelers and fishing folk stop to rest.' },
  { id: 'crows_rest', kind: 'wild', name: "Crow's Rest", x: -590, z: 40, r: 52, hitch: [-582, 4], safe: [-580, -2], desc: 'An old cemetery and an abandoned station.' },
  // Added in 1.1. Centres stay at least ~190 m from every other place so that local walking grids do not compete.
  { id: 'halfway', kind: 'inn', name: 'Halfway Inn', x: 236, z: -16, r: 46, town: true, hitch: [231, -13], safe: [226, -5], desc: 'A roadside inn at the county crossroads. Beds, hot food and gossip from every direction.' },
  { id: 'bellweather', kind: 'farm', name: 'Bellweather Farm', x: 318, z: -203, r: 48, town: true, hitch: [298, -199], safe: [294, -193], desc: 'Corn, wheat and cabbages on the road to Copper Bend. The farm stand sells to travelers.' },
  { id: 'sweetwater', kind: 'farm', name: 'Sweetwater Orchard', x: -22, z: 300, r: 48, town: true, hitch: [-54, 293], safe: [-58, 303], desc: 'Apple rows and beehives beside the south road.' },
  { id: 'tanner', kind: 'farm', name: 'Tanner Ranch', x: -12, z: -172, r: 50, town: true, hitch: [-42, -174], safe: [-47, -166], desc: 'A cattle ranch on the road north.' },
  // Added in 1.2: three towns beyond the old valley and nine homesteads along the roads between them.
  { id: 'rivermark', kind: 'town', name: 'Rivermark Landing', x: -95, z: 1150, r: 132, town: true, level: [-186, 1150], blend: 40, hitch: [-8, 1156], safe: [-6, 1146], desc: 'A river port of warehouses, balconies and boardwalks. Everything the county sells passes over its docks.' },
  { id: 'juniper', kind: 'town', name: 'Juniper Reach', x: 55, z: -1120, r: 112, town: true, blend: 48, hitch: [48, -1086], safe: [54, -1070], desc: 'A highland town of log cabins, a sawmill and horse pasture, with the weather always close by.' },
  { id: 'slatewater', kind: 'town', name: 'Slatewater Junction', x: 900, z: 730, r: 130, town: true, blend: 44, hitch: [806, 746], safe: [806, 738], desc: 'Where the rails meet the stage lines. Brick fronts, freight yards and a telegraph that never sleeps.' },
  { id: 'redfern', kind: 'farm', name: 'Redfern Ranch', x: 800, z: -362, r: 40, town: true, hitch: [764, -314], safe: [758, -308], desc: 'Red cattle and long fences on the East Range Road.' },
  { id: 'drycreek', kind: 'farm', name: 'Dry Creek Homestead', x: 1004, z: 120, r: 40, town: true, hitch: [962, 118], safe: [958, 110], desc: 'A stubborn little homestead where the creek runs two months a year.' },
  { id: 'ambrose', kind: 'farm', name: 'Ambrose Farm', x: 56, z: 850, r: 40, town: true, hitch: [18, 842], safe: [14, 834], desc: 'Wheat and corn on the south road, halfway to the river port.' },
  { id: 'larkspur', kind: 'farm', name: 'Larkspur Farm', x: 256, z: 1080, r: 40, town: true, hitch: [252, 1120], safe: [246, 1118], desc: 'Cabbages, sheep and a blue-painted door on the Freight Corridor.' },
  { id: 'ellery', kind: 'farm', name: 'Ellery Farm', x: 520, z: 962, r: 40, town: true, hitch: [530, 1000], safe: [536, 996], desc: 'Two families, one barn and the best corn east of Rivermark.' },
  { id: 'cutbank', kind: 'farm', name: 'Cutbank Ranch', x: -548, z: 720, r: 40, town: true, hitch: [-492, 716], safe: [-486, 706], desc: 'A cattle ranch above the west bank of the Black Willow.' },
  { id: 'calder', kind: 'farm', name: 'Calder Homestead', x: -644, z: -640, r: 40, town: true, hitch: [-604, -640], safe: [-598, -632], desc: 'The last smoke before the high country on the Northwest Trail.' },
  { id: 'highmeadow', kind: 'farm', name: 'Highmeadow Ranch', x: -262, z: -940, r: 40, town: true, hitch: [-268, -984], safe: [-262, -990], desc: 'Sheep country above the river, a day from anywhere.' },
  { id: 'threepines', kind: 'farm', name: 'Three Pines Camp', x: 360, z: -1046, r: 40, town: true, hitch: [336, -1012], safe: [330, -1008], desc: 'A loggers\' camp on the High Timber Road: tents, saws and strong coffee.' },
  // Added in 1.3: the country around the old county
  ...OUT_POIS,
];
export const poiById = (id: string): Poi => {
  const p = POIS.find((q) => q.id === id);
  if (!p) throw new Error('Unknown POI ' + id);
  return p;
};

export type Poly = [number, number][];
export const ROADS: Poly[] = [
  [[-80, 40], [0, 40], [80, 40]],
  [[80, 40], [200, 10], [340, -30], [480, -70], [540, -80], [566, -80]],
  [[200, 10], [250, -120], [310, -260], [380, -325], [390, -345], [390, -455]],
  [[200, 10], [280, 110], [380, 210], [464, 262], [500, 300]],
  [[-80, 40], [-90, -60], [-40, -220], [10, -400], [50, -540], [68, -598], [80, -640]],
  [[-90, -60], [-200, -180], [-320, -300], [-370, -330], [-430, -330], [-480, -330]],
  [[-80, 40], [-130, 130], [-205, 240], [-280, 240], [-360, 320], [-420, 352], [-470, 370]],
  [[-80, 40], [-70, 180], [-60, 380], [-55, 520], [-62, 600], [-95, 612], [-135, 610], [-170, 610]],
  [[-480, -330], [-560, -150], [-582, -5], [-590, 40], [-560, 220], [-520, 366], [-470, 370]],
  [[390, -455], [330, -500], [240, -540], [150, -600], [80, -640]],
  [[390, -345], [480, -230], [528, -120], [540, -80]],
  [[540, -80], [520, 40], [530, 160], [464, 262]],
  ...STREETS.map((q) => q.pts), ...COUNTY_ROADS.map((q) => q.pts),
];
export { RAIL };
export const RIVER: Poly = [
  ...RIVER_NORTH,
  [-470, -1640], [-420, -1420], [-452, -1200], [-462, -1000], [-440, -830], [-400, -560], [-400, -330], [-360, -150], [-290, 20], [-250, 160], [-243, 240], [-200, 420], [-110, 560], [-85, 680], [-60, 830], [-120, 950], [-208, 1050], [-228, 1150], [-222, 1240], [-184, 1340], [-150, 1470], [-172, 1640],
  ...RIVER_SOUTH,
];
export { CREEKS };
/** Raised decks over the river. A dock has no railings and stops over the water. */
export const BRIDGES: { x0: number; z0: number; x1: number; z1: number; y: number; dock?: boolean }[] = [
  { x0: -419, x1: -381, z0: -333, z1: -327, y: 0.35 },
  { x0: -262, x1: -224, z0: 237, z1: 243, y: 0.35 },
  { x0: -477, x1: -431, z0: -943, z1: -937, y: 0.35 },
  { x0: -243, x1: -201, z0: 1237, z1: 1243, y: 0.35 },
  { x0: -221, x1: -203, z0: 1112, z1: 1120, y: 0.35, dock: true },
  { x0: -223, x1: -203, z0: 1146, z1: 1154, y: 0.35, dock: true },
  { x0: -223, x1: -203, z0: 1180, z1: 1188, y: 0.35, dock: true },
  ...OUT_BRIDGES,
];
export const FORD = { x: -97, z: 612, r: 22 };
