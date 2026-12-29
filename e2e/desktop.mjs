/**
 * Checks the Windows shell with the real Electron on this machine (on Linux under Xvfb).
 * Usage: npm run build, node scripts/desktop.mjs prepare, then: node e2e/desktop.mjs [app folder]
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url), { _electron } = require('playwright'), root = path.resolve(import.meta.dirname, '..');
const app = path.resolve(process.argv[2] ?? path.join(root, 'dist-desktop/app')), data = fs.mkdtempSync(path.join(os.tmpdir(), 'dust žćš ')), exe = require('electron'), out = path.join(root, 'e2e/out'); fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (n, v, x = '') => { console.log(`${v ? 'ok  ' : 'FAIL'} ${n}${v ? '' : ' ' + JSON.stringify(x)}`); if (!v) bad++; };
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k))); env.LC_ALL = 'C.UTF-8'; // without it Chromium on Linux cannot open its storage in a folder with letters such as ž
const start = () => _electron.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--user-data-dir=${data}`, app], env, timeout: 60000 });
// The opening waits for a key, as it does for a player
const ready = async (p) => { const end = Date.now() + 180000; while (!(await p.locator('.menu button').count())) { if (Date.now() > end) throw new Error('no menu'); if (await p.locator('.opening').count()) await p.keyboard.press('Enter'); await p.waitForTimeout(500); } await p.waitForSelector('.menu button'); };

let e = await start(), p = await e.firstWindow(); const errors = []; p.on('pageerror', (x) => errors.push(x.message)); await ready(p);
ok('opens the main menu', await p.locator('.menu h1 img').getAttribute('alt') === 'The Last Frontier');
const env1 = await p.evaluate(() => ({ url: location.href, node: typeof window.require, proc: typeof window.process, bridge: Object.keys(window.dustOath).sort().join(), version: window.dustOath.version, secure: isSecureContext }));
ok('page has no Node access', env1.node === 'undefined' && env1.proc === 'undefined', env1); ok('narrow bridge only', env1.bridge === 'deleteSave,fullscreen,getSave,log,onClosing,onFullscreen,openSaveFolder,prefs,putSave,quit,version', env1.bridge); ok('local address', env1.url === 'dustoath://game/index.html' && env1.secure, env1);
const prefs = await e.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(); return { n: w.nodeIntegration, c: w.contextIsolation, s: w.sandbox }; }); ok('isolated and sandboxed', prefs.n === false && prefs.c && prefs.s, prefs);
{ const v = await p.evaluate(async () => { const d = window.dustOath, a = await d.prefs({ vsync: false, path: '../x' }), b = await d.prefs(); return [JSON.stringify(a), JSON.stringify(b), (await d.prefs({ vsync: true })).vsync]; }); ok('vertical sync is kept and nothing else is', v[0] === '{"vsync":false}' && v[1] === v[0] && v[2] === true, v); }
ok('network is refused', await p.evaluate(() => fetch('https://example.com/').then(() => false, () => true))); ok('popup is refused', await p.evaluate(() => window.open('https://example.com/') === null));
ok('outside files are refused', await p.evaluate(async () => (await fetch('dustoath://game/..%2f..%2fmain.cjs')).status) === 404); ok('invalid save names are refused', await p.evaluate(() => window.dustOath.putSave('../x', '{}').then(() => false, () => true)));
ok('voices, music and pictures are bundled and decode', await p.evaluate(async () => {
  const c = new OfflineAudioContext(1, 48000, 48000), get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r; }, idx = await (await get('voice/index.json')).json(), first = idx.clips.split(';')[1].split(','), pack = await (await get('voice/p0.bin')).arrayBuffer();
  const line = await c.decodeAudioData(pack.slice(0, +first[1])), tracks = await (await get('music/tracks.json')).json(), piano = await c.decodeAudioData(await (await get('music/' + tracks[0].file)).arrayBuffer()), pics = await Promise.all(['tex/s00.webp', 'tex/n00.webp', 'people/head0.webp', 'people/body0.webp', 'people/horse0.webp', 'props/p00.webp', 'flora/leaves.webp'].map(async (u) => (await createImageBitmap(await (await get(u)).blob())).width));
  for (const u of ['people/cast.bin', 'people/horse.bin', 'props/props.bin']) if ((await (await get(u)).arrayBuffer()).byteLength < 1e5) return u;
  return line.duration > 0.3 && piano.duration > 20 && pics.every((w) => w > 256);
}).catch((x) => String(x)) === true);
await p.getByRole('button', { name: 'New Game' }).click(); await p.waitForTimeout(1500); await p.locator('dialog footer button, .dlg footer button, footer button').first().click().catch(() => undefined); await p.waitForTimeout(4000);
await p.screenshot({ path: path.join(out, 'desktop.png') });
// A save exported from the browser version 1.2 is brought in through the ordinary Import screen
const old = JSON.parse(fs.readFileSync(path.join(root, 'src/tests/fixtures/v3/campaign-done.json'), 'utf8'));
await p.evaluate(() => { localStorage.setItem('desktop-check', 'kept'); });
const fs1 = await p.evaluate(async () => [await window.dustOath.fullscreen(true), await window.dustOath.fullscreen(false)]); ok('full screen answers', fs1.every((v) => typeof v === 'boolean'), fs1);
// Closing the window writes the autosave by itself
await Promise.all([e.waitForEvent('close', { timeout: 15000 }), e.evaluate(({ BrowserWindow }) => { setTimeout(() => BrowserWindow.getAllWindows()[0].close(), 50); })]);
const auto = path.join(data, 'saves', 'auto.json'); ok('closing saves the game', fs.existsSync(auto)); const saved = fs.existsSync(auto) ? JSON.parse(fs.readFileSync(auto, 'utf8')) : {}; ok('save is complete', saved.schemaVersion === 4 && saved.slotId === 'auto', saved.schemaVersion);
e = await start(); p = await e.firstWindow(); p.on('pageerror', (x) => errors.push(x.message)); await ready(p); ok('the next start offers Continue', await p.getByRole('button', { name: 'Continue' }).isVisible());
ok('settings storage is kept', await p.evaluate(() => localStorage.getItem('desktop-check')) === 'kept');
await p.getByRole('button', { name: 'Load Game' }).click(); await p.getByRole('button', { name: 'Import Save' }).click(); await p.locator('textarea').fill(JSON.stringify(old)); await p.getByRole('button', { name: 'Check and Import' }).click(); await p.waitForTimeout(1200);
const slot = path.join(data, 'saves', 'slot1.json'), got = fs.existsSync(slot) ? JSON.parse(fs.readFileSync(slot, 'utf8')) : undefined; ok('a browser save can be imported', got?.schemaVersion === 4 && got.player.moneyCents === old.player.moneyCents && got.campaign.endingId === old.campaign.endingId && got.quests.m09?.status === old.quests.m09?.status, got?.player);
for (let i = 0; i < 6 && await p.locator('.veil').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForTimeout(5000); ok('the game continues', await p.locator('.menu').count() === 0);
// Last, because Playwright keeps waiting for the page that never comes
await p.evaluate(() => { location.href = 'https://example.com/'; }); await new Promise((r) => setTimeout(r, 700)); const at = await e.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getURL()); ok('navigation is refused', at === 'dustoath://game/index.html', at);
await e.evaluate(({ BrowserWindow }) => { setTimeout(() => BrowserWindow.getAllWindows()[0].close(), 50); }); await e.waitForEvent('close', { timeout: 15000 }).catch(() => undefined);
ok('no page errors', !errors.length, errors); const log = fs.readFileSync(path.join(data, 'logs', 'game.log'), 'utf8'); ok('log has the start and no crash', / start: /.test(log) && !/failure|main:/.test(log), log); fs.rmSync(data, { recursive: true, force: true });
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
