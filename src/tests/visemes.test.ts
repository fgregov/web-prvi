import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mouthAt, readTracks, trackOfText } from '../app/visemes';

const index = JSON.parse(readFileSync('public/voice/index.json', 'utf8')) as { clips: string };
const bin = readFileSync('public/voice/visemes.bin'), buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer;
describe('lip shapes', () => {
  it('has a track for every recording, with nothing left over', () => {
    const keys = index.clips.split(';').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',')[0]!), t = readTracks(buf, keys);
    expect(t.size).toBe(keys.length); let bytes = 0; for (const q of t.values()) { expect(q.end).toBeGreaterThan(0.2); expect(Math.max(...q.shape)).toBeLessThan(15); bytes += q.shape.length + 1 + Math.floor(q.shape.length / 255); } expect(bytes).toBe(buf.byteLength);
  });
  it('closes the lips on b, m and p and opens them on a', () => {
    const t = trackOfText('mama'), open: number[] = [], press: number[] = []; for (let i = 0; i < t.end / 0.0125; i++) { const m = mouthAt(t, i * 0.0125, 0.6); open.push(m.jaw); press.push(m.press); }
    expect(Math.max(...open)).toBeGreaterThan(0.45); expect(Math.max(...press)).toBeGreaterThan(0.4); expect(open.at(-1)!).toBeLessThan(0.2);
  });
  it('purses for oo and spreads for ee', () => { const w = (s: string) => { const t = trackOfText(s), v: number[] = []; for (let i = 0; i < 20; i++) v.push(mouthAt(t, (t.end * i) / 20, 0.6).wide); return v; }; expect(Math.min(...w('oo'))).toBeLessThan(-0.5); expect(Math.max(...w('ee'))).toBeGreaterThan(0.4); });
});
