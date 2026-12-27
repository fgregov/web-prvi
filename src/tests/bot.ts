import fs from 'node:fs';
import { newGameState, type GameState } from '../state';
import { Sim } from '../systems/Sim';
import { NO_INTENT } from '../systems/types';
import { Nav } from '../world/nav';
import { World } from '../world/World';
import { POIS } from '../world/worldDefinition';
import { OBJECTS } from '../content/objects';

export const world = new World();
export const nav = new Nav(world);
export const DT = 1 / 30;

/** Igra kroz ista pravila kao igrač: samo namjere kretanja, E/F/H, izbori i pucnji. Ne mijenja stanje izravno. */
export class Bot {
  g: Sim;
  downs = 0;
  constructor(s: GameState = newGameState(1871), public peaceful = false) { this.g = new Sim(world, nav, s); }
  get p() { return this.g.s.player.position; }
  dist(x: number, z: number) { return Math.hypot(this.p.x - x, this.p.z - z); }
  t0 = performance.now(); maxMs = 25000;
  tick(mx = 0, mz = 0, sprint = false) { if (performance.now() - this.t0 > this.maxMs) throw new Error('Bot timeout ' + [this.p.x, this.p.z, this.g.time, this.g.s.player.mounted, JSON.stringify(this.g.actors.filter((a) => a.enc).map((a) => [a.id, a.st, a.x | 0, a.z | 0]))].join(' ')); this.g.update(DT, { ...NO_INTENT, mx, mz, sprint }); this.check(); }
  wait(sec: number) { for (let i = 0; i < sec / DT; i++) { this.fightStep(); this.tick(); } }
  check() {
    const g = this.g, pl = g.s.player;
    if (!Number.isFinite(pl.position.x + pl.position.y + pl.position.z)) throw new Error('NaN');
    if (pl.hp < 0 || pl.hp > 100 || pl.stamina < 0 || pl.stamina > 100 || !Number.isInteger(pl.moneyCents) || pl.moneyCents < 0 || pl.reserveAmmo < 0) throw new Error('Player invariant');
    const a = g.combat.ammo().currentAmmo; if (a < 0 || a > g.combat.weapon().cap) throw new Error('Ammo invariant');
    if (g.downed) { this.downs++; if (this.downs > 6) throw new Error('Bot was downed too often'); g.rescue(); }
  }
  /** Ako netko napada, okreni se i pucaj; koristi zavoje. */
  fightStep(): boolean {
    const g = this.g, foes = g.actors.filter((a) => a.hostile && a.st !== 'defeated' && (a.st === 'combat' || a.st === 'alert' || a.st === 'cover') && this.dist(a.x, a.z) < 60);
    if (!foes.length || this.peaceful) return false;
    if (g.s.player.hp < 55) g.eco.use('bandage');
    const f = foes.sort((a, b) => this.dist(a.x, a.z) - this.dist(b.x, b.z))[0]!;
    if (!world.los(this.p.x, this.p.z, f.x, f.z)) return false;
    g.s.player.weaponDrawn = true;
    if (this.dist(f.x, f.z) < 26) { g.combat.fire([f.x, world.ground(f.x, f.z) + 1.1, f.z]); return true; }
    return false;
  }
  fightAll(id: string, max = 120) {
    const g = this.g;
    let path: [number, number][] = [];
    for (let t = 0; t < max / DT; t++) {
      const f = g.actors.filter((a) => a.enc === id && a.hostile && a.st !== 'defeated').sort((a, b) => this.dist(a.x, a.z) - this.dist(b.x, b.z))[0];
      if (!f) return;
      this.fightStep();
      if (this.dist(f.x, f.z) <= 16 && world.los(this.p.x, this.p.z, f.x, f.z)) { path = []; this.tick(); continue; }
      if (t % 45 === 0 || !path.length) path = nav.find(this.p.x, this.p.z, f.x, f.z) ?? [];
      const n = path[0];
      if (!n) { this.tick(); continue; }
      const d = this.dist(n[0], n[1]) || 1;
      if (d < 0.7) { path.shift(); continue; }
      this.tick((n[0] - this.p.x) / d, (n[1] - this.p.z) / d);
    }
    throw new Error('Borba ' + id + ' nije završila: ' + g.actors.filter((a) => a.enc === id).map((a) => [a.id, a.st, a.hp, a.x.toFixed(0), a.z.toFixed(0)].join(',')).join(' | ') + ` igrač ${this.p.x.toFixed(0)},${this.p.z.toFixed(0)}`);
  }
  walk(x: number, z: number, near = 1.2, sprint = true) {
    for (let tries = 0; tries < 6; tries++) { if (process.env.BOTLOG && tries > 2) fs.writeSync(2, ['PROG retry', x, z, this.p.x, this.p.z, this.g.s.player.mounted, tries, '\n'].join(' '));
      const path = nav.find(this.p.x, this.p.z, x, z) ?? [[x, z] as [number, number]];
      for (const [tx, tz] of path) {
        const last = tx === path[path.length - 1]![0];
        let stuck = 0, n = 0; const cap = (this.dist(tx, tz) / 1.2 + 6) / DT;
        while (this.dist(tx, tz) > (this.g.s.player.mounted ? 2.6 : last ? 0.5 : 0.7)) {
          if (this.dist(x, z) <= near) break;
          const d = this.dist(tx, tz), bx = this.p.x, bz = this.p.z;
          this.fightStep();
          this.tick((tx - bx) / d, (tz - bz) / d, sprint);
          if (Math.hypot(this.p.x - bx, this.p.z - bz) < 0.01) { if (++stuck > 45) break; } else if (++n > cap) { stuck = 99; break; } else stuck = Math.max(0, stuck - 1);
        }
        if (stuck > 45) break;
      }
      if (this.dist(x, z) <= Math.max(near, 1.5)) return;
      if (this.g.s.player.mounted && this.dist(x, z) < 6) return;
    }
    throw new Error(`Nedostupno: ${x.toFixed(0)},${z.toFixed(0)}; igrač na ${this.p.x.toFixed(1)},${this.p.z.toFixed(1)}`);
  }
  travel(poi: string) {
    const g = this.g, q = POIS.find((a) => a.id === poi)!;
    if (this.dist(q.x, q.z) < q.r) return;
    if (!g.s.player.mounted) {
      const cur = world.poiAt(this.p.x, this.p.z, 8);
      if (cur) this.walk(cur.safe[0], cur.safe[1], 3);
      g.callHorse();
      for (let i = 0; i < 25 / DT && Math.hypot(g.horse().x - this.p.x, g.horse().z - this.p.z) > 2.4; i++) { this.fightStep(); this.tick(); }
      if (!g.toggleMount()) { this.walk(g.horse().x, g.horse().z, 2.2); g.toggleMount(); }
      for (let i = 0; i < 90 && g.transition; i++) this.tick();
    }
    this.walk(q.safe[0], q.safe[1], 4);
    if (g.s.player.mounted) { this.wait(1); for (let i = 0; i < 90 && g.s.player.mounted; i++) if (!g.toggleMount()) this.tick(g.transition ? 0 : 1, 0); }
  }
  settle() { this.g.s.player.weaponDrawn = false; for (let i = 0; i < 40 / DT && this.g.inCombat(); i++) { this.fightStep(); this.tick(); } this.g.s.player.weaponDrawn = false; }
  /** Priđi NPC-ju, pritisni E i biraj odgovore čiji tekst sadrži navedene dijelove. */
  talk(id: string, picks: string[]) {
    const g = this.g;
    for (let t = 0; t < 12; t++) {
      let a = g.actor(id);
      for (let i = 0; !a && i < 60; i++) { this.tick(); a = g.actor(id); }
      if (!a) throw new Error('No NPC ' + id);
      this.settle();
      if (this.dist(a.x, a.z) > 2.4) this.walk(a.x, a.z, 2.3);
      for (let i = 0; i < 45; i++) { const d = this.dist(a.x, a.z) || 1, q = g.target(); if (q?.kind === 'talk' && (q.actor.id === id || i > 30)) break; this.tick(((a.x - this.p.x) / d) * 0.4, ((a.z - this.p.z) / d) * 0.4); }
      const tg = g.target();
      if (tg?.kind === 'talk' && tg.actor.id === id && g.interact()) break;
      this.wait(1);
      if (t === 11) throw new Error(`Razgovor s ${id} nije moguć; meta: ${tg?.label}; st=${a.st} d=${this.dist(a.x, a.z).toFixed(1)}`);
    }
    // The shop may open while the bot is still walking to it, so its choice is read from the dialogue itself
    if (picks[0] === '*') picks = g.choices().some((c) => c.c.t.includes('Are you trading')) ? ['Are you trading', 'Wait until'] : ['your goods'];
    for (const k of picks) this.pick(k);
    this.finish();
  }
  pick(k: string) {
    const ch = this.g.choices(), i = ch.findIndex((c) => c.c.t.includes(k));
    if (i < 0 || ch[i]!.why) throw new Error(`Izbor „${k}” nije dostupan (${ch.map((c) => c.c.t + (c.why ? ' [' + c.why + ']' : '')).join(' | ')})`);
    this.g.choose(i);
  }
  /** Ravnomjerno klikaj prvi izbor dok razgovor ne završi. */
  finish() { for (let i = 0; i < 12 && this.g.dialogue; i++) { if (this.g.dialogue.id.startsWith('hub:')) { this.g.closeDialogue(); return; } const c = this.g.choices().findIndex((x) => !x.why); this.g.choose(c); } }
  /** Kupnja kod Ade, uključujući čekanje otvaranja ako je zatvoreno. */
  shop() {
    const g = this.g;
    this.talk('ada', ['*']);
    for (let i = 0; i < 5; i++) if (g.s.player.reserveAmmo < 60) g.eco.buy('miller', 'ammo');
    for (let i = 0; i < 3; i++) if (g.count('bandage') < 4) g.eco.buy('miller', 'bandage');
  }
  use2(id: string, picks: string[]) { const o = OBJECTS.find((x) => x.id === id)!; this.settle(); this.walk(o.x, o.z + 1.4, 0.5); const at = () => { const q = this.g.target(); return q?.kind === 'obj' && q.obj.id === id; }; for (let i = 0; i < 60 && this.dist(o.x, o.z) > 0.9 && !at(); i++) this.tick(0, -0.5); for (let i = 0; i < 600; i++) { const q = this.g.target(); if (q?.kind === 'obj' && q.obj.id === id) break; this.tick(); } if (!this.g.interact()) throw new Error('Objekt ' + id); for (const k of picks) this.pick(k); this.g.closeDialogue(); }
  use(id: string) {
    const o = OBJECTS.find((x) => x.id === id)!;
    this.settle();
    this.walk(o.x, o.z, 1.7);
    for (let i = 0; i < 10; i++) { const t = this.g.target(); if (t?.kind === 'obj' && t.obj.id === id) { this.g.interact(); this.finish(); return; } const d = this.dist(o.x, o.z) || 1; this.tick(((o.x - this.p.x) / d) * 0.5, ((o.z - this.p.z) / d) * 0.5); }
    const t = this.g.target();
    throw new Error(`Objekt ${id} nije dostupan; meta ${t?.label}; d=${this.dist(o.x, o.z).toFixed(2)}`);
  }
}
export type Route = { law: boolean; m02: 'a' | 'b'; protect: boolean; jonah: boolean; confront: 'arrest' | 'exposed' | 'revenge'; final: 'public' | 'law' | 'community' };
/** Cijela kampanja kroz stvarne događaje. */
export function playCampaign(b: Bot, r: Route) {
  const g = b.g, need = (q: string) => { if (process.env.BOTLOG) fs.writeSync(2, ['PROG', q, g.time.toFixed(0), Math.round(performance.now()), '\n'].join(' ')); if (!g.done(q)) throw new Error(`${q} nije dovršena; etapa ${g.s.quests[q]?.stageId}`); };
  b.travel('last_ember'); b.wait(1);
  b.talk('miriam', ['Eleanor']); b.use('envelope'); need('m01');
  b.travel('copper_bend');
  if (r.m02 === 'a') { b.talk('clara', ['mentioned', 'Only if', 'permission']); b.use('ledger'); }
  else { b.talk('clara', ['mentioned', 'Only if', 'another record']); b.walk(359, -440, 3); b.fightAll('m02_guard'); b.use('freight'); }
  b.talk('clara', ['the copy', r.protect ? 'Nobody will' : 'tell the truth']); need('m02');
  b.travel('mercy_station');
  b.talk('amos', ['Clara']); b.talk('lottie', ['Amos', r.protect ? 'what you need' : 'know more']);
  for (const o of ['sup_blanket', 'sup_oil', 'sup_med']) b.use(o);
  b.talk('lottie', ['I brought']); need('m03');
  b.travel('last_ember'); b.talk('ben', ['Amos']); b.shop();
  b.travel('willow_crossing'); b.use('track1'); b.use('track2');
  b.talk('juniper', ["Let's go"]); b.walk(-462, -340, 2, false); for (let i = 0; i < 60 && !g.stage('m04', 's4'); i++) b.wait(1); if (!g.stage('m04', 's4')) { const j = g.actor('juniper')!; throw new Error('Juniper: ' + [j.x, j.z, j.st, g.s.escort['juniper'], j.path.length, b.p.x, b.p.z, g.s.quests['m04']!.stageId, JSON.stringify(g.s.quests['m04']!.objectiveProgress), g.debug.join(';')].join(' ')); }
  b.talk('ruth', ['Juniper']); need('m04');
  b.travel('ashfall');
  if (r.jonah) b.talk('jonah', ['in Ashfall', 'Do it for']);
  else { b.g.s.player.weaponDrawn = true; b.walk(526, 311, 4); b.fightAll('m05_smugglers'); }
  b.use('order');
  b.travel('last_ember'); b.talk('nora', ['this seal', r.law ? 'giving it to you' : 'holding on']); need('m05');
  b.travel('pineglass'); b.use('msg_ridge');
  b.travel('crows_rest'); b.use('msg_grave'); b.use('station_box');
  b.travel('last_ember'); b.talk('miriam', ['Eleanor is at']); need('m06'); b.shop();
  b.travel('mercy_station'); b.talk('amos', ['ready', r.law ? 'With the sheriff' : 'Quietly']);
  b.travel('gray_lantern');
  if (r.law) b.talk('nora', ["It's time"]); else b.use('side_gate');
  b.wait(1); b.settle();
  if (g.s.encounters['x'] === undefined) { b.walk(604, -100, 3); b.fightAll(r.law ? 'm07_law' : 'm07_night'); }
  b.talk('eleanor', ['Eleanor']);
  for (let i = 0; i < 120 && !g.stage('m07', 's5'); i++) { b.wait(1); }
  if (!g.stage('m07', 's5')) throw new Error('Pratnja zapela: ' + JSON.stringify(g.s.escort) + ['daniel','pearl'].map((q) => { const a = g.actor(q)!; return [q, a.st, a.x, a.z, a.t, a.tries, a.path.length, a.pi, a.stuckT, JSON.stringify(a.path)].join(',') }).join(' | '));
  b.talk('amos', ['Is that everyone']); need('m07');
  b.use('ledger6');
  b.talk('silas', ["It's over", { arrest: 'under arrest', exposed: 'My name', revenge: 'Eleanor' }[r.confront]]);
  if (r.confront === 'revenge') for (let i = 0; i < 6 && g.s.campaign.confrontationOutcome === 'none'; i++) { b.travel('gray_lantern'); b.walk(612, -80, 4); b.wait(1); b.fightAll('m08_fight'); }
  b.talk({ public: 'eleanor', law: 'nora', community: 'amos' }[r.final], ['originals']); need('m08');
  b.travel('last_ember'); b.wait(2);
  b.talk('eleanor', ["Let's begin", 'listening', 'Go on', 'copies to decide', { public: 'independent', law: 'The court', community: 'Mercy' }[r.final], 'So be it']);
  b.talk('amos', ['wanted a word', 'now', 'tomorrow']); need('m09');
}
