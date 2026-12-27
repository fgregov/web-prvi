import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newGameState, SCHEMA_VERSION, type GameSave } from '../state';
import { MemRepo, SaveManager, checksum, migrateSave, parseSave, serialize, toState, validateSave } from '../systems/SaveSystem';
import { Bot } from './bot';

const dir = new URL('./fixtures/v1/', import.meta.url), names = ['fresh', 'm01-saloon', 'm02-mounted', 'campaign-done'];
const text = (n: string) => fs.readFileSync(new URL(n + '.json', dir), 'utf8'), raw = (n: string) => JSON.parse(text(n)) as any;
const CRO = /[čćšžđ]|Dan \d|Kraj:/i;

describe('schema 1 → 2 migration on genuine v1.0 saves', () => {
  for (const n of names) it(`${n}: everything the player had is preserved`, () => {
    const a = raw(n), b = parseSave(text(n)) as any;
    expect(a.schemaVersion).toBe(1); expect(b.schemaVersion).toBe(SCHEMA_VERSION); expect(b.checksum).toBe(checksum(b));
    for (const k of ['world', 'campaign', 'horses', 'reputation', 'law', 'encounters', 'shops', 'completedRewardKeys', 'escort', 'waypoint', 'cooldowns', 'discoveries', 'trackedQuest', 'mini', 'createdAt', 'updatedAt']) expect(b[k], k).toEqual(a[k]);
    for (const k of Object.keys(a.player)) expect(b.player[k], k).toEqual(a.player[k]);
    for (const k of Object.keys(a.quests)) { const { choiceIds: x, ...q } = a.quests[k], { choiceIds: y, ...r } = b.quests[k]; expect(r).toEqual(q); expect(y.length).toBe(x.length); }
    expect(b.player).toMatchObject({ nourishment: 85, rest: 85, mealBonusUntil: 0 }); expect(b.player.loadout).toContain(b.player.activeWeaponId); expect(b.stays).toEqual({});
    expect(JSON.stringify([b.decisions, Object.values(b.quests).map((q: any) => q.choiceIds)])).not.toMatch(CRO); expect(b.decisions.length).toBe(a.decisions.length);
  });
  it('migrated saves keep playing', () => {
    const b = new Bot(toState(parseSave(text('m01-saloon')))); b.wait(1); b.travel('last_ember'); expect(Object.values(b.g.s.quests).some((q) => q.status === 'active')).toBe(true);
    const m = new Bot(toState(parseSave(text('m02-mounted')))); expect(m.g.s.player.mounted).toBe(true); m.wait(2); expect(m.g.s.waypoint).toEqual({ x: -470, z: 370 });
    const d = new Bot(toState(parseSave(text('campaign-done')))); d.wait(2); expect(d.g.s.campaign.campaignCompleted).toBe(true); expect(d.g.s.player.weapons.length).toBeGreaterThan(1);
  });
  it('a tampered or broken v1 save is rejected and never altered', () => {
    const a = raw('fresh'); a.player.moneyCents = 999999; const before = JSON.stringify(a); expect(() => validateSave(a)).toThrow(/integrity/); expect(JSON.stringify(a)).toBe(before);
    const b = raw('fresh'); b.player.hp = 900; b.checksum = checksum(b); expect(() => validateSave(b)).toThrow(/hp/);
    const c = raw('fresh'); c.schemaVersion = SCHEMA_VERSION + 1; expect(() => migrateSave(c)).toThrow(/newer/);
  });
  it('the untouched original is kept as a backup when a slot is first rewritten', async () => {
    const r = new MemRepo(), m = new SaveManager(r), a = raw('campaign-done') as GameSave; await r.put('slot1', a);
    const s = (await m.load('slot1'))!; expect(await r.get('slot1')).toEqual(a);
    await m.save('slot1', toState(s)); expect(((await r.get('slot1')) as GameSave).schemaVersion).toBe(SCHEMA_VERSION); expect(await r.get('slot1:v1')).toEqual(a); expect(((await r.get('slot1')) as GameSave).createdAt).toBe(a.createdAt);
    await m.save('slot1', newGameState(1)); expect(await r.get('slot1:v1')).toEqual(a);
  });
  it('export and import of a migrated save round-trips', () => { const s = parseSave(text('campaign-done')); expect(toState(parseSave(JSON.stringify(serialize(toState(s), 'slot2'))))).toEqual(toState(s)); });
});
