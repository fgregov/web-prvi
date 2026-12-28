import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Speech } from '../app/Speech';
import type { AudioBus } from '../app/Audio';
import { defaults } from '../app/Settings';
import { NPCS } from '../content/npcs';
import { FOLK } from '../content/folk';
import { VOICES, clipKey, compose, isWoman, rateOf, reply, sentences, spoken, voiceOf } from '../content/voices';

/** Stand-in for the browser's audio: clips end when the test says so. */
class FakeClip { done = false; onend: (() => void) | undefined; time = 0; constructor(readonly key: string, readonly bus: string) {} place() { /* position */ } level() { return this.done ? 0 : 0.5; } stop() { this.done = true; this.onend = undefined; } finish() { if (this.done) return; this.done = true; this.onend?.(); } }
const T = { a: 'Good morning, Elias.', b: 'The paper is on the desk.', e: 'Thank you.', w: 'Hot day.' }, el = voiceOf('eleanor'), m1 = voiceOf('walt');
const KEYS = [clipKey(el, T.a), clipKey(el, T.b), clipKey('elias', T.e), clipKey(m1, T.w)];
let clips: FakeClip[], sp: Speech, ducked: boolean, ready: boolean, fail: boolean, set: ReturnType<typeof defaults>;
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r)); };
const live = (bus = 'voice') => clips.filter((c) => !c.done && c.bus === bus);
beforeEach(async () => {
  clips = []; ducked = false; ready = true; fail = false; set = defaults();
  vi.stubGlobal('document', { baseURI: 'http://x/' });
  vi.stubGlobal('fetch', (u: string) => Promise.resolve(u.endsWith('index.json') ? { ok: true, json: () => Promise.resolve({ packs: 1, clips: '#0;' + KEYS.map((k) => k + ',1').join(';') }) } : { ok: !fail, arrayBuffer: () => Promise.resolve(new Uint8Array([0, 1, 2, 3]).buffer) }));
  const audio = { get ready() { return ready; }, duck: (on: boolean) => (ducked = on), decode: (b: ArrayBuffer) => Promise.resolve({ key: KEYS[new Uint8Array(b)[0]!] }), clip: (b: { key: string }, bus: string) => { const c = new FakeClip(b.key, bus); clips.push(c); return c; } };
  sp = new Speech(audio as unknown as AudioBus, () => set); await sp.load();
});
afterEach(() => vi.unstubAllGlobals());
const eleanor = { id: 'eleanor' };

