import { OUTPOSTS, type Region } from '../world/outlands';

/** Residents of the country added in 1.3, in the row format of folk.ts: id | name | kind | m/w | role | work | home. */
export const OUT_PEOPLE: Record<string, string> = {
  blackfir: `bf1|Osgood Tarr|worker|m|Camp boss|repair|blackfir_cook
bf2|Hanne Moe|worker|w|Camp cook|cook|blackfir_cook
bf3|Little Pete Varga|worker|m|Faller|chop|blackfir_cook
bf4|Cyrus Bell|worker|m|Teamster|feed|blackfir_cook`,
  lindqvist: `lq1|Axel Lindqvist|farmer|m|Homesteader|hoe|lindqvist_house
lq2|Maja Lindqvist|farmer|w|Homesteader||lindqvist_house`,
  highsaw: `hs1|Rufus Keel|worker|m|Head sawyer|repair|highsaw_cook
hs2|Ottilie Raab|worker|w|Camp cook|cook|highsaw_cook
hs3|Dov Marin|worker|m|High climber|chop|highsaw_cook
hs4|Sullivan Crane|worker|m|Faller||highsaw_cook`,
  northgate: `ng1|Birgit Aasen|dress|w|Post cook|cook|northgate_barn
ng2|Tom Redwing|cowhand|m|Trapper|feed|northgate_barn
ng3|Wendell Fry|worker|m|Ostler|chop|northgate_barn`,
  snowline: `sl1|Marta Kowal|dress|w|Lodge cook|cook|snowline_barn
sl2|Ivo Brask|cowhand|m|Mountain guide|chop|snowline_barn
sl3|Gideon Frost|worker|m|Mule driver|feed|snowline_barn`,
  lastlamp: `ll1|Signe Dahlgren|cowhand|w|Lamp keeper|bench|lastlamp_hut
ll2|Old Barnaby Quist|worker|m|Pass warden|chop|lastlamp_hut`,
  tinker: `tk1|Zoltan Farkas|worker|m|Tinker|stall|
tk2|Rozalia Farkas|dress|w|Tinker|wash|
tk3|Janos Farkas|worker|m|Knife grinder|repair|`,
  halfmoon: `hm3|Dulcie Pratt|dress|w|Inn cook|cook|halfmoon_barn
hm4|Roy Tansley|cowhand|m|Stage hostler|feed|halfmoon_barn
hm5|Edith Lomax|towns|w|Land agent|table|halfmoon_barn`,
  wheeler: `wh1|Cass Wheeler|cowhand|m|Rancher|feed|wheeler_house
wh2|June Wheeler|cowhand|w|Rancher||wheeler_house
wh3|Diego Salas|cowhand|m|Cowhand|repair|wheeler_house`,
  applegate: `ag1|Lucius Applegate|farmer|m|Farmer|hoe|applegate_house
ag2|Nettie Applegate|farmer|w|Farmer||applegate_house`,
  windrow: `wr1|Halvor Windrow|farmer|m|Hay farmer|hoe|windrow_house
wr2|Ada Windrow|farmer|w|Hay farmer||windrow_house`,
  reedhaven: `rh1|Pearl Osei|dress|w|Eel smoker|cook|reedhaven_barn
rh2|Lachlan Muir|worker|m|Net mender|bench|reedhaven_barn
rh3|Tilly Marsh|farmer|w|Reed cutter|chop|reedhaven_barn
rh4|Abner Coyle|worker|m|Boatman|haul|reedhaven_barn`,
  carrow: `cw1|Jessamy Carrow|farmer|w|Farmer|hoe|carrow_house
cw2|Noel Carrow|farmer|m|Farmer||carrow_house`,
  oldferry: `of1|Cornelius Blythe|worker|m|Ferryman|bench|oldferry_house
of2|Sabine Blythe|dress|w|Net maker|wash|oldferry_house`,
  saltlick: `sk1|Elias Thorn|cowhand|m|Hunter|chop|
sk2|Wilma Grey|cowhand|w|Tracker|bench|
sk3|Jonas Pell|cowhand|m|Hide trader|feed|`,
  relay9: `rn1|Odessa Quarles|dress|w|Station cook|cook|relay9_barn
rn2|Milo Strand|cowhand|m|Relay rider|feed|relay9_barn
rn3|Homer Tibbs|towns|m|Mail clerk|table|relay9_barn`,
  harlan: `hl1|Porter Harlan|farmer|m|Wheat farmer|hoe|harlan_house
hl2|Cora Harlan|farmer|w|Wheat farmer||harlan_house
hl3|Dot Harlan|farmer|w|Farmhand|feed|harlan_house`,
  siding: `sd1|Emmett Rusk|worker|m|Freight handler|repair|siding_shed
sd2|Vera Lindley|towns|w|Siding agent|siding_shed|siding_shed
sd3|Big Tom Avery|worker|m|Track walker|water|siding_shed`,
  mesquite: `mq1|Rosario Vela|cowhand|w|Rancher|feed|mesquite_house
mq2|Benito Vela|cowhand|m|Rancher||mesquite_house
mq3|Slim Purdy|cowhand|m|Cowhand|repair|mesquite_house`,
  chapel: `cp1|Reverend Asa Whitlow|towns|m|Preacher|read|chapel_manse
cp2|Hester Whitlow|dress|w|Teacher|hoe|chapel_manse`,
  redgate: `rg1|Inez Cordero|dress|w|Post cook|cook|redgate_barn
rg2|Dusty Roark|cowhand|m|Guide|feed|redgate_barn
rg3|Leopold Finch|towns|m|Map maker|table|redgate_barn`,
  sunfall: `sf1|Teodora Ruiz|farmer|w|Goat farmer|feed|sunfall_house
sf2|Mateo Ruiz|farmer|m|Goat farmer||sunfall_house`,
  echo: `ec1|Barney Stokes|miner|m|Prospector|repair|
ec2|Lil Hooper|miner|w|Prospector|chop|
ec3|Fritz Amsel|miner|m|Prospector|bench|`,
};
export const REGION_TALK: Record<Region, string[]> = {
  north: ['Fog comes down at four. If you cannot see your horse, stay on it.', 'The company maps stop at Juniper. We did not.', 'A good axe, a dry match and a quiet neighbor. That is the whole list.'],
  hollow: ['If the lamp at the hut is out, so is the pass.', 'Frost in the bucket this morning. That is summer up here.', 'You can hear a hoof two ridges away. We knew you were coming before breakfast.'],
  longgrass: ['When the grass lies down all at once, you lie down too.', 'You can watch a visitor arrive here for an hour and a half.', 'The creek is low enough to ride through. It was not, in spring.'],
  riverlands: ['Do not follow the lights over the marsh. They are not going anywhere either.', 'The river takes a yard of my field every spring and gives it to my cousin.', 'Mud up to the knee and herons to look at. It is not a bad trade.'],
  plains: ['The wind stops twice a year. Everybody falls over.', 'You can see the train an hour before it comes and an hour after it leaves.', 'Wheat pays late, but it always knows where you live.'],
  redstone: ['Shout your name at Window Rock. It says it back better.', 'The mines are empty. Stay out of them anyway.', 'Everything out here is red by evening. Do not buy a white shirt.'],
};
export const REGION_OF: Record<string, Region> = Object.fromEntries(OUTPOSTS.map((o) => [o.id, o.region]));
