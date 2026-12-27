import { describe, expect, it } from 'vitest';
import { FOLK } from '../content/folk';
import { INNS } from '../content/inns';
import { WEAPONS } from '../content/items';
import { NPCS } from '../content/npcs';
import { STATIONS } from '../content/stations';
import { newGameState } from '../state';
import { bedAt, bedside } from '../systems/LodgingSystem';
import { parseSave, serialize, toState } from '../systems/SaveSystem';
import { STRIDE, gaitFor, type Sim } from '../systems/Sim';
import { NO_INTENT } from '../systems/types';
import { BUILDINGS } from '../world/layout';
import { POIS } from '../world/worldDefinition';
import { Bot, DT, nav, world } from './bot';

const mk = (h = 10, cents = 50000) => { const s = newGameState(5); s.world.timeMinutes = h * 60; s.player.moneyCents = cents; return new Bot(s); };
const at = (g: Sim, x: number, z: number, yaw = 0) => { g.teleport(x, z); g.s.player.yaw = yaw; };
const poiAt = (g: Sim, id: string) => { const p = POIS.find((q) => q.id === id)!; at(g, p.safe[0], p.safe[1]); };
const sfx = (g: Sim) => { const l: string[] = []; g.bus.on('sfx', (e) => l.push(e.id)); return l; };
const beside = (b: Bot, dx = 1.6, dz = 0) => { const h = b.g.horse(); at(b.g, h.x + dx, h.z + dz); };

describe('mounting and gaits', () => {
  it('takes time, commits once, ignores a second F and plays each cue once', () => {
    const b = mk(), g = b.g, l = sfx(g); at(g, -120, 120); g.bringHorse(); beside(b);
    expect(g.toggleMount()).toBe(true); expect(g.s.player.mounted).toBe(false); for (let i = 0; i < 10; i++) { expect(g.toggleMount()).toBe(false); g.update(DT, { ...NO_INTENT, mx: 1 }); }
    b.wait(1.5); expect(g.s.player.mounted).toBe(true); expect([g.s.player.position.x, g.s.player.position.z]).toEqual([g.horse().x, g.horse().z]);
    for (const c of ['leather', 'stirrup', 'mount']) expect(l.filter((x) => x === c).length, c).toBe(1);
    expect(g.toggleMount()).toBe(true); expect(g.toggleMount()).toBe(false); b.wait(1.5); expect(g.s.player.mounted).toBe(false); expect(l.filter((x) => x === 'land').length).toBe(1);
  });
  it('uses the free flank, and a hit before the saddle cancels safely', () => {
    const b = mk(), g = b.g; at(g, -120, 120); g.bringHorse();
    for (const s of [1, -1]) { const h = g.horse(); at(g, h.x + Math.cos(h.yaw) * 1.5 * s, h.z - Math.sin(h.yaw) * 1.5 * s); g.toggleMount(); expect(g.transition!.side).toBe(s); b.wait(0.3); g.combat.hurtPlayer(5); expect(g.transition).toBeNull(); expect(g.s.player.mounted).toBe(false); expect(world.walkable(b.p.x, b.p.z, 0.35)).toBe(true); }
  });
  it('a save made during a transition is a valid, settled save', () => {
    const b = mk(), g = b.g; at(g, -120, 120); g.bringHorse(); beside(b); g.toggleMount(); b.wait(0.4);
    const a = new Bot(toState(parseSave(JSON.stringify(serialize(g.s, 'slot1'))))); expect(a.g.s.player.mounted).toBe(false); expect(a.g.transition).toBeNull(); b.wait(1.2); g.toggleMount(); b.wait(0.3);
    const c = new Bot(toState(parseSave(JSON.stringify(serialize(g.s, 'slot1'))))); expect(c.g.s.player.mounted).toBe(true); c.wait(1);
  });
  it('dismounting beside a wall never lands inside it', () => {
    for (const [x, z] of [[-21.6, 33], [2, 33.2], [-36, 47.4], [23, 46.6]] as const) { const b = mk(), g = b.g; at(g, x, z); g.bringHorse(); const h = g.horse(); beside(b); g.toggleMount(); b.wait(1.7); if (!g.s.player.mounted) continue; void h; g.toggleMount(); b.wait(2); expect(world.walkable(b.p.x, b.p.z, 0.34), `${x},${z}`).toBe(true); }
  });
  it('gaits follow speed, and strides cover the ground they claim', () => {
    expect([0, 1.9, 4.2, 7, 12].map(gaitFor)).toEqual(['idle', 'walk', 'trot', 'canter', 'gallop']); expect(STRIDE.gallop).toBeGreaterThan(STRIDE.canter);
    const b = mk(), g = b.g; at(g, -120, 120); g.bringHorse(); beside(b); g.toggleMount(); b.wait(1.6); const seen = new Set<string>();
    for (let i = 0; i < 2 / DT; i++) { g.update(DT, { ...NO_INTENT, mx: 1, walk: true }); seen.add(g.gait); } for (let i = 0; i < 4 / DT; i++) { g.update(DT, { ...NO_INTENT, mx: 1, sprint: i > 60 }); seen.add(g.gait); }
    for (const q of ['walk', 'trot', 'canter', 'gallop']) expect(seen.has(q), q).toBe(true);
  });
  it('one call gives one whistle and then one answer; mashing the key does not stack', () => {
    const b = mk(), g = b.g, l = sfx(g); at(g, -120, 120); const h = g.horse(); h.x = -100; h.z = 140; for (let i = 0; i < 8; i++) g.callHorse(); expect(l.filter((x) => x === 'whistle').length).toBe(1); expect(l).not.toContain('neigh'); b.wait(2); expect(l.filter((x) => x === 'neigh' || x === 'snort').length).toBe(1);
  });
});

