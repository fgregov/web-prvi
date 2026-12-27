import { describe, expect, it } from 'vitest';
import { newGameState } from '../state';
import { Bot, DT, world } from './bot';
import { ITEMS, AMMO, SHOPS, WEAPONS } from '../content/items';
import { computeEnding, type EndingInput } from '../content/endings';
import { NO_INTENT } from '../systems/types';
import type { Sim } from '../systems/Sim';
import { MAIN_ORDER, QUESTS } from '../content/quests';

const mk = (h = 10) => { const s = newGameState(5); s.world.timeMinutes = h * 60; return new Bot(s); };
const at = (g: Sim, x: number, z: number, yaw = 0) => { g.teleport(x, z); g.s.player.yaw = yaw; };
const foe = (g: Sim, x: number, z: number, hp = 60) => g.addActor({ id: 'tfoe', kind: 'human', name: 'Meta', faction: 'outlaw', x, z, hp, hostile: true, range: 20, dmg: 5, foe: { id: 'tfoe', name: 'Meta', x, z, hp, dmg: 5, range: 20, look: { skin: 1, coat: 1, pants: 1, hair: 1 } }, look: { skin: 1, coat: 1, pants: 1, hair: 1 } });

describe('ekonomija i inventar', () => {
  it('kupnja je atomska: neuspjeh ne mijenja ništa', () => {
    const g = mk().g; g.s.player.moneyCents = 299;
    const before = JSON.stringify([g.s.player, g.eco.stock('miller')]);
    expect(g.eco.buy('miller', 'ammo').ok).toBe(false);
    expect(g.eco.buy('miller', 'bandage', 0).ok).toBe(false); expect(g.eco.buy('miller', 'bandage', -3).ok).toBe(false); expect(g.eco.buy('miller', 'bandage', 1.5).ok).toBe(false);
    expect(g.eco.buy('miller', 'nepostoji').ok).toBe(false); expect(g.eco.sell('miller', 'sage', 1).ok).toBe(false);
    expect(JSON.stringify([g.s.player, g.eco.stock('miller')])).toBe(before);
  });
  it('kupnja i prodaja mijenjaju novac, zalihu i robu točno jednom', () => {
    const g = mk().g, st = g.eco.stock('miller'), p = g.s.player; p.moneyCents = 5000;
    const c = g.eco.buyPrice('bandage'), n = st['bandage']!;
    expect(g.eco.buy('miller', 'bandage', 3).ok).toBe(true);
    expect([p.moneyCents, g.count('bandage'), st['bandage']]).toEqual([5000 - 3 * c, 5, n - 3]);
    expect(g.eco.sell('miller', 'bandage', 5).ok).toBe(true);
    expect([p.moneyCents, g.count('bandage')]).toEqual([5000 - 3 * c + 5 * ITEMS['bandage']!.sell, 0]);
  });
  it('nema arbitraže ni pri najboljoj reputaciji', () => {
    const g = mk().g; g.s.reputation.community = 100;
    for (const d of Object.values(SHOPS)) for (const i of Object.keys(d.sells)) expect(g.eco.buyPrice(i)).toBeGreaterThan(g.eco.sellPrice(i));
  });
  it('zaliha se obnavlja tek sljedećeg dana, a puni inventar odbija kupnju', () => {
    const g = mk().g, p = g.s.player; p.moneyCents = 1e6;
    expect(g.eco.buy('miller', 'tonic', 5).ok).toBe(true); expect(g.eco.buy('miller', 'tonic', 1).ok).toBe(false);
    g.s.world.dayIndex++; expect(g.eco.buy('miller', 'tonic', 1).ok).toBe(true);
    p.inventory = Array.from({ length: 24 }, () => ({ itemId: 'hide_deer', quantity: 10 }));
    const m = p.moneyCents; expect(g.eco.buy('miller', 'meal', 1).ok).toBe(false); expect(p.moneyCents).toBe(m);
    p.reserveAmmo = AMMO.max; expect(g.eco.buy('miller', 'ammo', 1).ok).toBe(false); expect(p.moneyCents).toBe(m);
  });
  it('potrošni predmet se ne troši kad nema učinka', () => {
    const g = mk().g, p = g.s.player;
    expect(g.eco.use('bandage').ok).toBe(false); expect(g.count('bandage')).toBe(2);
    p.hp = 50; expect(g.eco.use('bandage').ok).toBe(true); expect([p.hp, g.count('bandage')]).toEqual([75, 1]);
    p.hp = 90; g.eco.use('bandage'); expect(p.hp).toBe(100);
    p.hp = 0 + 40; expect(g.eco.use('bandage').ok).toBe(false);
    expect(g.eco.use('sage').ok).toBe(false);
  });
  it('trgovina je zatvorena noću i odbija traženog igrača', () => {
    const a = mk(23).g; expect(a.eco.buy('miller', 'ammo').ok).toBe(false);
    const b = mk(12).g; b.s.law.wantedLevel = 2; expect(b.eco.buy('miller', 'ammo').ok).toBe(false);
  });
  it('konj se kupuje jednom i zadržava stanje', () => {
    const g = mk().g; g.s.player.moneyCents = 20000;
    expect(g.eco.buyHorse('dustrunner').ok).toBe(true); expect(g.s.player.moneyCents).toBe(11500); expect(g.eco.buyHorse('dustrunner').ok).toBe(false);
    expect(g.s.horses.owned.length).toBe(2); expect(g.s.horses.active).toBe('dustrunner'); expect(g.eco.setHorse('cinder').ok).toBe(true); expect(g.eco.setHorse('ironhoof').ok).toBe(false);
    expect(g.s.horses.owned.filter((o) => o.mode === 'stabled').length).toBe(1);
  });
});

