import type { Sim } from '../systems/Sim';
import { L } from '../world/layout';

export interface ObjDef { id: string; name: string; prompt: string; x: number; z: number; y?: number; model: 'paper' | 'book' | 'crate' | 'track' | 'lever' | 'bed' | 'fire' | 'board' | 'cash' | 'saddle' | 'spark' | 'none' | 'herb'; if?: (g: Sim) => boolean; use: (g: Sim) => void; main?: boolean }
const at = (b: string, x: number, z: number): { x: number; z: number } => { const [a, c] = L(b, x, z); return { x: a, z: c }; };
const read = (n: string) => (g: Sim) => g.openNode(n);
const quest = (id: string, q: string, s: string, name: string, x: number, z: number, model: ObjDef['model'], prompt = 'Pregledaj'): ObjDef => ({ id, name, prompt, x, z, model, if: (g) => g.stage(q, s) && !g.objDone(q, id), use: read('o_' + id) });

export const OBJECTS: ObjDef[] = [
  { id: 'envelope', name: 'Eleanorina kuverta', prompt: 'Pročitaj', ...at('saloon', -5.2, 1.8), y: 0.85, model: 'paper', main: true, if: (g) => g.stage('m01', 's3'), use: read('o_envelope') },
  { id: 'ledger', name: 'Dužnička knjiga', prompt: 'Prepiši', ...at('cb_ware', 3, -3.8), y: 0.95, model: 'book', main: true, if: (g) => g.flag('m02_a') && !g.has('E1'), use: read('o_ledger') },
  { id: 'freight', name: 'Javni teretni zapis', prompt: 'Pročitaj', ...at('cb_shed', 1.6, -2), y: 0.95, model: 'book', main: true, if: (g) => !g.has('E1'), use: read('o_freight') },
  { ...quest('sup_blanket', 'm03', 's3', 'Složene deke', ...L('ms_hall', -5.4, 3.4), 'crate', 'Uzmi'), main: true },
  { ...quest('sup_oil', 'm03', 's3', 'Ulje za svjetiljke', -472.4, 374.5, 'crate', 'Uzmi'), main: true },
  { ...quest('sup_med', 'm03', 's3', 'Lijekovi', ...L('ms_clinic', 3.6, 2.4), 'crate', 'Uzmi'), main: true },
  { ...quest('track1', 'm04', 's2', 'Tragovi kopita', -500, -326, 'track'), main: true },
  { ...quest('track2', 'm04', 's2', 'Slomljena ograda', -522, -306, 'track'), main: true },
  { id: 'order', name: 'Sanduk sa srebrnim pečatom', prompt: 'Otvori', ...at('mine', 0.9, 0.6), model: 'crate', main: true, if: (g) => g.active('m05') && !g.has('E3'), use: read('o_order') },
  { id: 'msg_ridge', name: 'Limena kutija', prompt: 'Otvori', x: 77, z: -646, model: 'crate', main: true, if: (g) => !g.flag('found_msg_ridge'), use: read('o_msg_ridge') },
  { id: 'msg_grave', name: 'Papir pod kamenom', prompt: 'Izvuci', x: -590, z: 67.2, model: 'paper', main: true, if: (g) => !g.flag('found_msg_grave'), use: read('o_msg_grave') },
  { id: 'station_box', name: 'Sef postaje', prompt: 'Otvori', ...at('cr_station', 3.4, -1.9), model: 'spark', main: true, if: (g) => !g.has('E4'), use: (g) => g.openNode(g.flag('found_msg_ridge') && g.flag('found_msg_grave') ? 'o_station_box' : 'o_station_locked') },
  { id: 'side_gate', name: 'Sjeverna kapija', prompt: 'Otvori', x: 620, z: -132.2, model: 'lever', main: true, if: (g) => g.stage('m07', 's2') && !g.flag('gate_side'), use: read('o_side_gate') },
  { id: 'main_gate', name: 'Glavna kapija', prompt: 'Pregledaj', x: 562.4, z: -80, model: 'none', if: (g) => !g.flag('gate_main'), use: read('o_main_gate') },
  { id: 'ledger6', name: 'Glavna knjiga', prompt: 'Uzmi', ...at('gl_office', 1.6, -1.6), y: 0.95, model: 'book', main: true, if: (g) => g.active('m08') && !g.has('E6'), use: read('o_ledger6') },
  // Sporedne
  quest('sad1', 's1', 's1', 'Trag kola', -430, -340, 'track'), quest('sad2', 's1', 's1', 'Poderani remen', -482, -308, 'track'), quest('sad3', 's1', 's1', 'Staro sedlo', -446, -292, 'saddle', 'Uzmi'),
  quest('riv1', 's3', 's1', 'Prevrnuti čamac', -130, 588, 'track'), quest('riv2', 's3', 's1', 'Ugašeno ognjište', -174, 634, 'track'),
  quest('grave1', 's6', 's1', 'Očišćen kamen', -594, 61.2, 'spark', 'Pročitaj'), quest('grave2', 's6', 's1', 'Drugi natpis', -586, 73.2, 'spark', 'Pročitaj'),
  { id: 'traveler', name: 'Putnik kraj kola', prompt: 'Pomozi', x: 256, z: -128, model: 'crate', if: (g) => g.active('s5') && !g.flag('s5_help'), use: read('o_traveler') },
  // Usluge svijeta
  { id: 'room', name: 'Soba u salonu', prompt: 'Odmori se', ...at('saloon', 7.6, -5.2), y: 0.6, model: 'none', use: read('rest_room') },
  { id: 'board', name: 'Oglasna ploča', prompt: 'Pročitaj', x: -46.4, z: 33.6, y: 1.4, model: 'none', use: read('board') },
  { id: 'board2', name: 'Oglasna ploča', prompt: 'Pročitaj', x: 383, z: -362, y: 1.4, model: 'none', use: read('board') },
  ...([['f_pg', 74, -650], ['f_wf', -166, 616], ['f_ms', -442, 380]] as [string, number, number][]).map(([id, x, z]): ObjDef => ({ id, name: 'Logorska vatra', prompt: 'Odmori se', x, z, model: 'none', use: read('rest_camp') })),
  { id: 'cash', name: 'Tuđa blagajna (krađa)', prompt: 'Ukradi', ...at('store', 2.2, -1.6), y: 1.15, model: 'cash', if: (g) => g.cooldownReady('cash'), use: (g) => g.steal('cash', 600) },
  { id: 'cash2', name: 'Kompanijska škrinja (krađa)', prompt: 'Ukradi', ...at('cb_office', 3.9, -3), y: 1.2, model: 'cash', if: (g) => g.cooldownReady('cash2'), use: (g) => g.steal('cash2', 900) },
  // Otkrića
  ...([['vista_pg', 'Vidikovac', 80, -668], ['vista_af', 'Uklesana imena', 540, 322], ['vista_wf', 'Natpis na stijeni', -196, 640], ['vista_cr', 'Kapelica', -603, 58], ['vista_wc', 'Ploča na mostu', -422, -336], ['vista_le', 'Zvono', 28, 46.6]] as [string, string, number, number][]).map(([id, name, x, z]): ObjDef => ({ id, name, prompt: 'Razgledaj', x, z, model: 'spark', if: (g) => !g.s.discoveries.includes(id), use: read('o_' + id) })),
];
