// Provjera produkcijskog builda stvarnim kontrolama. Pokretanje: npm run build && npm run e2e [igra|oruzje|sucelje|rubno]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const which = process.argv[2] ?? 'sve', PORT = { sucelje: 4192, oruzje: 4193, rubno: 4194 }[which] ?? 4191, URL_ = `http://localhost:${PORT}/igra/`, OUT = 'e2e/out/';
mkdirSync(OUT, { recursive: true });
// Obični statički poslužitelj na podputanji: dokazuje da dist/ radi bez pravila poslužitelja i izvan korijena domene.
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const srv = createServer(async (q, r) => { const f = q.url.split('?')[0].replace('/igra/', '') || 'index.html'; try { if (f.includes('..')) throw 0; const d = await readFile('dist/' + f); r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); } });
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const t0 = Date.now();
const ok = (c, m) => { console.log(`${c ? 'PROŠLO' : 'PALO  '} ${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`); if (!c) bad++; };
const errors = [];
async function open(vp = { width: 1366, height: 768 }) {
  const ctx = await browser.newContext({ viewport: vp, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(); p.setDefaultTimeout(12000);
  // Programski WebGL je spor: kreni od niske kvalitete ako postavke još ne postoje.
  await p.addInitScript(() => { const k = 'prah-i-prisega:postavke'; if (!localStorage.getItem(k)) localStorage.setItem(k, '{"quality":"low"}'); });
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); p.on('pageerror', (e) => errors.push(e.message)); p.on('requestfailed', (r) => errors.push('zahtjev: ' + r.url()));
  p.on('request', (r) => { if (!r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url())) errors.push('vanjski zahtjev: ' + r.url()); });
  await p.goto(URL_); await p.waitForSelector('.menu', { timeout: 60000 }); return p;
}
const btn = (p, n) => p.getByRole('button', { name: n, exact: true });
const txt = (p, s) => p.locator(s).innerText();
const until = async (f, ms = 12000) => { const e = Date.now() + ms; while (Date.now() < e) { if (await f()) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
const dist = async (p) => Number((await txt(p, '.tr .quest')).match(/(\d+) m/)?.[1] ?? 0);
const save = (p) => (async () => { await p.keyboard.press('Escape'); await btn(p, 'Spremi igru').click(); await p.locator('[data-slot=slot1]').getByRole('button', { name: 'Spremi ovdje' }).click(); if (await btn(p, 'Prebriši').isVisible().catch(() => false)) await btn(p, 'Prebriši').click(); return until(() => p.getByText('Spremljeno.').isVisible()); })();
const exported = async (p) => { await p.locator('[data-slot=slot1]').getByRole('button', { name: 'Izvoz' }).click(); const v = await p.locator('#m-export textarea').inputValue(); await p.keyboard.press('Escape'); return v; };
const turn = async (p, rad) => { const px = -rad / 0.0026, n = Math.ceil(Math.abs(px) / 250); for (let i = 0; i < n; i++) { await p.mouse.move(683, 380); await p.mouse.down(); await p.mouse.move(683 + px / n, 380, { steps: 2 }); await p.mouse.up(); } };
const quality = async (p) => { await btn(p, 'Postavke').click(); await p.locator('#m-settings select').first().selectOption('medium'); await p.locator('#m-settings select').first().selectOption('low'); await p.getByLabel('Zaključaj pokazivač pri igri').uncheck(); await p.keyboard.press('Escape'); };

async function igra() {
  const p = await open(); ok(!(await btn(p, 'Nastavi').isVisible()), 'bez spremanja nema gumba Nastavi');
  await quality(p); await btn(p, 'Nova igra').click(); ok(await btn(p, 'Kreni prema Last Emberu').isVisible(), 'uvod je prikazan'); await p.keyboard.press('Enter');
  ok(await until(async () => (await dist(p)) > 100), 'HUD prati prvu misiju');
  const d0 = await dist(p); await p.keyboard.down('KeyW'); ok(await until(async () => (await dist(p)) < d0 - 3), 'W pomiče lika prema cilju'); await p.keyboard.up('KeyW');
  await p.waitForTimeout(400); const d1 = await dist(p); await p.waitForTimeout(500); ok(Math.abs((await dist(p)) - d1) <= 1, 'lik staje kad se tipka otpusti');
  await p.keyboard.press('KeyH'); ok(await until(() => p.locator('.prompt', { hasText: 'Uzjaši' }).isVisible()), 'pozvani konj dolazi'); await p.keyboard.press('KeyF');
  await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); ok(await until(async () => (await txt(p, '.tr .quest')).includes('Miriam'), 25000), 'galop do Last Embera otvara novu etapu'); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
  await p.screenshot({ path: OUT + 'jahanje.png' }); await p.waitForTimeout(900); await p.keyboard.press('KeyF');
  await p.keyboard.press('KeyM'); await p.locator('.travel').getByRole('button', { name: 'Last Ember' }).click(); await p.waitForTimeout(2500);
  ok(await save(p), 'ručno spremanje'); let s = JSON.parse(await exported(p)); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  ok(Math.hypot(s.player.position.x + 66, s.player.position.z - 42) < 5, 'brzo putovanje vodi na sigurnu točku');
  // Ponovno učitavanje stranice i nastavak
  await p.reload(); await p.waitForSelector('.menu'); await btn(p, 'Nastavi').click(); ok(await until(async () => (await txt(p, '.tr .quest')).includes('Miriam')), 'Nastavi vraća istu etapu nakon osvježavanja');
  ok((await txt(p, '.money')).includes('26.00'), 'novac je sačuvan'); await p.waitForTimeout(300);
  await turn(p, Math.PI / 2 - s.player.yaw); await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft'); let m = 999; await until(async () => { const d = await dist(p); if (d > m) return true; m = Math.min(m, d || 999); return m <= 20; }, 30000); await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW');
  ok(m < 26, `hod glavnom ulicom do salona (${m} m)`); await turn(p, Math.PI / 2); await p.keyboard.down('KeyW');
  const sees = () => p.locator('.prompt', { hasText: 'Miriam' }).isVisible(); let at = await until(sees, 9000); await p.keyboard.up('KeyW');
  if (!at) { await p.keyboard.down('KeyA'); at = await until(sees, 6000); await p.keyboard.up('KeyA'); } // uz šank
  await p.screenshot({ path: OUT + 'salon.png' }); ok(at, 'ulazak u salon i upit za razgovor');
  if (at) { await p.keyboard.press('KeyE'); ok(await until(() => p.locator('.talk').isVisible()), 'E otvara razgovor'); for (let i = 0; i < 8 && await p.locator('.talk').isVisible(); i++) { await p.keyboard.press('Digit1'); await p.waitForTimeout(250); } ok(await until(async () => (await txt(p, '.tr .quest')).includes('kuvert')), 'razgovor pokreće etapu s kuvertom'); }
  await p.context().close();
}
async function oruzje() {
  const p = await open(); await quality(p); await btn(p, 'Nova igra').click(); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  await p.keyboard.press('KeyK'); await p.keyboard.down('KeyQ'); await p.waitForTimeout(500); ok(await p.locator('.cross.on').count() === 1, 'nišan se vidi samo pri nišanjenju'); await p.mouse.click(683, 384); ok(await until(async () => (await txt(p, '.am b')) === '5'), 'hitac troši jedan metak'); await p.keyboard.up('KeyQ');
  await p.keyboard.press('KeyR'); ok(await until(async () => (await txt(p, '.am b')) === '6' && (await txt(p, '.am span')).includes('11')), 'punjenje uzima točno jedan metak'); ok(await p.locator('.cross.on').count() === 0, 'nišan nestaje');
  await p.context().close();
}
async function sucelje() {
  const p = await open(); await quality(p); await btn(p, 'Nova igra').click(); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  for (const [k, n] of [['KeyI', 'inventory'], ['KeyJ', 'journal'], ['KeyM', 'map']]) { await p.keyboard.press(k); const a = await p.locator('#m-' + n).isVisible(); await p.keyboard.press(k); ok(a && !(await p.locator('#m-' + n).isVisible()), `${n} se otvara i zatvara istom tipkom`); }
  await p.keyboard.press('Tab'); ok(await p.locator('#m-inventory').isVisible(), 'Tab otvara inventar'); await p.keyboard.press('Escape'); ok(!(await p.locator('.veil').count()), 'Esc zatvara samo gornji zaslon');
  await p.keyboard.press('KeyM'); await p.locator('.mapc').click({ position: { x: 300, y: 200 } }); await p.keyboard.press('Escape'); ok(await until(async () => (await txt(p, '.tr .quest')).includes('Odredište')), 'odredište s karte vidi se u HUD-u');
await p.keyboard.down('KeyW'); await p.waitForTimeout(400); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); ok(await until(() => p.locator('#m-pause').isVisible()), 'gubitak fokusa pauzira igru'); await p.keyboard.press('Escape'); const d1 = await dist(p); await p.waitForTimeout(700); ok(Math.abs((await dist(p)) - d1) <= 1, 'nakon povratka nema zapele tipke'); await p.keyboard.up('KeyW');
  await p.keyboard.press('Escape'); const c0 = await txt(p, '.place'); await p.waitForTimeout(1500); ok((await txt(p, '.place')) === c0, 'pauza zaustavlja vrijeme'); await p.keyboard.press('Escape');
  ok(await save(p), 'spremanje u mjesto 1'); const json = await exported(p); ok(JSON.parse(json).schemaVersion === 1, 'izvoz je čitljiv JSON');
  await btn(p, 'Uvezi spremanje').click(); await p.locator('#m-import textarea').fill('{"loše":1}'); await btn(p, 'Provjeri i uvezi').click(); ok(await until(() => p.getByText('Uvoz nije uspio', { exact: false }).isVisible()), 'neispravan uvoz odbijen je s razlogom');
  await p.locator('#m-import textarea').fill(json); await p.locator('#m-import select').selectOption('slot3'); await btn(p, 'Provjeri i uvezi').click(); ok(await until(async () => (await p.locator('[data-slot=slot3]').innerText()).includes('Dan 1')), 'ispravan uvoz piše u odabrano mjesto');
  await p.locator('#m-saves .x').click(); await btn(p, 'Glavni izbornik').click(); if (await btn(p, 'Spremi i izađi').isVisible().catch(() => false)) await btn(p, 'Spremi i izađi').click(); await p.waitForSelector('.menu'); ok(await btn(p, 'Nastavi').isVisible(), 'izbornik nudi Nastavi');
  await btn(p, 'Kontrole').click(); await p.locator('[data-a=map]').click(); await p.keyboard.press('KeyN'); ok((await p.locator('[data-a=map]').innerText()) === 'N', 'tipka se može promijeniti'); await p.keyboard.press('Escape');
  for (let i = 0; i < 4; i++) { await btn(p, 'Učitaj igru').click(); await p.locator('[data-slot=slot3]').getByRole('button', { name: 'Učitaj' }).click(); await p.waitForSelector('#hud:not([hidden])'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await btn(p, 'Glavni izbornik').click(); if (await btn(p, 'Spremi i izađi').isVisible().catch(() => false)) await btn(p, 'Spremi i izađi').click(); await p.waitForSelector('.menu'); }
  ok(await p.locator('.hud').count() === 1 && await p.locator('.menu').count() === 1, 'ponovljena učitavanja ne umnažaju sučelje');
  await btn(p, 'Nastavi').click(); await p.waitForSelector('#hud:not([hidden])'); await p.waitForTimeout(300); await p.keyboard.press('KeyN'); ok(await until(() => p.locator('#m-map').isVisible()), 'promijenjena tipka vrijedi u igri');
  for (const [w, h] of [[1920, 1080], [1024, 640], [1366, 768]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); const over = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.panel')].some((e) => e.getBoundingClientRect().right > innerWidth + 1)); ok(!over, `raspored stane u ${w}×${h}`); }
  await p.context().close();
}
async function rubno() {
  const c = await browser.newContext(), a = await c.newPage(); await a.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : g.call(this, t, ...r); }; });
  await a.goto(URL_); await a.waitForSelector('.failbox', { timeout: 20000 }); ok((await txt(a, '.failbox')).includes('WebGL 2'), 'bez WebGL-a prikazuje se objašnjenje'); await c.close();
  const p = await open(); await btn(p, 'Nova igra').click(); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  await p.evaluate(() => { window.__x = document.querySelector('#scene').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__x.loseContext(); }); ok(await until(() => p.locator('#m-lost').isVisible()), 'gubitak grafičkog konteksta prijavljen je igraču');
  await p.evaluate(() => window.__x.restoreContext()); ok(await until(async () => !(await p.locator('#m-lost').count())), 'povrat konteksta nastavlja igru'); await p.context().close();
  const x = await browser.newContext(), q = await x.newPage(); q.on('pageerror', (e) => errors.push(e.message)); await q.addInitScript(() => { localStorage.setItem('prah-i-prisega:postavke', '{"quality":"low"}'); const e = () => { throw new DOMException('odbijeno', 'SecurityError'); }; IDBFactory.prototype.open = e; Storage.prototype.setItem = e; });
  await q.goto(URL_); await q.waitForSelector('.menu', { timeout: 30000 }); await btn(q, 'Nova igra').click(); await q.keyboard.press('Enter'); await q.waitForTimeout(400); await q.keyboard.press('Escape'); await btn(q, 'Spremi igru').click(); ok(await until(() => q.getByText('nije dopuštena trajna pohrana', { exact: false }).isVisible()), 'bez pohrane igra radi i upozorava'); await x.close();
}
try { for (const [n, f] of Object.entries({ igra, oruzje, sucelje, rubno })) if (which === 'sve' || which === n) await f(); } catch (e) { ok(false, 'prekid: ' + e.message.split('\n').slice(0, 4).join(' ')); }
ok(!errors.length, 'konzola bez pogrešaka, mreža bez vanjskih zahtjeva' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
await browser.close(); srv.close(); console.log(bad ? `NEUSPJEH: ${bad}` : 'SVE PROŠLO'); process.exit(bad ? 1 : 0);
