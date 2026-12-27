import { ITEMS, MEALS, NOURISH, type MealDef } from '../content/items';
import { clamp } from '../core/math';
import type { Tx } from './EconomySystem';
import type { Sim } from './Sim';

const no = (why: string): Tx => ({ ok: false, why });
/** Virtual minutes to lose one point while walking about. A normal day costs roughly half of each bar. */
const FOOD = 0.04, REST = 0.034;
export const LEVELS = [[75, 'Good'], [45, 'Fair'], [20, 'Low'], [-1, 'Very low']] as const;
export const levelName = (v: number) => LEVELS.find(([m]) => v >= m)![1];

/**
 * Nourishment and rest. Both only ever change with played virtual time, never with the wall clock,
 * and only nudge stamina regeneration: nobody starves, collapses or gets locked out of the story.
 */
export class WellbeingSystem {
  private noteAt = new Map<string, number>();
  constructor(private g: Sim) {}
  /** min: virtual minutes played; effort: 1 on foot, more when sprinting or riding hard. */
  drain(min: number, effort = 1) {
    const p = this.g.s.player;
    p.nourishment = clamp(p.nourishment - FOOD * min * effort, 0, 100);
    p.rest = clamp(p.rest - REST * min * effort, 0, 100);
  }
  update(dt: number) {
    const g = this.g, p = g.s.player, hard = p.mounted ? (g.horseSpeed > 8 ? 1.35 : 1.1) : g.playerSpeed > 4.5 ? 1.7 : g.playerSpeed > 0.5 ? 1.1 : 0.8;
    this.drain(dt, hard);
    if (p.nourishment < 40) this.note('food', 'You are getting hungry.');
    if (p.rest < 40) this.note('rest', 'Fatigue is reducing stamina recovery.');
  }
  private note(k: string, text: string) {
    const g = this.g;
    if ((this.noteAt.get(k) ?? -1e9) > g.time - 420 || g.dialogue || g.inCombat()) return;
    this.noteAt.set(k, g.time); g.toast(text, 'info');
  }
  bonusActive() { return this.g.s.player.mealBonusUntil > this.g.minutes(); }
  /** 0.65 (exhausted and starving) … 1.10 (well rested, well fed, good meal). */
  staminaRegenMultiplier() { const p = this.g.s.player; return clamp(0.65 + 0.2 * (p.rest / 100) + 0.15 * (p.nourishment / 100) + (this.bonusActive() ? 0.1 : 0), 0.65, 1.1); }

  private feed(nourish: number, hp: number, rest: number, bonus: number) {
    const g = this.g, p = g.s.player;
    p.nourishment = Math.min(100, p.nourishment + nourish); p.hp = Math.min(100, p.hp + hp); p.rest = Math.min(100, p.rest + rest);
    // A better meal extends the good effect; two meals never add up.
    if (bonus) p.mealBonusUntil = Math.max(p.mealBonusUntil, g.minutes() + bonus);
    g.toast(`Meal consumed: +${nourish} nourishment.`, 'info');
  }
  eatHere(id: string): Tx {
    const g = this.g, p = g.s.player, m = MEALS[id];
    if (!m) return no('That is not on the menu.');
    const why = this.refusal();
    if (why) return no(why);
    if (p.nourishment >= 97 && !(id === 'coffee' && p.rest < 97)) return no('You are too full to eat another bite.');
    if (p.moneyCents < m.priceCents) return no('Insufficient funds.');
    p.moneyCents -= m.priceCents;
    this.feed(m.nourish, m.hp, m.rest, m.bonus);
    g.advance(id === 'coffee' ? 8 : 20); g.sfx('eat'); g.requestCheckpoint('meal');
    return { ok: true };
  }
  buyToCarry(id: string): Tx {
    const g = this.g, p = g.s.player, m = MEALS[id];
    if (!m?.item) return no('That cannot be packed to go.');
    const why = this.refusal();
    if (why) return no(why);
    if (p.moneyCents < m.priceCents) return no('Insufficient funds.');
    if (!g.eco.room(m.item, 1)) return no('Your inventory is full.');
    g.eco.give(m.item, 1); p.moneyCents -= m.priceCents; g.sfx('coin');
    g.toast(`+1 ${ITEMS[m.item]!.name}`, 'info');
    return { ok: true };
  }
  private refusal() { return this.g.inCombat() ? 'Not in the middle of a fight.' : this.g.s.law.wantedLevel >= 2 ? 'They will not serve you while you are wanted.' : undefined; }
  /** Called by the inventory after it has taken exactly one item. */
  eatItem(id: string) { const g = this.g; this.feed(NOURISH[id] ?? 0, 5, 0, 0); g.sfx('eat'); }
  /** Broke and hungry: a free bowl once a day, so food can never block the campaign. */
  charity(): Tx {
    const g = this.g, p = g.s.player;
    if (p.moneyCents >= 200) return no('The free bowl is for folks who cannot pay.');
    if (p.nourishment >= 45) return no('You are not hungry enough to take somebody else’s bowl.');
    if (!g.cooldownReady('charity')) return no('You already had a free bowl today.');
    g.s.cooldowns['charity'] = g.minutes() + 1440;
    this.feed(25, 5, 0, 0); g.sfx('eat');
    return { ok: true };
  }
  menu(ids: string[]): MealDef[] { return ids.map((i) => MEALS[i]!).filter(Boolean); }
}
