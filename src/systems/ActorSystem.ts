import { ENCOUNTERS } from '../content/encounters';
import { NPCS, spotPoi, type NpcDef, type Spot } from '../content/npcs';
import { ESCORT } from '../content/quests';
import { clamp, dist2, turnTo, yawOf } from '../core/math';
import { hashStr } from '../core/rng';
import { L, BUILDINGS } from '../world/layout';
import type { Actor } from './types';
import type { Sim } from './Sim';

const BARN = L('wc_barn', 0, 10);
const RDV: [number, number][] = [[527, -48], [523.5, -40], [530, -41], [518.5, -46], [526, -36]];

/** Stanja NPC-ja, dnevni raspored, pratnja i neprijateljski AI. */
export class ActorSystem {
  constructor(private g: Sim) {}

  spawnNamed() { for (const d of NPCS) if (!d.if || d.if(this.g)) this.spawnNpc(d); this.animals(); }
  private spawnNpc(d: NpcDef) {
    const s = this.spot(d).s, pt = this.g.world.walkable(s[0], s[1], 0.35) ? s : this.g.world.freeNear(s[0], s[1], 0.4, 6) ?? s;
    const a = this.g.addActor({ id: d.id, kind: 'human', name: d.name, faction: d.faction, x: pt[0], z: pt[1], yaw: s[2] ?? 0, hp: d.critical ? 100 : 70, hostile: false, look: d.look, def: d, range: 0, dmg: 0 });
    a.home = [s[0], s[1], s[2] ?? 0]; a.poi = spotPoi(s);
    a.hidden = this.spot(d).inside;
  }
  /** Gdje bi NPC trebao biti sada: priča > doba dana. */
  spot(d: NpcDef): { s: Spot; inside: boolean } {
    const pl = d.place?.(this.g);
    if (pl) return { s: pl, inside: false };
    const h = this.g.hour();
    if (d.critical) return { s: d.leisure && h >= 20 && h < 23 ? d.leisure : (d.home ?? d.work), inside: false };
    if (h >= 22 || h < 6) {
      const own = BUILDINGS.find((b) => b.id === d.homeId), hs = own ? [own] : BUILDINGS.filter((b) => b.poi === d.poi && b.kind === 'deco');
      if (hs.length) { const b = hs[hashStr(d.id) % hs.length]!; const q = L(b, 0, b.d / 2 + 0.9); return { s: [q[0], q[1], 0], inside: true }; }
    }
    return { s: h >= 17 && d.leisure ? d.leisure : d.work, inside: false };
  }
  private animals() {
    const g = this.g, r = g.rng;
    let n = 0;
    for (let i = 0; i < 520 && n < 46; i++) {
      const ridge = i % 3 === 0; // polovica divljači živi oko Pineglass Ridgea, da lov ne bude stvar sreće
      const x = ridge ? r.range(-90, 260) : r.range(-1500, 1500), z = ridge ? r.range(-735, -490) : r.range(-1500, 1500);
      if (g.world.poiAt(x, z, ridge ? 8 : 60) || g.world.terrain.roadAt(x, z) < 25 || g.world.terrain.riverAt(x, z) < 24 || !g.world.walkable(x, z, 0.8) || dist2(x, z, g.s.player.position.x, g.s.player.position.z) < 60) continue;
      const deer = n % 3 !== 2;
      g.addActor({ id: 'wild' + n++, kind: deer ? 'deer' : 'rabbit', name: deer ? 'Deer' : 'Rabbit', faction: 'animal', x, z, yaw: r.next() * 6, hp: deer ? 45 : 15, hostile: false, range: 0, dmg: 0 }).st = 'graze';
    }
  }
  goto(a: Actor, x: number, z: number, speed: number): boolean {
    const p = this.g.nav.find(a.x, a.z, x, z);
    a.path = p ?? []; a.pi = 0; a.speed = speed; a.stuckT = 0;
    return !!p;
  }
  scare(a: Actor, x: number, z: number) {
    if (a.st === 'defeated' || a.st === 'escort' || a.foe || a.id === 'juniper' || a.pen !== undefined || a.hidden) return;
    if (a.folk) this.g.life.interrupted(a);
    delete a.act; a.st = 'flee'; a.t = 9; a.seen = [x, z]; a.think = 0;
  }
  toCover(a: Actor) {
    const g = this.g, p = g.s.player.position;
    a.coverCd = 9;
    let best: [number, number] | undefined, bd = 99;
    for (let i = 0; i < 16; i++) {
      const an = (i / 16) * 6.283, r = 4 + (i % 3) * 3, x = a.x + Math.sin(an) * r, z = a.z + Math.cos(an) * r;
      if (r < bd && g.world.walkable(x, z, 0.45) && !g.world.los(p.x, p.z, x, z)) { best = [x, z]; bd = r; }
    }
    if (best && this.goto(a, best[0], best[1], 4.6)) { a.st = 'cover'; a.t = 4.5; }
  }
  private tick = 0;
  update(dt: number) {
    const p = this.g.s.player.position;
    this.presence(); this.tick++;
    let k = 0;
    const close: Actor[] = [];
    for (const a of [...this.g.actors]) {
      k++;
      a.px = a.x; a.pz = a.z; a.pyaw = a.yaw;
      const d = dist2(a.x, a.z, p.x, p.z);
      let step = dt;
      if (d > 110 && a.st !== 'escort') { a.acc += dt; if (a.acc < 0.6) continue; step = a.acc; a.acc = 0; }
      // Medium tier: a third of the steps, spread across the crowd. Fights and escorts are never thinned out.
      else if (d > 60 && !a.hostile && a.st !== 'escort' && a.id !== 'juniper') { a.acc += dt; if ((this.tick + k) % 3) continue; step = a.acc; a.acc = 0; }
      a.t += a.st === 'defeated' ? step : -step;
      a.hurtT = Math.max(0, a.hurtT - step); a.shootCd -= step; a.coverCd -= step; a.think -= step;
      this.think(a, step, d);
      this.walk(a, step);
      if (d < 45 && a.kind === 'human' && !a.hidden && !a.ride && a.st !== 'defeated' && a.st !== 'escort') close.push(a);
    }
    this.separate(close, dt);
  }
  /** Walking people make room for each other instead of passing through. */
  private separate(l: Actor[], dt: number) {
    const w = this.g.world;
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i]!, b = l[j]!, dx = b.x - a.x, dz = b.z - a.z;
      if (Math.abs(dx) > 0.75 || Math.abs(dz) > 0.75) continue;
      const d = Math.hypot(dx, dz);
      if (d > 0.7) continue;
      const ma = a.path.length > 0, mb = b.path.length > 0;
      if (!ma && !mb) continue;
      const nx = d > 0.02 ? dx / d : 1, nz = d > 0.02 ? dz / d : 0, push = Math.min(0.7 - d, dt * 1.6);
      // Sidestep a little as well, so two people meeting head-on do not block each other.
      const shove = (q: Actor, s: number) => { const r = w.move(q.x, q.z, (nx * s - nz * 0.5 * Math.abs(s)) * push, (nz * s + nx * 0.5 * Math.abs(s)) * push, 0.3); q.x = r[0]; q.z = r[1]; };
      if (ma) shove(a, -1); if (mb) shove(b, 1);
    }
  }
  private presT = 0;
  private presence() {
    const g = this.g;
    if (g.time < this.presT) return;
    this.presT = g.time + 0.7;
    const p = g.s.player.position;
    for (const d of NPCS) {
      const a = g.actor(d.id), want = !d.if || d.if(g);
      if (want && !a) this.spawnNpc(d);
      else if (!want && a) g.remove(d.id);
      else if (a && a.st !== 'escort' && a.st !== 'flee' && a.st !== 'defeated') {
        const { s, inside } = this.spot(d);
        const moved = dist2(a.home[0], a.home[1], s[0], s[1]) > 1.5;
        if (moved) { a.home = [s[0], s[1], s[2] ?? 0]; a.tries = 0; a.st = 'travel'; a.path = []; a.hidden = false; a.moveT = g.time; }
        if (a.st === 'travel') {
          const far = spotPoi(s) !== a.poi, dp = dist2(a.x, a.z, p.x, p.z), dt2 = dist2(s[0], s[1], p.x, p.z);
          if ((far && (dp > 22 || g.time - a.moveT > 25)) || (dp > 90 && dt2 > 60)) this.snap(a, s);
          else if (!far && !a.path.length && a.tries < 3) { a.tries++; if (!this.goto(a, s[0], s[1], 1.7)) this.snap(a, s); }
        }
        if (inside && a.st === 'idle' && dist2(a.x, a.z, s[0], s[1]) < 1.6) a.hidden = true;
        if (!inside) a.hidden = false;
      }
    }
    const jp = g.stage('m04', 's3') || g.stage('m04', 's4') || g.done('m04');
    if (jp && !g.actor('juniper')) {
      const safe = g.s.escort['juniper'] === 'safe', q = safe ? L('wc_barn', 5.5, 0) : (g.world.freeNear(-545, -288, 0.9) ?? [-540, -290]);
      const a = g.addActor({ id: 'juniper', kind: 'horse', name: 'Juniper', faction: 'animal', x: q[0], z: q[1], hp: 100, hostile: false, range: 0, dmg: 0, node: 'juniper_calm' });
      a.home = [q[0], q[1], 0];
    }
    for (const id of ESCORT) if (g.s.escort[id] === 'follow') { const a = g.actor(id); if (a && a.st !== 'escort') this.beginEscort(a); }
  }
  private snap(a: Actor, s: Spot) {
    const q = this.g.world.walkable(s[0], s[1], 0.35) ? s : this.g.world.freeNear(s[0], s[1], 0.4, 6) ?? s;
    a.x = a.px = q[0]; a.z = a.pz = q[1]; a.yaw = s[2] ?? 0; a.path = []; a.st = 'idle'; a.poi = spotPoi(s);
  }
  private beginEscort(a: Actor) {
    const i = ESCORT.indexOf(a.id), q = RDV[i]!;
    a.st = 'escort'; a.tries = 0; a.t = i * 0.9;
    if (!this.goto(a, q[0], q[1], 3.1 + i * 0.08)) a.path = [];
  }
  private arriveEscort(a: Actor) {
    const g = this.g;
    a.st = 'safe'; a.path = []; g.s.escort[a.id] = 'safe';
    const i = ESCORT.indexOf(a.id), q = RDV[i]!; a.home = [q[0], q[1], 0];
    g.emit('safe:gl_group', ESCORT.filter((e) => g.s.escort[e] === 'safe').length);
  }
  private walk(a: Actor, dt: number) {
    a.moving = 0;
    if (a.path.length && !a.folk) delete a.act;
    if (!a.path.length || a.st === 'defeated' || a.st === 'surrender' || (a.st === 'escort' && a.t > 0)) return;
    if (this.g.dialogueWith(a.id)) return;
    let left = a.speed * dt;
    const g = this.g, p = g.s.player;
    const bx = a.x, bz = a.z;
    while (left > 0 && a.pi < a.path.length) {
      const [tx, tz] = a.path[a.pi]!, dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { a.pi++; continue; }
      const s = Math.min(left, d);
      let nx = a.x + (dx / d) * s, nz = a.z + (dz / d) * s;
      // Lokalno izbjegavanje igrača i drugih likova
      const near = dist2(nx, nz, p.position.x, p.position.z);
      if (near < 0.85 && !a.hostile && a.st !== 'escort') { const px = -dz / d, pz = dx / d; const w = g.world.move(a.x, a.z, px * s, pz * s, 0.35); nx = w[0]; nz = w[1]; }
      if ((a.hostile || a.kind !== 'human' && a.pen === undefined) && s < 2) { const w = g.world.move(a.x, a.z, nx - a.x, nz - a.z, 0.4, a.kind === 'horse' ? false : false); nx = w[0]; nz = w[1]; }
      a.x = nx; a.z = nz; left -= s;
      a.yaw = turnTo(a.yaw, yawOf(dx, dz), dt * 9);
      if (s < d) break;
    }
    const m = dist2(bx, bz, a.x, a.z);
    a.moving = m / dt;
    if (m < a.speed * dt * 0.25) a.stuckT += dt; else a.stuckT = Math.max(0, a.stuckT - dt);
    if (a.pi >= a.path.length) { a.path = []; a.pi = 0; }
    if (a.stuckT > 4) this.unstick(a);
  }
  /** Watchdog: preusmjeri, a zatim (samo izvan pogleda) premjesti na cilj. */
  private unstick(a: Actor) {
    const g = this.g, end = a.path[a.path.length - 1];
    a.stuckT = 0; a.tries++;
    if (!end) return;
    g.debug.push(`${a.id}: reroute ${a.tries}`);
    if (g.debug.length > 60) g.debug.shift();
    if (a.tries <= 2 && this.goto(a, end[0], end[1], a.speed)) return;
    const p = g.s.player.position;
    if (a.st === 'escort') { if (a.tries > 4 || !g.world.los(p.x, p.z, a.x, a.z)) { a.x = end[0]; a.z = end[1]; } return; }
    if (dist2(a.x, a.z, p.x, p.z) > 25 && !a.hostile) { a.x = end[0]; a.z = end[1]; }
    a.path = [];
  }
  private face(a: Actor, x: number, z: number, dt: number) { a.yaw = turnTo(a.yaw, yawOf(x - a.x, z - a.z), dt * 7); }

  private think(a: Actor, dt: number, d: number) {
    const g = this.g, p = g.s.player.position;
    if (g.dialogueWith(a.id)) { if (!['sit', 'drink', 'bar', 'cards', 'piano'].includes(a.act ?? '')) this.face(a, p.x, p.z, dt); return; }
    if (a.st === 'defeated') {
      if (a.t > a.downT) { a.st = 'flee'; a.hp = a.maxHp; a.t = 8; a.seen = [p.x, p.z]; a.think = 0; }
      return;
    }
    if (a.st === 'surrender') { if (a.t < -40 && d > 40) g.remove(a.id); return; }
    if (a.kind === 'horse') { this.juniper(a, d); return; }
    if (a.pen !== undefined) { g.life.thinkAnimal(a, d); return; }
    if (a.faction === 'animal') { this.wild(a, d); return; }
    if (a.st === 'escort') {
      const q = RDV[ESCORT.indexOf(a.id)]!;
      if (dist2(a.x, a.z, q[0], q[1]) < 3) this.arriveEscort(a);
      else if (!a.path.length && a.t <= 0) { a.t = 1; a.tries++; if (!this.goto(a, q[0], q[1], 3.2) || a.tries > 6) { if (d > 12 || a.tries > 8) { a.x = q[0]; a.z = q[1]; } } }
      return;
    }
    if (a.id.startsWith('law')) { this.lawman(a, dt, d); return; }
    if (a.foe) { this.foe(a, dt, d); return; }
    if (a.st === 'flee') {
      if (a.think <= 0) {
        a.think = 3;
        const an = yawOf(a.x - a.seen[0], a.z - a.seen[1]) + g.rng.range(-0.6, 0.6), q = g.world.freeNear(a.x + Math.sin(an) * 18, a.z + Math.cos(an) * 18, 0.5);
        if (q) this.goto(a, q[0], q[1], 4.4);
      }
      if (a.t <= 0) { a.st = 'travel'; a.path = []; a.tries = 0; a.moveT = g.time; if (a.folk) a.goal = 'station'; else if (!a.def) this.goto(a, a.home[0], a.home[1], 1.8); }
      return;
    }
    if (a.folk) { g.life.think(a, dt, d); return; }
    if (a.ride) { g.life.thinkTraveler(a, d); return; }
    if (a.dyn) { if (a.st === 'travel' && a.think <= 0) { a.think = 30; const n = g.nav.nodes[g.nav.nearestNode(a.x + g.rng.range(-60, 60), a.z + g.rng.range(-60, 60))]!; this.goto(a, n.x, n.z, 1.6); } else if (a.node && d < 14) this.face(a, p.x, p.z, dt); return; }
    if (a.st === 'travel') { if (dist2(a.x, a.z, a.home[0], a.home[1]) < 1.2) { a.st = 'idle'; a.path = []; a.t = 4; } return; }
    // idle/wander
    const w = a.def?.wander ?? 0;
    if (!a.path.length) {
      const post = dist2(a.x, a.z, a.home[0], a.home[1]) < 1.2, h = g.hour(), act = post ? (a.def?.leisure && a.home[0] === a.def.leisure[0] ? a.def.actOff ?? 'stand' : h >= 22 || h < 6 ? a.def?.act === 'sit' ? 'sit' : 'stand' : a.def?.act) : undefined;
      if (act) a.act = act; else delete a.act;
      if (d < 3.5 && a.act !== 'sit' && a.act !== 'cards') this.face(a, p.x, p.z, dt);
      else if (!w || dist2(a.x, a.z, a.home[0], a.home[1]) < 1.2) a.yaw = turnTo(a.yaw, a.home[2], dt * 3);
      a.st = 'idle';
      if (w && a.t <= 0 && d < 110) {
        a.t = g.rng.range(5, 13);
        const x = a.home[0] + g.rng.range(-w, w), z = a.home[1] + g.rng.range(-w, w);
        if (!(a.def?.act && a.t % 2 < 1.2 && a.act !== 'stand') && g.world.walkable(x, z, 0.5) && !g.world.buildingAt(x, z) && this.goto(a, x, z, 1.4)) a.st = 'wander';
      }
    }
  }
  private juniper(a: Actor, d: number) {
    const g = this.g, p = g.s.player.position, st = g.s.escort['juniper'];
    if (st === 'follow') {
      a.st = 'follow';
      if (dist2(a.x, a.z, BARN[0], BARN[1]) < 13) { g.s.escort['juniper'] = 'safe'; a.st = 'safe'; const q = L('wc_barn', 5.5, 0); this.goto(a, q[0], q[1], 2.5); g.emit('safe:juniper'); return; }
      if (a.think <= 0) {
        a.think = 0.8;
        if (d > 3.8) { const v = d > 25 ? 11 : d > 10 ? 7 : 3.5; if (!this.goto(a, p.x, p.z, v)) a.path = [[p.x, p.z]]; } else a.path = [];
        if (d > 90) { const q = g.world.freeNear(p.x - 14, p.z - 14, 0.9); if (q) { a.x = q[0]; a.z = q[1]; } }
      }
    } else if (st !== 'safe') a.st = 'graze';
  }
  private wild(a: Actor, d: number) {
    const g = this.g, p = g.s.player.position;
    if (a.st === 'flee') { if (a.think <= 0) { a.think = 2; const an = yawOf(a.x - p.x, a.z - p.z) + g.rng.range(-0.5, 0.5); a.path = [[a.x + Math.sin(an) * 26, a.z + Math.cos(an) * 26]]; a.pi = 0; a.speed = a.kind === 'deer' ? 9 : 7; } if (a.t <= 0 && d > 45) { a.st = 'graze'; a.path = []; } return; }
    if (d < (g.playerSpeed > 4 ? 24 : 13)) { a.st = 'flee'; a.t = 5; a.think = 0; return; }
    if (!a.path.length && a.t <= 0 && d < 200) { a.t = g.rng.range(6, 16); a.path = [[a.x + g.rng.range(-9, 9), a.z + g.rng.range(-9, 9)]]; a.pi = 0; a.speed = 1.2; }
  }
  private lawman(a: Actor, dt: number, d: number) {
    const g = this.g, l = g.s.law, p = g.s.player.position;
    if (!l.wantedLevel) { if (!a.path.length && a.think <= 0) { a.think = 6; const n = g.nav.nodes[g.nav.nearestNode(a.x + 50, a.z)]!; this.goto(a, n.x, n.z, 2); } a.st = 'travel'; return; }
    const see = d < 55 && g.world.los(a.x, a.z, p.x, p.z);
    if (l.wantedLevel === 1) {
      a.st = 'alert';
      if (d > 5 && a.think <= 0) { a.think = 1.2; this.goto(a, p.x, p.z, 4.2); }
      if (d <= 5) { a.path = []; this.face(a, p.x, p.z, dt); if (a.think <= 0) { a.think = 8; g.toast('Deputy: "Holster that weapon and come with me." (G – surrender)', 'warn'); } }
      return;
    }
    a.st = see ? 'combat' : 'search';
    this.fight(a, dt, d, see);
  }
  private foe(a: Actor, dt: number, d: number) {
    const g = this.g, p = g.s.player, sight = ENCOUNTERS[a.enc ?? '']?.sight ?? 34;
    if (a.st === 'flee') { if (a.think <= 0) { a.think = 4; const q = g.world.freeNear(a.x + g.rng.range(20, 34) * (a.x > p.position.x ? 1 : -1), a.z + g.rng.range(12, 30), 0.5); if (q) this.goto(a, q[0], q[1], 5); } if (a.t < 0 && d > 40) g.remove(a.id); return; }
    const engaged = a.st === 'combat' || a.st === 'cover' || a.st === 'search';
    const see = !g.downed && d < sight * (engaged ? 1.7 : 1) && g.world.los(a.x, a.z, p.position.x, p.position.z);
    if (!a.hostile) {
      if (see && p.weaponDrawn && d < 24) { a.seeT += dt; this.face(a, p.position.x, p.position.z, dt); if (a.seeT > 2.2) g.enc.provoke(a.enc!); } else a.seeT = 0;
      if (d < 6) this.face(a, p.position.x, p.position.z, dt);
      return;
    }
    if (a.st === 'alert') { this.face(a, p.position.x, p.position.z, dt); a.path = []; if (a.t <= 0) { a.st = 'combat'; a.shootCd = g.rng.range(0.4, 1.2); a.seen = [p.position.x, p.position.z]; } return; }
    if (!engaged) {
      const da = Math.abs(Math.atan2(Math.sin(yawOf(p.position.x - a.x, p.position.z - a.z) - a.yaw), Math.cos(yawOf(p.position.x - a.x, p.position.z - a.z) - a.yaw)));
      if (see && (da < 1.25 || d < 9)) { a.st = 'alert'; a.t = 1.3; g.bus.emit('sfx', { id: 'alert', x: a.x, z: a.z }); return; }
      if (!a.path.length && a.t <= 0) { a.t = g.rng.range(4, 9); const x = a.home[0] + g.rng.range(-5, 5), z = a.home[1] + g.rng.range(-5, 5); if (g.world.walkable(x, z, 0.5)) this.goto(a, x, z, 1.3); else a.yaw += 1; }
      return;
    }
    if (a.st === 'cover') { if (a.t <= 0) a.st = 'combat'; else if (!a.path.length) this.face(a, p.position.x, p.position.z, dt); return; }
    this.fight(a, dt, d, see);
  }
  private fight(a: Actor, dt: number, d: number, see: boolean) {
    const g = this.g, p = g.s.player.position;
    if (see) {
      a.lostT = 0; a.seen = [p.x, p.z];
      if (a.st === 'search') a.st = 'combat';
      if (!a.path.length) this.face(a, p.x, p.z, dt);
      if (a.aimT > 0) { a.path = []; a.aimT -= dt; if (a.aimT <= 0) { g.combat.foeShoot(a); a.shootCd = g.rng.range(1.5, 2.5); } return; }
      if (a.shootCd <= 0 && d < a.range + 6 && g.combat.foeShotGap <= 0) { a.aimT = 0.4; g.combat.foeShotGap = 0.45; a.path = []; return; }
      if (a.think <= 0) {
        a.think = g.rng.range(1.4, 2.6);
        const want = clamp(d, 9, a.range * 0.8), an = yawOf(a.x - p.x, a.z - p.z) + g.rng.range(-0.45, 0.45);
        const q = g.world.freeNear(p.x + Math.sin(an) * want, p.z + Math.cos(an) * want, 0.5, 4);
        if (q && !g.world.waterDepth(q[0], q[1])) this.goto(a, q[0], q[1], 3.6);
      }
    } else {
      a.lostT += dt; a.aimT = 0;
      if (a.lostT > 2.5) {
        a.st = 'search';
        if (a.think <= 0) { a.think = 3; const q = a.lostT < 9 ? a.seen : [a.seen[0] + g.rng.range(-10, 10), a.seen[1] + g.rng.range(-10, 10)] as [number, number]; const f = g.world.freeNear(q[0], q[1], 0.5); if (f) this.goto(a, f[0], f[1], 3.4); }
        if (a.lostT > 18 && a.foe) { a.st = 'idle'; a.lostT = 0; this.goto(a, a.home[0], a.home[1], 1.8); }
      }
    }
  }
}