describe('daily life', () => {
  const run = (b: Bot, s: number) => { b.maxMs = 60000; for (let i = 0; i < s / DT; i++) b.g.update(DT, NO_INTENT); };
  it('every work spot can be reached and lies outside walls', () => {
    const bad: string[] = [];
    for (const s of STATIONS) { const p = POIS.find((q) => q.id === s.poi)!; for (const [x, z] of s.pts ?? [[s.x, s.z]]) { const path = nav.local(p, p.safe[0], p.safe[1], x!, z!), e = path?.[path.length - 1]; if (!e || Math.hypot(e[0] - x!, e[1] - z!) > 1.9) bad.push(`${s.id} ${x!.toFixed(1)},${z!.toFixed(1)} ${e ? Math.hypot(e[0] - x!, e[1] - z!).toFixed(1) : 'none'}`); } }
    expect(bad).toEqual([]);
  });
  it('town and farm populations reach their targets at midday', () => {
    const count = (id: string) => { const b = mk(11); poiAt(b.g, id); run(b, 3); const p = POIS.find((q) => q.id === id)!; return b.g.actors.filter((a) => a.kind === 'human' && !a.hidden && !a.ride && !a.foe && Math.hypot(a.x - p.x, a.z - p.z) < p.r + 12).length; };
    const n = Object.fromEntries(['last_ember', 'copper_bend', 'mercy_station', 'willow_crossing', 'bellweather', 'sweetwater', 'tanner', 'halfway'].map((id) => [id, count(id)]));
    console.log('population', JSON.stringify(n));
    expect(n['last_ember']).toBeGreaterThanOrEqual(24); expect(n['last_ember']).toBeLessThanOrEqual(36); expect(n['copper_bend']).toBeGreaterThanOrEqual(12); expect(n['copper_bend']).toBeLessThanOrEqual(20); expect(n['mercy_station']).toBeGreaterThanOrEqual(5); expect(n['mercy_station']).toBeLessThanOrEqual(10);
    for (const f of ['willow_crossing', 'bellweather', 'sweetwater', 'tanner']) { expect(n[f], f).toBeGreaterThanOrEqual(3); expect(n[f], f).toBeLessThanOrEqual(7); }
  });
  it('a spot is never shared, over a whole simulated day', () => {
    const b = mk(5); poiAt(b.g, 'last_ember'); b.maxMs = 60000; let work = 0, peak = 0;
    for (let i = 0; i < 1300 / DT; i++) {
      b.g.update(DT, NO_INTENT);
      if (i % 90) continue;
      const held = b.g.actors.filter((a) => a.station).map((a) => a.station); expect(new Set(held).size).toBe(held.length); const s = b.g.life.stats(); work = Math.max(work, s.working); peak = Math.max(peak, b.g.actors.length);
      for (const [k, r] of b.g.life.reserved) expect(b.g.actor(r.by)?.station === k || b.g.time > 0).toBe(true);
    }
    expect(work).toBeGreaterThan(8); expect(peak).toBeLessThan(130); expect(new Set(b.g.actors.map((a) => a.id)).size).toBe(b.g.actors.length);
  }, 60000);
  it('two people asking for one spot: exactly one gets it, and leaving frees it', () => {
    const g = mk().g, l = g.life, id = STATIONS[0]!.id; expect(l.reserve(id, 'x1', 60)).toBe(true); expect(l.reserve(id, 'x2', 60)).toBe(false); l.release(id, 'x2'); expect(l.reserve(id, 'x2', 60)).toBe(false); l.releaseBy('x1'); expect(l.reserve(id, 'x2', 60)).toBe(true);
  });
  it('shots scatter residents, who drop their work and later return', () => {
    const b = mk(11), g = b.g; poiAt(g, 'bellweather'); run(b, 6); const a = g.actors.find((q) => q.folk && q.act && !world.buildingAt(q.x, q.z))!; at(g, a.x + 6, a.z); g.noise(a.x + 6, a.z, 60); expect(a.st).toBe('flee'); expect(a.station).toBeUndefined(); run(b, 50); expect(a.st).not.toBe('flee'); expect(a.station ?? a.goal).toBeTruthy();
  });
  it('night empties the street, morning fills it again; quest people stay available', () => {
    const b = mk(12), g = b.g; poiAt(g, 'last_ember'); run(b, 2); const day = g.life.stats().visible; g.passTime(14); run(b, 2); const night = g.life.stats().visible; expect(night).toBeLessThan(4); g.passTime(8); run(b, 2); expect(g.life.stats().visible).toBeGreaterThan(day * 0.6);
    for (const n of NPCS.filter((q) => q.critical && !q.if)) expect(g.actor(n.id)?.hidden, n.id).toBe(false);
  });
  it('leaving a place releases its people and spots', () => { const b = mk(12), g = b.g; poiAt(g, 'last_ember'); run(b, 2); expect(g.life.reserved.size).toBeGreaterThan(5); poiAt(g, 'pineglass'); run(b, 2); expect(g.actors.filter((a) => a.folk && a.poi === 'last_ember').length).toBe(0); expect([...g.life.reserved.values()].every((r) => g.actor(r.by))).toBe(true); });
  it('people do not stand inside one another', () => {
    const b = mk(11), g = b.g; poiAt(g, 'last_ember'); run(b, 10); const bad = new Map<string, number>();
    for (let k = 0; k < 40; k++) { run(b, 1); const l = g.actors.filter((a) => a.kind === 'human' && !a.hidden && !a.ride && Math.hypot(a.x, a.z - 40) < 90); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const k2 = l[i]!.id + '+' + l[j]!.id; bad.set(k2, Math.hypot(l[i]!.x - l[j]!.x, l[i]!.z - l[j]!.z) < 0.3 ? (bad.get(k2) ?? 0) + 1 : 0); } expect([...bad].filter(([, n]) => n >= 6), 'second ' + k).toEqual([]); }
  }, 60000);
  it('a resident moves between several jobs and places during a day', () => {
    const b = mk(6.5), g = b.g; b.maxMs = 60000; poiAt(g, 'bellweather'); const seen = new Map<string, Set<string>>();
    for (let h = 0; h < 14; h++) for (let k = 0; k < 6; k++) { run(b, 10); for (const a of g.actors) if (a.folk && a.station && a.poi === 'bellweather') { if (!seen.has(a.id)) seen.set(a.id, new Set()); seen.get(a.id)!.add(a.station); } }
    expect(seen.size).toBeGreaterThanOrEqual(3); expect(Math.max(...[...seen.values()].map((v) => v.size))).toBeGreaterThanOrEqual(3); expect([...seen.values()].filter((v) => v.size >= 2).length).toBeGreaterThanOrEqual(2);
  }, 60000);
  it('a resident trapped in a wall finds the way out or is set down at the goal', () => {
    const b = mk(11), g = b.g; poiAt(g, 'last_ember'); run(b, 4); const a = g.actors.find((q) => q.folk && q.path.length)! ?? g.actors.find((q) => q.folk)!; const w = BUILDINGS.find((q) => q.id === 'church')!;
    a.x = w.x; a.z = w.z; a.path = [[w.x + 30, w.z]]; a.pi = 0; a.st = 'travel'; a.goal = 'station'; run(b, 40); expect(world.walkable(a.x, a.z, 0.2)).toBe(true); expect(a.tries).toBeLessThan(20);
  });
  it('a story character who wandered off can still be found, marked and spoken to', () => {
    const b = mk(11), g = b.g; poiAt(g, 'last_ember'); run(b, 1); const m = g.actor('miriam')!; m.x = -300; m.z = 100; m.path = []; run(b, 30); const q = NPCS.find((n) => n.id === 'miriam')!; expect(m.hidden).toBe(false);
    const pos = g.quests.tracked()?.objectives[0]?.pos; if (pos) expect(Math.min(Math.hypot(pos[0] - m.x, pos[1] - m.z), Math.hypot(m.x - q.work[0], m.z - q.work[1]))).toBeLessThan(6); g.talkTo(m); expect(g.dialogue).toBeTruthy();
  });
  it('IDs are unique and nobody shares a name with a story character', () => { const ids = [...NPCS, ...FOLK].map((f) => f.id), names = [...NPCS, ...FOLK].map((f) => f.name); expect(new Set(ids).size).toBe(ids.length); expect(new Set(names).size).toBe(names.length); });
});

