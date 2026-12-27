import { describe, expect, it } from 'vitest';
import { World } from '../world/World';
import { Nav } from '../world/nav';
import { POIS } from '../world/worldDefinition';
import { BUILDINGS, L } from '../world/layout';

const w = new World(), nav = new Nav(w);
describe('svijet', () => {
  it('je deterministički', () => {
    const b = new World();
    expect(b.plants.length).toBe(w.plants.length);
    expect(b.terrain.h[12345]).toBe(w.terrain.h[12345]);
  });
  it('svaki POI ima prohodan siguran dolazak i privez', () => {
    for (const p of POIS) {
      expect(w.walkable(...p.safe), p.id + ' safe').toBe(true);
      expect(w.freeNear(p.hitch[0], p.hitch[1], 0.9, 6), p.id + ' hitch').toBeTruthy();
    }
  });
  it('sve ceste su prohodne pješice i na konju', () => {
    const bad: string[] = [];
    nav.nodes.forEach((n) => { if (!w.walkable(n.x, n.z, 0.9) && !(n.x > 555 && n.z === -80)) bad.push(`${n.x.toFixed(0)},${n.z.toFixed(0)} s=${w.terrain.slope(n.x, n.z).toFixed(2)} d=${w.waterDepth(n.x, n.z).toFixed(2)}`); });
    expect(bad).toEqual([]);
  });
  it('sve zgrade s interijerom dostupne su s ulice', () => {
    for (const b of BUILDINGS.filter((q) => q.enter && q.poi !== 'gray_lantern')) {
      const p = POIS.find((q) => q.id === b.poi)!;
      const [x, z] = L(b, 0, b.d / 2 - 1.5);
      const path = nav.local(p, p.safe[0], p.safe[1], x, z);
      expect(path, b.id).toBeTruthy();
      const e = path![path!.length - 1]!;
      expect(Math.hypot(e[0] - x, e[1] - z), b.id).toBeLessThan(1.6);
    }
  });
  it('graf povezuje Last Ember sa svim lokacijama hodanjem po putu', () => {
    const s = POIS[0]!.safe;
    for (const p of POIS.slice(1)) {
      const path = nav.find(s[0], s[1], p.safe[0], p.safe[1])!;
      let [x, z] = s;
      for (const [tx, tz] of path) for (let i = 0; i < 400; i++) {
        const d = Math.hypot(tx - x, tz - z);
        if (d < 1) break;
        [x, z] = w.move(x, z, ((tx - x) / d) * 0.4, ((tz - z) / d) * 0.4, 0.45);
      }
      expect(Math.hypot(x - p.safe[0], z - p.safe[1]), p.id).toBeLessThan(3);
    }
  });
  it('biljke nikad nisu unutar naselja ili rijeke', () => {
    for (const p of w.plants) { expect(w.terrain.roadAt(p.x, p.z)).toBeGreaterThan(6); expect(w.terrain.riverAt(p.x, p.z)).toBeGreaterThan(16); expect(w.buildingAt(p.x, p.z)).toBeUndefined(); }
  });
  it('zid blokira pogled i metak', () => {
    const [ax, az] = L('saloon', 0, 0);
    expect(w.los(ax, az, ax + 14, az)).toBe(false);
    expect(w.los(ax, az, ax + 2, az + 2)).toBe(true);
  });
});
