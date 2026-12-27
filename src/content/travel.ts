import { dist2 } from '../core/math';
import { L } from '../world/layout';

export interface StageStop { poi: string; name: string; x: number; z: number; /** Passengers and horses are set down here. */ out: [number, number] }
const at = (poi: string, name: string, b: string, lx: number, lz: number, ox: number, oz: number): [string, StageStop] => { const [x, z] = L(b, lx, lz); return [poi, { poi, name, x, z, out: L(b, ox, oz) }]; };
/** Stagecoach terminals: one real timetable in every town. */
export const STAGE_STOPS: Record<string, StageStop> = Object.fromEntries([
  at('last_ember', 'Last Ember Stage Office', 'le_depot', -1, -3.9, 0, 9), at('copper_bend', 'Copper Bend Stage Stop', 'cb_board', 3.4, 6.2, 0, 9), at('willow_crossing', 'Willow Crossing Stage Stop', 'wc_inn', 3.4, 6.2, 0, 9),
  at('mercy_station', 'Mercy Station Stage Stop', 'ms_inn', 3.4, 6.2, 0, 9), at('rivermark', 'Rivermark Post and Stage', 'rm_post', 2.8, 2.4, 0, 9), at('juniper', 'Juniper Mail and Stage', 'jr_post', 2.8, 2.4, 0, 9), at('slatewater', 'Slatewater Depot', 'sj_depot', 2.8, 2.6, 0, 9),
]);
export const BOAT_STOPS: Record<string, { poi: string; name: string; out: [number, number] }> = { rivermark: { poi: 'rivermark', name: 'Rivermark Landing', out: [-181, 1150] }, widows_ford: { poi: 'widows_ford', name: "Widow's Ford", out: [-138, 606] } };
/** Straight distance sets the fare and the time; the coach keeps a steady trot. */
export function fare(from: string, to: string, half: boolean): { cents: number; minutes: number; metres: number } {
  const a = STAGE_STOPS[from]!, b = STAGE_STOPS[to]!, d = dist2(a.x, a.z, b.x, b.z), full = Math.max(200, Math.round(d / 400) * 100);
  return { cents: half ? Math.round(full / 2) : full, minutes: Math.round((d * 1.25) / 5.5 / 5) * 5 + 10, metres: d };
}
