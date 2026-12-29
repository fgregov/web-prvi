import { BARKS, FOLK, type FolkDef } from '../content/folk';
import { STATION, prepareStations, stationsFor, type Act, type Station } from '../content/stations';
import { dist2, turnTo } from '../core/math';
import { hashStr } from '../core/rng';
import { BUILDINGS, L, PENS } from '../world/layout';
import { POIS, type Poi } from '../world/worldDefinition';
import type { Sim } from './Sim';
import type { Actor } from './types';

export type Density = 'low' | 'medium' | 'high' | 'ultra' | 'cinematic';
const SHARE: Record<Density, number> = { low: 0.88, medium: 1, high: 1, ultra: 1, cinematic: 1 };
const NEAR = 215, FAR = 250;
interface Reservation { by: string; until: number }

/**
 * Daily life of ordinary residents. Far from the player they exist only as a schedule; when the
 * player comes near they appear at the place that schedule gives them, reserve a real work spot
 * and act it out. One spot can only ever be held by one person.
 */
export class LifeSystem {
  readonly reserved = new Map<string, Reservation>();
  density: Density = 'high';
  private t = 0; private budget = 2; private barkCd = 6; private n = 0; private travelCd = 4;
  private folkById = new Map(FOLK.map((f) => [f.id, f]));
  private byPoi = new Map<string, FolkDef[]>();
  constructor(private g: Sim) { prepareStations(g.world); for (const f of FOLK) { const l = this.byPoi.get(f.poi); if (l) l.push(f); else this.byPoi.set(f.poi, [f]); } }

  /* ── Reservations ── */
  reserve(station: string, by: string, minutes: number): boolean {
    const now = this.g.time, r = this.reserved.get(station);
    if (!STATION[station] || (r && r.by !== by && r.until > now)) return false;
    this.releaseBy(by);
    this.reserved.set(station, { by, until: now + minutes });
    return true;
  }
  release(station: string, by: string) { if (this.reserved.get(station)?.by === by) this.reserved.delete(station); }
  releaseBy(by: string) { for (const [k, r] of this.reserved) if (r.by === by) this.reserved.delete(k); }

  /** Everyone who lives here at the current population setting. */
  residents(poi: string): FolkDef[] { const l = this.byPoi.get(poi) ?? [], n = Math.max(Math.min(3, l.length), Math.round(l.length * SHARE[this.density])); return l.filter((f, i) => i < n || f.post || f.regular); }
  private awake(f: FolkDef) { const h = this.g.hour(), j = ((f.seed >>> 4) % 40) / 60; return h >= f.life.from + j && h < f.life.to + j; }
  /** A pianist plays, rests for a while, and plays again. */
  private pianoBreak(f: FolkDef) { const h = this.g.hour() + (f.seed % 5) * 0.2; return (h >= 17 && h < 17.8) || (h >= 20.4 && h < 21.1); }
  private block(f: FolkDef) { if (f.life.primary === 'piano') return this.g.s.world.dayIndex * 2 + (this.pianoBreak(f) ? 1 : 0); const len = 55 + (f.seed % 45); return Math.floor((this.g.minutes() + (f.seed % 97)) / len); }
  /** Preferred activities now: seeded, so two sessions on the same day agree. */
  private wishes(f: FolkDef): string[] {
    const h = this.g.hour(), l = f.life; if (f.post && h >= 7 && h < 21) return [l.primary, l.primary];
    if (l.primary === 'piano') return this.pianoBreak(f) ? ['bar', 'saloon'] : ['piano', 'bar']; if (l.primary === 'serve') return ['serve', 'bar'];
    const rain = this.g.s.world.weather === 'rain', base = l.primary === 'patrol' ? l.day : rain ? l.rain : h >= 18 ? l.evening : h >= 12 && h < 13 && l.primary !== 'stall' ? [...l.evening, ...l.day] : l.day;
    const k = hashStr(f.id + ':' + this.block(f) + ':' + this.g.s.world.dayIndex) % base.length;
    return [...base.slice(k), ...base.slice(0, k), ...l.day, 'bench', 'lean', 'stroll'];
  }
  private pick(f: FolkDef): Station | undefined {
    const now = this.g.time;
    for (const tag of this.wishes(f)) {
      if (tag === 'stroll') return undefined;
      const free = stationsFor(f.poi, tag).filter((s) => !((this.reserved.get(s.id)?.until ?? 0) > now && this.reserved.get(s.id)!.by !== f.id));
      if (free.length) return free[hashStr(f.id + tag + this.block(f)) % free.length];
    }
    return undefined;
  }
  private door(f: FolkDef): [number, number] {
    const own = f.homeId ? BUILDINGS.find((b) => b.id === f.homeId) : undefined, homes = BUILDINGS.filter((b) => b.poi === f.poi && b.home), hs = homes.length ? homes : BUILDINGS.filter((b) => b.poi === f.poi && b.kind === 'deco');
    const b = own ?? hs[f.seed % Math.max(1, hs.length)] ?? BUILDINGS.find((q) => q.poi === f.poi);
    if (!b) { const p = POIS.find((q) => q.id === f.poi)!, k = f.seed % 7; return this.g.world.freeNear(p.x - 9 + k * 3, p.z - 10, 0.5, 8) ?? p.safe; } // people of the camps sleep under canvas
    return L(b, 0, b.d / 2 + 0.9);
  }

