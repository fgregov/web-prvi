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
const SLOT_NAMES: Record<SlotId, string> = { auto: 'Automatsko spremanje', slot1: 'Mjesto 1', slot2: 'Mjesto 2', slot3: 'Mjesto 3' };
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
        h('header', {}, h('h1', {}, title), closable && h('button', { class: 'x', 'aria-label': 'Zatvori', click: () => this.close(id) }, 'Zatvori ', kbd('Esc'))),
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
    this.open('confirm', title, [h('p', {}, text)], { cls: 'small', foot: [h('button', { class: 'pri', click: () => { this.close('confirm'); act(); } }, yes), h('button', { autofocus: true, click: () => this.close('confirm') }, 'Odustani')] });
    this.top!.el.querySelector<HTMLElement>('footer [data-af]')?.focus();
  }

  /* ── Glavni izbornik ── */
  menu(hasSave: boolean): HTMLElement {
    const a = this.app;
    return h('main', { class: 'menu' },
      h('div', { class: 'title' }, h('p', { class: 'over' }, 'Dolina vranaca'), h('h1', {}, 'Prah i prisega'), h('p', {}, 'Tvoja sestra je nestala. Dug koji traži pripada polovici doline.')),
      h('nav', { 'aria-label': 'Glavni izbornik' },
        hasSave && h('button', { class: 'pri', click: () => void a.continueGame() }, 'Nastavi'),
        h('button', { class: hasSave ? '' : 'pri', click: () => (hasSave ? this.confirm('Nova igra', 'Nova igra prebrisat će automatsko spremanje. Ručna mjesta ostaju netaknuta.', 'Započni ispočetka', () => a.newGame()) : a.newGame()) }, 'Nova igra'),
        h('button', { click: () => void this.saves('load') }, 'Učitaj igru'), h('button', { click: () => this.settings() }, 'Postavke'), h('button', { click: () => this.controls() }, 'Kontrole')),
      h('p', { class: 'notice' }, 'Priča se bavi prisilnim radom, iskorištavanjem i nasiljem. Prikaz je bez grafičkih scena. Radnja, mjesta i likovi su izmišljeni.'));
  }
  intro(done: () => void) {
    const el = this.open('intro', 'Dug', [h('p', { class: 'lead' }, '„U ovoj dolini dug može trajati duže od života. Neki ga ljudi, čini se, nasljeđuju kao ime.”'), h('p', {}, 'Ti si Elias Reed, nekadašnji kurir. Sestra Eleanor istraživala je knjige kompanije Gray Lantern i prestala se javljati. Zadnja poruka stigla je u praznoj kuverti za sjeme:'), h('blockquote', {}, '„Ako ne dođem do zvona, potraži Miriam. Knjiga ne laže, ljudi lažu.”')], { cls: 'paper small', closable: true, onClose: done, foot: [h('button', { class: 'pri', autofocus: true, click: () => this.close('intro') }, 'Kreni prema Last Emberu')] }).el;
    el.querySelector<HTMLElement>('footer button')?.focus();
  }
  pause() {
    const a = this.app, why = a.saveBlock(), g = a.sim!;
    this.open('pause', 'Pauza', [h('div', { class: 'stackb' },
      h('button', { class: 'pri', autofocus: true, click: () => this.close('pause') }, 'Nastavi'),
      h('button', { disabled: !!why, click: () => void this.saves('save') }, 'Spremi igru'), why && h('p', { class: 'why' }, why),
      h('button', { click: () => void this.saves('load') }, 'Učitaj igru'), h('button', { click: () => this.settings() }, 'Postavke'), h('button', { click: () => this.controls() }, 'Kontrole'),
      h('button', { click: () => { a.toggleTutorial(); this.pause(); } }, a.settings.tutorial ? 'Isključi vodič' : 'Ponovno pokreni vodič'),
      h('button', { disabled: g.inCombat(), click: () => { g.unstuck(); this.close('pause'); g.toast('Vraćen si na najbliži put.', 'info'); } }, 'Zapeo sam: vrati me na put'),
      h('button', { click: () => (a.unsaved() && why ? this.confirm('Glavni izbornik', 'Trenutačno nije moguće spremiti. Napredak od zadnjeg spremanja bit će izgubljen.', 'Izađi bez spremanja', () => void a.toMenu(false)) : a.unsaved() ? this.confirm('Glavni izbornik', 'Igra će se automatski spremiti prije izlaska.', 'Spremi i izađi', () => void a.toMenu(true)) : void a.toMenu(false)) }, 'Glavni izbornik'))], { cls: 'small' });
  }

  /* ── Spremanja ── */
  async saves(mode: 'save' | 'load') {
    const a = this.app, list = h('div', { class: 'slots' }), msg = h('p', { class: 'why', role: 'status' });
    const say = (t: string, ok = false) => { msg.textContent = t; msg.className = ok ? 'okmsg' : 'why'; };
    const render = async () => {
      let sums: (SaveSummary | undefined)[] = [];
      try { sums = await a.saves.summaries(); } catch { say('Pohrana u pregledniku nije dostupna.'); }
      clear(list);
      SLOTS.forEach((id, i) => {
        const s = sums[i];
        const load = () => { const go = () => void a.loadSlot(id); if (a.unsaved()) this.confirm('Učitaj igru', 'Napredak od zadnjeg spremanja bit će izgubljen.', 'Učitaj', go); else go(); };
        const save = () => { const go = () => void a.saveTo(id).then(async (e) => { await render(); say(e ?? 'Spremljeno.', !e); }); if (s) this.confirm('Prebrisati spremanje?', `${SLOT_NAMES[id]} već sadrži spremljenu igru.`, 'Prebriši', go); else go(); };
        list.append(h('article', { class: 'slot', data: { slot: id } },
          h('div', {}, h('h3', {}, SLOT_NAMES[id]), !s ? h('p', { class: 'dim' }, 'Prazno') : s.ok ? h('p', {}, `${s.place} · Dan ${s.day}, ${s.time} · ${s.progress} · ${s.money}`) : h('p', { class: 'why' }, 'Oštećeno: ' + (s.error ?? '')), s?.ok && h('p', { class: 'dim' }, new Date(s.updatedAt).toLocaleString('hr-HR'))),
          h('div', { class: 'row' }, mode === 'save' && id !== 'auto' && h('button', { class: 'pri', click: save }, 'Spremi ovdje'), mode === 'load' && s?.ok && h('button', { class: 'pri', click: load }, 'Učitaj'),
            s?.ok && h('button', { click: () => void this.exportSlot(id) }, 'Izvoz'), id !== 'auto' && s && h('button', { click: () => this.confirm('Obrisati spremanje?', SLOT_NAMES[id] + ' bit će trajno obrisano.', 'Obriši', () => void a.saves.del(id).then(render)) }, 'Obriši'))));
      });
    };
    this.open('saves', mode === 'save' ? 'Spremi igru' : 'Učitaj igru', [msg, list, a.saves.repo.kind === 'memorija' ? h('p', { class: 'why' }, 'Ovdje nije dopuštena trajna pohrana. Spremanja nestaju kad zatvoriš stranicu, zato ih izvezi.') : h('p', { class: 'dim' }, `Spremanja ostaju u ovom pregledniku (${a.saves.repo.kind}). Izvezi ih ako želiš kopiju.`)], { foot: [h('button', { click: () => this.importSave() }, 'Uvezi spremanje')] });
    await render();
    if (this.top?.id === 'saves') this.focusIn(this.top.el);
    a.refreshSaves = render;
  }
  private async exportSlot(id: SlotId) {
    const s = await this.app.saves.load(id).catch(() => undefined); if (!s) return;
    const text = JSON.stringify(s), ta = h('textarea', { rows: '7', readonly: true, 'aria-label': 'Spremljena igra kao tekst', value: text }), msg = h('p', { class: 'okmsg', role: 'status' });
    const copy = () => { ta.select(); const ok = () => (msg.textContent = 'Kopirano.'); try { void navigator.clipboard.writeText(text).then(ok, () => { document.execCommand('copy'); ok(); }); } catch { document.execCommand('copy'); ok(); } };
    const dl = () => { try { const u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), l = h('a', { href: u, download: `prah-i-prisega-${id}.json` }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); msg.textContent = 'Preuzimanje je pokrenuto. Ako se datoteka ne pojavi, kopiraj tekst.'; } catch { msg.textContent = 'Preuzimanje nije dostupno. Kopiraj tekst.'; } };
    this.open('export', 'Izvoz spremanja', [h('p', {}, 'Preuzmi datoteku ili kopiraj tekst i spremi ga gdje želiš.'), ta, msg], { foot: [h('button', { class: 'pri', click: dl }, 'Preuzmi datoteku'), h('button', { click: copy }, 'Kopiraj tekst')] });
  }
  private importSave() {
    const ta = h('textarea', { rows: '6', 'aria-label': 'Zalijepi spremljenu igru', placeholder: 'Zalijepi izvezeni tekst…' }), msg = h('p', { class: 'why', role: 'status' });
    const file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Odaberi datoteku', on: { change: () => { const f = file.files?.[0]; if (!f) return; if (f.size > 1_000_000) { msg.textContent = 'Datoteka je prevelika (najviše 1 MB).'; return; } void f.text().then((t) => { ta.value = t; }); } } });
    const slot = h('select', { 'aria-label': 'Odredišno mjesto' }, SLOTS.filter((s) => s !== 'auto').map((s) => h('option', { value: s }, SLOT_NAMES[s])));
    const go = async () => {
      let st; try { st = parseSave(ta.value.trim()); } catch (e) { msg.textContent = 'Uvoz nije uspio: ' + (e instanceof Error ? e.message : 'nepoznata pogreška') + ' Postojeća spremanja nisu promijenjena.'; return; }
      const id = slot.value as SlotId, write = async () => { try { await this.app.saves.repo.put(id, serialize(this.app.stripSave(st), id, st.createdAt, st.updatedAt)); this.close('import'); await this.app.refreshSaves?.(); } catch { msg.textContent = 'Spremanje nije uspjelo.'; } };
      if (await this.app.saves.repo.get(id).catch(() => undefined)) this.confirm('Prebrisati spremanje?', `${SLOT_NAMES[id]} već sadrži spremljenu igru.`, 'Prebriši', () => void write()); else await write();
    };
    this.open('import', 'Uvoz spremanja', [h('p', {}, 'Odaberi datoteku ili zalijepi tekst. Sadržaj se provjerava prije zapisivanja.'), file, ta, h('label', { class: 'field' }, 'Spremi u ', slot), msg], { foot: [h('button', { class: 'pri', click: () => void go() }, 'Provjeri i uvezi')] });
  }

  /* ── Postavke i kontrole ── */
  settings() {
    const a = this.app, s = a.settings, ch = () => a.applySettings();
    const range = (l: string, k: 'master' | 'effects' | 'ambient' | 'sens', lo: number, hi: number) => { const out = h('output', {}, Math.round(s[k] * 100) + ' %'); return h('label', { class: 'field' }, l, h('input', { type: 'range', min: lo, max: hi, step: 0.05, value: s[k], on: { input: (e) => { s[k] = Number((e.target as HTMLInputElement).value); out.textContent = Math.round(s[k] * 100) + ' %'; ch(); } } }), out); };
    const chk = (l: string, k: 'mute' | 'invertY' | 'aimToggle' | 'pointerLock' | 'captions' | 'reduceFx', sub = '') => h('label', { class: 'field chk' }, h('input', { type: 'checkbox', checked: s[k], on: { change: (e) => { s[k] = (e.target as HTMLInputElement).checked; ch(); } } }), h('span', {}, l, sub && h('small', {}, sub)));
    const sel = <T extends string>(l: string, v: T, os: [T, string][], set: (v: T) => void) => h('label', { class: 'field' }, l, h('select', { on: { change: (e) => { set((e.target as HTMLSelectElement).value as T); ch(); } } }, os.map(([k, n]) => h('option', { value: k, selected: k === v }, n))));
    this.open('settings', 'Postavke', [h('div', { class: 'cols' },
      h('div', {}, h('h2', {}, 'Slika'), sel('Kvaliteta', s.quality, [['low', 'Niska'], ['medium', 'Srednja'], ['high', 'Visoka']], (v) => (s.quality = v)), h('p', { class: 'dim' }, 'Mijenja sjene, vidljivost, travu, čestice i razlučivost.'), sel('Veličina teksta', s.textSize, [['m', 'Uobičajena'], ['l', 'Velika'], ['xl', 'Vrlo velika']], (v) => (s.textSize = v)), chk('Titlovi zvukova', 'captions', 'Opisuje važne zvukove tekstom.'), chk('Manje podrhtavanja i bljeskova', 'reduceFx'),
        h('h2', {}, 'Zvuk'), range('Glasnoća', 'master', 0, 1), range('Efekti', 'effects', 0, 1), range('Ambijent', 'ambient', 0, 1), chk('Utišaj sve', 'mute')),
      h('div', {}, h('h2', {}, 'Upravljanje'), range('Osjetljivost miša', 'sens', 0.2, 3), chk('Obrni okomitu os', 'invertY'), chk('Nišanjenje jednim pritiskom', 'aimToggle', 'Isključeno: drži desni gumb ili tipku.'), chk('Zaključaj pokazivač pri igri', 'pointerLock', 'Isključeno: kameru okrećeš povlačenjem miša.'), h('button', { click: () => this.controls() }, 'Promijeni tipke')))], { cls: 'wide' });
  }
  controls() {
    const a = this.app, box = h('div', { class: 'keys' });
    const draw = () => { clear(box); for (const x of ACTIONS) { const b: HTMLButtonElement = h('button', { 'aria-label': `${x.label}: ${keyName(a.settings.keys[x.id])}. Promijeni.`, click: () => { b.textContent = 'Pritisni tipku…'; this.capture = (code) => { this.capture = null; if (code !== 'Escape') { rebind(a.settings, x.id as Action, code); a.applySettings(); } draw(); (box.querySelector<HTMLElement>(`[data-a="${x.id}"]`))?.focus(); }; }, data: { a: x.id } }, keyName(a.settings.keys[x.id])); box.append(h('div', { class: 'krow' }, h('span', {}, x.label), b)); } };
    draw();
    this.open('controls', 'Kontrole', [h('p', {}, 'Miš okreće kameru. Klik na prizor zaključava pokazivač, a bez zaključavanja kameru okrećeš povlačenjem. Desni gumb nišani, lijevi puca. Strelice rade isto što i tipke za kretanje. Esc otvara pauzu.'), box], { cls: 'wide', foot: [h('button', { click: () => { a.settings.keys = defaultKeys(); a.applySettings(); draw(); } }, 'Vrati zadane tipke')] });
  }

  /* ── Inventar ── */
  inventory() {
    const g = this.app.sim!, msg = h('p', { class: 'why', role: 'status' });
    const redo = () => { const f = (document.activeElement as HTMLElement | null)?.dataset['k']; this.inventory(); if (f) this.top?.el.querySelector<HTMLElement>(`[data-k="${f}"]`)?.focus(); };
    const act = (r: Tx) => { if (r.ok) redo(); else msg.textContent = r.why; };
    const row = (ic: string, name: string, qty: string, desc: string, btn?: Node | false) => h('li', { class: 'item' }, icon(ic), h('div', {}, h('b', {}, name), h('p', { class: 'dim' }, desc)), h('span', { class: 'qty' }, qty), btn);
    const cat = (c: ItemCat) => { const l = g.s.player.inventory.filter((i) => ITEMS[i.itemId]!.cat === c); return l.length ? h('ul', { class: 'items' }, l.map((i) => { const d = ITEMS[i.itemId]!; return row(d.icon, d.name, '×' + i.quantity, d.desc, d.use && h('button', { data: { k: d.id }, click: () => act(g.eco.use(d.id)) }, d.use === 'coat' ? (g.s.player.coat === d.look ? 'Skini' : 'Odjeni') : d.use === 'hat' ? (g.s.player.hat === d.look ? 'Skini' : 'Stavi') : 'Upotrijebi')); })) : h('p', { class: 'dim empty' }, c === 'potrosno' ? 'Nemaš potrošnih predmeta. Kupiti ih možeš u trgovini ili ambulanti.' : 'Nemaš robe za prodaju.'); };
    const k = this.app.settings.keys;
    this.open('inventory', 'Inventar', [msg, this.tabs('inventory', [['oruzje', 'Oružje'], ['potrosno', 'Potrošno'], ['roba', 'Roba'], ['dokazi', 'Dokazi']], (t) => {
      if (t === 'dokazi') return this.evidence();
      if (t === 'roba') { const qi = Object.entries(QUEST_ITEMS).filter(([f]) => g.flag(f)); return [cat('roba'), qi.length > 0 && h('h2', {}, 'Povjereno na dostavu'), qi.length > 0 && h('ul', { class: 'items' }, qi.map(([, [n, d]]) => row('book', n, '', d)))]; }
      if (t !== 'oruzje') return [cat(t as ItemCat)];
      return [h('ul', { class: 'items' }, g.s.player.weapons.map((id, i) => { const w = WEAPONS[id]!, on = g.s.player.activeWeaponId === id; return row(w.long ? 'carbine' : 'gun', w.name, `${g.s.player.weaponStates[id]!.currentAmmo}/${w.cap}`, `${w.desc} Šteta ${w.damage}, domet ${w.range} m. Tipka ${keyName(k[('slot' + (i + 1)) as Action])}.`, h('button', { disabled: on, data: { k: id }, click: () => { g.combat.equip(id); redo(); } }, on ? 'U ruci' : 'Uzmi')); }), row('ammo', 'Municija', '×' + g.s.player.reserveAmmo, `Zajednička zaliha, najviše ${AMMO.max}.`))];
    }), h('p', { class: 'quick' }, 'Brzi pristup: ', kbd(keyName(k.bandage)), ` zavoj (${g.count('bandage')}) `, kbd(keyName(k.meal)), ` obrok (${g.count('meal')}) `, kbd(keyName(k.tonic)), ` tonik (${g.count('tonic')})`), h('p', { class: 'dim' }, `${g.fmt(g.s.player.moneyCents)} · ${g.s.player.inventory.length}/24 mjesta`)], {});
  }
  private evidence(): Node[] {
    const g = this.app.sim!, e = g.s.campaign.evidenceIds;
    return [h('p', { class: 'dim' }, `Prikupljeno ${e.length} od 6.`), ...[...e].sort().map((id) => h('article', { class: 'ev' }, h('h3', {}, EVIDENCE[id]!.name), h('p', {}, EVIDENCE[id]!.text))), ...(e.length ? [] : [h('p', { class: 'dim empty' }, 'Dokazi će se pojaviti ovdje čim ih pronađeš.')])];
  }

  /* ── Dnevnik ── */
  journal() {
    const g = this.app.sim!;
    const quest = (id: string) => { const q = g.s.quests[id]!, d = QUESTS[id]!, s = g.quests.stage(q), tr = g.s.trackedQuest === id;
      return h('article', { class: 'jq' + (d.main ? ' main' : '') }, h('div', { class: 'row sp' }, h('h3', {}, d.title), q.status === 'active' && h('button', { 'aria-pressed': String(tr), click: () => { g.s.trackedQuest = tr ? '' : id; this.journal(); } }, tr ? 'Prestani pratiti' : 'Prati')), h('p', {}, d.desc), q.status === 'active' && s && h('p', { class: 'dim' }, s.text), q.status === 'active' && s && h('ul', { class: 'obj' }, s.objectives.map((o) => h('li', { class: g.quests.isDone(q, o) ? 'done' : '' }, (o.optional ? 'Po želji: ' : '') + o.desc, (o.n ?? 1) > 1 ? ` (${q.objectiveProgress[o.id] ?? 0}/${o.n})` : ''))), h('p', { class: 'dim' }, 'Nagrada: ' + g.fmt(d.reward.money) + (d.reward.text ? ', ' + d.reward.text : ''))); };
    const by = (st: string) => Object.keys(QUESTS).filter((i) => g.s.quests[i]?.status === st);
    this.open('journal', 'Dnevnik', [this.tabs('journal', [['aktivno', 'Aktivno'], ['dovrseno', 'Dovršeno'], ['odluke', 'Povijest odluka'], ['dokazi', 'Dokazi']], (t) => {
      if (t === 'dokazi') return this.evidence();
      if (t === 'odluke') { const r = g.s.reputation, bar = (l: string, v: number) => h('div', { class: 'rep' }, h('span', {}, l), h('div', { class: 'rbar' }, h('i', { style: `left:${50 + Math.min(0, v) / 2}%;width:${Math.abs(v) / 2}%` })), h('b', {}, (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v))); return [h('div', { class: 'reps' }, bar('Zajednica', r.community), bar('Zakon', r.law), bar('Kompanija', r.company)), g.s.decisions.length ? h('ol', { class: 'dec' }, g.s.decisions.map((d) => h('li', {}, h('span', {}, d.t), d.text))) : h('p', { class: 'dim empty' }, 'Odluke koje nešto mijenjaju bit će zapisane ovdje.')]; }
      const l = by(t === 'aktivno' ? 'active' : 'completed').sort((a, b) => Number(QUESTS[b]!.main) - Number(QUESTS[a]!.main));
      return l.length ? l.map(quest) : [h('p', { class: 'dim empty' }, t === 'aktivno' ? 'Nema aktivnih poslova. Pogledaj oglasnu ploču u Last Emberu.' : 'Još ništa nije dovršeno.')];
    })], {});
  }

  /* ── Karta ── */
  map() {
    const g = this.app.sim!, p = g.s.player.position, cv = h('canvas', { class: 'mapc', tabindex: '0', 'aria-label': 'Karta doline. Strelice pomiču, plus i minus mijenjaju mjerilo, Enter postavlja odredište.' });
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
    const mark = (x: number, z: number) => { const w = g.s.waypoint; if (w && Math.hypot(w.x - x, w.z - z) < 14 / v.ppm) g.s.waypoint = null; else g.s.waypoint = { x: Math.max(-765, Math.min(765, x)), z: Math.max(-765, Math.min(765, z)) }; info.className = 'okmsg'; info.textContent = g.s.waypoint ? 'Odredište je postavljeno.' : 'Odredište je uklonjeno.'; draw(); };
    let dn: [number, number, number, number] | undefined, moved = false;
    cv.addEventListener('pointerdown', (e) => { dn = [e.clientX, e.clientY, v.cx, v.cz]; moved = false; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!dn) return; const dx = e.clientX - dn[0], dy = e.clientY - dn[1]; if (Math.hypot(dx, dy) > 5) moved = true; if (moved) { v.cx = dn[2] - dx / v.ppm; v.cz = dn[3] - dy / v.ppm; clampV(); } });
    cv.addEventListener('pointerup', (e) => { if (dn && !moved) { const r = cv.getBoundingClientRect(); mark(v.cx + (e.clientX - r.left - r.width / 2) / v.ppm, v.cz + (e.clientY - r.top - r.height / 2) / v.ppm); } dn = undefined; });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.18 : 0.85); }, { passive: false });
    cv.addEventListener('keydown', (e) => { const s = 40 / v.ppm, m: Record<string, () => void> = { ArrowLeft: () => (v.cx -= s), ArrowRight: () => (v.cx += s), ArrowUp: () => (v.cz -= s), ArrowDown: () => (v.cz += s), '+': () => (v.ppm *= 1.2), '=': () => (v.ppm *= 1.2), '-': () => (v.ppm *= 0.83), Enter: () => mark(v.cx, v.cz) }; const q = m[e.key]; if (q) { e.preventDefault(); e.stopPropagation(); q(); clampV(); } });
    const chk = (k: keyof Filters, l: string, sym: string) => h('label', { class: 'leg' }, h('input', { type: 'checkbox', checked: f[k], on: { change: (e) => { f[k] = (e.target as HTMLInputElement).checked; draw(); } } }), h('i', { class: 'sym ' + sym }), l);
    const block = g.canFastTravel();
    const travel = h('div', { class: 'travel' }, h('h2', {}, 'Brzo putovanje'), block ? h('p', { class: 'why' }, block) : h('p', { class: 'dim' }, 'Dostupno između otkrivenih mjesta. Vrijeme prolazi.'), POIS.filter((q) => g.s.player.discoveredPoIs.includes(q.id)).map((q) => h('button', { disabled: !!block, title: q.desc, click: () => { const w = g.fastTravel(q.id); if (w) { info.className = 'why'; info.textContent = w; } else this.close('map'); } }, q.name)));
    this.open('map', 'Karta doline', [h('div', { class: 'mapwrap' }, h('div', { class: 'mapbox' }, cv, h('div', { class: 'mapbtn' }, h('button', { 'aria-label': 'Približi', click: () => zoom(1.35) }, '+'), h('button', { 'aria-label': 'Udalji', click: () => zoom(0.74) }, '−'), h('button', { click: () => { v.cx = p.x; v.cz = p.z; clampV(); } }, 'Moj položaj'), h('button', { click: () => { v.cx = v.cz = 0; v.ppm = 0.42; clampV(); } }, 'Cijela dolina'))),
      h('aside', {}, h('h2', {}, 'Prikaži'), chk('main', 'Glavna priča', 'dia gold'), chk('side', 'Sporedni poslovi', 'dia cream'), chk('shops', 'Trgovine i usluge', 'sq teal'), chk('stables', 'Staje', 'sq clay'), chk('places', 'Mjesta', 'q'), h('p', { class: 'dim' }, 'Klikni na kartu za odredište. Ponovni klik na zastavicu uklanja ga.'), info, travel))], { cls: 'full' });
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
        return h('li', { class: 'item' }, icon(ic), h('div', {}, h('b', {}, name), h('p', { class: 'dim' }, sub)), !single && h('div', { class: 'step' }, h('button', { 'aria-label': `Manje: ${name}`, data: { f: k + '-' }, disabled: n <= 1, click: () => step(-1) }, '−'), h('span', {}, String(n)), h('button', { 'aria-label': `Više: ${name}`, data: { f: k + '+' }, disabled: n >= max, click: () => step(1) }, '+')),
          h('button', { class: 'pri buy', data: { f: k }, disabled: max < 1, click: () => { const r = act(single ? 1 : n); msg.className = r.ok ? 'okmsg' : 'why'; msg.textContent = r.ok ? `${side === 'b' ? 'Kupljeno' : 'Prodano'}: ${name}${single ? '' : ' ×' + n}.` : r.why; draw(k); } }, `${side === 'b' ? 'Kupi' : 'Prodaj'} ${g.fmt(price * n)}`));
      };
      const st = g.eco.stock(id);
      L.append(h('ul', { class: 'items' }, Object.keys(d.sells).map((i) => { const it = ITEMS[i]; return i === 'ammo' ? line('b', i, 'ammo', AMMO.name, `Na zalihi ${st[i] ?? 0}. Imaš ${g.s.player.reserveAmmo}.`, g.eco.buyPrice(i), st[i] ?? 0, (n) => g.eco.buy(id, i, n)) : line('b', i, it!.icon, it!.name, `${it!.desc} Na zalihi ${st[i] ?? 0}.`, g.eco.buyPrice(i), st[i] ?? 0, (n) => g.eco.buy(id, i, n)); }),
        (d.weapons ?? []).map((w) => { const x = WEAPONS[w]!, own = g.s.player.weapons.includes(w); return line('b', w, 'carbine', x.name, own ? 'Već posjeduješ.' : `${x.desc} Šteta ${x.damage}, domet ${x.range} m.`, g.eco.buyPrice(w), own ? 0 : 1, () => g.eco.buy(id, w, 1), true); })));
      const mine = [...new Set(g.s.player.inventory.map((i) => i.itemId))].filter((i) => g.eco.sellPrice(i) > 0);
      if (!d.buysGoods) R.append(h('p', { class: 'dim empty' }, 'Ovdje ne otkupljuju robu.'));
      else if (!mine.length && g.s.player.reserveAmmo < AMMO.pack) R.append(h('p', { class: 'dim empty' }, 'Nemaš ništa za prodaju.'));
      else R.append(h('ul', { class: 'items' }, mine.map((i) => line('s', i, ITEMS[i]!.icon, ITEMS[i]!.name, `Imaš ${g.count(i)}.`, g.eco.sellPrice(i), g.count(i), (n) => g.eco.sell(id, i, n))), g.s.player.reserveAmmo >= AMMO.pack && line('s', 'ammo', 'ammo', AMMO.name, `Imaš ${g.s.player.reserveAmmo}.`, g.eco.sellPrice('ammo'), Math.floor(g.s.player.reserveAmmo / AMMO.pack), (n) => g.eco.sell(id, 'ammo', n))));
      if (focus) { const e = this.top?.el.querySelector<HTMLButtonElement>(`[data-f="${focus}"]`); (e && !e.disabled ? e : this.top?.el.querySelector<HTMLElement>(`[data-f="${focus.replace(/[+-]$/, '')}"]`))?.focus(); }
    };
    draw();
    this.open('shop', d.name, [h('div', { class: 'row sp' }, h('p', { class: 'dim' }, `Prodaje: ${NPC[d.keeper]?.name ?? 'putujući trgovac'}. Zaliha se obnavlja svakog jutra.`), h('p', {}, 'Kod tebe: ', purse)), msg, h('div', { class: 'cols' }, h('div', {}, h('h2', {}, 'Ponuda'), L), h('div', {}, h('h2', {}, 'Tvoja roba'), R))], { cls: 'wide', onClose: () => this.app.autosave('shop') });
  }
  stable() {
    const g = this.app.sim!, msg = h('p', { class: 'why', role: 'status' }), stat = (l: string, v: number) => h('div', { class: 'stat' }, h('span', {}, l), h('div', { class: 'bar st' }, h('i', { style: `transform:scaleX(${v})` })));
    this.open('stable', 'Konji', [h('p', {}, 'Kod tebe: ', h('b', {}, g.fmt(g.s.player.moneyCents))), msg, h('div', { class: 'horses' }, Object.values(HORSES).map((d) => { const own = g.s.horses.owned.find((o) => o.type === d.id), on = g.s.horses.active === d.id; const run = (r: Tx) => { if (r.ok) this.stable(); else msg.textContent = r.why; };
      return h('article', { class: 'hcard' }, h('div', { class: 'coat', style: `--c:#${d.color.toString(16).padStart(6, '0')};--m:#${d.mane.toString(16).padStart(6, '0')}` }, icon('horse')), h('h3', {}, d.name), h('p', { class: 'dim' }, d.desc), stat('Brzina', d.speed / 14), stat('Izdržljivost', d.stamina / 140), stat('Okretnost', d.handling / 1.1), own && h('p', { class: 'dim' }, `Povezanost ${Math.round(own.bond)}`), own ? h('button', { disabled: on, click: () => run(g.eco.setHorse(d.id)) }, on ? 'Trenutačni konj' : 'Izvedi pred staju') : h('button', { class: 'pri', click: () => run(g.eco.buyHorse(d.id)) }, 'Kupi ' + g.fmt(d.price))); }))], { cls: 'wide', onClose: () => this.app.autosave('shop') });
  }
  cards() {
    const g = this.app.sim!, m = g.s.mini, msg = h('p', { class: 'why', role: 'status' });
    const card = (n: number | null, click?: () => void) => { const inner = n === null ? h('span', { class: 'cb' }) : h('span', {}, String(n)); return click ? h('button', { class: 'card', 'aria-label': `Zamijeni kartu ${n}`, click }, inner) : h('div', { class: 'card' + (n === null ? ' backc' : ''), 'aria-label': n === null ? 'Skrivena karta' : 'Karta ' + n }, inner); };
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0), bet = (c: number) => { const r = g.cards.start(c); this.app.audio.play('card'); if (r.ok) this.cards(); else msg.textContent = r.why!; };
    const stakes = h('div', { class: 'row' }, [0, 50, 100, 200].map((c) => h('button', { class: c ? '' : 'pri', disabled: c > g.s.player.moneyCents, click: () => bet(c) }, c ? 'Ulog ' + g.fmt(c) : 'Bez uloga')));
    const rules = h('p', { class: 'dim' }, 'Svatko dobiva tri karte od 1 do 9. Smiješ zamijeniti jednu svoju kartu, jedanput. Veći zbroj uzima ulog, jednak zbroj ga vraća.');
    const body = !m ? [rules, h('p', {}, 'Kod tebe: ', h('b', {}, g.fmt(g.s.player.moneyCents))), stakes] : [
      h('div', { class: 'hand' }, h('h2', {}, m.phase === 'done' ? `Djelitelj: ${sum(m.foe)}` : 'Djelitelj'), h('div', { class: 'row' }, m.foe.map((n) => card(m.phase === 'done' ? n : null)))),
      h('div', { class: 'hand' }, h('h2', {}, `Ti: ${sum(m.hand)}`), h('div', { class: 'row' }, m.hand.map((n, i) => card(n, m.phase === 'choose' && !m.swapped ? () => { g.cards.swap(i); this.app.audio.play('card'); this.cards(); } : undefined)))),
      m.phase === 'choose' ? h('div', { class: 'stackb' }, h('p', { class: 'dim' }, m.swapped ? 'Zamjena je iskorištena.' : 'Odaberi kartu koju želiš zamijeniti ili otkrij odmah.'), h('button', { class: 'pri', autofocus: true, click: () => { g.cards.settle(); this.app.audio.play(g.s.mini?.result === 'win' ? 'coin' : 'card'); this.cards(); } }, 'Otkrij karte'))
        : h('div', { class: 'stackb' }, h('p', { class: 'res' }, { win: `Dobivaš${m.stakeCents ? ' ' + g.fmt(m.stakeCents) : ''}. Zvona su tvoja.`, lose: `Gubiš${m.stakeCents ? ' ' + g.fmt(m.stakeCents) : ''}. Drugi put.`, draw: 'Neriješeno. Ulog se vraća.', '': '' }[m.result]), h('p', { class: 'dim' }, 'Još jedna runda?'), stakes)];
    this.open('cards', 'Tri zvona', [...body, msg], { cls: 'small', onClose: () => { g.cards.close(); this.app.autosave('shop'); } });
  }

  /* ── Poraz i kraj ── */
  downed() {
    const a = this.app, g = a.sim!;
    this.open('downed', 'Onesposobljen', [h('p', {}, 'Noge su popustile prije volje. Netko će te naći, ili se možeš vratiti na trenutak prije sukoba.'), h('div', { class: 'stackb' }, h('button', { class: 'pri', autofocus: true, click: () => void a.loadCheckpoint() }, 'Učitaj checkpoint'), h('button', { click: () => { this.close('downed'); g.rescue(); a.input.reset(); } }, 'Povratak u ambulantu'), h('p', { class: 'dim' }, 'Dr. Vale naplaćuje $8 ako ih imaš. Misije se nastavljaju.'))], { cls: 'small danger', closable: false });
  }
  ending(id: EndingId) {
    const g = this.app.sim!, e = ENDINGS[id], c = g.s.campaign;
    const facts = [`Dokaza prikupljeno: ${c.evidenceIds.length} od 6`, c.protectedWitness ? 'Lottie je dočekala kraj pod zaštitom.' : 'Lottie je govorila bez zaštite koju je tražila.', { arrest: 'Vane i Rusk su uhićeni.', exposed: 'Vane je razotkriven pred ljudima.', revenge: 'Vane je poražen u osobnom obračunu.', none: '' }[c.confrontationOutcome], `Zajednica ${g.s.reputation.community}, Zakon ${g.s.reputation.law}, Kompanija ${g.s.reputation.company}`, e.world].filter(Boolean);
    this.open('ending', e.title, [h('div', { class: 'epi' }, e.scene.map((t, i) => h('p', { class: 'lead', style: `animation-delay:${i * 1.1}s` }, t))), h('h2', {}, 'Sažetak posljedica'), h('ul', { class: 'obj' }, facts.map((t) => h('li', {}, t))), h('details', {}, h('summary', { tabindex: '0' }, 'Sve odluke'), h('ol', { class: 'dec' }, g.s.decisions.map((d) => h('li', {}, h('span', {}, d.t), d.text))))], { cls: 'paper', closable: false, foot: [h('button', { class: 'pri', autofocus: true, click: () => { this.close('ending'); this.app.autosave('ending'); } }, 'Nastavi istraživati dolinu'), h('button', { click: () => void this.app.toMenu(true) }, 'Glavni izbornik')] });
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
