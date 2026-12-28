import type { Mouth } from '../render/human';

/** Mouth shapes over time: frames of 25 ms, each run as shape and end. */
export interface Track { shape: Uint8Array; till: Uint16Array; end: number }
const FRAME = 0.025;
/** jaw, upper lip up, lower lip down, spread (+) or pursed (-), lips pressed. The order is the one of tools/voice/visemes.py. */
const SHAPE: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0, 0, 0, 0], // silence
  [0, 0, 0, 0, 1], // p b m
  [0.07, 0.55, -0.3, 0.12, 0], // f v: the lower lip meets the teeth
  [0.2, 0.2, 0.28, 0.1, 0], // th
  [0.2, 0.22, 0.32, 0.18, 0], // t d n l
  [0.3, 0.16, 0.26, 0.06, 0], // k g ng h
  [0.16, 0.5, 0.5, -0.62, 0], // sh ch j
  [0.07, 0.3, 0.45, 0.5, 0], // s z
  [0.2, 0.32, 0.32, -0.5, 0], // r
  [0.92, 0.32, 0.5, 0.16, 0], // ah a
  [0.52, 0.32, 0.45, 0.42, 0], // e
  [0.24, 0.34, 0.45, 0.68, 0], // i
  [0.62, 0.32, 0.36, -0.62, 0], // o
  [0.26, 0.3, 0.26, -1, 0], // u w
  [0.4, 0.2, 0.32, 0, 0], // the neutral vowel
];
/** Reads the packed shapes of all recordings; `keys` in the order of the index. */
export function readTracks(b: ArrayBuffer, keys: string[]): Map<string, Track> {
  const d = new Uint8Array(b), m = new Map<string, Track>(); let o = 0;
  for (const k of keys) {
    if (o >= d.length) break; let n = 0; while (d[o] === 255) { n += 255; o++; } n += d[o++] ?? 0; const shape = new Uint8Array(n), till = new Uint16Array(n); let t = 0;
    for (let i = 0; i < n; i++) { const q = d[o + i]!; shape[i] = q >> 4; till[i] = t += (q & 15) + 1; } o += n; m.set(k, { shape, till, end: t * FRAME });
  }
  return m;
}
const LETTER: Record<string, number> = { b: 1, p: 1, m: 1, f: 2, v: 2, t: 4, d: 4, n: 4, l: 4, k: 5, g: 5, c: 5, q: 5, h: 5, x: 7, j: 6, s: 7, z: 7, r: 8, a: 9, e: 10, i: 11, y: 11, o: 12, u: 13, w: 13 };
/** Mouthing for words nobody recorded: letters at the pace of speech. */
export function trackOfText(text: string): Track {
  const l: [number, number][] = [], t = text.toLowerCase(); for (let i = 0; i < t.length; i++) { const c = t[i]!, two = c + (t[i + 1] ?? ''), v = two === 'th' ? 3 : two === 'sh' || two === 'ch' ? 6 : two === 'oo' || two === 'ou' ? 13 : two === 'ee' || two === 'ea' ? 11 : -1; if (v >= 0) { l.push([v, v > 8 ? 5 : 3]); i++; } else if (LETTER[c] !== undefined) l.push([LETTER[c]!, LETTER[c]! > 8 ? 3 : 2]); else if (/[.!?;:,—]/.test(c)) l.push([0, c === ',' ? 6 : 12]); else if (c === ' ') l.push([14, 1]); }
  l.push([0, 4]); const shape = new Uint8Array(l.length), till = new Uint16Array(l.length); let s = 0; l.forEach(([v, n], i) => { shape[i] = v; till[i] = s += n; }); return { shape, till, end: s * FRAME };
}
/** Neighbouring sounds flow into each other: the lips are already on their way to the next shape while this one is heard. */
const WINDOW: readonly [number, number][] = [[-0.03, 0.2], [0.005, 0.34], [0.035, 0.3], [0.07, 0.16]];
export function mouthAt(t: Track, time: number, level: number): Mouth {
  const o: Mouth = { jaw: 0, up: 0, lo: 0, wide: 0, press: 0, level }; let lo = 0, hi = t.till.length - 1; const f0 = Math.max(0, (time - 0.03) / FRAME); while (lo < hi) { const m = (lo + hi) >> 1; if (t.till[m]! > f0) hi = m; else lo = m + 1; }
  for (const [d, w] of WINDOW) { const f = (time + d) / FRAME; if (f < 0 || f >= (t.till[t.till.length - 1] ?? 0)) continue; let i = lo; while (i < t.till.length - 1 && t.till[i]! <= f) i++; const s = SHAPE[t.shape[i]!]!; o.jaw += s[0] * w; o.up += s[1] * w; o.lo += s[2] * w; o.wide += s[3] * w; o.press += s[4] * w; }
  const k = 0.72 + 0.4 * Math.min(1, level); o.jaw *= k; o.up *= k; o.lo *= k; if (o.press > 0.45) o.jaw *= 0.35; return o;
}