describe('Tri zvona', () => {
  it('ulog se skida i namiruje točno jednom, protivnik ne ovisi o zamjeni', () => {
    const g = mk().g, p = g.s.player;
    expect(g.cards.start(500).ok).toBe(false); expect(p.moneyCents).toBe(2500);
    const res = new Set<string>();
    for (let i = 0; i < 120; i++) {
      p.moneyCents = 2500; g.cards.start(100); expect(p.moneyCents).toBe(2400); expect(g.cards.start(100).ok).toBe(false);
      const f = [...g.s.mini!.foe]; expect(g.cards.swap(i % 3)).toBe(true); expect(g.cards.swap(0)).toBe(false); expect(g.s.mini!.foe).toEqual(f);
      g.cards.settle(); g.cards.settle(); const r = g.s.mini!.result; res.add(r);
      g.cards.close(); expect(p.moneyCents).toBe(r === 'win' ? 2600 : r === 'draw' ? 2500 : 2400); expect(g.s.mini).toBeNull();
    }
    expect([...res].sort()).toEqual(['draw', 'lose', 'win']);
    p.moneyCents = 0; expect(g.cards.start(0).ok).toBe(true); expect(g.cards.start(50).ok).toBe(false);
  });
});

describe('borba', () => {
  it('jedan pucanj = jedan pogodak = jedan metak, bez obzira na korak simulacije', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      const g = mk().g; at(g, -300, 60); const a = foe(g, -300, 70, 60), y = world.ground(-300, 70) + 1.1; g.s.player.weaponDrawn = true;
      let hits = 0; g.bus.on('hit', () => hits++);
      expect(g.combat.fire([a.x, y, a.z])).toBe(true); expect(g.combat.fire([a.x, y, a.z])).toBe(false);
      expect([hits, a.hp, g.combat.ammo().currentAmmo]).toEqual([1, 60 - WEAPONS['ember_six']!.damage, 5]);
      const n = Math.ceil(0.46 / dt); for (let i = 0; i < n; i++) g.combat.update(dt);
      expect(g.combat.fire([a.x, y, a.z])).toBe(true);
    }
  });
  it('zid zaustavlja metak', () => {
    const g = mk().g; at(g, -13, 38, Math.PI); const a = foe(g, -10, 19), y = world.ground(-10, 19) + 1.1; g.s.player.weaponDrawn = true;
    g.s.player.position.x = -20.5; let kind = ''; g.bus.on('shot', (e) => { kind = e.hit; });
    expect(g.combat.fire([a.x, y, a.z])).toBe(true); expect(kind).toBe('wall'); expect(a.hp).toBe(60);
  });
  it('punjenje prenosi točan broj metaka na kraju, a prekid ne troši ništa', () => {
    const g = mk().g, p = g.s.player, a = g.combat.ammo(); a.currentAmmo = 2; p.reserveAmmo = 3;
    expect(g.combat.reload()).toBe(true); expect(g.combat.reload()).toBe(false); g.combat.update(1); expect([a.currentAmmo, p.reserveAmmo]).toEqual([2, 3]);
    p.weapons.push('copper_carbine'); p.weaponStates['copper_carbine'] = { currentAmmo: 0 }; g.combat.equip('copper_carbine'); g.combat.update(5); expect(p.reserveAmmo).toBe(3);
    g.combat.equip('ember_six'); g.combat.reload(); g.combat.update(5); expect([a.currentAmmo, p.reserveAmmo]).toEqual([5, 0]);
    expect(g.combat.reload()).toBe(false);
  });
  it('nula zdravlja onesposobi jednom; povratak u ambulantu ne briše misije', () => {
    const g = mk().g; let n = 0; g.bus.on('downed', () => n++);
    const q = JSON.stringify(g.s.quests); g.combat.hurtPlayer(500); g.combat.hurtPlayer(500);
    expect([n, g.s.player.hp, g.downed]).toEqual([1, 0, true]);
    g.s.player.moneyCents = 300; g.rescue(); expect(g.downed).toBe(false); expect(g.s.player.moneyCents).toBe(300); expect(JSON.stringify(g.s.quests)).toBe(q); expect(g.s.player.hp).toBeGreaterThan(0);
  });
  it('protivnik gađa kroz otvoren prostor i može pogoditi igrača', () => {
    const g = mk().g; at(g, -300, 60); foe(g, -300, 74); g.s.player.hp = 100;
    for (let i = 0; i < 25 / DT && g.s.player.hp === 100; i++) g.update(DT, NO_INTENT);
    expect(g.s.player.hp).toBeLessThan(100); expect(g.inCombat()).toBe(true);
  });
});

