// Minutes of real play in a browser: mixed movement and screens, watching errors, elements and heap. node e2e/soak.mjs [minutes]
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), MIN = Number(process.argv[2] ?? 10), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', webp: 'image/webp', webm: 'video/webm', svg: 'image/svg+xml' };
const srv = createServer(async (q, r) => { const f = q.url === '/' ? 'index.html' : q.url.slice(1); try { const d = await readFile((process.env.DIST ?? 'dist') + '/' + f); r.writeHead(200, { 'content-type': T[f.split('.').pop()] ?? '' }); r.end(d); } catch { r.writeHead(404); r.end(); } }); await new Promise((r) => srv.listen(4195, r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] }), p = await b.newPage({ viewport: { width: 800, height: 450 } }), err = [];
p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => m.type() === 'error' && err.push(m.text()));
await p.addInitScript(() => localStorage.setItem('prah-i-prisega:postavke', '{"quality":"low","pointerLock":false,"intro":false}'));
await p.goto('http://localhost:4195/'); await p.waitForSelector('.menu'); await p.getByRole('button', { name: 'New Game' }).click(); await p.getByRole('button', { name: 'Set Out for Last Ember' }).waitFor({ timeout: 90000 }); await p.keyboard.press('Enter');
const heap = () => p.evaluate(() => { globalThis.gc?.(); return { mb: Math.round(performance.memory.usedJSHeapSize / 1e6), el: document.querySelectorAll('*').length }; });
const K = ['KeyW', 'KeyW', 'KeyA', 'KeyD', 'KeyW'], end = Date.now() + MIN * 60000; let n = 0; console.log('start', await heap(), await p.locator('.clock').innerText());
while (Date.now() < end) {
  if (await p.locator('#m-downed').isVisible()) await p.getByRole('button', { name: 'Wake Up at the Clinic' }).click();
  if (await p.locator('.talk').isVisible()) { await p.keyboard.press('Escape'); await p.keyboard.press('Digit1'); }
  const k = K[n % K.length]; await p.keyboard.down('ShiftLeft'); await p.keyboard.down(k); await p.waitForTimeout(1500); await p.keyboard.up(k); await p.keyboard.up('ShiftLeft');
  await p.keyboard.press(['KeyH', 'KeyF', 'KeyE', 'KeyJ', 'KeyI', 'KeyM', 'Space', 'KeyF'][n % 8]); if ([3, 4, 5].includes(n % 8)) { await p.waitForTimeout(250); await p.keyboard.press('Escape'); if (await p.locator('#m-pause').isVisible()) await p.keyboard.press('Escape'); }
  if (++n % 20 === 0) console.log(Math.round((end - Date.now()) / 1000) + ' s left', await heap(), (await p.locator('.clock').innerText()).replace(/\n/g, ' '));
}
console.log('end', await heap(), await p.locator('.clock').innerText(), 'errors:', err.length, err.slice(0, 5)); await b.close(); srv.close(); process.exit(err.length ? 1 : 0);
