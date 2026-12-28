import { hashStr } from '../core/rng';
import { clamp } from '../core/math';
import { isWoman, voiceOf, type VoiceId } from './voices';
import { BACK, ELIAS, MORE, OPEN, SAID, TALKED, TOPIC, type Cat, type Tone, type Topic } from './chatter';
import type { NpcDef } from './npcs';
import type { Sim } from '../systems/Sim';

export type Trait = 'friendly' | 'talkative' | 'shy' | 'distrustful' | 'measured' | 'uninterested' | 'rude' | 'nervous' | 'aggressive' | 'confident' | 'worried';
/** What Elias and a person think of each other; part of the save. `r` −100…100, `day` of the last talk, `n` talks on that day, `ill` insults that were never made good. */
export interface Relation { r: number; day: number; n: number; ill: number }
export interface Persona { sex: 'man' | 'woman'; age: 'young' | 'grown' | 'old'; trait: Trait; /** Quick to anger, 0…1. */ temper: number; /** Wish for company, −1…1. */ social: number; voice: VoiceId; /** How much they move when they speak. */ energy: number; tones: readonly Tone[] }
const BASE: Record<Trait, [ease: number, temper: number, energy: number]> = { friendly: [36, 0.15, 0.75], talkative: [32, 0.2, 1], confident: [16, 0.4, 0.8], measured: [8, 0.2, 0.35], worried: [2, 0.3, 0.6], shy: [0, 0.1, 0.2], nervous: [-3, 0.35, 0.7], distrustful: [-13, 0.5, 0.35], uninterested: [-15, 0.3, 0.15], rude: [-27, 0.7, 0.6], aggressive: [-24, 0.95, 0.9] };
/** People of the story have a character of their own; everybody else gets one from a seed, the same in every session. */
const NAMED: Record<string, Trait> = { miriam: 'confident', ada: 'friendly', ben: 'talkative', vale: 'measured', nora: 'measured', eleanor: 'confident', ruth: 'friendly', amos: 'measured', acrane: 'confident', silas: 'aggressive', samuel: 'worried', jonah: 'nervous', otis: 'distrustful', edna: 'talkative', pete: 'talkative', cora: 'shy', walt: 'uninterested', clara: 'worried', foreman: 'rude', lottie: 'shy', wade: 'aggressive', greta: 'friendly', ines: 'confident', isaac: 'measured', june: 'talkative', ezra: 'distrustful', abel: 'rude', harriet: 'confident', gideon: 'friendly', calloway: 'uninterested', josiah: 'worried', hannah: 'friendly', pearl: 'talkative', blythe: 'talkative', stokes: 'uninterested', thorne: 'distrustful' };
const CROWD: readonly Trait[] = ['friendly', 'friendly', 'talkative', 'talkative', 'shy', 'distrustful', 'measured', 'measured', 'uninterested', 'uninterested', 'rude', 'nervous', 'aggressive', 'confident', 'confident', 'worried'];
/** Voices that belong to one person need only two ways of speaking. */
const OWN: Partial<Record<VoiceId, Tone>> = { eleanor: 'warm', miriam: 'warm', nora: 'plain', ada: 'warm', ruth: 'warm', amos: 'plain', ben: 'warm', crane: 'plain', vane: 'cold' };
export const tonesOf = (v: VoiceId): readonly Tone[] => { const o = OWN[v]; return !o ? ['warm', 'plain', 'cold', 'timid'] : o === 'cold' ? ['plain', 'cold'] : [o, 'cold']; };
const cache = new Map<string, Persona>();
export function personaOf(d: Pick<NpcDef, 'id' | 'look' | 'role'>): Persona {
  let p = cache.get(d.id); if (p) return p; const v = voiceOf(d.id, d.look), h = hashStr('trait:' + d.id), hair = d.look.hair, grey = ((hair >> 16) & 255) * 0.3 + ((hair >> 8) & 255) * 0.59 + (hair & 255) * 0.11 > 140, trait = NAMED[d.id] ?? CROWD[h % CROWD.length]!, b = BASE[trait];
  p = { sex: isWoman(d) ? 'woman' : 'man', age: grey || v === 'm4' || v === 'w4' ? 'old' : v === 'm2' || v === 'w1' ? 'young' : 'grown', trait, temper: clamp(b[1] + ((h >> 5) % 20) / 100 - 0.1, 0, 1), social: clamp(b[0] / 36, -1, 1), voice: v, energy: clamp(b[2] + ((h >> 9) % 20) / 100 - 0.1, 0.1, 1), tones: tonesOf(v) }; cache.set(d.id, p); return p;
}
export const CATEGORIES: readonly Cat[] = ['greet', 'praise', 'taunt', 'sorry', 'bye', 'busy', 'ask', 'hear'];
/** Lines that a voice has for a category. Every voice owns its own slice of the pool, so that the same words are seldom heard twice in different voices. */
export function linesOf(v: VoiceId, cat: Cat, tone: Tone): string[] { const l = SAID[cat][tone], n = Math.min(l.length, cat === 'ask' ? 2 : cat === 'greet' && !OWN[v] ? 3 : 2), s = hashStr(v + cat + tone) % l.length; return Array.from({ length: n }, (_, i) => l[(s + i * (l.length > 5 ? 3 : 1)) % l.length]!).filter((t, i, a) => a.indexOf(t) === i); }
const moreOf = (v: VoiceId) => { const s = hashStr('more' + v); return [0, 3, 5].map((i) => MORE[(s + i) % MORE.length]!); };
export const more = (g: Sim, d: NpcDef) => pick(g, moreOf(personaOf(d).voice), hashStr(d.id));
export function topicsOf(v: VoiceId, tone: Tone): [Topic, string][] { const n = tone === 'warm' || tone === 'plain' ? 6 : 4, s = hashStr(v + 'topic' + tone); return Array.from({ length: n }, (_, i) => { const t = TOPIC[(s + i) % TOPIC.length]!; return [t, TALKED[t][tone][(s >> (i + 3)) & 1]!] as [Topic, string]; }); }

