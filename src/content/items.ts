import type { HorseType } from '../state';

export type ItemCat = 'oruzje' | 'potrosno' | 'roba';
export interface ItemDef { id: string; name: string; cat: ItemCat; stack: number; buy: number; sell: number; desc: string; use?: 'bandage' | 'meal' | 'tonic' | 'feed' | 'coat' | 'hat'; look?: string; icon: string }
const I = (id: string, name: string, cat: ItemCat, stack: number, buy: number, sell: number, icon: string, desc: string, use?: ItemDef['use'], look?: string): ItemDef => ({ id, name, cat, stack, buy, sell, icon, desc, ...(use ? { use } : {}), ...(look ? { look } : {}) });

/** Cijene su u centima (izmišljeni virtualni dolari). */
export const ITEMS: Record<string, ItemDef> = Object.fromEntries([
  I('bandage', 'Zavoj', 'potrosno', 10, 500, 200, 'zavoj', 'Vraća 25 zdravlja.', 'bandage'),
  I('meal', 'Obrok', 'potrosno', 10, 300, 100, 'obrok', 'Izvan borbe vraća 15 zdravlja i 30 izdržljivosti.', 'meal'),
  I('tonic', 'Tonik', 'potrosno', 5, 700, 300, 'tonik', 'Vraća 35 izdržljivosti. Kratko hlađenje.', 'tonic'),
  I('feed', 'Hrana za konja', 'potrosno', 10, 300, 100, 'zob', 'Vraća 25 izdržljivosti konja i jača povezanost.', 'feed'),
  I('hide_deer', 'Jelenja koža', 'roba', 10, 0, 1000, 'koza', 'Roba za trgovca.'),
  I('hide_rabbit', 'Zečja koža', 'roba', 10, 0, 600, 'koza', 'Roba za trgovca.'),
  I('sage', 'Dolinska kadulja', 'roba', 20, 0, 80, 'biljka', 'Mirisna biljka. Liječnici je rado otkupljuju.'),
  I('trinket', 'Srebrna kopča', 'roba', 10, 0, 350, 'kopca', 'Sitnica pronađena uz put.'),
  I('scarf_teal', 'Tirkizni kaput', 'roba', 1, 1800, 800, 'kaput', 'Kozmetika: mijenja boju kaputa.', 'coat', 'teal'),
  I('coat_dark', 'Tamni kaput', 'roba', 1, 1500, 600, 'kaput', 'Kozmetika: mijenja boju kaputa.', 'coat', 'dark'),
  I('hat_light', 'Svijetli šešir', 'roba', 1, 800, 300, 'sesir', 'Kozmetika: mijenja boju šešira.', 'hat', 'light'),
].map((d) => [d.id, d]));
export const AMMO = { id: 'ammo', name: 'Municija (6)', buy: 300, sell: 100, pack: 6, max: 120 };
export const SLOT_LIMIT = 24;

