import { describe, expect, it } from 'vitest';
import { Bot, DT } from './bot';
import { newGameState } from '../state';
import { NO_INTENT } from '../systems/types';

const mk = () => { const s = newGameState(9); s.world.timeMinutes = 9 * 60; const b = new Bot(s); b.travel('last_ember'); return b; };
describe('sporedne aktivnosti odigrane od početka do kraja', () => {
  it('potraga: sedlo Bena Colea', () => { const b = mk(); b.talk('ben', ['any work', '']); expect(b.g.active('s1')).toBe(true); b.travel('willow_crossing'); for (const i of ['sad1', 'sad2', 'sad3']) b.use(i); b.travel('last_ember'); b.talk('ben', ['saddle']); expect(b.g.done('s1')).toBe(true); });
  it('dostava: paket za Mercy', () => { const b = mk(); b.talk('samuel', ['courier', '']); expect(b.g.active('s2')).toBe(true); b.travel('mercy_station'); b.talk('ruth', ['arcel']); expect(b.g.done('s2')).toBe(true); });
  it('potjernica: Crane riješen razgovorom', () => { const b = mk(); b.g.s.reputation.law = 10; b.use2('board', ['Crane']); expect(b.g.active('b1')).toBe(true); b.travel('ashfall'); b.g.s.player.weaponDrawn = false; b.walk(474, 340, 3); b.talk('crane', ['fair trial']); expect(b.g.stage('b1', 's2')).toBe(true); b.travel('last_ember'); b.talk('nora', ['Crane']); expect(b.g.done('b1')).toBe(true); });
  it('potjernica: Mabel onesposobljena u borbi', () => { const b = mk(); b.shop(); b.use2('board', ['Mabel']); b.travel('pineglass'); b.walk(112, -612, 4); b.talk('mabel', ['Enough']); b.fightAll('bounty_mabel'); b.travel('last_ember'); b.talk('nora', ['Mabel']); expect(b.g.done('b2')).toBe(true); });
  it('tragovi uz rijeku, rudarska pošiljka i pismo bez adrese', () => {
    const b = mk(), g = b.g; b.talk('samuel', ['no address', 'find them']); b.travel('crows_rest'); b.use('grave1'); b.use('grave2'); b.talk('ezra', ['letter']); expect(g.done('s6')).toBe(true);
    b.travel('widows_ford'); b.talk('ines', ['', '']); expect(g.active('s3')).toBe(true); b.use('riv1'); b.use('riv2'); b.talk('isaac', ['']); b.travel('widows_ford'); b.talk('ines', ['']); expect(g.done('s3')).toBe(true);
    b.travel('copper_bend'); const i = 'hollis'; b.talk(i, ['hauled', '']); expect(g.active('s5')).toBe(true); b.use('traveler'); b.travel('last_ember'); b.talk('ada', ['Copper from']); expect(g.done('s5')).toBe(true);
  });
  it('ponovljiva pošta: druga dostava ima vlastitu nagradu', () => {
    const b = mk(), g = b.g;
    for (let n = 1; n <= 2; n++) { b.use2('board', ['Mail Route']); const t = g.routeTarget(), a = g.actor(t)!; const poi = g.world.poiAt(a.x, a.z, 30)!.id; b.travel(poi); b.talk(t, ['mail for you']); expect(g.done('r1')).toBe(true); expect(g.available('r1')).toBe(false); g.advance(400); b.travel('last_ember'); }
    expect(g.s.completedRewardKeys.filter((k) => k.startsWith('quest:r1')).length).toBe(2);
  });
  it('lov: koža se uzima jednom i prodaje', () => {
    const b = mk(), g = b.g; b.shop(); const m0 = g.s.player.moneyCents; b.travel('pineglass'); b.wait(2);
    for (let k = 0; k < 180 / DT && !g.actors.some((a) => a.kind === 'deer' && a.st === 'defeated'); k++) { const d = g.actors.filter((a) => a.kind === 'deer' && a.st !== 'defeated').sort((a, c) => b.dist(a.x, a.z) - b.dist(c.x, c.z))[0]; if (!d) { b.tick(); continue; } const l = b.dist(d.x, d.z); g.s.player.weaponDrawn = true; if (l < 24) g.combat.fire([d.x, g.world.ground(d.x, d.z) + 0.9, d.z]); if (g.combat.ammo().currentAmmo === 0) g.combat.reload(); g.update(DT, l > 12 ? { ...NO_INTENT, mx: (d.x - b.p.x) / l, mz: (d.z - b.p.z) / l, sprint: true } : NO_INTENT); }
    const d = g.actors.find((a) => a.kind === 'deer' && a.st === 'defeated')!; expect(d).toBeTruthy(); b.walk(d.x, d.z, 1.5); expect(g.interact()).toBe(true); expect(g.count('hide_deer')).toBe(1); expect(g.actor(d.id)).toBeUndefined();
    b.travel('last_ember'); b.talk('ada', ['your goods']); expect(g.eco.sell('miller', 'hide_deer', 1).ok).toBe(true); expect(g.s.player.moneyCents).toBeGreaterThan(m0);
  });
});
