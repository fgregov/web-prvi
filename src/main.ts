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

function fail(title: string, msg: string) { load.replaceChildren(h('div', { class: 'failbox' }, h('h1', {}, title), h('p', {}, msg), h('button', { class: 'pri', click: () => location.reload() }, 'Try Again'))); }
try {
  const app = new App(canvas, ui);
  await app.boot(async (t, k) => { text.textContent = t + '…'; bar.style.transform = `scaleX(${k})`; await frame(); });
  load.remove();
  // Developer view (F3): never part of a production build
  if (import.meta.env.DEV) void import('./app/debug').then((m) => m.debugView(app, ui));
} catch (e) {
  console.error(e);
  const gl = e instanceof Error && /webgl/i.test(e.message);
  fail(gl ? "Your browser can't display 3D" : 'The game could not start', gl ? 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, or try a newer Chrome, Edge or Firefox.' : 'An unexpected error occurred. Your saved games were not changed.');
}
