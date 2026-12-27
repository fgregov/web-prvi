import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newGameState, SCHEMA_VERSION, type GameSave } from '../state';
import { MemRepo, SaveManager, checksum, migrateSave, parseSave, serialize, toState, validateSave } from '../systems/SaveSystem';
import { Bot, world } from './bot';
import { BUILDINGS } from '../world/layout';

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

describe('schema 2 → 3 migration on genuine v1.1 saves', () => {
  const two = (n: string) => fs.readFileSync(new URL('./fixtures/v2/' + n + '.json', import.meta.url), 'utf8');
  for (const n of ['fresh', 'm01-saloon', 'campaign-done']) it(`${n}: every old value survives and the new ones are neutral`, () => {
    const a = JSON.parse(two(n)), b = parseSave(two(n)) as any; expect(a.schemaVersion).toBe(2); expect(b.schemaVersion).toBe(SCHEMA_VERSION); expect(b.checksum).toBe(checksum(b));
    for (const k of Object.keys(a)) if (!['schemaVersion', 'checksum'].includes(k)) expect(b[k], k).toEqual(a[k]);
    expect(b.expansion).toMatchObject({ evidenceIds: [], outcome: '', completed: false, endingId: '' }); expect(b.met).toEqual([]); expect(b.topics).toEqual([]);
    const g = new Bot(toState(b)).g; expect(g.available('m10')).toBe(n === 'campaign-done'); expect(g.s.quests['m10']!.status).toBe(n === 'campaign-done' ? 'available' : 'locked');
  });
  it('an old position inside a new building moves to open ground in the same place', () => {
    for (const b of BUILDINGS.filter((x) => x.poi === 'last_ember')) { const s = toState(parseSave(two('fresh'))); s.player.position = { x: b.x, y: 0, z: b.z }; const g = new Bot(s).g, p = g.s.player.position; expect(world.walkable(p.x, p.z, 0.4), b.id).toBe(true); expect(Math.hypot(p.x - b.x, p.z - b.z), b.id).toBeLessThan(20); expect(world.poiAt(p.x, p.z)?.id).toBe('last_ember'); }
  });
  it('keeps the untouched 1.1 record, and leaves a damaged one alone', async () => {
    const r = new MemRepo(), m = new SaveManager(r), a = JSON.parse(two('campaign-done')) as GameSave; await r.put('slot2', a); const s = (await m.load('slot2'))!; await m.save('slot2', toState(s)); expect(await r.get('slot2:v2')).toEqual(a); expect(((await r.get('slot2')) as GameSave).schemaVersion).toBe(SCHEMA_VERSION);
    const bad = JSON.parse(two('fresh')); bad.player.moneyCents += 1; const text = JSON.stringify(bad); expect(() => parseSave(text)).toThrow(/integrity/); expect(JSON.stringify(bad)).toBe(text);
  });
});

describe('schema 3 → 4 migration on genuine v1.2 saves', () => {
  const three = (n: string) => fs.readFileSync(new URL('./fixtures/v3/' + n + '.json', import.meta.url), 'utf8');
  for (const n of ['fresh', 'm01-town', 'mounted', 'campaign-done', 'm10-active']) it(`${n}: everything survives, and the game goes on where it stopped`, () => {
    const a = JSON.parse(three(n)), b = parseSave(three(n)) as any; expect(a.schemaVersion).toBe(3); expect(b.schemaVersion).toBe(4); expect(b.checksum).toBe(checksum(b));
    for (const k of Object.keys(a)) if (!['schemaVersion', 'checksum'].includes(k)) expect(b[k], k).toEqual(a[k]);
    const bot = new Bot(toState(b)), g = bot.g, p = g.s.player.position; bot.wait(1); expect(Math.hypot(p.x - a.player.position.x, p.z - a.player.position.z)).toBeLessThan(6); expect(world.walkable(p.x, p.z, 0.4)).toBe(true);
    expect(g.s.player.mounted).toBe(a.player.mounted); expect(g.available('o_lamp')).toBe(true); for (const q of Object.keys(a.quests)) if (a.quests[q].status !== 'locked') expect(g.s.quests[q]!.status, q).toBe(a.quests[q].status);
    expect(parseSave(JSON.stringify(serialize(g.s, 'slot1'))).quests['o_lamp']).toBeTruthy();
  });
  it('keeps the untouched 1.2 record, and leaves a damaged one alone', async () => {
    const r = new MemRepo(), m = new SaveManager(r), a = JSON.parse(three('m10-active')) as GameSave; await r.put('slot3', a); const s = (await m.load('slot3'))!; await m.save('slot3', toState(s)); expect(await r.get('slot3:v3')).toEqual(a);
    const bad = JSON.parse(three('fresh')); bad.player.moneyCents += 1; expect(() => parseSave(JSON.stringify(bad))).toThrow(/integrity/);
  });
});
