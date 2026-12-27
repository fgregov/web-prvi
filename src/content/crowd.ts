import { Rng, hashStr } from '../core/rng';

/** Residents added in 1.3 so that the streets are busy: name, trade and habits are seeded, so everyone stays the same person between sessions. */
export type CrowdKind = 'worker' | 'farmer' | 'miner' | 'towns' | 'dress' | 'cowhand';
export interface CrowdRow { id: string; name: string; kind: CrowdKind; woman: boolean; role: string; poi: string; primary: string; regular?: boolean }
const MEN = 'Alden,Ambrose,Anselm,Asa,Barnaby,Basil,Bertram,Boyd,Calvin,Casper,Cecil,Clement,Conrad,Cornelius,Darius,Dominic,Eamon,Edgar,Elias J.,Elmer,Emil,Ernest,Eugene,Fergus,Florian,Franklin,Gerard,Gilbert,Gustav,Henrik,Homer,Horace,Hubert,Ignacio,Isidore,Jakob,Jerome,Joaquin,Julius,Kaspar,Lars,Lemuel,Leon,Lorenzo,Luther,Marcus,Marek,Mortimer,Nestor,Oliver,Orson,Oswald,Patrick,Pavel,Philip,Rafael,Reginald,Roland,Salvador,Seth,Silvio,Stefan,Sven,Theodore,Tobias,Tomas,Ulrich,Vernon,Victor,Virgil,Wendell,Wilbur,Yusuf,Zachary'.split(',').filter((n) => !n.includes('Elias'));
const WOMEN = 'Adela,Agatha,Aida,Amelia,Anneliese,Antonia,Beatrice,Belle,Birgit,Camille,Carlota,Catherine,Cecilia,Charlotte,Cordelia,Daphne,Delphine,Edwina,Effie,Eloise,Elvira,Estelle,Eunice,Flora,Frances,Genevieve,Greta M.,Harriet A.,Helena,Henrietta,Ida,Imogen,Ingrid,Isadora,Jemima,Josephine,Kathleen,Lavinia J.,Leonora,Lillian,Louisa,Mabel A.,Magdalena,Marguerite,Marisol,Matilda,Maude,Millicent,Minerva,Muriel,Octavia,Olga,Ottilie,Philippa,Priscilla,Ramona,Rosa,Rowena,Sigrid,Susannah,Sybil,Theodora,Ursula,Viola,Wilhelmina,Winifred,Yolanda,Zelda'.split(',').filter((n) => !n.includes('.'));
const LAST = 'Abbott,Acosta,Adair,Ahlgren,Alcott,Amador,Archer,Atwood,Baird,Barlow,Becker,Benitez,Bergstrom,Birdwell,Blackwood,Bohannon,Bouchard,Bramley,Brennan,Brodie,Cahill,Calderon,Carmody,Castellan,Chandler,Coburn,Conway,Corrigan,Crandall,Dahl,Dalton,Delacroix,Denholm,Drummond,Duarte,Eastman,Eklund,Escobar,Falk,Fairbanks,Farrell,Fenwick,Fitch,Gallagher,Garland,Goodwin,Granger,Guthrie,Halloran,Hanley,Hargrove,Haskell,Hidalgo,Holloway,Hutchins,Ingram,Janssen,Jarvis,Kendrick,Keough,Kirby,Kowalski,Lachance,Langley,Larsen,Leavitt,Lombardi,Madigan,Mahoney,Mayhew,McBride,Merritt,Montoya,Moreau,Mulvaney,Nakamura,Newcomb,Norwood,Novak,Oakley,Ortega,Osborne,Pemberton,Petrov,Pickering,Quiroga,Radcliffe,Ramsey,Rasmussen,Redmond,Rivera,Rosales,Rutledge,Sandoval,Schaefer,Sheridan,Sinclair,Sorensen,Stanton,Sutter,Talbot,Thackeray,Thornton,Truman,Underhill,Valdez,Van Horn,Vickers,Wakefield,Weatherby,Whitlock,Winters,Wolfe,Yarrow,Zimmerman'.split(',');
const ROLES: Record<CrowdKind, [men: string[], women: string[]]> = {
  worker: [['Teamster', 'Carpenter', 'Mason', 'Drayman', 'Wheelwright', 'Painter', 'Well digger', 'Night porter'], ['Washerwoman', 'Kitchen hand', 'Seamstress', 'Chair caner']],
  farmer: [['Farmhand', 'Seed grower', 'Beekeeper'], ['Market gardener', 'Dairy keeper', 'Farmhand']],
  miner: [['Miner', 'Timber setter', 'Ore sorter', 'Trammer', 'Pump hand'], ['Ore sorter', 'Lamp keeper']],
  towns: [['Clerk', 'Land agent', 'Photographer', 'Druggist', 'Traveling salesman', 'Schoolmaster', 'Insurance man'], ['Bookkeeper', 'Telegraph operator', 'Music teacher']],
  dress: [['Clerk'], ['Milliner', 'Boarder', 'Lace maker', 'Housekeeper', 'Pharmacist', 'Traveler', 'Dressmaker', 'Landlady']],
  cowhand: [['Drover', 'Cowhand', 'Horse trader', 'Fence rider'], ['Cowhand', 'Horse trader']],
};
/** How many more people live in each town, and what kind of town it is. */
const TOWNS: Record<string, { n: number; mix: [CrowdKind, number][] }> = {
  last_ember: { n: 34, mix: [['towns', 5], ['dress', 6], ['worker', 5], ['cowhand', 3], ['farmer', 2]] },
  copper_bend: { n: 37, mix: [['miner', 8], ['worker', 5], ['dress', 4], ['towns', 2], ['cowhand', 1]] },
  rivermark: { n: 37, mix: [['worker', 6], ['towns', 5], ['dress', 6], ['farmer', 2]] },
  slatewater: { n: 37, mix: [['towns', 6], ['worker', 6], ['dress', 6], ['cowhand', 2]] },
  willow_crossing: { n: 35, mix: [['farmer', 7], ['cowhand', 4], ['dress', 5], ['worker', 3], ['towns', 2]] },
  juniper: { n: 20, mix: [['worker', 7], ['cowhand', 3], ['dress', 4], ['farmer', 2]] },
  mercy_station: { n: 18, mix: [['farmer', 5], ['dress', 5], ['worker', 4]] },
};
/** People who spend their day in a saloon: one pianist, card players, guests at the bar and at the tables, and one who serves. */
const ROOMS: Record<string, { pianist?: [name: string, woman: boolean]; cards: number; bar: number; sit: number }> = {
  last_ember: { pianist: ['Lionel Marsh', false], cards: 5, bar: 4, sit: 3 }, copper_bend: { pianist: ['Zdenka Hruska', true], cards: 5, bar: 3, sit: 2 }, rivermark: { pianist: ['Aurelio Ponce', false], cards: 5, bar: 3, sit: 3 }, slatewater: { pianist: ['Constantine Frye', false], cards: 5, bar: 3, sit: 3 }, juniper: { cards: 2, bar: 2, sit: 2 },
};
const JOBS: [tag: string, share: number][] = [['walk', 9], ['chat', 6], ['window', 4], ['bench', 3], ['lean', 3], ['haul', 3], ['sweep', 1], ['repair', 1], ['wash', 1], ['shopping', 1]];
export function crowd(taken: Set<string>): CrowdRow[] {
  const out: CrowdRow[] = [];
  for (const poi of Object.keys(TOWNS)) {
    const { n, mix } = TOWNS[poi]!, r = new Rng(hashStr('crowd:' + poi)), room = ROOMS[poi];
    const from = <T,>(l: [T, number][]): T => { let k = r.next() * l.reduce((a, q) => a + q[1], 0); for (const [v, w] of l) if ((k -= w) <= 0) return v; return l[0]![0]; };
    const add = (primary: string, regular = false, given?: [string, boolean]) => {
      let kind = from(mix); const woman = given ? given[1] : kind === 'dress' || r.next() < (kind === 'miner' ? 0.08 : 0.28); if (woman && kind === 'towns') kind = 'dress'; let name = given?.[0] ?? '';
      while (!name || (!given && taken.has(name))) name = r.pick(woman ? WOMEN : MEN) + ' ' + r.pick(LAST);
      taken.add(name); const role = primary === 'piano' ? 'Pianist' : primary === 'serve' ? (woman ? 'Waitress' : 'Waiter') : r.pick(ROLES[kind][woman ? 1 : 0]);
      out.push({ id: `${poi}_${regular ? 'r' : 'x'}${out.length}`, name, kind: primary === 'piano' && !woman ? 'towns' : kind, woman, role, poi, primary, ...(regular ? { regular } : {}) });
    };
    if (room) { if (room.pianist) add('piano', true, room.pianist); add('serve', true); for (let i = 0; i < room.cards; i++) add('cards', true); for (let i = 0; i < room.bar; i++) add('bar', true); for (let i = 0; i < room.sit; i++) add('saloon', true); }
    for (let i = 0; i < n; i++) add(from(JOBS));
  }
  return out;
}
/** What saloon regulars talk about. */
export const SALOON_TALK = ['The stew is better on Thursdays. Do not ask what day it is.', 'I am not losing. I am studying the other fellow.', 'That piano has been through two floods and a wedding.', 'Buy a drink, sit down, and the news will come to you.', 'I only came in to get out of the sun. That was at noon.', 'You learn more about a town from its bar than from its courthouse.'];
export const PIANO_TALK = ['I play what the room needs. Tonight it needs cheering up.', 'Two keys stick when it rains. I write around them.', 'All my own tunes. Nobody else will take the blame.', 'Ask me after this one. My hands are still busy in my head.'];