describe('zakon', () => {
  const steal = (g: Sim) => { const w = g.actor('ada')!; at(g, w.x, w.z + 2.5); g.steal('cash', 600); };
  it('svjedok, potjera, predaja; ucjena se naplaćuje iz novčanika', () => {
    const g = mk(12).g; steal(g); expect(g.s.law.wantedLevel).toBe(0);
    for (let i = 0; i < 4 / DT; i++) g.update(DT, NO_INTENT);
    expect(g.s.law.wantedLevel).toBe(1); expect(g.s.law.bountyCents).toBe(600);
    for (let i = 0; i < 60 / DT && !g.law.canSurrender(); i++) g.update(DT, NO_INTENT);
    expect(g.law.canSurrender()).toBe(true); const m = g.s.player.moneyCents; expect(g.law.surrender()).toBe(true);
    expect([g.s.law.wantedLevel, g.s.law.bountyCents, g.s.player.moneyCents]).toEqual([0, 0, m - 600]); expect(g.law.surrender()).toBe(false);
  });
  it('bijeg gasi potjeru, ali ucjena ostaje i plaća se kod Nore', () => {
    const g = mk(12).g; steal(g); for (let i = 0; i < 4 / DT; i++) g.update(DT, NO_INTENT);
    at(g, -300, -80); for (let i = 0; i < 70 / DT && g.s.law.wantedLevel; i++) g.update(DT, NO_INTENT);
    expect(g.s.law.wantedLevel).toBe(0); expect(g.s.law.bountyCents).toBe(600);
    const m = g.s.player.moneyCents; expect(g.law.payFine()).toBe(true); expect([g.s.law.bountyCents, g.s.player.moneyCents]).toEqual([0, m - 600]); expect(g.law.payFine()).toBe(false);
  });
  it('bez svjedoka nema potjernice', () => { const g = mk().g; at(g, -300, -80); expect(g.law.crime('theft')).toBe(false); for (let i = 0; i < 4 / DT; i++) g.update(DT, NO_INTENT); expect(g.s.law.wantedLevel).toBe(0); });
});

