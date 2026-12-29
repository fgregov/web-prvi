import { runJob, type Job } from './bc';

const seen = new Map<string, Promise<ImageBitmap>>();
const open = (url: string) => { let p = seen.get(url); if (!p) { if (seen.size > 2) { const [k, v] = seen.entries().next().value!; seen.delete(k); void v.then((b) => b.close(), () => 0); } p = fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); seen.set(url, p); } return p; };
const W = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };
let queue = Promise.resolve();
W.onmessage = (e) => { queue = queue.then(async () => { try { const d = await runJob(e.data, open); W.postMessage({ id: e.data.id, d }, [d.buffer]); } catch (x) { W.postMessage({ id: e.data.id, error: String(x) }); } }); };
