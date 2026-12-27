import { Rng } from '../core/rng';
import type { Sim } from './Sim';

/** „Tri zvona”: tri karte 1–9, jedna zamjena, veći zbroj pobjeđuje. Protivnikova ruka je fiksirana prije igračeva izbora. */
export class MiniGame {
  constructor(private g: Sim) {}
  start(stakeCents: number): { ok: boolean; why?: string } {
    const s = this.g.s;
    if (s.mini?.phase === 'choose') return { ok: false, why: 'A round is already under way.' };
    if (![0, 50, 100, 200].includes(stakeCents)) return { ok: false, why: 'The highest stake is $2.' };
    if (s.player.moneyCents < stakeCents) return { ok: false, why: "You don't have enough money for that stake." };
    s.player.moneyCents -= stakeCents;
    const seed = (s.world.rng = (s.world.rng + 0x9e3779b9) >>> 0), r = new Rng(seed);
    const d = () => r.int(1, 9);
    s.mini = { stakeCents, seed, hand: [d(), d(), d()], foe: [d(), d(), d()], swapped: false, phase: 'choose', result: '' };
    return { ok: true };
  }
  swap(i: number): boolean {
    const m = this.g.s.mini;
    if (!m || m.phase !== 'choose' || m.swapped || i < 0 || i > 2) return false;
    m.hand[i] = new Rng(m.seed ^ 0xabcdef).int(1, 9);
    m.swapped = true;
    return true;
  }
  /** Namirenje točno jednom; zatvaranje prozora usred runde također završava rundu. */
  settle() {
    const s = this.g.s, m = s.mini;
    if (!m || m.phase !== 'choose') return;
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0), a = sum(m.hand), b = sum(m.foe);
    m.phase = 'done';
    m.result = a > b ? 'win' : a < b ? 'lose' : 'draw';
    if (m.result === 'win') s.player.moneyCents += m.stakeCents * 2;
    if (m.result === 'draw') s.player.moneyCents += m.stakeCents;
  }
  close() { this.settle(); this.g.s.mini = null; }
}
