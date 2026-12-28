import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { decor } from '../render/decor';
import { fit } from '../render/furniture';
import { Geo } from '../render/geo';
import { holes, room } from '../render/interior';
import { Press, biomeAt, shareAt, tone } from '../render/vegetation';
import { BUILDINGS, furnOf } from '../world/layout';
import { world } from './bot';

(globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/' };
describe('vegetation', () => {
  it('divides every place among the six kinds of country', () => {
    const most = new Set<number>(), b = new Float32Array(6); for (let x = -3100; x <= 3100; x += 155) for (let z = -3100; z <= 3100; z += 155) { biomeAt(world, x, z, b); const sum = b.reduce((p, q) => p + q, 0); expect(sum).toBeGreaterThan(0.99); expect(sum).toBeLessThan(1.01); expect(Math.min(...b)).toBeGreaterThanOrEqual(-1e-6); most.add(b.indexOf(Math.max(...b))); const s = shareAt(world, x, z); for (const v of s) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } expect(s[0] + s[1] + s[2]).toBeLessThan(1.3); }
    expect(most.size).toBe(6);
  });
  it('keeps its greens muted: no lawn anywhere', () => { const c = new THREE.Color(), h = { h: 0, s: 0, l: 0 }; for (let k = 0; k < 6; k++) for (let s = 0; s <= 4; s += 0.5) { const b = new Float32Array(6); b[k] = 1; tone(b, s, c).getHSL(h, THREE.SRGBColorSpace); expect(h.s).toBeLessThan(0.5); expect(h.h * 360).toBeGreaterThan(28); expect(h.h * 360).toBeLessThan(105); } });
  it('presses grass down where somebody walks and lets it stand up again', () => {
    const p = new Press(); p.update(1 / 60, 10, 10); p.stamp(10, 10, 0.5, 1, 1, 0); p.update(1 / 60, 10, 10); const down = p.flat(10, 10); expect(down).toBeGreaterThan(0.5); expect(p.flat(14, 10)).toBe(0); for (let i = 0; i < 120; i++) p.update(1 / 60, 10, 10); const later = p.flat(10, 10); expect(later).toBeLessThan(down * 0.5); for (let i = 0; i < 600; i++) p.update(1 / 60, 10, 10); expect(p.flat(10, 10)).toBe(0);
    p.stamp(10, 10, 0.5); p.update(1 / 60, 400, 10); expect(p.flat(10, 10)).toBe(0);
  });
});
describe('rooms', () => {
  it('are furnished, hung and lined in every enterable house, with sound geometry and nothing in front of a door', () => {
    let most = 0; for (const b of BUILDINGS.filter((q) => q.enter)) { const w = { g: new Geo(), gl: new Geo(), cr: new Geo(), lb: new Geo() }, d = { g: new Geo(), gl: new Geo(), cr: new Geo(), lb: new Geo() }; for (const f of furnOf(b)) fit(w, f, b); const lamps = room(b, w.g, w.gl); expect(lamps.length).toBeGreaterThan(0); decor(d, b, holes(b));
      for (const g of [w.g, w.gl, w.cr, w.lb, d.g, d.gl, d.cr, d.lb]) if (!g.empty) { const q = g.build(), p = q.getAttribute('position').array, n = q.getAttribute('normal').array; for (let i = 0; i < p.length; i += 7) if (!Number.isFinite(p[i]!)) throw new Error(`${b.id}: broken vertex`); for (let i = 0; i < n.length; i += 7) if (!Number.isFinite(n[i]!)) throw new Error(`${b.id}: broken normal`); most = Math.max(most, p.length / 9); }
      if (!d.g.empty) { const p = d.g.build().getAttribute('position').array; for (let i = 0; i < p.length; i += 3) { const x = p[i]!, z = p[i + 2]!; if (Math.abs(x) > b.w / 2 || Math.abs(z) > b.d / 2) throw new Error(`${b.id}: something hangs outside`); if (z > b.d / 2 - 0.9 && Math.abs(x) < b.doorW / 2) throw new Error(`${b.id}: something hangs in the door`); } } }
    expect(most).toBeLessThan(160000);
  }, 60000);
});
