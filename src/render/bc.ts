/**
 * Block compression of photographs on the player's own machine: BC7 (mode 6) for colour with alpha, BC5 for normals.
 * A quarter of the video memory of plain RGBA for the same picture, without a decoder library and without files for every format.
 */
export type Kind = 'bc7' | 'bc5' | 'rgba' | 'rg';
export const blockBytes = (k: Kind, w: number, h: number): number => (k === 'rgba' ? w * h * 4 : k === 'rg' ? w * h * 2 : Math.max(1, (w + 3) >> 2) * Math.max(1, (h + 3) >> 2) * 16);

/** One subset, RGBA endpoints with seven bits and a shared low bit each, sixteen steps between them. */
export function encodeBC7(src: Uint8Array | Uint8ClampedArray, w: number, h: number, out: Uint8Array, at = 0): void {
  const px = new Float32Array(64), e0 = new Int32Array(4), e1 = new Int32Array(4), ix = new Uint8Array(16);
  for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4, at += 16) {
    let mr = 0, mg = 0, mb = 0, ma = 0;
    for (let i = 0; i < 16; i++) { const x = Math.min(w - 1, bx + (i & 3)), y = Math.min(h - 1, by + (i >> 2)), o = (y * w + x) * 4, r = src[o]!, g = src[o + 1]!, b = src[o + 2]!, a = src[o + 3]!; px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = a; mr += r; mg += g; mb += b; ma += a; }
    mr /= 16; mg /= 16; mb /= 16; ma /= 16;
    let rr = 0, rg = 0, rb = 0, ra = 0, gg = 0, gb = 0, ga = 0, bb = 0, ba = 0, aa = 0;
    for (let i = 0; i < 64; i += 4) { const r = px[i]! - mr, g = px[i + 1]! - mg, b = px[i + 2]! - mb, a = px[i + 3]! - ma; rr += r * r; rg += r * g; rb += r * b; ra += r * a; gg += g * g; gb += g * b; ga += g * a; bb += b * b; ba += b * a; aa += a * a; }
    // Main direction of the colours in the block
    let x = rr + 1e-3, y = rg, z = rb, v = ra; if (gg > rr && gg >= bb && gg >= aa) { x = rg; y = gg; z = gb; v = ga; } else if (bb > rr && bb > gg && bb >= aa) { x = rb; y = gb; z = bb; v = ba; } else if (aa > rr && aa > gg && aa > bb) { x = ra; y = ga; z = ba; v = aa; }
    for (let k = 0; k < 3; k++) { const a = rr * x + rg * y + rb * z + ra * v, b = rg * x + gg * y + gb * z + ga * v, c = rb * x + gb * y + bb * z + ba * v, d = ra * x + ga * y + ba * z + aa * v, m = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)) || 1; x = a / m; y = b / m; z = c / m; v = d / m; }
    const len = x * x + y * y + z * z + v * v || 1; let lo = 1e9, hi = -1e9; for (let i = 0; i < 64; i += 4) { const t = ((px[i]! - mr) * x + (px[i + 1]! - mg) * y + (px[i + 2]! - mb) * z + (px[i + 3]! - ma) * v) / len; if (t < lo) lo = t; if (t > hi) hi = t; }
    const q = (e: Int32Array, t: number): number => {
      const r = mr + x * t, g = mg + y * t, b = mb + z * t, a = ma + v * t; let best = 1e9, p = 0;
      for (let k = 0; k < 2; k++) { let er = 0; for (const c of [r, g, b, a]) { const n = Math.max(0, Math.min(127, Math.round((c - k) / 2))), d = n * 2 + k - Math.max(0, Math.min(255, c)); er += d * d; } if (er < best) { best = er; p = k; } }
      const f = (c: number) => Math.max(0, Math.min(127, Math.round((c - p) / 2))); e[0] = f(r); e[1] = f(g); e[2] = f(b); e[3] = f(a); return p;
    };
    let p0 = q(e0, lo), p1 = q(e1, hi);
    const ar = e0[0]! * 2 + p0, ag = e0[1]! * 2 + p0, ab = e0[2]! * 2 + p0, aaa = e0[3]! * 2 + p0, dr = e1[0]! * 2 + p1 - ar, dg = e1[1]! * 2 + p1 - ag, db = e1[2]! * 2 + p1 - ab, da = e1[3]! * 2 + p1 - aaa, dl = 15 / (dr * dr + dg * dg + db * db + da * da || 1);
    for (let i = 0; i < 16; i++) { const t = ((px[i * 4]! - ar) * dr + (px[i * 4 + 1]! - ag) * dg + (px[i * 4 + 2]! - ab) * db + (px[i * 4 + 3]! - aaa) * da) * dl; ix[i] = t <= 0 ? 0 : t >= 15 ? 15 : (t + 0.5) | 0; }
    let A = e0, C = e1; if (ix[0]! > 7) { A = e1; C = e0; const t = p0; p0 = p1; p1 = t; for (let i = 0; i < 16; i++) ix[i] = 15 - ix[i]!; }
    // 7 bits of mode, 8 endpoints of 7 bits, 2 low bits, 63 bits of steps
    const w0 = (0x40 | (A[0]! << 7) | (C[0]! << 14) | (A[1]! << 21) | (C[1]! << 28)) >>> 0, w1 = ((C[1]! >> 4) | (A[2]! << 3) | (C[2]! << 10) | (A[3]! << 17) | (C[3]! << 24) | (p0 << 31)) >>> 0;
    let w2 = p1 | (ix[0]! << 1), w3 = 0; for (let i = 1; i < 8; i++) w2 |= ix[i]! << (i * 4); for (let i = 8; i < 16; i++) w3 |= ix[i]! << ((i - 8) * 4);
    for (let k = 0, s = 0; k < 4; k++, s += 8) { out[at + k] = w0 >>> s; out[at + 4 + k] = w1 >>> s; out[at + 8 + k] = w2 >>> s; out[at + 12 + k] = w3 >>> s; }
  }
}
/** Two channels, eight steps each. */
export function encodeBC5(src: Uint8Array | Uint8ClampedArray, w: number, h: number, out: Uint8Array, at = 0): void {
  const v = new Uint8Array(16);
  for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) for (let c = 0; c < 2; c++, at += 8) {
    let lo = 255, hi = 0; for (let i = 0; i < 16; i++) { const q = src[(Math.min(h - 1, by + (i >> 2)) * w + Math.min(w - 1, bx + (i & 3))) * 4 + c]!; v[i] = q; if (q < lo) lo = q; if (q > hi) hi = q; }
    out[at] = hi; out[at + 1] = lo; if (hi === lo) { out.fill(0, at + 2, at + 8); continue; }
    const k = 7 / (hi - lo); let b = 0, n = 0, o = at + 2;
    for (let i = 0; i < 16; i++) { const s = ((hi - v[i]!) * k + 0.5) | 0; b |= (s === 0 ? 0 : s === 7 ? 1 : s + 1) << n; n += 3; while (n >= 8) { out[o++] = b & 255; b >>>= 8; n -= 8; } }
  }
}
/** Halves a picture; `cover` keeps cut-out strands from thinning away with distance. */
export function half(src: Uint8Array | Uint8ClampedArray, w: number, h: number, cover: boolean): Uint8Array {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4), sx = w > 1 ? 1 : 0, sy = h > 1 ? w : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = ((y * (h > 1 ? 2 : 1)) * w + x * (w > 1 ? 2 : 1)) * 4, b = a + sx * 4, c = a + sy * 4, d = c + sx * 4, q = (y * W + x) * 4; o[q] = (src[a]! + src[b]! + src[c]! + src[d]! + 2) >> 2; o[q + 1] = (src[a + 1]! + src[b + 1]! + src[c + 1]! + src[d + 1]! + 2) >> 2; o[q + 2] = (src[a + 2]! + src[b + 2]! + src[c + 2]! + src[d + 2]! + 2) >> 2;
    const al = (src[a + 3]! + src[b + 3]! + src[c + 3]! + src[d + 3]! + 2) >> 2; o[q + 3] = cover && al < 250 ? Math.min(255, al * 1.14) : al;
  }
  return o;
}
/** Scales the alpha of every picture on a square sheet so that as much of it passes the cut (0.42) as in the original: leaves neither melt together nor thin away. */
export function keep(d: Uint8Array | Uint8ClampedArray, s: number, cells: number[]): void {
  const n = Math.round(Math.sqrt(cells.length)), w = Math.floor(s / n); if (w < 2) return; const hist = new Uint32Array(256);
  cells.forEach((want, i) => {
    const x0 = (i % n) * w, y0 = Math.floor(i / n) * w; hist.fill(0); for (let y = y0; y < y0 + w; y++) for (let x = x0; x < x0 + w; x++) hist[d[(y * s + x) * 4 + 3]!]!++;
    let sum = 0, t = 255; for (; t > 1; t--) { sum += hist[t]!; if (sum >= want * w * w) break; } const k = 107 / Math.max(12, Math.min(230, t));
    for (let y = y0; y < y0 + w; y++) for (let x = x0; x < x0 + w; x++) { const q = (y * s + x) * 4 + 3; d[q] = Math.min(255, d[q]! * k); }
  });
}
/** Every level of one layer, one after the other in one buffer. */
export function pack(data: Uint8Array | Uint8ClampedArray, size: number, kind: Kind, cover = false, cells?: number[]): Uint8Array<ArrayBuffer> {
  const thin = (d: Uint8Array | Uint8ClampedArray, s: number) => { if (cells) keep(d, s, cells); };
  let n = 0; for (let s = size; ; s >>= 1) { n += blockBytes(kind, s, s); if (s === 1) break; }
  const out = new Uint8Array(n); let at = 0, d: Uint8Array | Uint8ClampedArray = data;
  let raw = d; if (cells) d = raw.slice(); thin(d, size);
  for (let s = size; ; s >>= 1) { if (kind === 'bc7') encodeBC7(d, s, s, out, at); else if (kind === 'bc5') encodeBC5(d, s, s, out, at); else if (kind === 'rgba') out.set(d, at); else for (let i = 0; i < s * s; i++) { out[at + i * 2] = d[i * 4]!; out[at + i * 2 + 1] = d[i * 4 + 1]!; } at += blockBytes(kind, s, s); if (s === 1) break; if (cells) { raw = half(raw, s, s, false); d = raw.slice(); thin(d, s >> 1); } else d = half(d, s, s, cover); }
  return out;
}
/** Part of a picture (fractions of its size) that fills a part of a layer. `over` puts one channel of another picture into alpha. */
export interface Tile { url: string; from?: [number, number, number, number]; to?: [number, number, number, number]; over?: { url: string; channel: number } }
export interface Job { id: number; tiles: Tile[]; size: number; kind: Kind; cover: boolean; /** Share of each picture on a sheet that is solid. */ cells?: number[] | undefined }
type Any2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Reads the pictures of one layer and compresses them; runs in a worker, or on the page where workers are not allowed. */
export async function runJob(j: Job, open: (url: string) => Promise<ImageBitmap>): Promise<Uint8Array<ArrayBuffer>> {
  const S = j.size, c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S }), x = c.getContext('2d', { willReadFrequently: true }) as Any2D; x.imageSmoothingQuality = 'high';
  let data: Uint8ClampedArray | undefined, last: { over: NonNullable<Tile['over']>; t: Tile } | undefined;
  const draw = (im: ImageBitmap, t: Tile) => { const f = t.from ?? [0, 0, 1, 1], o = t.to ?? [0, 0, 1, 1]; x.clearRect(o[0] * S, o[1] * S, o[2] * S, o[3] * S); x.drawImage(im, f[0] * im.width, f[1] * im.height, f[2] * im.width, f[3] * im.height, o[0] * S, o[1] * S, o[2] * S, o[3] * S); };
  for (const t of j.tiles) { draw(await open(t.url), t); if (t.over) last = { over: t.over, t }; }
  data = x.getImageData(0, 0, S, S).data;
  if (last) { draw(await open(last.over.url), last.t); const d = x.getImageData(0, 0, S, S).data; for (let i = 0; i < S * S; i++) data[i * 4 + 3] = d[i * 4 + last.over.channel]!; }
  return pack(data, S, j.kind, j.cover, j.cells);
}
