import { clear, h } from './dom';
import { art } from './Loading';

/** Dust in a low light: a few hundred soft grains that drift to the right and turn in the air. */
function dust(c: HTMLCanvasElement): () => void {
  const n = 170, x = c.getContext('2d')!, g = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), z: 0.25 + Math.random() ** 2 * 1.6, p: Math.random() * 6.28, v: 0.4 + Math.random() })); let id = 0, last = performance.now();
  const dot = document.createElement('canvas'); dot.width = dot.height = 32; const d = dot.getContext('2d')!, q = d.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(224,196,146,1)'); q.addColorStop(0.35, 'rgba(209,181,129,.45)'); q.addColorStop(1, 'rgba(185,154,98,0)'); d.fillStyle = q; d.fillRect(0, 0, 32, 32);
  const draw = (t: number) => {
    id = requestAnimationFrame(draw); const dt = Math.min(0.05, (t - last) / 1000); last = t; const w = c.clientWidth, hh = c.clientHeight, r = Math.min(1.5, devicePixelRatio || 1); if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(hh * r); }
    x.clearRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter';
    for (const p of g) { p.x += dt * (0.012 + 0.02 * p.z) * p.v; p.y += dt * (Math.sin(t * 0.0004 * p.v + p.p) * 0.012 - 0.004); if (p.x > 1.03) p.x = -0.03; if (p.y < -0.03) p.y = 1.03; if (p.y > 1.03) p.y = -0.03; const s = p.z * 5.5 * r * (hh / 1080 + 0.35), a = 0.09 + 0.3 * Math.max(0, Math.sin(t * 0.0007 * p.v + p.p)); x.globalAlpha = p.z > 1.3 ? a * 0.45 : a; x.drawImage(dot, p.x * c.width - s, p.y * c.height - s, s * 2, s * 2); }
  };
  id = requestAnimationFrame(draw); return () => cancelAnimationFrame(id);
}

/**
 * Black, wind, a ride into the morning, the name, a key. A key during the film goes to the name at once, a key at the name goes on:
 * nobody has to wait for anything here. Without a film (reduced motion, a browser that cannot play it) the name comes straight away.
 */
export function opening(root: HTMLElement, o: { film: boolean; key: () => void }): Promise<void> {
  return new Promise((done) => {
    const film = h('video', { class: 'film', playsinline: true, preload: 'auto', 'aria-hidden': 'true' }), grains = h('canvas', { class: 'grains', 'aria-hidden': 'true' }), el = h('div', { class: 'opening', tabindex: '-1', role: 'dialog', 'aria-label': 'The Last Frontier' });
    let stage: 'film' | 'title' | 'out' = 'film', stop = () => undefined as void, t0 = performance.now(), guard = 0;
    const title = () => {
      if (stage !== 'film') return; stage = 'title'; clearTimeout(guard); t0 = performance.now(); film.classList.add('dim'); setTimeout(() => film.pause(), 1600);
      el.append(grains, h('div', { class: 'name' }, h('h1', {}, h('img', { src: art('logo.webp'), alt: 'The Last Frontier', draggable: 'false' })), h('p', { class: 'year' }, '1895')), h('p', { class: 'any' }, 'Press any key to continue')); stop = dust(grains);
    };
    const leave = () => { if (stage !== 'title') return; stage = 'out'; removeEventListener('keydown', key, true); removeEventListener('pointerdown', key, true); el.classList.add('out'); done(); setTimeout(() => { stop(); film.removeAttribute('src'); film.load(); el.remove(); clear(el); }, 900); };
    const key = (e: Event) => {
      // Keys that belong to the window or the system are not an answer
      if (e instanceof KeyboardEvent && (e.repeat || /^(F\d+|Alt|Meta|Control|Shift|OS|PrintScreen)/.test(e.key) || e.altKey || e.metaKey)) return; e.preventDefault(); e.stopPropagation(); o.key();
      if (stage === 'film') title(); else if (performance.now() - t0 > 250) leave();
    };
    addEventListener('keydown', key, true); addEventListener('pointerdown', key, true); root.append(el); el.focus({ preventScroll: true });
    if (!o.film) { title(); return; }
    film.muted = true; film.addEventListener('timeupdate', () => { if (film.duration && film.currentTime > film.duration - 2.4) title(); }); film.addEventListener('ended', title); film.addEventListener('error', title); film.src = art('intro.webm'); el.append(film);
    guard = window.setTimeout(title, 16000); setTimeout(() => void film.play().then(() => film.classList.add('in'), title), 900);
  });
}
