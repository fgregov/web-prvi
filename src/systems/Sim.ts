import { HORSES, ITEMS, SERVICES, SHOPS } from '../content/items';
import type { NpcDef } from '../content/npcs';
import { met, personaOf, refuses, relation, say, smallTalk, toneOf } from '../content/persona';
import { NODES, TOPICS, dynamicNode, type Node } from '../content/dialogues';
import { computeEnding, ENDINGS } from '../content/endings';
import { EXPANSION_ENDINGS, expansionEnding } from '../content/expansionEndings';
import { BOAT_STOPS, STAGE_STOPS, fare } from '../content/travel';
import { EVIDENCE } from '../content/items';
import { CHANGES } from '../content/changes';
import { OBJECTS, type ObjDef } from '../content/objects';
import { ESCORT, QUESTS } from '../content/quests';
import { clamp, dist2, lerp, turnTo, wrapAngle, yawOf } from '../core/math';
import { EventBus } from '../core/events';
import { Rng } from '../core/rng';
import type { EvidenceId, RecordId, GameState, HorseState, RepScale, WeatherKind } from '../state';
import type { World } from '../world/World';
import type { Nav } from '../world/nav';
import { BUILDINGS, furnOf, L, doorPoint, doorYaw, type Building, type Prop } from '../world/layout';
import { POIS, WORLD, poiById } from '../world/worldDefinition';
import { ActorSystem } from './ActorSystem';
import { CombatSystem } from './CombatSystem';
import { EconomySystem } from './EconomySystem';
import { EncounterSystem } from './EncounterSystem';
import { REGIONS, regionId } from '../world/outlands';
import { LawSystem } from './LawSystem';
import { CardTables } from './CardTables';
import { LifeSystem } from './LifeSystem';
import { LodgingSystem } from './LodgingSystem';
import { MiniGame } from './MiniGame';
import { QuestSystem } from './QuestSystem';
import { WellbeingSystem } from './WellbeingSystem';
import type { Actor, Intent, SimEvents, ToastKind } from './types';

export type Gait = 'idle' | 'walk' | 'trot' | 'canter' | 'gallop' | 'sprint';
/** Metres covered by one full stride at each gait. */
export const STRIDE: Record<Gait, number> = { idle: 1, walk: 1.9, trot: 2.9, canter: 3.9, gallop: 5.6, sprint: 6.3 };
export const gaitFor = (v: number): Gait => (v < 0.15 ? 'idle' : v < 2.6 ? 'walk' : v < 5.4 ? 'trot' : v < 9 ? 'canter' : 'gallop');
export type Target = { kind: 'talk'; actor: Actor; label: string; prompt: string } | { kind: 'loot'; actor: Actor; label: string; prompt: string } | { kind: 'obj'; obj: ObjDef; label: string; prompt: string };
const WEATHER_HR: Record<WeatherKind, string> = { clear: 'Clear', dusty: 'Dusty', overcast: 'Cloudy', rain: 'Rain' };
const CLINICS: [string, string][] = [['doctor', 'Dr. Vale'], ['cb_clinic', 'Nurse Tate'], ['wc_aid', 'Willow Aid Station'], ['ms_clinic', 'Ruth Carter'], ['rm_clinic', 'Dr. Arnaud'], ['jr_clinic', 'Dr. Linden'], ['sj_clinic', 'Dr. Sato']];
export const SAGE: [number, number][] = [];

type Wayside = { k: 'sit' | 'door' | 'sign' | 'notice'; x: number; z: number; yaw: number; r: number; b?: Building; p?: Prop; on?: (s: GameState) => boolean };
/** Fasada domenske simulacije. Bez DOM-a i THREE-a; cijela igra može se odigrati u testu. */
export class Sim {
  readonly bus = new EventBus<SimEvents>();
  readonly quests: QuestSystem; readonly eco: EconomySystem; readonly law: LawSystem; readonly combat: CombatSystem;
  readonly enc: EncounterSystem; readonly act: ActorSystem; readonly cards: MiniGame;
  readonly life: LifeSystem; readonly tables: CardTables; readonly well: WellbeingSystem; readonly lodge: LodgingSystem;
  /** Mounting or dismounting in progress. Never saved: until it commits, the saved state is simply the old one. */
  transition: { kind: 'mount' | 'dismount'; t: number; dur: number; side: 1 | -1; from: [number, number]; to: [number, number]; cues: number } | null = null;
  /** Horse gait for animation and sound; `phase` counts full strides. */
  gait: Gait = 'idle'; gaitPhase = 0; private steady = 0; private aheadT = 0; private aheadCap = 99; private callCd = 0; private neighAt = 0;
  readonly rng: Rng;
  actors: Actor[] = [];
  private amap = new Map<string, Actor>();
  dialogue: { node: Node; id: string; actor: string } | null = null;
  /** The face somebody makes at Elias, 0…1 each. */
  moodOf(a: Actor): { smile: number; brow: number; frown: number; squint: number } | undefined { if (!a.def || a.kind !== 'human') return undefined; const p = personaOf(a.def), t = this.dialogue?.actor === a.id ? toneOf(this, a.def) : p.social > 0.6 ? 'warm' : p.social < -0.5 ? 'cold' : 'plain', ill = relation(this, a.id).r < -25 ? 0.4 : 0; return t === 'warm' ? { smile: 0.55, brow: 0.25, frown: 0, squint: 0.35 } : t === 'cold' ? { smile: -0.1, brow: -0.1, frown: 0.65 + ill * 0.6, squint: 0.55 } : t === 'timid' ? { smile: 0.05, brow: 0.75, frown: 0.2, squint: 0 } : { smile: 0.12, brow: 0.05, frown: ill, squint: 0.1 }; }
  energyOf(a: Actor) { return a.def ? personaOf(a.def).energy : 0.5; }
  lastTalk: Actor | undefined;
  /** Recently spoken lines, so that neighbours do not repeat one another. */
  heard: string[] = []; lastHub: { id: string; text: string } | null = null;
  hear(t: string) { this.heard.push(t); if (this.heard.length > 70) this.heard.shift(); return t; }
  /** The next exchange of small talk, prepared before it is chosen so that Elias's opener and the answer belong together. */
  private talkNext: { id: string; say: string; reply: string } | null = null;
  nextTalk(d: NpcDef): { say: string; reply: string } { const o = this.talkNext; if (o?.id === d.id) return o; const q = { id: d.id, ...smallTalk(this, d) }; this.talkNext = q; return q; }
  takeTalk() { this.talkNext = null; }
  downed = false;
  time = 0;
  playerSpeed = 0; horseSpeed = 0; inWater = false;
  /** Velocity on foot in m/s; `playerSpeed` is its length. */
  readonly vel: [number, number] = [0, 0];
  prev = { x: 0, z: 0, yaw: 0, hx: 0, hz: 0, hyaw: 0 };
  debug: string[] = [];
  checkpoint: GameState | null = null;
  private cpPending = '';
  private talks = new Map<string, number>();
  /** Seconds of uninterrupted gallop; after a while the horse gives everything it has. */ private flatOut = 0; private restT = 0; private sprintLock = false; private safeT = 0; private boundT = 0; private horsePath: [number, number][] = []; private horseThink = 0; private horseStuck = 0;
  moveYaw = 0;

