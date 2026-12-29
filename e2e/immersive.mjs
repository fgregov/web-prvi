// Speech, piano, rooms and the new country, checked in a running game with real audio decoding. node e2e/immersive.mjs
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const srv = await createServer({ server: { port: 4188, strictPort: true }, logLevel: 'error' }); await srv.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await browser.newPage({ viewport: { width: 800, height: 450 } }), errors = [], t0 = Date.now(); let bad = 0, lose = false; p.setDefaultTimeout(20000);
const ok = (v, t) => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', ((Date.now() - t0) / 1000).toFixed(1) + 's', t); };
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/WebSocket|vite|ERR_FAILED/i.test(m.text()) && errors.push(m.text()));
p.on('request', (r) => { if (!/^(http:\/\/localhost:4188|data:|blob:)/.test(r.url())) errors.push('external ' + r.url()); });
await p.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><html lang=en><meta charset=utf-8><canvas id=scene tabindex=0></canvas><div id=ui></div>' }));
await p.route('**/voice/p*.bin', (r) => (lose ? r.abort() : r.continue()));
const boot = async () => {
  await p.goto('http://localhost:4188/blank.html'); await p.evaluate(async () => {
    await import('/src/ui/styles.css'); const { App } = await import('/src/app/App.ts'); const a = (window.a = new App(document.querySelector('#scene'), document.querySelector('#ui')));
    await a.boot(async () => {}); a.settings.quality = 'low'; a.applySettings(); a.audio.unlock();
  });
};
const until = async (f, ms = 15000) => { const e = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > e) return false; await p.waitForTimeout(120); } };
const ev = (f, x) => p.evaluate(f, x), wait = (t) => p.waitForTimeout(t);
try {
  await boot();
  await ev(async () => { a.newGame(); await new Promise((r) => { const i = setInterval(() => { if (!a.prep) { clearInterval(i); r(); } }, 100); }); a.screens.closeAll(); a.sim.s.world.timeMinutes = 19 * 60; a.sim.s.world.weather = 'clear'; a.sim.teleport(-13, 28); });
  // Piano
  const snd = () => ev(() => ({ ...a.audio.stats(), music: a.music.state, gain: a.music.clip?.g.gain.value ?? -1, low: a.music.clip?.lp?.frequency.value ?? -1, duck: a.audio.duckG.gain.value, phase: a.speech.phase, st: { ...a.speech.stats } }));
  ok(await until(async () => (await snd()).music.heard, 30000), 'the piano sounds in the evening'); await wait(1500); let s = await snd(); const inside = s.gain;
  const who = await ev(() => { const st = a.music.at.station, q = a.sim.actors.find((x) => x.station === st); return q && { act: q.act, role: q.def?.role, d: Math.hypot(q.x - a.music.at.x, q.z - a.music.at.z) }; });
  ok(who?.act === 'piano' && who.d < 1, `it comes from ${who?.role ?? 'nobody'} seated at the instrument (${s.music.track})`);
  const seats = await ev(() => { const l = a.sim.actors.filter((x) => !x.hidden && x.station).map((x) => x.station); return [l.length, new Set(l).size]; }); ok(seats[0] === seats[1], `one person per place (${seats[0]} places taken)`);
  ok(await until(() => ev(() => [...a.sim.tables.tables.values()].some((t) => ['deal', 'play', 'take', 'show'].includes(t.phase))), 40000), 'a card round is being played');
  // Outside and back in, several times
  await ev(() => a.sim.teleport(-13, 46)); await wait(2500); const out = (await snd()).gain; ok(out < inside * 0.7, `the piano is quieter outside (${inside.toFixed(2)} inside, ${out.toFixed(2)} outside)`);
  await ev(() => a.sim.teleport(-13, 140)); await wait(1500); ok((await snd()).clips === 0, 'far away there is no music at all');
  for (let i = 0; i < 5; i++) { await ev(() => a.sim.teleport(-13, 28)); await wait(700); await ev(() => a.sim.teleport(-13, 44)); await wait(400); }
  await ev(() => a.sim.teleport(-13, 28)); await until(async () => (await snd()).music.heard, 30000); await wait(800); s = await snd(); const ids = await ev(() => [a.sim.actors.length, new Set(a.sim.actors.map((x) => x.id)).size]);
  ok(s.clips <= 2 && s.loops === 6 && ids[0] === ids[1], `entering again and again adds nothing (${s.clips} recordings, ${s.loops} beds, ${ids[0]} people)`);
  // Speech over the piano
  await ev(() => { const g = a.sim, m = g.actors.find((x) => x.id === 'miriam'); g.teleport(m.x, m.z + 2.2); g.talkTo(m); }); ok(await until(async () => (await snd()).st.started > 0), 'Miriam is heard'); await wait(500); s = await snd();
  const sub = await ev(() => [document.querySelector('.talk .line')?.textContent, a.speech.current?.text]); ok(sub[0] && sub[0] === sub[1], 'the subtitle is the spoken line'); ok(s.duck < 0.6, `the piano steps back while somebody speaks (${s.duck.toFixed(2)})`);
  ok(await until(async () => (await ev(() => (a.speech.mouth('miriam')?.jaw ?? 0))) > 0.05, 6000), 'her mouth follows her own voice');
  await p.keyboard.press('KeyE'); await wait(1200); s = await snd(); ok(s.phase === 'awaitingChoice' && s.st.skipped === 1 && s.duck > 0.7, 'E skips the line and the piano returns');
  await ev(() => a.screens.pick(0)); ok(await until(() => ev(() => a.speech.current?.id === 'elias' && (a.speech.mouth('elias')?.jaw ?? 0) > 0.03)), 'Elias says the chosen answer'); ok(await until(() => ev(() => a.speech.current?.id === 'miriam'), 12000), 'then the other person goes on');
  // Pausing keeps the word, leaving ends it
  await ev(() => a.screens.pause()); await wait(400); s = await snd(); ok(s.clips === 0, 'a menu silences voice and piano'); await ev(() => a.screens.closeAll()); await wait(600); ok(await ev(() => a.speech.current?.id === 'miriam' || a.speech.phase === 'awaitingChoice'), 'and the line goes on afterwards');
  await ev(() => a.sim.closeDialogue()); await wait(700); ok((await ev(() => a.speech.current)) === null, 'leaving the conversation leaves no voice behind');
  // Settings
  await ev(() => { Object.assign(a.settings, { dialogue: 0.4, music: 0.3, ambientVoice: 0.2, subSize: 'xl', subBack: false, autoAdvance: true }); a.applySettings(); });
  // The new country: save there, reload the page, continue
  const spot = await ev(async () => { const g = a.sim; const { POIS } = await import('/src/world/worldDefinition.ts'); const q = POIS.find((x) => x.id === 'coldspring'); g.teleport(...q.safe); g.s.world.timeMinutes = 600; return q.name; }); await until(() => ev(() => a.sim.s.player.discoveredPoIs.includes('coldspring')));
  await ev(() => a.saveTo('slot1')); const was = await ev(() => { const x = a.sim.s; return { x: x.player.position.x, z: x.player.position.z, money: x.player.moneyCents, found: x.player.discoveredPoIs.length, horses: JSON.stringify(x.horses ?? x.player.horses ?? null)?.length }; });
  await boot(); const set = await ev(() => a.settings); ok(set.dialogue === 0.4 && set.music === 0.3 && set.subSize === 'xl' && set.subBack === false && set.autoAdvance === true, 'voice, music and subtitle settings persist');
  await ev(async () => { await a.loadSlot('slot1'); await new Promise((r) => { const i = setInterval(() => { if (!a.prep) { clearInterval(i); r(); } }, 100); }); }); const now = await ev(() => { const x = a.sim.s; return { x: x.player.position.x, z: x.player.position.z, money: x.player.moneyCents, found: x.player.discoveredPoIs.length, horses: JSON.stringify(x.horses ?? x.player.horses ?? null)?.length, place: a.sim.world.poiAt(x.player.position.x, x.player.position.z, 10)?.name }; });
  ok(Math.hypot(now.x - was.x, now.z - was.z) < 1 && now.money === was.money && now.found === was.found && now.horses === was.horses && now.place === spot, `a save made at ${spot} opens at ${now.place}`);
  // A lost recording
  lose = true; await ev(() => { Object.assign(a.settings, { autoAdvance: false, dialogue: 1 }); a.applySettings(); a.audio.unlock(); a.speech.packs?.clear?.(); a.speech.bufs?.clear?.(); const g = a.sim; g.s.world.timeMinutes = 660; g.teleport(-13, 28); }); await wait(1500);
  await ev(() => { const g = a.sim, m = g.actors.find((x) => x.id === 'miriam'); g.teleport(m.x, m.z + 2.2); g.talkTo(m); }); ok(await until(async () => (await snd()).phase === 'awaitingChoice'), 'without its file a line does not hold the conversation');
  ok(await ev(() => !!document.querySelector('.talk .line')?.textContent && a.speech.stats.missing > 0), 'and its text stays on the screen'); const m0 = await ev(() => a.sim.dialogue.id); await ev(() => a.screens.pick(0)); await until(async () => (await snd()).phase === 'awaitingChoice'); ok((await ev(() => a.sim.dialogue?.id)) !== m0, 'and the answer still leads on'); lose = false; await ev(() => a.sim.closeDialogue());
  // Repeated loading
  await ev(() => a.saveTo('slot1')); for (let i = 0; i < 6; i++) { await ev(async () => { await a.loadSlot('slot1'); await new Promise((r) => { const i = setInterval(() => { if (!a.prep) { clearInterval(i); r(); } }, 100); }); }); await wait(350); await ev(() => { a.screens.pause(); }); await wait(100); await ev(() => a.screens.closeAll()); } await wait(2500); s = await snd();
  const n = await ev(() => { let f = 0; return new Promise((r) => { const o = a.r.render.bind(a.r); a.r.render = (...x) => { f++; return o(...x); }; let raf = 0; const t = performance.now(), k = () => { raf++; performance.now() - t < 2500 ? requestAnimationFrame(k) : r([f, raf, a.sim.actors.length, new Set(a.sim.actors.map((q) => q.id)).size]); }; requestAnimationFrame(k); }); });
  ok(s.loops === 6 && s.clips <= 2 && n[0] <= n[1] + 1 && n[2] === n[3], `six reloads and pauses leave one loop and one of everybody (${n[0]} pictures in ${n[1]} frames, ${s.clips} recordings, ${n[2]} people)`);
} catch (e) { ok(false, 'aborted: ' + e.message.split('\n').slice(0, 3).join(' ')); }
ok(!errors.length, 'clean console, no external requests' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
await browser.close(); await srv.close(); console.log(bad ? `FAILED: ${bad}` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