describe('casting', () => {
  it('gives every person a voice that fits, and the main cast their own', () => {
    const wrong: string[] = []; for (const d of [...NPCS, ...FOLK]) { const v = voiceOf(d.id, d.look), female = Object.keys(VOICES[v].blend)[0]![1] === 'f'; if (female !== isWoman(d)) wrong.push(d.id); expect(rateOf(d.id)).toBeGreaterThan(0.94); expect(rateOf(d.id)).toBeLessThan(1.07); } expect(wrong).toEqual([]);
    const own = ['eleanor', 'miriam', 'nora', 'ada', 'ruth', 'amos', 'ben', 'acrane', 'silas'].map((id) => voiceOf(id)); expect(new Set(own).size).toBe(9); expect(own).not.toContain('elias');
  });
  it('says words, not marks, prices or stage directions', () => {
    expect(spoken('◆ Tell me about the ledger. ($3)')).toBe('Tell me about the ledger.'); expect(reply('Step back.')).toBe(''); expect(reply('Introduce yourself.')).toContain('Elias Reed'); expect(sentences('One. Two? "Three."')).toEqual(['One.', 'Two?', '"Three."']);
  });
  it('builds a line from recorded pieces and marks what is missing', () => {
    const has = (k: string) => KEYS.includes(k); expect(compose(`${T.a} Nobody recorded this. ${T.b}`, el, has).map((p) => !!p.key)).toEqual([true, false, true]);
  });
});
describe('conversation playback', () => {
  it('plays the answer of Elias first, then the other person, one at a time', async () => {
    sp.line(eleanor, T.a); await flush(); expect(sp.phase).toBe('speaking'); expect(ducked).toBe(true); expect(live()).toHaveLength(1); clips[0]!.finish(); expect(sp.phase).toBe('awaitingChoice'); expect(ducked).toBe(false);
    sp.answer(T.e); sp.line(eleanor, T.b); await flush(); expect(sp.current?.id).toBe('elias'); expect(live().map((c) => c.key)).toEqual([KEYS[2]]); expect(sp.mouth('elias')!.level).toBeGreaterThan(0); expect(sp.mouth('eleanor')).toBeUndefined();
    clips[1]!.finish(); await flush(); expect(sp.current?.id).toBe('eleanor'); expect(live()).toHaveLength(1);
  });
  it('can always be skipped and never leaves a sound behind', async () => {
    sp.answer(T.e); sp.line(eleanor, T.a); await flush(); expect(sp.skip()).toBe(true); await flush(); expect(sp.current?.id).toBe('eleanor'); expect(sp.skip()).toBe(true); expect(sp.phase).toBe('awaitingChoice'); expect(sp.skip()).toBe(false); expect(live()).toHaveLength(0);
    sp.line(eleanor, T.a); sp.line(eleanor, T.b); await flush(); expect(live().map((c) => c.key)).toEqual([KEYS[1]]); sp.close(); expect(live()).toHaveLength(0); expect(sp.phase).toBe('idle');
  });
  it('lets the last answer finish after the conversation has closed', async () => {
    sp.line(eleanor, T.a); await flush(); sp.answer(T.e); sp.close(); await flush(); expect(sp.phase).toBe('exiting'); expect(live()).toHaveLength(1); clips.at(-1)!.finish(); expect(sp.phase).toBe('idle'); expect(sp.current).toBeNull();
  });
  it('waits in a menu and goes on afterwards', async () => {
    sp.line(eleanor, T.a); await flush(); sp.hold(true); expect(live()).toHaveLength(0); expect(sp.current?.id).toBe('eleanor'); sp.hold(false); await flush(); expect(live()).toHaveLength(1); expect(sp.mouth('eleanor')!.level).toBeGreaterThan(0);
  });
  it('shows the text alone when there is no recording, no sound or a broken file', async () => {
    sp.line(eleanor, 'Nobody recorded this.'); await flush(); expect(sp.phase).toBe('awaitingChoice'); expect(clips).toHaveLength(0); expect(sp.mouth('eleanor')).toBeDefined(); for (let i = 0; i < 600; i++) sp.update(1 / 60); expect(sp.mouth('eleanor')).toBeUndefined();
    ready = false; sp.line(eleanor, T.a); expect(sp.phase).toBe('awaitingChoice'); ready = true; fail = true; sp.line(eleanor, T.a); await flush(); expect(sp.phase).toBe('awaitingChoice'); expect(ducked).toBe(false);
  });
  it('keeps remarks behind conversations', async () => {
    expect(sp.remark({ id: 'walt' }, T.w)).toBe(true); await flush(); expect(live('talk')).toHaveLength(1); sp.line(eleanor, T.a); await flush(); expect(live('talk')).toHaveLength(0); expect(sp.remark({ id: 'walt' }, T.w)).toBe(false);
    set.ambientVoice = 0; sp.close(); expect(sp.remark({ id: 'walt' }, T.w)).toBe(false);
  });
  it('goes on by itself only when asked to', async () => {
    let n = 0; sp.onAuto = () => n++; sp.line(eleanor, T.a); await flush(); clips[0]!.finish(); for (let i = 0; i < 120; i++) sp.update(1 / 60); expect(n).toBe(0); set.autoAdvance = true; sp.line(eleanor, T.a); await flush(); clips[1]!.finish(); for (let i = 0; i < 120; i++) sp.update(1 / 60); expect(n).toBe(1);
  });
});
