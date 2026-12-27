import type { HorseType } from '../state';

export type ItemCat = 'oruzje' | 'potrosno' | 'roba';
export interface ItemDef { id: string; name: string; cat: ItemCat; stack: number; buy: number; sell: number; desc: string; use?: 'bandage' | 'meal' | 'tonic' | 'feed' | 'coat' | 'hat'; look?: string; icon: string }
const I = (id: string, name: string, cat: ItemCat, stack: number, buy: number, sell: number, icon: string, desc: string, use?: ItemDef['use'], look?: string): ItemDef => ({ id, name, cat, stack, buy, sell, icon, desc, ...(use ? { use } : {}), ...(look ? { look } : {}) });

/** Cijene su u centima (izmišljeni virtualni dolari). */
export const ITEMS: Record<string, ItemDef> = Object.fromEntries([
  I('bandage', 'Bandage', 'potrosno', 10, 500, 200, 'zavoj', 'Restores 25 health.', 'bandage'),
  I('meal', 'Trail Ration', 'potrosno', 10, 300, 100, 'obrok', 'Outside combat, restores 15 health and 30 stamina, and takes the edge off hunger.', 'meal'),
  I('tonic', 'Tonic', 'potrosno', 5, 700, 300, 'tonik', 'Restores 35 stamina. Short cooldown.', 'tonic'),
  I('feed', 'Horse Feed', 'potrosno', 10, 300, 100, 'zob', 'Restores 25 horse stamina and strengthens your bond.', 'feed'),
  I('hide_deer', 'Deer Hide', 'roba', 10, 0, 1000, 'koza', 'Trade goods for a merchant.'),
  I('hide_rabbit', 'Rabbit Pelt', 'roba', 10, 0, 600, 'koza', 'Trade goods for a merchant.'),
  I('sage', 'Valley Sage', 'roba', 20, 0, 80, 'biljka', 'A fragrant herb. Doctors are glad to buy it.'),
  I('trinket', 'Silver Clasp', 'roba', 10, 0, 350, 'kopca', 'A trinket found along the trail.'),
  I('scarf_teal', 'Teal Coat', 'roba', 1, 1800, 800, 'kaput', 'Cosmetic: changes your coat color.', 'coat', 'teal'),
  I('coat_dark', 'Dark Coat', 'roba', 1, 1500, 600, 'kaput', 'Cosmetic: changes your coat color.', 'coat', 'dark'),
  I('hat_light', 'Light Hat', 'roba', 1, 800, 300, 'sesir', 'Cosmetic: changes your hat color.', 'hat', 'light'),
].map((d) => [d.id, d]));
export const AMMO = { id: 'ammo', name: 'Ammunition (6)', buy: 300, sell: 100, pack: 6, max: 120 };
export const SLOT_LIMIT = 24;

