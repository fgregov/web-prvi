// Lighter triangle lists for people seen from afar and for scanned objects on Low. Vertices stay; only the lists change.
// npm i --no-save meshoptimizer && node tools/lite.mjs      (run once after tools/scans/export.py or tools/props.py)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { MeshoptSimplifier: S } = await import(createRequire(process.env.MESHOPT ?? import.meta.url).resolve('meshoptimizer')); await S.ready;
/** `idx` thinned to about `want` triangles, weighing the normals so that folds and seams of the picture survive. */
const thin = (idx, pos, nor, want, err) => { if (idx.length / 3 <= want * 1.1) return idx; const w = [0.25, 0.25, 0.25]; return S.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, nor, 3, w, null, want * 3, err, [])[0]; };
{
  const J = 'public/people/cast.json', B = 'public/people/cast.bin', m = JSON.parse(readFileSync(J)), f = readFileSync(B), b = f.buffer.slice(f.byteOffset, f.byteOffset + f.length); let was = 0, now = 0;
  const go = (a, want, err) => { const pos = Float32Array.from(new Int16Array(b, a.p, a.n * 3), (v) => v / 16000), nor = Float32Array.from(new Int8Array(b, a.q, a.n * 3), (v) => v / 127), x = new Uint16Array(b, a.x, a.i), t = thin(x, pos, nor, want, err); was += a.i / 3; x.set(t); a.i = t.length; now += a.i / 3; return a.i / 3; };
  console.log('bodies', m.bodies.map((q) => go(q.far, 1300, 0.03)).join(' ')); console.log('heads', m.heads.map((q) => go(q.far, 750, 0.1)).join(' ')); console.log('hats', Object.values(m.hats).map((q) => go(q.far, 220, 0.2)).join(' ')); console.log('people, far', was, '->', now);
  writeFileSync(B, Buffer.from(b)); writeFileSync(J, JSON.stringify(m));
}
{
  const F = 'public/props/props.bin', f = readFileSync(F), n = f.readUInt32LE(0), h = JSON.parse(f.subarray(4, 4 + n)), d = f.subarray(4 + n); let blob = [Buffer.from(d.subarray(0, h.full ?? d.length))], at = blob[0].length, was = 0, now = 0; h.full = at; const o = blob[0], ab = o.buffer.slice(o.byteOffset, o.byteOffset + o.length);
  for (const k of h.items) { const pos = Float32Array.from(new Int16Array(ab, k.p, k.n * 3), (v) => (v / 32767) * k.e), nor = Float32Array.from(new Int8Array(ab, k.q, k.n * 3), (v) => v / 127), t = thin(new Uint16Array(ab, k.i, k.t * 3), pos, nor, Math.max(120, Math.round(k.t * 0.34)), 0.2); was += k.t; now += t.length / 3; if (at % 2) { blob.push(Buffer.alloc(1)); at++; } k.l = at; k.lt = t.length / 3; const q = Buffer.from(Uint16Array.from(t).buffer); blob.push(q); at += q.length; }
  let s = JSON.stringify(h); while ((4 + Buffer.byteLength(s)) % 4) s += ' '; const L = Buffer.alloc(4); L.writeUInt32LE(Buffer.byteLength(s)); writeFileSync(F, Buffer.concat([L, Buffer.from(s), ...blob])); console.log('objects', was, '->', now);
}
