/** Izvor istine za svijet: X istok, Z jug, Y visina. 1 jedinica = 1 m. */
export const WORLD = { half: 800, playable: 765, seed: 1871, waterY: -1.1 };

export type Dir = 'n' | 's' | 'e' | 'w';
export interface Poi {
  id: string; name: string; x: number; z: number; r: number; desc: string;
  /** Shape of the community: decides map icons and how people live there. */
  kind: 'town' | 'village' | 'farm' | 'inn' | 'wild';
  town?: boolean; hitch: [number, number]; safe: [number, number];
}
/** hitch = privez/povratna točka konja, safe = siguran dolazak (brzo putovanje, oporavak). */
export const POIS: Poi[] = [
  { id: 'last_ember', kind: 'town', name: 'Last Ember', x: 0, z: 40, r: 88, town: true, hitch: [-62, 38], safe: [-66, 42], desc: "The valley's main town. Saloon, store, hotel, gunsmith, sheriff, post office, stable and clinic." },
  { id: 'copper_bend', kind: 'town', name: 'Copper Bend', x: 390, z: -400, r: 78, town: true, hitch: [386, -346], safe: [391, -342], desc: 'A mining town under the thumb of the Gray Lantern Company.' },
  { id: 'willow_crossing', kind: 'farm', name: 'Willow Crossing', x: -480, z: -330, r: 62, town: true, hitch: [-440, -326], safe: [-444, -331], desc: 'A ranch and a bridge over the Black Willow.' },
  { id: 'mercy_station', kind: 'village', name: 'Mercy Station', x: -470, z: 370, r: 62, town: true, hitch: [-424, 356], safe: [-420, 353], desc: 'A small community and a safe refuge.' },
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
];
export const RIVER: Poly = [
  [-440, -830], [-400, -560], [-400, -330], [-360, -150], [-290, 20], [-250, 160], [-243, 240], [-200, 420], [-110, 560], [-85, 680], [-60, 830],
];
/** Mostovi su visinske platforme iznad rijeke. */
export const BRIDGES = [
  { x0: -419, x1: -381, z0: -333, z1: -327, y: 0.35 },
  { x0: -262, x1: -224, z0: 237, z1: 243, y: 0.35 },
];
export const FORD = { x: -97, z: 612, r: 22 };