export interface WeaponDef { id: string; name: string; buy: number; damage: number; cap: number; cd: number; reload: number; range: number; spread: number; long: boolean; desc: string }
export const WEAPONS: Record<string, WeaponDef> = {
  ember_six: { id: 'ember_six', name: 'Ember Six', buy: 0, damage: 24, cap: 6, cd: 0.45, reload: 2, range: 28, spread: 0.016, long: false, desc: 'A dependable first revolver.' },
  copper_carbine: { id: 'copper_carbine', name: 'Copper Carbine', buy: 7500, damage: 37, cap: 7, cd: 0.7, reload: 2.6, range: 55, spread: 0.007, long: true, desc: 'Accurate at a distance.' },
  dust_twin: { id: 'dust_twin', name: 'Dust Twin', buy: 6000, damage: 48, cap: 2, cd: 0.85, reload: 2.3, range: 12, spread: 0.03, long: true, desc: 'Powerful, but only up close.' },
};
export interface HorseDef { id: HorseType; name: string; price: number; speed: number; stamina: number; handling: number; color: number; mane: number; desc: string }
export const HORSES: Record<HorseType, HorseDef> = {
  cinder: { id: 'cinder', name: 'Cinder', price: 0, speed: 12, stamina: 100, handling: 1, color: 0x5a3a28, mane: 0x1f1712, desc: 'Your faithful horse.' },
  dustrunner: { id: 'dustrunner', name: 'Dustrunner', price: 8500, speed: 13.5, stamina: 85, handling: 0.95, color: 0xb98a58, mane: 0xe8d9b8, desc: 'Fast, but tires sooner.' },
  ironhoof: { id: 'ironhoof', name: 'Ironhoof', price: 11000, speed: 11.5, stamina: 135, handling: 1.05, color: 0x4b4a4c, mane: 0x232225, desc: 'Tough and steady.' },
};
export interface ShopDef { id: string; name: string; keeper: string; open: number; close: number; sells: Record<string, number>; weapons?: string[]; buysGoods: boolean }
/** sells: početni dnevni stock. */
export const SHOPS: Record<string, ShopDef> = {
  miller: { id: 'miller', name: "Miller's General Store", keeper: 'ada', open: 7, close: 20, sells: { ammo: 14, bandage: 8, meal: 8, tonic: 5, feed: 8, scarf_teal: 1, coat_dark: 1, hat_light: 1 }, weapons: ['copper_carbine', 'dust_twin'], buysGoods: true },
  hollis: { id: 'hollis', name: 'Hollis Dry Goods', keeper: 'hollis', open: 7, close: 21, sells: { ammo: 10, bandage: 4, meal: 6, feed: 5 }, weapons: ['copper_carbine'], buysGoods: true },
  vale: { id: 'vale', name: "Dr. Vale's Clinic", keeper: 'vale', open: 0, close: 24, sells: { bandage: 8, tonic: 6 }, buysGoods: false },
  mercy: { id: 'mercy', name: 'Mercy Clinic', keeper: 'ruth', open: 0, close: 24, sells: { bandage: 6, tonic: 3 }, buysGoods: false },
  bar: { id: 'bar', name: 'The Last Ember Bar', keeper: 'miriam', open: 0, close: 24, sells: { meal: 10 }, buysGoods: false },
  peddler: { id: 'peddler', name: 'Traveling Peddler', keeper: 'enc_peddler', open: 0, close: 24, sells: { ammo: 6, bandage: 3, tonic: 2, feed: 3 }, buysGoods: true },
};
export interface EvidenceDef { id: string; name: string; text: string }
export const EVIDENCE: Record<string, EvidenceDef> = {
  E1: { id: 'E1', name: 'Copper Bend Debt Ledger', text: '"Worker 41 — boots $3, lamp $2, interest on the lamp $6. Not to leave until repaid." The same debt is entered three times, in three different hands.' },
  E2: { id: 'E2', name: 'Testimony of Lottie Hayes', text: '"My name is Lottie Hayes. I say this of my own free will, and I keep the right to say more." Names, dates and places follow. Given with consent.' },
  E3: { id: 'E3', name: 'Forged Warrant with a Silver Seal', text: "A court warrant for the \"return of debtors.\" The judge's signature is dated three months after the judge died, and the seal belongs to the Gray Lantern Company." },
  E4: { id: 'E4', name: 'Copy of the Vane–Rusk Contract', text: 'Silas Vane personally approves "holding the workforce until further notice." At the foot of the page, Abel Rusk confirms: "Carried out. No record."' },
  E5: { id: 'E5', name: 'List and Testimonies of the Freed', text: "Amos's list of the missing, now with check marks. Beside each name is what that person allows to be published." },
  E6: { id: 'E6', name: 'Gray Lantern Master Ledger', text: "Leather-bound, the lock removed. Every dollar of the valley's prosperity has its match in the column marked \"unpaid.\" Eleanor was right: the ledger doesn't lie." },
};
export const SERVICES = { heal: 800, room: 500, drink: 100, rescue: 800 };
