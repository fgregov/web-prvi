import type { Sim } from '../systems/Sim';
import { bedAt } from '../systems/LodgingSystem';
import { L } from '../world/layout';
import { LANDMARKS } from '../world/landmarks';
import { NEW_OBJECTS } from './frontierKit';
import './frontierSide';
import { OUT_POIS, SITES, isLodge } from '../world/outlands';
import { INNS } from './inns';
import { STAGE_STOPS } from './travel';
import { NPC } from './npcs';

export interface ObjDef { id: string; name: string; prompt: string; x: number; z: number; y?: number; model: 'paper' | 'book' | 'crate' | 'track' | 'lever' | 'bed' | 'fire' | 'board' | 'cash' | 'saddle' | 'spark' | 'none' | 'herb' | 'calf'; if?: (g: Sim) => boolean; use: (g: Sim) => void; main?: boolean }
const at = (b: string, x: number, z: number): { x: number; z: number } => { const [a, c] = L(b, x, z); return { x: a, z: c }; };
const read = (n: string) => (g: Sim) => g.openNode(n);
const quest = (id: string, q: string, s: string, name: string, x: number, z: number, model: ObjDef['model'], prompt = 'Examine'): ObjDef => ({ id, name, prompt, x, z, model, if: (g) => g.stage(q, s) && !g.objDone(q, id), use: read('o_' + id) });

