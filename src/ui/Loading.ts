import { h } from './dom';

/** Paintings shown while the game gets ready, each with the kinds of places it suits. */
const PICTURES: [string, RegExp][] = [['town', /town|village/], ['mountain', /wild|none/], ['ranch', /farm|inn/], ['canyon', /wild|none/], ['railroad', /town|none/], ['river', /wild|none/], ['saloon', /town|inn/], ['hero', /none|farm/]];
const KEY = 'prah-i-prisega:prikaz';
export const art = (name: string) => new URL('art/' + name, document.baseURI).href;
/** Counts starts, so that pictures and menu scenes take turns instead of repeating by chance. */
export function turn(): number { try { const n = (Number(localStorage.getItem(KEY)) || 0) + 1; localStorage.setItem(KEY, String(n % 5040)); return n; } catch { return Math.floor(Math.random() * 5040); } }

/** A full-screen picture with one thin line at its foot. The line shows work that has really been done. */
export class LoadScreen {
  private pic = h('div', { class: 'pic' }); private text = h('p', { role: 'status' }, 'Loading…'); private line = h('i'); private last = ''; private n = turn(); private timer = 0;
  constructor(readonly el: HTMLElement) { el.replaceChildren(this.pic, h('div', { class: 'foot' }, this.text, h('div', { class: 'line', 'aria-hidden': 'true' }, this.line))); }
  get on() { return !this.el.hidden && !this.el.classList.contains('out'); }
  show(kind = 'none') {
    clearTimeout(this.timer); const fit = PICTURES.filter(([n, k]) => k.test(kind) && n !== this.last), name = fit[this.n++ % fit.length]![0]; this.last = name;
    this.el.hidden = false; this.el.classList.remove('out'); this.pic.classList.remove('in'); this.line.style.transform = 'scaleX(0)';
    const im = new Image(); im.src = art(name + '.webp'); void im.decode().then(() => { this.pic.style.backgroundImage = `url("${im.src}")`; this.pic.classList.add('in'); }, () => undefined);
  }
  set(text: string, k: number) { if (this.text.textContent !== text + '…') this.text.textContent = text + '…'; this.line.style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`; }
  hide() { this.el.classList.add('out'); this.timer = window.setTimeout(() => { this.el.hidden = true; this.pic.style.backgroundImage = ''; }, 700); }
}