  constructor(readonly world: World, readonly nav: Nav, readonly s: GameState) {
    this.rng = new Rng(s.world.rng);
    this.quests = new QuestSystem(this); this.eco = new EconomySystem(this); this.law = new LawSystem(this); this.combat = new CombatSystem(this);
    this.enc = new EncounterSystem(this); this.act = new ActorSystem(this); this.life = new LifeSystem(this); this.tables = new CardTables(this); this.well = new WellbeingSystem(this); this.lodge = new LodgingSystem(this); this.cards = new MiniGame(this);
    for (const id of ['gate_main', 'gate_side']) world.col.setOff(id, !!s.world.flags[id]);
    nav.invalidate('gray_lantern');
    if (!SAGE.length) { const r = new Rng(77); for (let i = 0; i < 3000 && SAGE.length < 34; i++) { const x = r.range(-700, 700), z = r.range(-700, 700), rv = world.terrain.riverAt(x, z); if (rv > 18 && rv < 60 && world.walkable(x, z, 0.6) && !world.poiAt(x, z)) SAGE.push([x, z]); } const q = new Rng(78); for (let i = 0; i < 9000 && SAGE.length < 74; i++) { const x = q.range(-1500, 1500), z = q.range(-1500, 1500), rv = world.terrain.riverAt(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > 760 && rv > 14 && rv < 90 && world.walkable(x, z, 0.6) && !world.poiAt(x, z)) SAGE.push([x, z]); } }
    if (s.mini) this.cards.close();
    const p = s.player;
    if (!world.walkable(p.position.x, p.position.z, 0.4)) { const q = world.freeNear(p.position.x, p.position.z, 0.5) ?? [p.lastSafePosition.x, p.lastSafePosition.z]; p.position.x = q[0]!; p.position.z = q[1]!; }
    p.position.y = world.ground(p.position.x, p.position.z);
    const h = this.horse();
    if (!world.walkable(h.x, h.z, 0.8)) { const q = world.freeNear(h.x, h.z, 0.9) ?? this.nearHitch(); h.x = q[0]; h.z = q[1]; }
    this.moveYaw = p.yaw;
    this.quests.init();
    this.act.spawnNamed();
    this.syncPrev();
  }

  /* ── Osnovni upiti ── */
  horse(): HorseState { return this.s.horses.owned.find((o) => o.type === this.s.horses.active)!; }
  hour() { return this.s.world.timeMinutes / 60; }
  minutes() { return this.s.world.dayIndex * 1440 + this.s.world.timeMinutes; }
  /** Sekunde stvarnog igranja. */
  now() { return this.s.world.playSeconds; }
  hoursUntil(h: number) { return ((h - this.hour() + 24) % 24) || 24; }
  fmt(c: number) { return '$' + (c / 100).toFixed(2); }
  flag(k: string) { return !!this.s.world.flags[k]; }
  setFlag(k: string, v = true) { if (v) this.s.world.flags[k] = true; else delete this.s.world.flags[k]; }
  has(e: string) { return this.s.campaign.evidenceIds.includes(e as EvidenceId) || this.s.expansion.evidenceIds.includes(e as RecordId); }
  active(q: string) { return this.s.quests[q]?.status === 'active'; }
  done(q: string) { return this.s.quests[q]?.status === 'completed'; }
  stage(q: string, st: string) { return this.active(q) && this.s.quests[q]!.stageId === st; }
  available(q: string) { return this.quests.available(q); }
  startQuest(q: string) { this.quests.start(q); }
  objDone(q: string, o: string) { return this.quests.objDone(q, o); }
  routeTarget() { return this.quests.routeTarget(); }
  emit(t: string, set?: number) { this.quests.emit(t, set); }
  count(id: string) { return this.eco.count(id); }
  give(id: string, n: number) { const ok = this.eco.give(id, n); this.toast(ok ? `+${n} ${ITEMS[id]!.name}` : 'Your inventory is full.', ok ? 'info' : 'warn'); return ok; }
  take(id: string, n: number) { return this.eco.take(id, n); }
  toast(text: string, kind: ToastKind = 'info') { this.bus.emit('toast', { text, kind }); }
  sfx(id: string) { this.bus.emit('sfx', { id }); }
  ui(kind: SimEvents['ui']['kind'], arg: string) { this.closeDialogue(); this.bus.emit('ui', { kind, arg }); }
  actor(id: string) { return this.amap.get(id); }
  weatherName() { return WEATHER_HR[this.s.world.weather]; }

  /* ── Učinci ── */
  money(c: number, why: string) { this.s.player.moneyCents = Math.max(0, this.s.player.moneyCents + Math.round(c)); this.toast(`${c >= 0 ? '+' : '−'}${this.fmt(Math.abs(c))} · ${why}`, 'money'); if (c > 0) this.sfx('coin'); }
  claim(key: string): boolean { if (this.s.completedRewardKeys.includes(key)) return false; this.s.completedRewardKeys.push(key); return true; }
  moneyOnce(key: string, c: number, why: string) { if (this.claim(key)) this.money(c, why); }
  rep(k: RepScale, d: number, why: string) {
    const o = this.s.reputation[k], v = clamp(o + d, -100, 100);
    this.s.reputation[k] = v;
    if (v !== o) this.toast(`${{ community: 'Community', law: 'Law', company: 'Company' }[k]} ${d > 0 ? '+' : '−'}${Math.abs(v - o)} · ${why}`, 'rep');
  }
  evidence(id: EvidenceId | RecordId) {
    if (id[0] === 'A') { if (!this.has(id)) { this.s.expansion.evidenceIds.push(id as RecordId); this.toast('New record: ' + EVIDENCE[id]!.name, 'quest'); this.sfx('paper'); } this.emit('ev:' + id); return; }
    if (!this.has(id)) { this.s.campaign.evidenceIds.push(id as EvidenceId); this.toast('New evidence: ' + EVIDENCE[id]!.name, 'quest'); this.sfx('paper'); if (id !== 'E2' && id !== 'E5') this.rep('company', -15, 'Evidence on the company'); }
    this.emit('ev:' + id);
  }
  log(q: string, text: string) { const p = this.s.quests[q]; if (p && !p.choiceIds.includes(text)) p.choiceIds.push(text); this.s.decisions.push({ t: `Day ${this.s.world.dayIndex}`, text }); }
  healHorse() { const h = this.horse(); h.hp = 100; h.stamina = HORSES[h.type].stamina; }
  discover(id: string) { if (this.s.discoveries.includes(id)) return; this.s.discoveries.push(id); this.moneyOnce('disc:' + id, 200, 'Discovery'); }
  openGate(id: string) { this.setFlag(id); this.world.col.setOff(id, true); this.nav.invalidate('gray_lantern'); this.sfx('gate'); }
  clearEncounter(id: string, leave = false) { this.enc.clear(id, leave); }
  provoke(id: string) { this.enc.provoke(id); }
  /** A standing notice can be served again: the group starts over as if never met. */
  resetEncounter(id: string) { delete this.s.encounters[id]; for (const a of this.actors.filter((q) => q.enc === id)) this.remove(a.id); }
  endDyn() { this.enc.endDyn(); }
  payFine() { this.law.payFine(); }
  steal(key: string, cents: number) { this.s.cooldowns[key] = this.minutes() + 2880; this.money(cents, 'Stolen'); if (!this.law.crime('theft')) this.toast('Nobody saw.', 'info'); }
  cooldownReady(k: string) { return (this.s.cooldowns[k] ?? 0) <= this.minutes(); }
  startEscort() { for (const e of ESCORT) if (this.s.escort[e] !== 'safe') this.s.escort[e] = 'follow'; }
  resolveConfrontation(o: 'arrest' | 'exposed' | 'revenge') {
    if (this.s.campaign.confrontationOutcome !== 'none') return;
    this.s.campaign.confrontationOutcome = o;
    this.log('m08', { arrest: 'Vane and Rusk were arrested.', exposed: 'Vane was exposed before the people from the barracks.', revenge: 'The conflict with Vane ended in a reckoning.' }[o]);
    if (o === 'arrest') this.rep('law', 8, 'Vane arrested');
    if (o === 'exposed') this.rep('community', 8, 'Vane exposed');
    if (o === 'revenge') { this.rep('community', -10, 'Personal reckoning'); this.rep('law', -8, 'Personal reckoning'); }
    this.emit('custom:confrontation');
  }
  allies(): number {
    const r = this.s.reputation, c = this.s.campaign;
    return [c.safeGroup, c.protectedWitness, r.community >= 25, r.law >= 15, this.flag('m03_help'), this.flag('jonah_ally')].filter(Boolean).length;
  }
  finishCampaign() {
    const c = this.s.campaign;
    if (c.campaignCompleted) return;
    c.endingId = computeEnding({ campaign: c, reputation: this.s.reputation, allies: this.allies() });
    c.campaignCompleted = true;
    this.log('m09', 'Ending: ' + ENDINGS[c.endingId].title);
    this.bus.emit('ending', { id: c.endingId });
  }

