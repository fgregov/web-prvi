import '@fontsource/zilla-slab/latin-600.css';
import '@fontsource/zilla-slab/latin-ext-600.css';
import '@fontsource/zilla-slab/latin-700.css';
import '@fontsource/zilla-slab/latin-ext-700.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-ext-400.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-ext-700.css';
import './ui/styles.css';
import { App } from './app/App';
import { h } from './ui/dom';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!, ui = document.querySelector<HTMLElement>('#ui')!, load = document.querySelector<HTMLElement>('#load')!;
const text = load.querySelector('p')!, bar = load.querySelector('i')!;
const frame = () => new Promise<void>((r) => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(() => setTimeout(f)); setTimeout(f, 120); });

function fail(title: string, msg: string) { load.replaceChildren(h('div', { class: 'failbox' }, h('h1', {}, title), h('p', {}, msg), h('button', { class: 'pri', click: () => location.reload() }, 'Pokušaj ponovno'))); }
try {
  const app = new App(canvas, ui);
  await app.boot(async (t, k) => { text.textContent = t + '…'; bar.style.transform = `scaleX(${k})`; await frame(); });
  load.remove();
} catch (e) {
  console.error(e);
  const gl = e instanceof Error && /webgl/i.test(e.message);
  fail(gl ? 'Preglednik ne može prikazati 3D' : 'Pokretanje nije uspjelo', gl ? 'Igra treba WebGL 2. Uključi hardversko ubrzanje u postavkama preglednika ili pokušaj u novijem Chromeu, Edgeu ili Firefoxu.' : 'Dogodila se neočekivana pogreška. Spremljene igre nisu promijenjene.');
}
