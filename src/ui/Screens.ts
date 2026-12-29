import type { App } from '../app/App';
import { ACTIONS, LEVELS, LINES, TUNES, defaultKeys, keyName, plainGraphics, rebind, type Action, type Level, type Tune } from '../app/Settings';
import { AMMO, EVIDENCE, HORSES, ITEMS, SHOPS, WEAPONS, type ItemCat } from '../content/items';
import { NPC } from '../content/npcs';
import { QUESTS, STORY_ORDER } from '../content/quests';
import { ENDINGS } from '../content/endings';
import { EXPANSION_ENDINGS } from '../content/expansionEndings';
import { QUEST_ITEMS } from '../content/dialogues';
import { APP_VERSION, type EndingId, type ExpansionEndingId } from '../state';
import { art } from './Loading';
import type { Tx } from '../systems/EconomySystem';
import { SLOTS, parseSave, serialize, type SaveSummary, type SlotId } from '../systems/SaveSystem';
import { clear, h, icon, kbd } from './dom';
import { mapBody } from './MapScreen';
import { LANDMARKS } from '../world/landmarks';
import { REGIONS, regionId } from '../world/outlands';
import { POIS } from '../world/worldDefinition';
import { desktop } from '../core/platform';
import { INNS } from '../content/inns';
import { levelName } from '../systems/WellbeingSystem';
import type { SleepChoice } from '../systems/LodgingSystem';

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
  /** A list of words instead of boxes. The one in focus is gilded; the pointer moves the focus, so mouse and keys never point at two things. */
  private words(cls: string, label: string, list: ([string, () => void, boolean?] | false | undefined)[]): HTMLElement {
    const nav = h('nav', { class: 'words ' + cls, 'aria-label': label }); let at = 0;
    for (const w of list) if (w) nav.append(h('button', { disabled: !!w[2], click: w[1], on: { pointerenter: (e) => (e.currentTarget as HTMLElement).focus({ preventScroll: true }), focus: () => { const n = performance.now(); if (n - at > 40) this.app.audio.play('hover'); at = n; } } }, h('span', {}, w[0])));
    return nav;
  }
  menu(hasSave: boolean): HTMLElement {
    const a = this.app, d = desktop();
    return h('main', { class: 'menu' }, h('h1', { class: 'logo' }, h('img', { src: art('logo.webp'), alt: 'The Last Frontier', draggable: 'false' })),
      this.words('', 'Main menu', [
        hasSave && ['Continue', () => void a.continueGame()],
        ['New Game', () => (hasSave ? this.confirm('New Game', 'A new game will overwrite the autosave. Manual slots stay untouched.', 'Start Over', () => a.newGame()) : a.newGame())],
        ['Load Game', () => void this.saves('load')], ['Settings', () => this.settings()], ['Credits', () => this.credits()], d && ['Exit Game', () => void d.quit()]]),
      h('p', { class: 'ver' }, 'v' + APP_VERSION.replace(/\.0$/, '')));
  }
  intro(done: () => void) {
    const el = this.open('intro', 'Debt', [h('p', { class: 'lead' }, '"In this valley a debt can outlive a life. Some folks seem to inherit it like a name."'), h('p', {}, 'You are Elias Reed, a former courier. Your sister Eleanor was looking into the books of the Gray Lantern Company, and then her letters stopped. The last message came in an empty seed envelope:'), h('blockquote', {}, "\"If I don't make it to the bell, find Miriam. The ledger doesn't lie. People do.\""), h('p', { class: 'dim' }, 'This story deals with forced labor, exploitation and violence, without graphic scenes. The plot, places and characters are fictional.')], { cls: 'paper small', closable: true, onClose: done, foot: [h('button', { class: 'pri', autofocus: true, click: () => this.close('intro') }, 'Set Out for Last Ember')] }).el;
    el.querySelector<HTMLElement>('footer button')?.focus();
  }
  pause() {
    const a = this.app, why = a.saveBlock(), d = desktop(), close = () => this.close('pause');
    // Leaving always says what happens to the progress since the last save
    const leave = (title: string, go: (save: boolean) => void) => (a.unsaved() && why ? this.confirm(title, "You can't save right now. Progress since your last save will be lost.", 'Leave Without Saving', () => go(false)) : a.unsaved() ? this.confirm(title, 'The game will be saved automatically before you leave.', 'Save and Leave', () => go(true)) : go(false));
    this.open('pause', 'Paused', [this.words('', 'Paused', [
      ['Resume', close], ['Map', () => { close(); this.map(); }], ['Save Game', () => void this.saves('save'), !!why], ['Load Game', () => void this.saves('load')], ['Settings', () => this.settings()],
      ['Return to Main Menu', () => leave('Return to Main Menu', (s) => void a.toMenu(s))], d && ['Exit Game', () => leave('Exit Game', (s) => void (s ? a.saveTo('auto') : Promise.resolve()).then(() => d.quit()))]]), !!why && h('p', { class: 'why' }, why)], { cls: 'bare' });
  }
  /** Who and what the game is made of. The full licence texts are in licence.txt next to the game. */
  credits() {
    const part = (t: string, ...l: string[]) => h('section', {}, h('h2', {}, t), ...l.map((x) => h('p', {}, x)));
    this.open('credits', 'Credits', [h('div', { class: 'credits' }, h('img', { src: art('logo.webp'), alt: '', draggable: 'false' }), h('p', { class: 'dim' }, `Version ${APP_VERSION}`),
      part('Game', 'Story, design, code, sound effects and world were made for this game. All people and places in it are invented.'),
      part('Pictures', 'Loading pictures, the opening film and the portraits behind the faces and clothes were produced with Higgsfield and prepared for the game by hand and by script.'),
      part('Engine', 'three.js, used under the MIT License.'),
      part('Surfaces, plants and objects', 'Poly Haven, released under CC0.'), part('Topology of faces and hands', 'MakeHuman, released under CC0.'), part('Voices', 'Recorded with Kokoro-82M, Apache License 2.0.'),
      part('Type', 'Old Standard TT and Alegreya Sans, SIL Open Font License 1.1.'),
      part('A note on the story', 'This story deals with forced labor, exploitation and violence, without graphic scenes. The plot, places and characters are fictional.'))], { cls: 'small', foot: [h('button', { click: () => window.open(new URL('licence.txt', document.baseURI).href, '_blank', 'noopener') }, 'Licences')] });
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
          h('div', {}, h('h3', {}, SLOT_NAMES[id]), !s ? h('p', { class: 'dim' }, 'Empty') : s.ok ? h('p', {}, `${s.place} · Day ${s.day}, ${s.time} · ${s.progress} · ${s.money}`) : h('p', { class: 'why' }, 'Damaged: ' + (s.error ?? '')), s?.ok && h('p', { class: 'dim' }, new Date(s.updatedAt).toLocaleString('en-US'))),
          h('div', { class: 'row' }, mode === 'save' && id !== 'auto' && h('button', { class: 'pri', click: save }, 'Save Here'), mode === 'load' && s?.ok && h('button', { class: 'pri', click: load }, 'Load'),
            s?.ok && h('button', { click: () => void this.exportSlot(id) }, 'Export'), id !== 'auto' && s && h('button', { click: () => this.confirm('Delete this save?', SLOT_NAMES[id] + ' will be permanently deleted.', 'Delete', () => void a.saves.del(id).then(render)) }, 'Delete'))));
      });
    };
    this.open('saves', mode === 'save' ? 'Save Game' : 'Load Game', [msg, list, a.saves.repo.kind === 'memory' ? h('p', { class: 'why' }, "Permanent storage isn't allowed here. Saves disappear when you close the page, so export them.") : desktop() ? h('p', { class: 'dim' }, 'Saves are files in your own Windows profile and stay there when the game is updated or removed. Saves from the browser version can be brought over with Export there and Import here. ', h('button', { click: () => void desktop()!.openSaveFolder() }, 'Open the Saves Folder')) : h('p', { class: 'dim' }, `Saves stay in this browser (${a.saves.repo.kind}). Export them if you want a copy.`)], { foot: [h('button', { click: () => this.importSave() }, 'Import Save')] });
    await render();
    if (this.top?.id === 'saves') this.focusIn(this.top.el);
    a.refreshSaves = render;
  }
  private async exportSlot(id: SlotId) {
    const s = await this.app.saves.load(id).catch(() => undefined); if (!s) return;
    const text = JSON.stringify(s), ta = h('textarea', { rows: '7', readonly: true, 'aria-label': 'Saved game as text', value: text }), msg = h('p', { class: 'okmsg', role: 'status' });
    const copy = () => { ta.select(); const ok = () => (msg.textContent = 'Copied.'); try { void navigator.clipboard.writeText(text).then(ok, () => { document.execCommand('copy'); ok(); }); } catch { document.execCommand('copy'); ok(); } };
    const dl = () => { try { const u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), l = h('a', { href: u, download: `the-last-frontier-${id}.json` }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); msg.textContent = 'The download has started. If no file appears, copy the text.'; } catch { msg.textContent = "Download isn't available. Copy the text."; } };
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
    const a = this.app, s = a.settings, d = desktop(), g = s.graphics, ch = () => a.applySettings();
    type Num = 'master' | 'effects' | 'horse' | 'ambient' | 'dialogue' | 'ambientVoice' | 'music' | 'shake' | 'sens' | 'camDist' | 'fov' | 'hudScale' | 'hudOpacity' | 'miniSize';
    const pct = (v: number) => Math.round(v * 100) + ' %', range = (l: string, k: Num, lo: number, hi: number, step = 0.05, say: (v: number) => string = pct) => { const out = h('output', {}, say(s[k])); return h('label', { class: 'field' }, l, h('input', { type: 'range', min: lo, max: hi, step, value: s[k], on: { input: (e) => { s[k] = Number((e.target as HTMLInputElement).value); out.textContent = say(s[k]); ch(); } } }), out); };
    const chk = (l: string, k: 'mute' | 'invertY' | 'aimToggle' | 'pointerLock' | 'captions' | 'reduceFx' | 'reducedMotion' | 'barks' | 'subtitles' | 'subBack' | 'autoAdvance' | 'miniRotate' | 'showClock' | 'showMoney' | 'ammoDynamic' | 'intro', sub = '') => h('label', { class: 'field chk' }, h('input', { type: 'checkbox', checked: s[k], on: { change: (e) => { s[k] = (e.target as HTMLInputElement).checked; ch(); } } }), h('span', {}, l, sub && h('small', {}, sub)));
    const sel = <T extends string>(l: string, v: T, os: [T, string][], set: (v: T) => void) => h('label', { class: 'field' }, l, h('select', { on: { change: (e) => { set((e.target as HTMLSelectElement).value as T); ch(); } } }, os.map(([k, n]) => h('option', { value: k, selected: k === v }, n))));
    const two = (...c: (Node | false | undefined)[][]) => h('div', { class: 'cols' }, c.map((x) => h('div', {}, x.filter(Boolean) as Node[]))), sizes = [['m', 'Normal'], ['l', 'Large'], ['xl', 'Extra large']] as ['m' | 'l' | 'xl', string][];
    const list: [string, string][] = [['graphics', 'Graphics'], ['interface', 'Interface'], ['sound', 'Sound'], ['talk', 'Dialogue'], ['input', 'Controls']]; if (a.sim) list.push(['help', 'Help']);
    this.open('settings', 'Settings', [this.tabs('settings', list, (t) => {
      if (t === 'interface') return [two([range('HUD scale', 'hudScale', 0.75, 1.4), range('HUD opacity', 'hudOpacity', 0.3, 1), range('Mini map size', 'miniSize', 0.8, 1.25), chk('Mini map rotation', 'miniRotate', 'Turns with the camera. Off: north stays at the top.')], [chk('Show clock', 'showClock'), chk('Show money', 'showMoney'), chk('Dynamic ammunition display', 'ammoDynamic', 'Shown while a weapon is in hand or has just been used.'), sel('Objective', s.objective, [['auto', 'When it changes'], ['always', 'Always']], (v) => (s.objective = v)), sel('Text size', s.textSize, sizes, (v) => (s.textSize = v)), chk('Opening film', 'intro', 'The film and the title when the game starts. Any key skips it.')])];
      if (t === 'sound') return [two([range('Master', 'master', 0, 1), range('Sound Effects', 'effects', 0, 1), range('Horse', 'horse', 0, 1), range('Ambient', 'ambient', 0, 1)], [range('Voices', 'dialogue', 0, 1), range('Voices of passers-by', 'ambientVoice', 0, 1), range('Music in the saloons', 'music', 0, 1), chk('Mute everything', 'mute')])];
      if (t === 'talk') return [two([chk('Dialogue subtitles', 'subtitles', 'Lines without a recording are always shown.'), sel('Subtitle size', s.subSize, sizes, (v) => (s.subSize = v)), chk('Subtitle background', 'subBack')], [chk('Continue automatically', 'autoAdvance', 'Goes on by itself when there is only one answer. You can always skip a voice with the interaction key.'), chk('Sound captions', 'captions', 'Describes important sounds in text.'), chk('Passing remarks', 'barks', 'Short captions when townsfolk speak to you or each other.')])];
      if (t === 'input') return [two([range('Mouse sensitivity', 'sens', 0.2, 3), chk('Invert vertical axis', 'invertY')], [chk('Toggle aim', 'aimToggle', 'Off: hold the right button or the key.'), chk('Lock the pointer while playing', 'pointerLock', 'Off: drag with the mouse to turn the camera.')]), ...this.keyList()];
      if (t === 'help') return this.help();
      return [two([sel('Quality', s.quality, [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['cinematic', 'Cinematic']], (v) => { s.quality = v; }), h('p', { class: 'dim' }, 'Sets every part of the picture at once. Cinematic is meant for pictures and very strong graphics cards.'),
        sel('Resolution', String(s.lines), LINES.map((n): [string, string] => [String(n), n ? `${n} lines` : 'Same as the screen']), (v) => (s.lines = Number(v))), sel('Motion blur', g.motionBlur, [['preset', 'By quality'], ['on', 'On'], ['off', 'Off']], (v) => (g.motionBlur = v)), this.windowMode(), d?.prefs && this.vsync(), this.graphics(sel, ch)],
      [range('Camera distance', 'camDist', 2.2, 3.2, 0.1, (v) => v.toFixed(1) + ' m'), range('Field of view', 'fov', 50, 65, 1, (v) => Math.round(v) + '°'), range('Camera shake', 'shake', 0, 1), chk('Reduced motion', 'reducedMotion', 'Steadier camera, no gallop sway or widening view.'), chk('Reduced flashing', 'reduceFx')])];
    })], { cls: 'wide' });
  }
  /** Ways out of trouble while a game is running. */
  private help(): Node[] {
    const a = this.app, g = a.sim!, t = h('button', { click: () => { a.toggleTutorial(); say(); } }), say = () => { t.textContent = a.settings.tutorial ? 'Turn Off Tutorial' : 'Restart Tutorial'; }; say();
    return [h('p', {}, 'The tutorial explains moving, riding, the map and the journal step by step at the top of the screen.'), h('div', { class: 'row' }, t), h('p', {}, 'If Elias cannot get out of somewhere, he can be put back on the nearest road. Nothing else changes.'), h('div', { class: 'row' }, h('button', { disabled: g.inCombat(), click: () => { g.unstuck(); this.closeAll(); g.toast('You were returned to the nearest road.', 'info'); } }, "I'm Stuck: Return Me to the Road"))];
  }
  /** Single parts of the picture, each free to differ from the preset. */
  private graphics(sel: <T extends string>(l: string, v: T, os: [T, string][], set: (v: T) => void) => HTMLElement, ch: () => void): HTMLElement {
    const g = this.app.settings.graphics, pre = ['preset', 'As the preset'] as const, names: Record<Level, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', cinematic: 'Cinematic' }, out = h('output', {}, Math.round(g.scale * 100) + ' %'), three = [[...pre], ['on', 'On'], ['off', 'Off']] as ['preset' | 'on' | 'off', string][];
    return h('details', { class: 'more' }, h('summary', {}, 'Advanced graphics'),
      ...(Object.keys(TUNES) as Tune[]).map((k) => sel<Level | 'preset'>(TUNES[k], g.parts[k] ?? 'preset', [[...pre], ...LEVELS.map((l): [Level, string] => [l, names[l]])], (v) => { if (v === 'preset') delete g.parts[k]; else g.parts[k] = v; })),
      sel('Anti-aliasing', g.aa, [[...pre], ['off', 'Off'], ['fxaa', 'FXAA, fast'], ['msaa', 'MSAA 4x'], ['taa', 'Temporal']], (v) => (g.aa = v)), sel('Depth of field', g.depthOfField, three, (v) => (g.depthOfField = v)),
      h('label', { class: 'field' }, 'Render resolution', h('input', { type: 'range', min: 0.5, max: 1.5, step: 0.05, value: g.scale, on: { change: (e) => { g.scale = Number((e.target as HTMLInputElement).value); out.textContent = Math.round(g.scale * 100) + ' %'; ch(); } } }), out),
      h('button', { click: () => { Object.assign(g, plainGraphics()); ch(); this.settings(); } }, 'Everything as the preset'));
  }
  /** Full screen or a window. In the Windows version F11 and Alt+Enter do the same at any time; a browser may not allow it at all, and then there is nothing to switch. */
  private windowMode(): HTMLElement | undefined {
    const d = desktop(); if (!d && !document.fullscreenEnabled) return undefined;
    const box = h('input', { type: 'checkbox', checked: !!document.fullscreenElement, on: { change: () => { const on = box.checked; if (d) void d.fullscreen(on).then((v) => { box.checked = v; }); else void (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => undefined).then(() => { box.checked = !!document.fullscreenElement; }); } } }) as HTMLInputElement;
    if (d) { void d.fullscreen().then((on) => { box.checked = on; }); d.onFullscreen((on) => { box.checked = on; }); }
    return h('label', { class: 'field chk' }, box, h('span', {}, 'Full screen', d && h('small', {}, 'Off: a window. F11 or Alt+Enter switches at any time.')));
  }
  private vsync(): HTMLElement {
    const d = desktop()!, box = h('input', { type: 'checkbox', checked: true, on: { change: () => { void d.prefs({ vsync: box.checked }).then((p) => { box.checked = p.vsync; }); } } }) as HTMLInputElement; void d.prefs().then((p) => { box.checked = p.vsync; });
    return h('label', { class: 'field chk' }, box, h('span', {}, 'V-Sync', h('small', {}, 'Keeps pictures whole while they change. Takes effect the next time the game starts.')));
  }
  private keyList(): Node[] {
    const a = this.app, box = h('div', { class: 'keys' });
    const draw = () => { clear(box); for (const x of ACTIONS) { const b: HTMLButtonElement = h('button', { 'aria-label': `${x.label}: ${keyName(a.settings.keys[x.id])}. Change.`, click: () => { b.textContent = 'Press a key…'; this.capture = (code) => { this.capture = null; if (code !== 'Escape') { rebind(a.settings, x.id as Action, code); a.applySettings(); } draw(); (box.querySelector<HTMLElement>(`[data-a="${x.id}"]`))?.focus(); }; }, data: { a: x.id } }, keyName(a.settings.keys[x.id])); box.append(h('div', { class: 'krow' }, h('span', {}, x.label), b)); } };
    draw();
    return [h('h2', {}, 'Keys'), h('p', { class: 'dim' }, 'The mouse turns the camera. Clicking the scene locks the pointer; without the lock, drag to turn. The right button aims and the left fires. The arrow keys work like the movement keys. Esc opens the pause menu.'), box, h('div', { class: 'row' }, h('button', { click: () => { a.settings.keys = defaultKeys(); a.applySettings(); draw(); } }, 'Restore Default Keys'))];
  }

  /* ── Inventar ── */
  inventory() {
    const g = this.app.sim!, msg = h('p', { class: 'why', role: 'status' });
    const redo = () => { const f = (document.activeElement as HTMLElement | null)?.dataset['k']; this.inventory(); if (f) this.top?.el.querySelector<HTMLElement>(`[data-k="${f}"]`)?.focus(); };
    const act = (r: Tx) => { if (r.ok) redo(); else msg.textContent = r.why; };
    const row = (ic: string, name: string, qty: string, desc: string, btn?: Node | false) => h('li', { class: 'item' }, icon(ic), h('div', {}, h('b', {}, name), h('p', { class: 'dim' }, desc)), h('span', { class: 'qty' }, qty), btn);
    const cat = (c: ItemCat) => { const l = g.s.player.inventory.filter((i) => ITEMS[i.itemId]!.cat === c); return l.length ? h('ul', { class: 'items' }, l.map((i) => { const d = ITEMS[i.itemId]!; return row(d.icon, d.name, '×' + i.quantity, d.desc, d.use && h('button', { data: { k: d.id }, click: () => act(g.eco.use(d.id)) }, d.use === 'coat' ? (g.s.player.coat === d.look ? 'Take Off' : 'Wear') : d.use === 'hat' ? (g.s.player.hat === d.look ? 'Take Off' : 'Put On') : 'Use')); })) : h('p', { class: 'dim empty' }, c === 'potrosno' ? 'You have no provisions. Stores, saloons and clinics sell them.' : 'You have no goods to sell.'); };
    const k = this.app.settings.keys;
    this.open('inventory', 'Inventory', [msg, this.tabs('inventory', [['oruzje', 'Weapons'], ['stanje', 'Condition'], ['potrosno', 'Provisions'], ['roba', 'Goods'], ['dokazi', 'Evidence']], (t) => {
      if (t === 'dokazi') return this.evidence();
      if (t === 'stanje') return this.condition();
      if (t === 'roba') { const qi = Object.entries(QUEST_ITEMS).filter(([f]) => g.flag(f)); return [cat('roba'), qi.length > 0 && h('h2', {}, 'Entrusted for Delivery'), qi.length > 0 && h('ul', { class: 'items' }, qi.map(([, [n, d]]) => row('book', n, '', d)))]; }
      if (t !== 'oruzje') return [cat(t as ItemCat)];
      return [h('ul', { class: 'items' }, g.s.player.weapons.map((id) => { const w = WEAPONS[id]!, on = g.s.player.activeWeaponId === id; return row(w.long ? 'carbine' : 'gun', w.name, `${g.s.player.weaponStates[id]!.currentAmmo}/${w.cap}`, `${w.desc} Damage ${w.damage}, range ${w.range} m. ${(() => { const q = g.s.player.loadout.indexOf(id); return q < 0 ? 'In the saddlebags.' : `Quick key ${keyName(k[('slot' + (q + 1)) as Action])}.`; })()}`, h('button', { disabled: on, data: { k: id }, click: () => { g.combat.equip(id); redo(); } }, on ? 'Equipped' : 'Equip')); }), row('ammo', 'Ammunition', '×' + g.s.player.reserveAmmo, `Shared supply, ${AMMO.max} at most.`))];
    }), h('p', { class: 'quick' }, 'Quick keys: ', kbd(keyName(k.bandage)), ` bandage (${g.count('bandage')}) `, kbd(keyName(k.meal)), ` trail ration (${g.count('meal')}) `, kbd(keyName(k.tonic)), ` tonic (${g.count('tonic')})`), h('p', { class: 'dim' }, `${g.fmt(g.s.player.moneyCents)} · ${g.s.player.inventory.length}/24 slots`)], {});
  }
  /** Health, food and rest in plain words, with the reason behind each effect. */
  private condition(): Node[] {
    const g = this.app.sim!, p = g.s.player, reg = Math.round(g.well.staminaRegenMultiplier() * 100), meter = (l: string, v: number, sub: string) => h('div', { class: 'cond' }, h('b', {}, l), h('div', { class: 'bar st', role: 'img', 'aria-label': `${l} ${Math.round(v)} of 100` }, h('i', { style: `transform:scaleX(${v / 100})` })), h('span', {}, Math.round(v) + ' / 100'), h('p', { class: 'dim' }, sub));
    const stays = Object.values(INNS).filter((i) => g.lodge.stay(i.id)).map((i) => h('p', {}, `${i.name}: ${i.rooms.find((r) => r.id === g.lodge.stay(i.id)!.room)!.name} is yours for another ${Math.max(1, Math.floor((g.lodge.stay(i.id)!.until - g.minutes()) / 60))} h.`));
    return [meter('Health', p.hp, 'Bandages, meals and sleep restore it.'), meter('Nourishment', p.nourishment, `${levelName(p.nourishment)}. Eat at the hotel, the inn or the saloon, or carry food with you.`), meter('Rest', p.rest, `${levelName(p.rest)}. Rent a room and sleep, or rest at a campfire.`),
      h('p', {}, `Stamina recovers at ${reg} % of the normal rate${g.well.bonusActive() ? ', helped by a good meal' : ''}. Hunger and fatigue slow you down, but they never injure you or stop the story.`), ...stays];
  }
  private evidence(): Node[] {
    const g = this.app.sim!, e = [...g.s.campaign.evidenceIds].sort(), r = [...g.s.expansion.evidenceIds].sort(), card = (id: string) => h('article', { class: 'ev' }, h('h3', {}, EVIDENCE[id]!.name), h('p', {}, EVIDENCE[id]!.text)), region = g.done('m09') || r.length > 0;
    return [...(region ? [h('h2', {}, 'Regional Records'), h('p', { class: 'dim' }, `Collected ${r.length} of 7.`), ...r.map(card), h('h2', {}, 'The Gray Lantern File')] : []), h('p', { class: 'dim' }, `Collected ${e.length} of 6.`), ...e.map(card), ...(e.length ? [] : [h('p', { class: 'dim empty' }, 'Evidence will appear here as you find it.')])];
  }
  /** The whole story so far in a few lines, written from what actually happened. */
  private story(): Node[] {
    const g = this.app.sim!, c = g.s.campaign, x = g.s.expansion, done = STORY_ORDER.filter((q) => g.done(q)), pick = (o: Record<string, string>, k: string) => o[k] ?? '';
    const l = [c.endingId ? `The Gray Lantern affair ended as "${ENDINGS[c.endingId].title}". ${ENDINGS[c.endingId].world}` : '', pick({ public: 'You asked about the missing freight in the open.', quiet: 'You gathered evidence before you said a word.' }, x.inquiry), pick({ collective: 'Small farms now sell together.', compromise: 'Buyers and growers met in the middle at the Exchange.', corroborate: 'You made both sides wait for one more honest book.' }, x.trade), pick({ anonymous: "Malcolm Ash's name stayed out of the record, as he wished.", public: 'Malcolm Ash chose to speak under his own name.' }, x.witness), pick({ open: 'The station records were requested over the counter.', audit: 'The auditor requested the station records.' }, x.station), pick({ all: 'Consented statements travel with their names.', withheld: 'Doubtful names stay folded.' }, x.sharing), pick({ sheriff: 'Sheriff Flint opened a formal review.', civic: 'The seven towns stand behind the dossier.' }, x.review), x.alliance ? 'Everyone who wanted to speak reached Slatewater safely.' : '', x.endingId ? `The accord ended as "${EXPANSION_ENDINGS[x.endingId].title}".` : ''].filter(Boolean);
    return [l.length ? h('ul', { class: 'obj' }, l.map((t) => h('li', {}, t))) : h('p', { class: 'dim empty' }, 'Your story has only just begun.'), done.length > 0 && h('h2', {}, 'Chapters'), done.length > 0 && h('ol', { class: 'dec' }, done.map((q) => h('li', {}, h('span', {}, QUESTS[q]!.title), QUESTS[q]!.desc)))].filter(Boolean) as Node[];
  }

  /* ── Dnevnik ── */
  journal() {
    const g = this.app.sim!;
    const quest = (id: string) => { const q = g.s.quests[id]!, d = QUESTS[id]!, s = g.quests.stage(q), tr = g.s.trackedQuest === id;
      return h('article', { class: 'jq' + (d.main ? ' main' : '') }, h('div', { class: 'row sp' }, h('h3', {}, d.title), q.status === 'active' && h('button', { 'aria-pressed': String(tr), click: () => { g.s.trackedQuest = tr ? '' : id; this.journal(); } }, tr ? 'Stop Tracking' : 'Track')), h('p', {}, d.desc), q.status === 'active' && s && h('p', { class: 'dim' }, s.text), q.status === 'active' && s && h('ul', { class: 'obj' }, s.objectives.map((o) => h('li', { class: g.quests.isDone(q, o) ? 'done' : '' }, (o.optional ? 'Optional: ' : '') + o.desc, (o.n ?? 1) > 1 ? ` (${q.objectiveProgress[o.id] ?? 0}/${o.n})` : ''))), g.quests.canAbandon(id) && h('p', {}, h('button', { click: () => this.confirm('Put this job down?', `${d.title} goes back to the person who offered it. You can accept it again, from the start.`, 'Put It Down', () => { g.abandon(id); this.journal(); }) }, 'Abandon Job')), h('p', { class: 'dim' }, 'Reward: ' + g.fmt(d.reward.money) + (d.reward.text ? ', ' + d.reward.text : ''))); };
    const by = (st: string) => Object.keys(QUESTS).filter((i) => g.s.quests[i]?.status === st);
    this.open('journal', 'Journal', [this.tabs('journal', [['aktivno', 'Active'], ['dovrseno', 'Completed'], ['prica', 'Story So Far'], ['exploration', 'Exploration'], ['odluke', 'Decisions'], ['dokazi', 'Evidence']], (t) => {
      if (t === 'exploration') return this.exploration();
      if (t === 'dokazi') return this.evidence();
      if (t === 'prica') return this.story();
      if (t === 'odluke') { const r = g.s.reputation, bar = (l: string, v: number) => h('div', { class: 'rep' }, h('span', {}, l), h('div', { class: 'rbar' }, h('i', { style: `left:${50 + Math.min(0, v) / 2}%;width:${Math.abs(v) / 2}%` })), h('b', {}, (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v))); return [h('div', { class: 'reps' }, bar('Community', r.community), bar('Law', r.law), bar('Company', r.company)), g.s.decisions.length ? h('ol', { class: 'dec' }, g.s.decisions.map((d) => h('li', {}, h('span', {}, d.t), d.text))) : h('p', { class: 'dim empty' }, 'Decisions that change something will be written here.')]; }
      const l = by(t === 'aktivno' ? 'active' : 'completed').sort((a, b) => Number(QUESTS[b]!.main) - Number(QUESTS[a]!.main));
      return l.length ? l.map(quest) : [h('p', { class: 'dim empty' }, t === 'aktivno' ? 'No active jobs. Read a notice board in any town, or ask people about work.' : 'Nothing completed yet.')];
    })], {});
  }

  /** Every region with its places and curiosities; what has not been found yet stays a count, not a name. */
  private exploration(): Node[] {
    const g = this.app.sim!, seen = new Set(g.s.player.discoveredPoIs), found = new Set(g.s.discoveries), list = [{ id: 'county', name: 'Ravenwash County', desc: 'Seven towns, one river and the roads between them.' }, ...REGIONS];
    const of = (x: number, z: number) => regionId(x, z) ?? 'county', all = POIS.length + LANDMARKS.length, have = POIS.filter((p) => seen.has(p.id)).length + LANDMARKS.filter((l) => found.has(l.id)).length;
    return [h('p', { class: 'dim' }, `Found so far: ${have} of ${all} places and curiosities. A place counts when you set foot in it, a curiosity when you have looked closer.`), ...list.map((r) => {
      const ps = POIS.filter((p) => of(p.x, p.z) === r.id), ls = LANDMARKS.filter((l) => of(l.x, l.z) === r.id), a = ps.filter((p) => seen.has(p.id)), b = ls.filter((l) => found.has(l.id)), been = r.id === 'county' || g.flag('region_' + r.id);
      return h('article', { class: 'jq region' }, h('div', { class: 'row sp' }, h('h3', {}, r.name), h('b', {}, `${a.length + b.length} / ${ps.length + ls.length}`)), h('p', { class: 'dim' }, been ? r.desc : 'You have not been there yet.'),
        h('ul', { class: 'obj' }, a.map((p) => h('li', { class: 'done' }, p.name)), b.map((l) => h('li', { class: 'done' }, l.name)), ps.length > a.length && h('li', {}, `${ps.length - a.length} more ${ps.length - a.length === 1 ? 'place' : 'places'} to visit`), ls.length > b.length && h('li', {}, `${ls.length - b.length} more ${ls.length - b.length === 1 ? 'curiosity' : 'curiosities'} to find`)));
    })];
  }

  /* ── Karta ── */
  map() { this.open('map', 'World Map', [mapBody(this.app, () => this.close('map'))], { cls: 'full', onClose: () => { this.app.onResizeMap = undefined; } }); this.top?.el.querySelector<HTMLElement>('.mapc')?.focus({ preventScroll: true }); }

  /* ── Trgovina, staja, karte ── */
  shop(id: string) {
    if (id === 'gunsmith' || SHOPS[id]?.kind === 'guns') { this.gunsmith(id); return; }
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
      L.append(h('ul', { class: 'items' }, Object.keys(d.sells).map((i) => { const it = ITEMS[i]; return i === 'ammo' ? line('b', i, 'ammo', AMMO.name, `In stock: ${st[i] ?? 0}. You have ${g.s.player.reserveAmmo}.`, g.eco.buyPrice(i, id), st[i] ?? 0, (n) => g.eco.buy(id, i, n)) : line('b', i, it!.icon, it!.name, `${it!.desc} In stock: ${st[i] ?? 0}.`, g.eco.buyPrice(i, id), st[i] ?? 0, (n) => g.eco.buy(id, i, n)); }),
        (d.weapons ?? []).map((w) => { const x = WEAPONS[w]!, own = g.s.player.weapons.includes(w); return line('b', w, 'carbine', x.name, own ? 'Owned.' : `${x.desc} Damage ${x.damage}, range ${x.range} m.`, g.eco.buyPrice(w, id), own ? 0 : 1, () => g.eco.buy(id, w, 1), true); })));
      const mine = [...new Set(g.s.player.inventory.map((i) => i.itemId))].filter((i) => g.eco.sellPrice(i) > 0);
      if (!d.buysGoods) R.append(h('p', { class: 'dim empty' }, "They don't buy goods here."));
      else if (!mine.length && g.s.player.reserveAmmo < AMMO.pack) R.append(h('p', { class: 'dim empty' }, 'You have nothing to sell.'));
      else R.append(h('ul', { class: 'items' }, mine.map((i) => line('s', i, ITEMS[i]!.icon, ITEMS[i]!.name, `You have ${g.count(i)}.`, g.eco.sellPrice(i), g.count(i), (n) => g.eco.sell(id, i, n))), g.s.player.reserveAmmo >= AMMO.pack && line('s', 'ammo', 'ammo', AMMO.name, `You have ${g.s.player.reserveAmmo}.`, g.eco.sellPrice('ammo'), Math.floor(g.s.player.reserveAmmo / AMMO.pack), (n) => g.eco.sell(id, 'ammo', n))));
      if (focus) { const e = this.top?.el.querySelector<HTMLButtonElement>(`[data-f="${focus}"]`); (e && !e.disabled ? e : this.top?.el.querySelector<HTMLElement>(`[data-f="${focus.replace(/[+-]$/, '')}"]`))?.focus(); }
    };
    draw();
    this.open('shop', d.name, [h('div', { class: 'row sp' }, h('p', { class: 'dim' }, `Served by ${NPC[d.keeper]?.name ?? g.actor(d.keeper)?.def?.name ?? 'a traveling peddler'}. Stock is refilled every morning.`), h('p', {}, 'You have ', purse)), msg, h('div', { class: 'cols' }, h('div', {}, h('h2', {}, 'For Sale'), L), h('div', {}, h('h2', {}, 'Your Goods'), R))], { cls: 'wide', onClose: () => this.app.autosave('shop') });
  }
  /** Weapons at the gunsmith: every number is compared with the weapon in hand. */
  gunsmith(id = 'gunsmith') {
    const g = this.app.sim!, d = SHOPS[id]!, msg = h('p', { class: 'why', role: 'status' }), L = h('div', { class: 'guns' }), A = h('div'), purse = h('b');
    const draw = (focus?: string) => {
      clear(L); clear(A); const p = g.s.player, cur = WEAPONS[p.activeWeaponId]!; purse.textContent = g.fmt(p.moneyCents);
      const say = (t: string, ok: boolean) => { msg.className = ok ? 'okmsg' : 'why'; msg.textContent = t; };
      const rows: [string, (w: typeof cur) => number, (n: number) => string, number, boolean][] = [['Damage', (w) => w.damage, String, 62, true], ['Range', (w) => w.range, (n) => n + ' m', 80, true], ['Capacity', (w) => w.cap, String, 10, true], ['Shots per second', (w) => 1 / w.cd, (n) => n.toFixed(1), 3, true], ['Accuracy', (w) => Math.round(100 - w.spread * 2000), (n) => n + ' %', 100, true], ['Reload', (w) => w.reload, (n) => n.toFixed(1) + ' s', 3.5, false]];
      for (const wid of Object.keys(WEAPONS)) {
        const w = WEAPONS[wid]!, own = p.weapons.includes(wid), on = p.activeWeaponId === wid, price = w.buy ? g.eco.buyPrice(wid, id) : 0; if (!own && !d.weapons!.includes(wid)) continue;
        L.append(h('article', { class: 'gcard' + (on ? ' on' : ''), data: { w: wid } }, h('div', { class: 'row sp' }, h('h3', {}, w.name), h('span', { class: 'tag' }, on ? 'Equipped' : own ? 'Owned' : g.fmt(price))), h('p', { class: 'dim' }, w.desc),
          h('table', {}, h('tbody', {}, rows.map(([l, val, fmt, max, up]) => { const a = val(w), b = val(cur), diff = a - b, good = up ? diff > 0 : diff < 0; return h('tr', {}, h('th', { scope: 'row' }, l), h('td', {}, h('div', { class: 'bar st' }, h('i', { style: `transform:scaleX(${Math.min(1, a / max)})` }))), h('td', {}, fmt(a)), h('td', { class: Math.abs(diff) < 1e-6 ? 'dim' : good ? 'up' : 'dn' }, on ? '' : Math.abs(diff) < 1e-6 ? 'same' : good ? 'better' : 'worse')); }))),
          on ? h('button', { disabled: true, data: { f: wid } }, 'Equipped') : own ? h('button', { data: { f: wid }, click: () => { g.combat.equip(wid); say(`${w.name} is now in hand.`, true); draw(wid); } }, 'Equip')
            : h('button', { class: 'pri', data: { f: wid }, disabled: p.moneyCents < price, click: () => { const r = g.eco.buy(id, wid, 1); say(r.ok ? `You bought the ${w.name}.` : r.why, r.ok); draw(wid); } }, p.moneyCents < price ? 'Insufficient Funds' : 'Buy Weapon')));
      }
      const st = g.eco.stock(id)['ammo'] ?? 0, buy = (n: number) => { const c = g.eco.buyPrice('ammo', id) * n, full = p.reserveAmmo + AMMO.pack * n > AMMO.max; return h('button', { data: { f: 'ammo' + n }, disabled: st < n || full || p.moneyCents < c, click: () => { const r = g.eco.buy(id, 'ammo', n); say(r.ok ? `Bought ${n * AMMO.pack} rounds.` : r.why, r.ok); draw('ammo' + n); } }, `${n * AMMO.pack} rounds for ${g.fmt(c)}`); };
      A.append(h('h2', {}, 'Ammunition'), h('p', { class: 'dim' }, `You carry ${p.reserveAmmo} of ${AMMO.max} rounds. In stock: ${st * AMMO.pack}.`), h('div', { class: 'row' }, buy(1), buy(3), buy(5)));
      if (focus) this.top?.el.querySelector<HTMLElement>(`[data-f="${focus}"]:not(:disabled)`)?.focus();
    };
    draw();
    this.open('shop', d.name, [h('div', { class: 'row sp' }, h('p', { class: 'dim' }, `Compared with your ${WEAPONS[g.s.player.activeWeaponId]!.name}. Weapons you own can be equipped here or in the inventory.`), h('p', {}, 'You have ', purse)), msg, L, A], { cls: 'wide', onClose: () => this.app.autosave('shop') });
  }
  lodging(id: string) {
    const g = this.app.sim!, d = INNS[id]!, msg = h('p', { class: 'why', role: 'status' }), box = h('div', { class: 'tabbody' }); let pick: SleepChoice = 'morning';
    const draw = (focus?: string) => {
      clear(box); const p = g.s.player, stay = g.lodge.stay(id), danger = g.lodge.danger();
      if (danger) box.append(h('p', { class: 'why' }, danger));
      if (stay) {
        const r = d.rooms.find((q) => q.id === stay.room)!, near = g.lodge.nearBed(id), v = g.lodge.preview(id, pick), left = Math.max(1, Math.round((stay.until - g.minutes()) / 60)), pt = (l: string, t: string) => h('div', {}, h('dt', {}, l), h('dd', {}, t));
        const o = (c: SleepChoice, l: string) => h('button', { 'aria-pressed': String(pick === c), data: { f: 'o' + c }, click: () => { pick = c; draw('o' + c); } }, l);
        box.append(h('h2', {}, r.name), h('p', {}, `Paid for another ${left} h. ${near ? 'The bed is made up.' : 'Your room is waiting. Walk over to the bed to sleep.'}`), h('div', { class: 'row' }, o('morning', 'Sleep Until Morning'), o(6, 'Rest for 6 Hours'), o(8, 'Rest for 8 Hours'), o(12, 'Rest for 12 Hours')),
          h('dl', { class: 'prev' }, pt('Current Time', v.now), pt('Wake Up At', v.wake), pt('Estimated Recovery', `Rest +${v.rest}, health +${v.hp}, full stamina`)),
          h('div', { class: 'row' }, h('button', { class: 'pri', data: { f: 'sleep' }, disabled: !near || !!danger, click: () => { const q = g.lodge.sleep(id, pick); if (q.ok) this.close('lodging'); else msg.textContent = q.why; } }, near ? 'Go to Sleep' : 'Not at Your Bed'), !near && h('button', { click: () => { const b = g.lodge.bed(id); if (b) { g.setWaypoint(b[0], b[1]); this.close('lodging'); g.toast('Your room is marked on the minimap.', 'info'); } } }, 'Show My Room')));
      } else box.append(h('p', { class: 'dim' }, `A room is yours for 24 hours. Current Time ${g.clock()}.`), h('ul', { class: 'items' }, d.rooms.map((r) => { const s = g.lodge.status(id, r), poor = p.moneyCents < r.priceCents; return h('li', { class: 'item' }, icon('bed'), h('div', {}, h('b', {}, r.name), h('p', { class: 'dim' }, `${r.tier === 'better' ? 'A wide bed and a quiet corner. Rest +14 per hour.' : 'A clean bed and a lamp. Rest +11 per hour.'}`)), h('span', { class: 'qty' }, h('small', { class: 'dim' }, 'Room Price '), g.fmt(r.priceCents)), h('button', { class: 'pri buy', data: { f: r.id }, disabled: s === 'occupied' || poor || !!danger, click: () => { const q = g.lodge.rent(id, r.id); msg.className = q.ok ? 'okmsg' : 'why'; msg.textContent = q.ok ? 'The key is yours.' : q.why; draw('sleep'); } }, s === 'occupied' ? 'Room Unavailable' : poor ? 'Not Enough Money' : 'Rent a Room')); })), h('p', { class: 'dim' }, `${d.rooms.filter((r) => g.lodge.status(id, r) === 'available').length} of ${d.rooms.length}: Room Available`));
      if (focus) this.top?.el.querySelector<HTMLElement>(`[data-f="${focus}"]:not(:disabled)`)?.focus();
    };
    draw();
    this.open('lodging', d.name, [h('div', { class: 'row sp' }, h('p', { class: 'dim' }, `Rest: ${levelName(g.s.player.rest)}`), h('p', {}, 'You have ', h('b', {}, g.fmt(g.s.player.moneyCents)))), msg, box], { onClose: () => this.app.autosave('rent') });
  }
  meals(id: string) {
    const g = this.app.sim!, d = INNS[id]!, msg = h('p', { class: 'why', role: 'status' }), box = h('div'), head = h('p');
    const draw = (focus?: string) => {
      clear(box); const p = g.s.player; head.textContent = `You have ${g.fmt(p.moneyCents)}. Nourishment ${Math.round(p.nourishment)} / 100 (${levelName(p.nourishment).toLowerCase()}).`;
      const run = (r: Tx, ok: string, f: string) => { msg.className = r.ok ? 'okmsg' : 'why'; msg.textContent = r.ok ? ok : r.why; draw(f); };
      box.append(h('ul', { class: 'items' }, g.well.menu(d.meals).map((m) => h('li', { class: 'item' }, icon(m.id === 'coffee' ? 'mug' : 'obrok'), h('div', {}, h('b', {}, m.name), h('p', { class: 'dim' }, `${m.desc} Nourishment +${m.nourish}${m.rest ? `, rest +${m.rest}` : ''}${m.hp ? `, health +${m.hp}` : ''}${m.bonus ? `, better stamina for ${m.bonus / 60} h` : ''}.`)), h('span', { class: 'qty' }, g.fmt(m.priceCents)),
        h('div', { class: 'row' }, h('button', { class: 'pri', data: { f: m.id }, disabled: p.moneyCents < m.priceCents, click: () => run(g.well.eatHere(m.id), `You ate: ${m.name}.`, m.id) }, p.moneyCents < m.priceCents ? 'Not Enough Money' : 'Eat Here'), m.item && h('button', { data: { f: m.id + 'c' }, disabled: p.moneyCents < m.priceCents, click: () => run(g.well.buyToCarry(m.id), `Packed for the road: ${m.name}.`, m.id + 'c') }, 'Buy to Carry'))))));
      if (focus) this.top?.el.querySelector<HTMLElement>(`[data-f="${focus}"]:not(:disabled)`)?.focus();
    };
    draw();
    this.open('meals', `Order a Meal: ${d.name}`, [head, msg, box], { onClose: () => this.app.autosave('meal') });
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
    this.open('downed', 'Downed', [h('p', {}, 'Your legs gave out before your will did. Someone will find you, or you can go back to the moment before the fight.'), h('div', { class: 'stackb' }, h('button', { class: 'pri', autofocus: true, click: () => void a.loadCheckpoint() }, 'Load Checkpoint'), h('button', { click: () => { this.close('downed'); g.rescue(); a.input.reset(); } }, 'Wake Up at the Clinic'), h('p', { class: 'dim' }, 'The nearest clinic charges $8 if you have it. Your quests continue.'))], { cls: 'small danger', closable: false });
  }
  /** Closing scene of the Frontier Accord. The county stays open afterwards. */
  frontierEnding(id: ExpansionEndingId) {
    const g = this.app.sim!, e = EXPANSION_ENDINGS[id], x = g.s.expansion;
    this.open('ending', e.title, [h('div', { class: 'epi' }, e.scene.map((t, i) => h('p', { class: 'lead', style: `animation-delay:${i * 1.1}s` }, t))), h('h2', {}, 'What Changed in the County'), h('ul', { class: 'obj' }, [...e.changes, { markets: 'Shared stalls opened in Copper Bend, Willow Crossing and Juniper Reach.', records: 'Public reading desks opened in Last Ember and Rivermark Landing.', roads: 'Lamps, water and benches appeared along the county roads.' }[x.support || 'markets'], x.archive === 'mercy' ? 'Mercy Station keeps the permitted records.' : 'Every town keeps a copy of the permitted records.'].map((t) => h('li', {}, t))), h('h2', {}, 'How It Came to This'), ...this.story().slice(0, 1), h('p', { class: 'dim' }, `Regional records: ${x.evidenceIds.length} of 7. Community ${g.s.reputation.community}, Law ${g.s.reputation.law}, Company ${g.s.reputation.company}.`)], { cls: 'paper', closable: false, foot: [h('button', { class: 'pri', autofocus: true, click: () => { this.close('ending'); this.app.autosave('ending'); } }, 'Keep Exploring Ravenwash County'), h('button', { click: () => void this.app.toMenu(true) }, 'Main Menu')] });
  }
  ending(id: EndingId) {
    const g = this.app.sim!, e = ENDINGS[id], c = g.s.campaign;
    const facts = [`Evidence collected: ${c.evidenceIds.length} of 6`, c.protectedWitness ? 'Lottie reached the end under protection.' : 'Lottie spoke without the protection she asked for.', { arrest: 'Vane and Rusk were arrested.', exposed: 'Vane was exposed before the people.', revenge: 'Vane was defeated in a personal reckoning.', none: '' }[c.confrontationOutcome], `Community ${g.s.reputation.community}, Law ${g.s.reputation.law}, Company ${g.s.reputation.company}`, e.world].filter(Boolean);
    this.open('ending', e.title, [h('div', { class: 'epi' }, e.scene.map((t, i) => h('p', { class: 'lead', style: `animation-delay:${i * 1.1}s` }, t))), h('h2', {}, 'What Came of It'), h('ul', { class: 'obj' }, facts.map((t) => h('li', {}, t))), h('details', {}, h('summary', { tabindex: '0' }, 'All Decisions'), h('ol', { class: 'dec' }, g.s.decisions.map((d) => h('li', {}, h('span', {}, d.t), d.text))))], { cls: 'paper', closable: false, foot: [h('button', { class: 'pri', autofocus: true, click: () => { this.close('ending'); this.app.autosave('ending'); } }, 'Keep Exploring the Valley'), h('button', { click: () => void this.app.toMenu(true) }, 'Main Menu')] });
  }

  /* ── Razgovor ── */
  private talk: HTMLElement | null = null; private talkKey = '';
  private tail: HTMLElement | null = null;
  dialogue() {
    const g = this.app.sim, d = g?.dialogue, sp = this.app.speech, now = sp.current, st = this.app.settings, look = ` sub-${st.subSize}` + (st.subBack ? '' : ' bare');
    // The last answer may still be heard while Elias walks away
    const last = !d && now && st.subtitles ? now.text : ''; if (last !== (this.tail?.dataset['t'] ?? '')) { this.tail?.remove(); this.tail = null; if (last) { this.tail = h('p', { class: 'tail' + look, role: 'status', data: { t: last } }, h('b', {}, (now!.id === 'elias' ? 'Elias Reed' : g?.actor(now!.id)?.name ?? '') + ' '), last); this.root.append(this.tail); } }
    if (!g || !d) { this.talk?.remove(); this.talk = null; this.talkKey = ''; return; }
    if (now?.id === 'elias') { // his answer comes first, then the other person goes on
      const key = 'elias|' + now.text; if (key === this.talkKey && this.talk) return; this.talkKey = key; this.talk?.remove();
      this.talk = h('section', { class: 'talk me' + look, role: 'dialog', 'aria-label': 'Elias Reed' }, h('h2', {}, 'Elias Reed'), st.subtitles && h('p', { class: 'line' }, now.text), h('button', { class: 'skip', click: () => sp.skip() }, 'Continue ', kbd(keyName(st.keys.interact))));
      this.root.append(this.talk); this.talk.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); return;
    }
    const cs = g.choices(), text = g.dialogueText(), voiced = !!now, hide = !st.subtitles && voiced && sp.covered, key = (voiced ? 'v' : '') + (hide ? 'h' : '') + d.id + '|' + text + '|' + cs.map((c) => (typeof c.c.t === 'string' ? c.c.t : '') + (c.why ?? '')).join('|');
    if (key === this.talkKey && this.talk) return;
    this.talkKey = key; this.talk?.remove();
    const who = NPC[d.node.who]?.name ?? d.node.who, note = !d.actor;
    this.talk = h('section', { class: 'talk' + (note ? ' note' : '') + look, role: 'dialog', 'aria-label': who }, h('h2', {}, who), !hide && h('p', { class: 'line' }, text), h('ol', { class: cs.length > 5 ? 'many' : '' }, cs.map((c, i) => h('li', { class: c.c.chip ? 'chip' : '' }, h('button', { disabled: !!c.why, click: () => this.pick(i) }, h('b', {}, String(i + 1)), h('span', {}, c.c.t, c.why && h('small', {}, c.why)))))), voiced && h('button', { class: 'skip', click: () => sp.skip() }, 'Skip voice ', kbd(keyName(st.keys.interact))));
    this.root.append(this.talk); this.talk.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  pick(i: number) { const g = this.app.sim; if (!g?.dialogue) return; const sp = this.app.speech; if (sp.current?.id === 'elias') { sp.skip(); return; } const c = g.choices()[i]; if (!c || c.why) return; sp.answer(c.c.say ?? c.c.t, () => g.s.player.position, !!c.c.say); g.choose(i); if (g.dialogue === null) sp.close(); this.app.audio.play('talk'); this.dialogue(); }
  fade(text: string) { const e = h('div', { class: 'fade', role: 'status' }, h('p', {}, text)); this.root.append(e); setTimeout(() => e.remove(), 2300); }
}
