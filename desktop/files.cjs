'use strict';
/** File work of the desktop version, kept apart from Electron so that it can be tested on its own. */
const fs = require('node:fs');
const path = require('node:path');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ogg': 'audio/ogg', '.bin': 'application/octet-stream', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const mime = (f) => TYPES[path.extname(f).toLowerCase()] ?? 'application/octet-stream';
/** The bundled file behind an address, or undefined when it points anywhere else. */
function resolveAsset(root, url, origin) {
  let u; try { u = new URL(url); } catch { return undefined; }
  if (`${u.protocol}//${u.host}` !== origin) return undefined;
  let p; try { p = decodeURIComponent(u.pathname); } catch { return undefined; }
  if (p.includes('\0') || p.includes('\\') || p.includes(':')) return undefined;
  const f = path.resolve(root, '.' + (p === '/' ? '/index.html' : p)), rel = path.relative(root, f);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? f : undefined;
}

const KEY = /^(auto|slot[1-3])(:v[1-9])?$/, LIMIT = 2_000_000;
const fileOf = (dir, key) => { if (typeof key !== 'string' || !KEY.test(key)) throw new Error('Unknown save.'); return path.join(dir, key.replace(':', '-') + '.json'); };
/** Writes beside the target, flushes to disk, then swaps: a power cut leaves either the old or the new file, never half of one. */
function writeAtomic(file, text, backup) {
  fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`, fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, text, 'utf8'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (backup && fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
  fs.renameSync(tmp, file);
}
const parse = (f) => { if (fs.statSync(f).size > LIMIT) throw new Error('too large'); const v = JSON.parse(fs.readFileSync(f, 'utf8')); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not a save'); return v; };
/** The save as text. An unreadable file is set aside, and the copy before it is used instead. */
function readSave(dir, key) {
  const f = fileOf(dir, key); let broken = false;
  for (const q of [f, f + '.bak']) { if (!fs.existsSync(q)) continue; try { return JSON.stringify(parse(q)); } catch { broken = true; try { fs.copyFileSync(q, q + '.unreadable'); } catch { /* nothing more to rescue */ } } }
  if (broken) throw new Error('The save file cannot be read. A copy was kept in the saves folder.'); return null;
}
function writeSave(dir, key, text) {
  const f = fileOf(dir, key); if (typeof text !== 'string' || text.length > LIMIT) throw new Error('Invalid save.');
  const v = JSON.parse(text); if (!v || typeof v !== 'object' || !Number.isInteger(v.schemaVersion) || typeof v.slotId !== 'string' || !v.player) throw new Error('Invalid save.');
  let usable = false; try { parse(f); usable = true; } catch { /* do not replace a good copy with a broken one */ }
  writeAtomic(f, JSON.stringify(v), usable); return true;
}
function deleteSave(dir, key) { const f = fileOf(dir, key); for (const q of [f, f + '.bak']) fs.rmSync(q, { force: true }); return true; }
function appendLog(file, line) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); if (fs.existsSync(file) && fs.statSync(file).size > 262144) fs.renameSync(file, file + '.old'); fs.appendFileSync(file, line.replace(/[\r\n]+/g, ' | ') + '\n'); } catch { /* a log must never stop the game */ }
}
module.exports = { appendLog, deleteSave, mime, readSave, resolveAsset, writeAtomic, writeSave };
