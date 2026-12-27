import { Rng, hashStr } from '../core/rng';
import type { Look, NpcDef } from './npcs';

/** What a resident does, by part of the day. Tags name stations; `stroll` walks the street. */
export interface Life { primary: string; secondary: string[]; day: string[]; evening: string[]; rain: string[]; from: number; to: number }
export interface FolkDef extends NpcDef { life: Life; seed: number }

const SKIN = [0xe0b08c, 0xc98f68, 0x8a5a3c, 0x5f3d2a, 0xf0c8a4, 0xb47a54, 0x744a32], HAIR = [0x2a1c12, 0x5a3a20, 0x8a5a2a, 0x15100e, 0xb0a898, 0x9a4a22, 0x3a2a1e];
const CLOTH = [0x6a5a4a, 0x5a6a72, 0x7a4a3a, 0x5a6a4a, 0x8a7a5a, 0x4a4a5a, 0x8a5a5a, 0x3f5a5c, 0x9a7a4a], DARK = [0x3a342c, 0x2c3036, 0x3d3428, 0x34302a, 0x3a4250], PALE = [0xd8cba8, 0xc8b890, 0xe0d6c0, 0xb0a890, 0xc9b99a], ACCENT = [0x8a3a2a, 0x5c8d92, 0xb08a3a, 0x4a6a7a, 0x7a2f3a];
type Kind = 'worker' | 'farmer' | 'miner' | 'towns' | 'dress' | 'deputy' | 'cowhand';
/** Seeded clothing: the same person looks the same in every session. */
function dress(seed: number, k: Kind, woman: boolean): Look {
  const r = new Rng(seed), p = <T,>(a: readonly T[]): T => a[Math.floor(r.next() * a.length)]!, yes = (q: number) => r.next() < q;
  const l: Look = { skin: p(SKIN), hair: p(HAIR), coat: p(CLOTH), pants: p(DARK), scale: 0.95 + r.next() * 0.09, stout: 0.94 + r.next() * 0.2 };
  if (woman) { l.longHair = yes(0.4); l.bun = !l.longHair; if (yes(0.25)) l.freckles = true; } else { if (yes(0.35)) l.beard = true; else if (yes(0.45)) l.moustache = true; }
  if (k === 'dress') { Object.assign(l, { skirt: true, bodice: p(DARK), pants: p(CLOTH) }); if (yes(0.45)) l.stripes = p(PALE); if (yes(0.4)) l.pendant = true; if (yes(0.45)) l.headscarf = p(ACCENT); else if (yes(0.4)) { l.hat = p(PALE); l.hatStyle = 'bonnet'; } if (yes(0.4)) l.apron = true; return l; }
  l.shirt = p(PALE); l.rolled = yes(0.5);
  if (yes(0.6)) l.vest = p(DARK);
  if (yes(0.45)) l.scarf = p(ACCENT);
  if (k === 'towns') { l.hatStyle = yes(0.5) ? 'bowler' : 'flat'; l.hat = p(DARK); if (yes(0.6)) l.tie = p(ACCENT); if (yes(0.3)) l.glasses = true; delete l.scarf; }
  else if (k === 'farmer') { l.hatStyle = yes(0.6) ? 'straw' : 'wide'; l.hat = l.hatStyle === 'straw' ? 0xd0b070 : 0x7a6040; l.rolled = true; l.strap = yes(0.4); }
  else if (k === 'miner') { l.hatStyle = 'flat'; l.hat = 0x3a3028; l.rolled = true; }
  else { l.hatStyle = 'wide'; l.hat = p([0x5a4630, 0x3a322a, 0x8a6a3a, 0x2f2822]); l.strap = yes(0.5); }
  if (k === 'deputy') { l.badge = true; l.vest = 0x3a322a; l.strap = true; }
  if (k === 'cowhand' && yes(0.4)) l.bandolier = true;
  return l;
}
const TALK: Record<Kind, string[]> = {
  worker: ['Another crate, another dime.', 'If it is heavy, it is mine. If it is light, somebody else got there first.', 'Mind your back around that wagon.', 'They say the hotel has clean sheets now. I would not know.'],
  farmer: ['Corn does not care who owns the bank.', 'Good soil, bad creditors. That is farming here.', 'Rain would be welcome. Company men would not.', 'Early to rise, late to complain.'],
  miner: ['Dust in the lungs, dust in the pocket.', 'You hear the mountain before you see it move.', 'Shift bell goes when it goes.', 'Copper today. Debt tomorrow.'],
  towns: ['Fine day, if you keep out of the wind.', 'The paper says little and means less.', 'I hear Miriam knows more than the sheriff.', 'You are the Reed boy, are you not? The courier.'],
  dress: ['The well water is sweet this week.', 'I keep my own accounts, thank you.', 'Have you eaten? You look like the road.', 'Miss Finch wants more slates for the schoolroom.'],
  deputy: ['Keep it holstered and keep it friendly.', 'Quiet street. I like it that way.', 'Sheriff Flint wants names, not bodies.'],
  cowhand: ['Cattle are honest. They want grass.', 'Count them twice, that is my rule.', 'Your horse has a good eye.', 'Fence is down again on the east side.'],
};
const DAY: Record<Kind, Pick<Life, 'day' | 'evening' | 'rain'>> = {
  worker: { day: ['haul', 'repair', 'haul', 'chop', 'sweep', 'feed'], evening: ['saloon', 'bench', 'chat', 'table'], rain: ['saloon', 'lobby', 'shopping', 'table', 'lean'] },
  farmer: { day: ['hoe', 'pick', 'haul', 'feed', 'chop', 'wash'], evening: ['bench', 'shed', 'meal', 'water'], rain: ['shed', 'meal', 'bench'] },
  miner: { day: ['dig', 'haul', 'dig', 'chat'], evening: ['bench', 'chat', 'lean', 'shopping'], rain: ['lean', 'shopping', 'bench'] },
  towns: { day: ['chat', 'shopping', 'bench', 'stroll', 'lobby', 'lean'], evening: ['saloon', 'lobby', 'bench', 'table'], rain: ['saloon', 'lobby', 'shopping', 'table'] },
  dress: { day: ['shopping', 'wash', 'chat', 'sweep', 'water', 'stroll', 'pick'], evening: ['lobby', 'bench', 'saloon', 'chat', 'meal'], rain: ['lobby', 'shopping', 'meal', 'shed'] },
  deputy: { day: ['patrol'], evening: ['patrol'], rain: ['patrol'] },
  cowhand: { day: ['feed', 'repair', 'milk', 'haul', 'chop', 'hoe'], evening: ['bench', 'shed', 'chat'], rain: ['shed', 'bench'] },
};
const ROLE: Record<Kind, string> = { worker: 'Hired hand', farmer: 'Farmhand', miner: 'Miner', towns: 'Townsman', dress: 'Resident', deputy: 'Deputy', cowhand: 'Cowhand' };
type Row = [id: string, name: string, kind: Kind, woman?: boolean, role?: string, fixed?: string];
const CAST: Record<string, Row[]> = {
  last_ember: [['le1', 'Simon Boyd', 'worker'], ['le2', 'Marta Quill', 'dress', true, 'Seamstress'], ['le3', 'Eben Rowe', 'towns', false, 'Bank clerk'], ['le4', 'Lucia Ferro', 'dress', true, 'Baker'], ['le5', 'Caleb Dunn', 'worker', false, 'Teamster'], ['le6', 'Obed Harker', 'towns', false, 'Barber'], ['le7', 'Ivy Marlowe', 'dress', true, 'Boarder'], ['le8', 'Hector Salas', 'worker', false, 'Roofer'], ['le9', 'Deputy Ruiz', 'deputy', false, 'Deputy', 'patrol'], ['le10', 'Agnes Pell', 'dress', true, 'Widow'], ['le11', 'Rufus Teague', 'cowhand', false, 'Drover'], ['le12', 'Nell Avery', 'dress', true, 'Hotel maid', 'sweep'], ['le13', 'Augustin Webb', 'towns', false, 'Notary'], ['le14', 'Bram Tolliver', 'worker', false, 'Stable hand', 'feed'], ['le15', 'Sadie Crewe', 'dress', true, 'Saloon cook'], ['le16', 'Orrin Tate', 'towns', false, 'Surveyor']],
  copper_bend: [['cb1', 'Jory Pascoe', 'miner'], ['cb2', 'Milan Kovar', 'miner'], ['cb3', 'Della Strand', 'dress', true, 'Laundress', 'wash'], ['cb4', 'Festus Lyle', 'worker', false, 'Teamster'], ['cb5', 'Watchman Greer', 'deputy', false, 'Company watchman', 'patrol'], ['cb6', 'Iona Beck', 'dress', true], ['cb7', 'Cyrus Nance', 'miner'], ['cb8', 'Abner Voss', 'towns', false, 'Assayer']],
  mercy_station: [['ms1', 'Thea Lowell', 'farmer', true, 'Gardener'], ['ms2', 'Jesse Oakes', 'farmer'], ['ms3', 'Alma Prior', 'dress', true, 'Weaver']],
  willow_crossing: [['wc1', 'Dutch Farrow', 'cowhand', false, 'Ranch hand'], ['wc2', 'Pilar Ansel', 'farmer', true, 'Ranch hand'], ['wc3', 'Newt Hobbs', 'cowhand', false, 'Ranch hand']],
  bellweather: [['bw1', 'Opal Bellweather', 'farmer', true, 'Farmer', 'stall'], ['bw2', 'Enoch Bellweather', 'farmer', false, 'Farmer'], ['bw3', 'Ruben Sayle', 'farmer'], ['bw4', 'Hattie Coombs', 'farmer', true], ['bw5', 'Levi Marsh', 'farmer']],
  sweetwater: [['sw1', 'Judith Orr', 'farmer', true, 'Orchard keeper', 'stall'], ['sw2', 'Anton Lisk', 'farmer', false, 'Cider maker'], ['sw3', 'Fern Dabney', 'farmer', true, 'Picker', 'pick'], ['sw4', 'Percy Oakes', 'farmer', false, 'Picker', 'pick']],
  tanner: [['tr1', 'Cole Tanner', 'cowhand', false, 'Rancher'], ['tr2', 'Bess Tanner', 'cowhand', true, 'Rancher'], ['tr3', 'Mateo Rojas', 'cowhand'], ['tr4', 'Shep Willard', 'cowhand'], ['tr5', 'Lena Frye', 'farmer', true, 'Ranch cook']],
  halfway: [['hw1', 'Dora Marsh', 'dress', true, 'Inn cook', 'cook'], ['hw2', 'Ned Pickett', 'worker', false, 'Ostler'], ['hw3', 'Lyman Shaw', 'towns', false, 'Traveling salesman', 'table']],
};
export const FOLK: FolkDef[] = Object.entries(CAST).flatMap(([poi, rows]) => rows.map(([id, name, k, woman = false, role, fixed]): FolkDef => {
  const seed = hashStr('folk:' + id), d = DAY[k];
  return {
    id: 'folk_' + id, name, role: role ?? (k === 'towns' && woman ? 'Resident' : ROLE[k]), faction: k === 'deputy' ? (poi === 'copper_bend' ? 'company' : 'law') : 'civil', poi, critical: false, work: [0, 0, 0], look: dress(seed, k, woman), lines: TALK[k], seed,
    life: { primary: fixed ?? d.day[0]!, secondary: d.day.slice(1), day: fixed ? [fixed, fixed, fixed, ...d.day] : d.day, evening: fixed === 'cook' ? ['cook', ...d.evening] : d.evening, rain: fixed === 'cook' ? ['cook'] : d.rain, from: k === 'farmer' || k === 'cowhand' ? 5 : 6, to: k === 'towns' || k === 'worker' ? 23 : 21 },
  };
}));
/** Short remarks spoken in passing; always shown as text, never claimed as recorded voices. */
export const BARKS = {
  day: ['Morning.', 'Howdy.', 'Watch the mud.', 'Easy, friend.', 'Good weather for riding.', 'Mind the crates!', 'Another day, another dollar owed.'],
  evening: ['Evening.', 'Long day.', 'First round is on you, I hear.', 'Lamps are lit early tonight.'],
  rain: ['There goes the washing.', 'Get in out of that rain!', 'Road will be soup by morning.'],
  farm: ['Watch the rows, please.', 'Corn is standing well.', 'Water is by the well, help yourself.'],
  danger: ['Get inside!', 'Somebody fetch Sheriff Flint!', 'Heads down!'],
};
