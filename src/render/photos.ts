import * as THREE from 'three';
import { blockBytes, runJob, type Job, type Kind, type Tile } from './bc';
import BcWorker from './bc.worker.ts?worker&inline';
import { fileUrl } from './material';

/** Which block formats this graphics card reads. */
const can = { bc7: false, bc5: false, aniso: 8 };
export const photoStats = { bytes: new Map<string, number>(), get total() { let n = 0; for (const v of this.bytes.values()) n += v; return n; } };
export function probe(r: THREE.WebGLRenderer) { can.bc7 = r.extensions.has('EXT_texture_compression_bptc'); can.bc5 = r.extensions.has('EXT_texture_compression_rgtc'); can.aniso = Math.min(16, r.capabilities.getMaxAnisotropy()); }
type Res = { ok: (d: Uint8Array<ArrayBuffer>) => void; job: Job };
let pool: Worker[] | undefined, next = 0, ids = 0; const wait = new Map<number, Res>();
const pages = new Map<string, Promise<ImageBitmap>>(), here = (url: string) => { let p = pages.get(url); if (!p) { if (pages.size > 2) { const [k, v] = pages.entries().next().value!; pages.delete(k); void v.then((b) => b.close(), () => 0); } p = fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); pages.set(url, p); } return p; };
/** Without workers the page does the work itself, one layer at a time. */
let line: Promise<unknown> = Promise.resolve(); const self1 = (r: Res) => { line = line.then(async () => { r.ok(await runJob(r.job, here)); await new Promise((f) => setTimeout(f)); }); };
function start() {
  pool = []; const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  try {
    for (let i = 0; i < n; i++) {
      const w = new BcWorker(); pool.push(w);
      w.onmessage = (e: MessageEvent<{ id: number; d?: Uint8Array<ArrayBuffer>; error?: string }>) => { const r = wait.get(e.data.id); if (!r) return; wait.delete(e.data.id); if (e.data.d) r.ok(e.data.d); else self1(r); };
      w.onerror = () => { pool = []; for (const [id, r] of wait) { wait.delete(id); self1(r); } };
    }
  } catch { pool = []; }
}
const layer = (tiles: Tile[], size: number, kind: Kind, cover: boolean, cells?: number[]) => new Promise<Uint8Array<ArrayBuffer>>((ok) => { if (!pool) start(); const job: Job = { id: ++ids, tiles, size, kind, cover, cells }, r = { ok, job }; if (!pool!.length) { self1(r); return; } wait.set(job.id, r); pool![next++ % pool!.length]!.postMessage(job); });
export interface Photos { name: string; size: number; layers: Tile[][]; normal?: boolean; repeat?: boolean; cover?: boolean; /** One plain picture instead of a stack. */ flat?: boolean; cells?: number[] }
const live = new Set<THREE.Texture>();
/** After a lost graphics context: these pictures are gone and the page has no copy, so nothing tries to send them again. New ones are read. */
export function forget() { for (const t of live) (t as { version: number }).version = 0; }
/** Pictures as one array texture with every level of detail, compressed for the card. */
export async function photos(o: Photos): Promise<THREE.Texture> {
  const kind: Kind = o.normal ? (can.bc5 ? 'bc5' : 'rg') : can.bc7 ? 'bc7' : 'rgba', n = o.layers.length, L: { data: Uint8Array<ArrayBuffer>; width: number; height: number }[] = [], at: number[] = []; let sum = 0;
  for (let s = o.size; ; s >>= 1) { const b = blockBytes(kind, s, s); at.push(sum); sum += b; L.push({ data: new Uint8Array(b * n), width: s, height: s }); if (s === 1) break; }
  await Promise.all(o.layers.map(async (t, i) => { const d = await layer(t.map((q) => ({ ...q, url: fileUrl(q.url), ...(q.over ? { over: { ...q.over, url: fileUrl(q.over.url) } } : {}) })), o.size, kind, !!o.cover, o.cells); L.forEach((m, k) => { const b = m.data.length / n; m.data.set(d.subarray(at[k]!, at[k]! + b), b * i); }); }));
  let t: THREE.Texture;
  if (o.flat && (kind === 'bc7' || kind === 'bc5')) t = new THREE.CompressedTexture(L as unknown as THREE.CompressedTextureMipmap[], o.size, o.size, (kind === 'bc7' ? THREE.RGBA_BPTC_Format : THREE.RED_GREEN_RGTC2_Format) as THREE.CompressedPixelFormat);
  else if (o.flat) { t = new THREE.DataTexture(L[0]!.data, o.size, o.size, kind === 'rg' ? THREE.RGFormat : THREE.RGBAFormat); t.unpackAlignment = 1; t.generateMipmaps = true; }
  else if (kind === 'bc7' || kind === 'bc5') { t = new THREE.CompressedArrayTexture(L as unknown as THREE.CompressedTextureMipmap[], o.size, o.size, n, (kind === 'bc7' ? THREE.RGBA_BPTC_Format : THREE.RED_GREEN_RGTC2_Format) as THREE.CompressedPixelFormat, THREE.UnsignedByteType); }
  else { const q = new THREE.DataArrayTexture(L[0]!.data, o.size, o.size, n); if (kind === 'rg') { q.format = THREE.RGFormat; q.unpackAlignment = 1; } q.generateMipmaps = true; t = q; }
  if (!o.normal) t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = can.aniso; t.flipY = false; t.needsUpdate = true; photoStats.bytes.set(o.name, sum * n);
  live.add(t); t.addEventListener('dispose', () => live.delete(t));
  // Once the card has them, the page lets go of its copy
  t.onUpdate = () => { for (const m of L) (m as { data: Uint8Array | null }).data = null; const im = t.image as { data?: unknown }; if (im && 'data' in im) im.data = null; };
  return t;
}