export interface WeaponDef { id: string; name: string; buy: number; damage: number; cap: number; cd: number; reload: number; range: number; spread: number; long: boolean; desc: string }
export const WEAPONS: Record<string, WeaponDef> = {
  ember_six: { id: 'ember_six', name: 'Ember Six', buy: 0, damage: 24, cap: 6, cd: 0.45, reload: 2, range: 28, spread: 0.016, long: false, desc: 'Pouzdan početni revolver.' },
  copper_carbine: { id: 'copper_carbine', name: 'Copper Carbine', buy: 7500, damage: 37, cap: 7, cd: 0.7, reload: 2.6, range: 55, spread: 0.007, long: true, desc: 'Precizan na daljinu.' },
  dust_twin: { id: 'dust_twin', name: 'Dust Twin', buy: 6000, damage: 48, cap: 2, cd: 0.85, reload: 2.3, range: 12, spread: 0.03, long: true, desc: 'Snažan samo iz neposredne blizine.' },
};
export interface HorseDef { id: HorseType; name: string; price: number; speed: number; stamina: number; handling: number; color: number; mane: number; desc: string }
export const HORSES: Record<HorseType, HorseDef> = {
  cinder: { id: 'cinder', name: 'Cinder', price: 0, speed: 12, stamina: 100, handling: 1, color: 0x5a3a28, mane: 0x1f1712, desc: 'Tvoj vjerni konj.' },
  dustrunner: { id: 'dustrunner', name: 'Dustrunner', price: 8500, speed: 13.5, stamina: 85, handling: 0.95, color: 0xb98a58, mane: 0xe8d9b8, desc: 'Brz, ali se brže umara.' },
  ironhoof: { id: 'ironhoof', name: 'Ironhoof', price: 11000, speed: 11.5, stamina: 135, handling: 1.05, color: 0x4b4a4c, mane: 0x232225, desc: 'Izdržljiv i miran.' },
};
export interface ShopDef { id: string; name: string; keeper: string; open: number; close: number; sells: Record<string, number>; weapons?: string[]; buysGoods: boolean }
/** sells: početni dnevni stock. */
export const SHOPS: Record<string, ShopDef> = {
  miller: { id: 'miller', name: "Miller's General Store", keeper: 'ada', open: 7, close: 20, sells: { ammo: 14, bandage: 8, meal: 8, tonic: 5, feed: 8, scarf_teal: 1, coat_dark: 1, hat_light: 1 }, weapons: ['copper_carbine', 'dust_twin'], buysGoods: true },
  hollis: { id: 'hollis', name: 'Hollisova roba', keeper: 'hollis', open: 7, close: 21, sells: { ammo: 10, bandage: 4, meal: 6, feed: 5 }, weapons: ['copper_carbine'], buysGoods: true },
  vale: { id: 'vale', name: 'Ambulanta dr. Vale', keeper: 'vale', open: 0, close: 24, sells: { bandage: 8, tonic: 6 }, buysGoods: false },
  mercy: { id: 'mercy', name: 'Ambulanta Mercy', keeper: 'ruth', open: 0, close: 24, sells: { bandage: 6, tonic: 3 }, buysGoods: false },
  bar: { id: 'bar', name: 'Šank salona', keeper: 'miriam', open: 0, close: 24, sells: { meal: 10 }, buysGoods: false },
  peddler: { id: 'peddler', name: 'Putujući trgovac', keeper: 'enc_peddler', open: 0, close: 24, sells: { ammo: 6, bandage: 3, tonic: 2, feed: 3 }, buysGoods: true },
};
export interface EvidenceDef { id: string; name: string; text: string }
export const EVIDENCE: Record<string, EvidenceDef> = {
  E1: { id: 'E1', name: 'Dužnička knjiga Copper Benda', text: '„Rad. 41 — čizme $3, lampa $2, kamata na lampu $6. Ne smije otići dok ne vrati.” Isti dug upisan je triput, trima različitim rukopisima.' },
  E2: { id: 'E2', name: 'Svjedočanstvo Lottie Hayes', text: '„Zovem se Lottie Hayes. Ovo govorim svojom voljom i zadržavam pravo reći još.” Slijede imena, datumi i mjesta. Dano uz pristanak.' },
  E3: { id: 'E3', name: 'Krivotvoreni nalog sa srebrnim pečatom', text: 'Sudski nalog za „povrat dužnika”. Potpis suca datiran je tri mjeseca nakon sučeve smrti, a pečat pripada Gray Lantern Companyju.' },
  E4: { id: 'E4', name: 'Kopija ugovora Vane–Rusk', text: 'Silas Vane osobno odobrava „zadržavanje radne snage do daljnjega”. Dno stranice potvrđuje Abel Rusk: „Provedeno. Bez zapisa.”' },
  E5: { id: 'E5', name: 'Popis i svjedočanstva izbavljenih', text: 'Amosov popis nestalih, sada s kvačicama. Uz svako ime stoji što ta osoba dopušta da se objavi.' },
  E6: { id: 'E6', name: 'Glavna knjiga Gray Lanterna', text: 'Kožni uvez, brava skinuta. Svaki dolar prosperiteta doline ima svoj par u stupcu „neisplaćeno”. Eleanor je bila u pravu: knjiga ne laže.' },
};
export const SERVICES = { heal: 800, room: 500, drink: 100, rescue: 800 };
