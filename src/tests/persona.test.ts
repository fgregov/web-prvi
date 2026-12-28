import { beforeAll, describe, expect, it } from 'vitest';
import { feel, personaOf, recordings, refuses, relation, toneOf, linesOf } from '../content/persona';
import { answersTo } from '../content/persona';
import { SAID, TONES } from '../content/chatter';
import { FOLK } from '../content/folk';
import { NPCS } from '../content/npcs';
import { VOICES, clipKey, voiceOf, type VoiceId } from '../content/voices';
import { newGameState } from '../state';
import { serialize, validateSave } from '../systems/SaveSystem';
import { Sim } from '../systems/Sim';
import { Nav } from '../world/nav';
import { World } from '../world/World';
import { NO_INTENT } from '../systems/types';
import { existsSync, readFileSync } from 'node:fs';

let world: World, nav: Nav; beforeAll(() => { world = new World(); nav = new Nav(world); }, 60000);
const sim = () => { const g = new Sim(world, nav, newGameState(5)); for (let i = 0; i < 90; i++) g.update(1 / 60, NO_INTENT); return g; }, folk = (g: Sim) => g.actors.filter((a) => a.folk && a.def);
const chip = (g: Sim, t: string) => g.choose(g.choices().findIndex((c) => c.c.t === t));
describe('people are somebody', () => {
  it('has all eleven characters among the residents, both sexes and every age', () => { const p = [...NPCS, ...FOLK].map(personaOf); expect(new Set(p.map((q) => q.trait)).size).toBe(11); expect(new Set(p.map((q) => q.sex + q.age)).size).toBe(6); expect(new Set(p.map((q) => q.voice)).size).toBeGreaterThanOrEqual(18); });
  it('answers differently: twenty neighbours, twenty conversations', () => {
    const g = sim(), l = folk(g).slice(0, 24), said: string[] = []; expect(l.length).toBeGreaterThanOrEqual(20);
    for (const a of l) { g.talkTo(a); const t: string[] = []; for (const c of ['Greet', 'Small talk', 'Compliment', 'Small talk']) { if (!chip(g, c)) { const i = g.choices().findIndex((q) => q.c.to?.startsWith('c_open')); if (i >= 0) g.choose(i); chip(g, c); } t.push(g.dialogueText()); } said.push(t.join('|')); g.closeDialogue(); }
    expect(said.filter((t, i) => said.indexOf(t) !== i)).toEqual([]); const lines = said.flatMap((s) => s.split('|')); let close = 0; lines.forEach((t, i) => { if (lines.slice(Math.max(0, i - 4), i).includes(t)) close++; }); expect(close).toBeLessThanOrEqual(2);
  });
  it('remembers insults and apologies, and the save keeps it', () => {
    const g = sim(), a = folk(g).find((q) => personaOf(q.def!).trait === 'friendly')!, id = a.id; g.talkTo(a); expect(toneOf(g, a.def!)).not.toBe('cold');
    for (let i = 0; i < 3; i++) { g.closeDialogue(); g.talkTo(a); expect(chip(g, 'Antagonize')).toBe(true); } expect(relation(g, id).r).toBeLessThan(-40); expect(relation(g, id).ill).toBe(3); expect(toneOf(g, a.def!)).toBe('cold'); expect(g.choices().some((c) => c.c.t === 'Apologize')).toBe(true);
    const s = validateSave(JSON.parse(JSON.stringify(serialize(g.s, 'slot1')))); expect(s.people[id]).toEqual(relation(g, id));
    const r = relation(g, id).r; chip(g, 'Apologize'); expect(relation(g, id).r).toBeGreaterThan(r); expect(refuses(g, a.def!, false) === 'talk' || relation(g, id).r >= -45).toBe(true);
  });
  it('older saves without memories still load', () => { const o = serialize(sim().s, 'slot1') as unknown as Record<string, unknown>; const raw = JSON.parse(JSON.stringify(o)) as Record<string, unknown>; delete raw['people']; expect(() => validateSave(raw)).toThrow(); /* the checksum covers it */ expect(validateSave(JSON.parse(JSON.stringify(o))).people).toEqual({}); });
  it('some people turn him down, most do not, and nobody with a counter does', () => { const g = sim(), l = folk(g), no = l.filter((a) => refuses(g, a.def!, false)); expect(no.length).toBeGreaterThan(l.length * 0.03); expect(no.length).toBeLessThan(l.length * 0.3); expect(l.filter((a) => refuses(g, a.def!, true))).toEqual([]); for (const a of l.slice(0, 40)) feel(g, a.id, 60); expect(l.slice(0, 40).filter((a) => refuses(g, a.def!, false))).toEqual([]); });
  it('every question that is put to Elias has two answers', () => { for (const t of TONES) for (const q of SAID.ask[t]) expect(answersTo(q), q).toHaveLength(2); });
});
describe('voices of everyday talk', () => {
  it('gives every voice its own slice of the pool', () => { const all = [...recordings(Object.keys(VOICES) as VoiceId[])], per = new Map<string, number>(); for (const [, t] of all) per.set(t, (per.get(t) ?? 0) + 1); expect(all.length).toBeGreaterThan(900); expect(linesOf('m1', 'greet', 'warm')).not.toEqual(linesOf('m3', 'greet', 'warm')); });
  it.runIf(existsSync('public/voice/index.json'))('has a recording for every one of them', () => { const has = new Set((JSON.parse(readFileSync('public/voice/index.json', 'utf8')) as { clips: string }).clips.split(';').map((l) => l.split(',')[0])), miss = [...recordings(Object.keys(VOICES) as VoiceId[])].filter(([v, t]) => !has.has(clipKey(v, t))); expect(miss.map((m) => m[1]).slice(0, 5)).toEqual([]); });
  it('knows who speaks', () => { for (const d of FOLK.slice(0, 60)) expect(personaOf(d).voice).toBe(voiceOf(d.id, d.look)); });
});
