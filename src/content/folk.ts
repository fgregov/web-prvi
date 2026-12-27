import { OUT_PEOPLE, REGION_OF, REGION_TALK } from './outfolk';
import { Rng, hashStr } from '../core/rng';
import { PIANO_TALK, SALOON_TALK, crowd } from './crowd';
import type { Look, NpcDef } from './npcs';

/** What a resident does, by part of the day. Tags name stations; `stroll` walks the street. */
export interface Life { primary: string; secondary: string[]; day: string[]; evening: string[]; rain: string[]; from: number; to: number }
export interface FolkDef extends NpcDef { life: Life; seed: number; /** Holds a counter through opening hours. */ post?: boolean; /** Spends the day in the saloon of the town. */ regular?: boolean }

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
/** Local knowledge, mixed with what each trade talks about. */
const LOCAL: Record<string, string[]> = {
  last_ember: ['Market Street is worth a walk. Bring a sack and some patience.', 'They finished the depot at the end of Station Road. Now everybody arrives at once.', 'Cedar Row used to be a goat path. The goats have not forgiven us.', 'The Courier comes out when Mr. Rowan is satisfied, which is not often.', 'You can get a proper coffee at the Blue Kettle, if Bertha likes your boots.'],
  copper_bend: ['The cooperative reads the figures aloud now. Every Friday, every figure.', 'There is a lamp in every window on Prospectors\' Row. That is new.', 'Edwin Pike can mend anything but a temper.', 'Red dust in the bread again. You stop noticing. That is the worrying part.', 'The boarding house on Ledger Street takes honest money and no nonsense.'],
  willow_crossing: ['Haymarket Street smells of clover until about nine. After that it smells of cattle.', 'The Grange votes on everything. We voted on the color of the ballot box.', 'You can see the whole valley\'s weather from the bridge.', 'Best pears are on Orchard Lane, by the third gate. I did not tell you that.'],
  mercy_station: ['The kitchen feeds forty on a quiet day. Nobody counts on a busy one.', 'We built Haven Court ourselves. That is why no two doors match.', 'The garden committee meets at dusk. It ends when the lamp does.', 'People come to rest a night and stay to paint a fence.'],
  rivermark: ['The Exchange posts prices at noon. By one, everybody disagrees.', 'Fog comes up Dock Street like it owns the place.', 'Three boats in, two boats out, and one that has been leaving since April.', 'Pearl Row has the best balconies. Watermill Lane has the best bread.', 'You smell the river before you see it, and you miss it after you leave.'],
  juniper: ['Saw stops at six. You do not notice the noise until then.', 'Firewood first, conversation second. That is how we greet people up here.', 'The meeting house was a chapel, a school and a barn. It was best as a barn.', 'If you see Delia North saddling up in a hurry, go indoors.'],
  slatewater: ['Set your watch by the depot. Everyone else does.', 'Everything in this town is arriving, leaving or in crates.', 'The wire says it rained in the capital. It did not rain here. That is news now.', 'Half of Depot Avenue rents from Mr. Crane. The other half used to.', 'Slate Row is quiet. The trains made us appreciate it.'],
  farm: ['We are a long ride from anybody. It keeps the visits short and the welcomes long.', 'You are the first face this week that was not a cow.', 'Take water for the horse. The trough is there for that.'],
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
/** People of the 1.2 county: id | name | kind | m/w | role | workplace building or activity | home | post */
const PEOPLE: Record<string, string> = {
  last_ember: `le_t1|Joel Brandon|worker|m|Print hand|le_press|le_c1
le_t2|Minnie Ferro|dress|w|Baker|le_bakery|le_c2|post
le_t3|Harold Quill|towns|m|Tailor|le_tailor|le_c3|post
le_t4|Bertha Lind|dress|w|Café keeper|le_cafe|le_c5|post
le_t5|Otto Reinholt|worker|m|Farrier|le_smithy|le_c6
le_t6|Wilhelmina Stagg|towns|w|Stage clerk|le_depot|le_e3|post
le_t7|Philip Ansley|towns|m|Records clerk|le_records|le_k1
le_t8|Judge Horace Penn|towns|m|County judge|le_court|le_k4
le_t9|Marian Cole|dress|w|Assistant teacher|le_school|le_n6
le_t10|Rosa Delgado|farmer|w|Market gardener|stall|le_m1
le_t11|Arlo Fenn|farmer|m|Produce seller|stall|le_m2
le_t12|Tilda Groves|dress|w|Cloth seller|stall|le_m4
le_t13|Gus Whitlock|worker|m|Carpenter's hand|le_carp|le_m5
le_t14|Deputy Moira Lane|deputy|w|Deputy|patrol|le_e4
le_t15|Virgil Poole|worker|m|Freight loader|haul|le_m6
le_t16|Clement Ashby|towns|m|Land agent||le_c7
le_t17|Beulah Knox|dress|w|Seamstress|le_tailor|le_c8
le_t18|Hank Dillard|cowhand|m|Wagon driver||le_c10
le_t19|Lenora Pitt|dress|w|Piano teacher||le_c11
le_t20|Elmer Sykes|worker|m|Lamplighter|sweep|le_c4`,
  copper_bend: `cb_t1|Rhoda Penn|dress|w|Tavern keeper|cb_tavern|cb_g1|post
cb_t2|Ivo Kovar|miner|m|Miner|dig|cb_m1
cb_t3|Garret Lowe|miner|m|Miner|dig|cb_m2
cb_t4|Mabry Stone|miner|m|Shift leader||cb_m3
cb_t5|Tessa Lowe|dress|w|Cooperative clerk|cb_coop|cb_m2
cb_t6|Hamish Gunn|worker|m|Smith's hand|cb_foundry|cb_m4
cb_t7|Peder Strand|worker|m|Timberman|repair|cb_m5
cb_t8|Lupe Marquez|dress|w|Washhouse keeper|wash|cb_m6
cb_t9|Arthur Dowd|miner|m|Ore sorter|haul|cb_m7
cb_t10|Nan Pascoe|farmer|w|Kitchen gardener|hoe|cb_e3
cb_t11|Silvio Conti|miner|m|Miner||cb_e4
cb_t12|Ellis Rudd|towns|m|Assay clerk||cb_g2`,
  willow_crossing: `wc_t1|Ambrose Lyle|farmer|m|Wheat farmer|hoe|wc_r1
wc_t2|Corinne Lyle|farmer|w|Wheat farmer|hoe|wc_r1
wc_t3|Jeb Farrow|cowhand|m|Herdsman|feed|wc_o1
wc_t4|Martha Dunbar|dress|w|Cheesemaker|stall|wc_o3
wc_t5|Eli Dunbar|farmer|m|Orchard keeper|pick|wc_o3
wc_t6|Sven Halloran|worker|m|Farrier|wc_smithy|wc_h6
wc_t7|Lettie Vaughn|farmer|w|Beekeeper||wc_o4
wc_t8|Chester Vaughn|cowhand|m|Rancher|repair|wc_o4
wc_t9|Prudence Hale|dress|w|Farmer|stall|wc_r3
wc_t10|Amos Tidwell|farmer|m|Hired hand|haul|wc_o5
wc_t11|Ruby Sandoval|cowhand|w|Ranch hand|feed|wc_w2
wc_t12|Ignacio Sandoval|cowhand|m|Ranch hand|repair|wc_w3
wc_t13|Winnie Marsh|dress|w|Grange secretary|meeting|wc_w4`,
  mercy_station: `ms_t1|Gabriel Stone|worker|m|Builder|repair|ms_g3
ms_t2|Naomi Stone|dress|w|Seamstress|chat|ms_g3
ms_t3|Tobiah Hill|farmer|m|Gardener|hoe|ms_g4
ms_t4|Celia Marrow|dress|w|Kitchen cook|ms_kitchen|ms_g5|post
ms_t5|Ansel Whitby|worker|m|Woodworker|ms_work|ms_g6
ms_t6|Phoebe Lark|farmer|w|Seed keeper|hoe|ms_g7
ms_t7|Moses Hill|towns|m|Retired teacher|bench|ms_l4`,
  rivermark: `rm_t1|Greta Holm|dress|w|Tavern keeper|rm_tavern|rm_p2|post
rm_t2|Nils Holm|worker|m|Wharf hand|haul|rm_p2
rm_t3|Abel Tarrow|worker|m|Wharf hand|haul|rm_p3
rm_t4|Cyrus Bright|worker|m|Crane operator|repair|rm_p4
rm_t5|Dinah Bright|dress|w|Net mender|bench|rm_p4
rm_t6|Lucas Fontaine|towns|m|Shipping agent|rm_ship|rm_p6
rm_t7|Marguerite Fontaine|towns|w|Merchant||rm_p6
rm_t8|Postmaster Alden Fry|towns|m|Postmaster|rm_post|rm_p7
rm_t9|Hattie Fry|dress|w|Bookkeeper||rm_p7
rm_t10|Jacob Millward|worker|m|Miller|rm_mill|rm_w6
rm_t11|Susannah Millward|dress|w|Miller|rm_mill|rm_w6
rm_t12|Deputy Amos Kerr|deputy|m|Harbor watch|patrol|rm_w7
rm_t13|Teodoro Ruiz|farmer|m|Fish seller|stall|rm_w8
rm_t14|Carmen Ruiz|dress|w|Fruit seller|stall|rm_w8
rm_t15|Wendell Oakes|worker|m|Cooper|repair|rm_w10
rm_t16|Lila Oakes|dress|w|Laundress|wash|rm_w10
rm_t17|Barge Tom Quincy|worker|m|Bargeman|haul|rm_f1
rm_t18|Effie Quincy|dress|w|Hotel maid|sweep|rm_f1
rm_t19|Rafe Collier|cowhand|m|Teamster||rm_f2
rm_t20|Ottilie Brandt|towns|w|Exchange clerk||rm_f2
rm_t21|Simeon Drake|worker|m|Sailmaker||rm_p8
rm_t22|Josette Drake|dress|w|Rope seller|stall|rm_p8
rm_t23|Clive Nash|towns|m|Insurance man||rm_p9
rm_t24|Pearl Nash|dress|w|Singer||rm_p9
rm_t25|Marcus Teel|worker|m|Warehouse hand|rm_ware|rm_p3`,
  juniper: `jr_t1|Ingrid Solberg|dress|w|Tavern keeper|jr_tavern|jr_r2|post
jr_t2|Lars Solberg|worker|m|Sawyer|jr_mill|jr_r2
jr_t3|Angus Reeve|worker|m|Logger|chop|jr_p1
jr_t4|Moira Reeve|dress|w|Weaver|chat|jr_p1
jr_t5|Pascal Dubois|worker|m|Logger|chop|jr_p2
jr_t6|Finn Garrity|worker|m|Log driver|haul|jr_p3
jr_t7|Bridget Garrity|farmer|w|Goat keeper|feed|jr_p3
jr_t8|Oskar Lindqvist|worker|m|Cooper|repair|jr_p4
jr_t9|Hedda Lindqvist|dress|w|Midwife||jr_p4
jr_t10|Deputy Cal Mercer|deputy|m|Ridge deputy|patrol|jr_p5
jr_t11|Ellen Ash|dress|w|Schoolteacher|meeting|jr_c1
jr_t12|Reuben Tack|cowhand|m|Packer|feed|jr_p6
jr_t13|Willa Tack|cowhand|w|Horse trainer|feed|jr_p6
jr_t14|Jasper Knowles|worker|m|Trapper|bench|jr_p7
jr_t15|Edith Knowles|dress|w|Preserve maker|jr_store|jr_p7
jr_t16|Tom Birch|worker|m|Yard hand|haul|jr_p8
jr_t17|Nettie Birch|farmer|w|Gardener|hoe|jr_c2
jr_t18|Rolf Hagen|towns|m|Mapmaker||jr_c3
jr_t19|Astrid Hagen|dress|w|Candle maker||jr_c4
jr_t20|Quentin Moss|towns|m|Timber buyer||jr_c6`,
  slatewater: `sj_t1|Dorothea Finch|dress|w|Saloon keeper|sj_saloon|sj_e1|post
sj_t2|Emmett Slade|worker|m|Porter|haul|sj_s3
sj_t3|Benny Cho|worker|m|Track hand|repair|sj_s3
sj_t4|Lin Cho|dress|w|Laundry owner|wash|sj_s4
sj_t5|Archibald Snow|towns|m|Bank clerk||sj_e3
sj_t6|Violet Snow|towns|w|Dressmaker||sj_e3
sj_t7|Deputy Frank Oduya|deputy|m|Railway constable|patrol|sj_e6
sj_t8|Grover Hatch|worker|m|Freight hand|haul|sj_s5
sj_t9|Stella Hatch|dress|w|Pie seller|stall|sj_s5
sj_t10|Leopold Krantz|towns|m|Watchmaker|bench|sj_e7
sj_t11|Mina Krantz|towns|w|Telegraph apprentice|sj_tele|sj_e7
sj_t12|Curtis Bell|worker|m|Engine wiper|repair|sj_s6
sj_t13|Alberta Bell|dress|w|Ticket seller|sj_depot|sj_s6
sj_t14|Hugo Marchetti|worker|m|Stonemason||sj_s7
sj_t15|Luisa Marchetti|dress|w|Fruit seller|stall|sj_s7
sj_t16|Norbert Pym|towns|m|Crane's clerk|sj_ware|sj_f5
sj_t17|Ada-May Ross|dress|w|Retired nurse|bench|sj_s1
sj_t18|Jude Okafor|worker|m|Stage hand|feed|sj_s8
sj_t19|Hester Vance|towns|w|Records assistant|sj_records|sj_s8
sj_t20|Milton Gage|towns|m|Salesman|lobby|sj_hotel
sj_t21|Roscoe Dent|cowhand|m|Coach driver|feed|sj_a5
sj_t22|Irma Dent|dress|w|Boarder||sj_a5`,
  redfern: `rf1|Walter Redfern|cowhand|m|Rancher|feed|redfern_house
rf2|Joanna Redfern|cowhand|w|Rancher||redfern_house`,
  drycreek: `dc1|Alma Tuttle|farmer|w|Homesteader|hoe|drycreek_house
dc2|Warren Tuttle|farmer|m|Homesteader||drycreek_house`,
  ambrose: `am1|Leland Ambrose|farmer|m|Farmer|hoe|ambrose_house
am2|Sylvie Ambrose|farmer|w|Farmer||ambrose_house`,
  larkspur: `lk1|Dorcas Winslow|farmer|w|Shepherd|feed|larkspur_house
lk2|Hiram Winslow|farmer|m|Farmer||larkspur_house`,
  ellery: `el1|Nathan Ellery|farmer|m|Farmer|hoe|ellery_house
el2|Mercy Ellery|farmer|w|Farmer||ellery_house`,
  cutbank: `ct1|Jack Rourke|cowhand|m|Rancher|feed|cutbank_house
ct2|Maeve Rourke|cowhand|w|Rancher||cutbank_house`,
  calder: `cd1|Ephraim Calder|farmer|m|Homesteader|hoe|calder_house
cd2|Lorna Calder|farmer|w|Homesteader||calder_house`,
  highmeadow: `hm1|Isobel Craig|cowhand|w|Sheep rancher|feed|highmeadow_house
hm2|Duncan Craig|cowhand|m|Sheep rancher||highmeadow_house`,
  threepines: `tp1|Big Walt Harmon|worker|m|Camp boss|repair|threepines_house
tp2|Celeste Roy|worker|w|Camp cook|chop|threepines_house`,
  ...OUT_PEOPLE,
};
const JOBS = new Set(['stall', 'patrol', 'haul', 'sweep', 'repair', 'dig', 'wash', 'hoe', 'feed', 'pick', 'chop', 'chat', 'bench', 'meeting', 'lobby', 'cook', 'table', 'water', 'read']);
const EXTRA: FolkDef[] = Object.entries(PEOPLE).flatMap(([poi, t]) => t.split('\n').map((row): FolkDef => {
  const [id, name, kind, sex, role, job, homeId, post] = row.split('|') as [string, string, Kind, string, string, string, string, string?];
  const seed = hashStr('folk:' + id), d = DAY[kind], tag = !job ? '' : JOBS.has(job) ? job : 'job_' + job, farm = poi in LOCAL ? '' : 'farm', region = REGION_OF[poi], local = region ? REGION_TALK[region] : LOCAL[farm || poi]!, k = seed % local.length;
  return {
    id: 'folk_' + id, name, role, faction: kind === 'deputy' ? 'law' : 'civil', poi, critical: false, work: [0, 0, 0], look: dress(seed, kind, sex === 'w'), seed, homeId, ...(tag.startsWith('job_') ? { workId: job } : {}), ...(post ? { post: true } : {}),
    lines: [local[k]!, TALK[kind][seed % TALK[kind].length]!, local[(k + 1) % local.length]!, TALK[kind][(seed + 1) % TALK[kind].length]!, local[(k + 2) % local.length]!],
    life: { primary: tag || d.day[0]!, secondary: d.day, day: tag ? [tag, tag, tag, tag, ...d.day.slice(0, 4), 'read'] : [...d.day, 'read', 'bench'], evening: farm ? ['family', 'bench', 'family', 'shed'] : [...d.evening, 'table', 'meeting'], rain: farm ? ['family', 'shed'] : tag.startsWith('job_') ? [tag, tag, ...d.rain, 'table'] : [...d.rain, 'table', 'lobby'], from: kind === 'farmer' || kind === 'cowhand' ? 5 : 6, to: post || kind === 'towns' ? 23 : 22 },
  };
}));
export const FOLK: FolkDef[] = [...Object.entries(CAST).flatMap(([poi, rows]) => rows.map(([id, name, k, woman = false, role, fixed]): FolkDef => {
  const seed = hashStr('folk:' + id), d = DAY[k];
  return {
    id: 'folk_' + id, name, role: role ?? (k === 'towns' && woman ? 'Resident' : ROLE[k]), faction: k === 'deputy' ? (poi === 'copper_bend' ? 'company' : 'law') : 'civil', poi, critical: false, work: [0, 0, 0], look: dress(seed, k, woman), lines: TALK[k], seed,
    life: { primary: fixed ?? d.day[0]!, secondary: d.day.slice(1), day: fixed ? [fixed, fixed, fixed, ...d.day] : d.day, evening: fixed === 'cook' ? ['cook', ...d.evening] : d.evening, rain: fixed === 'cook' ? ['cook'] : d.rain, from: k === 'farmer' || k === 'cowhand' ? 5 : 6, to: k === 'towns' || k === 'worker' ? 23 : 21 },
  };
})), ...EXTRA];
/** The crowd of 1.3: people who make the streets and the saloons busy. */
FOLK.push(...crowd(new Set(FOLK.map((f) => f.name))).map((c): FolkDef => {
  const id = 'folk_' + c.id, seed = hashStr('folk:' + id), d = DAY[c.kind], local = LOCAL[c.poi]!, k = seed % local.length, T = c.primary === 'piano' ? PIANO_TALK : c.regular ? SALOON_TALK : TALK[c.kind], p = c.primary, out = seed % 5 < 3;
  return {
    id, name: c.name, role: c.role, faction: 'civil', poi: c.poi, critical: false, work: [0, 0, 0], look: dress(seed, c.primary === 'serve' && c.woman ? 'dress' : c.kind, c.woman), seed, ...(c.regular ? { regular: true } : {}),
    lines: [T[seed % T.length]!, local[k]!, T[(seed + 1) % T.length]!, local[(k + 1) % local.length]!],
    life: c.regular ? { primary: p, secondary: ['bar', 'saloon'], day: [p, p, p, 'bar', 'saloon', 'cards'], evening: [p, p, p, 'bar', 'saloon', 'cards'], rain: [p, p, p, 'bar', 'saloon', 'cards'], from: p === 'piano' ? 13 : p === 'serve' ? 10 : 11.5, to: 23.9 }
      : { primary: p, secondary: d.day, day: [p, p, p, 'walk', 'chat', 'window', 'walk'], evening: out ? ['walk', 'chat', 'bench', 'lean', 'walk'] : ['saloon', 'lobby', 'bar', 'chat', 'table'], rain: ['window', 'lobby', 'lean', 'shopping', 'walk'], from: 6.5, to: out ? 22 : 23 },
  };
}));
/** Short remarks spoken in passing; always shown as text, never claimed as recorded voices. */
export const BARKS = {
  day: ['Morning.', 'Howdy.', 'Watch the mud.', 'Easy, friend.', 'Good weather for riding.', 'Mind the crates!', 'Another day, another dollar owed.'],
  evening: ['Evening.', 'Long day.', 'First round is on you, I hear.', 'Lamps are lit early tonight.'],
  rain: ['There goes the washing.', 'Get in out of that rain!', 'Road will be soup by morning.'],
  farm: ['Watch the rows, please.', 'Corn is standing well.', 'Water is by the well, help yourself.'],
  cards: ['Your turn, partner.', 'You have been staring at those cards long enough.', 'I will take that one.', 'Well, look at that.', 'Deal me something kinder.', 'That is the hand of an honest man. Unfortunately.', 'I saw that coming. I did not stop it.', 'One more round.'],
  danger: ['Get inside!', 'Somebody fetch Sheriff Flint!', 'Heads down!'],
};