  /* ── Spawning ── */
  private spawn(f: FolkDef) {
    const g = this.g, home = this.door(f);
    const a = g.addActor({ id: f.id, kind: 'human', name: f.name, faction: f.faction, x: home[0], z: home[1], hp: 70, hostile: false, look: f.look, def: f, range: 0, dmg: 0, folk: true });
    a.poi = f.poi; a.home = [home[0], home[1], 0];
    if (!this.awake(f)) { a.hidden = true; a.goal = 'home'; return; }
    this.assign(a, f, true);
  }
  despawn(id: string) { this.releaseBy(id); this.g.remove(id); }
  /** Puts everybody where the clock says they belong (after sleeping, travel or loading). */
  resettle() { for (const a of [...this.g.actors]) if (a.folk || a.pen !== undefined || a.ride) this.despawn(a.id); this.t = 0; this.manage(); }

  private assign(a: Actor, f: FolkDef, place: boolean) {
    const g = this.g, s = this.pick(f);
    a.block = this.block(f); a.leg = 0; a.legT = 0; delete a.act; a.carry = false; a.hidden = false; a.goal = 'station';
    this.releaseBy(a.id); delete a.station;
    if (!s || !this.reserve(s.id, a.id, 150)) { a.goal = 'stroll'; if (place) { const q = this.streetPoint(f, 1); a.x = a.px = q[0]; a.z = a.pz = q[1]; } return; }
    a.station = s.id;
    if (place) { const p = s.pts?.[0] ?? [s.x, s.z]; a.x = a.px = p[0]!; a.z = a.pz = p[1]!; a.yaw = a.pyaw = s.yaw; a.path = []; this.arrive(a, s); }
    else this.go(a, s.pts?.[0]?.[0] ?? s.x, s.pts?.[0]?.[1] ?? s.z);
  }
  private streetPoint(f: FolkDef, salt: number): [number, number] {
    const p = POIS.find((q) => q.id === f.poi)!, g = this.g, h = hashStr(f.id + this.block(f) + ':' + salt + ':' + (this.n++ % 7));
    const nodes = g.nav.nodes.filter((n) => dist2(n.x, n.z, p.x, p.z) < p.r - 4);
    const n = nodes[h % Math.max(1, nodes.length)] ?? { x: p.safe[0], z: p.safe[1] };
    return g.world.freeNear(n.x + ((h >> 5) % 7) - 3, n.z + ((h >> 9) % 7) - 3, 0.5, 8) ?? p.safe;
  }
  /** Path requests are rationed so a whole town changing shifts never stalls a frame. */
  private go(a: Actor, x: number, z: number): boolean {
    if (this.budget < 1) return false;
    this.budget--;
    delete a.act; a.st = 'travel'; a.home = [x, z, 0]; a.tries = 0;
    if (!this.g.act.goto(a, x, z, a.carry ? 1.25 : 1.35 + ((hashStr(a.id) >>> 3) % 30) / 100)) { a.x = x; a.z = z; a.path = []; }
    return true;
  }
  private arrive(a: Actor, s: Station) { a.st = 'idle'; a.act = s.act; a.legT = s.dwell ?? 9e9; if (s.tag === 'haul' || s.tag === 'serve') { a.act = 'stand'; } a.face = s.pts ? undefined : s.yaw; }

