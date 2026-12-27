import { AMMO, HORSES, ITEMS, SHOPS, SLOT_LIMIT, WEAPONS } from '../content/items';
import { clamp } from '../core/math';
import type { HorseType } from '../state';
import type { Sim } from './Sim';

export type Tx = { ok: true } | { ok: false; why: string };
const no = (why: string): Tx => ({ ok: false, why });
export const priceMul = (community: number) => clamp(1 - community / 500, 0.85, 1.2);

/** Sve transakcije su atomske: prvo se provjeri sve, zatim se mijenjaju obje strane. */
export class EconomySystem {
  constructor(private g: Sim) {}
  count(id: string) { return this.g.s.player.inventory.reduce((n, i) => n + (i.itemId === id ? i.quantity : 0), 0); }
  room(id: string, qty: number): boolean {
    const d = ITEMS[id];
    if (!d) return false;
    const inv = this.g.s.player.inventory;
    const free = inv.filter((i) => i.itemId === id).reduce((n, i) => n + d.stack - i.quantity, 0) + (SLOT_LIMIT - inv.length) * d.stack;
    return free >= qty;
  }
  give(id: string, qty: number): boolean {
    const d = ITEMS[id];
    if (!d || !Number.isInteger(qty) || qty <= 0 || !this.room(id, qty)) return false;
    const inv = this.g.s.player.inventory;
    let left = qty;
    for (const i of inv) if (i.itemId === id && left > 0) { const n = Math.min(left, d.stack - i.quantity); i.quantity += n; left -= n; }
    while (left > 0) { const n = Math.min(left, d.stack); inv.push({ itemId: id, quantity: n }); left -= n; }
    return true;
  }
  take(id: string, qty: number): boolean {
    if (!Number.isInteger(qty) || qty <= 0 || this.count(id) < qty) return false;
    const p = this.g.s.player;
    let left = qty;
    for (let k = p.inventory.length - 1; k >= 0 && left > 0; k--) { const i = p.inventory[k]!; if (i.itemId !== id) continue; const n = Math.min(left, i.quantity); i.quantity -= n; left -= n; }
    p.inventory = p.inventory.filter((i) => i.quantity > 0);
    return true;
  }
  stock(shop: string): Record<string, number> {
    const day = this.g.s.world.dayIndex, d = SHOPS[shop]!;
    let st = this.g.s.shops[shop];
    if (!st || st.day !== day) this.g.s.shops[shop] = st = { day, stock: { ...d.sells } };
    return st.stock;
  }
  /** Regional level of a shop, with a small lasting discount where small producers were given a fair deal. */
  level(shop?: string): number { const d = shop ? SHOPS[shop] : undefined; return clamp((d?.mul ?? 1) * (d && d.kind !== 'guns' && this.g.flag('fair_trade') ? 0.95 : 1), 0.88, 1.1); }
  buyPrice(id: string, shop?: string): number {
    const base = id === 'ammo' ? AMMO.buy : (ITEMS[id]?.buy ?? WEAPONS[id]?.buy ?? 0);
    return Math.max(this.sellPrice(id) + 1, Math.round(base * this.level(shop) * priceMul(this.g.s.reputation.community)));
  }
  sellPrice(id: string): number { return id === 'ammo' ? AMMO.sell : (ITEMS[id]?.sell ?? 0); }
  buy(shop: string, id: string, qty = 1): Tx {
    const p = this.g.s.player, d = SHOPS[shop];
    if (!d || !Number.isInteger(qty) || qty < 1) return no('Invalid quantity.');
    const why = this.g.shopRefusal(shop);
    if (why) return no(why);
    if (WEAPONS[id]) {
      if (!d.weapons?.includes(id)) return no("This shop doesn't sell that.");
      if (p.weapons.includes(id)) return no('You already own that weapon.');
      const cost = this.buyPrice(id, shop);
      if (p.moneyCents < cost) return no('Insufficient funds.');
      p.moneyCents -= cost; p.weapons.push(id); p.weaponStates[id] = { currentAmmo: 0 };
      if (p.loadout.length < 3) p.loadout.push(id); // reachable by a quick key, but never drawn on its own
      return this.after();
    }
    const st = this.stock(shop);
    if ((st[id] ?? 0) < qty) return no("The shop doesn't have that many in stock.");
    const cost = this.buyPrice(id, shop) * qty;
    if (p.moneyCents < cost) return no('Insufficient funds.');
    if (id === 'ammo') { if (p.reserveAmmo + AMMO.pack * qty > AMMO.max) return no("You can't carry more ammunition (120 at most)."); p.reserveAmmo += AMMO.pack * qty; }
    else if (!this.give(id, qty)) return no('Your inventory is full.');
    p.moneyCents -= cost; st[id] = st[id]! - qty;
    return this.after();
  }
  sell(shop: string, id: string, qty = 1): Tx {
    const p = this.g.s.player, d = SHOPS[shop];
    if (!d || !Number.isInteger(qty) || qty < 1) return no('Invalid quantity.');
    const why = this.g.shopRefusal(shop);
    if (why) return no(why);
    if (!d.buysGoods) return no("They don't buy goods here.");
    const price = this.sellPrice(id);
    if (price <= 0) return no("That can't be sold.");
    if (id === 'ammo') { if (p.reserveAmmo < AMMO.pack * qty) return no("You don't have enough ammunition."); p.reserveAmmo -= AMMO.pack * qty; }
    else if (!this.take(id, qty)) return no("You don't have that item.");
    p.moneyCents += price * qty;
    return this.after();
  }
  private after(): Tx { this.g.bus.emit('sfx', { id: 'coin' }); return { ok: true }; }

