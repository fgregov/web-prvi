import { describe, expect, it } from 'vitest';
import { encodeBC5, encodeBC7, pack } from '../render/bc';

const W4 = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
/** Reads a mode 6 block back by the format's own rules. */
function decode7(b: Uint8Array, o: number): number[][] {
  let p = 0; const bit = (n: number) => { let v = 0; for (let i = 0; i < n; i++, p++) v |= ((b[o + (p >> 3)]! >> (p & 7)) & 1) << i; return v; };
  expect(bit(7)).toBe(64); const e = [0, 1, 2, 3].map(() => [bit(7), bit(7)]), q0 = bit(1), q1 = bit(1), a = e.map((v) => [v[0]! * 2 + q0, v[1]! * 2 + q1]);
  return Array.from({ length: 16 }, (_, i) => { const w = W4[bit(i ? 4 : 3)]!; return a.map((c) => ((64 - w) * c[0]! + w * c[1]! + 32) >> 6); });
}
describe('block compression', () => {
  it('BC7 keeps a photograph-like gradient within a few steps', () => {
    const n = 32, s = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) s.set([90 + x * 4, 60 + x * 3 + y, 40 + y * 2, 255], (y * n + x) * 4);
    const out = new Uint8Array(n * n); encodeBC7(s, n, n, out); let err = 0, worst = 0;
    for (let by = 0, o = 0; by < n; by += 4) for (let bx = 0; bx < n; bx += 4, o += 16) decode7(out, o).forEach((c, i) => c.forEach((v, k) => { const d = Math.abs(v - s[((by + (i >> 2)) * n + bx + (i & 3)) * 4 + k]!); err += d; worst = Math.max(worst, d); }));
    expect(err / (n * n * 4)).toBeLessThan(1.6); expect(worst).toBeLessThan(7);
  });
  it('BC7 keeps flat colour and full alpha', () => { const s = new Uint8Array(64); for (let i = 0; i < 16; i++) s.set([201, 143, 77, 255], i * 4); const out = new Uint8Array(16); encodeBC7(s, 4, 4, out); for (const c of decode7(out, 0)) { expect(c[3]).toBe(255); expect(Math.abs(c[0]! - 201) + Math.abs(c[1]! - 143) + Math.abs(c[2]! - 77)).toBeLessThan(4); } });
  it('BC5 stores the ends of the range first', () => { const s = new Uint8Array(64); for (let i = 0; i < 16; i++) { s[i * 4] = 100 + i * 4; s[i * 4 + 1] = 200; } const out = new Uint8Array(16); encodeBC5(s, 4, 4, out); expect([out[0], out[1], out[8], out[9]]).toEqual([160, 100, 200, 200]); });
  it('packs every level down to one pixel', () => { expect(pack(new Uint8Array(16 * 16 * 4), 16, 'bc7').length).toBe(256 + 64 + 16 + 16 + 16); expect(pack(new Uint8Array(8 * 8 * 4), 8, 'rg').length).toBe((64 + 16 + 4 + 1) * 2); });
});
