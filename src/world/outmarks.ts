import type { Landmark } from './landmarks';

/** Things to find in the country added in 1.3. `bare` ones already stand there as part of the place. */
export const OUT_LANDMARKS: Landmark[] = [
  { id: 'lm_mosswater', name: 'The Swept Step', x: -869, z: -1954, k: 'notice', bare: true, text: 'Inside, the table is laid for two. The plates are clean, the calendar is not: it stopped in a March of twelve years ago. The step has been swept this morning.' },
  { id: 'lm_ravens', name: 'Raven Ledge', x: 968, z: -2664, k: 'cairn', bare: true, text: 'Between the stones the ravens keep a spoon, four buttons and a brass tag from High Saw Camp. Somebody has added a note: "Keep the spoon. Return the tag."' },
  { id: 'lm_burn', name: 'After the Fire', x: -896, z: -2708, k: 'cairn', bare: true, text: '"August 1869. Eleven days. Nobody lost." Under it, in newer paint: "Fireweed the first year. Birch the third. Me, the fifth. H. Moe."' },
  { id: 'lm_spring', name: 'Cold Spring', x: -2350, z: -2055.4, k: 'cairn', bare: true, text: 'The water is as warm as a bath and smells faintly of matches. A plank reads: "Gentlemen Tuesdays, ladies Thursdays, mules never again."' },
  { id: 'lm_eagle', name: "Eagle's Seat Register", x: -1756, z: -2372, k: 'cairn', bare: true, text: 'A tin with a pencil and a book. Forty-one names. The first one is Delia North. So are the third, the ninth and the last.' },
  { id: 'lm_silver', name: 'The Argument', x: -2790, z: -1661.6, k: 'notice', bare: true, text: 'Three claims, nailed over one another, for the same forty feet. On the lowest, in a fourth hand: "Gentlemen, it was tin."' },
  { id: 'lm_fort', name: 'Fort Marrow', x: -2540, z: 1226, k: 'stones', bare: true, text: 'The garrison log is carved into the wall: "Quiet. Quiet. Quiet. Dog had puppies. Quiet."' },
  { id: 'lm_bones', name: 'The Old Giants', x: -2066, z: 1704, k: 'bones', bare: true, text: 'Ribs as tall as a man, bleached white. These animals once walked here in such numbers that the road follows their path. A professor measured the skull. A child has put flowers in it.' },
  { id: 'lm_marsh', name: 'The Marsh Lamp', x: 566, z: 2106, k: 'lamp', bare: true, text: 'The lamp is lit by whoever passes last. The rule is written on the post: "Ours stands still. The others move. Follow the one that stands still."' },
  { id: 'lm_county', name: 'The County Stone', x: 246, z: 2892, k: 'stones', bare: true, text: 'RAVENWASH COUNTY, says one side. The other side has been left blank, and somebody has scratched into it, very neatly: "Also nice."' },
  { id: 'lm_wheel', name: 'The Four Wagons', x: 2696, z: 1346, k: 'wagon', bare: true, text: 'A tin of letters under the seat, never posted. The top one begins: "We have stopped at a very fine place and will write again when we leave it." There are three graves and one good well-digger\'s spade.' },
  { id: 'lm_copper', name: 'Coppertooth Payday', x: 2310, z: -904.6, k: 'headframe', bare: true, text: 'The last pay sheet hangs on a nail. Forty names, forty times "carried forward." It is signed by A. Rusk. The nail is the only thing here that ever held.' },
  { id: 'lm_window', name: 'Window Rock', x: 2622, z: -416, k: 'arch', bare: true, text: 'Stand on the flat stone and the hole in the rock frames exactly one mountain. Nobody made it. Leopold Finch has measured it eleven times, in case somebody did.' },
  { id: 'lm_sky', name: 'Sky Bench', x: 2706, z: -1642, k: 'bench', bare: true, text: 'A bench at the end of the land. On the back: "For Ruben, who always said it was further."' },
  // Beside the roads, or well away from them
  { id: 'lm_gate', name: 'The Gate in the Woods', x: 336, z: -1668, k: 'ruin', text: 'Two stone gateposts and no house, no wall, no path. The foresters walk through it every time. "You never know," they say.' },
  { id: 'lm_bell', name: 'The Fog Bell', x: 566, z: -2296, k: 'notice', text: 'A bell on a post with a rope. "Ring twice if lost. Ring once if found." There is a good deal of wear on the rope.' },
  { id: 'lm_mule', name: 'Here Lies Bishop', x: -1492, z: -1424, k: 'grave', text: '"Bishop, a mule. Carried the stove to Snowline. Did not care to carry it back."' },
  { id: 'lm_prayer', name: 'Ridge Cairns', x: -1232, z: -2182, k: 'cairn', text: 'A cairn every hundred steps along the ridge, for walking in cloud. The builder lost count and began again at one, twice.' },
  { id: 'lm_kite', name: 'The Kite Tree', x: -1262, z: 116, k: 'tree', text: 'Eleven kites have ended in this one tree, the only tree for a mile. The children of the Basin no longer blame the wind.' },
  { id: 'lm_plow', name: 'The First Furrow', x: -1836, z: 616, k: 'cart', text: 'A rusted plow at the end of a single furrow, half a mile long and perfectly straight. Then, one supposes, he looked up and saw how much was left.' },
  { id: 'lm_creek', name: 'Wading Stone', x: -2230, z: 922, k: 'stones', text: 'Marks for the depth of the creek: ankle, knee, belt, hat. Beside "hat" somebody has cut a very small hat.' },
  { id: 'lm_heron', name: 'The Heron Post', x: 330, z: 2480, k: 'log', text: 'A heron has stood on this trunk every morning for years. The reed cutters nod to it. It has never nodded back, but it has never left either.' },
  { id: 'lm_raft', name: "Coyle's Raft", x: -88, z: 2196, k: 'boat', text: 'A raft on dry ground with a chair nailed to it. "Waiting for the flood of ’81," says Abner Coyle\'s sign. It is a comfortable chair.' },
  { id: 'lm_mile', name: 'Mile Zero', x: 1254, z: 716, k: 'signpost', text: 'The surveyors of the railroad began here, and also there, and also over there. All three stones say "Mile Zero." Mile One was never found.' },
  { id: 'lm_piano', name: 'The Prairie Organ', x: 2146, z: 1000, k: 'crate', text: 'A parlor organ, under a tarpaulin, forty miles from any parlor. It fell off a wagon, and the wagon was late. When the wind comes from the south it plays one chord, quite well.' },
  { id: 'lm_hats', name: 'Hat Fence', x: 1886, z: 214, k: 'scarecrow', text: 'The wind on this rise has taken so many hats that a rancher put up a post to collect them. Take one, leave one. There are two bowlers and a bonnet.' },
  { id: 'lm_pillar', name: 'The Patient Pillar', x: 1520, z: -486, k: 'stones', text: 'A tower of red stone with a boulder on top that has been about to fall since before there were people to say so.' },
  { id: 'lm_echo', name: 'Echo Wall', x: 2068, z: -1236, k: 'notice', text: 'A painted line and a sign: "Stand here. Speak kindly." From here the canyon returns every word a full second later, a little softer.' },
];
