import { h } from '../ui/dom';
import type { Sim } from '../systems/Sim';
import type { Action } from './Settings';
import type { Input } from './Input';

/** Osnovne dodirne kontrole: virtualna palica, povlačenje za kameru i gumbi. Pojavljuju se nakon prvog dodira. */
export class Touch {
  private root: HTMLElement; private seen = false; private want = false; private knob = h('i'); private act: HTMLButtonElement; private fireB: HTMLButtonElement;
  constructor(ui: HTMLElement, private input: Input, on: (a: Action) => void, fire: () => void, pause: () => void) {
    const stick = h('div', { class: 'stick', 'aria-hidden': 'true' }, this.knob); let id = -1;
    const mv = (e: PointerEvent) => { const r = stick.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, z = (e.clientY - r.top - R) / R; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } input.touch.x = Math.abs(x) < 0.12 ? 0 : x; input.touch.z = Math.abs(z) < 0.12 ? 0 : z; this.knob.style.transform = `translate(${x * 34}px,${z * 34}px)`; };
    const end = () => { id = -1; input.touch.x = input.touch.z = 0; this.knob.style.transform = ''; };
    stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); mv(e); }); stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); }); stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    const b = (t: string, f: () => void, cls = '') => { const x = h('button', { class: cls }, t); x.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); f(); }); return x; };
    this.act = b('Akcija', () => on('interact'), 'big'); this.fireB = b('Pucaj', fire, 'big fire');
    const run = b('Trk', () => { input.touch.sprint = !input.touch.sprint; run.classList.toggle('on', input.touch.sprint); });
    this.root = h('div', { class: 'touch', hidden: true }, stick, h('div', { class: 'tb' }, this.act, this.fireB, b('Nišan', () => input.toggleAim()), run, b('Uzjaši', () => on('mount')), b('Zovi konja', () => on('call')), b('Izbjegni', () => on('dodge')), b('Zavoj', () => on('bandage')), b('Napuni', () => on('reload'))), h('div', { class: 'tt' }, b('Pauza', pause), b('Karta', () => on('map')), b('Dnevnik', () => on('journal')), b('Torba', () => on('inventory'))));
    ui.append(this.root);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.seen) { this.seen = true; document.documentElement.classList.add('touching'); this.show(this.want); } }, { capture: true });
  }
  show(v: boolean) { this.want = v; this.root.hidden = !(v && this.seen); }
  update(g: Sim) { if (this.root.hidden) return; const t = g.target(); this.act.textContent = t ? t.prompt : 'Akcija'; this.act.disabled = !t; this.fireB.hidden = !this.input.aim; }
}
