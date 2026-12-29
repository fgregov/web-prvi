import { HORSES } from '../content/items';
import { dist2 } from '../core/math';
import type { Sim } from '../systems/Sim';
import type { ToastKind } from '../systems/types';
import { keyName, type Settings } from '../app/Settings';
import { MiniMap } from './MiniMap';
import type { World } from '../world/World';
import { levelName } from '../systems/WellbeingSystem';

import { clear, cut, h, icon, kbd } from './dom';

const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
/** 24850 → 248.50, with a thin space between thousands. */
const dollars = (c: number) => (c / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
const bar = (cls: string, label: string) => { const f = h('i'), el = h('div', { class: 'bar ' + cls, role: 'img', 'aria-label': label }, f); return { el, f }; };

/** Milliseconds for which something that has changed stays in view. */
const LOOK = 14000;

/**
 * What the player sees while playing: the map and the hour top left, money and ammunition top right, everything else only while it matters.
 * All sizes are in `--u`, a pixel of a 1080-line screen, so the layout keeps its proportions on every display.
 */
export class Hud {
  readonly root: HTMLElement;
  private clock = h('time', { class: 'clock' }); private region = h('p', { class: 'place' }); private money = h('p', { class: 'money' }); private gain = h('span', { class: 'gain', 'aria-hidden': 'true' }); private quest = h('div', { class: 'quest' }); private wanted = h('div', { class: 'wanted', role: 'status' });
  private hp = bar('hp', 'Health'); private st = bar('st', 'Stamina'); private food = bar('fd', 'Nourishment'); private rest = bar('rs', 'Rest'); private hs = bar('st', 'Horse stamina'); private hName = h('span'); private rows: Record<'hp' | 'st' | 'fd' | 'rs' | 'hs', HTMLElement>;
  private mini: HTMLButtonElement; private north = h('span', { class: 'north', 'aria-hidden': 'true' }, 'N'); private map: MiniMap; private vitals: HTMLElement;
  private barks = h('div', { class: 'barks' }); private barkL: { id: string; el: HTMLElement; until: number }[] = [];
  private wName = h('p', { class: 'wname' }); private ammo = h('b'); private spare = h('span'); private reload = bar('rl', 'Reloading'); private gun: HTMLElement; private cuts = { round: cut('round'), shell: cut('shell') };
  private cross = h('div', { class: 'cross' }, h('i'), h('i'), h('i'), h('i'), h('em')); private prompts = h('div', { class: 'prompts' });
  readonly toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); private caps = h('div', { class: 'caps', 'aria-live': 'polite' });
  private vig = h('div', { class: 'vig' }); private hint = h('div', { class: 'hint' });
  private still = 0; private lastQuest = ''; private lastPrompt = ''; private lastHint = ''; private acc = 0; private hitT = 0; private hurtT = 0;
  private cents = NaN; private shown = NaN; private gainT = 0; private questT = 0; private questK = ''; private placeT = 0; private place = ''; private gunK = ''; private gunT = 0; private ammoT = 0; private ammoN = NaN;
  constructor(world: World, private cfg: () => Settings, private skipTutorial: () => void, openMap: () => void) {
    const map = h('canvas', { 'aria-hidden': 'true' }); this.map = new MiniMap(map, world);
    // A real button, so the map also opens by touch, by tab and with a screen reader
    this.mini = h('button', { class: 'mini', title: 'Open World Map · M', 'aria-label': 'Open World Map', click: openMap, on: { pointerdown: (e) => e.stopPropagation(), keydown: (e) => { if (/^(Enter| )$/.test((e as KeyboardEvent).key)) e.stopPropagation(); } } }, map, this.north);
    const row = (ic: string, ...k: HTMLElement[]) => h('div', { class: 'vr' }, icon(ic), ...k); this.rows = { hp: row('heart', this.hp.el), st: row('bolt', this.st.el), fd: row('obrok', this.food.el), rs: row('moon', this.rest.el), hs: row('horse', this.hs.el, this.hName) };
    this.vitals = h('div', { class: 'bl' }, this.rows.hs, this.rows.fd, this.rows.rs, this.rows.st, this.rows.hp);
    this.gun = h('div', { class: 'gun' }, h('p', { class: 'am' }, this.cuts.round, this.cuts.shell, this.ammo, this.spare), this.reload.el, this.wName);
    this.root = h('div', { class: 'hud', id: 'hud' },
      h('div', { class: 'tl' }, this.mini, this.clock, this.region, this.toasts),
      h('div', { class: 'tr' }, h('div', { class: 'purse' }, this.gain, this.money), this.gun, this.wanted, this.quest),
      this.vitals, this.cross, h('div', { class: 'bc' }, this.caps, this.prompts), this.hint, this.barks, this.vig);
  }
  reset() { this.cents = this.shown = NaN; this.gainT = this.questT = this.placeT = this.gunT = this.ammoT = 0; this.ammoN = NaN; this.questK = this.place = this.gunK = ''; this.map.reset(); clear(this.toasts); clear(this.caps); clear(this.barks); this.barkL = []; this.lastPrompt = this.lastQuest = this.lastHint = '~'; }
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
    const now = performance.now(), s = this.cfg();
    for (const [b, v] of [[this.hp, p.hp], [this.st, p.stamina]] as const) b.f.style.transform = `scaleX(${v / 100})`; this.hp.el.classList.toggle('low', p.hp < 35); this.vitals.classList.toggle('full', p.hp > 99 && p.stamina > 99);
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
    // Map, purse and rounds run with every frame; words change ten times a second
    if (!this.root.hidden) { const a = this.map.draw(g, yaw, s.miniRotate, dt); this.north.style.left = 50 + Math.sin(a) * 45.2 + '%'; this.north.style.top = 50 - Math.cos(a) * 45.2 + '%'; }
    if (Number.isNaN(this.cents)) this.cents = this.shown = p.moneyCents;
    if (p.moneyCents !== this.cents) { const d = p.moneyCents - this.cents; this.cents = p.moneyCents; this.gainT = now + 2600; this.gain.className = 'gain on ' + (d < 0 ? 'less' : 'more'); set(this.gain, (d < 0 ? '− ' : '+ ') + dollars(Math.abs(d))); }
    if (this.shown !== this.cents) { const d = this.cents - this.shown, st = Math.sign(d) * Math.max(1, Math.abs(d) * Math.min(1, dt * 7)); this.shown = Math.abs(st) >= Math.abs(d) ? this.cents : Math.round(this.shown + st); }
    if (this.gainT && now > this.gainT) { this.gainT = 0; this.gain.classList.remove('on'); }
    set(this.money, '$ ' + dollars(this.shown));
    const am = g.combat.ammo().currentAmmo, count = am * 1000 + p.reserveAmmo; if (count !== this.ammoN) { if (!Number.isNaN(this.ammoN)) this.ammoT = now + 4000; this.ammoN = count; }
    if (w.id !== this.gunK) { if (this.gunK) this.gunT = now + 3200; this.gunK = w.id; set(this.wName, w.name); const sh = w.id === 'dust_twin'; this.cuts.shell.style.display = sh ? '' : 'none'; this.cuts.round.style.display = sh ? 'none' : ''; }
    set(this.ammo, String(am)); set(this.spare, ' / ' + p.reserveAmmo);
    this.gun.classList.toggle('drawn', p.weaponDrawn); this.gun.classList.toggle('off', s.ammoDynamic && !p.weaponDrawn && !aim && g.combat.reloadLeft <= 0 && now > Math.max(this.ammoT, this.gunT)); this.gun.classList.toggle('empty', am === 0); this.wName.classList.toggle('on', now < this.gunT);
    this.acc += dt;
    if (this.acc < 0.1) return;
    this.acc = 0;
    set(this.clock, g.clock()); const reg = g.world.region(p.position.x, p.position.z); if (reg !== this.place) { this.place = reg; this.placeT = now + 5200; set(this.region, reg); } this.region.classList.toggle('on', now < this.placeT);
    for (const [k, b, v, l] of [['fd', this.food, p.nourishment, 'Nourishment'], ['rs', this.rest, p.rest, 'Rest']] as const) { b.f.style.transform = `scaleX(${v / 100})`; b.el.classList.toggle('low', v < 30); this.rows[k].classList.toggle('off', v > 45); const t = `${l}: ${levelName(v)}`; if (b.el.title !== t) { b.el.title = t; b.el.setAttribute('aria-label', t); } }
    const hr = g.horse(), hd = Math.round(dist2(hr.x, hr.z, p.position.x, p.position.z)); this.rows.hs.classList.toggle('off', !p.mounted && hd < 25); this.hs.el.style.display = p.mounted ? '' : 'none'; set(this.hName, p.mounted ? '' : `${HORSES[hr.type].name} · ${hd} m`); this.hs.f.style.transform = `scaleX(${hr.stamina / HORSES[hr.type].stamina})`;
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
    // Distances may tick on; only a new objective calls for attention again
    const nk = JSON.stringify([tr?.def.id, rows.map((r) => r.t), !!wp]); if (nk !== this.questK) { this.questK = nk; this.questT = now + LOOK; }
    this.quest.classList.toggle('off', s.objective === 'auto' && now > this.questT && !tut);
  }
  /** Sizes and switches from the settings; called whenever one of them or the window changes. */
  apply() {
    const s = this.cfg(), u = Math.min(innerWidth / 1920, innerHeight / 1080), st = this.root.style; st.setProperty('--u', Math.max(0.66, Math.min(2.4, u)) * s.hudScale + 'px'); st.setProperty('--mini', String(s.miniSize)); st.opacity = String(s.hudOpacity);
    this.clock.hidden = !s.showClock; this.money.parentElement!.hidden = !s.showMoney;
  }
  /** Shows the objective once more, for example after the pause menu. */
  remind() { this.questT = performance.now() + LOOK; this.placeT = Math.max(this.placeT, performance.now() + 2600); }
}
