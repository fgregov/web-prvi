import { describe, expect, it } from 'vitest';
import { FOLK } from '../content/folk';
import { INNS } from '../content/inns';
import { SHOPS } from '../content/items';
import { NPCS } from '../content/npcs';
import { OBJECTS } from '../content/objects';
import { dist2 } from '../core/math';
import { newGameState } from '../state';
import { LANDMARKS } from '../world/landmarks';
import { OUT_POIS, OUT_ROADS, REGIONS, isLodge, regionId } from '../world/outlands';
import { POIS, WORLD } from '../world/worldDefinition';
import heights from './fixtures/terrain-v12.json';
import { Bot, nav, world } from './bot';

const near = (x: number, z: number) => OUT_ROADS.some((r) => r.pts.some(([bx, bz], i) => { if (!i) return false; const [ax, az] = r.pts[i - 1]!, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); return dist2(x, z, ax + (bx - ax) * t, az + (bz - az) * t) < 40; }));

describe('the country around the old county', () => {
  it('is twice as long and twice as wide, and leaves the old land as it was', () => {
    expect(WORLD.half * 2).toBe(6400); let n = 0;
    for (const [x, z, h] of heights.h as [number, number, number][]) if (Math.max(Math.abs(x), Math.abs(z)) < 1440 && !near(x, z)) { n++; expect(Math.abs(world.terrain.height(x, z) * 1000 - h), `${x},${z}`).toBeLessThanOrEqual(1); }
    expect(n).toBeGreaterThan(180);
  });
  it('has six regions, each with places, people, a lodge or a farm, and things to find', () => {
    expect(REGIONS.length).toBe(6); expect(OUT_POIS.length).toBeGreaterThanOrEqual(25);
    for (const r of REGIONS) {
      const p = OUT_POIS.filter((q) => regionId(q.x, q.z) === r.id), ids = new Set(p.map((q) => q.id)); expect(p.length, r.id).toBeGreaterThanOrEqual(4);
      expect(p.filter((q) => isLodge(q.id)).length, r.id + ' lodge').toBe(1); expect([...NPCS, ...FOLK].filter((q) => ids.has(q.poi)).length, r.id + ' people').toBeGreaterThanOrEqual(6);
      expect(LANDMARKS.filter((l) => regionId(l.x, l.z) === r.id).length, r.id + ' landmarks').toBeGreaterThanOrEqual(3);
    }
    for (const p of OUT_POIS.filter((q) => isLodge(q.id))) { expect(INNS[p.id]!.rooms.length).toBeGreaterThan(0); expect(SHOPS['out_' + p.id]!.sells['meal'] ?? 0).toBeGreaterThan(0); }
  });
  it('offers a bed or a fire within reach of every place', () => {
    const beds = POIS.filter((p) => p.id === 'last_ember' || isLodge(p.id) || Object.values(INNS).some((i) => i.building.startsWith(p.id.slice(0, 2) + '_') && p.kind === 'town') || OBJECTS.some((o) => o.id === 'f_' + p.id));
    for (const p of OUT_POIS) expect(Math.min(...beds.map((b) => dist2(b.x, b.z, p.x, p.z))), p.id).toBeLessThan(1200);
  });
  it('has roads a wagon can climb, clear of water, walls and trees', () => {
    for (const r of OUT_ROADS) for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1]!, [bx, bz] = r.pts[i]!, m = Math.ceil(dist2(ax, az, bx, bz) / 4); let last = world.ground(ax, az);
      for (let k = 1; k <= m; k++) { const x = ax + ((bx - ax) * k) / m, z = az + ((bz - az) * k) / m, h = world.ground(x, z); expect(Math.abs(h - last) / 4, `${r.name} ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(0.55); last = h; expect(world.waterDepth(x, z), `${r.name} ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(0.6); }
    }
  });
  it('turns the traveler back before the edge', () => {
    const E = WORLD.playable; for (let v = -E; v <= E; v += 64) for (const [x, z, dx, dz] of [[v, E - 3, 0, 1], [v, -E + 3, 0, -1], [E - 3, v, 1, 0], [-E + 3, v, -1, 0]] as const) { let p: [number, number] = [x, z]; for (let i = 0; i < 60; i++) { const q = world.move(p[0], p[1], dx * 0.5, dz * 0.5, 0.45); p = [q[0], q[1]]; } expect(Math.max(Math.abs(p[0]), Math.abs(p[1])), `${x},${z}`).toBeLessThan(WORLD.half - 20); }
  });
  // A real rider with real physics: out by one road, back by another
  const loops: Record<string, string[]> = {
    'west and north': ['willow_crossing', 'halfmoon', 'windrow', 'wheeler', 'halfmoon', 'willow_crossing', 'snowline', 'coldspring', 'lastlamp', 'snowline', 'eagleseat', 'mosswater', 'lindqvist', 'northgate', 'blackfir', 'juniper'],
    'south and east': ['rivermark', 'reedhaven', 'marshlight', 'carrow', 'mesquite', 'chapel', 'brokenwheel', 'siding', 'harlan', 'relay9', 'sunfall', 'redgate', 'windowrock', 'coppertooth', 'echo', 'highsaw', 'blackfir', 'juniper'],
    'southwest': ['rivermark', 'oldferry', 'bonemeadow', 'oldfort', 'applegate', 'windrow', 'halfmoon', 'tinker', 'willow_crossing'],
  };
  for (const [name, stops] of Object.entries(loops)) it(`can be ridden in a loop: ${name}`, () => {
    const s = newGameState(5); s.world.timeMinutes = 8 * 60; const b = new Bot(s), g = b.g; b.maxMs = 100000;
    for (const id of stops) { b.travel(id); { const p = POIS.find((q) => q.id === id)!; expect(dist2(g.s.player.position.x, g.s.player.position.z, p.x, p.z), id).toBeLessThan(p.r + 18); } expect(g.s.player.discoveredPoIs, id).toContain(id); }
    expect(b.downs).toBe(0); expect(Object.keys(g.s.world.flags).filter((f) => f.startsWith('region_')).length).toBeGreaterThanOrEqual(2); void nav;
  }, 100000);
});
