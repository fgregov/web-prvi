import { hashStr } from '../core/rng';
import type { NpcDef } from './npcs';

/** One synthetic voice: a blend of the voice vectors of Kokoro-82M, its pace, and how strongly the frontier drawl is applied. */
export interface VoiceProfile { blend: Record<string, number>; speed: number; drawl: 0 | 1 | 2; accent: string }
const v = (blend: Record<string, number>, speed: number, drawl: 0 | 1 | 2, accent: string): VoiceProfile => ({ blend, speed, drawl, accent });
export const VOICES = {
  elias: v({ am_onyx: 0.55, am_michael: 0.45 }, 0.94, 1, 'Composed, weathered baritone; plain General American with a light drawl'),
  eleanor: v({ af_heart: 0.75, af_sarah: 0.25 }, 1, 0, 'Clear and quick-minded, an educated reporter'),
  miriam: v({ af_bella: 0.75, af_nova: 0.25 }, 1.04, 1, 'Warm and quick, used to a loud room'),
  nora: v({ af_kore: 0.6, af_alloy: 0.4 }, 0.94, 1, 'Level and authoritative'),
  ada: v({ af_sarah: 0.7, af_aoede: 0.3 }, 1, 0, 'Friendly, exact'),
  ruth: v({ af_aoede: 0.65, af_river: 0.35 }, 0.93, 0, 'Calm and low'),
  amos: v({ am_michael: 0.5, am_adam: 0.5 }, 0.92, 0, 'Measured and patient'),
  ben: v({ am_puck: 0.55, am_eric: 0.45 }, 1, 2, 'Easygoing stable owner with a broad drawl'),
  crane: v({ bm_george: 0.6, am_echo: 0.4 }, 0.97, 0, 'Polished, careful, faintly foreign to the county'),
  vane: v({ bm_lewis: 0.55, am_onyx: 0.45 }, 0.92, 0, 'Cold and slow'),
  m1: v({ am_eric: 0.7, am_liam: 0.3 }, 1, 1, 'Working man, middle years'),
  m2: v({ am_liam: 0.65, am_puck: 0.35 }, 1.05, 1, 'Young man'),
  m3: v({ am_fenrir: 0.75, am_onyx: 0.25 }, 0.96, 2, 'Rough voice from the range'),
  m4: v({ am_santa: 0.55, am_adam: 0.45 }, 0.9, 1, 'Old man'),
  m5: v({ bm_daniel: 0.5, am_michael: 0.5 }, 0.98, 0, 'Clerk or physician'),
  w1: v({ af_jessica: 0.6, af_sky: 0.4 }, 1.04, 1, 'Young woman'),
  w2: v({ af_nova: 0.6, af_kore: 0.4 }, 0.98, 1, 'Townswoman'),
  w3: v({ af_river: 0.7, af_bella: 0.3 }, 0.95, 2, 'Woman of the farms'),
  w4: v({ bf_emma: 0.5, af_heart: 0.5 }, 0.93, 0, 'Older woman'),
} satisfies Record<string, VoiceProfile>;
export type VoiceId = keyof typeof VOICES;
const CASTING: Record<string, VoiceId> = {
  elias: 'elias', eleanor: 'eleanor', miriam: 'miriam', nora: 'nora', ada: 'ada', ruth: 'ruth', amos: 'amos', ben: 'ben', acrane: 'crane', silas: 'vane',
  vale: 'm5', samuel: 'm5', jonah: 'm2', otis: 'm3', deputy: 'm1', edna: 'w3', pete: 'm4', cora: 'w1', walt: 'm1', clara: 'w1', hollis: 'm5', foreman: 'm3', miner1: 'm1', miner2: 'm3', wilma: 'w3', lottie: 'w2', elsie: 'w3', noah: 'm3',
  wade: 'm3', greta: 'w3', ines: 'w2', isaac: 'm4', june: 'w1', ezra: 'm4', abel: 'm3', harriet: 'w4', gideon: 'm1', calloway: 'w2', josiah: 'm1', hannah: 'w2', daniel: 'm5', pearl: 'w1',
  shaw: 'w4', mercer: 'm1', rowan: 'm5', price: 'w2', fgrant: 'm2', locke: 'w2', epike: 'm3', award: 'w4', cfinch: 'm2', hale: 'm1', whitfield: 'w3', grove: 'm4', avery: 'w4', dbrooks: 'm1', ecole: 'w2', hart: 'w3', bvale: 'm5', monroe: 'w1', spike: 'm2', awren: 'w4', fox: 'm3', north: 'w3', ash: 'm2',
  cbennett: 'w2', lross: 'w1', pward: 'm5', hartley: 'm5', tate: 'w2', lunt: 'm4', doyle: 'w3', blake: 'm1', crewe: 'w4', arnaud: 'm5', vega: 'm1', thorne: 'm3', linden: 'w4', yee: 'w1', rward: 'w2', sato: 'm5', delaney: 'm3',
  aasen: 'm4', kowal: 'w4', pratt: 'm1', osei: 'm3', quarles: 'w2', cordero: 'm1', signe: 'w1', farkas: 'm3', keel: 'm3', blythe: 'm4', jcarrow: 'w3', whitlow: 'm5', lfinch: 'm5', stokes: 'm4',
};
const MEN: VoiceId[] = ['m1', 'm2', 'm3', 'm4', 'm5'], WOMEN: VoiceId[] = ['w1', 'w2', 'w3', 'w4'];
/** People without a definition: passers-by in trouble, and the men of the road. */
const STRANGER: Record<string, VoiceId> = { mabel: 'w2', crane: 'm2', 'Lost Traveler': 'm2', 'Driver of an Overturned Wagon': 'm3', 'Woman with a Paper in Hand': 'w2', 'Traveling Peddler': 'm4' };
/** Who speaks a line, when the name stands for somebody without an entry of their own. */
export const stranger = (who: string): VoiceId | undefined => STRANGER[who];
export const isWoman = (d: Pick<NpcDef, 'look'>) => !!d.look.skirt || !!d.look.fem;
export function voiceOf(id: string, look?: NpcDef['look'] | undefined): VoiceId {
  const c = CASTING[id] ?? STRANGER[id]; if (c) return c;
  const pool = look && (look.skirt || look.fem) ? WOMEN : MEN; return pool[hashStr('voice:' + id) % pool.length]!;
}
/** Small shift of pitch and pace, so that two people who share a voice are still two people. */
export const rateOf = (id: string): number => (id === 'elias' || CASTING[id] === (id as VoiceId) ? 1 : id === 'fgrant' ? 1.06 : 0.955 + (hashStr('rate:' + id) % 90) / 1000);

