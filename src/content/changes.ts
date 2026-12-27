import type { GameState } from '../state';
import type { PropKind } from '../world/layout';

export interface ChangeProp { k: PropKind; x: number; z: number; rot?: number; s?: number; if: (s: GameState) => boolean }
const f = (id: string) => (s: GameState) => !!s.world.flags[id], camp = (...e: string[]) => (s: GameState) => s.campaign.campaignCompleted && e.includes(s.campaign.endingId), end = (e: string) => (s: GameState) => s.expansion.endingId === e;
const set = (cond: ChangeProp['if'], ...l: [PropKind, number, number, number?][]): ChangeProp[] => l.map(([k, x, z, rot]) => ({ k, x, z, ...(rot ? { rot } : {}), if: cond }));
/** Things that appear in the world because of what the player did. They are placed beside paths and never block one. */
export const CHANGES: ChangeProp[] = [
  // The company yards after the first campaign
  ...set(camp('zora', 'vlastiti_put'), ['bench', 598, -66, 0], ['garden', 588, -98], ['laundry', 606, -104], ['notice', 566, -72, -1.57], ['stand', 584, -64, 0]),
  ...set(camp('zakon'), ['notice', 566, -72, -1.57], ['cratestack', 596, -64], ['cratestack', 600, -64]),
  ...set(camp('bez_mira'), ['notice', 566, -72, -1.57], ['cratestack', 596, -64], ['wagon', 590, -96, 0.4], ['barrel', 599, -66]),
  // Side stories
  ...set(f('porch_fixed'), ['planter', -42.4, -39.4], ['bench', -36.8, -39.6, 0]), ...set(f('garden_bench'), ['garden', -447, 362.4], ['bench', -451.4, 362.2, 0], ['planter', -453.6, 362.4]), ...set(f('garden_beans'), ['garden', -447, 362.4], ['rainbarrel', -452, 362.6], ['scarecrow', -447, 366.4]),
  ...set(f('lamp_a'), ['lamp', 5, -1177]), ...set(f('lamp_b'), ['lamp', 59, -1197]), ...set(f('stone_named'), ['planter', -593.5, 71.8]), ...set(f('fair_scale'), ['notice', 380, -434, 1.57]), ...set(f('courier_out'), ['notice', -1.6, 3.4]),
  // The accord
  ...set(f('m17_wagon'), ['wagon', 89, -5.4, 0]), ...set(f('m17_wagon2'), ['wagon', 964.6, 116, 0]), ...set(f('m17_wagon3'), ['wagon', 826, 744.8, 1.57]), ...set(f('mercy_meetings'), ['bench', -478, 360.4, 0], ['notice', -480.4, 360.4]),
  ...set(f('support_markets'), ['stand', 416, -389, 0], ['stand', -474, -386.6, 0], ['stand', 72, -1126, 0]), ...set(f('support_records'), ['notice', 24, 65, 0], ['bench', 27, 65, 0], ['notice', -84, 1144.6, 0]), ...set(f('support_roads'), ['bench', 14, 744, 1.57], ['lamp', 14, 747], ['bench', 590, -300, 0], ['lamp', 593, -300], ['trough', 520, 1016, 0]),
  ...set(end('fairer'), ['stand', 44, -14, 0], ['stand', 875, 747.4, 0], ['sacks', 877.6, 747.4], ['notice', 824, 746, 0]),
  ...set(end('accord'), ['bench', 874.4, 747.6, 0], ['bench', 877.8, 747.6, 0], ['notice', 876.1, 749, 0], ['bench', -113.4, 1158, 0], ['notice', -115.4, 1158.2, 0]),
  ...set(end('costly'), ['cratestack', 825.4, 750], ['cratestack', 825.4, 753.4], ['notice', 877, 638.6, 0], ['lamp', 890, 640.6], ['bench', 893, 639.8, 0]),
  ...set(end('long_road'), ['cratestack', 825.4, 750], ['cratestack', 825.4, 753.4], ['notice', 836, 694.6, 0], ['bench', 966, 108, 0], ['trough', 969, 104, 0], ['lamp', 963, 107.6]),
];
export const changeKey = (s: GameState) => CHANGES.map((c) => (c.if(s) ? '1' : '0')).join('');
