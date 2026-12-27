import { HORSES } from '../content/items';
import { dist2 } from '../core/math';
import type { Sim } from '../systems/Sim';
import type { ToastKind } from '../systems/types';
import { keyName, type Settings } from '../app/Settings';
import { defaultFilters, drawMarkers, project } from './map';
import { levelName } from '../systems/WellbeingSystem';

const MINI = { ...defaultFilters(), names: false };
import { clear, h, icon, kbd } from './dom';

const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
const bar = (cls: string, label: string) => { const f = h('i'), el = h('div', { class: 'bar ' + cls, role: 'img', 'aria-label': label }, f); return { el, f }; };

export class Hud {
  readonly root: HTMLElement;
  private region = h('b'); private clock = h('span'); private quest = h('div', { class: 'quest' }); private wanted = h('div', { class: 'wanted', role: 'status' });
  private hp = bar('hp', 'Health'); private st = bar('st', 'Stamina'); private hpN = h('span'); private map = h('canvas', { width: 336, height: 336, 'aria-hidden': 'true' }); private mini: HTMLButtonElement;
  private food = bar('fd', 'Nourishment'); private rest = bar('rs', 'Rest'); private foodN = h('span'); private restN = h('span'); private barks = h('div', { class: 'barks' }); private barkL: { id: string; el: HTMLElement; until: number }[] = [];
  private wName = h('span'); private ammo = h('b'); private spare = h('span'); private reload = bar('rl', 'Reloading'); private hName = h('span'); private hs = bar('st', 'Horse stamina'); private gun = h('div', { class: 'gun' });
  private cross = h('div', { class: 'cross' }, h('i'), h('i'), h('i'), h('i'), h('em')); private prompts = h('div', { class: 'prompts' });
  readonly toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); private caps = h('div', { class: 'caps', 'aria-live': 'polite' });
  private vig = h('div', { class: 'vig' }); private hint = h('div', { class: 'hint' }); private money = h('span', { class: 'money' });
  private still = 0; private lastQuest = ''; private lastPrompt = ''; private lastHint = ''; private acc = 0; private hitT = 0; private hurtT = 0;
  constructor(private base: HTMLCanvasElement, private cfg: () => Settings, private skipTutorial: () => void, openMap: () => void) {
    // A real button, so the map also opens by touch, by tab and with a screen reader
    this.mini = h('button', { class: 'mini', title: 'Open World Map · M', 'aria-label': 'Open World Map', click: openMap, on: { pointerdown: (e) => e.stopPropagation(), keydown: (e) => { if (/^(Enter| )$/.test((e as KeyboardEvent).key)) e.stopPropagation(); } } }, this.map, h('span', { class: 'north' }, 'N'));
    this.root = h('div', { class: 'hud', id: 'hud' },
      h('div', { class: 'tl' }, h('div', { class: 'place' }, this.region, this.clock, this.money), this.toasts),
      h('div', { class: 'tr' }, this.wanted, this.quest),
      h('div', { class: 'bl' }, this.mini, h('div', { class: 'vitals' }, h('div', { class: 'vr' }, icon('heart'), this.hp.el, this.hpN), h('div', { class: 'vr' }, icon('bolt'), this.st.el, h('span')), h('div', { class: 'vr sm' }, icon('obrok'), this.food.el, this.foodN), h('div', { class: 'vr sm' }, icon('moon'), this.rest.el, this.restN))),
      h('div', { class: 'br' }, h('div', { class: 'hr' }, icon('horse'), h('div', {}, this.hName, this.hs.el)), this.gun),
      this.cross, h('div', { class: 'bc' }, this.caps, this.prompts), this.hint, this.barks, this.vig);
    this.gun.append(icon('gun'), h('div', {}, this.wName, this.reload.el), h('div', { class: 'am' }, this.ammo, this.spare));
  }
  reset() { clear(this.toasts); clear(this.caps); clear(this.barks); this.barkL = []; this.lastPrompt = this.lastQuest = this.lastHint = '~'; }
  toast(text: string, kind: ToastKind) {
    const same = [...this.toasts.children].find((c) => c.firstChild?.textContent === text) as HTMLElement | undefined;
    if (same) { same.dataset['t'] = String(performance.now()); return; }
    const life = 3000 + Math.min(2000, text.length * 40);
    const e = h('div', { class: 'toast ' + kind, data: { life: String(life), t: String(performance.now()) } }, text);
    this.toasts.append(e);
    while (this.toasts.children.length > 3) this.toasts.firstChild!.remove();
  }
  caption(t: string) { if (!this.cfg().captions) return; clear(this.caps); const e = h('span', {}, '[' + t + ']'); this.caps.append(e); setTimeout(() => e.remove(), 2200); }
  /** A line of speech over a passer-by. The text is the whole line; there is no recorded voice. */
  bark(id: string, name: string, text: string) { if (!this.cfg().barks) return; const el = h('p', {}, h('b', {}, name), text); this.barks.append(el); this.barkL.push({ id, el, until: performance.now() + 2600 + text.length * 45 }); while (this.barkL.length > 3) this.barkL.shift()!.el.remove(); }
  placeBarks(at: (id: string) => { x: number; y: number; d: number } | undefined) {
    const now = performance.now(); this.barkL = this.barkL.filter((b) => { if (b.until < now) { b.el.remove(); return false; } return true; });
    for (const b of this.barkL) { const p = at(b.id); b.el.hidden = !p || p.d > 22; if (p) { b.el.style.left = p.x + '%'; b.el.style.top = p.y + '%'; } }
  }
  hit() { this.hitT = 0.18; }
  hurt() { this.hurtT = 0.5; }

  update(g: Sim, dt: number, aim: boolean, yaw: number, tut: { text: string; keys: string[] } | undefined) {
    const p = g.s.player, k = this.cfg().keys, w = g.combat.weapon();
    this.hitT -= dt; this.hurtT = Math.max(0, this.hurtT - dt);
    this.cross.className = 'cross' + (aim ? ' on' : '') + (this.hitT > 0 ? ' hit' : '');
    this.vig.style.opacity = String(Math.min(1, (this.cfg().reduceFx ? 0.35 : 1) * this.hurtT * 1.6 + (p.hp < 30 ? 0.35 : 0)));
    this.hp.f.style.transform = `scaleX(${p.hp / 100})`; this.st.f.style.transform = `scaleX(${p.stamina / 100})`; this.hp.el.classList.toggle('low', p.hp < 35);
    this.reload.el.style.visibility = g.combat.reloadLeft > 0 ? 'visible' : 'hidden'; this.reload.f.style.transform = `scaleX(${1 - g.combat.reloadLeft / g.combat.reloadTotal})`;
    for (const c of [...this.toasts.children] as HTMLElement[]) if (performance.now() - Number(c.dataset['t']) > Number(c.dataset['life'])) c.remove();
    // Upiti
    const t = g.target(), q: [string, string][] = [];
    if (!g.dialogue) {
      if (g.seat) q.push([keyName(k.interact), 'to stand up']);
      if (t) q.push([keyName(k.interact), t.prompt === 'Talk' ? `to talk to ${t.label}` : `to ${t.prompt[0]!.toLowerCase()}${t.prompt.slice(1)}: ${t.label}`]);
      const hr = g.horse(), hd = dist2(hr.x, hr.z, p.position.x, p.position.z);
      if (!p.mounted && hd < 2.8 && !t) q.push([keyName(k.mount), 'to mount ' + HORSES[hr.type].name]);
      if (p.mounted && g.horseSpeed < 0.6 && g.time - this.still > 0.8) q.push([keyName(k.mount), 'to dismount']); else if (!p.mounted || g.horseSpeed >= 0.6) this.still = g.time;
      if (g.law.canSurrender()) q.push([keyName(k.surrender), 'to surrender']);
      if (p.hp < 45 && g.count('bandage') > 0) q.push([keyName(k.bandage), `to use a bandage (${g.count('bandage')})`]);
      if (p.weaponDrawn && g.combat.ammo().currentAmmo === 0 && g.combat.reloadLeft <= 0) q.push([keyName(k.reload), p.reserveAmmo ? 'to reload' : 'Out of ammunition']);
    }
    const pk = JSON.stringify(q);
    if (pk !== this.lastPrompt) { this.lastPrompt = pk; clear(this.prompts); for (const [a, b] of q) this.prompts.append(h('div', { class: 'prompt' }, b.startsWith('to ') && 'Press', kbd(a), b)); }
    const hk = JSON.stringify(tut ?? null);
    if (hk !== this.lastHint) { this.lastHint = hk; clear(this.hint); if (tut) this.hint.append(h('div', { class: 'hk' }, tut.keys.map((x) => kbd(x))), h('p', {}, tut.text), h('button', { class: 'link', click: this.skipTutorial }, 'Skip tutorial')); this.hint.classList.toggle('on', !!tut); }
    this.acc += dt;
    if (this.acc < 0.1) return;
    this.acc = 0;
    set(this.region, g.world.region(p.position.x, p.position.z)); set(this.clock, `Day ${g.s.world.dayIndex} · ${g.clock()} · ${g.weatherName()}`); set(this.money, g.fmt(p.moneyCents)); set(this.hpN, String(Math.ceil(p.hp)));
    for (const [b, n, v, l] of [[this.food, this.foodN, p.nourishment, 'Nourishment'], [this.rest, this.restN, p.rest, 'Rest']] as const) { b.f.style.transform = `scaleX(${v / 100})`; b.el.classList.toggle('low', v < 30); set(n, String(Math.ceil(v))); const t = `${l}: ${levelName(v)}`; if (b.el.title !== t) { b.el.title = t; b.el.setAttribute('aria-label', t); } }
    this.gun.classList.toggle('drawn', p.weaponDrawn); set(this.wName, w.name); set(this.ammo, String(g.combat.ammo().currentAmmo)); set(this.spare, '/ ' + p.reserveAmmo);
    const hr = g.horse(), hd = Math.round(dist2(hr.x, hr.z, p.position.x, p.position.z)); set(this.hName, HORSES[hr.type].name + (p.mounted ? '' : ` · ${hd} m`)); this.hs.f.style.transform = `scaleX(${hr.stamina / HORSES[hr.type].stamina})`;
    // Potjera
    const l = g.s.law, wt = l.wantedLevel ? `Wanted ${'★'.repeat(l.wantedLevel)}${'☆'.repeat(3 - l.wantedLevel)} · ${{ none: 'searching', seen: 'you were spotted', search: 'searching' }[l.detection]}` : l.bountyCents > 0 ? `Bounty ${g.fmt(l.bountyCents)}` : '';
    set(this.wanted, wt); this.wanted.className = 'wanted' + (l.wantedLevel ? ' hot' : wt ? ' on' : '');
    // Praćena misija
    const tr = g.quests.tracked(), wp = g.s.waypoint, rows = tr ? tr.objectives.filter((o) => !o.done).slice(0, 3).map((o) => ({ t: o.o.desc + ((o.o.n ?? 1) > 1 ? ` ${o.n}/${o.o.n}` : ''), opt: !!o.o.optional, d: o.pos ? Math.round(dist2(o.pos[0], o.pos[1], p.position.x, p.position.z)) : undefined })) : [];
    const qk = JSON.stringify([tr?.def.id, rows, wp && Math.round(dist2(wp.x, wp.z, p.position.x, p.position.z))]);
    if (qk !== this.lastQuest) {
      this.lastQuest = qk; clear(this.quest);
      if (tr) this.quest.append(h('h2', { class: tr.def.main ? 'main' : '' }, tr.def.title), h('ul', {}, rows.map((r) => h('li', { class: r.opt ? 'opt' : '' }, (r.opt ? 'Optional: ' : '') + r.t, r.d !== undefined && r.d > 8 && h('span', {}, `${r.d} m`)))));
      if (wp) this.quest.append(h('p', { class: 'wp' }, 'Waypoint ', h('span', {}, `${Math.round(dist2(wp.x, wp.z, p.position.x, p.position.z))} m`)));
    }
    this.minimap(g, yaw);
  }
  private minimap(g: Sim, yaw: number) {
    const c = this.map.getContext('2d')!, S = 336, p = g.s.player.position, zoom = g.s.player.mounted ? 1.05 : 1.55, inside = g.world.buildingAt(p.x, p.z);
    const z = inside ? 2.8 : zoom * 1.1, [bx, by] = project(p.x, p.z);
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#b89a68'; c.fillRect(0, 0, S, S);
    c.setTransform(z * 2, 0, 0, z * 2, S / 2 - bx * z * 2, S / 2 - by * z * 2); c.imageSmoothingEnabled = true; c.drawImage(this.base, 0, 0); c.setTransform(1, 0, 0, 1, 0, 0);
    drawMarkers(c, g, { S, H: S, cx: p.x, cz: p.z, ppm: z, clampEdge: true, filters: MINI, yaw });
  }
}