  /** End of the Frontier Accord. Runs once; the original ending stays exactly as it was. */
  finishExpansion() {
    const x = this.s.expansion;
    if (x.completed) return;
    x.endingId = expansionEnding(x); x.completed = true;
    if (x.endingId === 'fairer') this.setFlag('fair_trade');
    if (x.endingId === 'accord') { this.setFlag('rail_pass'); this.setFlag('council_fare'); }
    this.log('m19', 'Frontier ending: ' + EXPANSION_ENDINGS[x.endingId].title);
    this.bus.emit('ending', { id: 'x_' + x.endingId });
  }

  /* ── Vrijeme, odmor, putovanje ── */
  advance(min: number) {
    const w = this.s.world;
    w.timeMinutes += min;
    while (w.timeMinutes >= 1440) { w.timeMinutes -= 1440; w.dayIndex++; }
    w.weatherLeft -= min;
    if (w.weatherLeft <= 0) {
      const r = this.rng.next();
      w.weather = w.weather !== 'clear' && r < 0.6 ? 'clear' : r < 0.35 ? 'dusty' : r < 0.7 ? 'overcast' : w.weather === 'overcast' ? 'rain' : 'clear';
      w.weatherLeft = this.rng.range(150, 420);
    }
  }
  /** Lets time pass and puts everybody where the new hour finds them. */
  passTime(hours: number, drain = true) { this.jump(hours, drain); }
  private jump(hours: number, drain = true) { this.advance(hours * 60); if (drain) this.well.drain(hours * 60, 0.6); this.settleNamed(); this.life.resettle(); }
  private settleNamed() { for (const a of this.actors) if (a.def && !a.folk && !a.ride && a.st !== 'escort') { const s = this.act.spot(a.def); const q = this.world.freeNear(s.s[0], s.s[1], 0.35, 6); if (q && a.st !== 'safe') { a.x = a.px = q[0]; a.z = a.pz = q[1]; a.home = [s.s[0], s.s[1], s.s[2] ?? 0]; a.path = []; a.st = 'idle'; delete a.act; a.hidden = s.inside; } } }
  rest(hours: number, room: boolean) {
    const p = this.s.player;
    if (this.inCombat() || this.s.law.wantedLevel > 0) { this.toast('You cannot rest while in immediate danger.', 'warn'); return; }
    if (room) { if (p.moneyCents < SERVICES.room) return; this.money(-SERVICES.room, 'Room'); }
    this.closeDialogue();
    this.jump(hours);
    p.hp = room ? 100 : Math.min(100, p.hp + 40); p.stamina = 100; p.rest = Math.min(room ? 100 : Math.max(p.rest, 70), p.rest + hours * (room ? 13 : 9));
    const h = this.horse(); h.stamina = HORSES[h.type].stamina; if (room) h.hp = 100;
    this.bus.emit('fade', { text: `${Math.round(hours)} h passed. Day ${this.s.world.dayIndex}, ${this.clock()}.` });
    this.bus.emit('safe', { reason: 'rest' });
  }
  waitUntil(h: number) { this.closeDialogue(); this.jump(this.hoursUntil(h)); this.bus.emit('fade', { text: `You wait until ${h}:00.` }); }
  clock() { const m = Math.floor(this.s.world.timeMinutes); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  canFastTravel(): string | undefined {
    if (this.inCombat()) return 'Not available in combat.';
    if (this.s.law.wantedLevel > 0) return 'Not available during a pursuit.';
    if (Object.values(this.s.escort).includes('follow')) return 'Someone is depending on your escort.';
    return undefined;
  }
  /** Sets a waypoint on ground the player can reach; a click on water or a cliff moves it to the nearest bank. */
  setWaypoint(x: number, z: number): { x: number; z: number; moved: boolean } | undefined {
    const E = WORLD.playable - 5, cx = Math.max(-E, Math.min(E, x)), cz = Math.max(-E, Math.min(E, z)), q = this.world.freeNear(cx, cz, 0.6, 60);
    if (!q) return undefined;
    this.s.waypoint = { x: q[0], z: q[1] };
    return { x: q[0], z: q[1], moved: dist2(q[0], q[1], x, z) > 3 };
  }
  /** Route from the player: along roads where they lead there, otherwise a plain direct distance, labelled as such. */
  routeTo(x: number, z: number): { path: [number, number][]; length: number; road: boolean } {
    const p = this.s.player.position, direct = dist2(p.x, p.z, x, z), path = this.nav.find(p.x, p.z, x, z), full: [number, number][] = [[p.x, p.z], ...(path ?? [[x, z]])], end = full[full.length - 1]!;
    if (dist2(end[0], end[1], x, z) > 1) full.push([x, z]);
    let length = 0; for (let i = 1; i < full.length; i++) length += dist2(full[i - 1]![0], full[i - 1]![1], full[i]![0], full[i]![1]);
    return path && full.length > 2 && length < direct * 4 + 200 ? { path: full, length, road: true } : { path: [[p.x, p.z], [x, z]], length: direct, road: false };
  }
  fastTravel(id: string): string | undefined {
    const why = this.canFastTravel();
    if (why) return why;
    if (!this.s.player.discoveredPoIs.includes(id)) return "You haven't discovered that location yet.";
    const q = poiById(id), p = this.s.player.position, d = dist2(p.x, p.z, q.x, q.z);
    this.dismountForce(); this.teleport(q.safe[0], q.safe[1]); this.bringHorse(); const min = Math.max(10, d / 7); this.advance(min); this.well.drain(min, 0.8); this.life.resettle();
    this.bus.emit('fade', { text: `Trip: ${q.name}, ${this.clock()}` });
    return undefined;
  }
  /** Why no coach or boat will take the player right now. */
  canRide(): string | undefined {
    const p = this.s.player.position;
    if (this.downed || this.inCombat() || this.actors.some((a) => a.hostile && a.st !== 'defeated' && dist2(a.x, a.z, p.x, p.z) < 40)) return 'Nobody leaves while there is trouble nearby.';
    return this.canFastTravel() ?? (this.storyBusy() ? 'Your current business cannot wait for a coach.' : undefined);
  }
  coachFare(from: string, to: string) { const f = fare(from, to, this.flag('rail_pass')); return this.flag('council_fare') ? { ...f, cents: Math.round(f.cents / 2) } : f; }
  /** One transaction: pay, travel and arrive together, or nothing at all. The horse is led behind the coach. */
  coach(from: string, to: string): string | undefined {
    const a = STAGE_STOPS[from], b = STAGE_STOPS[to]; if (!a || !b || from === to) return 'There is no such connection.';
    const f = this.coachFare(from, to); return this.carry(a.poi, b.poi, b.out, f.cents, f.minutes, 'Stage fare', 'Stagecoach to ');
  }
  boat(from: string, to: string): string | undefined {
    const b = BOAT_STOPS[to]; if (!b || !BOAT_STOPS[from] || from === to || !this.flag('boat_pass')) return 'There is no boat waiting.';
    return this.carry(from, to, b.out, 50, 70, 'Boat fare', "Samuel Pike's boat to ");
  }
  private carry(from: string, to: string, out: [number, number], cents: number, minutes: number, why: string, label: string): string | undefined {
    const p = this.s.player, no = this.canRide(); if (no) return no;
    if (dist2(p.position.x, p.position.z, poiById(from).x, poiById(from).z) > poiById(from).r + 20) return 'You are not at the stop.';
    if (p.moneyCents < cents) return `The fare is ${this.fmt(cents)}.`;
    const spot = this.world.freeNear(out[0], out[1], 0.6, 14); if (!spot) return 'The road at the other end is blocked today.';
    this.closeDialogue(); this.dismountForce(); this.money(-cents, why); this.teleport(spot[0], spot[1]); this.bringHorse(); this.advance(minutes); this.well.drain(minutes, 0.5); this.settleNamed(); this.life.resettle();
    this.bus.emit('fade', { text: `${label}${poiById(to).name}. ${this.clock()}.` }); this.bus.emit('safe', { reason: 'travel' });
    return undefined;
  }
  /** Puts a used job back on the road, once per instance. */
  abandon(id: string) { return this.quests.abandon(id); }
  /* ── Seats, doors and signs ── */
  /** The seat the player is resting on. Not saved; any movement stands the player up. */
  private squeeze = 0;
  seat: { x: number; z: number; yaw: number } | null = null;
  /** What the player last put a hand on, for the picture only: where, how high and when. */
  touch: { x: number; z: number; h: number; t: number } | null = null;
  private hand(x: number, z: number, h: number) { this.touch = { x, z, h, t: this.time }; }
  sit(x: number, z: number, yaw: number) { const p = this.s.player; this.seat = { x: p.position.x, z: p.position.z, yaw }; p.position.x = x; p.position.z = z; p.position.y = this.world.ground(x, z); p.yaw = this.moveYaw = yaw; p.weaponDrawn = false; this.playerSpeed = 0; this.syncPrev(); }
  stand() { const q = this.seat, p = this.s.player; if (!q) return; this.seat = null; const f = this.world.walkable(q.x, q.z, 0.36) ? [q.x, q.z] : this.world.freeNear(p.position.x, p.position.z, 0.4, 4) ?? [q.x, q.z]; p.position.x = f[0]!; p.position.z = f[1]!; p.position.y = this.world.ground(f[0]!, f[1]!); this.syncPrev(); }
  private static way: Map<string, Wayside[]> | null = null;
  private wayside(x: number, z: number): Target | undefined {
    if (!Sim.way) {
      const m = (Sim.way = new Map<string, Wayside[]>()), add = (w: Wayside) => { const k = Math.floor(w.x / 8) + ':' + Math.floor(w.z / 8), l = m.get(k); if (l) l.push(w); else m.set(k, [w]); };
      for (const p of this.world.props) if (p.k === 'bench') add({ k: 'sit', x: p.x, z: p.z, yaw: p.rot, r: 1.7 }); else if (p.k === 'signpost') add({ k: 'sign', x: p.x, z: p.z, yaw: 0, r: 2.2, p }); else if (p.k === 'notice') add({ k: 'notice', x: p.x, z: p.z, yaw: 0, r: 2.2, p });
      for (const c of CHANGES) if (c.k === 'bench') add({ k: 'sit', x: c.x, z: c.z, yaw: c.rot ?? 0, r: 1.7, on: c.if }); else if (c.k === 'notice') add({ k: 'notice', x: c.x, z: c.z, yaw: 0, r: 2.2, on: c.if });
      for (const b of BUILDINGS) if (!b.enter && ['home', 'deco'].includes(b.kind)) { const [dx, dz] = doorPoint(b.id, 0.3); add({ k: 'door', x: dx, z: dz, yaw: 0, r: 2, b }); } else if (b.enter) for (const f of furnOf(b)) if (f.k === 'chair') { const [cx, cz] = L(b, f.x, f.z); add({ k: 'sit', x: cx, z: cz, yaw: (f.rot ?? 0) + doorYaw[b.door], r: 1.2 }); }
    }
    const i = Math.floor(x / 8), j = Math.floor(z / 8); let best: Wayside | undefined, bd = 9;
    for (let a = i - 1; a <= i + 1; a++) for (let c = j - 1; c <= j + 1; c++) for (const w of Sim.way.get(a + ':' + c) ?? []) { const d = dist2(w.x, w.z, x, z); if (d < w.r && d < bd && (!w.on || w.on(this.s)) && !(w.k === 'sit' && this.actors.some((q) => !q.hidden && dist2(q.x, q.z, w.x, w.z) < 0.7))) { best = w; bd = d; } }
    if (!best) return undefined;
    const w = best, mk = (id: string, name: string, prompt: string, use: (g: Sim) => void): Target => ({ kind: 'obj', label: name, prompt, obj: { id, name, prompt, x: w.x, z: w.z, model: 'none', use } });
    if (w.k === 'sit') return mk('seat', this.world.buildingAt(w.x, w.z) ? 'Chair' : 'Bench', 'Sit down', (g) => g.sit(w.x, w.z, w.yaw));
    if (w.k === 'door') return mk('door', w.b!.name || 'House', 'Knock', (g) => { g.sfx('hammer'); g.openNode('door:' + w.b!.id); });
    return w.k === 'sign' ? mk('sign', 'Signpost', 'Read', (g) => g.openNode(`sign:${w.x}:${w.z}`)) : mk('notice', 'Notice Board', 'Read', (g) => g.openNode(`notice:${this.world.poiAt(w.x, w.z)?.id ?? 'last_ember'}`));
  }
  teleport(x: number, z: number) { this.seat = null; const q = this.world.freeNear(x, z, 0.5) ?? [x, z], p = this.s.player; p.position.x = q[0]!; p.position.z = q[1]!; p.position.y = this.world.ground(q[0]!, q[1]!); this.syncPrev(); }
  nearHitch(): [number, number] {
    const p = this.s.player.position;
    const poi = [...POIS].sort((a, b) => dist2(p.x, p.z, a.x, a.z) - dist2(p.x, p.z, b.x, b.z))[0]!;
    return this.world.freeNear(poi.hitch[0], poi.hitch[1], 0.95) ?? poi.hitch;
  }
  bringHorse() { const h = this.horse(), p = this.s.player.position, q = this.world.freeNear(p.x + 3, p.z + 1.5, 0.95) ?? this.nearHitch(); h.x = q[0]; h.z = q[1]; h.mode = 'idle'; this.horsePath = []; this.syncPrev(); }
  unstuck() { const p = this.s.player, l = p.lastSafePosition; this.dismountForce(); const n = this.nav.nodes[this.nav.nearestNode(l.x, l.z)]!; this.teleport(n.x, n.z); this.bringHorse(); }
  /** Povratak u ambulantu nakon onesposobljavanja. */
  rescue() {
    const p = this.s.player, pay = p.moneyCents >= SERVICES.rescue ? SERVICES.rescue : 0;
    p.moneyCents -= pay; p.hp = 60; p.stamina = 100; this.transition = null; p.weaponDrawn = false; this.downed = false;
    this.law.clearPursuit();
    for (const a of this.actors.filter((q) => q.foe)) this.remove(a.id);
    const c = CLINICS.map(([b, n]) => ({ n, at: doorPoint(b, 2.6) })).sort((a, b) => dist2(a.at[0], a.at[1], p.position.x, p.position.z) - dist2(b.at[0], b.at[1], p.position.x, p.position.z))[0]!, [x, z] = c.at;
    this.teleport(x, z); this.bringHorse(); this.jump(3);
    this.bus.emit('fade', { text: pay ? `${c.n}: "You got lucky." Charged ${this.fmt(pay)}.` : `${c.n}: "Pay me when you can." Emergency care was free.` });
    this.bus.emit('safe', { reason: 'rescue' });
  }

  /* ── Entiteti ── */
  addActor(o: Pick<Actor, 'id' | 'kind' | 'name' | 'faction' | 'x' | 'z' | 'hp' | 'hostile' | 'range' | 'dmg'> & Partial<Actor>): Actor {
    const old = this.amap.get(o.id);
    if (old) return old;
    const a: Actor = { yaw: 0, st: 'idle', hidden: false, path: [], pi: 0, speed: 1.5, moving: 0, t: 1 + this.rng.next() * 5, acc: 0, think: 0, shootCd: 1, aimT: 0, seeT: 0, lostT: 0, seen: [0, 0], coverCd: 0, hurtT: 0, stuckT: 0, tries: 0, downT: 0, home: [o.x, o.z, o.yaw ?? 0], looted: false, poi: '', moveT: 0, maxHp: o.hp, px: o.x, pz: o.z, pyaw: o.yaw ?? 0, ...o };
    this.actors.push(a); this.amap.set(a.id, a);
    return a;
  }
  remove(id: string) { this.amap.delete(id); this.actors = this.actors.filter((a) => a.id !== id); }
  noise(x: number, z: number, r: number) {
    for (const a of this.actors) {
      const d = dist2(a.x, a.z, x, z);
      if (d > r || a.st === 'defeated' || a.st === 'surrender') continue;
      if (a.hostile && (a.st === 'idle' || a.st === 'wander')) { a.st = 'alert'; a.t = 1; a.seen = [x, z]; }
      else if (a.kind === 'human' && !a.foe && a.faction !== 'law' && !a.def?.critical && d < 35) this.act.scare(a, x, z);
      else if (a.faction === 'animal') this.act.scare(a, x, z);
    }
  }
  inCombat(): boolean {
    if (this.time - this.combat.lastHurt < 5) return true;
    const p = this.s.player.position;
    return this.actors.some((a) => (a.st === 'combat' || a.st === 'cover' || (a.st === 'alert' && a.hostile)) && dist2(a.x, a.z, p.x, p.z) < 75);
  }
  storyBusy() { return this.stage('m07', 's3') || this.stage('m07', 's4') || this.stage('m08', 's2') || this.active('m09') || this.s.escort['juniper'] === 'follow'; }
  shopRefusal(id: string): string | undefined {
    const d = SHOPS[id];
    if (!d) return 'No such shop.';
    if (this.s.law.wantedLevel >= 2) return "they turn you away while you're wanted";
    const h = this.hour();
    return h < d.open || h >= d.close ? `closed, open ${d.open}:00–${d.close}:00` : undefined;
  }

  /* ── Dijalog ── */
  talkCount(id: string) { return this.talks.get(id) ?? 0; }
  dialogueWith(id: string) { return this.dialogue?.actor === id; }
  openNode(id: string, actor = '') {
    const node = dynamicNode(this, id) ?? NODES[id];
    if (!node) { this.closeDialogue(); return; }
    this.dialogue = { node, id, actor: actor || this.dialogue?.actor || '' };
    node.onEnter?.(this);
    if (this.dialogue) this.bus.emit('dialogue', { open: true });
  }
  talkTo(a: Actor) {
    this.lastTalk = a; this.talkNext = null; if (a.def) met(this, a.def.id);
    this.bus.emit('sfx', { id: 'talk' });
    this.openNode(a.node ?? 'hub:' + a.id, a.id);
    this.talks.set(a.id, this.talkCount(a.id) + 1);
  }
  choices() { return (this.dialogue?.node.choices ?? []).filter((c) => !c.if || c.if(this)).map((c) => ({ c, why: c.need?.(this) })); }
  dialogueText() { const n = this.dialogue?.node; return n ? (typeof n.text === 'function' ? n.text(this) : n.text) : ''; }
  choose(i: number): boolean {
    const d = this.dialogue, ch = this.choices()[i];
    if (!d || !ch || ch.why) return false;
    const before = this.dialogue;
    ch.c.fx?.(this);
    if (this.dialogue !== before) return true; // učinak je već zatvorio ili zamijenio razgovor
    if (ch.c.to) this.openNode(ch.c.to, d.actor); else this.closeDialogue();
    return true;
  }
  closeDialogue() { if (!this.dialogue) return; this.dialogue = null; this.bus.emit('dialogue', { open: false }); }

  /* ── Interakcija ── */
  target(): Target | undefined {
    const pl = this.s.player, p = pl.position;
    if (pl.mounted || this.transition || this.downed || this.dialogue || this.seat) return undefined;
    let best: Target | undefined, bs = 1e9;
    const facing = (x: number, z: number, d: number) => { const a = Math.abs(wrapAngle(yawOf(x - p.x, z - p.z) - pl.yaw)); return d < 1.6 || a < 2 ? a * 0.5 : 99; };
    const here = this.world.buildingAt(p.x, p.z)?.id;
    for (const a of this.actors) {
      if (a.hidden || a.kind === 'rabbit' && a.st !== 'defeated') continue;
      const d = dist2(a.x, a.z, p.x, p.z);
      if (d > 3.1) continue;
      const loot = a.st === 'defeated' && !a.looted && (!!a.foe || a.faction === 'animal') || (a.st === 'surrender' && !!a.foe && !a.looted);
      const talk = a.kind === 'human' ? !a.hostile && a.st !== 'defeated' && a.st !== 'flee' && a.st !== 'escort' && a.st !== 'surrender' && (!!a.def || !!a.node) : a.id === 'juniper' && a.st === 'graze' && !this.s.escort['juniper'];
      if (!loot && !talk) continue;
      if (this.world.buildingAt(a.x, a.z)?.id !== here && d > 1.6) continue;
      const sc = d + facing(a.x, a.z, d) + (loot ? 0.6 : 0);
      if (sc < bs && sc < 20) { bs = sc; best = loot ? { kind: 'loot', actor: a, label: a.name, prompt: a.faction === 'animal' ? 'Take the hide' : 'Collect the supplies' } : { kind: 'talk', actor: a, label: a.name, prompt: a.kind === 'horse' ? 'Calm' : 'Talk' }; }
    }
    for (const o of OBJECTS) {
      const d = dist2(o.x, o.z, p.x, p.z);
      if (d > 2.4 || (o.if && !o.if(this))) continue;
      if (this.world.buildingAt(o.x, o.z)?.id !== here) continue;
      const sc = d + facing(o.x, o.z, d) - (o.main ? 1.2 : 0) + (o.id.startsWith('cash') ? 1.4 : 0);
      if (sc < bs && sc < 20) { bs = sc; best = { kind: 'obj', obj: o, label: o.name, prompt: o.prompt }; }
    }
    if (!best) for (let i = 0; i < SAGE.length; i++) {
      const [x, z] = SAGE[i]!;
      if (dist2(x, z, p.x, p.z) < 2 && this.cooldownReady('sage' + i)) best = { kind: 'obj', label: 'Valley Sage', prompt: 'Gather', obj: { id: 'sage' + i, name: 'Sage', prompt: 'Gather', x, z, model: 'herb', use: (g) => { if (g.give('sage', 1)) g.s.cooldowns['sage' + i] = g.minutes() + 1440; } } };
    }
    return best ?? this.wayside(p.x, p.z);
  }
  interact(): boolean {
    if (this.seat) { this.stand(); return true; }
    const t = this.target();
    if (!t) return false;
    if (t.kind === 'loot') { this.hand(t.actor.x, t.actor.z, 0.3); this.enc.loot(t.actor); return true; }
    if (t.kind === 'talk') {
      if (this.inCombat()) { this.toast('Now is not the time to talk.', 'warn'); return false; }
      const a = t.actor, d = a.def;
      if (d && a.folk) { // not everybody has time for everybody
        const no = refuses(this, d, !!(d as { post?: boolean }).post || TOPICS.some((q) => q.npc === d.id && q.if(this)) || Object.values(SHOPS).some((q) => q.keeper === d.id));
        if (no) { a.snub = this.time + 5; met(this, d.id); if (no === 'talk') this.bus.emit('bark', { id: a.id, name: a.name, text: say(this, d, 'busy', personaOf(d).tones.includes(toneOf(this, d)) && toneOf(this, d) !== 'warm' ? toneOf(this, d) : 'plain') }); else this.toast(`${a.name} ${a.moving > 0.3 ? 'walks on without a word.' : 'looks away and says nothing.'}`, 'info'); return true; }
      }
      this.talkTo(a); return true;
    }
    this.lastTalk = undefined;
    if (t.obj.id !== 'seat') this.hand(t.obj.x, t.obj.z, t.obj.id === 'door' ? 1.32 : t.obj.model === 'herb' ? 0.3 : t.obj.model === 'crate' ? 0.75 : t.obj.model === 'cash' || t.obj.model === 'book' || t.obj.model === 'paper' ? 0.95 : 1.12);
    t.obj.use(this);
    return true;
  }

  /* ── Konj ── */
  toggleMount(): boolean { if (this.transition) return false; return this.s.player.mounted ? this.dismount() : this.mount(); }
  /** Free standing place beside the horse. side 1 = the horse's left. */
  private flank(side: number, r = 0.95): [number, number] | undefined {
    const h = this.horse(), x = h.x + Math.cos(h.yaw) * side * r, z = h.z - Math.sin(h.yaw) * side * r;
    return this.world.walkable(x, z, 0.32) && this.world.waterDepth(x, z) < 0.9 ? [x, z] : undefined;
  }
  private mount(): boolean {
    const p = this.s.player, h = this.horse(), d = dist2(h.x, h.z, p.position.x, p.position.z);
    if (d > 2.8) { this.toast("Your horse isn't close enough. Press H to call it.", 'info'); return false; }
    const b = this.world.buildingAt(p.position.x, p.position.z);
    if (b && !b.horse) { this.toast('Step outside to mount.', 'info'); return false; }
    // The nearer flank wins; the other one is used when something blocks it.
    const near = Math.cos(h.yaw) * (p.position.x - h.x) - Math.sin(h.yaw) * (p.position.z - h.z) >= 0 ? 1 : -1;
    const side = (this.flank(near) ? near : this.flank(-near) ? -near : near) as 1 | -1, to = this.flank(side) ?? [p.position.x, p.position.z];
    h.mode = 'idle'; this.horsePath = []; this.horseSpeed = 0; this.playerSpeed = 0; p.weaponDrawn = false;
    this.transition = { kind: 'mount', t: 0, dur: 0.95 + Math.min(0.45, dist2(to[0], to[1], p.position.x, p.position.z) / 4), side, from: [p.position.x, p.position.z], to, cues: 0 };
    this.sfx('leather');
    return true;
  }
  private dismount(): boolean {
    const p = this.s.player, h = this.horse(), s = [1, -1].find((q) => this.flank(q, 1.15)) as 1 | -1 | undefined;
    if (!s) { const q = this.world.freeNear(h.x, h.z, 0.4, 2.2); if (!q || this.world.waterDepth(q[0], q[1]) > 0.9) { this.toast('You are too close to an obstacle to dismount safely.', 'warn'); return false; } this.transition = { kind: 'dismount', t: 0, dur: 0.9, side: 1, from: [h.x, h.z], to: q, cues: 0 }; }
    else this.transition = { kind: 'dismount', t: 0, dur: 0.9, side: s, from: [h.x, h.z], to: this.flank(s, 1.15)!, cues: 0 };
    p.weaponDrawn = false;
    return true;
  }
  /** Runs the transition. The rider changes place exactly once, at its end; each cue sounds once. */
  private transit(dt: number) {
    const t = this.transition!, p = this.s.player, h = this.horse();
    if (t.kind === 'dismount' && this.horseSpeed > 0.4) { this.ride(dt, { mx: 0, mz: 0, sprint: false, aim: false, aimYaw: 0 }); const q = this.flank(t.side, 1.15); if (q) t.to = q; t.from = [h.x, h.z]; return; }
    this.horseSpeed = 0; this.playerSpeed = 0; this.gait = 'idle';
    t.t += dt;
    const k = t.t / t.dur, cue = (n: number, at: number, id: string) => { if (k >= at && !(t.cues & n)) { t.cues |= n; this.bus.emit('sfx', { id, x: h.x, z: h.z }); } };
    if (t.kind === 'mount') {
      // Walk to the stirrup during the first third; the swing itself is animation only.
      const w = clamp(k / 0.35, 0, 1);
      p.position.x = lerp(t.from[0], t.to[0], w); p.position.z = lerp(t.from[1], t.to[1], w); p.yaw = turnTo(p.yaw, h.yaw - t.side * 1.1 * (1 - clamp((k - 0.35) / 0.4, 0, 1)), dt * 9);
      cue(1, 0.4, 'stirrup'); cue(2, 0.85, 'mount');
      if (k >= 1) { this.transition = null; p.mounted = true; h.mode = 'idle'; p.position.x = h.x; p.position.z = h.z; p.yaw = h.yaw; this.moveYaw = h.yaw; this.steady = 0; }
    } else {
      cue(1, 0.12, 'leather'); cue(2, 0.82, 'land');
      if (k >= 1) {
        const q = this.world.walkable(t.to[0], t.to[1], 0.38) ? t.to : this.world.freeNear(h.x, h.z, 0.4, 3);
        this.transition = null;
        if (!q) { this.toast('You are too close to an obstacle to dismount safely.', 'warn'); return; }
        p.mounted = false; p.position.x = q[0]; p.position.z = q[1]; p.yaw = h.yaw; h.mode = 'idle'; this.moveYaw = p.yaw;
      }
    }
  }
  /** Being hit before the rider is in the saddle breaks off mounting; the player simply stays on the ground. */
  cancelMount() { const t = this.transition; if (t?.kind === 'mount' && t.t / t.dur < 0.8) { this.transition = null; const p = this.s.player.position, q = this.world.freeNear(p.x, p.z, 0.4, 3); if (q) { p.x = q[0]; p.z = q[1]; } } }
  dismountForce() {
    this.transition = null;
    const p = this.s.player, h = this.horse();
    if (!p.mounted) return;
    p.mounted = false; this.horseSpeed = 0; h.mode = 'idle';
    const q = this.flank(1, 1.15) ?? this.flank(-1, 1.15) ?? this.world.freeNear(h.x, h.z, 0.4, 4);
    if (q) { p.position.x = q[0]; p.position.z = q[1]; p.position.y = this.world.ground(q[0], q[1]); }
    this.syncPrev();
  }
  callHorse(): string {
    const p = this.s.player, h = this.horse(), d = dist2(h.x, h.z, p.position.x, p.position.z);
    if (p.mounted || this.transition || this.callCd > 0) return '';
    this.callCd = 1.4;
    this.sfx('whistle');
    if (d <= 130 + h.bond * 0.5) this.neighAt = this.time + 0.75 + Math.min(1.1, d / 70);
    if (d < 2.4) return this.say('Your horse is already beside you.');
    if (d <= 130 + h.bond * 0.5) { h.mode = 'follow'; this.horseThink = 0; this.horseStuck = 0; return this.say(HORSES[h.type].name + ' is on the way.'); }
    if (this.inCombat()) return this.say("Your horse can't hear you. Try again once the danger has passed.");
    const q = this.nearHitch(); h.x = q[0]; h.z = q[1]; h.mode = 'idle';
    const poi = POIS.reduce((a, b) => (dist2(b.x, b.z, q[0], q[1]) < dist2(a.x, a.z, q[0], q[1]) ? b : a));
    return this.say(`Your horse is too far away. It is waiting at the hitching post in ${poi.name} (see the map).`);
  }
  private say(t: string) { this.toast(t, 'info'); return t; }
  private updateHorse(dt: number) {
    const h = this.horse(), p = this.s.player, max = HORSES[h.type].stamina;
    this.callCd = Math.max(0, this.callCd - dt);
    if (this.neighAt && this.time >= this.neighAt) { this.neighAt = 0; this.bus.emit('sfx', { id: dist2(h.x, h.z, p.position.x, p.position.z) > 12 ? 'neigh' : 'snort', x: h.x, z: h.z }); }
    this.gait = this.flatOut > 2.2 && this.horseSpeed > HORSES[h.type].speed * 1.03 ? 'sprint' : gaitFor(this.horseSpeed); this.gaitPhase = (this.gaitPhase + (this.horseSpeed * dt) / STRIDE[this.gait]) % 1024;
    if (p.mounted) return;
    h.stamina = Math.min(max, h.stamina + 9 * dt);
    this.horseSpeed = 0;
    if (h.mode !== 'follow') return;
    const d = dist2(h.x, h.z, p.position.x, p.position.z);
    if (d < 2.1) { h.mode = 'idle'; this.horsePath = []; return; }
    this.horseThink -= dt;
    if (this.horseThink <= 0 || !this.horsePath.length) { this.horseThink = 1.2; this.horsePath = this.nav.find(h.x, h.z, p.position.x, p.position.z) ?? [[p.position.x, p.position.z]]; }
    const speed = d > 20 ? 10 : d > 8 ? 6.5 : 4;
    let [tx, tz] = this.horsePath[0] ?? [p.position.x, p.position.z];
    if (dist2(h.x, h.z, tx, tz) < 1.2 && this.horsePath.length > 1) { this.horsePath.shift(); [tx, tz] = this.horsePath[0]!; }
    const yaw = yawOf(tx - h.x, tz - h.z);
    h.yaw = turnTo(h.yaw, yaw, dt * 6);
    const ox = h.x, oz = h.z;
    const [x, z] = this.world.move(h.x, h.z, Math.sin(yaw) * speed * dt, Math.cos(yaw) * speed * dt, 0.75, true);
    h.x = x; h.z = z; this.horseSpeed = dist2(ox, oz, x, z) / dt;
    if (this.horseSpeed < speed * 0.3) this.horseStuck += dt; else this.horseStuck = Math.max(0, this.horseStuck - dt * 0.5);
    if (this.horseStuck > 4) {
      this.horseStuck = 0;
      const a = p.yaw + Math.PI, q = this.world.freeNear(p.position.x + Math.sin(a) * 9, p.position.z + Math.cos(a) * 9, 0.95, 8);
      if (q && !this.inCombat() && !this.world.buildingAt(q[0], q[1])) { h.x = q[0]; h.z = q[1]; this.debug.push('horse: fallback'); } else h.mode = 'idle';
    }
  }

  /* ── Glavni korak ── */
  syncPrev() { const p = this.s.player, h = this.horse(); this.prev = { x: p.position.x, z: p.position.z, yaw: p.yaw, hx: h.x, hz: h.z, hyaw: h.yaw }; }
  dodge(): boolean {
    const p = this.s.player, c = this.combat;
    if (this.transition || p.mounted || c.dodgeCd > 0 || p.stamina < 18 || this.downed) return false;
    p.stamina -= 18; c.dodge = 0.42; c.dodgeCd = 1.3; this.restT = 0; c.dodgeDir = [Math.sin(this.moveYaw), Math.cos(this.moveYaw)];
    this.sfx('dodge');
    return true;
  }
  toggleWeapon() { this.s.player.weaponDrawn = !this.s.player.weaponDrawn; this.sfx('cloth'); }

  update(dt: number, it: Intent) {
    if (this.downed) return;
    this.syncPrev();
    this.time += dt; this.s.world.playSeconds += dt;
    this.advance(dt); // 1 virtualna minuta po stvarnoj sekundi
    const p = this.s.player;
    p.tonicCd = Math.max(0, p.tonicCd - dt);
    if (it.aim && !p.weaponDrawn) p.weaponDrawn = true;
    this.combat.update(dt);
    this.updateHorse(dt);
    this.well.update(dt);
    if (this.seat) { if (Math.hypot(it.mx, it.mz) > 0.15 || it.aim) this.stand(); else { this.playerSpeed = 0; p.stamina = Math.min(100, p.stamina + 22 * dt); } }
    if (this.transition) this.transit(dt); else if (this.seat) this.playerSpeed = 0; else if (p.mounted) this.ride(dt, it); else this.onFoot(dt, it);
    p.position.y = this.world.ground(p.position.x, p.position.z);
    if (!Number.isFinite(p.position.x + p.position.z)) { Object.assign(p.position, p.lastSafePosition); this.debug.push('NaN position corrected'); }
    this.act.update(dt); this.life.update(dt); this.tables.update(dt);
    this.law.update(dt);
    this.enc.update(dt);
    this.places(dt);
    if (this.cpPending && !this.inCombat() && !this.dialogue) { this.checkpoint = structuredClone(this.s); const r = this.cpPending; this.cpPending = ''; this.bus.emit('safe', { reason: r }); }
    this.s.world.rng = this.rng.s;
  }
  requestCheckpoint(r: string) { this.cpPending = r; }

  private slopeFactor(x: number, z: number, dx: number, dz: number) {
    const f = this.world.waterDepth(x, z) > 0.25 ? 0.6 : 1, s = this.world.ground(x + dx, z + dz) - this.world.ground(x, z);
    return f * clamp(1 - Math.max(0, s - 0.25) * 0.7, 0.45, 1) * (this.s.world.weather === 'rain' && this.world.terrain.roadAt(x, z) > 6 ? 0.95 : 1);
  }
  private onFoot(dt: number, it: Intent) {
    const p = this.s.player, len = Math.min(1, Math.hypot(it.mx, it.mz)), c = this.combat;
    if (p.stamina < 8) this.sprintLock = true;
    if (p.stamina > 20) this.sprintLock = false;
    const sprint = it.sprint && len > 0.3 && !this.sprintLock && !it.aim && c.reloadLeft <= 0;
    let want = len * (sprint ? 5.5 : it.aim ? 2.1 : it.walk ? 1.8 : 3.5);
    if (len > 0.01) this.moveYaw = yawOf(it.mx, it.mz);
    // The body has momentum: the legs push the velocity toward what is asked, so starts, stops and turns take a step or two
    const V = this.vel, now = Math.hypot(V[0], V[1]); if (this.playerSpeed < 0.01) V[0] = V[1] = 0; else if (now > this.playerSpeed + 0.01) { V[0] *= this.playerSpeed / now; V[1] *= this.playerSpeed / now; }
    const off = Math.abs(wrapAngle(this.moveYaw - p.yaw));
    // From a standstill the body turns on its feet first; at a run a sharp turn is braked, then pushed off again
    if (len > 0.01 && !it.aim && off > 1.25 && this.playerSpeed < 2.2) want = Math.min(want, 0.55);
    if (c.dodge > 0) { want = 7.5; const d = yawOf(c.dodgeDir[0], c.dodgeDir[1]); V[0] = Math.sin(d) * want; V[1] = Math.cos(d) * want; }
    else {
      const tx = Math.sin(this.moveYaw) * want, tz = Math.cos(this.moveYaw) * want, dx = tx - V[0], dz = tz - V[1], dl = Math.hypot(dx, dz), slow = V[0] * dx + V[1] * dz < 0;
      const a = (want < 0.05 ? 11 : slow ? 13 : 7.5) * (this.inWater ? 0.6 : 1) * dt; if (dl <= a) { V[0] = tx; V[1] = tz; } else { V[0] += (dx / dl) * a; V[1] += (dz / dl) * a; }
    }
    this.playerSpeed = Math.hypot(V[0], V[1]); const dir = this.playerSpeed > 0.02 ? yawOf(V[0], V[1]) : this.moveYaw;
    if (sprint) { p.stamina = Math.max(0, p.stamina - 10 * dt); this.restT = 0; } else { this.restT += dt; if (this.restT > 0.7) p.stamina = Math.min(100, p.stamina + 18 * this.well.staminaRegenMultiplier() * dt); }
    if (this.dialogue?.actor && this.lastTalk && !this.lastTalk.hidden) p.yaw = turnTo(p.yaw, yawOf(this.lastTalk.x - p.position.x, this.lastTalk.z - p.position.z), dt * 6);
    else if (it.aim) p.yaw = turnTo(p.yaw, it.aimYaw, dt * 14); else if (len > 0.01) p.yaw = turnTo(p.yaw, this.moveYaw, dt * lerp(9.5, 6.5, clamp((this.playerSpeed - 2) / 3.5, 0, 1)));
    if (this.playerSpeed > 0.02) {
      const sx = Math.sin(dir), sz = Math.cos(dir), v = this.playerSpeed * this.slopeFactor(p.position.x, p.position.z, sx, sz) * dt;
      let [x, z] = this.world.move(p.position.x, p.position.z, sx * v, sz * v, 0.38);
      // Likovi i vlastiti konj
      let touch = false; // whoever cannot get out of the way is squeezed past after a moment, so nobody can lock the player in
      for (const a of this.actors) if (!a.hidden && a.st !== 'defeated' && a.st !== 'escort' && a.st !== 'surrender' && Math.abs(a.x - x) < 1 && Math.abs(a.z - z) < 1) {
        const d = dist2(a.x, a.z, x, z), soft = !!a.folk && a.st !== 'flee', R = a.kind === 'horse' ? 0.9 : soft ? 0.36 : 0.62;
        // Townspeople who stand or walk in the way step aside, so a crowd never closes a porch or a door
        if (soft && d < 0.62 && !['sit', 'drink', 'bar', 'cards', 'piano'].includes(a.act ?? '')) { const s = (a.x - x) * sz - (a.z - z) * sx >= 0 ? 1 : -1, k = Math.min(0.62 - d, dt * 1.7), q = this.world.move(a.x, a.z, (sz * s * 0.8 + sx * 0.35) * k, (-sx * s * 0.8 + sz * 0.35) * k, 0.28); a.x = q[0]; a.z = q[1]; if (a.st === 'idle') a.st = 'travel'; }
        if (d < R && !a.hostile && a.kind === 'human') { touch = true; if (this.squeeze > 0.35) continue; }
        if (d < R && d > 0.01) { const q = this.world.move(x, z, ((x - a.x) / d) * (R - d), ((z - a.z) / d) * (R - d), 0.38); x = q[0]; z = q[1]; } }
      const h = this.horse(), hd = dist2(h.x, h.z, x, z);
      if (hd < 0.85 && hd > 0.01) { const q = this.world.move(x, z, ((x - h.x) / hd) * (0.85 - hd), ((z - h.z) / hd) * (0.85 - hd), 0.38); x = q[0]; z = q[1]; }
      const m = dist2(x, z, p.position.x, p.position.z); this.squeeze = touch ? Math.min(1.2, this.squeeze + (m < v * 0.55 || this.squeeze > 0.35 ? dt : -dt)) : Math.max(0, this.squeeze - dt * 3); if (this.squeeze < 0) this.squeeze = 0;
      // Along a wall only what is left of the motion counts, so the legs never run on the spot
      if (m < v * 0.75) { const k = Math.max(m / Math.max(v, 1e-6), want > 0 && m > 1e-4 ? 0.25 : 0); V[0] *= k; V[1] *= k; this.playerSpeed *= k; }
      p.position.x = x; p.position.z = z;
    }
    this.inWater = this.world.waterDepth(p.position.x, p.position.z) > 0.2;
  }
  private ride(dt: number, it: Intent) {
    const p = this.s.player, h = this.horse(), d = HORSES[h.type], len = Math.min(1, Math.hypot(it.mx, it.mz));
    const ctrl = d.handling * (1 + h.bond * 0.0015);
    if (h.stamina < 8) this.sprintLock = true;
    if (h.stamina > d.stamina * 0.25) this.sprintLock = false;
    const gallop = it.sprint && len > 0.3 && !this.sprintLock;
    // Walk on request, trot when setting off or with a half-pushed stick, canter once under way, gallop on demand.
    this.steady = len > 0.6 && !it.walk ? this.steady + dt : 0;
    this.flatOut = gallop && this.horseSpeed > d.speed * 0.9 && h.stamina > d.stamina * 0.2 ? this.flatOut + dt : 0; const all = this.flatOut > 2.2;
    let want = len < 0.1 ? 0 : gallop ? d.speed * (all ? 1.14 : 1) : it.walk ? 1.9 : len < 0.6 || this.steady < 0.7 ? 4.2 : 7;
    this.aheadT -= dt;
    if (this.aheadT <= 0) { // Look a stride ahead a few times a second and ease off before walls, trees and drops.
      this.aheadT = 0.12; this.aheadCap = 99;
      const sx = Math.sin(h.yaw), sz = Math.cos(h.yaw), clear = (q: number) => this.world.walkable(h.x + sx * q, h.z + sz * q, 0.5);
      if (this.horseSpeed > 8 && !clear(Math.min(7, this.horseSpeed * 0.6))) this.aheadCap = 7; if (this.horseSpeed > 3.5 && !clear(2.6)) this.aheadCap = 3.4;
    }
    want = Math.min(want, this.aheadCap);
    if (gallop) h.stamina = Math.max(0, h.stamina - (all ? 17 : 12) * dt); else h.stamina = Math.min(d.stamina, h.stamina + (want > 3 ? 5 : want ? 7 : 10) * dt);
    if (len > 0.1) { this.moveYaw = yawOf(it.mx, it.mz); h.yaw = turnTo(h.yaw, this.moveYaw, dt * (3.6 - this.horseSpeed * 0.12) * ctrl); }
    const off = Math.abs(wrapAngle(this.moveYaw - h.yaw)), eff = want * (off > 1.2 ? 0.45 : 1);
    this.horseSpeed = eff > this.horseSpeed ? Math.min(eff, this.horseSpeed + 5.5 * dt) : Math.max(eff, this.horseSpeed - (want ? 9 : 12) * dt);
    if (this.horseSpeed > 0.02) {
      const sx = Math.sin(h.yaw), sz = Math.cos(h.yaw), v = this.horseSpeed * this.slopeFactor(h.x, h.z, sx, sz) * dt;
      const [x, z] = this.world.move(h.x, h.z, sx * v, sz * v, 0.75, true);
      const m = dist2(x, z, h.x, h.z);
      if (m < v * 0.35) this.horseSpeed = Math.min(this.horseSpeed, 2.5);
      h.x = x; h.z = z;
      const b = this.world.buildingAt(x, z);
      if (this.horseSpeed > 6 && !b) for (const a of this.actors) if (a.kind === 'human' && !a.foe && a.st !== 'defeated' && a.st !== 'escort' && !a.def?.critical && dist2(a.x, a.z, x, z) < 3) { this.act.scare(a, x, z); a.t = 2.5; }
    }
    this.playerSpeed = this.horseSpeed;
    p.position.x = h.x; p.position.z = h.z; p.yaw = it.aim ? it.aimYaw : h.yaw;
    this.restT += dt; if (this.restT > 0.7) p.stamina = Math.min(100, p.stamina + 18 * this.well.staminaRegenMultiplier() * dt);
    this.inWater = this.world.waterDepth(h.x, h.z) > 0.2;
  }
  private places(dt: number) {
    const p = this.s.player;
    this.safeT -= dt; this.boundT -= dt;
    if (Math.max(Math.abs(p.position.x), Math.abs(p.position.z)) > WORLD.playable - 25 && this.boundT <= 0) { this.boundT = 12; this.toast('Impassable slopes lie ahead. The county ends here, so turn back.', 'warn'); }
    if (this.safeT > 0) return;
    this.safeT = 0.5;
    if (this.world.walkable(p.position.x, p.position.z, 0.4) && !this.inWater) Object.assign(p.lastSafePosition, p.position);
    for (const q of POIS) if (dist2(p.position.x, p.position.z, q.x, q.z) < q.r * 0.95 || (q.kind !== 'town' && dist2(p.position.x, p.position.z, q.safe[0], q.safe[1]) < 12)) {
      if (!p.discoveredPoIs.includes(q.id)) { p.discoveredPoIs.push(q.id); this.toast('Discovered: ' + q.name, 'quest'); this.moneyOnce('poi:' + q.id, 100, 'Exploration'); this.requestCheckpoint('poi:' + q.id); }
      this.emit('loc:' + q.id);
    }
    const land = regionId(p.position.x, p.position.z); if (land && !this.flag('region_' + land)) { const r = REGIONS.find((q) => q.id === land)!; this.setFlag('region_' + land); this.toast('New country: ' + r.name, 'quest'); this.moneyOnce('region:' + land, 300, 'Exploration'); }
    const w = this.s.waypoint;
    if (w && dist2(w.x, w.z, p.position.x, p.position.z) < 10) { this.s.waypoint = null; this.toast('You have arrived.', 'info'); }
  }
  /** Broj zgrada s interijerom – koristi ga UI karte. */
  static services = BUILDINGS.filter((b) => b.enter && b.name);
  questDef(id: string) { return QUESTS[id]; }
  interp(a: number) { const p = this.s.player, h = this.horse(), q = this.prev; return { x: lerp(q.x, p.position.x, a), z: lerp(q.z, p.position.z, a), yaw: q.yaw + wrapAngle(p.yaw - q.yaw) * a, hx: lerp(q.hx, h.x, a), hz: lerp(q.hz, h.z, a), hyaw: q.hyaw + wrapAngle(h.yaw - q.hyaw) * a }; }
}
