import type { PropKind } from './layout';
import { OUT_LANDMARKS } from './outmarks';
import { COUNTY_ROADS } from './streets';

export interface Landmark { id: string; name: string; x: number; z: number; k: PropKind; text: string; more?: [PropKind, number, number, number?][]; /** The thing is already part of the place. */ bare?: true }
/** Places without a service or a story marker, found by riding past them. (x, z) is the thing itself. */
export const LANDMARKS: Landmark[] = [
  { id: 'lm_sisters', name: 'The Five Sisters', x: 306, z: -490, k: 'stones', text: 'Five standing stones, older than any deed in the county. A miner has written on the smallest one: "Do not lean. She does not like it."' },
  { id: 'lm_cairn', name: "Climbers' Cairn", x: -30, z: -1168, k: 'cairn', text: 'Everyone who comes back down adds a stone. Beneath the top one lies a scrap of paper: "Delia North, 41 times. Stopped counting."' },
  { id: 'lm_toll', name: 'Toll House Ruin', x: 34, z: 704, k: 'ruin', text: 'The toll house stood here for two years. The road simply moved six yards east one night, and the toll man never found out who did it.' },
  { id: 'lm_survey', name: "Surveyor's Cairn", x: 652, z: -322, k: 'cairn', text: 'A pile of stones with a brass pin. "Gray Lantern Survey, Station 9." Somebody has scratched out "Gray Lantern" and written "Caleb."' },
  { id: 'lm_stuck', name: 'The Stuck Wagon', x: -520, z: 588, k: 'wagon', text: 'It sank here in the wet spring of a year nobody agrees on. The owner sold it twice, both times in place.' },
  { id: 'lm_whisper', name: 'Whispering Stones', x: -452, z: 884, k: 'stones', text: 'When the wind is in the west, the stones hum one low note. Ranchers say it means rain. It is usually right about that, because it usually rains.' },
  { id: 'lm_rider', name: "Rider's Cross", x: -606, z: -580, k: 'grave', text: '"A good horse, 1838–1861. The rider is well, thank you."' },
  { id: 'lm_mill', name: 'The First Mill', x: 168, z: 1164, k: 'ruin', text: 'The first mill on the river, burned, rebuilt, flooded and finally left alone. A swallow has nested where the wheel used to turn.' },
  { id: 'lm_promise', name: 'The Promise Tree', x: 612, z: 966, k: 'tree', text: 'Ribbons are tied to the lower branches. Each stands for a promise. Some have faded, and a few have been taken off again, neatly, by the people who kept them.' },
  { id: 'lm_bench', name: "Giant's Bench", x: 528, z: -776, k: 'log', text: 'One trunk, flat on top. Loggers from Three Pines eat lunch here. They have carved out twelve seats and argue about the thirteenth.' },
  { id: 'lm_east', name: 'Eastwatch Cairn', x: 966, z: -46, k: 'cairn', text: 'From here the trains look like toys. A tin holds a book for visitors. The last entry says: "Saw smoke. It was only breakfast."' },
  { id: 'lm_canyon', name: 'Canyon Wall House', x: 622, z: 432, k: 'ruin', text: 'Two rooms against the rock. On the wall somebody drew the river as it ran before the canyon road, with a small arrow: "We lived here."' },
  { id: 'lm_car', name: 'The Lost Car', x: 1064, z: 796, k: 'railcar', text: 'Freight car 88. According to the depot it arrived. According to the depot it also left. It has been here for six years.' },
  { id: 'lm_boat', name: 'The Dry Boat', x: -346, z: 1172, k: 'boat', text: 'A river boat, eighty yards from the river. "She will be ready when the water is," says a board. The paint is new.' },
  { id: 'lm_third', name: 'The Third Lantern', x: 100, z: -1214, k: 'lamp', text: 'It burns with a small, steady flame. Two names are carved into the bench below it. One of them is Wren.', more: [['bench', 97.6, -1214, 0]] },
  ...OUT_LANDMARKS,
];
export const LANDMARK_PROPS: [PropKind, number, number, number?][] = LANDMARKS.flatMap((l): [PropKind, number, number, number?][] => [...(l.bare || l.id === 'lm_sisters' || l.id === 'lm_cairn' ? [] : [[l.k, l.x, l.z] as [PropKind, number, number]]), ...(l.more ?? [])]);
/** A lettered signpost near both ends of every county road, on the right-hand verge. */
export const COUNTY_SIGNS: [PropKind, number, number][] = COUNTY_ROADS.flatMap(({ pts }) => [pts, [...pts].reverse()].map((l): [PropKind, number, number] => {
  let left = 46; for (let i = 0; i < l.length - 1; i++) { const [ax, az] = l[i]!, [bx, bz] = l[i + 1]!, d = Math.hypot(bx - ax, bz - az); if (left <= d) { const ux = (bx - ax) / d, uz = (bz - az) / d; return ['signpost', Math.round((ax + ux * left - uz * 6) * 10) / 10, Math.round((az + uz * left + ux * 6) * 10) / 10]; } left -= d; }
  return ['signpost', l[0]![0] + 6, l[0]![1] + 6];
}));
