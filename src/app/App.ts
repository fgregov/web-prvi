import type * as THREE from 'three';
import { NO_INTENT } from '../systems/types';
import { newGameState, type EndingId, type ExpansionEndingId, type GameSave, type GameState } from '../state';
import { Sim } from '../systems/Sim';
import { SaveManager, openRepository, toState, type SlotId } from '../systems/SaveSystem';
import { dist2 } from '../core/math';
import { desktop } from '../core/platform';
import { BUILDINGS } from '../world/layout';
import { World } from '../world/World';
import { Nav } from '../world/nav';
import { POIS } from '../world/worldDefinition';
import { SceneRenderer, type CamState } from '../render/Renderer';
import { paintMap } from '../render/WorldView';
import { LoadScreen, turn } from '../ui/Loading';
import { opening } from '../ui/Opening';
import { SCENES, type Scene } from './scenes';
import { Hud } from '../ui/Hud';
import { Screens } from '../ui/Screens';
import { defaultFilters } from '../ui/map';
import { h } from '../ui/dom';
import { NPC } from '../content/npcs';
import { stranger } from '../content/voices';
import { AudioBus } from './Audio';
import { Music } from './Music';
import { Speech, type Talker } from './Speech';
import { Input } from './Input';
import { keyName, loadSettings, saveSettings, type Action } from './Settings';
import { Touch } from './Touch';

const STEP = 1 / 60;
const CAPS: Record<string, string> = { alarm: 'alarm bell', whistle: 'you whistle', neigh: 'your horse answers', gate: 'a door creaks', shot: 'gunshot', shot2: 'a loud gunshot', alert: 'someone has noticed you', fall: 'someone falls' };
interface Tut { text: string; keys: string[]; done: (g: Sim) => boolean }

export class App {
  settings = loadSettings();
  audio = new AudioBus(() => this.settings);
  private parting: { id: string; name: string; text: string } | null = null; speech = new Speech(this.audio, () => this.settings);
  music = new Music(this.audio, () => this.settings);
  input: Input; screens: Screens; hud!: Hud; touch: Touch;
  saves!: SaveManager; sim: Sim | null = null; mapImage!: HTMLCanvasElement;
  mapFilters = defaultFilters(); mapLegend = true;
  onResizeMap: (() => void) | undefined; refreshSaves: (() => Promise<void>) | undefined;
  private world!: World; private nav!: Nav; r!: SceneRenderer;
  private mode: 'loading' | 'menu' | 'playing' = 'loading'; load!: LoadScreen;
  /** The country around the player is being built behind a picture; the clock of the game stands still until it is there. */
  private prep: { x: number; z: number; max: number; t: number; near: number; drawn: number; done: () => void } | null = null;
  private scene: Scene = SCENES[0]!; /** Which scene of the main menu comes next. */ sceneI = turn();
  private backdrop: Sim | null = null; private menuEl: HTMLElement | null = null;
  private acc = 0; private lastT = 0; private menuT = 0; private savedAt = 0; private autoT = 0; private shake = 0; private fps = 60; private slowT = 0; private slowTold = false; private lost = false; private busy = false;
  private tutI = 0; private tutBase = { yaw: 0, x: 0, z: 0, map: false, journal: false };