describe('misije', () => {
  it('rano pronađen E1 priznaje se kad etapa počne', () => {
    const b = mk(), g = b.g; g.evidence('E1'); g.evidence('E1'); expect(g.s.campaign.evidenceIds).toEqual(['E1']);
    b.travel('last_ember'); b.wait(1); b.talk('miriam', ['Eleanor']); b.use('envelope'); expect(g.done('m01')).toBe(true);
    b.travel('copper_bend'); b.talk('clara', ['mentioned', 'Only if', 'permission']); expect(g.stage('m02', 's3')).toBe(true);
  });
  it('nagrada se isplaćuje jednom i ponovljeni događaj ne preskače etape', () => {
    const b = mk(), g = b.g; for (let i = 0; i < 5; i++) g.emit('obj:envelope'); expect(g.s.quests['m01']!.stageId).toBe('s1');
    b.travel('last_ember'); b.wait(1); b.talk('miriam', ['Eleanor']); b.use('envelope'); const m = g.s.player.moneyCents;
    for (let i = 0; i < 5; i++) { g.emit('obj:envelope'); g.emit('talk:miriam:m01'); } expect(g.s.player.moneyCents).toBe(m); expect(g.s.completedRewardKeys.filter((k) => k === 'quest:m01#1').length).toBe(1);
  });
  it('sve glavne misije imaju valjane sljedeće etape', () => { for (const id of MAIN_ORDER) for (const s of QUESTS[id]!.stages) if (typeof s.next === 'string') expect(QUESTS[id]!.stages.some((x) => x.id === s.next)).toBe(true); });
  it('završeci su međusobno isključivi i uvijek određeni', () => {
    const seen = new Set<string>();
    for (const conf of ['arrest', 'exposed', 'revenge'] as const) for (const rec of ['law', 'public', 'community'] as const) for (const n of [3, 4, 6]) for (const c of [0, 29, 30, 80]) for (const al of [0, 2, 3]) {
      const i: EndingInput = { campaign: { evidenceIds: (['E1', 'E2', 'E3', 'E4', 'E5', 'E6'] as const).slice(0, n), safeGroup: true, protectedWitness: true, lawSupport: false, confrontationOutcome: conf, partner: 'none', finalEvidenceRecipient: rec, campaignCompleted: false, endingId: '' }, reputation: { community: c, law: 0, company: 0 }, allies: al };
      const e = computeEnding(i); seen.add(e); if (conf === 'revenge') expect(e).toBe('bez_mira');
    }
    expect(seen.size).toBe(4);
    expect(() => computeEnding({ campaign: { ...newGameState(1).campaign }, reputation: { community: 0, law: 0, company: 0 }, allies: 0 })).toThrow();
  });
});

describe('konj', () => {
  it('poziv, uzjahivanje, galop, sjahivanje na prohodno mjesto', () => {
    const b = mk(), g = b.g; at(g, -120, 120); g.callHorse(); expect(g.horse().mode).toBe('follow');
    for (let i = 0; i < 30 / DT && b.dist(g.horse().x, g.horse().z) > 2.45; i++) g.update(DT, NO_INTENT);
    expect(g.toggleMount()).toBe(true); expect(g.toggleMount()).toBe(false); b.wait(1.6); expect(g.s.player.mounted).toBe(true); const x = b.p.x;
    let v = 0; for (let i = 0; i < 4 / DT; i++) { g.update(DT, { ...NO_INTENT, mx: 1, sprint: true }); v = Math.max(v, g.horseSpeed); }
    expect(v).toBeGreaterThan(10); expect(b.p.x - x).toBeGreaterThan(20); expect(g.horse().x).toBe(b.p.x);
    for (let i = 0; i < 40; i++) g.update(DT, NO_INTENT);
    expect(g.toggleMount()).toBe(true); b.wait(2); expect(g.s.player.mounted).toBe(false); expect(world.walkable(b.p.x, b.p.z, 0.38)).toBe(true); expect(b.dist(g.horse().x, g.horse().z)).toBeGreaterThan(1);
  });
  it('daleki konj čeka na privezu, a u borbi se ne teleportira', () => {
    const g = mk().g; at(g, 385, -400); expect(g.callHorse()).toContain('Copper Bend');
    const h = mk().g; at(h, -300, -60); foe(h, -300, -50).st = 'combat'; const x = h.horse().x; h.callHorse(); expect(h.horse().x).toBe(x);
  });
});

describe('kretanje', () => {
  it('60 s nasumičnog hodanja gradom i jahanja: bez prolaska kroz zid, skoka ili NaN-a', () => {
    for (const mounted of [false, true]) for (const [x, z] of [[-40, 40], [391, -380], [-460, 360], [604, -90]] as const) {
      const b = mk(), g = b.g; at(g, x, z); g.bringHorse(); if (mounted) { const h = g.horse(); at(g, h.x + 1.6, h.z); g.toggleMount(); }
      let a = 0, lx = b.p.x, lz = b.p.z;
      for (let i = 0; i < 60 / DT; i++) {
        if (i % 40 === 0) a = g.rng.next() * 6.28;
        g.update(DT, { ...NO_INTENT, mx: Math.sin(a), mz: Math.cos(a), sprint: i % 200 < 120 }); b.check();
        const d = Math.hypot(b.p.x - lx, b.p.z - lz); expect(d).toBeLessThan(1.1); lx = b.p.x; lz = b.p.z;
        if (!world.walkable(lx, lz, mounted && g.s.player.mounted ? 0.6 : 0.3)) throw new Error(`U prepreci ${lx},${lz}`);
      }
    }
  });
});