/** Size of the chest and the mouth: a gentle filter that gives each person their own timbre. */
export const tintOf = (id: string): Tint | undefined => { if (id === 'elias' || CASTING[id] === (id as VoiceId)) return undefined; const h = hashStr('tint:' + id); return { low: ((h % 13) - 6) * 0.7, mid: (((h >> 4) % 13) - 6) * 0.75, at: 900 + ((h >> 8) % 12) * 160, high: (((h >> 12) % 9) - 5) * 0.9 }; };
export interface Tint { low: number; mid: number; at: number; high: number }

/** What is actually said: marks, prices in brackets and stage directions are left out. */
export const spoken = (t: string): string => t.replace(/^◆\s*/, '').replace(/\s*\([^)]*\)/g, '').replace(/[“”]/g, '"').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
/** Menu labels that describe an action are spoken as a person would say them. */
const SAY: Record<string, string> = {
  'Introduce yourself.': "Elias Reed. I carry the mail, when there's mail to carry.", 'Let me ask you something.': 'Let me ask you something.', 'Can you give me directions?': 'Can you give me directions?', 'Never mind.': 'Never mind.', 'Go on.': 'Go on.',
  'Mark it on my map.': 'Mark it on my map, would you?', 'Share a ration.': 'Here. Take half of what I have.', 'Put $3 in the relief box.': 'Three dollars, for the relief box.', 'Order a Meal': 'What is cooking today?', 'Trail Ration': 'A trail ration, please.', Lemonade: 'A lemonade, please.', 'Rent a Room': 'I would like a room.', 'Pay $8.': 'Eight dollars. Here.', 'Ask who the strangers are.': 'Who are the strangers?',
  'Wanted: Dusty Crane, $40': 'I will take the notice on Dusty Crane.', 'Wanted: Mabel Quick, $25': 'I will take the notice on Mabel Quick.', 'A bed for the night': 'I need a bed for the night.', 'Something to eat': 'Somewhere to eat.', 'A general store': 'A general store.', 'A doctor': 'A doctor.', 'A stable': 'A stable.', 'A gunsmith': 'A gunsmith.', 'The sheriff or the court': 'The sheriff, or the court.', 'The post office or the stage': 'The post office, or the stage.',
};
/** Labels that are things Elias does, not things he says. */
const SILENT = /^(Withdraw|Wait until|Lay down the|Step back|Move on|Leave|Close|Put it back|Look away|Walk away|Say nothing|Nod|Write it|Take |Read |Open |Ride |Head for|Work:|Request:|\[)/;
export const reply = (t: string): string => { const q = spoken(t); return SAY[q] ?? (SILENT.test(q) ? '' : q); };
/** Address of a recording: the voice and the exact words. */
export function clipKey(voice: string, text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57; const s = voice + '\n' + text;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
export const sentences = (t: string): string[] => (t.match(/[^.!?…]+(?:[.!?…]+["')]*|$)\s*/g) ?? [t]).map((q) => q.trim()).filter(Boolean);
/** Longest recorded stretches that make up a text. Parts without a recording come back with an empty key. */
export function compose(text: string, voice: string, has: (key: string) => boolean): { key: string; text: string }[] {
  const t = spoken(text), k = clipKey(voice, t); if (!t) return []; if (has(k)) return [{ key: k, text: t }];
  const s = sentences(t), out: { key: string; text: string }[] = [];
  for (let i = 0; i < s.length;) { let j = s.length, f = ''; for (; j > i; j--) { const q = s.slice(i, j).join(' '), c = clipKey(voice, q); if (has(c)) { f = c; break; } } if (f) { out.push({ key: f, text: s.slice(i, j).join(' ') }); i = j; } else { const l = out[out.length - 1]; if (l && !l.key) l.text += ' ' + s[i]; else out.push({ key: '', text: s[i]! }); i++; } }
  return out;
}