  /* ── Every step ── */
  update(dt: number) {
    this.budget = Math.min(2, this.budget + dt * 5);
    this.t -= dt; this.barkCd -= dt; this.travelCd -= dt;
    if (this.t <= 0) { this.t = 0.5; this.manage(); }
    for (const p of POIS) if (this.near(p, 430) && !this.g.nav.warm(p, 6)) break;
  }
  private near(p: Poi, d: number) { const q = this.g.s.player.position; return dist2(p.x, p.z, q.x, q.z) < d; }
  private manage() {
    const g = this.g, now = g.time;
    for (const [k, r] of this.reserved) { const a = g.actor(r.by); if (r.until <= now || !a || a.station !== k) this.reserved.delete(k); }
    for (const p of POIS) {
      const inside = this.near(p, NEAR), gone = !this.near(p, FAR);
      if (inside) { for (const f of this.residents(p.id)) if (!g.actor(f.id)) this.spawn(f); this.animals(p.id); }
      else if (gone) for (const a of g.actors) if ((a.folk || a.pen !== undefined) && a.poi === p.id && !g.dialogueWith(a.id)) this.despawn(a.id);
    }
    if (this.travelCd <= 0) { this.travelCd = 7; this.travelers(); }
    this.bark();
  }
  /** Behaviour of one resident; called by the actor loop unless fear or law has taken over. */
  think(a: Actor, dt: number, d: number) {
    const g = this.g, f = this.folkById.get(a.id);
    if (!f) return;
    if (!this.awake(f)) {
      if (a.goal !== 'home') { if (g.tables.holds(a.id)) return; this.releaseBy(a.id); delete a.station; const q = this.door(f); if (this.go(a, q[0], q[1])) a.goal = 'home'; return; }
      if (!a.path.length && !a.hidden && d > 1.4) { a.hidden = true; a.st = 'idle'; delete a.act; }
      return;
    }
    if (a.goal === 'home') { if (this.budget < 1) return; this.assign(a, f, false); return; }
    if (a.block !== this.block(f) && !a.path.length && !g.tables.holds(a.id)) { if (this.budget < 1) return; this.assign(a, f, false); if (a.goal === 'station' && !a.path.length && a.st !== 'idle') a.legT = 0; return; }
    const s = a.station ? STATION[a.station] : undefined;
    if (!s) {
      if (a.goal === 'station') { this.assign(a, f, false); return; }
      if (!a.path.length) { a.legT = (a.legT ?? 0) - dt; a.st = 'idle'; if (a.legT <= 0) { const q = this.streetPoint(f, Math.floor(g.time)); if (this.go(a, q[0], q[1])) a.legT = 4 + (f.seed % 6); } }
      return;
    }
    if (a.path.length) return;
    const tgt = s.pts?.[a.leg ?? 0] ?? [s.x, s.z], off = dist2(a.x, a.z, tgt[0]!, tgt[1]!);
    if (off > 0.12 && off < 2.6 && a.st === 'travel') { const k = Math.min(1, (dt * 1.1) / off); a.x += (tgt[0]! - a.x) * k; a.z += (tgt[1]! - a.z) * k; if (off > 0.3) return; }
    else if (off >= 2.6) { this.go(a, tgt[0]!, tgt[1]!); return; }
    if (a.st !== 'idle') this.arrive(a, s);
    if (a.face !== undefined) a.yaw = turnTo(a.yaw, a.face, dt * 5);
    const r = this.reserved.get(s.id); if (r) r.until = g.time + 150;
    if (s.pts) {
      a.legT = (a.legT ?? 0) - dt;
      if (a.legT <= 0 && this.budget >= 1) {
        a.leg = ((a.leg ?? 0) + 1) % s.pts.length;
        a.carry = !!s.carry && a.leg !== 0;
        this.go(a, s.pts[a.leg]![0], s.pts[a.leg]![1]);
      }
    }
  }
  /** Fear or a fight interrupts work; the spot is freed at once and picked again later. */
  interrupted(a: Actor) { if (!a.station && !a.act) return; this.releaseBy(a.id); delete a.station; delete a.act; a.carry = false; a.goal = 'station'; }

