import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fit } from '../render/furniture';
import { Geo } from '../render/geo';
import { BOTTLES, CUPS, bottle, cup } from '../render/props';
import { adOf, aged, derelict, openings, skinOf } from '../render/facade';
import { BUILDINGS, furnOf, tuckOf } from '../world/layout';

const ware = () => ({ g: new Geo(), gl: new Geo(), cr: new Geo(), lb: new Geo() });
const bad = (g: Geo) => { if (g.empty) return 0; const p = g.build().getAttribute('position').array; let n = 0; for (const v of p) if (!Number.isFinite(v)) n++; return n; };
describe('furniture and glassware', () => {
  it('builds every bar, shelf, table, chair and stove without a broken vertex', () => {
    const seen = new Set<string>(), wrong: string[] = [];
    for (const b of BUILDINGS) if (b.enter) for (const f of furnOf(b)) { const k = `${b.kind}:${f.k}:${f.x}:${f.z}`; if (seen.has(k)) continue; seen.add(k); const w = ware(); if (fit(w, f, b) && [w.g, w.gl, w.cr, w.lb].some((g) => bad(g))) wrong.push(k); }
    expect(wrong).toEqual([]); expect(seen.size).toBeGreaterThan(60);
  });
  it('has eight bottles and four glasses of the size a hand can hold, each with its own shape', () => {
    expect(new Set(BOTTLES.map((b) => JSON.stringify(b.p))).size).toBe(8); expect(new Set(BOTTLES.map((b) => b.name)).size).toBe(8);
    for (const b of BOTTLES) { const r = Math.max(...b.p.map((q) => q[0])); expect(b.h, b.id).toBeGreaterThan(0.18); expect(b.h).toBeLessThan(0.34); expect(r).toBeGreaterThan(0.03); expect(r).toBeLessThan(0.06); const w = ware(); bottle(w, b, 0, 0, 0); expect(bad(w.cr) + bad(w.g) + bad(w.lb), b.id).toBe(0); expect(w.lb.empty).toBe(false); }
    for (const k of Object.keys(CUPS) as (keyof typeof CUPS)[]) { const w = ware(); cup(w, k, 0, 0, 0, 0x8a4a1a, 0.6); expect(bad(w.cr), k).toBe(0); expect(CUPS[k].h).toBeLessThan(0.17); }
  });
  it('draws chairs up to the table they face, and only those', () => { const s = BUILDINGS.find((b) => b.id === 'saloon')!, l = furnOf(s).filter((f) => f.k === 'chair').map((f) => tuckOf(s, f)); for (const t of l) { expect(t).toBeGreaterThan(0.1); expect(t).toBeLessThan(0.55); } });
});
describe('house fronts', () => {
  it('uses several kinds of cladding in every town, brings paint back to old timber colours and keeps story houses in repair', () => {
    for (const poi of ['last_ember', 'rivermark', 'slatewater', 'copper_bend']) expect(new Set(BUILDINGS.filter((b) => b.poi === poi).map(skinOf)).size, poi).toBeGreaterThanOrEqual(3);
    for (const b of BUILDINGS) { const c = aged(b.color), m = Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255), n = Math.min((c >> 16) & 255, (c >> 8) & 255, c & 255); expect(m - n, b.id).toBeLessThan(110); if (derelict(b)) expect(!!(b.enter || b.home || b.story || b.sign), b.id).toBe(false); for (const o of openings(b)) expect(o.y1).toBeGreaterThan(o.y0); }
    expect(BUILDINGS.filter(derelict).length).toBeGreaterThan(2); expect(BUILDINGS.filter((b) => adOf(b)).length).toBeGreaterThan(4);
  });
});

describe('people seen from afar', () => {
  it('have hands that hang on their own wrists: no vertex is tied to a bone the plain model lacks', () => {
    const at = (f: string) => readFileSync(new URL(`../../public/people/${f}`, import.meta.url)), b = at('cast.bin'), m = JSON.parse(at('cast.json').toString()) as { hands: Record<string, { far: { n: number; b: number; w: number } }>; bodies: { far: { n: number; b: number; w: number } }[]; heads: { far: { n: number; b: number; w: number } }[] };
    for (const h of Object.values(m.hands)) for (let i = 0; i < h.far.n * 4; i++) if (b[h.far.w + i]) expect([15, 17]).toContain(b[h.far.b + i]);
    for (const h of Object.values(m.hands)) for (let i = 0; i < h.far.n; i++) expect(b.subarray(h.far.w + i * 4, h.far.w + i * 4 + 4).reduce((q, v) => q + v, 0)).toBe(255);
    for (const p of [...m.bodies, ...m.heads]) for (let i = 0; i < p.far.n * 4; i++) if (b[p.far.w + i]) expect(b[p.far.b + i]).toBeLessThan(19);
  });
});
describe('scanned objects', () => {
  it('are all in the file, and every one the game asks for exists', () => {
    const b = readFileSync(new URL('../../public/props/props.bin', import.meta.url)), n = b.readUInt32LE(0), ids = new Set((JSON.parse(b.subarray(4, 4 + n).toString()) as { items: { id: string }[] }).items.map((k) => k.id));
    const src = ['WorldView', 'furniture', 'decor', 'props'].map((f) => readFileSync(new URL(`../render/${f}.ts`, import.meta.url), 'utf8')).join('\n'), asked = [...src.matchAll(/(?:scan\(g|hung\(|\? hung\()[^)']*'([\w]+)'/g)].map((q) => q[1]!).filter((q) => q.length > 5), dress = [...readFileSync(new URL('../render/dressing.ts', import.meta.url), 'utf8').matchAll(/\['([A-Za-z]\w+_\w*|vintage_suitcase|metal_jug)', -?\d/g)].map((q) => q[1]!);
    expect(asked.length).toBeGreaterThan(12); expect(dress.length).toBeGreaterThan(12); for (const id of [...asked, ...dress]) expect(ids.has(id), id).toBe(true);
  });
});