  constructor(readonly canvas: HTMLCanvasElement, readonly ui: HTMLElement) {
    this.screens = new Screens(ui, this);
    this.input = new Input(canvas, {
      onAction: (a) => this.action(a), onFire: () => this.fire(), onEscape: () => this.escape(), onTab: () => this.action('inventory'), gameplay: () => this.gameplay(),
      lockFailed: () => this.sim?.toast("The pointer can't be locked here. Drag with the mouse to turn the camera.", 'info'), lockLost: () => { if (this.gameplay()) this.screens.pause(); },
      captureKey: (c) => { if (!this.screens.capture) return false; this.screens.capture(c); return true; },
    }, () => this.settings);
    // The Windows version waits for this before it closes
    desktop()?.onClosing(async () => { this.audio.suspend(true); if (this.sim && !this.saveBlock()) await this.saveTo('auto'); });
    this.touch = new Touch(ui, this.input, (a) => this.action(a), () => this.fire(), () => this.escape());
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => this.audio.unlock(), { passive: true });
    addEventListener('resize', () => { this.r?.resize(); this.hud?.apply(); this.onResizeMap?.(); });
    addEventListener('keydown', (e) => { if (this.speech.current && !this.screens.top && !e.repeat && (e.code === this.settings.keys.interact || e.code === 'Space' && !(e.target instanceof HTMLButtonElement))) { if (this.sim?.dialogue) { e.preventDefault(); this.speech.skip(); return; } }
      if (this.sim?.dialogue && !this.screens.top && /^(Digit|Numpad)[1-9]$/.test(e.code)) { e.preventDefault(); this.screens.pick(Number(e.code.slice(-1)) - 1); } });
    document.addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); if (document.hidden) { this.input.reset(); if (this.gameplay()) this.screens.pause(); } });
    addEventListener('blur', () => { if (this.gameplay()) this.screens.pause(); });
    addEventListener('pagehide', () => { if (this.sim && !this.saveBlock()) void this.saveTo('auto'); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; if (this.sim && !this.saveBlock()) void this.saveTo('auto'); this.screens.open('lost', 'Display interrupted', [h('p', {}, 'The graphics context was lost. Your progress was saved if that was possible. Wait a moment or reload the page.')], { cls: 'small', closable: false, foot: [h('button', { class: 'pri', click: () => location.reload() }, 'Reload')] }); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; void this.r.restore(); this.screens.close('lost'); });
  }

  /** Stvarne faze pripreme; preglednik između njih iscrta stanje. */
  async boot(phase: (t: string, k: number) => Promise<void>, load?: LoadScreen) {
    this.load = load ?? new LoadScreen(this.ui.appendChild(h('div', { id: 'load', hidden: true })));
    await phase('Shaping the terrain and the river', 0.1); this.world = new World();
    await phase('Laying out roads and trails', 0.35); this.nav = new Nav(this.world);
    await phase('Building towns and wilderness', 0.5); this.r = new SceneRenderer(this.canvas, this.world);
    await phase('Loading wood, stone and leather', 0.62); await this.r.load(this.settings.quality, this.settings.graphics);
    this.r.mouth = (id) => this.speech.mouth(id); this.speech.onChange = () => this.screens.dialogue(); this.speech.onAuto = () => { const g = this.sim, c = g?.dialogue ? g.choices() : []; if (c.length === 1 && !c[0]!.why) this.screens.pick(0); };
    this.r.onStep = (e) => { if (this.sim) this.audio.step(e); };
    await phase('Drawing the map', 0.78); this.mapImage = paintMap(this.world);
    this.hud = new Hud(this.world, () => this.settings, () => this.toggleTutorial(), () => this.action('map')); this.ui.prepend(this.hud.root);
    await phase('Opening saved games', 0.88); this.saves = new SaveManager(await openRepository());
    await phase("Planning the townsfolk's routes", 0.94); for (const id of ['last_ember', 'tanner', 'sweetwater']) { this.nav.prebuild(id); await new Promise((r) => setTimeout(r)); }
    this.applySettings();
    void this.speech.load(); // the list of recordings only, so that the very first line of a new game is already heard
    const film = !!load && this.settings.intro; await this.showMenu(!film);
    requestAnimationFrame((t) => { this.lastT = t; this.loop(t); });
    if (film) { this.audio.unlock(); await new Promise<void>((r) => { this.begun = r; }); await opening(this.ui, { film: !this.settings.reducedMotion, key: () => { this.audio.unlock(); this.audio.play('hover'); } }); this.dark = false; this.menuFront(); }
  }
  /** Resolves when the scene behind the menu stands; until then the picture stays up. */
  private begun: (() => void) | undefined; /** The opening covers the menu: nothing has to be drawn, but the wind is already heard. */ private dark = false;

  /* ── Sesije ── */
  private async showMenu(front = true) {
    this.speech.reset(); this.music.reset(); this.r.music = undefined;
    this.sim = null; this.mode = 'menu'; this.screens.closeAll(); this.screens.dialogue(); this.hud.root.hidden = true; this.touch.show(false);
    const sc = (this.scene = SCENES[this.sceneI++ % SCENES.length]!), st = newGameState(7), hs = st.horses.owned[0]!; st.world.timeMinutes = sc.time; st.world.weather = sc.weather; if (sc.day) st.world.dayIndex = sc.day; const y = this.world.ground(sc.at[0], sc.at[1]); Object.assign(st.player.position, { x: sc.at[0], y, z: sc.at[1] }); st.player.yaw = sc.at[2]; st.player.mounted = !!sc.mounted;
    const [hx, hz, hy] = sc.horse ?? sc.at; Object.assign(hs, { x: hx, z: hz, yaw: hy }); this.menuT = 0; this.acc = 0;
    this.r.reset(); const g = (this.backdrop = new Sim(this.world, this.nav, st)); g.life.density = this.settings.quality; if (sc.seat) g.seat = { x: sc.at[0], z: sc.at[1], yaw: sc.at[2] };
    this.dark = !front; this.prepare(sc.cam(0, this.world)[0], 'none', () => { this.begun?.(); this.begun = undefined; });
    const sums = await this.saves.summaries().catch(() => []);
    this.menuEl?.remove(); this.menuEl = this.screens.menu(sums.some((s) => s?.ok)); if (front) this.menuFront();
  }
  private menuFront() { const m = this.menuEl; if (!m || this.mode !== 'menu') return; this.ui.append(m); m.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); }
  /** Puts a picture up while everything within sight of a place is built, then a few frames are drawn behind it so that no shader is left to compile. */
  private prepare(at: readonly [number, number, number], kind: string, done: () => void) {
    const old = this.prep?.done; this.prep = { x: at[0], z: at[2], max: 0, t: performance.now(), near: 0, drawn: 0, done: () => { old?.(); done(); } }; if (!this.load.on) this.load.show(kind);
  }
  private preparing(dt: number) {
    const P = this.prep!, g = this.sim ?? this.backdrop, now = performance.now(); if (!g) { this.prep = null; return; }
    const W = this.r.prepare(P.x, P.z), left = W.left; P.max = Math.max(P.max, left); if (W.settled && !P.near) P.near = now;
    // Everything near stands: what is still missing on the horizon gets a few more seconds at most
    if (!(W.complete || (P.near && now - P.near > 5000) || now - P.t > 90000)) { this.load.set(W.doing || 'Shaping the ground', (1 - left / P.max) * 0.94); return; }
    this.load.set('Preparing light and people', 0.94 + 0.02 * P.drawn); this.show(g, 0, Math.min(dt, 0.02)); if (++P.drawn < 3) return;
    this.prep = null; this.lastT = performance.now(); this.load.hide(); P.done(); this.modalChanged();
  }
  /** One picture of the main menu or of the paused game. */
  private show(g: Sim, dt: number, step: number) {
    if (this.mode === 'menu') { const [a, b] = this.scene.cam(this.menuT, this.world); this.menuT += dt; this.r.look(a, b, this.scene.fov); this.r.render(g, 1, step, { yaw: 0, pitch: 0, aim: false, shake: 0 }, true, this.scene.shown, false); }
    else this.r.render(g, 1, step, { yaw: this.input.yaw, pitch: this.input.pitch, aim: false, shake: 0 }, false);
  }
  private start(state: GameState) {
    this.speech.reset(); this.music.reset(); void this.speech.load(); void this.music.load();
    this.screens.closeAll(); this.menuEl?.remove(); this.menuEl = null; this.backdrop = null;
    this.r.reset(); this.hud.reset(); this.input.reset();
    const g = (this.sim = new Sim(this.world, this.nav, state)); // stara sesija gubi sve reference zajedno sa svojim EventBusom
    this.acc = 0; this.autoT = 0; this.savedAt = state.world.playSeconds; this.shake = 0;
    this.input.yaw = state.player.yaw; this.input.pitch = 0.22;
    g.bus.on('toast', (e) => this.hud.toast(e.text, e.kind));
    g.bus.on('sfx', (e) => { const p = g.s.player.position, d = e.x === undefined ? 0 : dist2(e.x, e.z!, p.x, p.z); this.audio.play(e.id, e.x === undefined ? undefined : { x: e.x, z: e.z! }); if (CAPS[e.id] && (e.x !== undefined ? d < 60 : e.id === 'alarm' || e.id === 'gate')) this.hud.caption(CAPS[e.id]!); });
    g.bus.on('shot', (e) => { this.r.fx.shot(e.from, e.to, e.hit, this.settings.reduceFx); if (e.by === 'player') this.shake = Math.min(1, this.shake + (e.long ? 0.55 : 0.35)); });
    g.bus.on('hit', () => this.hud.hit());
    g.bus.on('hurt', () => { this.hud.hurt(); this.shake = Math.min(1, this.shake + 0.5); if (g.dialogue) g.closeDialogue(); });
    g.bus.on('ui', (e) => { if (e.kind === 'shop') this.screens.shop(e.arg); else if (e.kind === 'stable') this.screens.stable(); else if (e.kind === 'lodging') this.screens.lodging(e.arg); else if (e.kind === 'meals') this.screens.meals(e.arg); else this.screens.cards(); });
    g.bus.on('bark', (e) => { const a = g.actors.find((q) => q.id === e.id); if (!a || !this.settings.barks) return; const heard = this.speech.remark({ id: e.id, look: a.def?.look, at: () => a }, e.text); if (!heard) this.audio.play('bark', a); if (!heard || this.settings.subtitles) this.hud.bark(e.id, e.name, e.text); });
    g.life.density = this.settings.quality;
    g.bus.on('parting', (e) => { this.parting = e; });
    g.bus.on('dialogue', (e) => { const b = this.parting; this.parting = null; if (e.open) this.speech.line(this.talker(g), g.dialogueText()); else { const a = b && g.actors.find((q) => q.id === b.id); this.speech.close(a && b ? { who: { id: a.id, look: a.def?.look, at: () => a }, text: b.text } : undefined); if (a && b && (this.settings.subtitles || !this.speech.current)) this.hud.bark(b.id, b.name, b.text); } this.screens.dialogue(); this.modalChanged(); });
    g.bus.on('downed', () => { this.screens.closeAll(); this.screens.downed(); });
    g.bus.on('ending', (e) => setTimeout(() => { if (this.sim !== g) return; if (e.id.startsWith('x_')) this.screens.frontierEnding(e.id.slice(2) as ExpansionEndingId); else this.screens.ending(e.id as EndingId); }, 350));
    g.bus.on('fade', (e) => this.screens.fade(e.text));
    g.bus.on('safe', (e) => this.autosave(e.reason));
    this.mode = 'playing'; this.hud.root.hidden = false; const q = state.player.position; this.prepare([q.x, q.y, q.z], this.nav.poiFor(q.x, q.z)?.kind ?? 'wild', () => { this.hud.remind(); this.canvas.focus({ preventScroll: true }); this.ready?.(); this.ready = undefined; }); this.modalChanged();
  }
  /** Runs once the player can see the world of a new session. */
  private ready: (() => void) | undefined;
  /** Who speaks the current node. Descriptions of objects have no speaker. */
  private talker(g: Sim): Talker | null {
    const d = g.dialogue; if (!d?.actor) return null; const w = d.node.who, a = g.actors.find((q) => q.id === (NPC[w] ? w : d.actor)) ?? g.actors.find((q) => q.id === d.actor); if (NPC[w] === undefined && stranger(w)) return { id: w, at: () => a };
    return { id: NPC[w] ? w : d.actor, look: a?.def?.look ?? NPC[w]?.look, at: () => a };
  }
  newGame() {
    this.start(newGameState((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0));
    this.tutI = 0; this.settings.tutorial = true; this.applySettings(); this.tutStart();
    this.sim!.requestCheckpoint('start');
    this.ready = () => this.screens.intro(() => undefined);
  }
  async continueGame() {
    const sums = await this.saves.summaries(), best = sums.filter((s) => s?.ok).sort((a, b) => b!.updatedAt.localeCompare(a!.updatedAt))[0];
    if (best) await this.loadSlot(best.slot);
  }
  stripSave(s: GameSave) { return toState(s); }
  async loadSlot(id: SlotId) {
    if (this.busy) return; this.busy = true;
    try { const s = await this.saves.load(id); if (s) { this.start(toState(s)); this.sim!.checkpoint = structuredClone(this.sim!.s); this.tutI = 99; this.sim!.toast('Game loaded.', 'info'); } }
    catch (e) { this.screens.open('err', 'Loading failed', [h('p', {}, e instanceof Error ? e.message : 'Unknown error.')], { cls: 'small' }); }
    finally { this.busy = false; }
  }
  async loadCheckpoint() {
    const c = this.sim?.checkpoint;
    if (c) { const st = structuredClone(c); this.start(st); this.sim!.checkpoint = structuredClone(st); this.sim!.toast('You are back at the checkpoint.', 'info'); }
    else await this.loadSlot('auto');
  }
  async toMenu(save: boolean) { if (save) await this.saveTo('auto'); await this.showMenu(); }

  /* ── Spremanje ── */
  saveBlock(): string | undefined { const g = this.sim; if (!g) return 'There is no active game.'; if (g.downed) return "You can't save while you are down."; if (g.inCombat()) return "You can't save during combat."; return undefined; }
  unsaved() { return !!this.sim && this.sim.s.world.playSeconds - this.savedAt > 2; }
  async saveTo(id: SlotId): Promise<string | undefined> {
    const g = this.sim, why = this.saveBlock(); if (!g || why) return why;
    const at = g.s.world.playSeconds;
    try { await this.saves.save(id, g.s); this.savedAt = at; this.autoT = 0; return undefined; }
    catch { g.toast('Save failed.', 'warn'); return 'Save failed. Check your free storage or export the game.'; }
  }
  autosave(_reason: string) { if (this.sim && !this.saveBlock() && !this.sim.dialogue) void this.saveTo('auto'); }

  applySettings() {
    const s = this.settings; saveSettings(s); this.audio.apply();
    document.documentElement.dataset['text'] = s.textSize; this.hud?.apply();
    if (this.r) { this.r.reduceFx = s.reduceFx; this.r.reducedMotion = s.reducedMotion; this.r.camSet = { dist: s.camDist, fov: s.fov }; if (this.r.lines !== s.lines) { this.r.lines = s.lines; this.r.resize(); } this.r.shakeScale = s.reducedMotion ? 0 : s.shake; if (this.sim && this.sim.life.density !== s.quality) { this.sim.life.density = s.quality; this.sim.life.resettle(); } { const k = s.quality + JSON.stringify(s.graphics); if (this.qKey !== k) { this.qKey = k; this.r.setQuality(s.quality, s.graphics); } } }
  }
  private qKey = '';

  /* ── Unos ── */
  gameplay() { return this.mode === 'playing' && !!this.sim && !this.prep && !this.screens.top && !this.sim.dialogue && !this.sim.downed; }
  modalChanged() { const p = this.gameplay(); if (!p) { this.input.reset(); this.input.releaseLock(); } this.touch.show(p); this.ui.classList.toggle('modal', !!this.screens.top); this.ui.classList.toggle('talking', !!this.sim?.dialogue); if (p) this.canvas.focus({ preventScroll: true }); }
  private escape() {
    if (this.prep) return;
    if (this.screens.escape()) return;
    if (this.mode !== 'playing') return;
    if (this.sim?.dialogue) { const c = this.sim.choices(); if (c.length > 1 || !c.length) this.sim.closeDialogue(); return; }
    this.screens.pause();
  }
  private action(a: Action) {
    const g = this.sim; if (!g || this.mode !== 'playing') return;
    if (a === 'inventory' || a === 'map' || a === 'journal') {
      if (this.screens.top?.id === a) { this.screens.close(a); return; }
      if (!this.gameplay()) return;
      if (a === 'map') { this.tutBase.map = true; this.screens.map(); } else if (a === 'journal') { this.tutBase.journal = true; this.screens.journal(); } else this.screens.inventory();
      return;
    }
    if (!this.gameplay()) return;
    switch (a) {
      case 'interact': g.interact(); break;
      case 'mount': g.toggleMount(); break;
      case 'call': g.callHorse(); break;
      case 'dodge': g.dodge(); break;
      case 'reload': g.combat.reload(); break;
      case 'holster': g.toggleWeapon(); break;
      case 'surrender': g.law.surrender(); break;
      case 'bandage': case 'meal': case 'tonic': { const r = g.eco.use(a); if (!r.ok) g.toast(r.why, 'warn'); break; }
      case 'slot1': case 'slot2': case 'slot3': { const w = g.s.player.loadout[Number(a.slice(4)) - 1]; if (w) { g.combat.equip(w); g.s.player.weaponDrawn = true; } else g.toast('That weapon slot is empty.', 'info'); break; }
      default: break;
    }
  }
  private fire() {
    const g = this.sim; if (!g || !this.gameplay()) return;
    if (!g.s.player.weaponDrawn) { if (this.input.aim) g.s.player.weaponDrawn = true; else return; }
    if (!this.input.aim) { g.s.player.yaw = this.input.yaw; }
    g.combat.fire(this.r.aimPoint(g, g.combat.weapon().range), !this.input.aim);
  }

  /* ── Vodič ── */
  toggleTutorial() { const s = this.settings; s.tutorial = !s.tutorial; if (s.tutorial) { this.tutI = 0; this.tutStart(); } this.applySettings(); if (this.gameplay()) this.canvas.focus(); }
  private tutStart() { const p = this.sim?.s.player.position; this.tutBase = { yaw: this.input.yaw, x: p?.x ?? 0, z: p?.z ?? 0, map: false, journal: false }; }
  private tut(): Tut | undefined {
    const k = this.settings.keys, b = this.tutBase, K = (a: Action) => keyName(k[a]), hr = (g: Sim) => g.horse();
    const list: Tut[] = [
      { keys: [K('forward'), K('left'), K('back'), K('right')], text: 'Move around. Hold Shift to run.', done: (g) => dist2(g.s.player.position.x, g.s.player.position.z, b.x, b.z) > 1.5 },
      { keys: ['Mouse'], text: 'Click the scene and move the mouse to look around. Dragging works, too.', done: () => Math.abs(this.input.yaw - b.yaw) > 0.35 },
      { keys: [K('mount')], text: "Walk up to your horse Cinder and mount. If it's far away, call it with " + K('call') + '.', done: (g) => g.s.player.mounted },
      { keys: [K('sprint')], text: 'Follow the golden beam of light along the road to Last Ember. Shift is gallop.', done: (g) => g.done('m01') || g.stage('m01', 's2') || g.stage('m01', 's3') },
      { keys: ['◆'], text: 'The gold diamond on the minimap marks your objective. Dismount in front of the Hollow Bell Saloon.', done: (g) => !g.s.player.mounted && dist2(g.s.player.position.x, g.s.player.position.z, hr(g).x, hr(g).z) < 60 },
      { keys: [K('interact')], text: 'Go into the saloon and talk to Miriam at the bar.', done: (g) => g.done('m01') || g.stage('m01', 's3') || !!g.dialogue },
      { keys: [K('journal'), K('map')], text: 'The journal keeps your quests, evidence and decisions. The map lets you set a waypoint.', done: () => b.map || b.journal },
    ];
    while (this.sim && this.tutI < list.length && list[this.tutI]!.done(this.sim)) this.tutI++;
    if (this.tutI >= list.length && this.settings.tutorial && this.tutI < 99) { this.tutI = 99; this.settings.tutorial = false; this.applySettings(); }
    return this.settings.tutorial ? list[this.tutI] : undefined;
  }

  /* ── Petlja: jedna za cijeli život stranice ── */
  private loop = (t: number) => {
    requestAnimationFrame(this.loop);
    const raw = Math.max(0, (t - this.lastT) / 1000), dt = Math.min(0.1, raw); this.lastT = t;
    if (this.lost || document.hidden) return;
    if (this.prep) { this.preparing(dt); return; }
    if (this.mode === 'menu' && this.backdrop) {
      this.audio.ambience(dt, { wind: this.dark ? 1.5 : 0.9, river: 0, fire: this.scene.id === 'campfire' && !this.dark ? 0.8 : 0, rain: 0, night: this.scene.time > 1230 && !this.dark ? 1 : 0, wild: this.dark ? 0.8 : 0.6, crowd: 0, saloon: 0, farm: 0, forest: 0, ride: 0, town: '', near: 0 }); if (this.dark) return;
       this.acc += dt; let n = 0; while (this.acc >= STEP && n++ < 6) { this.backdrop.update(STEP, NO_INTENT); this.acc -= STEP; }
      this.backdrop.s.world.timeMinutes = this.scene.time; this.backdrop.s.world.weather = this.scene.weather; this.show(this.backdrop, dt, dt); return;
    }
    const g = this.sim; if (!g) return;
    const paused = !!this.screens.top || g.downed;
    if (!paused) {
      if (!g.dialogue) {
        this.input.idle += dt;
        if (g.s.player.mounted && this.input.idle > 1.4 && !this.input.aim && g.horseSpeed > 2 && !this.input.held.has('back')) { const d = Math.atan2(Math.sin(g.s.player.yaw - this.input.yaw), Math.cos(g.s.player.yaw - this.input.yaw)); if (Math.abs(d) < 1.9) this.input.yaw += d * Math.min(1, dt * 1.3); }
      }
      const it = g.dialogue ? NO_INTENT : this.input.intent();
      this.acc += dt; let n = 0;
      while (this.acc >= STEP && n++ < 7) { g.update(STEP, it); this.acc -= STEP; if (g.downed || this.sim !== g || this.screens.top) break; }
      if (n >= 7) this.acc = 0;
      if (this.sim !== g) return;
      this.autoT += dt; if (this.autoT > 90) { this.autoT = 60; this.autosave('timer'); }
      this.perf(raw, dt);
    }
    this.speech.hold(paused); this.speech.update(dt); this.music.update(g, dt, paused, g.world.buildingAt(g.s.player.position.x, g.s.player.position.z)?.id); this.r.music = this.music.view; this.audio.room(this.r.roomK);
    this.shake = Math.max(0, this.shake - dt * 3.2);
    const cs: CamState = { yaw: this.input.yaw, pitch: this.input.pitch, aim: this.input.aim && !paused, shake: this.shake };
    this.r.render(g, Math.min(1, this.acc / STEP), dt, cs, !paused);
    this.hud.update(g, dt, cs.aim, this.input.yaw, !paused && !g.dialogue ? this.tut() : undefined);
    this.touch.update(g);
    this.hud.placeBarks((id) => this.r.screenOf(id));
    if (!paused) this.workSounds(g, dt);
    const p = g.s.player.position, bd = g.world.buildingAt(p.x, p.z), inside = !!bd, hr = g.hour(), rv = Math.abs(g.world.terrain.riverAt(p.x, p.z)), day = hr > 6 && hr < 22, k = paused ? 0.25 : 1;
    this.audio.listener(p.x, p.z, this.input.yaw); this.speech.wall = (x, z) => (g.world.los(x, z, p.x, p.z, 1.6, 1.6) ? 0 : g.world.buildingAt(x, z)?.id === bd?.id ? 0.45 : 1);
    const poi = g.nav.poiFor(p.x, p.z), town = poi && (poi.kind === 'town' || poi.kind === 'village') ? Math.max(0, 1 - dist2(p.x, p.z, poi.x, poi.z) / (poi.r * 1.3)) : 0, farm = poi?.kind === 'farm' ? Math.max(0, 1 - dist2(p.x, p.z, poi.x, poi.z) / (poi.r * 1.3)) : 0;
    // The hum of a saloon follows the people who are really in it
    if ((this.roomT -= dt) <= 0) { this.roomT = 1; this.bar = BUILDINGS.filter((b) => b.kind === 'salon' || b.kind === 'tavern').map((b) => ({ b, d: dist2(p.x, p.z, b.x, b.z), n: 0 })).sort((a, b) => a.d - b.d)[0]!; const q = this.bar; if (q.d < 40) q.n = Math.min(1, g.actors.filter((a) => a.kind === 'human' && !a.hidden && Math.abs(a.x - q.b.x) < 10 && Math.abs(a.z - q.b.z) < 10 && g.world.buildingAt(a.x, a.z)?.id === q.b.id).length / 12); }
    const sal = this.bar!.b, sd = dist2(p.x, p.z, sal.x, sal.z), full = this.bar!.n;
    this.audio.ambience(dt, { wind: (inside ? 0.25 : 1) * k, river: inside ? 0 : Math.max(0, 1 - rv / 55) * k, fire: this.nearFire(p.x, p.z) * k, rain: g.s.world.weather === 'rain' ? (inside ? 0.45 : 1) * k : 0, night: hr > 20.5 || hr < 5 ? 1 : 0, wild: inside ? 0 : (1 - town * 0.7) * k, crowd: day ? town * (inside ? 0.4 : 1) * k : 0, saloon: full * (bd?.id === sal.id ? 1 : inside ? 0 : Math.max(0, 1 - sd / 34) * 0.45) * k, farm: (inside ? 0.3 : 1) * farm * k, forest: inside ? 0 : Math.max(0, Math.min(1, (-420 - p.z) / 120)) * k, ride: this.settings.reducedMotion ? 0 : Math.min(1, g.horseSpeed / 13) * (g.s.player.mounted ? 1 : 0), town: poi?.id ?? '', near: town * (inside ? 0.35 : 1) * k });
  };
  /** Tools of the people around: each worker sounds in step with their own swing. */
  private workT = new Map<string, number>();
  private workSounds(g: Sim, dt: number) {
    const p = g.s.player.position, W: Partial<Record<string, [string, number]>> = { hammer: ['hammer', 1.1], chop: ['chop', 1.5], hoe: ['hoe', 1.6], sweep: ['sweep', 1.3] };
    for (const a of g.actors) { const w = a.act && !a.hidden && !a.path.length ? W[a.act] : undefined; if (!w || dist2(a.x, a.z, p.x, p.z) > 26) { if (this.workT.size) this.workT.delete(a.id); continue; } const t = (this.workT.get(a.id) ?? w[1] * 0.5) - dt; this.workT.set(a.id, t > 0 ? t : w[1]); if (t <= 0) this.audio.play(w[0], a, {}, 0.8); }
  }
  private roomT = 0; private bar: { b: (typeof BUILDINGS)[number]; d: number; n: number } | undefined;
  private nearFire(x: number, z: number) { let d = 99; for (const f of this.r.world.fires as THREE.Vector3[]) d = Math.min(d, dist2(f.x, f.z, x, z)); return Math.max(0, 1 - d / 14); }
  /** Smoothed time between frames. */
  get frameMs() { return 1000 / Math.max(1, this.fps); }
  private perf(raw: number, dt: number) {
    if (raw > 0.5) return; this.fps += ((raw > 0 ? 1 / raw : 60) - this.fps) * 0.05; this.slowT = this.fps < 24 ? this.slowT + dt : 0;
    if (this.slowT > 6 && !this.slowTold && this.settings.quality !== 'low') { this.slowTold = true; this.sim?.toast('The frame rate is low. Lower the quality in Settings.', 'warn'); }
  }
}
