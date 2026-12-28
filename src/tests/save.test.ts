import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { newGameState } from '../state';
import { MemRepo, SaveManager, checksum, openRepository, parseSave, serialize, summarize, toState, validateSave } from '../systems/SaveSystem';
import { Bot, DT } from './bot';
import { NO_INTENT } from '../systems/types';
import { defaults, rebind, sanitize } from '../app/Settings';

describe('spremanje', () => {
  it('kružno spremanje čuva cijelo stanje usred misije', () => {
    const b = new Bot(); b.travel('last_ember'); b.wait(1); b.talk('miriam', ['Eleanor']);
    const j = JSON.stringify(serialize(b.g.s, 'slot1')), st = toState(parseSave(j)); expect(st).toEqual(b.g.s);
    const c = new Bot(st); expect(c.g.stage('m01', 's3')).toBe(true); c.use('envelope'); expect(c.g.done('m01')).toBe(true);
  });
  it('oštećen, izmijenjen, prevelik ili noviji zapis odbija se s razlogom', () => {
    const s = serialize(newGameState(1), 'slot1'), bad = (f: (o: Record<string, never>) => void, fix = true) => { const o = JSON.parse(JSON.stringify(s)); f(o); if (fix) o.checksum = checksum(o); return () => validateSave(o); };
    expect(() => parseSave('{')).toThrow(/JSON/); expect(() => parseSave('null')).toThrow(); expect(() => parseSave('x'.repeat(1_000_001))).toThrow(/too large/);
    expect(bad((o: any) => { o.player.moneyCents = 9e9; })).toThrow(); expect(bad((o: any) => { o.player.moneyCents = 5000; }, false)).toThrow(/integrity/);
    expect(bad((o: any) => { o.player.position.x = 'a'; })).toThrow(); expect(bad((o: any) => { o.player.position.x = null; })).toThrow(); expect(bad((o: any) => { o.player.inventory[0].itemId = 'topovi'; })).toThrow(/Unknown item/);
    expect(bad((o: any) => { o.quests = { x9: {} }; })).toThrow(/Unknown quest/); expect(bad((o: any) => { o.schemaVersion = 99; })).toThrow(/newer/); expect(bad((o: any) => { delete o.world; })).toThrow();
    expect(bad(() => undefined)).not.toThrow();
  });
  it('neispravan uvoz ne dira postojeće mjesto', async () => {
    const m = new SaveManager(new MemRepo()), st = newGameState(3); st.player.moneyCents = 777; await m.save('slot1', st);
    expect(() => parseSave('{"a":1}')).toThrow(); expect((await m.load('slot1'))!.player.moneyCents).toBe(777);
  });
  it('neovisna mjesta, IndexedDB, brisanje i sažetak', async () => {
    const r = await openRepository(); expect(r.kind).toBe('IndexedDB'); const m = new SaveManager(r);
    for (const [k, v] of [['auto', 1], ['slot1', 2], ['slot2', 3], ['slot3', 4]] as const) { const s = newGameState(1); s.player.moneyCents = v * 100; await m.save(k, s); }
    expect((await m.summaries()).map((s) => s!.money)).toEqual(['$1.00', '$2.00', '$3.00', '$4.00']); await m.del('slot2'); expect((await m.summaries())[2]).toBeUndefined();
    expect(summarize('auto', (await m.load('auto'))!).ok).toBe(true);
  });
  it('istodobna spremanja završavaju posljednjim stanjem, a neuspjeh se prijavljuje', async () => {
    const m = new SaveManager(new MemRepo()), a = newGameState(1), b = newGameState(1); a.player.moneyCents = 1; b.player.moneyCents = 2;
    await Promise.all([m.save('auto', a), m.save('auto', b)]); expect((await m.load('auto'))!.player.moneyCents).toBe(2);
    const f = new MemRepo(); f.put = async () => { throw new Error('quota'); }; await expect(new SaveManager(f).save('auto', a)).rejects.toThrow('quota');
  });
  it('oštećeno mjesto ne ruši popis', async () => { const r = new MemRepo(), m = new SaveManager(r); await r.put('slot1', { nije: 1 } as never); await m.save('auto', newGameState(1)); const s = await m.summaries(); expect(s[0]!.ok).toBe(true); expect(s[1]!.ok).toBe(false); });
  it('dvadeset učitavanja ne umnaža entitete ni nagrade', () => {
    let b = new Bot(); b.travel('last_ember'); b.wait(1); const n = b.g.actors.filter((a) => a.def && !a.ride).length, m = b.g.s.player.moneyCents;
    for (let i = 0; i < 20; i++) { b = new Bot(toState(parseSave(JSON.stringify(serialize(b.g.s, 'slot1'))))); b.wait(0.5); }
    expect(b.g.actors.filter((a) => a.def && !a.ride).length).toBe(n); expect(b.g.s.player.moneyCents).toBe(m); expect(new Set(b.g.actors.map((a) => a.id)).size).toBe(b.g.actors.length);
  });
});
describe('postavke', () => {
  it('neispravne vrijednosti se odbacuju', () => { expect(sanitize('x')).toEqual(defaults()); const s = sanitize({ master: 9, sens: NaN, quality: 'cinematic', invertY: true }); expect([s.master, s.sens, s.quality, s.invertY]).toEqual([1, 1, 'medium', true]); });
  it('zauzeta tipka se zamijeni', () => { const s = defaults(); rebind(s, 'map', 'KeyE'); expect([s.keys.map, s.keys.interact]).toEqual(['KeyE', 'KeyM']); });
});
describe('dugotrajan rad', () => {
  it('deset minuta mirovanja: bez dvostrukih likova, NaN-a i curenja', () => {
    const b = new Bot(); b.maxMs = 60000; b.travel('last_ember'); const t0 = b.g.time; let max = 0;
    while (b.g.time - t0 < 600) { b.g.update(DT, NO_INTENT); max = Math.max(max, b.g.actors.length); if (b.g.downed) b.g.rescue(); }
    b.check(); expect(max).toBeLessThan(240); expect(new Set(b.g.actors.map((a) => a.id)).size).toBe(b.g.actors.length); expect(b.g.debug.filter((d) => d.startsWith('NaN'))).toEqual([]);
  });
});