  /* ── Animals ── */
  private animals(poi: string) {
    PENS.forEach((p, k) => {
      if (p.poi !== poi) return;
      for (let i = 0; i < p.n; i++) {
        const id = `pen${k}_${i}`;
        if (this.g.actor(id)) continue;
        const h = hashStr(id), x = p.x0 + 1 + ((h % 100) / 100) * (p.x1 - p.x0 - 2), z = p.z0 + 1 + (((h >>> 8) % 100) / 100) * (p.z1 - p.z0 - 2), q = this.g.world.freeNear(x, z, 0.7, 5);
        if (!q) continue;
        this.g.addActor({ id, kind: p.kind, name: { cow: 'Cow', hen: 'Hen', sheep: 'Sheep' }[p.kind], faction: 'animal', x: q[0], z: q[1], yaw: h % 6, hp: 50, hostile: false, range: 0, dmg: 0, pen: k, poi });
      }
    });
  }
  thinkAnimal(a: Actor, d: number) {
    const g = this.g, p = PENS[a.pen!]!, pp = g.s.player.position;
    a.st = 'graze';
    if (d < 2.4 && !a.path.length) { const k = 2.5 / Math.max(0.3, d), x = a.x + (a.x - pp.x) * k, z = a.z + (a.z - pp.z) * k; if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && g.world.walkable(x, z, 0.6)) { a.path = [[x, z]]; a.pi = 0; a.speed = a.kind === 'hen' ? 3 : 1.8; } return; }
    if (!a.path.length && a.t <= 0 && d < 130) {
      a.t = g.rng.range(5, 17);
      const x = Math.min(p.x1 - 0.8, Math.max(p.x0 + 0.8, a.x + g.rng.range(-5, 5))), z = Math.min(p.z1 - 0.8, Math.max(p.z0 + 0.8, a.z + g.rng.range(-5, 5)));
      if (g.world.walkable(x, z, 0.7)) { a.path = [[x, z]]; a.pi = 0; a.speed = a.kind === 'hen' ? 1.1 : 0.75; }
    }
  }

  /* ── Road traffic ── */
  private travelers() {
    const g = this.g, p = g.s.player.position, mine = g.actors.filter((a) => a.ride);
    for (const a of mine) if (dist2(a.x, a.z, p.x, p.z) > 210 || (g.hour() >= 23 && dist2(a.x, a.z, p.x, p.z) > 80)) this.despawn(a.id);
    const want = g.hour() < 6 || g.hour() >= 22 ? 0 : this.density === 'low' ? 1 : this.density === 'medium' ? 2 : 3;
    if (mine.length >= want || g.s.law.wantedLevel > 0 || g.inCombat() || g.storyBusy()) return;
    const nodes = g.nav.nodes.filter((n) => { const d = dist2(n.x, n.z, p.x, p.z); return d > 75 && d < 150 && g.world.terrain.riverAt(n.x, n.z) > 24 && !(n.x > 505 && Math.abs(n.z + 80) < 70); });
    if (!nodes.length) return;
    const n = g.rng.pick(nodes), q = g.world.freeNear(n.x + 1.6, n.z + 1.2, 1, 4);
    if (!q || mine.some((a) => dist2(a.x, a.z, q[0], q[1]) < 25)) return;
    const f = FOLK[Math.floor(g.rng.next() * FOLK.length)]!, cart = g.rng.next() < 0.4;
    const def = { ...f, id: 'road', name: cart ? 'Teamster' : 'Traveler', role: cart ? 'Hauling freight' : 'On the road', critical: false, lines: cart ? ['Flour for Copper Bend, if the axle agrees.', 'Give the wheels some room, friend.'] : ['Long road, short daylight.', 'The Halfway Inn has decent stew, if you are asking.', 'Saw riders near Ashfall. I did not wave.'] };
    const a = g.addActor({ id: 'road' + this.n++ + '_' + Math.floor(g.time), kind: 'human', name: def.name, faction: 'civil', x: q[0], z: q[1], hp: 70, hostile: false, look: { ...f.look, hat: f.look.hat ?? 0x5a4630, hatStyle: 'wide' }, def, range: 0, dmg: 0, ride: cart ? 'cart' : 'horse' });
    a.speed = cart ? 2.3 : 3.4; a.st = 'travel'; a.poi = 'road';
  }
  thinkTraveler(a: Actor, d: number) {
    const g = this.g;
    if (a.path.length) { if (d < 5 && a.st !== 'flee') a.path.length = Math.max(0, a.path.length); return; }
    if (a.think > 0) return;
    a.think = 4;
    const poi = g.rng.pick(POIS.filter((q) => q.id !== 'gray_lantern' && dist2(q.x, q.z, a.x, a.z) > 120)), na = g.nav.nearestNode(a.x, a.z), nb = g.nav.nearestNode(poi.x, poi.z);
    // Stay on the right-hand side of the road.
    a.path = g.nav.road(na, nb).map(([x, z], i, l) => { const [nx, nz] = l[Math.min(l.length - 1, i + 1)]!, [ox, oz] = i ? l[i - 1]! : [a.x, a.z], dx = nx - ox, dz = nz - oz, m = Math.hypot(dx, dz) || 1; return [x - (dz / m) * 1.3, z + (dx / m) * 1.3] as [number, number]; });
    a.pi = 0; a.speed = a.ride === 'cart' ? 2.3 : 3.4; a.st = 'travel'; a.stuckT = 0;
  }

  /* ── Remarks ── */
  private bark() {
    const g = this.g;
    if (this.barkCd > 0 || g.dialogue || g.s.player.mounted && g.playerSpeed > 4) return;
    const p = g.s.player.position, now = g.time, a = g.actors.find((q) => q.folk && !q.hidden && (q.barkT ?? 0) < now && dist2(q.x, q.z, p.x, p.z) < 6 && g.world.los(q.x, q.z, p.x, p.z));
    if (!a) return;
    const h = g.hour(), farm = POIS.find((q) => q.id === a.poi)?.kind === 'farm', set = a.st === 'flee' ? BARKS.danger : g.world.buildingAt(a.x, a.z) ? BARKS.evening : g.s.world.weather === 'rain' ? BARKS.rain : h >= 18 ? BARKS.evening : farm && g.rng.next() < 0.6 ? BARKS.farm : BARKS.day;
    a.barkT = now + 90; this.barkCd = a.st === 'flee' ? 5 : 14;
    g.bus.emit('bark', { id: a.id, name: a.name, text: g.rng.pick(set) });
  }
  /** Who is out in the streets of a town and who is under a roof right now. */
  census(poi: string) { const g = this.g, l = g.actors.filter((a) => a.kind === 'human' && !a.hidden && a.poi === poi && !a.dyn), inside = l.filter((a) => g.world.buildingAt(a.x, a.z)); return { outdoors: l.length - inside.length, indoors: inside.length, distinct: new Set(l.map((a) => a.name)).size, asleep: g.actors.filter((a) => a.poi === poi && a.hidden).length, rooms: inside.reduce<Record<string, number>>((m, a) => { const b = g.world.buildingAt(a.x, a.z)!.id; m[b] = (m[b] ?? 0) + 1; return m; }, {}) }; }
  /** Counts for tests, the debug panel and the QA report. */
  stats() { const g = this.g, f = g.actors.filter((a) => a.folk); return { residents: f.length, visible: f.filter((a) => !a.hidden).length, working: f.filter((a) => a.act).length, reserved: this.reserved.size, animals: g.actors.filter((a) => a.pen !== undefined).length, road: g.actors.filter((a) => a.ride).length }; }
}
export type { Act };
