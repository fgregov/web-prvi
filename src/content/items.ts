import type { HorseType } from '../state';

export type ItemCat = 'oruzje' | 'potrosno' | 'roba';
export interface ItemDef { id: string; name: string; cat: ItemCat; stack: number; buy: number; sell: number; desc: string; use?: 'bandage' | 'meal' | 'tonic' | 'feed' | 'coat' | 'hat' | 'food'; look?: string; icon: string }
const I = (id: string, name: string, cat: ItemCat, stack: number, buy: number, sell: number, icon: string, desc: string, use?: ItemDef['use'], look?: string): ItemDef => ({ id, name, cat, stack, buy, sell, icon, desc, ...(use ? { use } : {}), ...(look ? { look } : {}) });

/** Cijene su u centima (izmišljeni virtualni dolari). */
export const ITEMS: Record<string, ItemDef> = Object.fromEntries([
  I('bandage', 'Bandage', 'potrosno', 10, 500, 200, 'zavoj', 'Restores 25 health.', 'bandage'),
  I('meal', 'Trail Ration', 'potrosno', 10, 300, 100, 'obrok', 'Outside combat, restores 15 health and 30 stamina, and takes the edge off hunger.', 'meal'),
  I('bread_cheese', 'Bread & Cheese', 'potrosno', 5, 200, 60, 'obrok', 'Carry it and eat anywhere safe: +20 nourishment.', 'food'),
  I('packed_meal', 'Packed Meal', 'potrosno', 5, 350, 100, 'obrok', 'Carry it and eat anywhere safe: +35 nourishment.', 'food'),
  I('apple', 'Orchard Apple', 'potrosno', 10, 40, 10, 'obrok', 'A crisp apple: +8 nourishment.', 'food'),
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
  trail_warden: { id: 'trail_warden', name: 'Trail Warden', buy: 4500, damage: 20, cap: 6, cd: 0.34, reload: 1.6, range: 26, spread: 0.019, long: false, desc: 'A light, quick sidearm that forgives a hurried hand.' },
  iron_creek: { id: 'iron_creek', name: 'Iron Creek Repeater', buy: 11500, damage: 30, cap: 10, cd: 0.52, reload: 3.1, range: 44, spread: 0.011, long: true, desc: 'A deep magazine for steady fire at middle distance.' },
  silver_ridge: { id: 'silver_ridge', name: 'Silver Ridge Rifle', buy: 15000, damage: 62, cap: 4, cd: 1.35, reload: 3.3, range: 80, spread: 0.003, long: true, desc: 'One careful shot, a long way off.' },
  black_mesa: { id: 'black_mesa', name: 'Black Mesa Special', buy: 21000, damage: 42, cap: 6, cd: 0.56, reload: 2.1, range: 34, spread: 0.011, long: false, desc: 'A heavy show-piece revolver, balanced by a master.' },
};
/** Food values; the pantry items above and the menus below share them. */
export const NOURISH: Record<string, number> = { meal: 20, bread_cheese: 20, packed_meal: 35, apple: 8 };
export interface MealDef { id: string; name: string; priceCents: number; nourish: number; rest: number; /** Virtual minutes of better stamina regeneration. */ bonus: number; hp: number; item?: string; desc: string }
export const MEALS: Record<string, MealDef> = {
  bread: { id: 'bread', name: 'Bread & Cheese', priceCents: 200, nourish: 20, rest: 0, bonus: 0, hp: 5, item: 'bread_cheese', desc: 'A heel of bread and sharp yellow cheese.' },
  stew: { id: 'stew', name: 'Bean Stew', priceCents: 300, nourish: 30, rest: 0, bonus: 60, hp: 10, desc: 'Hot, thick and honest.' },
  breakfast: { id: 'breakfast', name: 'Frontier Breakfast', priceCents: 400, nourish: 40, rest: 4, bonus: 120, hp: 10, desc: 'Eggs, bacon, biscuits and strong coffee.' },
  roast: { id: 'roast', name: 'Roast Dinner', priceCents: 600, nourish: 60, rest: 0, bonus: 240, hp: 20, desc: 'Beef, potatoes and gravy. The best table in the county.' },
  packed: { id: 'packed', name: 'Packed Meal', priceCents: 350, nourish: 35, rest: 0, bonus: 0, hp: 10, item: 'packed_meal', desc: 'Wrapped in cloth and tied with string, for the road.' },
  coffee: { id: 'coffee', name: 'Coffee', priceCents: 100, nourish: 4, rest: 6, bonus: 0, hp: 0, desc: 'Black. Takes the edge off a long night.' },
};
export interface HorseDef { id: HorseType; name: string; price: number; speed: number; stamina: number; handling: number; color: number; mane: number; desc: string }
export const HORSES: Record<HorseType, HorseDef> = {
  cinder: { id: 'cinder', name: 'Cinder', price: 0, speed: 12, stamina: 100, handling: 1, color: 0x5a3a28, mane: 0x1f1712, desc: 'Your faithful horse.' },
  dustrunner: { id: 'dustrunner', name: 'Dustrunner', price: 8500, speed: 13.5, stamina: 85, handling: 0.95, color: 0xb98a58, mane: 0xe8d9b8, desc: 'Fast, but tires sooner.' },
  ironhoof: { id: 'ironhoof', name: 'Ironhoof', price: 11000, speed: 11.5, stamina: 135, handling: 1.05, color: 0x4b4a4c, mane: 0x232225, desc: 'Tough and steady.' },
};
export interface ShopDef { id: string; name: string; keeper: string; open: number; close: number; sells: Record<string, number>; weapons?: string[]; buysGoods: boolean;
  /** Building it trades in, and its regional price level (0.94 to 1.08). */ building?: string; mul?: number; kind?: 'general' | 'guns' | 'medical' | 'food' }
/** sells: početni dnevni stock. */
export const SHOPS: Record<string, ShopDef> = {
  miller: { id: 'miller', name: "Miller's General Store", keeper: 'ada', open: 7, close: 20, sells: { ammo: 14, bandage: 8, meal: 8, tonic: 5, feed: 8, scarf_teal: 1, coat_dark: 1, hat_light: 1 }, weapons: ['copper_carbine', 'dust_twin'], buysGoods: true },
  hollis: { id: 'hollis', name: 'Hollis Dry Goods', keeper: 'hollis', open: 7, close: 21, sells: { ammo: 10, bandage: 4, meal: 6, feed: 5 }, weapons: ['copper_carbine'], buysGoods: true },
  vale: { id: 'vale', name: "Dr. Vale's Clinic", keeper: 'vale', open: 0, close: 24, sells: { bandage: 8, tonic: 6 }, buysGoods: false },
  mercy: { id: 'mercy', name: 'Mercy Clinic', keeper: 'ruth', open: 0, close: 24, sells: { bandage: 6, tonic: 3 }, buysGoods: false },
  bar: { id: 'bar', name: 'The Last Ember Bar', keeper: 'miriam', open: 0, close: 24, sells: { meal: 10 }, buysGoods: false },
  gunsmith: { id: 'gunsmith', name: 'Calloway Gunsmith', keeper: 'calloway', open: 8, close: 19, sells: { ammo: 20 }, weapons: ['trail_warden', 'dust_twin', 'copper_carbine', 'iron_creek', 'silver_ridge', 'black_mesa'], buysGoods: false },
  stand_bw: { id: 'stand_bw', name: 'Bellweather Farm Stand', keeper: 'folk_bw1', open: 6, close: 20, sells: { bread_cheese: 5, packed_meal: 4, apple: 8, feed: 6 }, buysGoods: false },
  stand_sw: { id: 'stand_sw', name: 'Sweetwater Farm Stand', keeper: 'folk_sw1', open: 6, close: 20, sells: { apple: 10, bread_cheese: 4, feed: 4 }, buysGoods: false },
  peddler: { id: 'peddler', name: 'Traveling Peddler', keeper: 'enc_peddler', open: 0, close: 24, sells: { ammo: 6, bandage: 3, tonic: 2, feed: 3 }, buysGoods: true },
  // Towns of the 1.2 county. Prices differ a little by place, never enough to buy in one town and sell at a profit in another.
  bakery: { id: 'bakery', name: 'Ferro Bakery', keeper: 'folk_le_t2', open: 7, close: 20, sells: { bread_cheese: 10, packed_meal: 5, apple: 6 }, buysGoods: false, building: 'le_bakery', kind: 'food', mul: 0.96 },
  kettle: { id: 'kettle', name: 'The Blue Kettle', keeper: 'folk_le_t4', open: 7, close: 21, sells: { bread_cheese: 6, packed_meal: 6 }, buysGoods: false, building: 'le_cafe', kind: 'food' },
  tin_lamp: { id: 'tin_lamp', name: 'The Tin Lamp', keeper: 'folk_cb_t1', open: 7, close: 21, sells: { meal: 8, bread_cheese: 6 }, buysGoods: false, building: 'cb_tavern', kind: 'food' },
  cb_aid: { id: 'cb_aid', name: 'Copper Bend Aid Station', keeper: 'tate', open: 0, close: 24, sells: { bandage: 6, tonic: 3 }, buysGoods: false, building: 'cb_clinic', kind: 'medical' },
  farrow: { id: 'farrow', name: 'Farrow Farm Goods', keeper: 'whitfield', open: 6, close: 20, sells: { ammo: 6, bandage: 4, bread_cheese: 8, apple: 10, feed: 10, packed_meal: 4 }, buysGoods: true, building: 'wc_store', kind: 'general', mul: 0.95 },
  wc_med: { id: 'wc_med', name: 'Willow Aid Station', keeper: 'doyle', open: 0, close: 24, sells: { bandage: 6, tonic: 3 }, buysGoods: false, building: 'wc_aid', kind: 'medical', mul: 0.97 },
  common: { id: 'common', name: 'Mercy Common Store', keeper: 'blake', open: 7, close: 20, sells: { bandage: 6, bread_cheese: 8, apple: 8, feed: 5, packed_meal: 4 }, buysGoods: true, building: 'ms_store', kind: 'general', mul: 0.94 },
  landing: { id: 'landing', name: 'Landing Provisions', keeper: 'monroe', open: 7, close: 21, sells: { ammo: 12, bandage: 8, meal: 8, tonic: 4, feed: 6, bread_cheese: 6, scarf_teal: 1 }, weapons: ['copper_carbine'], buysGoods: true, building: 'rm_store', kind: 'general', mul: 0.97 },
  heron: { id: 'heron', name: "The Heron's Leg", keeper: 'folk_rm_t1', open: 7, close: 21, sells: { meal: 10, bread_cheese: 6 }, buysGoods: false, building: 'rm_tavern', kind: 'food' },
  rm_med: { id: 'rm_med', name: 'Rivermark Clinic', keeper: 'arnaud', open: 0, close: 24, sells: { bandage: 8, tonic: 5 }, buysGoods: false, building: 'rm_clinic', kind: 'medical' },
  trading: { id: 'trading', name: 'Juniper Trading Post', keeper: 'thorne', open: 7, close: 20, sells: { ammo: 12, bandage: 6, meal: 8, tonic: 3, feed: 8, coat_dark: 1 }, weapons: ['copper_carbine', 'dust_twin'], buysGoods: true, building: 'jr_store', kind: 'general', mul: 1.08 },
  crosscut: { id: 'crosscut', name: 'The Crosscut', keeper: 'folk_jr_t1', open: 7, close: 21, sells: { meal: 8, packed_meal: 4 }, buysGoods: false, building: 'jr_tavern', kind: 'food', mul: 1.05 },
  jr_med: { id: 'jr_med', name: 'Juniper Medical Station', keeper: 'linden', open: 0, close: 24, sells: { bandage: 6, tonic: 4 }, buysGoods: false, building: 'jr_clinic', kind: 'medical', mul: 1.05 },
  mercantile: { id: 'mercantile', name: 'Junction Mercantile', keeper: 'yee', open: 7, close: 22, sells: { ammo: 14, bandage: 8, meal: 8, tonic: 6, feed: 6, hat_light: 1, coat_dark: 1, scarf_teal: 1 }, buysGoods: true, building: 'sj_store', kind: 'general', mul: 1.02 },
  ward_guns: { id: 'ward_guns', name: 'Ward Gunsmith', keeper: 'rward', open: 8, close: 20, sells: { ammo: 24 }, weapons: ['trail_warden', 'copper_carbine', 'iron_creek', 'silver_ridge', 'black_mesa'], buysGoods: false, building: 'sj_gun', kind: 'guns', mul: 1.03 },
  whistle: { id: 'whistle', name: 'The Last Whistle', keeper: 'folk_sj_t1', open: 7, close: 21, sells: { meal: 10, bread_cheese: 6 }, buysGoods: false, building: 'sj_saloon', kind: 'food', mul: 1.03 },
  sj_med: { id: 'sj_med', name: 'Junction Clinic', keeper: 'sato', open: 0, close: 24, sells: { bandage: 8, tonic: 6 }, buysGoods: false, building: 'sj_clinic', kind: 'medical' },
  // Lodges of the country added in 1.3
  out_northgate: { id: 'out_northgate', name: 'Northgate Supplies', keeper: 'aasen', open: 6, close: 22, sells: { ammo: 10, bandage: 6, meal: 8, tonic: 3, feed: 8, packed_meal: 4 }, buysGoods: true, building: 'northgate_inn', kind: 'general', mul: 1.08 },
  out_snowline: { id: 'out_snowline', name: 'Snowline Supplies', keeper: 'kowal', open: 6, close: 22, sells: { ammo: 6, bandage: 5, meal: 8, tonic: 3, feed: 6 }, buysGoods: true, building: 'snowline_inn', kind: 'general', mul: 1.08 },
  out_halfmoon: { id: 'out_halfmoon', name: 'Halfmoon Supplies', keeper: 'pratt', open: 6, close: 22, sells: { ammo: 8, bandage: 5, meal: 8, tonic: 2, feed: 10, apple: 6 }, buysGoods: true, building: 'halfmoon_inn', kind: 'general', mul: 1.02 },
  out_reedhaven: { id: 'out_reedhaven', name: 'Reedhaven Supplies', keeper: 'osei', open: 6, close: 22, sells: { ammo: 6, bandage: 5, meal: 6, bread_cheese: 6, feed: 6 }, buysGoods: true, building: 'reedhaven_inn', kind: 'general', mul: 1.0 },
  out_relay9: { id: 'out_relay9', name: 'Relay Supplies', keeper: 'quarles', open: 6, close: 22, sells: { ammo: 10, bandage: 6, meal: 8, tonic: 3, feed: 10 }, buysGoods: true, building: 'relay9_inn', kind: 'general', mul: 1.04 },
  out_redgate: { id: 'out_redgate', name: 'Red Gate Supplies', keeper: 'cordero', open: 6, close: 22, sells: { ammo: 12, bandage: 6, meal: 8, tonic: 4, feed: 6 }, buysGoods: true, building: 'redgate_inn', kind: 'general', mul: 1.06 },
};
export interface EvidenceDef { id: string; name: string; text: string }
export const EVIDENCE: Record<string, EvidenceDef> = {
  E1: { id: 'E1', name: 'Copper Bend Debt Ledger', text: '"Worker 41 — boots $3, lamp $2, interest on the lamp $6. Not to leave until repaid." The same debt is entered three times, in three different hands.' },
  E2: { id: 'E2', name: 'Testimony of Lottie Hayes', text: '"My name is Lottie Hayes. I say this of my own free will, and I keep the right to say more." Names, dates and places follow. Given with consent.' },
  E3: { id: 'E3', name: 'Forged Warrant with a Silver Seal', text: "A court warrant for the \"return of debtors.\" The judge's signature is dated three months after the judge died, and the seal belongs to the Gray Lantern Company." },
  E4: { id: 'E4', name: 'Copy of the Vane–Rusk Contract', text: 'Silas Vane personally approves "holding the workforce until further notice." At the foot of the page, Abel Rusk confirms: "Carried out. No record."' },
  E5: { id: 'E5', name: 'List and Testimonies of the Freed', text: "Amos's list of the missing, now with check marks. Beside each name is what that person allows to be published." },
  E6: { id: 'E6', name: 'Gray Lantern Master Ledger', text: "Leather-bound, the lock removed. Every dollar of the valley's prosperity has its match in the column marked \"unpaid.\" Eleanor was right: the ledger doesn't lie." },
  A1: { id: 'A1', name: 'Disputed Trade Notice', text: 'A printed notice of "revised carrying terms" for three towns. Each copy names a different company, and all three companies share one post box in Slatewater Junction.' },
  A2: { id: 'A2', name: 'Confirmed Cargo Record', text: 'Bennett Vale\'s own count of what crossed the Rivermark dock, signed and dated. It is higher than the count the farms were paid for, by the same amount every week.' },
  A3: { id: 'A3', name: 'Farm and Market Testimony', text: 'Three price records given freely by the people who kept them: a farmer, a shopkeeper and a cart driver. Three handwritings, one missing tenth.' },
  A4: { id: 'A4', name: 'Juniper Route Record', text: 'A permitted copy of the timber route book. Loads tagged at the yard arrive under a new name and a new fee. Malcolm Ash decided himself whether his name stands on it.' },
  A5: { id: 'A5', name: 'Slatewater Station Records', text: 'Freight sheets released by the stationmaster and the telegraph office. The cars left on time. The papers for them were changed an hour later, on the account of A. Crane.' },
  A6: { id: 'A6', name: 'Consented Statements', text: 'Statements from Copper Bend and Mercy. Every page says who may read it. Two pages say "nobody yet," and are not in this bundle.' },
  A7: { id: 'A7', name: 'The Freight Dossier', text: 'All six records side by side, checked by an independent hand. One line runs through every one of them, and it ends at a warehouse on Depot Avenue.' },
};
export const SERVICES = { heal: 800, room: 500, drink: 100, rescue: 800 };
