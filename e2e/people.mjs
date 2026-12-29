// Twenty conversations with twenty people in a running game: what they say, in which voice, and what their faces do meanwhile. node e2e/people.mjs
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright'), N = Number(process.argv[2] ?? 20), PORT = 4189;
const srv = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await srv.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await browser.newPage({ viewport: { width: 640, height: 360 } }), errors = [], t0 = Date.now(); let bad = 0; p.setDefaultTimeout(30000);
const ok = (v, t) => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', ((Date.now() - t0) / 1000).toFixed(1) + 's', t); };
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/WebSocket|vite/i.test(m.text()) && errors.push(m.text()));
await p.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><html lang=en><meta charset=utf-8><canvas id=scene tabindex=0></canvas><div id=ui></div>' }));
try {
  await p.goto(`http://localhost:${PORT}/blank.html`);
  const ids = await p.evaluate(async (N) => {
    await import('/src/ui/styles.css'); const { App } = await import('/src/app/App.ts'), { personaOf } = await import('/src/content/persona.ts'); const a = (window.a = new App(document.querySelector('#scene'), document.querySelector('#ui'))); window.personaOf = personaOf;
    await a.boot(async () => {}); a.settings.quality = 'low'; a.applySettings(); a.audio.unlock(); a.newGame(); await new Promise((r) => { const i = setInterval(() => { if (!a.prep) { clearInterval(i); r(); } }, 100); }); a.screens.closeAll(); const g = a.sim; g.s.world.timeMinutes = 11 * 60; g.s.world.weather = 'clear'; g.teleport(-13, 40);
    // As mixed a company as the town has to offer: first one of every character, then the rest
    const l = g.actors.filter((x) => x.def && !x.hidden && x.kind !== 'enemy' && Math.hypot(x.x + 13, x.z - 40) < 260), seen = new Set(), one = []; for (const x of l) { const t = personaOf(x.def).trait; if (!seen.has(t)) { seen.add(t); one.push(x); } }
    return [...one, ...l.filter((x) => !one.includes(x))].slice(0, N + 12).map((x) => x.id);
  }, N);
  await p.evaluate(() => a.speech.load()); const got = [], turned = [];
  for (const id of ids) {
    if (got.length >= N) break;
    const start = await p.evaluate((id) => { const g = a.sim, x = g.actors.find((q) => q.id === id); if (!x || x.hidden) return null; const b = a.sim.world?.buildingAt?.(x.x, x.z); g.teleport(x.x + Math.sin(x.yaw) * 1.7, x.z + Math.cos(x.yaw) * 1.7); g.talkTo(x); return g.dialogue ? { name: x.name, ...personaOf(x.def) } : null; }, id); if (!start) { turned.push(id); continue; }
    const watch = await p.evaluate(async (id) => { const o = { text: '', jaw: [], wide: [], lvl: [], covered: false }; const e = performance.now() + 9000; let from = 0; await a.speech.load?.(); while (performance.now() < e) { await new Promise((r) => setTimeout(r, 50)); const c = a.speech.current; if (!c) { if (from) break; continue; } if (c.id !== id) continue; o.text ||= c.text; o.covered = a.speech.covered; const m = a.speech.mouth(id), h = a.r.views.get(id)?.h; if (m && h) { from ||= performance.now(); o.lvl.push(m.jaw); o.jaw.push(h.face[0]); o.wide.push(m.wide - m.purse || 0); } if (from && performance.now() - from > 1700) break; } return o; }, id);
    const next = await p.evaluate(async (id) => { const g = a.sim, sleep = (t) => new Promise((r) => setTimeout(r, t)); while (a.speech.current) a.speech.skip(); const l = g.choices().map((c) => c.c.t), i = Math.max(0, ['Greet', 'Ask about them', 'Ask about the town'].map((t) => l.indexOf(t)).find((k) => k >= 0) ?? 0); if (!l.length) return { n: 0, reply: '' }; a.screens.pick(i);
      // Elias speaks first; the answer comes after him
      let reply = '', own = ''; const e = performance.now() + 6000; while (performance.now() < e && !reply) { await sleep(40); const c = a.speech.current; if (c?.id === 'elias') { own = c.text; a.speech.skip(); } else if (c?.id === id) reply = c.text; } const out = { n: l.length, asked: l[i], own, reply }; a.speech.stop(); g.closeDialogue(); a.speech.stop(); return out; }, id);
    const r = (l) => (l.length ? Math.max(...l) - Math.min(...l) : 0); got.push({ id, ...start, ...next, first: watch.text, covered: watch.covered, open: r(watch.jaw), shape: r(watch.lvl), frames: watch.jaw.length });
    console.log(`  ${String(got.length).padStart(2)} ${start.name} (${start.sex}, ${start.age}, ${start.trait}, voice ${start.voice}): “${watch.text}” → ${next.asked}: “${next.own}” → “${next.reply.slice(0, 110)}” | jaw ${r(watch.jaw).toFixed(2)} in ${watch.jaw.length} looks`);
  }
  if (turned.length) console.log(`  not to be spoken to just then: ${turned.join(', ')}`);
  const set = (k) => new Set(got.map((g) => g[k])).size; ok(got.length >= Math.min(20, N), `${got.length} different people were spoken to`);
  ok(set('voice') >= 10, `${set('voice')} voices among them`); ok(set('trait') >= 8, `${set('trait')} characters among them`); ok(set('sex') === 2 && set('age') >= 2, `men and women, ${set('age')} ages`);
  ok(set('first') >= got.length * 0.9, `${set('first')} different greetings`); ok(set('reply') >= got.length * 0.85, `${set('reply')} different answers`);
  ok(got.every((g) => g.covered), `every greeting is recorded (${got.filter((g) => g.covered).length} of ${got.length})`); ok(got.filter((g) => g.open > 0.08).length >= got.length * 0.9, `${got.filter((g) => g.open > 0.08).length} of ${got.length} faces open and close the mouth while they speak`);
  const still = await p.evaluate(async () => { const w = a.r.world, sleep = (t) => new Promise((r) => setTimeout(r, t)); a.screens.closeAll(); const e = performance.now() + 60000; while (!w.complete && performance.now() < e) await sleep(200); let n = 0; for (const k of ['buildCell', 'buildTile', 'interior']) { const f = w[k]; w[k] = function (...x) { n++; return f.apply(this, x); }; } await sleep(3000); return [w.complete, n]; });
  ok(still[0] && still[1] === 0, `the country around a standing player gets finished and is then left alone (${still[1]} blocks rebuilt)`);
  ok(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
} catch (e) { ok(false, 'aborted: ' + String(e.message).slice(0, 300)); }
console.log(bad ? 'FAILED: ' + bad : 'ALL PASSED'); await browser.close(); await srv.close(); process.exit(bad ? 1 : 0);