  use(id: string): Tx {
    const g = this.g, p = g.s.player, d = ITEMS[id];
    if (!d?.use) return no("This can't be used.");
    if (this.count(id) < 1) return no("You're out of this: " + d.name.toLowerCase() + '.');
    switch (d.use) {
      case 'bandage': if (p.hp >= 100) return no('Your health is already full.'); this.take(id, 1); p.hp = Math.min(100, p.hp + 25); break;
      case 'meal': if (g.inCombat()) return no("You can't eat in the middle of a fight."); if (p.hp >= 100 && p.stamina >= 100 && p.nourishment >= 97) return no("You aren't hungry."); this.take(id, 1); g.well.eatItem(id); p.hp = Math.min(100, p.hp + 15); p.stamina = Math.min(100, p.stamina + 30); break;
      case 'food': if (g.inCombat()) return no("You can't eat in the middle of a fight."); if (p.nourishment >= 97) return no("You aren't hungry."); this.take(id, 1); g.well.eatItem(id); return { ok: true };
      case 'tonic': if (p.tonicCd > 0) return no(`Wait another ${Math.ceil(p.tonicCd)} s.`); if (p.stamina >= 100) return no('Your stamina is full.'); this.take(id, 1); p.stamina = Math.min(100, p.stamina + 35); p.tonicCd = 20; break;
      case 'feed': { const h = g.horse(); if (!p.mounted && Math.hypot(h.x - p.position.x, h.z - p.position.z) > 4) return no("Your horse isn't nearby."); this.take(id, 1); h.stamina = Math.min(HORSES[h.type].stamina, h.stamina + 25); h.bond = Math.min(100, h.bond + 3); break; }
      case 'coat': p.coat = p.coat === d.look ? 'default' : d.look!; break;
      case 'hat': p.hat = p.hat === d.look ? 'default' : d.look!; break;
    }
    g.bus.emit('sfx', { id: d.use === 'coat' || d.use === 'hat' ? 'cloth' : 'heal' });
    return { ok: true };
  }
  buyHorse(t: HorseType): Tx {
    const g = this.g, p = g.s.player, h = g.s.horses, d = HORSES[t];
    if (h.owned.some((o) => o.type === t)) return no('You already own that horse.');
    if (p.moneyCents < d.price) return no('Insufficient funds.');
    if (p.mounted) return no('Dismount first.');
    p.moneyCents -= d.price;
    h.owned.push({ type: t, hp: 100, stamina: d.stamina, bond: 5, x: 0, z: 0, yaw: 0, mode: 'stabled' });
    this.setHorse(t);
    return this.after();
  }
  setHorse(t: HorseType): Tx {
    const g = this.g, h = g.s.horses, nw = h.owned.find((o) => o.type === t);
    if (!nw) return no("You don't own that horse.");
    if (g.s.player.mounted) return no('Dismount first.');
    g.horse().mode = 'stabled';
    h.active = t;
    const pt = g.nearHitch();
    Object.assign(nw, { x: pt[0], z: pt[1], mode: 'idle' });
    return { ok: true };
  }
}