export const relation = (g: Sim, id: string): Relation => g.s.people[id] ?? { r: 0, day: -1, n: 0, ill: 0 };
/** Remembers a meeting. Entries exist only for people Elias has dealt with. */
export function feel(g: Sim, id: string, by: number, ill = 0) { const o = relation(g, id), day = g.s.world.dayIndex; g.s.people[id] = { r: Math.round(clamp(o.r + by, -100, 100)), day, n: o.day === day ? o.n : 0, ill: Math.max(0, o.ill + ill) }; }
export function met(g: Sim, id: string) { const o = relation(g, id), day = g.s.world.dayIndex; g.s.people[id] = { ...o, day, n: o.day === day ? o.n + 1 : 1 }; }
/** How somebody feels right now: character, the day, the hour, the weather, the talk of the county, and what was said before. */
export function ease(g: Sim, d: NpcDef): number {
  const p = personaOf(d), o = relation(g, d.id), h = g.hour(), day = (hashStr(d.id + ':' + g.s.world.dayIndex) % 21) - 10;
  return BASE[p.trait][0] + day + o.r * 0.7 + clamp(g.s.reputation.community, -50, 50) * (d.faction === 'civil' ? 0.35 : 0.1) + (h >= 21 || h < 6 ? -10 : 0) + (g.s.world.weather === 'rain' ? -4 : 0) + (g.s.met.includes(d.id) ? 6 : 0) - (o.day === g.s.world.dayIndex ? Math.max(0, o.n - 3) * 4 : 0) - (g.s.law.wantedLevel ? 12 : 0);
}
export function toneOf(g: Sim, d: NpcDef): Tone { const p = personaOf(d), e = ease(g, d), t: Tone = (p.trait === 'shy' || p.trait === 'nervous' || p.trait === 'worried') && e < 24 ? 'timid' : e > 21 ? 'warm' : e > -12 ? 'plain' : 'cold'; return p.tones.includes(t) ? t : p.tones[0]!; }
/** Picks something that has not been heard for a while. */
export function pick(g: Sim, l: readonly string[], salt = 0): string { const n = l.length, s = (salt + g.heard.length) % n; for (let i = 0; i < n; i++) { const t = l[(s + i) % n]!; if (!g.heard.includes(t)) return g.hear(t); } let best = l[s]!, at = 1e9; for (const t of l) { const k = g.heard.lastIndexOf(t); if (k < at) { at = k; best = t; } } return g.hear(best); }
export const say = (g: Sim, d: NpcDef, cat: Cat, tone = toneOf(g, d)): string => pick(g, linesOf(personaOf(d).voice, cat, tone), hashStr(d.id));
/** Whether somebody turns Elias down before a word is said. People with a counter, a task or a part in the story always hear him out. */
export function refuses(g: Sim, d: NpcDef, open: boolean): 'talk' | 'ignore' | undefined {
  if (open || d.critical || d.faction === 'law') return undefined; const p = personaOf(d), e = ease(g, d), o = relation(g, d.id), chance = (hashStr(`${d.id}|${g.s.world.dayIndex}|${Math.floor(g.hour() / 3)}`) % 100) / 100, limit = p.trait === 'uninterested' ? 0.42 : p.trait === 'rude' ? 0.38 : p.trait === 'nervous' ? 0.3 : p.trait === 'distrustful' ? 0.3 : p.trait === 'shy' ? 0.2 : p.trait === 'aggressive' ? 0.22 : 0.03;
  if (o.r < -45) return 'talk'; if (o.day === g.s.world.dayIndex && o.n >= 6 && e < 40) return 'talk'; if (o.r > 20 || chance >= limit) return undefined; return chance < limit * 0.4 ? 'ignore' : 'talk';
}
/** The next small-talk exchange: a subject, what Elias says and what comes back. */
export function smallTalk(g: Sim, d: NpcDef): { say: string; reply: string } { const tone = toneOf(g, d), l = topicsOf(personaOf(d).voice, tone), s = hashStr(d.id) + g.talkCount(d.id), q = [...l].sort((a, b) => g.heard.lastIndexOf(a[1]) - g.heard.lastIndexOf(b[1]) || ((TOPIC.indexOf(a[0]) + s) % 8) - ((TOPIC.indexOf(b[0]) + s) % 8))[0]!; return { say: pick(g, OPEN[q[0]], s), reply: g.hear(q[1]) }; }
/** Elias's words for a category, fitted to the hour and to whom he speaks. */
export function elias(g: Sim, cat: 'greet' | 'praise' | 'taunt' | 'sorry' | 'bye', d: NpcDef): string {
  const h = g.hour(), p = personaOf(d); if (cat === 'greet') return pick(g, ELIAS.greet[h >= 19 || h < 5 ? 'night' : 'day']); if (cat !== 'praise') return pick(g, ELIAS[cat]);
  return pick(g, [...ELIAS.praise.any, ...(d.act ? ELIAS.praise.work : []), ...(p.sex === 'man' ? (d.look.hat !== undefined ? ELIAS.praise.man : ELIAS.praise.man.slice(1)) : d.look.skirt ? ELIAS.praise.woman : ELIAS.praise.woman.slice(1))]);
}
export const answersTo = (q: string) => BACK[q];
/** Every line of everyday talk with the voices that say it, for the recordings. */
export function* recordings(voices: Iterable<VoiceId>): Generator<[voice: string, text: string, what: string]> {
  for (const v of voices) if (v !== 'elias') for (const l of moreOf(v)) yield [v, l, 'go on'];
  for (const v of voices) if (v !== 'elias') for (const t of tonesOf(v)) { for (const c of CATEGORIES) if (c !== 'busy' || !OWN[v]) for (const l of linesOf(v, c, t)) yield [v, l, `${c}, ${t}`]; for (const [k, l] of topicsOf(v, t)) yield [v, l, `small talk about ${k}, ${t}`]; }
  for (const l of [...ELIAS.greet.day, ...ELIAS.greet.night, ...ELIAS.praise.any, ...ELIAS.praise.man, ...ELIAS.praise.woman, ...ELIAS.praise.work, ...ELIAS.taunt, ...ELIAS.sorry, ...ELIAS.bye, ...Object.values(OPEN).flat(), ...Object.values(BACK).flat()]) yield ['elias', l, 'everyday talk'];
}
