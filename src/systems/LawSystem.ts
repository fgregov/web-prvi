import { clamp, dist2 } from '../core/math';
import { doorPoint } from '../world/layout';
import type { Actor } from './types';
import type { Sim } from './Sim';

export type CrimeKind = 'assault' | 'law' | 'theft' | 'shot';
interface CrimeEvent { kind: CrimeKind; x: number; z: number; victim?: string; severity: number; witnesses: string[]; delay: number }
const SEV: Record<CrimeKind, [number, number]> = { assault: [2, 1000], law: [3, 2500], theft: [1, 600], shot: [0, 0] };

export class LawSystem {
  pending: CrimeEvent[] = [];
  private repeat = new Map<string, number>();
  private warnT = -99;
  private n = 0;
  constructor(private g: Sim) {}
  private get l() { return this.g.s.law; }

  crime(kind: CrimeKind, victim?: Actor): boolean {
    const g = this.g, p = g.s.player.position, key = kind + (victim?.id ?? '');
    if (g.time - (this.repeat.get(key) ?? -99) < 20) return false;
    this.repeat.set(key, g.time);
    if (kind === 'assault') { g.rep('community', -15, 'Napad na neutralnu osobu'); g.rep('law', -10, 'Napad na neutralnu osobu'); }
    if (kind === 'law') g.rep('law', -20, 'Napad na pripadnika zakona');
    if (kind === 'theft') g.rep('community', -8, 'Krađa');
    const witnesses = g.actors.filter((a) => {
      if (a.kind !== 'human' || a.hidden || a.st === 'defeated' || a.hostile || a.foe) return false;
      const d = dist2(a.x, a.z, p.x, p.z);
      return d < 45 && (d < 9 || g.world.los(a.x, a.z, p.x, p.z));
    }).map((a) => a.id);
    if (!witnesses.length) return false;
    this.pending.push({ kind, x: p.x, z: p.z, ...(victim ? { victim: victim.id } : {}), severity: SEV[kind][0], witnesses, delay: 2.5 });
    return true;
  }
  publicShot() {
    const g = this.g, p = g.s.player.position;
    if (!g.world.poiAt(p.x, p.z)?.town || g.inCombat() || g.time - this.warnT < 15) return;
    if (g.actors.some((a) => a.kind === 'human' && !a.hidden && !a.foe && dist2(a.x, a.z, p.x, p.z) < 40)) { this.warnT = g.time; g.toast('Pucanje u naselju uznemiruje ljude. Ovo je upozorenje.', 'warn'); }
  }
  update(dt: number) {
    const g = this.g, l = this.l, p = g.s.player.position;
    for (const c of this.pending) {
      c.delay -= dt;
      if (c.delay > 0) continue;
      const was = l.wantedLevel;
      l.wantedLevel = clamp(Math.max(l.wantedLevel, c.severity) + (was >= c.severity && was > 0 ? 1 : 0), 0, 3);
      l.bountyCents += SEV[c.kind][1]; l.lastCrime = { x: c.x, z: c.z }; l.detection = 'seen'; l.pursuitTimer = 0; l.spawnCd = 1.5;
      g.toast(`Svjedoci su te prijavili. Potjernica: ${g.fmt(l.bountyCents)}`, 'warn');
      g.bus.emit('sfx', { id: 'alarm' });
    }
    this.pending = this.pending.filter((c) => c.delay > 0);
    const men = g.actors.filter((a) => a.id.startsWith('law'));
    if (l.wantedLevel === 0) {
      l.detection = 'none';
      for (const a of men) if (dist2(a.x, a.z, p.x, p.z) > 45 || !g.world.los(p.x, p.z, a.x, a.z)) g.remove(a.id);
      return;
    }
    const seen = men.some((a) => a.st !== 'defeated' && dist2(a.x, a.z, p.x, p.z) < 55 && g.world.los(a.x, a.z, p.x, p.z));
    if (seen) { l.detection = 'seen'; l.pursuitTimer = 0; l.lastCrime = { x: p.x, z: p.z }; } // zadnje poznato mjesto
    else {
      l.pursuitTimer += dt;
      if (l.detection === 'seen' && l.pursuitTimer > 20) { l.detection = 'search'; l.pursuitTimer = 0; g.toast('Izgubili su ti trag. Ostani skriven.', 'info'); }
      else if (l.detection !== 'seen' && l.pursuitTimer > 12) {
        l.wantedLevel--; l.pursuitTimer = 0;
        if (l.wantedLevel === 0) g.toast(l.bountyCents > 0 ? `Potjera je obustavljena, ali potjernica od ${g.fmt(l.bountyCents)} ostaje.` : 'Potjera je obustavljena.', 'info');
      }
    }
    l.spawnCd -= dt;
    const limit = [0, 1, 3, 5][l.wantedLevel]!, alive = men.filter((a) => a.st !== 'defeated').length;
    if (alive < limit && l.spawnCd <= 0 && l.detection === 'seen' && men.length < 5 && dist2(p.x, p.z, l.lastCrime.x, l.lastCrime.z) < 90) { l.spawnCd = 9; this.spawn(); }
    for (const a of men) if (dist2(a.x, a.z, p.x, p.z) > 160 || (a.st === 'defeated' && a.t > 25)) g.remove(a.id);
  }
  /** Zamjenici dolaze izvan vidnog polja, na prohodnoj točki. */
  private spawn() {
    const g = this.g, p = g.s.player.position;
    for (let i = 0; i < 24; i++) {
      const ang = g.rng.next() * 6.283, d = g.rng.range(38, 60), x = p.x + Math.sin(ang) * d, z = p.z + Math.cos(ang) * d;
      if (!g.world.walkable(x, z, 0.5) || g.world.buildingAt(x, z) || (g.world.los(p.x, p.z, x, z) && i < 14)) continue;
      g.addActor({ id: 'law' + ++this.n, kind: 'human', name: 'Zamjenik', faction: 'law', x, z, hp: 70, hostile: false, range: 26, dmg: 6, look: { skin: 0xc98f68, coat: 0x5a5046, pants: 0x35302a, hat: 0x3a322a, hair: 0x3a2a1a, badge: true, beard: this.n % 2 === 0 } });
      return;
    }
  }
  canSurrender(): boolean {
    const g = this.g, p = g.s.player.position;
    return this.l.wantedLevel > 0 && !g.actors.some((a) => a.hostile && a.foe && a.st === 'combat' && dist2(a.x, a.z, p.x, p.z) < 60)
      && g.actors.some((a) => a.faction === 'law' && a.st !== 'defeated' && dist2(a.x, a.z, p.x, p.z) < 22);
  }
  surrender(): boolean {
    const g = this.g, p = g.s.player;
    if (!this.canSurrender()) return false;
    p.weaponDrawn = false;
    const pay = Math.min(p.moneyCents, this.l.bountyCents);
    p.moneyCents -= pay; this.l.bountyCents -= pay; this.clearPursuit();
    g.dismountForce();
    const [x, z] = doorPoint('sheriff', 3);
    g.teleport(x, z); g.bringHorse();
    g.advance(120);
    p.hp = Math.max(p.hp, 60);
    g.bus.emit('fade', { text: `Predaja. Kazna: ${g.fmt(pay)}.${this.l.bountyCents > 0 ? ` Preostali dug: ${g.fmt(this.l.bountyCents)}.` : ''}` });
    g.bus.emit('safe', { reason: 'surrender' });
    return true;
  }
  clearPursuit() {
    Object.assign(this.l, { wantedLevel: 0, detection: 'none', pursuitTimer: 0 });
    this.pending = [];
    for (const a of this.g.actors.filter((q) => q.id.startsWith('law'))) this.g.remove(a.id);
  }
  payFine(): boolean {
    const g = this.g, p = g.s.player, l = this.l;
    if (l.wantedLevel > 1 || l.bountyCents <= 0 || g.inCombat()) return false;
    const pay = Math.min(p.moneyCents, l.bountyCents);
    if (pay <= 0) return false;
    p.moneyCents -= pay; l.bountyCents -= pay;
    this.clearPursuit();
    if (l.bountyCents === 0) g.rep('law', 2, 'Plaćena kazna');
    g.toast(l.bountyCents === 0 ? 'Kazna je plaćena.' : `Ostalo je ${g.fmt(l.bountyCents)} duga.`, 'info');
    return true;
  }
}
