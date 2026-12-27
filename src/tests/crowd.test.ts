import { describe, expect, it } from 'vitest';
import { FOLK } from '../content/folk';
import { NPCS } from '../content/npcs';
import { PIANOS, CARD_TABLES, STATION } from '../content/stations';
import { POIS } from '../world/worldDefinition';
import { newGameState } from '../state';
import { Sim } from '../systems/Sim';
import { nav, world } from './bot';

const TOWNS = ['last_ember', 'copper_bend', 'rivermark', 'slatewater', 'willow_crossing'];
const at = (poi: string, hour: number) => { const g = new Sim(world, nav, newGameState(5)); g.s.world.timeMinutes = hour * 60; g.s.world.weather = 'clear'; const p = POIS.find((q) => q.id === poi)!; g.teleport(...p.safe); g.life.resettle(); for (let i = 0; i < 4; i++) g.life.update(0.6); return g; };
describe('population', () => {
  it('keeps every name and id unique', () => { const l = [...NPCS, ...FOLK]; expect(new Set(l.map((q) => q.id)).size).toBe(l.length); expect(l.map((q) => q.name).filter((n, i, a) => a.indexOf(n) !== i)).toEqual([]); });
  for (const poi of TOWNS) it(`fills the streets of ${poi} by day`, () => {
    for (const h of [10.5, 15]) { const g = at(poi, h), c = g.life.census(poi); if (process.env['SHOW']) console.log(poi, h, JSON.stringify(c), 'actors', g.actors.length); expect(c.outdoors, `${poi} ${h}`).toBeGreaterThanOrEqual(40); expect(c.distinct).toBe(c.outdoors + c.indoors); }
  });
  it('keeps at least forty people outdoors on Low quality too', () => { for (const poi of TOWNS) { const g = new Sim(world, nav, newGameState(5)); g.life.density = 'low'; g.s.world.timeMinutes = 630; g.s.world.weather = 'clear'; g.teleport(...POIS.find((q) => q.id === poi)!.safe); g.life.resettle(); for (let i = 0; i < 1200; i++) g.update(1 / 60, { mx: 0, mz: 0, sprint: false, aim: false, aimYaw: 0 }); const c = g.life.census(poi); if (process.env['SHOW']) console.log('low', poi, c.outdoors); expect(c.outdoors, poi).toBeGreaterThanOrEqual(40); } }, 30000);
  it('fills the saloons at busy hours, one person per seat', () => {
    for (const p of PIANOS) { const g = at(p.poi, 19), c = g.life.census(p.poi), n = c.rooms[p.building] ?? 0; if (process.env['SHOW']) console.log(p.building, n, JSON.stringify(c)); expect(n, p.building).toBeGreaterThanOrEqual(12); expect(n).toBeLessThanOrEqual(24);
      const used = g.actors.filter((a) => a.station).map((a) => a.station); expect(new Set(used).size).toBe(used.length); const player = g.actors.find((a) => a.station === p.station); expect(player?.act).toBe('piano'); expect(player?.def?.role).toBe('Pianist'); }
  });
  it('has a piano, card tables and stools in the principal saloons', () => { expect(PIANOS.map((p) => p.building).sort()).toEqual(['cb_tavern', 'rm_tavern', 'saloon', 'sj_saloon']); for (const p of PIANOS) { expect(CARD_TABLES.filter((t) => t.building === p.building).length).toBeGreaterThanOrEqual(2); expect(Object.values(STATION).filter((s) => s.tag === 'bar' && s.poi === p.poi).length).toBeGreaterThanOrEqual(4); } });
});
