import { INNS, type RoomDef } from '../content/inns';
import { clamp, dist2 } from '../core/math';
import { hashStr } from '../core/rng';
import type { Stay } from '../state';
import { FURN, L, buildingById, doorPoint } from '../world/layout';
import type { World } from '../world/World';
import type { Tx } from './EconomySystem';
import type { Sim } from './Sim';

const no = (why: string): Tx => ({ ok: false, why });
export type SleepChoice = 6 | 8 | 12 | 'morning';
export interface SleepPreview { hours: number; now: string; wake: string; rest: number; hp: number }
const BEDS: Record<string, [building: string, index: number]> = { h1: ['hotel', 0], h2: ['hotel', 1], h3: ['hotel', 2], i1: ['inn', 0], i2: ['inn', 1], s1: ['saloon', 0] };
for (const n of Object.values(INNS)) n.rooms.forEach((r, i) => (BEDS[r.bed] ??= [n.building, i]));
/** World position of a room's bed, read from the furniture so data and geometry cannot disagree. */
export function bedAt(bed: string): { x: number; z: number; lx: number; lz: number; building: string } {
  const [b, i] = BEDS[bed]!, bd = buildingById(b), f = FURN[bd.kind]!.filter((q) => q.k === 'bed')[i]!, [x, z] = L(bd, f.x, f.z);
  return { x, z, lx: f.x, lz: f.z, building: b };
}

/** Free floor beside a bed, always inside the same building. */
export function bedside(w: World, bed: string): [number, number] {
  const b = bedAt(bed);
  for (const r of [1.25, 1.5, 1.8]) for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; if (w.buildingAt(x, z)?.id === b.building && w.walkable(x, z, 0.42) && w.los(x, z, b.x, b.z, 1.5, 1.2)) return [x, z]; }
  return doorPoint(b.building);
}

/** Rooms: pay once at the desk, then sleep in that very bed for as long as the stay lasts. */
export class LodgingSystem {
  private busy = false;
  constructor(private g: Sim) {}
  stay(inn: string): Stay | undefined { const s = this.g.s.stays[inn]; return s && s.until > this.g.minutes() ? s : undefined; }
  /** Other guests: seeded by day; at least one room is always free. */
  occupied(inn: string, room: string): boolean {
    const d = INNS[inn]!, day = this.g.s.world.dayIndex, i = d.rooms.findIndex((r) => r.id === room);
    if (d.rooms.length < 2 || this.stay(inn)?.room === room || i === day % d.rooms.length) return false;
    return hashStr(`${room}:${day}`) % 5 < 2;
  }
  status(inn: string, r: RoomDef): 'yours' | 'occupied' | 'available' { return this.stay(inn)?.room === r.id ? 'yours' : this.occupied(inn, r.id) ? 'occupied' : 'available'; }
  /** Why the player may not lodge or sleep right now. */
  danger(): string | undefined {
    const g = this.g, p = g.s.player.position;
    if (g.inCombat() || g.s.law.wantedLevel > 0 || g.actors.some((a) => a.hostile && a.st !== 'defeated' && dist2(a.x, a.z, p.x, p.z) < 35)) return 'You cannot rest while in immediate danger.';
    if (Object.values(g.s.escort).includes('follow')) return 'Someone is depending on your escort.';
    return undefined;
  }
  rent(inn: string, room: string): Tx {
    const g = this.g, d = INNS[inn], r = d?.rooms.find((q) => q.id === room), p = g.s.player;
    if (!d || !r) return no('There is no such room.');
    const why = this.danger();
    if (why) return no(why);
    if (this.stay(inn)) return no('You already have a room here.');
    if (this.occupied(inn, room)) return no('Room Unavailable');
    if (p.moneyCents < r.priceCents) return no('Not Enough Money');
    p.moneyCents -= r.priceCents;
    g.s.stays[inn] = { room, until: g.minutes() + 1440, paidCents: r.priceCents };
    g.sfx('coin'); g.toast(`${r.name} is yours until ${g.clock()} tomorrow.`, 'info');
    g.requestCheckpoint('rent');
    return { ok: true };
  }
  hours(c: SleepChoice) { return c === 'morning' ? this.g.hoursUntil(7) : c; }
  preview(inn: string, c: SleepChoice): SleepPreview {
    const g = this.g, h = this.hours(c), m = Math.floor((g.s.world.timeMinutes + h * 60) % 1440), better = this.better(inn);
    return { hours: h, now: g.clock(), wake: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, rest: Math.round(Math.min(100 - g.s.player.rest, h * (better ? 14 : 11))), hp: Math.round(100 - g.s.player.hp) };
  }
  private better(inn: string) { const s = this.stay(inn); return INNS[inn]!.rooms.find((r) => r.id === s?.room)?.tier === 'better'; }
  /** Where to stand to use the rented bed. */
  bed(inn: string): [number, number] | undefined { const s = this.stay(inn); return s && bedside(this.g.world, s.room); }
  nearBed(inn: string) { const s = this.stay(inn); if (!s) return false; const b = bedAt(s.room), p = this.g.s.player.position; return dist2(b.x, b.z, p.x, p.z) < 3; }
  /** One synchronous transaction: time, body and position change together or not at all. */
  sleep(inn: string, c: SleepChoice): Tx {
    const g = this.g, p = g.s.player, s = this.stay(inn);
    if (this.busy) return no('You are already asleep.');
    if (!s) return no('You need to rent a room first.');
    if (!this.nearBed(inn)) return no('Your room is waiting. Walk over to the bed.');
    const why = this.danger();
    if (why) return no(why);
    if (p.mounted) return no('Dismount first.');
    this.busy = true;
    try {
      const v = this.preview(inn, c), rest = p.rest, food = p.nourishment;
      g.closeDialogue();
      g.passTime(v.hours, false);
      p.rest = clamp(rest + v.hours * (this.better(inn) || v.rest > v.hours * 11 ? 14 : 11), 0, 100);
      p.nourishment = Math.max(0, food - v.hours * 1.4);
      p.hp = 100; p.stamina = 100; g.healHorse();
      const q = bedside(g.world, s.room);
      g.teleport(q[0], q[1]);
      if (s.until <= g.minutes()) delete g.s.stays[inn];
      g.bus.emit('fade', { text: `Day ${g.s.world.dayIndex}, ${g.clock()}. You slept ${Math.round(v.hours * 10) / 10} hours.` });
      g.sfx('sleep'); g.toast(p.rest >= 75 ? 'You are well rested.' : 'You feel a little better.', 'info');
      g.bus.emit('safe', { reason: 'rest' });
      return { ok: true };
    } finally { this.busy = false; }
  }
}
