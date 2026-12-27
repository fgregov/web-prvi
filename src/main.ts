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
import { desktop } from './core/platform';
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
  console.error(e); void desktop()?.log(e instanceof Error ? e.stack ?? e.message : String(e));
  const gl = e instanceof Error && /webgl/i.test(e.message);
  fail(gl ? (desktop() ? 'The graphics could not be started' : "Your browser can't display 3D") : 'The game could not start', gl && desktop() ? 'This game needs a graphics card and driver with OpenGL ES 3 or Direct3D 11 support. Update the graphics driver from the maker of your computer or graphics card, then start the game again.' : gl ? 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, or try a newer Chrome, Edge or Firefox.' : 'An unexpected error occurred. Your saved games were not changed.');
}
