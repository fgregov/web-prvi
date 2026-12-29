// Drives the production build with real input. Run: npm run build && npm run e2e [game|weapons|interface|edge|map|services|saves|sound|frontier]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const which = process.argv[2] ?? 'all', PORT = { interface: 4192, weapons: 4193, edge: 4194, map: 4196, services: 4197, saves: 4198, sound: 4199, frontier: 4200 }[which] ?? 4191, URL_ = `http://localhost:${PORT}/igra/`, OUT = 'e2e/out/';
mkdirSync(OUT, { recursive: true });
// A plain static server on a sub-path: dist/ needs no server rules and no domain root.
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.webm': 'video/webm', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const srv = createServer(async (q, r) => { const f = q.url.split('?')[0].replace('/igra/', '') || 'index.html'; try { if (f.includes('..')) throw 0; const d = await readFile('dist/' + f); r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); } });
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const t0 = Date.now();
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`); if (!c) bad++; };
const errors = [];
async function open(vp = which === 'interface' ? { width: 1366, height: 768 } : { width: 960, height: 540 }) {
  const ctx = await browser.newContext({ viewport: vp, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(); p.setDefaultTimeout(45000);
  // Software WebGL is slow: start on Low unless settings already exist.
  await p.addInitScript(() => { const k = 'prah-i-prisega:postavke'; if (!localStorage.getItem(k)) localStorage.setItem(k, '{"quality":"low","intro":false}'); });
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); p.on('pageerror', (e) => errors.push(e.message)); p.on('requestfailed', (r) => errors.push('request: ' + r.url()));
  p.on('request', (r) => { if (!r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url())) errors.push('external request: ' + r.url()); });
  await p.goto(URL_); await p.waitForSelector('.menu', { timeout: 60000 }); return p;
}
const btn = (p, n) => p.getByRole('button', { name: n, exact: true });
/** The loading picture has gone: the place is built and the game takes keys. */
const ready = (p) => p.waitForFunction(() => { const l = document.querySelector('#load'); return !l || l.hidden || l.classList.contains('out'); }, null, { timeout: 90000 });
const fresh = async (p) => { await btn(p, 'New Game').click(); await btn(p, 'Set Out for Last Ember').waitFor({ timeout: 90000 }); await p.keyboard.press('Enter'); };
const txt = (p, s) => p.locator(s).innerText();
const until = async (f, ms = 40000) => { const e = Date.now() + ms; while (Date.now() < e) { if (await f()) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
const dist = async (p) => Number((await txt(p, '.tr .quest')).match(/(\d+) m/)?.[1] ?? 0);
const save = (p) => (async () => { await p.keyboard.press('Escape'); await btn(p, 'Save Game').click(); await p.locator('[data-slot=slot1]').getByRole('button', { name: 'Save Here' }).click(); if (await btn(p, 'Overwrite').isVisible().catch(() => false)) await btn(p, 'Overwrite').click(); return until(() => p.getByText('Save completed.').isVisible()); })();
const exported = async (p) => { await p.locator('[data-slot=slot1]').getByRole('button', { name: 'Export' }).click(); const v = await p.locator('#m-export textarea').inputValue(); await p.keyboard.press('Escape'); return v; };
const turn = async (p, rad) => { const px = -rad / 0.0026, n = Math.ceil(Math.abs(px) / 250); for (let i = 0; i < n; i++) { await p.mouse.move(683, 380); await p.mouse.down(); await p.mouse.move(683 + px / n, 380, { steps: 2 }); await p.mouse.up(); } };
const quality = async (p) => { await btn(p, 'Settings').click(); await p.locator('#m-settings select').first().selectOption('medium', { timeout: 60000 }); await p.locator('#m-settings select').first().selectOption('low', { timeout: 60000 }); await p.locator('#m-settings').getByRole('tab', { name: 'Controls' }).click(); await p.getByLabel('Lock the pointer while playing').uncheck(); await p.keyboard.press('Escape'); };

async function game() {
  const p = await open(); ok(!(await btn(p, 'Continue').isVisible()), 'no Continue button without a save');
  await quality(p); await btn(p, 'New Game').click(); ok(await until(() => btn(p, 'Set Out for Last Ember').isVisible(), 90000), 'the prologue is shown once the place is ready'); await p.keyboard.press('Enter');
  ok(await until(async () => (await dist(p)) > 100), 'the HUD tracks the first quest');
  const d0 = await dist(p); await p.keyboard.down('KeyW'); ok(await until(async () => (await dist(p)) < d0 - 3), 'W moves the character toward the goal'); await p.keyboard.up('KeyW');
  await p.waitForTimeout(400); const d1 = await dist(p); await p.waitForTimeout(500); ok(Math.abs((await dist(p)) - d1) <= 1, 'the character stops when the key is released');
  await p.keyboard.press('KeyH'); ok(await until(() => p.locator('.prompt', { hasText: 'mount Cinder' }).isVisible()), 'the called horse arrives'); await p.keyboard.press('KeyF');
  await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); ok(await until(async () => (await txt(p, '.tr .quest')).includes('Miriam'), 120000), 'riding to Last Ember opens the next stage'); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
  await p.screenshot({ path: OUT + 'riding.png' }); await p.waitForTimeout(900); await p.keyboard.press('KeyF');
  await p.keyboard.press('KeyM'); await p.locator('.travel summary').click(); await p.locator('.travel').getByRole('button', { name: 'Last Ember' }).click(); await p.waitForTimeout(2500);
  ok(await save(p), 'manual save'); let s = JSON.parse(await exported(p)); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  ok(Math.hypot(s.player.position.x + 66, s.player.position.z - 42) < 5, 'fast travel ends at the safe point');
  // Reload the page and continue
  await p.reload(); await p.waitForSelector('.menu'); await btn(p, 'Continue').click(); await ready(p); ok(await until(async () => (await txt(p, '.tr .quest')).includes('Miriam')), 'Continue restores the same stage after a reload');
  ok((await txt(p, '.money')).includes('26.00'), 'money is preserved'); await p.waitForTimeout(300);
  await turn(p, Math.PI / 2 - s.player.yaw); await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft'); let m = 999; await until(async () => { const d = await dist(p); if (d > m) return true; m = Math.min(m, d || 999); return m <= 20; }, 75000); await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW');
  ok(m < 26, `walking the main street to the saloon (${m} m)`);
  // From the street in front of the door, through it with real keys, then along the bar
  const keep = base; base = JSON.stringify(s); await p.reload(); await p.waitForSelector('.menu'); await withSave(p, place(-13, 38, Math.PI)); base = keep; await p.keyboard.down('KeyW');
  const sees = () => p.locator('.prompt', { hasText: 'Miriam' }).isVisible(); let at = await until(sees, 45000); await p.keyboard.up('KeyW');
  for (let i = 0; i < 24 && !at; i++) { await p.keyboard.down('KeyA'); await p.waitForTimeout(220); await p.keyboard.up('KeyA'); at = await until(sees, 900); } // step by step along the bar
  await p.screenshot({ path: OUT + 'saloon.png' }); ok(at, 'entering the saloon shows the talk prompt');
  if (at) { await p.keyboard.press('KeyE'); ok(await until(() => p.locator('.talk').isVisible()), 'E starts the conversation'); for (let i = 0; i < 8 && await p.locator('.talk').isVisible(); i++) { await p.keyboard.press('Digit1'); await p.waitForTimeout(250); } ok(await until(async () => (await txt(p, '.tr .quest')).match(/envelope|seed/i)), 'the conversation starts the envelope stage'); }
  await p.context().close();
}
async function weapons() {
  const p = await open(); await quality(p); await fresh(p); await p.waitForTimeout(500);
  await p.keyboard.press('KeyK'); await p.keyboard.down('KeyQ'); await p.waitForTimeout(500); ok(await p.locator('.cross.on').count() === 1, 'the crosshair shows while aiming'); await p.mouse.click(683, 384); ok(await until(async () => (await txt(p, '.am b')) === '5'), 'one shot uses one round'); await p.keyboard.up('KeyQ');
  await p.keyboard.press('KeyR'); ok(await until(async () => (await txt(p, '.am b')) === '6' && (await txt(p, '.am span')).includes('11')), 'reloading takes exactly one round'); ok(await p.locator('.cross.on').count() === 0, 'the crosshair goes away');
  await p.context().close();
}
async function ui() {
  const p = await open(); await quality(p); await fresh(p); await p.waitForTimeout(500);
  for (const [k, n] of [['KeyI', 'inventory'], ['KeyJ', 'journal'], ['KeyM', 'map']]) { await p.keyboard.press(k); const a = await p.locator('#m-' + n).isVisible(); await p.keyboard.press(k); ok(a && !(await p.locator('#m-' + n).isVisible()), `${n} opens and closes with the same key`); }
  await p.keyboard.press('Tab'); ok(await p.locator('#m-inventory').isVisible(), 'Tab opens the inventory'); await p.keyboard.press('Escape'); ok(!(await p.locator('.veil').count()), 'Esc closes only the top screen');
  await p.keyboard.press('KeyM'); await p.locator('.mapc').click({ position: { x: 420, y: 420 } }); await p.keyboard.press('Escape'); ok(await until(async () => (await txt(p, '.tr .quest')).includes('Waypoint')), 'a waypoint from the map shows in the HUD');
await p.keyboard.down('KeyW'); await p.waitForTimeout(400); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); ok(await until(() => p.locator('#m-pause').isVisible()), 'losing focus pauses the game'); await p.keyboard.press('Escape'); const d1 = await dist(p); await p.waitForTimeout(700); ok(Math.abs((await dist(p)) - d1) <= 1, 'no stuck key after returning'); await p.keyboard.up('KeyW');
  await p.keyboard.press('Escape'); const c0 = await txt(p, '.clock'); await p.waitForTimeout(1500); ok(/^\d\d:\d\d$/.test(c0) && (await txt(p, '.clock')) === c0, 'pause stops the clock'); await p.keyboard.press('Escape');
  ok(await save(p), 'saving to slot 1'); const json = await exported(p); ok(JSON.parse(json).schemaVersion === 4, 'the export is readable JSON');
  await btn(p, 'Import Save').click(); await p.locator('#m-import textarea').fill('{"bad":1}'); await btn(p, 'Check and Import').click(); ok(await until(() => p.getByText('Import failed', { exact: false }).isVisible()), 'a broken import is refused with a reason');
  await p.locator('#m-import textarea').fill(json); await p.locator('#m-import select').selectOption('slot3'); await btn(p, 'Check and Import').click(); ok(await until(async () => (await p.locator('[data-slot=slot3]').innerText()).includes('Day 1')), 'a valid import writes to the chosen slot');
  await p.locator('#m-saves .x').click(); await btn(p, 'Return to Main Menu').click(); if (await btn(p, 'Save and Leave').isVisible().catch(() => false)) await btn(p, 'Save and Leave').click(); await p.waitForSelector('.menu'); ok(await btn(p, 'Continue').isVisible(), 'the menu offers Continue');
  await btn(p, 'Settings').click(); await p.locator('#m-settings').getByRole('tab', { name: 'Controls' }).click(); await p.locator('[data-a=map]').click(); await p.keyboard.press('KeyN'); ok((await p.locator('[data-a=map]').innerText()) === 'N', 'a key can be changed'); await p.keyboard.press('Escape');
  for (let i = 0; i < 4; i++) { await btn(p, 'Load Game').click(); await p.locator('[data-slot=slot3]').getByRole('button', { name: 'Load', exact: true }).click(); await p.waitForSelector('#hud:not([hidden])'); await ready(p); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await btn(p, 'Return to Main Menu').click(); if (await btn(p, 'Save and Leave').isVisible().catch(() => false)) await btn(p, 'Save and Leave').click(); await p.waitForSelector('.menu'); }
  ok(await p.locator('.hud').count() === 1 && await p.locator('.menu').count() === 1, 'repeated loads do not duplicate the interface');
  await btn(p, 'Continue').click(); await p.waitForSelector('#hud:not([hidden])'); await ready(p); await p.waitForTimeout(300); await p.keyboard.press('KeyN'); ok(await until(() => p.locator('#m-map').isVisible()), 'the changed key works in the game');
  for (const [w, h] of [[1920, 1080], [1024, 640], [1366, 768]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); const over = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.panel')].some((e) => e.getBoundingClientRect().right > innerWidth + 1)); ok(!over, `the layout fits ${w}×${h}`); }
  await p.context().close();
}
async function edge() {
  const c = await browser.newContext(), a = await c.newPage(); await a.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : g.call(this, t, ...r); }; });
  await a.goto(URL_); await a.waitForSelector('.failbox', { timeout: 20000 }); ok((await txt(a, '.failbox')).includes('WebGL 2'), 'without WebGL an explanation is shown'); await c.close();
  const p = await open(); await fresh(p); await p.waitForTimeout(500);
  await p.evaluate(() => { window.__x = document.querySelector('#scene').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__x.loseContext(); }); ok(await until(() => p.locator('#m-lost').isVisible()), 'a lost graphics context is reported');
  await p.evaluate(() => window.__x.restoreContext()); ok(await until(async () => !(await p.locator('#m-lost').count())), 'restoring the context resumes the game'); await p.context().close();
  const x = await browser.newContext(), q = await x.newPage(); q.on('pageerror', (e) => errors.push(e.message)); await q.addInitScript(() => { localStorage.setItem('prah-i-prisega:postavke', '{"quality":"low","intro":false}'); const e = () => { throw new DOMException('denied', 'SecurityError'); }; IDBFactory.prototype.open = e; Storage.prototype.setItem = e; });
  await q.goto(URL_); await q.waitForSelector('.menu', { timeout: 30000 }); await fresh(q); await q.waitForTimeout(400); await q.keyboard.press('Escape'); await btn(q, 'Save Game').click(); ok(await until(() => q.getByText("Permanent storage isn't allowed", { exact: false }).isVisible()), 'without storage the game runs and warns'); await x.close();
}
/** Loads an edited copy of a real export, through the same import screen a player uses. */
async function withSave(p, edit, load = true) {
  const s = edit(JSON.parse(base)); await btn(p, 'Load Game').click(); await btn(p, 'Import Save').click(); if (typeof s !== 'string') s.slotId = 'slot2'; await p.locator('#m-import textarea').fill(typeof s === 'string' ? s : JSON.stringify({ ...s, checksum: sum(s) })); await p.locator('#m-import select').selectOption('slot2'); await btn(p, 'Check and Import').click();
  if (await btn(p, 'Overwrite').isVisible().catch(() => false)) await btn(p, 'Overwrite').click(); await until(async () => /Day/.test(await p.locator('[data-slot=slot2]').innerText()));
  if (load) { await p.locator('[data-slot=slot2]').getByRole('button', { name: 'Load', exact: true }).click(); await p.waitForSelector('#hud:not([hidden])'); await ready(p); await p.waitForTimeout(400); }
}
let base = await readFile('e2e/base-save.json', 'utf8');
// Same integrity rule as SaveSystem.ts, so edited test saves pass the real check
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v));
const sum = (s) => { let h = 2166136261; for (const c of canon({ ...s, checksum: undefined, slotId: undefined })) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16); };
const place = (x, z, yaw, more = {}) => (s) => { Object.assign(s.player.position, { x, z }); s.player.yaw = yaw; Object.assign(s.player, more); s.world.timeMinutes = 600; return s; };
const menuBack = async (p) => { while (await p.locator('.veil .x').count()) await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await btn(p, 'Return to Main Menu').click(); if (await btn(p, 'Save and Leave').isVisible().catch(() => false)) await btn(p, 'Save and Leave').click(); await p.waitForSelector('.menu'); };

async function map() {
  const p = await open(); await withSave(p, place(-13, 38, 3.14)); await until(async () => (await p.locator('.am b').textContent()) !== ''); const ammo = await p.locator('.am b').textContent();
  await p.keyboard.press('KeyK'); const mini = btn(p, 'Open World Map'); ok((await mini.getAttribute('title')) === 'Open World Map · M', 'the minimap is a labelled button'); await mini.click(); ok(await p.locator('#m-map').isVisible(), 'clicking the minimap opens the map');
  ok((await p.locator('.am b').textContent()) === ammo && !(await txt(p, '.wanted')), 'opening the map with a drawn weapon fires nothing and causes no alarm'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + 'map-fit.png' });
  const cv = p.locator('.mapc'), box = await cv.boundingBox(), snap = () => cv.evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 401) h = (h * 31 + d[i]) | 0; return h; });
  const h0 = await snap(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.wheel(0, -600); await p.waitForTimeout(100); const h1 = await snap(); ok(h1 !== h0, 'the wheel zooms');
  await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2 + 40, { steps: 4 }); await p.mouse.up(); const h2 = await snap(); ok(h2 !== h1 && !(await p.getByText('Waypoint set', { exact: false }).count()), 'dragging pans and sets no waypoint');
  await btn(p, 'Center on Player').click(); await p.waitForTimeout(100); await p.screenshot({ path: OUT + 'map-town.png' });
  // The hotel is 44 m east and 9 m north of the player
  let found = false; for (let dx = 20; dx < 260 && !found; dx += 8) for (const dy of [-6, 2, -14]) { await p.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy); if ((await cv.evaluate((c) => c.style.cursor)) !== 'pointer') continue; await p.mouse.click(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy); if ((await txt(p, '.minfo')).includes('Marigold Hotel')) { found = true; break; } }
  const card = await txt(p, '.minfo'); ok(found && /Rooms from \$6/.test(card) && /Hot meals/.test(card), 'selecting the hotel shows its services'); if (found) { await btn(p, 'Set Waypoint').click(); ok(await p.getByText('Waypoint set.', { exact: false }).isVisible(), 'the hotel can be set as a waypoint'); }
  await btn(p, 'Hide Legend').click(); ok(await btn(p, 'Show Legend').isVisible(), 'the legend folds away'); await btn(p, 'Clear Waypoint').click(); ok(!(await btn(p, 'Clear Waypoint').count()), 'the waypoint can be cleared');
  await btn(p, 'Fit Whole Map').click(); await p.locator('#m-map .x').click(); ok(!(await p.locator('.veil').count()), 'the Close button returns to the game'); await p.keyboard.press('KeyM'); await p.keyboard.press('Escape'); ok(!(await p.locator('.veil').count()), 'Esc closes the map');
  await p.context().close();
  // Touch: tap the minimap, pinch the map
  const c = await browser.newContext({ viewport: { width: 420, height: 800 }, hasTouch: true, isMobile: true }), t = await c.newPage(); t.on('pageerror', (e) => errors.push(e.message)); await t.addInitScript(() => localStorage.setItem('prah-i-prisega:postavke', '{"quality":"low","intro":false}')); await t.goto(URL_); await t.waitForSelector('.menu', { timeout: 60000 }); await btn(t, 'New Game').tap(); await btn(t, 'Set Out for Last Ember').waitFor({ timeout: 90000 }); await btn(t, 'Set Out for Last Ember').tap(); await t.waitForTimeout(400);
  await btn(t, 'Open World Map').tap(); ok(await until(() => t.locator('#m-map').isVisible()), 'tapping the minimap opens the map'); await t.waitForTimeout(300);
  const tb = await t.locator('.mapc').boundingBox(), cdp = await c.newCDPSession(t), cx = tb.x + tb.width / 2, cy = tb.y + tb.height / 2, tp = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] : [] }), hs = () => t.locator('.mapc').evaluate((e) => { const d = e.getContext('2d').getImageData(0, 0, e.width, e.height).data; let h = 0; for (let i = 0; i < d.length; i += 401) h = (h * 31 + d[i]) | 0; return h; });
  const a = await hs(); await tp('touchStart', 30); for (const d of [45, 60, 80, 100]) await tp('touchMove', d); await tp('touchEnd'); await t.waitForTimeout(150); ok((await hs()) !== a && !(await t.getByText('Waypoint set', { exact: false }).count()), 'pinching zooms and sets no waypoint'); await t.screenshot({ path: OUT + 'map-touch.png' }); await c.close();
}
async function services() {
  const p = await open(); const cents = async () => Math.round(Number((await txt(p, '#hud p.money')).replace(/[^\d.]/g, '')) * 100);
  // The HUD counts up or down to the new sum: wait until it stands still
  const money = async () => { let a = -1, b = await cents(); while (a !== b) { a = b; await p.waitForTimeout(700); b = await cents(); } return b; };
  const talk = async (yes) => { await p.keyboard.press('KeyE'); if (!(await until(() => p.locator('.talk').isVisible(), 4000))) return false; const o = p.locator('.talk li button', { hasText: yes }); if (!(await o.count())) return false; await o.first().click(); return true; };
  await withSave(p, place(23.6, 27.6, 0, { moneyCents: 30000, nourishment: 40, rest: 30, hp: 60 })); const spots = [[23.6, 27.6], [24.5, 28], [26, 27], [27.5, 26.5]];
  let near = false; for (const [x, z] of spots) { for (const [k, ms] of [['KeyA', 0], ['KeyW', 350], ['KeyA', 350], ['KeyS', 500], ['KeyD', 350]]) { if (ms) { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); await p.waitForTimeout(200); } near = await p.locator('.prompt', { hasText: 'Harriet' }).isVisible(); if (near) break; } if (near) break; await menuBack(p); await withSave(p, place(x, z, Math.PI, { moneyCents: 30000, nourishment: 40, rest: 30, hp: 60 })); near = await p.locator('.prompt', { hasText: 'Harriet' }).isVisible(); if (near) break; }
  ok(near, 'the hotel keeper can be spoken to'); await p.screenshot({ path: OUT + 'hotel.png' }); if (near) {
    ok(await talk('What is cooking?'), 'the keeper offers meals'); const m0 = await money(); await p.locator('#m-meals [data-f=roast]').click(); await until(() => p.getByText('You ate: Roast Dinner.').isVisible()); await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok((await money()) === m0 - 600, 'one meal is charged once');
    ok(await talk('I need a room.'), 'the keeper offers rooms'); const m1 = await money(); await p.screenshot({ path: OUT + 'lodging.png' }); await p.locator('#m-lodging .buy:not(:disabled)').first().click(); ok(await until(() => p.getByText('The key is yours.').isVisible()), 'a room can be rented'); ok((await btn(p, 'Rent a Room').count()) === 0 && (await btn(p, 'Not at Your Bed').isDisabled()), 'no second rental, and sleeping needs the bed'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); const m2 = await money(); ok(m1 - m2 === 600 || m1 - m2 === 900, 'the room is charged once');
    ok(await save(p), 'saving with a rented room'); const sv = JSON.parse(await exported(p)); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await menuBack(p); base = JSON.stringify(sv);
  }
  await menuBack(p).catch(() => undefined);
  let shop = false; for (const [x, z, y] of [[-13, 53.6, 0], [-13, 52.8, 0], [-12.4, 53.4, 0]]) { await withSave(p, place(x, z, y, { moneyCents: 30000 })); shop = await until(() => p.locator('.prompt', { hasText: 'Calloway' }).isVisible(), 1500); if (shop) break; await menuBack(p); }
  ok(shop, 'the gunsmith can be spoken to'); if (shop) {
    ok(await talk('Show me your goods.'), 'the gunsmith opens the shop'); const m = await money(), card = p.locator('[data-w=trail_warden]'); await p.screenshot({ path: OUT + 'gunsmith.png' }); await card.getByRole('button', { name: 'Buy Weapon' }).click(); ok(await until(() => card.getByRole('button', { name: 'Equip', exact: true }).isVisible()), 'a bought weapon is owned, not equipped');
    await card.getByRole('button', { name: 'Equip', exact: true }).click(); ok(await until(async () => (await card.innerText()).includes('Equipped')), 'it can be equipped at the counter'); await p.keyboard.press('Escape'); await p.waitForTimeout(250); ok((await money()) === m - 4500, 'the weapon is charged once'); ok((await txt(p, '.gun')).includes('Trail Warden'), 'the HUD shows the new weapon');
    await p.keyboard.press('KeyI'); ok((await txt(p, '#m-inventory')).includes('Ember Six') && (await txt(p, '#m-inventory')).includes('Trail Warden'), 'the inventory lists both weapons'); await p.getByRole('tab', { name: 'Condition' }).click(); ok(/Nourishment/.test(await txt(p, '#m-inventory')) && /Stamina recovers at/.test(await txt(p, '#m-inventory')), 'the condition page explains food and rest'); await p.keyboard.press('Escape');
  }
  await p.context().close();
}
/** A genuine 1.0 save, exported before this update existed. */
async function saves() {
  const p = await open(), old = await readFile('src/tests/fixtures/v1/m01-saloon.json', 'utf8'), o = JSON.parse(old); base = old; await withSave(p, () => old); ok((await txt(p, '.money')).replace(/[^\d]/g, '') === String(o.player.moneyCents), 'a 1.0 save keeps its money');
  ok(await save(p), 'it can be saved again'); const n = JSON.parse(await exported(p)); ok(n.schemaVersion === 4 && n.player.nourishment > 0, 'it is now a schema 4 save'); ok(Object.keys(o.quests).every((k) => n.quests[k] && n.quests[k].status === o.quests[k].status && n.quests[k].stageId === o.quests[k].stageId) && JSON.stringify(o.player.weapons) === JSON.stringify(n.player.weapons) && JSON.stringify(o.campaign.evidenceIds) === JSON.stringify(n.campaign.evidenceIds), 'quests, weapons and evidence are unchanged'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.context().close();
}
/** Version 1.2: a finished 1.1 campaign continues into the Frontier Accord. */
async function frontier() {
  const p = await open(); base = await readFile('src/tests/fixtures/v2/campaign-done.json', 'utf8');
  const at = async (x, z, h) => { await p.reload(); await p.waitForSelector('.menu'); await withSave(p, (s) => { s.player.position = { x, y: 0, z }; s.player.lastSafePosition = { ...s.player.position }; s.player.mounted = false; s.world.timeMinutes = h * 60; s.world.weather = 'clear'; s.law.wantedLevel = 0; s.law.bountyCents = 0; s.player.moneyCents = 5000; return s; }); };
  const hud = (t) => until(async () => (await p.locator('.prompts').innerText()).toLowerCase().includes(t.toLowerCase()), 9000), cents = async () => Number((await txt(p, '#hud p.money')).replace(/[^\d]/g, '')), money = async () => { let a = -1, b = await cents(); while (a !== b) { a = b; await p.waitForTimeout(700); b = await cents(); } return b; }, talk = p.locator('.talk'), say = (t) => talk.getByRole('button', { name: t }).first().click();
  await at(89.1, 49.4, 5.3); ok(await money() === 5000, 'a finished 1.1 save opens'); await p.keyboard.press('KeyJ'); await p.getByRole('tab', { name: 'Story So Far' }).click(); ok(/Gray Lantern affair ended/.test(await txt(p, '#m-journal')), 'the journal tells the story so far'); await p.keyboard.press('Escape');
  ok(await hud('Sit down'), 'a bench offers a seat'); await p.keyboard.press('KeyE'); ok(await hud('Stand up'), 'the player sits'); await p.keyboard.down('KeyW'); await p.waitForTimeout(500); await p.keyboard.up('KeyW'); ok(await until(async () => !(await p.locator('.prompts').innerText()).includes('stand up')), 'walking gets up again');
  await p.keyboard.press('KeyM'); for (let i = 0; i < 8; i++) await btn(p, 'Zoom In').click(); ok(await p.locator('#m-map canvas').isVisible() && (await txt(p, '#m-map')).includes('Discover'), 'the map zooms to the streets and filters discoveries'); await p.screenshot({ path: OUT + 'frontier-map.png' }); await p.keyboard.press('Escape');
  await at(-15.5, 18.7, 10); ok(await hud('Talk'), 'Miriam is at the bar'); await p.keyboard.press('KeyE'); await say('Has anything happened'); ok(await until(async () => /Helen Price/.test(await talk.innerText()), 15000), 'she speaks of Helen Price'); await say("I'll go and see her"); ok(await until(async () => /Morning After/.test(await txt(p, '.tr'))), 'the first chapter of the accord begins');
  await p.waitForTimeout(500); await p.keyboard.press('KeyE'); await say('Ask for directions'); await say('A doctor'); ok(await until(async () => /meters|standing in front/.test(await talk.innerText()), 15000), 'directions name a distance and a way'); await say('Mark it on my map'); await p.waitForTimeout(300);
  await at(99.9, -12, 10); ok(await hud('timetable') || await hud('Read'), 'the coach timetable can be read'); await p.keyboard.press('KeyE'); const row = talk.getByRole('button', { name: 'Rivermark Landing' }), price = Math.round(Number((await row.innerText()).match(/\$([\d.]+)/)[1]) * 100); await row.click();
  ok(await until(async () => /Rivermark/.test(await txt(p, '.place')), 15000), 'the coach arrives in Rivermark'); ok(Math.abs(await money() - (5000 - price)) <= 100, `the fare of ${price} cents is paid once`); await p.screenshot({ path: OUT + 'frontier-rivermark.png' });
  await p.context().close();
}
/** Sound: count what the page really starts. */
async function sound() {
  const q = await browser.newContext({ viewport: { width: 1000, height: 600 } }), s = await q.newPage(); s.on('pageerror', (e) => errors.push(e.message)); s.setDefaultTimeout(45000);
  await s.addInitScript(() => { if (!localStorage.getItem('prah-i-prisega:postavke')) localStorage.setItem('prah-i-prisega:postavke', '{"quality":"low","pointerLock":false,"intro":false}'); window.__snd = { loops: 0, one: 0, osc: 0, ctx: [] }; const b = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) window.__snd.loops++; else window.__snd.one++; return b.apply(this, a); }; const o = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.__snd.osc++; return o.apply(this, a); }; const C = window.AudioContext; window.AudioContext = class extends C { constructor(...a) { super(...a); window.__snd.ctx.push(this); } }; });
  const snd = () => s.evaluate(() => ({ ...window.__snd, ctx: window.__snd.ctx.map((c) => c.state) })); await s.goto(URL_); await s.waitForSelector('.menu', { timeout: 60000 }); await fresh(s); await s.waitForTimeout(600);
  const s0 = await snd(); ok(s0.ctx.length === 1 && s0.ctx[0] === 'running' && s0.loops === 6, `one audio context with six ambient beds (${s0.ctx} ${s0.loops})`); await s.keyboard.press('KeyH'); await s.waitForTimeout(200); const s1 = await snd(); ok(s1.osc > s0.osc, 'the whistle starts'); await s.keyboard.down('KeyW'); await s.waitForTimeout(2500); await s.keyboard.up('KeyW'); ok((await snd()).one > s1.one + 2, 'footsteps sound while walking');
  await s.keyboard.press('Escape'); await btn(s, 'Settings').click(); await s.locator('#m-settings').getByRole('tab', { name: 'Sound' }).click(); for (const l of ['Master', 'Sound Effects', 'Horse', 'Ambient', 'Voices']) ok(await s.getByLabel(l, { exact: false }).locator('visible=true').first().isVisible(), `setting: ${l}`); await s.getByLabel('Mute everything').check(); await s.keyboard.press('Escape'); await s.keyboard.press('Escape'); await s.waitForTimeout(200); const s2 = await snd(); await s.keyboard.down('KeyW'); await s.waitForTimeout(1200); await s.keyboard.up('KeyW'); ok((await snd()).one === s2.one, 'mute stops new sounds');
  await s.reload(); await s.waitForSelector('.menu'); await btn(s, 'Settings').click(); await s.locator('#m-settings').getByRole('tab', { name: 'Sound' }).click(); ok(await s.getByLabel('Mute everything').isChecked(), 'the sound settings persist'); await s.getByLabel('Mute everything').uncheck(); await s.keyboard.press('Escape');
  for (let i = 0; i < 3; i++) { await btn(s, 'Continue').click(); await s.waitForSelector('#hud:not([hidden])'); await ready(s); await s.waitForTimeout(250); await s.keyboard.press('Escape'); await btn(s, 'Return to Main Menu').click(); if (await btn(s, 'Save and Leave').isVisible().catch(() => false)) await btn(s, 'Save and Leave').click(); await s.waitForSelector('.menu'); } const s3 = await snd(); ok(s3.loops === 6 && s3.ctx.length === 1, 'reloading a game never adds sound loops');
  await q.close();
}
try { for (const [n, f] of Object.entries({ game, weapons, interface: ui, edge, map, services, saves, sound, frontier })) if (which === 'all' || which === n) await f(); } catch (e) { for (const c of browser.contexts()) for (const q of c.pages()) await q.screenshot({ path: OUT + 'abort-' + which + '.png' }).catch(() => undefined); ok(false, 'aborted: ' + e.message.split('\n').slice(0, 4).join(' ')); }
ok(!errors.length, 'clean console, no external requests' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
await browser.close(); srv.close(); console.log(bad ? `FAILED: ${bad}` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