describe('wellbeing, food and lodging', () => {
  it('drains only with played time, within limits, and scales stamina recovery gently', () => {
    const b = mk(), g = b.g, p = g.s.player; const n = p.nourishment; b.wait(60); expect(p.nourishment).toBeLessThan(n); expect(p.nourishment).toBeGreaterThan(n - 6);
    p.nourishment = p.rest = 100; expect(g.well.staminaRegenMultiplier()).toBeCloseTo(1); p.mealBonusUntil = g.minutes() + 60; expect(g.well.staminaRegenMultiplier()).toBe(1.1); p.nourishment = p.rest = 0; p.mealBonusUntil = 0; expect(g.well.staminaRegenMultiplier()).toBe(0.65); g.well.drain(1e6); expect([p.nourishment, p.rest]).toEqual([0, 0]); b.wait(5); expect(g.downed).toBe(false); expect(p.hp).toBe(100);
  });
  it('hungry and tired is slower, not impossible', () => {
    const regen = (v: number) => { const b = mk(), p = b.g.s.player; p.nourishment = p.rest = v; p.stamina = 0; b.wait(4); return p.stamina; }; const a = regen(100), c = regen(0); expect(c).toBeGreaterThan(a * 0.55); expect(c).toBeLessThan(a * 0.75);
  });
  it('a meal is paid once and feeds once; packed food needs room; double use eats one', () => {
    const b = mk(10, 1000), g = b.g, p = g.s.player; p.nourishment = 30; expect(g.well.eatHere('stew').ok).toBe(true); expect(p.moneyCents).toBe(700); expect(p.nourishment).toBeCloseTo(60, 0); const u = p.mealBonusUntil; g.well.eatHere('stew'); expect(p.mealBonusUntil - u).toBeLessThan(61);
    p.moneyCents = 100; const s = JSON.stringify(g.s.player); expect(g.well.eatHere('roast').ok).toBe(false); expect(JSON.stringify(g.s.player)).toBe(s);
    p.moneyCents = 5000; p.inventory = Array.from({ length: 24 }, () => ({ itemId: 'bandage', quantity: 10 })); const f = JSON.stringify(g.s.player); expect(g.well.buyToCarry('packed').ok).toBe(false); expect(JSON.stringify(g.s.player)).toBe(f);
    p.inventory = [{ itemId: 'packed_meal', quantity: 1 }]; p.nourishment = 20; expect(g.eco.use('packed_meal').ok).toBe(true); expect(g.eco.use('packed_meal').ok).toBe(false); expect(p.nourishment).toBeCloseTo(55, 0);
  });
  it('broke players can still eat, once a day', () => { const g = mk(10, 50).g, p = g.s.player; p.nourishment = 10; expect(g.well.charity().ok).toBe(true); expect(p.moneyCents).toBe(50); p.nourishment = 10; expect(g.well.charity().ok).toBe(false); });
  it('every advertised room has a bed that can be reached', () => {
    for (const d of Object.values(INNS)) for (const r of d.rooms) { const q = bedAt(r.bed), poi = POIS.find((p) => p.id === BUILDINGS.find((x) => x.id === d.building)!.poi)!, near = bedside(world, r.bed), path = nav.local(poi, poi.safe[0], poi.safe[1], near[0], near[1])!, e = path[path.length - 1]!; expect(Math.hypot(e[0] - q.x, e[1] - q.z), r.id).toBeLessThan(2.6); expect(world.buildingAt(near[0], near[1])?.id).toBe(d.building); }
  });
  it('rent once, sleep once: money, clock and body change exactly once', () => {
    const b = mk(21, 2000), g = b.g, p = g.s.player; p.rest = 20; p.hp = 40; const q = bedAt('h1'); at(g, ...bedside(world, 'h1')); void q; const free = INNS['hotel']!.rooms.find((r) => g.lodge.status('hotel', r) === 'available')!;
    expect(g.lodge.sleep('hotel', 8).ok).toBe(false); expect(g.lodge.rent('hotel', free.id).ok).toBe(true); expect(p.moneyCents).toBe(2000 - free.priceCents); expect(g.lodge.rent('hotel', free.id).ok).toBe(false); expect(p.moneyCents).toBe(2000 - free.priceCents);
    const bed = bedAt(free.bed); at(g, ...bedside(world, free.bed)); void bed; const v = g.lodge.preview('hotel', 8), t = g.minutes(); expect(g.lodge.sleep('hotel', 8).ok).toBe(true); expect(g.minutes() - t).toBeCloseTo(480, 5); expect(g.clock()).toBe(v.wake); expect(p.rest).toBeGreaterThan(95); expect([p.hp, p.stamina]).toEqual([100, 100]); expect(world.walkable(b.p.x, b.p.z, 0.4)).toBe(true); expect(p.moneyCents).toBe(2000 - free.priceCents);
    const r = new Bot(toState(parseSave(JSON.stringify(serialize(g.s, 'auto'))))); expect(r.g.minutes()).toBe(g.minutes()); expect(r.g.lodge.stay('hotel')?.room).toBe(free.id); g.passTime(24); expect(g.lodge.stay('hotel')).toBeUndefined();
  });
  it('refusals leave everything untouched', () => {
    const b = mk(21, 100), g = b.g, snap = () => JSON.stringify([g.s.player, g.s.stays, g.s.world.timeMinutes]), s = snap(); expect(g.lodge.rent('hotel', 'h1').ok || g.lodge.rent('hotel', 'h2').ok || g.lodge.rent('hotel', 'h3').ok).toBe(false); expect(snap()).toBe(s);
    g.s.player.moneyCents = 5000; g.s.law.wantedLevel = 1; const w = snap(); for (const r of INNS['inn']!.rooms) expect(g.lodge.rent('inn', r.id).ok).toBe(false); expect(snap()).toBe(w); g.s.law.wantedLevel = 0;
    let occ: [string, string] | undefined; for (let d = 1; d < 30 && !occ; d++) { g.s.world.dayIndex = d; for (const r of INNS['hotel']!.rooms) if (g.lodge.occupied('hotel', r.id)) occ = ['hotel', r.id]; expect(INNS['hotel']!.rooms.some((r) => !g.lodge.occupied('hotel', r.id))).toBe(true); } const m = g.s.player.moneyCents; expect(g.lodge.rent(occ![0], occ![1])).toEqual({ ok: false, why: 'Room Unavailable' }); expect(g.s.player.moneyCents).toBe(m);
  });
});