export const OBJECTS: ObjDef[] = [
  { id: 'envelope', name: "Eleanor's Envelope", prompt: 'Read', ...at('saloon', -5.2, 1.8), y: 0.85, model: 'paper', main: true, if: (g) => g.stage('m01', 's3'), use: read('o_envelope') },
  { id: 'ledger', name: 'Debt Ledger', prompt: 'Copy', ...at('cb_ware', 3, -3.8), y: 0.95, model: 'book', main: true, if: (g) => g.flag('m02_a') && !g.has('E1'), use: read('o_ledger') },
  { id: 'freight', name: 'Public Freight Record', prompt: 'Read', ...at('cb_shed', 1.6, -2), y: 0.95, model: 'book', main: true, if: (g) => !g.has('E1'), use: read('o_freight') },
  { ...quest('sup_blanket', 'm03', 's3', 'Folded Blankets', ...L('ms_hall', -5.4, 3.4), 'crate', 'Take'), main: true },
  { ...quest('sup_oil', 'm03', 's3', 'Lamp Oil', -472.4, 374.5, 'crate', 'Take'), main: true },
  { ...quest('sup_med', 'm03', 's3', 'Medicine', ...L('ms_clinic', 3.6, 2.4), 'crate', 'Take'), main: true },
  { ...quest('track1', 'm04', 's2', 'Hoofprints', -500, -326, 'track'), main: true },
  { ...quest('track2', 'm04', 's2', 'Broken Fence', -522, -306, 'track'), main: true },
  { id: 'order', name: 'Crate with a Silver Seal', prompt: 'Open', ...at('mine', 0.9, 0.6), model: 'crate', main: true, if: (g) => g.active('m05') && !g.has('E3'), use: read('o_order') },
  { id: 'msg_ridge', name: 'Tin Box', prompt: 'Open', x: 77, z: -646, model: 'crate', main: true, if: (g) => !g.flag('found_msg_ridge'), use: read('o_msg_ridge') },
  { id: 'msg_grave', name: 'Paper Under a Stone', prompt: 'Pull out', x: -590, z: 67.2, model: 'paper', main: true, if: (g) => !g.flag('found_msg_grave'), use: read('o_msg_grave') },
  { id: 'station_box', name: 'Station Safe', prompt: 'Open', ...at('cr_station', 3.4, -1.9), model: 'spark', main: true, if: (g) => !g.has('E4'), use: (g) => g.openNode(g.flag('found_msg_ridge') && g.flag('found_msg_grave') ? 'o_station_box' : 'o_station_locked') },
  { id: 'side_gate', name: 'North Gate', prompt: 'Open', x: 620, z: -132.2, model: 'lever', main: true, if: (g) => g.stage('m07', 's2') && !g.flag('gate_side'), use: read('o_side_gate') },
  { id: 'main_gate', name: 'Main Gate', prompt: 'Examine', x: 562.4, z: -80, model: 'none', if: (g) => !g.flag('gate_main'), use: read('o_main_gate') },
  { id: 'ledger6', name: 'Master Ledger', prompt: 'Take', ...at('gl_office', 1.6, -1.6), y: 0.95, model: 'book', main: true, if: (g) => g.active('m08') && !g.has('E6'), use: read('o_ledger6') },
  // Sporedne
  quest('sad1', 's1', 's1', 'Wagon Track', -430, -340, 'track'), quest('sad2', 's1', 's1', 'Torn Strap', -482, -308, 'track'), quest('sad3', 's1', 's1', 'Old Saddle', -446, -292, 'saddle', 'Take'),
  quest('riv1', 's3', 's1', 'Overturned Boat', -130, 588, 'track'), quest('riv2', 's3', 's1', 'Cold Campfire', -174, 634, 'track'),
  quest('grave1', 's6', 's1', 'Cleaned Stone', -598, 61.2, 'spark', 'Read'), quest('grave2', 's6', 's1', 'Second Inscription', -592, 73.2, 'spark', 'Read'),
  { id: 'traveler', name: 'Traveler by the Wagon', prompt: 'Help', x: 256, z: -128, model: 'crate', if: (g) => g.active('s5') && !g.flag('s5_help'), use: read('o_traveler') },
  // Usluge svijeta
  { id: 'room', name: 'Saloon Room', prompt: 'Rent a Room', ...at('saloon', 7.6, -5.2), y: 0.6, model: 'none', use: (g) => g.ui('lodging', 'saloon') },
  // Beds of the hotel and the inn: usable once the room is rented
  ...Object.values(INNS).filter((i) => i.id !== 'saloon').flatMap((i) => i.rooms.map((r) => [i.id, r.id] as const)).flatMap(([inn, room]): ObjDef[] => {
    const b = bedAt(room), name = INNS[inn]!.rooms.find((r) => r.id === room)!.name;
    return [{ id: 'bed_' + room, name, prompt: 'Sleep', x: b.x, z: b.z, y: 0.6, model: 'none', if: (g) => g.lodge.stay(inn)?.room === room, use: (g) => g.ui('lodging', inn) }, { id: 'nobed_' + room, name, prompt: 'Rent at the front desk', x: b.x, z: b.z, y: 0.6, model: 'none', if: (g) => g.lodge.stay(inn)?.room !== room, use: (g) => g.toast(g.lodge.occupied(inn, room) ? 'Room Unavailable' : `Room Available. Ask ${NPC[INNS[inn]!.keeper]!.name} at the desk.`, 'info') }];
  }),
  { id: 'load_bw', name: 'Bellweather Produce', prompt: 'Examine', x: 321.6, z: -215.4, model: 'crate', if: (g) => g.cooldownReady('load_bw') && !g.flag('load_bw'), use: read('load_bw') },
  { id: 'load_sw', name: 'Sweetwater Produce', prompt: 'Examine', x: -22.4, z: 290.2, model: 'crate', if: (g) => g.cooldownReady('load_sw') && !g.flag('load_sw'), use: read('load_sw') },
  { id: 'board', name: 'Notice Board', prompt: 'Read', x: -46.4, z: 33.6, y: 1.4, model: 'none', use: read('board') },
  { id: 'board2', name: 'Notice Board', prompt: 'Read', x: 383, z: -362, y: 1.4, model: 'none', use: read('board') },
  ...([['f_pg', 74, -650], ['f_wf', -166, 616], ['f_ms', -442, 380]] as [string, number, number][]).map(([id, x, z]): ObjDef => ({ id, name: 'Campfire', prompt: 'Rest', x, z, model: 'none', use: read('rest_camp') })),
  // Every camp of the open country has a fire to rest at
  ...OUT_POIS.filter((p) => !isLodge(p.id)).flatMap((p): ObjDef[] => { const c = SITES[p.id]?.p.find((q) => q[0] === 'campfire'); return c ? [{ id: 'f_' + p.id, name: 'Campfire', prompt: 'Rest', x: p.x + c[1], z: p.z + c[2], model: 'none', use: read('rest_camp') }] : []; }),
  ...Object.values(STAGE_STOPS).map((t): ObjDef => ({ id: 'stage_' + t.poi, name: t.name, prompt: 'Read the timetable', x: t.x, z: t.z, y: 1.4, model: 'none', use: read('stage:' + t.poi) })),
  { id: 'cash', name: 'Store Cashbox (theft)', prompt: 'Steal', ...at('store', 2.2, -1.6), y: 1.15, model: 'cash', if: (g) => g.cooldownReady('cash'), use: (g) => g.steal('cash', 600) },
  { id: 'cash2', name: 'Company Strongbox (theft)', prompt: 'Steal', ...at('cb_office', 3.9, -3), y: 1.2, model: 'cash', if: (g) => g.cooldownReady('cash2'), use: (g) => g.steal('cash2', 900) },
  // Otkrića
  ...([['vista_pg', 'Overlook', 80, -668], ['vista_af', 'Carved Names', 540, 322], ['vista_wf', 'Rock Inscription', -196, 640], ['vista_cr', 'Chapel', -603, 58], ['vista_wc', 'Bridge Plaque', -422, -336], ['vista_le', 'Bell', 28, 46.6]] as [string, string, number, number][]).map(([id, name, x, z]): ObjDef => ({ id, name, prompt: 'Look closer', x, z, model: 'spark', if: (g) => !g.s.discoveries.includes(id), use: read('o_' + id) })),
  ...LANDMARKS.map((l): ObjDef => ({ id: l.id, name: l.name, prompt: 'Look closer', x: l.x, z: l.z + (l.k === 'railcar' ? 1.8 : 0), model: 'none', use: read('landmark:' + l.id) })),
  ...NEW_OBJECTS,
];
