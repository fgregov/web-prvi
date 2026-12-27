import { WEAPONS } from '../content/items';
import { clamp, dist2 } from '../core/math';
import type { Actor } from './types';
import type { Sim } from './Sim';

/** Arkadni okršaji s apstraktnim vrijednostima. Vrijeme je u sekundama simulacije, ne u sličicama. */
export class CombatSystem {
  fireCd = 0; reloadLeft = 0; reloadTotal = 1; lastHurt = -99; dodge = 0; dodgeCd = 0;
  dodgeDir: [number, number] = [0, 0];
  foeShotGap = 0;
  constructor(private g: Sim) {}

  weapon() { return WEAPONS[this.g.s.player.activeWeaponId]!; }
  ammo() { return this.g.s.player.weaponStates[this.g.s.player.activeWeaponId]!; }

  update(dt: number) {
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.dodge = Math.max(0, this.dodge - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.foeShotGap = Math.max(0, this.foeShotGap - dt);
    if (this.reloadLeft > 0) {
      this.reloadLeft -= dt;
      if (this.reloadLeft <= 0) {
        // Prijenos se događa tek na kraju: prekid prije toga ne troši ništa.
        const p = this.g.s.player, a = this.ammo(), n = Math.min(this.weapon().cap - a.currentAmmo, p.reserveAmmo);
        a.currentAmmo += n; p.reserveAmmo -= n; this.reloadLeft = 0;
        this.g.bus.emit('sfx', { id: 'loaded' });
      }
    }
  }
  reload(): boolean {
    const p = this.g.s.player;
    if (this.reloadLeft > 0 || this.ammo().currentAmmo >= this.weapon().cap) return false;
    if (p.reserveAmmo <= 0) { this.g.toast('Out of ammunition.', 'warn'); return false; }
    p.weaponDrawn = true;
    this.reloadLeft = this.reloadTotal = this.weapon().reload;
    this.g.bus.emit('sfx', { id: 'reload' });
    return true;
  }
  equip(id: string) {
    const p = this.g.s.player;
    if (!p.weapons.includes(id) || p.activeWeaponId === id) return;
    // A weapon from the saddlebags takes over the quick key of the one it replaces.
    if (!p.loadout.includes(id)) { if (p.loadout.length < 3) p.loadout.push(id); else p.loadout[Math.max(0, p.loadout.indexOf(p.activeWeaponId))] = id; }
    p.activeWeaponId = id; this.reloadLeft = 0; this.fireCd = 0.3;
    this.g.bus.emit('sfx', { id: 'cloth' });
  }
  muzzle(): [number, number, number] {
    const p = this.g.s.player;
    return [p.position.x, p.position.y + (p.mounted ? 2.35 : 1.42), p.position.z];
  }
  /** Zraka ide od lika prema točki nišana, pa kamera ne može pucati kroz zid. */
  fire(aim: [number, number, number], hip = false): boolean {
    const g = this.g, p = g.s.player, w = this.weapon(), a = this.ammo();
    if (!p.weaponDrawn || this.fireCd > 0 || this.reloadLeft > 0 || g.downed || g.dialogue) return false;
    if (a.currentAmmo <= 0) { this.fireCd = 0.3; g.bus.emit('sfx', { id: 'empty' }); this.reload(); return false; }
    a.currentAmmo--; this.fireCd = w.cd;
    const m = this.muzzle();
    let dx = aim[0] - m[0], dy = aim[1] - m[1], dz = aim[2] - m[2];
    const l = Math.hypot(dx, dy, dz) || 1, sp = w.spread * (hip ? 2.2 : 1) * (p.mounted ? 1.6 : 1);
    dx = dx / l + g.rng.range(-sp, sp); dy = dy / l + g.rng.range(-sp, sp) * 0.7; dz = dz / l + g.rng.range(-sp, sp);
    const R = w.range, to: [number, number, number] = [m[0] + dx * R, m[1] + dy * R, m[2] + dz * R];
    let t = g.world.ray(m[0], m[1], m[2], to[0], to[1], to[2]);
    const hitWall = t < 1;
    let hit: Actor | undefined;
    for (const c of g.actors) {
      if (c.hidden || c.st === 'defeated' || c.id === 'juniper' || c.pen !== undefined) continue;
      const u = this.rayActor(m, to, c);
      if (u !== undefined && u < t) { t = u; hit = c; }
    }
    const end: [number, number, number] = [m[0] + (to[0] - m[0]) * t, m[1] + (to[1] - m[1]) * t, m[2] + (to[2] - m[2]) * t];
    g.bus.emit('shot', { from: m, to: end, hit: hit ? 'actor' : hitWall ? 'wall' : 'none', by: 'player', long: w.long });
    g.bus.emit('sfx', { id: w.long ? 'shot2' : 'shot' });
    g.noise(p.position.x, p.position.z, 60);
    if (hit) {
      const fall = w.id === 'dust_twin' ? clamp(1.25 - (t * R) / 12, 0.35, 1) : 1;
      this.damageActor(hit, w.damage * fall);
    } else g.law.publicShot();
    return true;
  }
  private rayActor(a: [number, number, number], b: [number, number, number], c: Actor): number | undefined {
    const r = c.kind === 'human' ? 0.48 : c.kind === 'rabbit' ? 0.35 : 0.7, h = c.kind === 'human' ? 1.9 : c.kind === 'rabbit' ? 0.6 : 1.7;
    const dx = b[0] - a[0], dz = b[2] - a[2], ox = a[0] - c.x, oz = a[2] - c.z;
    const A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r, D = B * B - A * C;
    if (D < 0 || A < 1e-9) return undefined;
    const t = (-B - Math.sqrt(D)) / A;
    if (t < 0 || t > 1) return undefined;
    const y = a[1] + (b[1] - a[1]) * t, gy = this.g.world.ground(c.x, c.z);
    return y > gy - 0.1 && y < gy + h ? t : undefined;
  }
  damageActor(c: Actor, dmg: number) {
    const g = this.g;
    if (c.st === 'defeated') return;
    c.hurtT = 0.35;
    g.bus.emit('hit', { id: c.id });
    const neutral = !c.hostile && !c.foe && c.faction !== 'animal' && !(c.faction === 'law' && g.s.law.wantedLevel >= 2 && c.id.startsWith('law'));
    if (neutral) g.law.crime(c.faction === 'law' ? 'law' : 'assault', c);
    if (c.foe && c.enc && !c.hostile) g.enc.provoke(c.enc);
    if (c.st === 'surrender') return; // bez dodatne nagrade ili štete nakon predaje
    c.hp = Math.max(0, c.hp - dmg);
    if (c.faction === 'animal') { if (c.hp <= 0) this.down(c); else g.act.scare(c, g.s.player.position.x, g.s.player.position.z); return; }
    if (c.hp <= 0) { this.down(c); return; }
    if (c.hostile) {
      if (c.st === 'idle' || c.st === 'wander' || c.st === 'search') { c.st = 'alert'; c.t = 0.6; }
      const willing = c.id.charCodeAt(c.id.length - 1) % 2 === 0 || c.id === 'f_silas' || c.id === 'f_abel';
      if (c.foe && c.hp <= c.maxHp * 0.3 && willing) { c.st = 'surrender'; c.hostile = false; g.enc.out(c); return; }
      if (c.coverCd <= 0 && g.rng.next() < 0.6) g.act.toCover(c);
    } else g.act.scare(c, g.s.player.position.x, g.s.player.position.z);
  }
  private down(c: Actor) {
    c.st = 'defeated'; c.hp = 0; c.t = 0; c.path = []; c.downT = c.foe || c.faction === 'animal' ? 1e9 : 50;
    this.g.bus.emit('sfx', { id: 'fall', x: c.x, z: c.z });
    if (c.foe) { c.hostile = false; this.g.enc.out(c); }
  }
  hurtPlayer(n: number) {
    const g = this.g, p = g.s.player;
    if (g.downed || this.dodge > 0) return;
    p.hp = Math.max(0, p.hp - n);
    this.lastHurt = g.time;
    g.cancelMount();
    g.bus.emit('hurt', { amount: n }); g.bus.emit('sfx', { id: 'hurt' });
    if (p.hp <= 0) { g.downed = true; p.mounted = false; g.bus.emit('downed', {}); }
  }
  foeShoot(c: Actor) {
    const g = this.g, p = g.s.player, d = dist2(c.x, c.z, p.position.x, p.position.z), y = g.world.ground(c.x, c.z);
    const v = g.playerSpeed;
    const chance = clamp(0.72 - d / 70 - (v > 4 ? 0.16 : 0) - (v > 9 ? 0.18 : 0), 0.1, 0.65);
    const hit = this.dodge <= 0 && g.rng.next() < chance;
    const off = hit ? 0 : g.rng.range(0.6, 1.5) * (g.rng.next() < 0.5 ? -1 : 1);
    const py = p.position.y + (p.mounted ? 2 : 1.2);
    g.bus.emit('shot', { from: [c.x, y + 1.42, c.z], to: [p.position.x + off, py + Math.abs(off) * 0.4, p.position.z - off], hit: hit ? 'actor' : 'none', by: c.id, long: false });
    g.bus.emit('sfx', { id: 'shot', x: c.x, z: c.z });
    if (hit) this.hurtPlayer(c.dmg);
  }
}
