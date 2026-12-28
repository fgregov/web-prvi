import { BARKS } from '../content/folk';
import { CARD_TABLES, type CardTable } from '../content/stations';
import { dist2 } from '../core/math';
import { Rng, hashStr } from '../core/rng';
import type { Sim } from './Sim';
import type { Actor } from './types';

type Phase = 'wait' | 'deal' | 'play' | 'take' | 'show' | 'rest';
export interface Seat { id: string; x: number; z: number; yaw: number; hand: number[]; tricks: number }
export interface Table { def: CardTable; phase: Phase; t: number; seats: Seat[]; turn: number; lead: number; dealer: number; dealt: number; /** Cards lying on the table: whose and what. */ down: { seat: number; card: number }[]; round: number; winner: number; /** The card somebody is about to play. */ pick?: number | undefined; /** Seconds in which the dealt cards are being picked up. */ fresh?: number; /** Rounds won since these people sat down; chips keep count, nothing is at stake. */ wins?: Map<string, number> }
const HAND = 4, DEAL = 0.42, PLAY = 2.6, TAKE = 1.9, SHOW = 3.4, REST = 4.5;

/**
 * Card games between townspeople. Every table plays real rounds of a small trick game: four cards each, the highest card
 * takes the trick, most tricks take the round. Only people who are actually sitting there take part, and there are no stakes.
 */
export class CardTables {
  readonly tables = new Map<string, Table>(); private r = new Rng(hashStr('cards')); private quiet = 6;
  constructor(private g: Sim) {}
  private at(t: CardTable): Actor[] { return t.seats.flatMap((s) => { const a = this.g.actors.find((q) => q.act === 'cards' && !q.hidden && !q.path.length && dist2(q.x, q.z, s.x, s.z) < 0.35 && !this.g.dialogueWith(q.id)); return a ? [a] : []; }); }
  update(dt: number) {
    const p = this.g.s.player.position; this.quiet -= dt;
    for (const def of CARD_TABLES) {
      if (dist2(def.x, def.z, p.x, p.z) > 45) { if (this.tables.has(def.id)) this.end(this.tables.get(def.id)!, true); continue; }
      let t = this.tables.get(def.id); if (!t) { t = { def, phase: 'wait', t: 1 + this.r.next() * 3, seats: [], turn: 0, lead: 0, dealer: 0, dealt: 0, down: [], round: 0, winner: -1 }; this.tables.set(def.id, t); }
      this.step(t, dt);
    }
  }
  /** Nobody gets up in the middle of a round; the next change of plans waits until it is played out. */
  holds(id: string) { for (const t of this.tables.values()) if (t.phase !== 'wait' && t.phase !== 'rest' && t.seats.some((s) => s.id === id)) return true; return false; }
  private beat(t: Table, seat: number, k: 'deal' | 'play' | 'show' | 'take', v: number) { const a = this.g.actor(t.seats[seat]?.id ?? ''); if (a) a.beat = { k, t: v }; }
  private still(t: Table) { for (const s of t.seats) { const a = this.g.actor(s.id); if (a) delete a.beat; } }
  private end(t: Table, drop = false) { this.still(t); if (drop) this.tables.delete(t.def.id); else { t.phase = 'wait'; t.t = 3; t.seats = []; t.down = []; t.pick = undefined; t.fresh = 0; } }
  private say(t: Table, seat: number, chance: number) { const a = this.g.actor(t.seats[seat]?.id ?? ''), p = this.g.s.player.position; if (!a || this.quiet > 0 || this.g.dialogue || dist2(a.x, a.z, p.x, p.z) > 7 || this.r.next() > chance) return; this.quiet = 9; this.g.bus.emit('bark', { id: a.id, name: a.name, text: this.r.pick(BARKS.cards) }); }
  private step(t: Table, dt: number) {
    t.t -= dt; if (t.fresh) t.fresh = Math.max(0, t.fresh - dt); const who = this.at(t.def);
    if (t.phase !== 'wait' && t.seats.some((s) => !who.some((a) => a.id === s.id))) { // somebody got up: the round is void, nobody keeps a card
      this.end(t); return;
    }
    const n = t.seats.length;
    switch (t.phase) {
      case 'wait': if (t.t <= 0) { t.t = 1; if (who.length < 2) return; t.seats = who.map((a) => ({ id: a.id, x: a.x, z: a.z, yaw: a.yaw, hand: [], tricks: 0 })); t.phase = 'deal'; t.dealer = t.round % who.length; t.lead = (t.dealer + 1) % who.length; t.dealt = 0; t.down = []; t.winner = -1; t.t = DEAL; } break;
      case 'deal': { this.beat(t, t.dealer, 'deal', 1 - t.t / DEAL); if (t.t > 0) break; const s = (t.lead + t.dealt) % n; t.seats[s]!.hand.push(this.card(t)); this.g.bus.emit('sfx', { id: 'card', x: t.def.x, z: t.def.z }); if (++t.dealt >= n * HAND) { this.still(t); t.phase = 'play'; t.turn = 0; t.t = PLAY * 1.5; t.fresh = 1.3; } else t.t = DEAL; break; }
      case 'play': {
        const s = (t.lead + t.turn) % n; if (t.t < 1.5) { this.beat(t, s, 'play', 1 - t.t / 1.5); t.pick ??= this.choose(t, s); } if (t.t > 0) break; const seat = t.seats[s]!, c = t.pick ?? this.choose(t, s); t.pick = undefined;
        seat.hand.splice(seat.hand.indexOf(c), 1); t.down.push({ seat: s, card: c }); this.g.bus.emit('sfx', { id: 'card', x: t.def.x, z: t.def.z }); this.still(t); this.say(t, (s + 1) % n, 0.16);
        if (++t.turn >= n) { t.phase = 'take'; t.t = TAKE; t.winner = t.down.reduce((a, d) => (d.card % 13 > a.card % 13 ? d : a)).seat; } else t.t = PLAY * (0.7 + this.r.next() * 0.7) + 0.4; break;
      }
      case 'take': { if (t.t < 1.5) this.beat(t, t.winner, 'take', 1 - t.t / 1.5); if (t.t > 0) break; t.seats[t.winner]!.tricks++; t.down = []; this.still(t); t.lead = t.winner; t.turn = 0; if (t.seats[0]!.hand.length) { t.phase = 'play'; t.t = PLAY; } else { t.phase = 'show'; t.t = SHOW; const m = Math.max(...t.seats.map((q) => q.tricks)); t.winner = t.seats.findIndex((q) => q.tricks === m); const w = (t.wins ??= new Map()), id = t.seats[t.winner]!.id; w.set(id, (w.get(id) ?? 0) + 1); this.say(t, t.winner, 0.5); } break; }
      case 'show': this.beat(t, t.winner, 'show', 1 - t.t / SHOW); if (t.t <= 0) { this.still(t); t.phase = 'rest'; t.t = REST; t.round++; } break;
      case 'rest': if (t.t <= 0) { t.phase = 'wait'; t.t = 0; t.seats = []; } break;
    }
  }
  /** The lowest card that takes the trick, or else the lowest of all. */
  private choose(t: Table, s: number): number { const best = Math.max(-1, ...t.down.map((d) => d.card % 13)), h = [...t.seats[s]!.hand].sort((a, b) => (a % 13) - (b % 13)); return h.find((q) => q % 13 > best) ?? h[0]!; }
  /** A card that nobody at the table holds. */
  private card(t: Table): number { const used = new Set([...t.seats.flatMap((s) => s.hand), ...t.down.map((d) => d.card)]); let c = 0; do c = this.r.int(0, 51); while (used.has(c)); return c; }
}
