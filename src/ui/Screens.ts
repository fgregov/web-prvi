import type { App } from '../app/App';
import { ACTIONS, defaultKeys, keyName, rebind, type Action } from '../app/Settings';
import { AMMO, EVIDENCE, HORSES, ITEMS, SHOPS, WEAPONS, type ItemCat } from '../content/items';
import { NPC } from '../content/npcs';
import { QUESTS } from '../content/quests';
import { ENDINGS } from '../content/endings';
import { QUEST_ITEMS } from '../content/dialogues';
import type { EndingId } from '../state';
import type { Tx } from '../systems/EconomySystem';
import { SLOTS, parseSave, serialize, type SaveSummary, type SlotId } from '../systems/SaveSystem';
import { POIS } from '../world/worldDefinition';
import { clear, h, icon, kbd } from './dom';
import { drawMarkers, type Filters } from './map';

export interface Modal { id: string; el: HTMLElement; back: HTMLElement | null; closable: boolean; onClose?: () => void }
const SLOT_NAMES: Record<SlotId, string> = { auto: 'Autosave', slot1: 'Slot 1', slot2: 'Slot 2', slot3: 'Slot 3' };
const FOCUS = 'button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]';

/** Svi zasloni. Zaslon samo čita stanje i zove radnje domene; nikad ne mijenja stanje izravno. */
export class Screens {
  readonly stack: Modal[] = [];
  private tab: Record<string, string> = {};
  capture: ((code: string) => void) | null = null;
  constructor(private root: HTMLElement, private app: App) {
    root.addEventListener('keydown', (e) => this.nav(e));
    root.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) app.audio.play('ui'); });
  }
  get top() { return this.stack[this.stack.length - 1]; }
  has(id: string) { return this.stack.some((m) => m.id === id); }
  open(id: string, title: string, body: (Node | false | undefined)[], o: { cls?: string; closable?: boolean; onClose?: () => void; foot?: Node[] } = {}): Modal {
    this.close(id, true);
    const closable = o.closable !== false;
    const el = h('div', { class: 'veil ' + (o.cls ?? ''), id: 'm-' + id },
      h('section', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
        h('header', {}, h('h1', {}, title), closable && h('button', { class: 'x', 'aria-label': 'Close', click: () => this.close(id) }, 'Close ', kbd('Esc'))),
        h('div', { class: 'body' }, body.filter(Boolean) as Node[]), o.foot && h('footer', {}, o.foot)));
    const m: Modal = { id, el, back: document.activeElement as HTMLElement | null, closable, ...(o.onClose ? { onClose: o.onClose } : {}) };
    this.stack.push(m); this.root.append(el);
    this.focusIn(el);
    this.app.modalChanged();
    return m;
  }
  private focusIn(el: HTMLElement) { (el.querySelector<HTMLElement>('[data-af]') ?? el.querySelector<HTMLElement>('.body .pri:not(:disabled)') ?? el.querySelector<HTMLElement>('.body ' + FOCUS.split(',').join(',.body ')) ?? el.querySelector<HTMLElement>('.panel'))?.focus({ preventScroll: true }); }
  close(id: string, silent = false) {
    const i = this.stack.findIndex((m) => m.id === id); if (i < 0) return;
    const m = this.stack.splice(i, 1)[0]!; m.el.remove(); this.capture = null;
    if (!silent) { m.onClose?.(); if (this.top) (m.back && document.contains(m.back) ? m.back : this.top.el.querySelector<HTMLElement>(FOCUS))?.focus({ preventScroll: true }); this.app.modalChanged(); }
  }
  closeAll() { while (this.stack.length) { this.stack.pop()!.el.remove(); } this.capture = null; this.app.modalChanged(); }
  escape(): boolean { const m = this.top; if (!m) return false; if (m.closable) this.close(m.id); return true; }
  private nav(e: KeyboardEvent) {
    const m = this.top?.el ?? this.root.querySelector<HTMLElement>('.menu,.talk'); if (!m) return;
    const items = [...m.querySelectorAll<HTMLElement>(FOCUS)].filter((x) => x.offsetParent !== null), i = items.indexOf(document.activeElement as HTMLElement), tag = (e.target as HTMLElement).tagName;
    let d = 0;
    if (e.key === 'Tab') d = e.shiftKey ? -1 : 1;
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !/TEXTAREA|SELECT/.test(tag) && !(e.target as HTMLElement).classList.contains('mapc')) d = e.key === 'ArrowDown' ? 1 : -1;
    if (d && items.length) { e.preventDefault(); items[(i + d + items.length) % items.length]!.focus(); }
  }
  private tabs(id: string, list: [string, string][], render: (t: string) => (Node | false)[]): HTMLElement {
    const body = h('div', { class: 'tabbody' }), bar = h('div', { class: 'tabs', role: 'tablist' });
    const show = (t: string) => { this.tab[id] = t; for (const b of bar.children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset['t'] === t)); clear(body); body.append(...(render(t).filter(Boolean) as Node[])); };
    for (const [k, n] of list) bar.append(h('button', { role: 'tab', data: { t: k }, click: () => show(k) }, n));
    show(this.tab[id] ?? list[0]![0]);
    return h('div', {}, bar, body);
  }
  confirm(title: string, text: string, yes: string, act: () => void) {
    this.open('confirm', title, [h('p', {}, text)], { cls: 'small', foot: [h('button', { class: 'pri', click: () => { this.close('confirm'); act(); } }, yes), h('button', { autofocus: true, click: () => this.close('confirm') }, 'Cancel')] });
    this.top!.el.querySelector<HTMLElement>('footer [data-af]')?.focus();
  }

  /* ── Glavni izbornik ── */
  menu(hasSave: boolean): HTMLElement {
    const a = this.app;
    return h('main', { class: 'menu' },
      h('div', { class: 'title' }, h('p', { class: 'over' }, 'Ravenwash County'), h('h1', {}, 'Dust & Oath'), h('p', {}, 'Your sister is missing. The debt she was tracing belongs to half the valley.')),
      h('nav', { 'aria-label': 'Main menu' },
        hasSave && h('button', { class: 'pri', click: () => void a.continueGame() }, 'Continue'),
        h('button', { class: hasSave ? '' : 'pri', click: () => (hasSave ? this.confirm('New Game', 'A new game will overwrite the autosave. Manual slots stay untouched.', 'Start Over', () => a.newGame()) : a.newGame()) }, 'New Game'),
        h('button', { click: () => void this.saves('load') }, 'Load Game'), h('button', { click: () => this.settings() }, 'Settings'), h('button', { click: () => this.controls() }, 'Controls')),
      h('p', { class: 'notice' }, 'This story deals with forced labor, exploitation and violence, without graphic scenes. The plot, places and characters are fictional.'));
  }
  intro(done: () => void) {
    const el = this.open('intro', 'Debt', [h('p', { class: 'lead' }, '"In this valley a debt can outlive a life. Some folks seem to inherit it like a name."'), h('p', {}, 'You are Elias Reed, a former courier. Your sister Eleanor was looking into the books of the Gray Lantern Company, and then her letters stopped. The last message came in an empty seed envelope:'), h('blockquote', {}, "\"If I don't make it to the bell, find Miriam. The ledger doesn't lie. People do.\"")], { cls: 'paper small', closable: true, onClose: done, foot: [h('button', { class: 'pri', autofocus: true, click: () => this.close('intro') }, 'Set Out for Last Ember')] }).el;
    el.querySelector<HTMLElement>('footer button')?.focus();
  }
  pause() {
    const a = this.app, why = a.saveBlock(), g = a.sim!;
    this.open('pause', 'Paused', [h('div', { class: 'stackb' },
      h('button', { class: 'pri', autofocus: true, click: () => this.close('pause') }, 'Resume'),
      h('button', { disabled: !!why, click: () => void this.saves('save') }, 'Save Game'), why && h('p', { class: 'why' }, why),
      h('button', { click: () => void this.saves('load') }, 'Load Game'), h('button', { click: () => this.settings() }, 'Settings'), h('button', { click: () => this.controls() }, 'Controls'),
      h('button', { click: () => { a.toggleTutorial(); this.pause(); } }, a.settings.tutorial ? 'Turn Off Tutorial' : 'Restart Tutorial'),
      h('button', { disabled: g.inCombat(), click: () => { g.unstuck(); this.close('pause'); g.toast('You were returned to the nearest road.', 'info'); } }, "I'm Stuck: Return Me to the Road"),
      h('button', { click: () => (a.unsaved() && why ? this.confirm('Main Menu', "You can't save right now. Progress since your last save will be lost.", 'Leave Without Saving', () => void a.toMenu(false)) : a.unsaved() ? this.confirm('Main Menu', 'The game will be saved automatically before you leave.', 'Save and Leave', () => void a.toMenu(true)) : void a.toMenu(false)) }, 'Main Menu'))], { cls: 'small' });
  }

  /* ── Spremanja ── */
  async saves(mode: 'save' | 'load') {
    const a = this.app, list = h('div', { class: 'slots' }), msg = h('p', { class: 'why', role: 'status' });
    const say = (t: string, ok = false) => { msg.textContent = t; msg.className = ok ? 'okmsg' : 'why'; };
    const render = async () => {
      let sums: (SaveSummary | undefined)[] = [];
      try { sums = await a.saves.summaries(); } catch { say('Browser storage is not available.'); }
      clear(list);
      SLOTS.forEach((id, i) => {
        const s = sums[i];
        const load = () => { const go = () => void a.loadSlot(id); if (a.unsaved()) this.confirm('Load Game', 'Progress since your last save will be lost.', 'Load', go); else go(); };
        const save = () => { const go = () => void a.saveTo(id).then(async (e) => { await render(); say(e ?? 'Save completed.', !e); }); if (s) this.confirm('Overwrite this save?', `${SLOT_NAMES[id]} already holds a saved game.`, 'Overwrite', go); else go(); };
        list.append(h('article', { class: 'slot', data: { slot: id } },
          h('div', {}, h('h3', {}, SLOT_NAMES[id]), !s ? h('p', { class: 'dim' }, 'Empty') : s.ok ? h('p', {}, `${s.place} · Day ${s.day}, ${s.time} · ${s.progress} · ${s.money}`) : h('p', { class: 'why' }, 'Damaged: ' + (s.error ?? '')), s?.ok && h('p', { class: 'dim' }, new Date(s.updatedAt).toLocaleString('hr-HR'))),
          h('div', { class: 'row' }, mode === 'save' && id !== 'auto' && h('button', { class: 'pri', click: save }, 'Save Here'), mode === 'load' && s?.ok && h('button', { class: 'pri', click: load }, 'Load'),
            s?.ok && h('button', { click: () => void this.exportSlot(id) }, 'Export'), id !== 'auto' && s && h('button', { click: () => this.confirm('Delete this save?', SLOT_NAMES[id] + ' will be permanently deleted.', 'Delete', () => void a.saves.del(id).then(render)) }, 'Delete'))));
      });
    };
    this.open('saves', mode === 'save' ? 'Save Game' : 'Load Game', [msg, list, a.saves.repo.kind === 'memory' ? h('p', { class: 'why' }, "Permanent storage isn't allowed here. Saves disappear when you close the page, so export them.") : h('p', { class: 'dim' }, `Saves stay in this browser (${a.saves.repo.kind}). Export them if you want a copy.`)], { foot: [h('button', { click: () => this.importSave() }, 'Import Save')] });
    await render();
    if (this.top?.id === 'saves') this.focusIn(this.top.el);
    a.refreshSaves = render;
  }
  private async exportSlot(id: SlotId) {
    const s = await this.app.saves.load(id).catch(() => undefined); if (!s) return;
    const text = JSON.stringify(s), ta = h('textarea', { rows: '7', readonly: true, 'aria-label': 'Saved game as text', value: text }), msg = h('p', { class: 'okmsg', role: 'status' });
    const copy = () => { ta.select(); const ok = () => (msg.textContent = 'Copied.'); try { void navigator.clipboard.writeText(text).then(ok, () => { document.execCommand('copy'); ok(); }); } catch { document.execCommand('copy'); ok(); } };
    const dl = () => { try { const u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), l = h('a', { href: u, download: `dust-and-oath-${id}.json` }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); msg.textContent = 'The download has started. If no file appears, copy the text.'; } catch { msg.textContent = "Download isn't available. Copy the text."; } };
    this.open('export', 'Export Save', [h('p', {}, 'Download the file, or copy the text and keep it wherever you like.'), ta, msg], { foot: [h('button', { class: 'pri', click: dl }, 'Download File'), h('button', { click: copy }, 'Copy Text')] });
  }
  private importSave() {
    const ta = h('textarea', { rows: '6', 'aria-label': 'Paste a saved game', placeholder: 'Paste the exported text…' }), msg = h('p', { class: 'why', role: 'status' });
    const file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Choose a file', on: { change: () => { const f = file.files?.[0]; if (!f) return; if (f.size > 1_000_000) { msg.textContent = 'The file is too large (1 MB at most).'; return; } void f.text().then((t) => { ta.value = t; }); } } });
    const slot = h('select', { 'aria-label': 'Destination slot' }, SLOTS.filter((s) => s !== 'auto').map((s) => h('option', { value: s }, SLOT_NAMES[s])));
    const go = async () => {
      let st; try { st = parseSave(ta.value.trim()); } catch (e) { msg.textContent = 'Import failed: ' + (e instanceof Error ? e.message : 'unknown error') + ' Your existing saves were not changed.'; return; }
      const id = slot.value as SlotId, write = async () => { try { await this.app.saves.repo.put(id, serialize(this.app.stripSave(st), id, st.createdAt, st.updatedAt)); this.close('import'); await this.app.refreshSaves?.(); } catch { msg.textContent = 'Save failed.'; } };
      if (await this.app.saves.repo.get(id).catch(() => undefined)) this.confirm('Overwrite this save?', `${SLOT_NAMES[id]} already holds a saved game.`, 'Overwrite', () => void write()); else await write();
    };
    this.open('import', 'Import Save', [h('p', {}, 'Choose a file or paste the text. The contents are checked before anything is written.'), file, ta, h('label', { class: 'field' }, 'Save to ', slot), msg], { foot: [h('button', { class: 'pri', click: () => void go() }, 'Check and Import')] });
  }

  /* ── Postavke i kontrole ── */
  settings() {
    const a = this.app, s = a.settings, ch = () => a.applySettings();
    const range = (l: string, k: 'master' | 'effects' | 'ambient' | 'sens', lo: number, hi: number) => { const out = h('output', {}, Math.round(s[k] * 100) + ' %'); return h('label', { class: 'field' }, l, h('input', { type: 'range', min: lo, max: hi, step: 0.05, value: s[k], on: { input: (e) => { s[k] = Number((e.target as HTMLInputElement).value); out.textContent = Math.round(s[k] * 100) + ' %'; ch(); } } }), out); };
    const chk = (l: string, k: 'mute' | 'invertY' | 'aimToggle' | 'pointerLock' | 'captions' | 'reduceFx', sub = '') => h('label', { class: 'field chk' }, h('input', { type: 'checkbox', checked: s[k], on: { change: (e) => { s[k] = (e.target as HTMLInputElement).checked; ch(); } } }), h('span', {}, l, sub && h('small', {}, sub)));
    const sel = <T extends string>(l: string, v: T, os: [T, string][], set: (v: T) => void) => h('label', { class: 'field' }, l, h('select', { on: { change: (e) => { set((e.target as HTMLSelectElement).value as T); ch(); } } }, os.map(([k, n]) => h('option', { value: k, selected: k === v }, n))));
    this.open('settings', 'Settings', [h('div', { class: 'cols' },
      h('div', {}, h('h2', {}, 'Graphics'), sel('Quality', s.quality, [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], (v) => (s.quality = v)), h('p', { class: 'dim' }, 'Changes shadows, view distance, grass, particles, crowd size and resolution.'), sel('Text size', s.textSize, [['m', 'Normal'], ['l', 'Large'], ['xl', 'Extra large']], (v) => (s.textSize = v)), chk('Sound captions', 'captions', 'Describes important sounds in text.'), chk('Reduced motion (less shake and flashing)', 'reduceFx'),
        h('h2', {}, 'Sound'), range('Master', 'master', 0, 1), range('Sound Effects', 'effects', 0, 1), range('Ambient', 'ambient', 0, 1), chk('Mute everything', 'mute')),
      h('div', {}, h('h2', {}, 'Input'), range('Mouse sensitivity', 'sens', 0.2, 3), chk('Invert vertical axis', 'invertY'), chk('Toggle aim', 'aimToggle', 'Off: hold the right button or the key.'), chk('Lock the pointer while playing', 'pointerLock', 'Off: drag with the mouse to turn the camera.'), h('button', { click: () => this.controls() }, 'Change Keys')))], { cls: 'wide' });
  }
  controls() {
    const a = this.app, box = h('div', { class: 'keys' });
    const draw = () => { clear(box); for (const x of ACTIONS) { const b: HTMLButtonElement = h('button', { 'aria-label': `${x.label}: ${keyName(a.settings.keys[x.id])}. Change.`, click: () => { b.textContent = 'Press a key…'; this.capture = (code) => { this.capture = null; if (code !== 'Escape') { rebind(a.settings, x.id as Action, code); a.applySettings(); } draw(); (box.querySelector<HTMLElement>(`[data-a="${x.id}"]`))?.focus(); }; }, data: { a: x.id } }, keyName(a.settings.keys[x.id])); box.append(h('div', { class: 'krow' }, h('span', {}, x.label), b)); } };
    draw();
    this.open('controls', 'Controls', [h('p', {}, 'The mouse turns the camera. Clicking the scene locks the pointer; without the lock, drag to turn. The right button aims and the left fires. The arrow keys work like the movement keys. Esc opens the pause menu.'), box], { cls: 'wide', foot: [h('button', { click: () => { a.settings.keys = defaultKeys(); a.applySettings(); draw(); } }, 'Restore Default Keys')] });
  }

  /* ── Inventar ── */
  inventory() {
    const g = this.app.sim!, msg = h('p', { class: 'why', role: 'status' });
    const redo = () => { const f = (document.activeElement as HTMLElement | null)?.dataset['k']; this.inventory(); if (f) this.top?.el.querySelector<HTMLElement>(`[data-k="${f}"]`)?.focus(); };
    const act = (r: Tx) => { if (r.ok) redo(); else msg.textContent = r.why; };
    const row = (ic: string, name: string, qty: string, desc: string, btn?: Node | false) => h('li', { class: 'item' }, icon(ic), h('div', {}, h('b', {}, name), h('p', { class: 'dim' }, desc)), h('span', { class: 'qty' }, qty), btn);
    const cat = (c: ItemCat) => { const l = g.s.player.inventory.filter((i) => ITEMS[i.itemId]!.cat === c); return l.length ? h('ul', { class: 'items' }, l.map((i) => { const d = ITEMS[i.itemId]!; return row(d.icon, d.name, '×' + i.quantity, d.desc, d.use && h('button', { data: { k: d.id }, click: () => act(g.eco.use(d.id)) }, d.use === 'coat' ? (g.s.player.coat === d.look ? 'Take Off' : 'Wear') : d.use === 'hat' ? (g.s.player.hat === d.look ? 'Take Off' : 'Put On') : 'Use')); })) : h('p', { class: 'dim empty' }, c === 'potrosno' ? 'You have no provisions. Stores, saloons and clinics sell them.' : 'You have no goods to sell.'); };
    const k = this.app.settings.keys;
    this.open('inventory', 'Inventory', [msg, this.tabs('inventory', [['oruzje', 'Weapons'], ['potrosno', 'Provisions'], ['roba', 'Goods'], ['dokazi', 'Evidence']], (t) => {
      if (t === 'dokazi') return this.evidence();
      if (t === 'roba') { const qi = Object.entries(QUEST_ITEMS).filter(([f]) => g.flag(f)); return [cat('roba'), qi.length > 0 && h('h2', {}, 'Entrusted for Delivery'), qi.length > 0 && h('ul', { class: 'items' }, qi.map(([, [n, d]]) => row('book', n, '', d)))]; }
      if (t !== 'oruzje') return [cat(t as ItemCat)];
      return [h('ul', { class: 'items' }, g.s.player.weapons.map((id, i) => { const w = WEAPONS[id]!, on = g.s.player.activeWeaponId === id; return row(w.long ? 'carbine' : 'gun', w.name, `${g.s.player.weaponStates[id]!.currentAmmo}/${w.cap}`, `${w.desc} Damage ${w.damage}, range ${w.range} m. Key ${keyName(k[('slot' + (i + 1)) as Action])}.`, h('button', { disabled: on, data: { k: id }, click: () => { g.combat.equip(id); redo(); } }, on ? 'Equipped' : 'Equip')); }), row('ammo', 'Ammunition', '×' + g.s.player.reserveAmmo, `Shared supply, ${AMMO.max} at most.`))];
    }), h('p', { class: 'quick' }, 'Quick keys: ', kbd(keyName(k.bandage)), ` bandage (${g.count('bandage')}) `, kbd(keyName(k.meal)), ` trail ration (${g.count('meal')}) `, kbd(keyName(k.tonic)), ` tonic (${g.count('tonic')})`), h('p', { class: 'dim' }, `${g.fmt(g.s.player.moneyCents)} · ${g.s.player.inventory.length}/24 slots`)], {});
  }
  private evidence(): Node[] {
    const g = this.app.sim!, e = g.s.campaign.evidenceIds;
    return [h('p', { class: 'dim' }, `Collected ${e.length} of 6.`), ...[...e].sort().map((id) => h('article', { class: 'ev' }, h('h3', {}, EVIDENCE[id]!.name), h('p', {}, EVIDENCE[id]!.text))), ...(e.length ? [] : [h('p', { class: 'dim empty' }, 'Evidence will appear here as you find it.')])];
  }

  /* ── Dnevnik ── */
  journal() {
    const g = this.app.sim!;
    const quest = (id: string) => { const q = g.s.quests[id]!, d = QUESTS[id]!, s = g.quests.stage(q), tr = g.s.trackedQuest === id;
      return h('article', { class: 'jq' + (d.main ? ' main' : '') }, h('div', { class: 'row sp' }, h('h3', {}, d.title), q.status === 'active' && h('button', { 'aria-pressed': String(tr), click: () => { g.s.trackedQuest = tr ? '' : id; this.journal(); } }, tr ? 'Stop Tracking' : 'Track')), h('p', {}, d.desc), q.status === 'active' && s && h('p', { class: 'dim' }, s.text), q.status === 'active' && s && h('ul', { class: 'obj' }, s.objectives.map((o) => h('li', { class: g.quests.isDone(q, o) ? 'done' : '' }, (o.optional ? 'Optional: ' : '') + o.desc, (o.n ?? 1) > 1 ? ` (${q.objectiveProgress[o.id] ?? 0}/${o.n})` : ''))), h('p', { class: 'dim' }, 'Reward: ' + g.fmt(d.reward.money) + (d.reward.text ? ', ' + d.reward.text : ''))); };
    const by = (st: string) => Object.keys(QUESTS).filter((i) => g.s.quests[i]?.status === st);
    this.open('journal', 'Journal', [this.tabs('journal', [['aktivno', 'Active'], ['dovrseno', 'Completed'], ['odluke', 'Decisions'], ['dokazi', 'Evidence']], (t) => {
      if (t === 'dokazi') return this.evidence();
      if (t === 'odluke') { const r = g.s.reputation, bar = (l: string, v: number) => h('div', { class: 'rep' }, h('span', {}, l), h('div', { class: 'rbar' }, h('i', { style: `left:${50 + Math.min(0, v) / 2}%;width:${Math.abs(v) / 2}%` })), h('b', {}, (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v))); return [h('div', { class: 'reps' }, bar('Community', r.community), bar('Law', r.law), bar('Company', r.company)), g.s.decisions.length ? h('ol', { class: 'dec' }, g.s.decisions.map((d) => h('li', {}, h('span', {}, d.t), d.text))) : h('p', { class: 'dim empty' }, 'Decisions that change something will be written here.')]; }
      const l = by(t === 'aktivno' ? 'active' : 'completed').sort((a, b) => Number(QUESTS[b]!.main) - Number(QUESTS[a]!.main));
      return l.length ? l.map(quest) : [h('p', { class: 'dim empty' }, t === 'aktivno' ? 'No active jobs. Check the notice board in Last Ember.' : 'Nothing completed yet.')];
    })], {});
  }

  /* ── Karta ── */
  map() {
    const g = this.app.sim!, p = g.s.player.position, cv = h('canvas', { class: 'mapc', tabindex: '0', 'aria-label': 'Map of the county. Arrow keys pan, plus and minus zoom, Enter sets a waypoint.' });
    const v = { cx: p.x, cz: p.z, ppm: 0.75 }, f = this.app.mapFilters, info = h('p', { class: 'why', role: 'status' });
    const draw = () => {
      if (!cv.isConnected) return; const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = r.width, H = r.height; if (!W) return;
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const c = cv.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#2f3a3a'; c.fillRect(0, 0, cv.width, cv.height); const z = v.ppm * 2 * dpr;
      c.setTransform(z, 0, 0, z, (W / 2) * dpr - ((v.cx + 800) / 2) * z, (H / 2) * dpr - ((v.cz + 800) / 2) * z); c.drawImage(this.app.mapImage, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMarkers(c, g, { S: W, H, cx: v.cx, cz: v.cz, ppm: v.ppm, clampEdge: false, filters: f, labels: true, yaw: this.app.input.yaw });
    };
    const clampV = () => { v.ppm = Math.min(3, Math.max(0.3, v.ppm)); v.cx = Math.max(-800, Math.min(800, v.cx)); v.cz = Math.max(-800, Math.min(800, v.cz)); draw(); };
    const zoom = (k: number) => { v.ppm *= k; clampV(); };
    const mark = (x: number, z: number) => { const w = g.s.waypoint; if (w && Math.hypot(w.x - x, w.z - z) < 14 / v.ppm) g.s.waypoint = null; else g.s.waypoint = { x: Math.max(-765, Math.min(765, x)), z: Math.max(-765, Math.min(765, z)) }; info.className = 'okmsg'; info.textContent = g.s.waypoint ? 'Waypoint set.' : 'Waypoint cleared.'; draw(); };
    let dn: [number, number, number, number] | undefined, moved = false;
    cv.addEventListener('pointerdown', (e) => { dn = [e.clientX, e.clientY, v.cx, v.cz]; moved = false; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!dn) return; const dx = e.clientX - dn[0], dy = e.clientY - dn[1]; if (Math.hypot(dx, dy) > 5) moved = true; if (moved) { v.cx = dn[2] - dx / v.ppm; v.cz = dn[3] - dy / v.ppm; clampV(); } });
    cv.addEventListener('pointerup', (e) => { if (dn && !moved) { const r = cv.getBoundingClientRect(); mark(v.cx + (e.clientX - r.left - r.width / 2) / v.ppm, v.cz + (e.clientY - r.top - r.height / 2) / v.ppm); } dn = undefined; });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.18 : 0.85); }, { passive: false });
    cv.addEventListener('keydown', (e) => { const s = 40 / v.ppm, m: Record<string, () => void> = { ArrowLeft: () => (v.cx -= s), ArrowRight: () => (v.cx += s), ArrowUp: () => (v.cz -= s), ArrowDown: () => (v.cz += s), '+': () => (v.ppm *= 1.2), '=': () => (v.ppm *= 1.2), '-': () => (v.ppm *= 0.83), Enter: () => mark(v.cx, v.cz) }; const q = m[e.key]; if (q) { e.preventDefault(); e.stopPropagation(); q(); clampV(); } });
    const chk = (k: keyof Filters, l: string, sym: string) => h('label', { class: 'leg' }, h('input', { type: 'checkbox', checked: f[k], on: { change: (e) => { f[k] = (e.target as HTMLInputElement).checked; draw(); } } }), h('i', { class: 'sym ' + sym }), l);
    const block = g.canFastTravel();
    const travel = h('div', { class: 'travel' }, h('h2', {}, 'Fast Travel'), block ? h('p', { class: 'why' }, block) : h('p', { class: 'dim' }, 'Available between discovered places. Time passes.'), POIS.filter((q) => g.s.player.discoveredPoIs.includes(q.id)).map((q) => h('button', { disabled: !!block, title: q.desc, click: () => { const w = g.fastTravel(q.id); if (w) { info.className = 'why'; info.textContent = w; } else this.close('map'); } }, q.name)));
    this.open('map', 'World Map', [h('div', { class: 'mapwrap' }, h('div', { class: 'mapbox' }, cv, h('div', { class: 'mapbtn' }, h('button', { 'aria-label': 'Zoom In', click: () => zoom(1.35) }, '+'), h('button', { 'aria-label': 'Zoom Out', click: () => zoom(0.74) }, '−'), h('button', { click: () => { v.cx = p.x; v.cz = p.z; clampV(); } }, 'Center on Player'), h('button', { click: () => { v.cx = v.cz = 0; v.ppm = 0.42; clampV(); } }, 'Fit Whole Map'))),
      h('aside', {}, h('h2', {}, 'Show'), chk('main', 'Main story', 'dia gold'), chk('side', 'Side quests', 'dia cream'), chk('shops', 'Shops and services', 'sq teal'), chk('stables', 'Stables', 'sq clay'), chk('places', 'Places', 'q'), h('p', { class: 'dim' }, 'Click the map to set a waypoint. Click the flag again to clear it.'), info, travel))], { cls: 'full' });
    requestAnimationFrame(draw); this.app.onResizeMap = draw;
  }

  /* ── Trgovina, staja, karte ── */
  shop(id: string) {
    const g = this.app.sim!, d = SHOPS[id]!, msg = h('p', { class: 'why', role: 'status' }), qty = new Map<string, number>(), L = h('div'), R = h('div'), purse = h('b');
    const draw = (focus?: string) => {
      clear(L); clear(R); purse.textContent = g.fmt(g.s.player.moneyCents);
      const line = (side: 'b' | 's', key: string, ic: string, name: string, sub: string, price: number, max: number, act: (n: number) => Tx, single = false) => {
        const k = side + key, n = Math.max(1, Math.min(qty.get(k) ?? 1, Math.max(1, max))); qty.set(k, n);
        const step = (x: number) => { qty.set(k, Math.max(1, Math.min(Math.max(1, max), n + x))); draw(k + (x > 0 ? '+' : '-')); };
        return h('li', { class: 'item' }, icon(ic), h('div', {}, h('b', {}, name), h('p', { class: 'dim' }, sub)), !single && h('div', { class: 'step' }, h('button', { 'aria-label': `Fewer: ${name}`, data: { f: k + '-' }, disabled: n <= 1, click: () => step(-1) }, '−'), h('span', {}, String(n)), h('button', { 'aria-label': `More: ${name}`, data: { f: k + '+' }, disabled: n >= max, click: () => step(1) }, '+')),
          h('button', { class: 'pri buy', data: { f: k }, disabled: max < 1, click: () => { const r = act(single ? 1 : n); msg.className = r.ok ? 'okmsg' : 'why'; msg.textContent = r.ok ? `${side === 'b' ? 'Bought' : 'Sold'}: ${name}${single ? '' : ' ×' + n}.` : r.why; draw(k); } }, `${side === 'b' ? 'Buy' : 'Sell'} ${g.fmt(price * n)}`));
      };
      const st = g.eco.stock(id);
      L.append(h('ul', { class: 'items' }, Object.keys(d.sells).map((i) => { const it = ITEMS[i]; return i === 'ammo' ? line('b', i, 'ammo', AMMO.name, `In stock: ${st[i] ?? 0}. You have ${g.s.player.reserveAmmo}.`, g.eco.buyPrice(i), st[i] ?? 0, (n) => g.eco.buy(id, i, n)) : line('b', i, it!.icon, it!.name, `${it!.desc} In stock: ${st[i] ?? 0}.`, g.eco.buyPrice(i), st[i] ?? 0, (n) => g.eco.buy(id, i, n)); }),
        (d.weapons ?? []).map((w) => { const x = WEAPONS[w]!, own = g.s.player.weapons.includes(w); return line('b', w, 'carbine', x.name, own ? 'Owned.' : `${x.desc} Damage ${x.damage}, range ${x.range} m.`, g.eco.buyPrice(w), own ? 0 : 1, () => g.eco.buy(id, w, 1), true); })));
      const mine = [...new Set(g.s.player.inventory.map((i) => i.itemId))].filter((i) => g.eco.sellPrice(i) > 0);
      if (!d.buysGoods) R.append(h('p', { class: 'dim empty' }, "They don't buy goods here."));
      else if (!mine.length && g.s.player.reserveAmmo < AMMO.pack) R.append(h('p', { class: 'dim empty' }, 'You have nothing to sell.'));
      else R.append(h('ul', { class: 'items' }, mine.map((i) => line('s', i, ITEMS[i]!.icon, ITEMS[i]!.name, `You have ${g.count(i)}.`, g.eco.sellPrice(i), g.count(i), (n) => g.eco.sell(id, i, n))), g.s.player.reserveAmmo >= AMMO.pack && line('s', 'ammo', 'ammo', AMMO.name, `You have ${g.s.player.reserveAmmo}.`, g.eco.sellPrice('ammo'), Math.floor(g.s.player.reserveAmmo / AMMO.pack), (n) => g.eco.sell(id, 'ammo', n))));
      if (focus) { const e = this.top?.el.querySelector<HTMLButtonElement>(`[data-f="${focus}"]`); (e && !e.disabled ? e : this.top?.el.querySelector<HTMLElement>(`[data-f="${focus.replace(/[+-]$/, '')}"]`))?.focus(); }
    };
    draw();
    this.open('shop', d.name, [h('div', { class: 'row sp' }, h('p', { class: 'dim' }, `Served by ${NPC[d.keeper]?.name ?? 'a traveling peddler'}. Stock is refilled every morning.`), h('p', {}, 'You have ', purse)), msg, h('div', { class: 'cols' }, h('div', {}, h('h2', {}, 'For Sale'), L), h('div', {}, h('h2', {}, 'Your Goods'), R))], { cls: 'wide', onClose: () => this.app.autosave('shop') });
  }
  stable() {
    const g = this.app.sim!, msg = h('p', { class: 'why', role: 'status' }), stat = (l: string, v: number) => h('div', { class: 'stat' }, h('span', {}, l), h('div', { class: 'bar st' }, h('i', { style: `transform:scaleX(${v})` })));
    this.open('stable', 'Horses', [h('p', {}, 'You have ', h('b', {}, g.fmt(g.s.player.moneyCents))), msg, h('div', { class: 'horses' }, Object.values(HORSES).map((d) => { const own = g.s.horses.owned.find((o) => o.type === d.id), on = g.s.horses.active === d.id; const run = (r: Tx) => { if (r.ok) this.stable(); else msg.textContent = r.why; };
      return h('article', { class: 'hcard' }, h('div', { class: 'coat', style: `--c:#${d.color.toString(16).padStart(6, '0')};--m:#${d.mane.toString(16).padStart(6, '0')}` }, icon('horse')), h('h3', {}, d.name), h('p', { class: 'dim' }, d.desc), stat('Speed', d.speed / 14), stat('Stamina', d.stamina / 140), stat('Handling', d.handling / 1.1), own && h('p', { class: 'dim' }, `Bond ${Math.round(own.bond)}`), own ? h('button', { disabled: on, click: () => run(g.eco.setHorse(d.id)) }, on ? 'Current Horse' : 'Bring to the Stable Front') : h('button', { class: 'pri', click: () => run(g.eco.buyHorse(d.id)) }, 'Buy ' + g.fmt(d.price))); }))], { cls: 'wide', onClose: () => this.app.autosave('shop') });
  }
  cards() {
    const g = this.app.sim!, m = g.s.mini, msg = h('p', { class: 'why', role: 'status' });
    const card = (n: number | null, click?: () => void) => { const inner = n === null ? h('span', { class: 'cb' }) : h('span', {}, String(n)); return click ? h('button', { class: 'card', 'aria-label': `Swap card ${n}`, click }, inner) : h('div', { class: 'card' + (n === null ? ' backc' : ''), 'aria-label': n === null ? 'Hidden card' : 'Card ' + n }, inner); };
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0), bet = (c: number) => { const r = g.cards.start(c); this.app.audio.play('card'); if (r.ok) this.cards(); else msg.textContent = r.why!; };
    const stakes = h('div', { class: 'row' }, [0, 50, 100, 200].map((c) => h('button', { class: c ? '' : 'pri', disabled: c > g.s.player.moneyCents, click: () => bet(c) }, c ? 'Stake ' + g.fmt(c) : 'No stake')));
    const rules = h('p', { class: 'dim' }, 'Each player gets three cards from 1 to 9. You may swap one of your cards, once. The higher total takes the stake; a tie returns it.');
    const body = !m ? [rules, h('p', {}, 'You have ', h('b', {}, g.fmt(g.s.player.moneyCents))), stakes] : [
      h('div', { class: 'hand' }, h('h2', {}, m.phase === 'done' ? `Dealer: ${sum(m.foe)}` : 'Dealer'), h('div', { class: 'row' }, m.foe.map((n) => card(m.phase === 'done' ? n : null)))),
      h('div', { class: 'hand' }, h('h2', {}, `You: ${sum(m.hand)}`), h('div', { class: 'row' }, m.hand.map((n, i) => card(n, m.phase === 'choose' && !m.swapped ? () => { g.cards.swap(i); this.app.audio.play('card'); this.cards(); } : undefined)))),
      m.phase === 'choose' ? h('div', { class: 'stackb' }, h('p', { class: 'dim' }, m.swapped ? 'You have used your swap.' : 'Pick a card to swap, or reveal right away.'), h('button', { class: 'pri', autofocus: true, click: () => { g.cards.settle(); this.app.audio.play(g.s.mini?.result === 'win' ? 'coin' : 'card'); this.cards(); } }, 'Reveal Cards'))
        : h('div', { class: 'stackb' }, h('p', { class: 'res' }, { win: `You win${m.stakeCents ? ' ' + g.fmt(m.stakeCents) : ''}. The bells are yours.`, lose: `You lose${m.stakeCents ? ' ' + g.fmt(m.stakeCents) : ''}. Better luck next time.`, draw: 'A tie. Your stake is returned.', '': '' }[m.result]), h('p', { class: 'dim' }, 'Another Round?'), stakes)];
    this.open('cards', 'Three Bells', [...body, msg], { cls: 'small', onClose: () => { g.cards.close(); this.app.autosave('shop'); } });
  }

  /* ── Poraz i kraj ── */
  downed() {
    const a = this.app, g = a.sim!;
    this.open('downed', 'Downed', [h('p', {}, 'Your legs gave out before your will did. Someone will find you, or you can go back to the moment before the fight.'), h('div', { class: 'stackb' }, h('button', { class: 'pri', autofocus: true, click: () => void a.loadCheckpoint() }, 'Load Checkpoint'), h('button', { click: () => { this.close('downed'); g.rescue(); a.input.reset(); } }, 'Wake Up at the Clinic'), h('p', { class: 'dim' }, 'Dr. Vale charges $8 if you have it. Your quests continue.'))], { cls: 'small danger', closable: false });
  }
  ending(id: EndingId) {
    const g = this.app.sim!, e = ENDINGS[id], c = g.s.campaign;
    const facts = [`Evidence collected: ${c.evidenceIds.length} of 6`, c.protectedWitness ? 'Lottie reached the end under protection.' : 'Lottie spoke without the protection she asked for.', { arrest: 'Vane and Rusk were arrested.', exposed: 'Vane was exposed before the people.', revenge: 'Vane was defeated in a personal reckoning.', none: '' }[c.confrontationOutcome], `Community ${g.s.reputation.community}, Law ${g.s.reputation.law}, Company ${g.s.reputation.company}`, e.world].filter(Boolean);
    this.open('ending', e.title, [h('div', { class: 'epi' }, e.scene.map((t, i) => h('p', { class: 'lead', style: `animation-delay:${i * 1.1}s` }, t))), h('h2', {}, 'What Came of It'), h('ul', { class: 'obj' }, facts.map((t) => h('li', {}, t))), h('details', {}, h('summary', { tabindex: '0' }, 'All Decisions'), h('ol', { class: 'dec' }, g.s.decisions.map((d) => h('li', {}, h('span', {}, d.t), d.text))))], { cls: 'paper', closable: false, foot: [h('button', { class: 'pri', autofocus: true, click: () => { this.close('ending'); this.app.autosave('ending'); } }, 'Keep Exploring the Valley'), h('button', { click: () => void this.app.toMenu(true) }, 'Main Menu')] });
  }

  /* ── Razgovor ── */
  private talk: HTMLElement | null = null; private talkKey = '';
  dialogue() {
    const g = this.app.sim, d = g?.dialogue;
    if (!g || !d) { this.talk?.remove(); this.talk = null; this.talkKey = ''; return; }
    const cs = g.choices(), text = g.dialogueText(), key = d.id + '|' + text + '|' + cs.map((c) => (typeof c.c.t === 'string' ? c.c.t : '') + (c.why ?? '')).join('|');
    if (key === this.talkKey && this.talk) return;
    this.talkKey = key; this.talk?.remove();
    const who = NPC[d.node.who]?.name ?? d.node.who, note = !d.actor;
    this.talk = h('section', { class: 'talk' + (note ? ' note' : ''), role: 'dialog', 'aria-label': who }, h('h2', {}, who), h('p', { class: 'line' }, text), h('ol', {}, cs.map((c, i) => h('li', {}, h('button', { disabled: !!c.why, click: () => this.pick(i) }, h('b', {}, String(i + 1)), h('span', {}, c.c.t, c.why && h('small', {}, c.why)))))));
    this.root.append(this.talk); this.talk.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  pick(i: number) { const g = this.app.sim; if (!g?.dialogue) return; g.choose(i); this.app.audio.play('talk'); this.dialogue(); }
  fade(text: string) { const e = h('div', { class: 'fade', role: 'status' }, h('p', {}, text)); this.root.append(e); setTimeout(() => e.remove(), 2300); }
}