describe('gunsmith', () => {
  it('sells each weapon once, never equips on its own, and the choice survives a save', () => {
    const b = mk(12, 100000), g = b.g, p = g.s.player; p.nourishment = 77;
    for (const id of ['trail_warden', 'iron_creek', 'silver_ridge', 'black_mesa']) { const m = p.moneyCents; expect(g.eco.buy('gunsmith', id).ok, id).toBe(true); expect(p.moneyCents).toBeLessThan(m); const n = p.moneyCents; expect(g.eco.buy('gunsmith', id).ok).toBe(false); expect(p.moneyCents).toBe(n); }
    expect(p.activeWeaponId).toBe('ember_six'); expect(p.loadout).toEqual(['ember_six', 'trail_warden', 'iron_creek']); g.combat.equip('silver_ridge'); expect(p.activeWeaponId).toBe('silver_ridge'); expect(p.loadout).toEqual(['silver_ridge', 'trail_warden', 'iron_creek']); expect(g.combat.weapon()).toBe(WEAPONS['silver_ridge']);
    const s = toState(parseSave(JSON.stringify(serialize(g.s, 'slot3')))); expect(s.player.weapons).toEqual(p.weapons); expect(s.player.loadout).toEqual(p.loadout); expect(s.player.nourishment).toBe(77);
  });
  it('is closed at night and refuses empty pockets', () => { const g = mk(2, 100000).g; expect(g.eco.buy('gunsmith', 'iron_creek').ok).toBe(false); const h = mk(12, 100).g, s = JSON.stringify(h.s.player); expect(h.eco.buy('gunsmith', 'iron_creek').ok).toBe(false); expect(JSON.stringify(h.s.player)).toBe(s); });
  it('no new weapon outclasses the rest', () => { const dps = Object.values(WEAPONS).map((w) => (w.damage * w.cap) / ((w.cap - 1) * w.cd + w.reload)); expect(Math.max(...dps) / Math.min(...dps)).toBeLessThan(2.1); });
});
describe('farm work', () => {
  it('one load is paid once', () => { const b = mk(9), g = b.g; g.openNode('load_bw'); g.choose(0); expect(g.flag('load_bw')).toBe(true); const m = g.s.player.moneyCents; g.openNode('sold_bw'); g.choose(0); expect(g.s.player.moneyCents).toBe(m + 600); g.openNode('sold_bw'); g.choose(0); expect(g.s.player.moneyCents).toBe(m + 600); expect(g.cooldownReady('load_bw')).toBe(false); });
});
