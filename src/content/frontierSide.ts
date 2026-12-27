import type { Sim } from '../systems/Sim';
import { OUT_JOBS, OUT_SIDE } from './outSide';
import { NEW_ITEMS, NEW_NODES, NEW_OBJECTS, event, exam, goTo, inside, node, quest, talk } from './frontierKit';

/** Side stories and repeatable work of the seven towns. */
const good = (n: number, why: string) => (g: Sim) => g.rep('community', n, why);

/* ── Last Ember ── */
quest({
  id: 'room', title: 'A Room for a Traveler', giver: 'shaw', money: 1000, reward: '+3 community', fx: good(3, 'A guest settled in'),
  desc: 'A guest at the boarding house arrived without her bag and without much wish to discuss it.',
  offer: { label: 'Is everything all right upstairs?', text: "Room 2. Came in on the last coach, white as my sheets, and left her bag on the bench at the stage office. She says it does not matter. It matters. Would you fetch it? And hand it to her closed.", yes: 'Closed it stays.' },
  items: { qi_bag: ["A Traveler's Bag", 'Buckled shut. It belongs to the guest in Room 2 of the boarding house.'] },
  stages: {
    a: { text: 'The stage office is at the east end of town, on Station Road.', goals: [exam('bag', 'Fetch the forgotten bag from the stage office', 'Forgotten Bag', inside('le_depot', -3.2, 0.6), 'crate', 'Take', 'A small bag with a mended strap. One buckle has come loose, and a letter is showing. You push the letter back in and do up the buckle.', [{ t: 'Carry it closed.', fx: (g) => g.setFlag('qi_bag') }], { y: 0.3 })] },
    b: { text: 'Beatrice will know whether the guest wants company.', goals: [talk('shaw', 'back', 'Bring the bag to Beatrice Shaw', 'Here is the bag. Still closed.', "She was at the window the whole time, pretending to look at the weather. She says you may know this much: there is a letter in it from a sister in Rivermark, and now she is going to answer it. Breakfast is on the house for her. Not for you. For you there is money.", [{ t: 'A fair arrangement.', fx: (g) => g.setFlag('qi_bag', false) }])] },
  },
});
quest({
  id: 'printer', title: "The Printer's Apprentice", giver: 'fgrant', money: 1200, reward: 'The Ember Courier on every notice board', fx: (g) => { g.setFlag('courier_out'); g.rep('community', 3, 'The paper is out'); },
  desc: 'Felix Grant has proofs to deliver to three corners of town and one very hazy idea of the street names.',
  offer: { label: 'You look lost, Felix.', text: "I'm not lost, I'm between addresses. Three proofs, three people, all of them waiting to say yes or no before Mr. Rowan prints. The teacher, the clerk at the records office and Ada Miller. If I'm late again he'll make me sort the letter e. Just the letter e.", yes: 'Give me the proofs. You learn the streets.' },
  items: { qi_proofs: ['Three Proofs', 'Pages of the next Ember Courier, waiting for approval.'] },
  stages: {
    a: { text: 'Leave each proof where it can be read and corrected. The streets are named on the corner signs.', enter: (g) => g.setFlag('qi_proofs'), goals: [
      exam('p1', 'Leave a proof at the school on Courthouse Lane', "Teacher's Desk", inside('le_school', 0, -2.2), 'none', 'Leave the proof', 'Cora Finch has already left a red pencil on the desk, sharpened to a needle.', [{ t: 'Good luck to Mr. Rowan.' }], { y: 1 }),
      exam('p2', 'Leave a proof at the County Records Office', 'Clerk’s Tray', inside('le_records', -3.2, -1.4), 'none', 'Leave the proof', 'The tray is labeled "In." There is no tray labeled "Out."', [{ t: 'It is in.' }], { y: 1 }),
      talk('ada', 'p3', 'Let Ada Miller read her proof', 'A proof from the Courier.', "\"Miller's Store, honest weight.\" He has spelled 'weight' correctly. That is new. Tell him yes.", [{ t: 'He will be relieved.' }])] },
    b: { text: 'Felix is still near the print shop, saying street names out loud.', goals: [talk('fgrant', 'done', 'Tell Felix the proofs are approved', 'Three times yes. One with red pencil.', "You did it in one go? Which way? No, wait, I'll say it: Market, Station, Courthouse, Well Lane, Founders. Ha! He's printing tonight. He says next month I may set the headline. A small one.", [{ t: 'Spell my name right.', fx: (g) => g.setFlag('qi_proofs', false) }])] },
  },
});
quest({
  id: 'porch', title: 'A Porch Before Winter', giver: 'mercer', money: 1500, reward: 'A repaired porch on Cedar Row', fx: (g) => { g.setFlag('porch_fixed'); g.rep('community', 4, 'The porch on Cedar Row'); },
  desc: "An old neighbor's porch on Cedar Row has one good winter left in it, and that was last winter.",
  offer: { label: 'Do you need a pair of hands?', text: "There is a porch on Cedar Row that I am ashamed to walk past. The owner will not ask, so I am not asking. I am telling you where the boards are. They are by my door. The house is the one straight north of Well Lane, with the green shutters. In a manner of speaking green.", yes: 'I will carry the boards.' },
  items: { qi_boards: ['Porch Boards', 'Planed pine, cut to nine feet on purpose this time.'] },
  stages: {
    a: { text: "The boards are stacked outside Mercer Carpentry on Market Street.", goals: [exam('boards', 'Take the boards from the carpentry', 'Stack of Boards', [-9.6, -5.4], 'crate', 'Take', 'Eight planks, a bag of nails and a note: "Do not let Walt help."', [{ t: 'Shoulder them.', fx: (g) => g.setFlag('qi_boards') }])] },
    b: { text: 'The porch is on the north side of Cedar Row.', goals: [exam('fix', 'Mend the porch on Cedar Row', 'Sagging Porch', [-39.5, -39.6], 'spark', 'Mend', 'Out with the old boards, in with the new. A curtain moves twice. When you hammer in the last nail a plate of biscuits has appeared on the window sill, and nobody is there.', [{ t: 'Take one biscuit.', fx: (g) => { g.advance(60); g.setFlag('qi_boards', false); g.setFlag('porch_fixed'); g.sfx('hammer'); } }])] },
    c: { text: 'Owen will want to hear about the joints.', goals: [talk('mercer', 'done', 'Report to Owen Mercer', 'The porch will hold.', "I know. I walked by and stood on it. Twice. Do you know what the owner said to me? 'Somebody has been here.' That is the most thanks that house has given anyone since the war.", [{ t: 'There were biscuits.', say: 'Biscuits! I have been fixing that chimney for nine years and never a biscuit.' }])] },
  },
});

/* ── Copper Bend ── */
quest({
  id: 'shift', title: 'Shift Change', giver: 'award', money: 1000, reward: '+3 community', fx: good(3, 'Supper at the shift bell'),
  desc: 'A lodger went on shift without his supper, and there is a message he should hear before the bell.',
  offer: { label: 'Can I carry anything for you?', text: "A supper and a sentence. Tobias Penn left both on my table. He is by the mine road, hitting things. The supper is in the cloth. The sentence is: 'She says yes.' Do not ask me what it means. I know, of course.", yes: 'Supper and a sentence. Got it.' },
  items: { qi_supper: ["Tobias Penn's Supper", 'Still warm. Beans, bread and something wrapped separately.'] },
  stages: {
    a: { text: 'Tobias Penn works by the mine at the end of Copper Avenue, and sits near the shops in the evening.', enter: (g) => g.setFlag('qi_supper'), goals: [talk('miner1', 'give', 'Bring Tobias Penn his supper and the message', 'Your supper. And: she says yes.', "She… Say it again. No, do not, I will drop the hammer. She says yes! Sir, I have been hitting this one rock for an hour because I could not think of anything else. Half this bread is yours.", [{ t: 'Congratulations, Tobias.', fx: (g) => g.setFlag('qi_supper', false) }])] },
    b: { text: 'Agnes Ward will not ask. She will, however, be standing by the door.', goals: [talk('award', 'done', 'Return to Agnes Ward', 'He heard it before the bell.', "Did he. And did he drop the hammer? No, I do not need to know. I shall want the large table on Sunday, that is all I am saying.", [{ t: 'I heard nothing.' }])] },
  },
});
quest({
  id: 'measure', title: 'An Honest Measure', giver: 'epike', money: 1400, reward: '+3 law', fx: (g) => { g.setFlag('fair_scale'); g.rep('law', 3, 'An honest scale'); },
  desc: 'The workshop pays for a hundredweight of nails and uses up ninety pounds of them. Nails do not evaporate.',
  offer: { label: 'Something wrong with the count?', text: "I pay for a hundred pounds of nails. I weigh out ninety. Either my scale is wrong, the receipt is wrong, or somebody is eating nails. Look at the receipt in the Hollis store and at the scale in the warehouse. I can not leave the forge.", yes: 'I will check both.' },
  stages: {
    a: { text: 'One receipt, one scale. Both are on Copper Avenue.', goals: [
      exam('receipt', 'Inspect the receipt at Hollis Dry Goods', 'Nail Receipt', inside('cb_store', 2.6, 1.2), 'paper', 'Inspect', '"One hundred pounds, as weighed at the warehouse." Hollis has written below: "I only pass it on. H. W."', [{ t: 'So it is the scale.' }], { y: 1 }),
      exam('scale', 'Test the warehouse scale', 'Freight Scale', inside('cb_ware', -3.4, 1.4), 'spark', 'Test', 'You set your own boots on it. According to the scale you have gained eighteen pounds since breakfast. Behind the plate somebody has wedged a horseshoe nail. One of Edwin\'s.', [{ t: 'Pull out the nail.', fx: (g) => g.sfx('hammer') }])] },
    b: { text: 'Edwin Pike will enjoy this, eventually.', goals: [talk('epike', 'done', 'Explain the scale to Edwin Pike', 'Somebody wedged the scale. With one of your nails.', "With my own… That is almost good. No, it is not good. I shall hang that nail over the scale on a string, with a sign: 'Weighed ten pounds.' And nobody will say who did it, and everybody will be a little more careful.", [{ t: 'That is a good sign.' }])] },
  },
});

/* ── Willow Crossing ── */
quest({
  id: 'gate', title: 'A Gate Left Open', giver: 'whitfield', money: 1200, reward: '+3 community', fx: (g) => { g.setFlag('gate_mended'); g.rep('community', 3, 'Calves in the pen'); },
  desc: 'Three calves, one open gate and a very wide valley.',
  offer: { label: 'Lost something?', text: "Three calves. Somebody left the gate by the community barn open, and I am not saying it was Newt Hobbs, but he has offered to do the dishes. They will be downhill, downwind and by the best grass. Walk up slowly and push them home.", yes: 'Downhill, downwind, good grass.' },
  stages: {
    a: { text: 'The calves are south and west of town. Walk up to each one calmly and send it home.', goals: [
      exam('c1', 'Turn the first calf toward home', 'Stray Calf', [-478, -240], 'calf', 'Guide', 'It looks at you, looks at the grass, sighs, and sets off for the barn.', [{ t: 'Good calf.' }]),
      exam('c2', 'Turn the second calf toward home', 'Stubborn Calf', [-556, -238], 'calf', 'Guide', 'It does not move. You do not move. After a while you hum something, and it leaves on principle.', [{ t: 'Everyone is a critic.' }]),
      exam('c3', 'Turn the third calf toward home', 'Curious Calf', [-600, -292], 'calf', 'Guide', 'It has been following you for some time. It follows you as far as the road and then remembers supper.', [{ t: 'Go on home.' }])] },
    b: { text: 'The gate stands at the community barn on Ranchers\' Way.', goals: [exam('latch', 'Mend the latch at the community barn', 'Broken Latch', [-455.6, -274], 'lever', 'Mend', 'The latch was not left open at all. The pin is worn through. You wire it shut and scratch a small note on the post: "Not Newt."', [{ t: 'Justice is done.', fx: (g) => { g.sfx('gate'); g.setFlag('gate_mended'); } }])] },
    c: { text: 'Nora Whitfield is behind the counter on Haymarket Street.', goals: [talk('whitfield', 'done', 'Tell Nora Whitfield about the latch', 'All three are in. The pin was worn through.', "Worn through? Oh, poor Newt. He has done four days of dishes. I will tell him on Sunday. They are very clean dishes.", [{ t: 'Tell him today.', say: 'Fine. Today. After supper.' }, { t: 'Sunday sounds right.' }])] },
  },
});
quest({
  id: 'harvest', title: 'Harvest Day', giver: 'hale', money: 1600, reward: 'Fresh produce in the market you chose', fx: good(3, 'Harvest day'),
  desc: 'The wheat will not wait, and there are never enough hands.',
  offer: { label: 'Do you need a hand with the harvest?', text: "Do I need… Take that sickle. Three rows, then the sheaves, then the wagon. After that you decide where it goes, because I am too tired to argue with myself: the market here, or Last Ember.", yes: 'Show me the rows.' },
  stages: {
    a: { text: 'Work the three stations in the wheat field west of town.', goals: [
      exam('w1', 'Cut the first rows', 'Standing Wheat', [-590, -358], 'herb', 'Cut', 'Swing, step, swing. After ten minutes you have the rhythm. After twenty the rhythm has you.', [{ t: 'Next row.', fx: (g) => { g.advance(30); g.sfx('cloth'); } }]),
      exam('w2', 'Tie the sheaves', 'Loose Sheaves', [-576, -362], 'herb', 'Tie', 'Jonah ties two for each one of yours and pretends not to count.', [{ t: 'Next.', fx: (g) => { g.advance(30); g.sfx('cloth'); } }]),
      exam('w3', 'Stack the sheaves at the field edge', 'Sheaves to Stack', [-571, -349.6], 'crate', 'Stack', 'The last one goes on top, crooked. Jonah straightens it without a word.', [{ t: 'Done.', fx: (g) => { g.advance(30); g.sfx('cloth'); } }])] },
    b: { text: 'Jonah is counting sheaves and looking pleased.', goals: [talk('hale', 'market', 'Decide with Jonah Hale where the harvest goes', 'Where does it go?', "Here, it feeds the people who cut it. In Last Ember, it gets a better price and a longer road. I have eaten both ways. You say.", [
      { t: 'Sell it here, on Haymarket Street.', say: 'Then there will be pie. You are staying for pie.', fx: (g) => { g.setFlag('harvest_wc'); g.log('harvest', 'The harvest was sold in Willow Crossing.'); g.rep('community', 2, 'Local harvest'); } },
      { t: 'Send it to Last Ember.', say: 'Thomas Grove will sing the whole way. I am sorry for the town, and glad of the money. Here is a share.', fx: (g) => { g.setFlag('harvest_le'); g.log('harvest', 'The harvest was sold in Last Ember.'); g.moneyOnce('harvest_share', 300, 'Harvest share'); } }])] },
  },
});

/* ── Mercy, Juniper, Crow's Rest ── */
quest({
  id: 'ridgemed', title: 'Medicine for the Ridge', giver: 'linden', money: 2000, reward: '+4 community', fx: good(4, 'Medicine for the ridge'),
  desc: 'The outlying ranches wait two days for a doctor. Medicine can travel faster.',
  offer: { label: 'Do the outlying ranches need anything?', text: "Highmeadow does. Duncan Craig has a cough I dislike, and I cannot leave until this axe cut closes. Ruth Carter at Mercy makes the syrup; she sent me two bottles ahead. Take one to the Craigs. Check that he drinks it. He will tell you that he has.", yes: 'I will watch him drink it.' },
  items: { qi_syrup: ["Ruth's Syrup", 'For Duncan Craig at Highmeadow Ranch. Tastes as bad as it works well.'] },
  stages: {
    a: { text: 'Highmeadow Ranch lies southwest of Juniper Reach, on the way to the Calder place.', enter: (g) => g.setFlag('qi_syrup'), goals: [goTo('highmeadow', 'Ride to Highmeadow Ranch'), exam('dose', 'See that Duncan Craig gets his medicine', "Duncan Craig's Bedside", inside('highmeadow_house', 1.2, 1), 'none', 'Give the medicine', '"I took it already," says Duncan from under three blankets. The bottle is in your hand. You both look at it for a while. Then he drinks it, and says a word that is not in the Courier\'s dictionary.', [{ t: 'One more in the morning.', fx: (g) => g.setFlag('qi_syrup', false) }], { y: 1 })] },
    b: { text: 'Dr. Linden will want details.', goals: [talk('linden', 'done', 'Report to Dr. Linden', 'He drank it. He swore.', "He swore? Excellent, then his lungs are clear. The quiet ones worry me. Isobel sent word by the ravens or whatever they use up there. Thank you. That saved me a day, and saved him two.", [{ t: 'Any time, Doctor.' }])] },
  },
});
quest({
  id: 'garden', title: 'The Garden Committee', giver: 'dbrooks', money: 1300, reward: 'A new garden corner at Mercy Station', fx: (g) => { g.rep('community', 4, 'The garden committee'); },
  desc: 'The garden committee has met eleven times. The garden has not been informed.',
  offer: { label: 'How is the garden committee?', text: "Meeting twelve is tonight. The vote is tied: herbs and a bench, or vegetables and a rain barrel. Elsie Grant says beans. Grace Avery says a bench, because people should sit down. Hear them both, then help me build one of them, for the love of peace.", yes: 'I will hear them out.' },
  stages: {
    a: { text: 'Two sides, both reasonable. That is why it takes so long.', goals: [
      talk('elsie', 'beans', 'Hear Elsie Grant about vegetables', 'Tell me about the beans.', "You can eat beans. You cannot eat a bench. That is my whole speech. I have given it eleven times and it gets better.", [{ t: 'It is a strong speech.' }]),
      talk('avery', 'bench', 'Hear Grace Avery about the bench', 'Tell me about the bench.', "People here work until they fall over. If there is a bench, someone will sit on it, and then someone will sit beside them. I am not arguing against beans, Mr. Reed. I am arguing for sitting down.", [{ t: 'That is a strong speech too.' }])] },
    b: { text: 'Daniel Brooks has wood for either.', goals: [talk('dbrooks', 'pick', 'Tell Daniel Brooks which garden to build', 'I have heard both sides.', 'And? Speak slowly, I want to remember who to blame.', [
      { t: 'Herbs and a bench.', say: 'A bench it is. Elsie will sit on it first, you will see.', fx: (g) => { g.setFlag('garden_bench'); g.log('garden', 'Mercy built herb beds and a bench.'); } },
      { t: 'Vegetables and a rain barrel.', say: 'Beans it is. Grace will water them first, you will see.', fx: (g) => { g.setFlag('garden_beans'); g.log('garden', 'Mercy built vegetable beds and a rain barrel.'); } }])] },
    c: { text: 'The corner lies by the well in the middle of the settlement.', goals: [exam('build', 'Help set the last boards in the garden corner', 'Garden Corner', [-452.6, 360.6], 'none', 'Set the boards', 'It takes an hour and nine advisers. When it stands, the committee votes, for the twelfth time, and it is unanimous.', [{ t: 'Motion carried.', fx: (g) => { g.advance(60); g.sfx('hammer'); } }], { y: 0.6 })] },
  },
});
quest({
  id: 'letterback', title: 'A Letter Returned', giver: 'ezra', money: 900, reward: '+3 community', fx: good(3, 'A letter returned'),
  desc: "Ezra Holt found a letter in the abandoned station that was never sent. The address is still good.",
  offer: { label: 'Have you found anything out here?', text: "A letter, behind the ticket window. Never sent. 'To Hattie Fry, Rivermark.' The date is eleven years back. It is not mine to read and it is not mine to burn. You were a courier.", yes: 'I still am, for this one.' },
  items: { qi_oldletter: ['Unsent Letter', '"To Hattie Fry, Rivermark." Eleven years late.'] },
  stages: {
    a: { text: 'The post office in Rivermark Landing stands on Dock Street.', enter: (g) => g.setFlag('qi_oldletter'), goals: [exam('drop', 'Hand the letter in at the Rivermark Post Office', 'Postal Counter', inside('rm_post', 1.2, 0.4), 'none', 'Hand in the letter', '"Hattie Fry," reads the postmaster, slowly. "That is my wife." He sits down. "That is her brother\'s hand. He went north and we thought he never wrote." He does not open it. He takes off his apron, turns the sign on the door and goes home.', [{ t: 'Leave him to it.', fx: (g) => g.setFlag('qi_oldletter', false) }], { y: 1.2 })] },
    b: { text: "Ezra asked for nothing, which is how you know he would like to hear.", goals: [talk('ezra', 'done', "Tell Ezra Holt where the letter went", 'It arrived. He closed the office and went home.', "Closed the office. Good. That is what an office is for. I cut a stone for that brother once, with only a question mark on it. I will go and put his name.", [{ t: 'Good night, Ezra.', fx: (g) => g.setFlag('stone_named') }])] },
  },
});

/* ── Rivermark Landing ── */
quest({
  id: 'crate', title: "The River's Missing Crate", giver: 'bvale', money: 1600, reward: '+3 law', fx: (g) => g.rep('law', 3, 'The missing crate'),
  desc: 'One crate too few on the dock and one line too many in the book.',
  offer: { label: 'Is a line missing?', text: "A crate is missing. The line is very much here. Crate 212, lamp glass. It came off the boat, I saw it, and it was not in the warehouse at noon. I do not accuse the river. Not yet.", yes: 'Where was it last?' },
  stages: {
    a: { text: 'Start with the marks on the wharf, then ask the men who carry.', goals: [
      exam('marks', 'Examine the drag marks on the riverfront', 'Drag Marks', [-184, 1122], 'track', 'Examine', 'Something heavy was dragged south, by one person, who stopped to rest four times.', [{ t: 'Not a thief. A tired man.' }]),
      talk('spike', 'ask', 'Ask Samuel Pike about crate 212', 'Did you see crate 212?', "Lamp glass? I saw Barge Tom lean on it. He leans on everything. If it says 'fragile' he puts it somewhere quiet, he is good like that. Then he forgets where.", [{ t: 'Somewhere quiet, south of here.' }])] },
    b: { text: 'The net loft at the south end of Riverfront Road is the quietest place on the dock.', goals: [exam('found', 'Look behind the net loft', 'Crate 212', [-184.6, 1222], 'crate', 'Open', 'Lamp glass, every piece whole, wrapped in a coat. In the pocket is a note: "PUT HERE SO NOBODY BREAKS IT. TELL MR VALE. (T.)" He had told nobody.', [{ t: 'Bring Mr. Vale the news.' }])] },
    c: { text: 'Bennett Vale has not turned the page since you left.', goals: [talk('bvale', 'done', 'Report to Bennett Vale', 'Two-twelve is behind the net loft. In a coat.', "In a coat. I shall enter it as 'delayed by kindness.' There is no column for that. I shall make one.", [{ t: 'You may need it again.' }])] },
  },
});
quest({
  id: 'boatman', title: "The Boatman's Promise", giver: 'spike', money: 1000, reward: "Samuel Pike's boat between Rivermark and Widow's Ford", fx: (g) => { g.setFlag('boat_pass'); g.rep('community', 2, 'A mended boat'); },
  desc: 'Samuel Pike has a boat, a route and a hole. He would like to have two of those.',
  offer: { label: 'You said you could get me across cheaper.', text: "I did, and I can, as soon as she floats. She's a good boat with one bad plank. Edwin, my cousin in Copper Bend, has pitch and copper nails, and he will deny it. Ines Duarte at Widow's Ford has to agree to the landing. Do both, and you ride for next to nothing.", yes: 'Pitch, nails and a landing.' },
  items: { qi_pitch: ['Pitch and Copper Nails', 'For a boat that is nearly a boat.'] },
  stages: {
    a: { text: "One cousin in Copper Bend, one fisherwoman at Widow's Ford.", goals: [
      talk('epike', 'pitch', 'Get pitch and copper nails from Edwin Pike', 'Your cousin Samuel sent me.', "I have no cousin Samuel. The pitch is on the left. Tell the man I am not related to that if she sinks again I am coming down there myself.", [{ t: 'I will tell nobody that.', fx: (g) => g.setFlag('qi_pitch') }]),
      talk('ines', 'landing', "Ask Ines Duarte about a landing at Widow's Ford", 'Could a small boat land here?', "Samuel's boat? If it floats, it may land. If it does not float, it may not. He is to keep off my nets, and he is to bring news. That is the price.", [{ t: 'Nets and news. Agreed.' }])] },
    b: { text: 'The boat lies by the riverfront in Rivermark.', goals: [talk('spike', 'fix', 'Bring everything to Samuel Pike', 'Pitch, nails, and a landing.', "And no message from Edwin? He denied me? Good, he's in health, then. Hold the plank. Hold it. There. If you ever need to be at the ford, or back from it, you find me here. My word on it.", [{ t: 'I will hold you to it.', fx: (g) => { g.setFlag('qi_pitch', false); g.advance(40); g.sfx('hammer'); } }])] },
  },
});

/* ── Juniper Reach ── */
quest({
  id: 'lantern', title: 'The Last Lantern', giver: 'awren', money: 1400, reward: 'A lit trail lantern above Juniper Reach', fx: (g) => { g.rep('community', 3, 'The last lantern'); },
  desc: 'There were three lanterns on the lookout trail. One still burns. Alice Wren counts them every night.',
  offer: { label: 'Is something wrong with the trail?', text: "Two of the three lanterns have gone out. People smile when I mention it, and then they come in with frost on their eyebrows. Oil is behind my counter. Light the two that are dark. The third one never goes out, and I would rather you did not ask me why.", yes: 'Two lanterns. No questions.' },
  items: { qi_oil: ['Trail Oil', 'Enough for two lanterns and a little patience.'] },
  stages: {
    a: { text: 'The lanterns hang along Pine Lane and at the end of the trail to the north.', enter: (g) => g.setFlag('qi_oil'), goals: [
      exam('l1', 'Light the lantern at the end of Pine Lane', 'Dark Lantern', [4, -1176], 'lever', 'Light', 'The wick catches on the second try. Down on the lane, somebody opens a shutter and closes it again.', [{ t: 'One.', fx: (g) => g.setFlag('lamp_a') }]),
      exam('l2', 'Light the lantern on the lookout trail', 'Dark Lantern', [58, -1196], 'lever', 'Light', 'From here you can see the third one, small and steady, further up. There is a bench beneath it. On the bench are two names, one of them Wren.', [{ t: 'Two.', fx: (g) => g.setFlag('lamp_b') }])] },
    b: { text: 'Alice Wren is waiting at her window.', goals: [talk('awren', 'done', 'Tell Alice Wren they are lit', 'I count three.', "So do I. My husband went up to light them one evening and the snow came. That was a long time ago. I keep the third one myself. It is not sad, you know. It is just something I do. Thank you for not asking.", [{ t: 'Good night, Mrs. Wren.', fx: (g) => g.setFlag('qi_oil', false) }])] },
  },
});
quest({
  id: 'feed', title: 'Winter Feed', giver: 'north', money: 1800, reward: '+3 community', fx: good(3, 'Winter feed'),
  desc: 'The Calder place is the last smoke before the high country, and its hay loft is nearly empty.',
  offer: { label: 'How are the outlying ranches getting on?', text: "Calder is short of feed. Ephraim says he has plenty, which is how I know. Take two sacks from my stable and leave them in his barn. If he asks, they fell off a wagon. There is no wagon on that road, but he will be polite about it.", yes: 'They fell off a wagon.' },
  items: { qi_feed: ['Two Sacks of Feed', 'For the barn at Calder Homestead. Officially, they fell off a wagon.'] },
  stages: {
    a: { text: "The sacks are in Delia's stable.", goals: [exam('sacks', "Take the feed from Saddle Way Stable", 'Sacks of Feed', inside('jr_stable', -3, 2.6), 'crate', 'Take', 'Two sacks, tied with a ribbon. Somebody has tried to make the ribbon look accidental.', [{ t: 'Load them.', fx: (g) => g.setFlag('qi_feed') }])] },
    b: { text: 'Calder Homestead lies far to the west, on the Northwest Trail.', goals: [goTo('calder', 'Reach Calder Homestead'), exam('leave', 'Leave the feed in the barn', 'Empty Feed Bin', inside('calder_barn', 1.6, 2), 'none', 'Leave the sacks', 'You set them down as if they had fallen. Behind you Ephraim Calder clears his throat. "Off a wagon?" he asks. "Off a wagon," you say. "Terrible road," he says, and goes to put the coffee on.', [{ t: 'Stay for the coffee.', fx: (g) => { g.setFlag('qi_feed', false); g.advance(30); g.s.player.rest = Math.min(100, g.s.player.rest + 6); } }], { y: 0.8 })] },
  },
});

/* ── Slatewater Junction ── */
quest({
  id: 'seat', title: 'A Seat at the Station', giver: 'cbennett', money: 1200, reward: '+3 community', fx: good(3, 'A seat at the station'),
  desc: 'A family missed the last connection. The timetable is not to blame, says the stationmaster, twice.',
  offer: { label: 'Who are the people on the bench?', text: "The Aldens. They missed the 6:15 by four minutes. I have checked, and it was their four minutes. There is no train until tomorrow. They will not ask for help, and I am not permitted to be seen offering any. You are not on my staff.", yes: 'Then I will offer it.' },
  stages: {
    a: { text: 'The family is sitting in the waiting hall. Ask what they would prefer.', enter: (g) => { g.setFlag('seat_room', false); g.setFlag('seat_coach', false); }, goals: [exam('ask', 'Ask the family what would help', 'The Alden Family', inside('sj_depot', -3.2, 0.6), 'none', 'Talk', '"We do not want charity," says the mother. "We want Tuesday back," says the smallest one. The father looks at the timetable as if it might change its mind.', [
      { t: 'A room for the night at the hotel. Mr. Ward owes me a favor.', fx: (g) => { g.setFlag('seat_room'); g.log('seat', 'The Aldens spent the night at the Grand Junction Hotel.'); } },
      { t: 'The night coach. It would have you there by breakfast.', fx: (g) => { g.setFlag('seat_coach'); g.log('seat', 'The Aldens took the night coach.'); } }], { y: 1 })], next: (g) => (g.flag('seat_room') ? 'b' : 'c') },
    b: { text: 'Peter Ward keeps the hotel on Depot Avenue.', next: 'd', goals: [talk('pward', 'room', 'Ask Peter Ward for a family room', 'Four people, one night, very little money.', "I find that Room 5 has been double-booked with nobody. It happens. Breakfast is at seven, and I have never been able to count children properly at breakfast.", [{ t: 'You are a poor bookkeeper, Mr. Ward.', say: 'The worst in the district, sir.' }])] },
    c: { text: 'Buck Delaney runs the stage barn at the east end of Depot Avenue.', next: 'd', goals: [talk('delaney', 'coach', 'Ask Buck Delaney about seats on the night coach', 'Four seats on the night coach?', "Two and a half seats and a trunk. The small one can ride up top with Roscoe and hold the lamp. He'll talk about it until he is sixty.", [{ t: 'Sold.' }])] },
    d: { text: 'Clara Bennett is pretending to wind the clock.', goals: [talk('cbennett', 'done', 'Tell Clara Bennett it is settled', 'They are looked after.', "I have no idea whom you mean. The bench is empty, which is correct. The 6:15 will be four minutes late tomorrow. Signal trouble. I am scheduling it now.", [{ t: 'These things happen.' }])] },
  },
});
quest({
  id: 'wire', title: 'Words Over the Wire', giver: 'lross', money: 1100, reward: '+3 community', fx: good(3, 'Words over the wire'),
  desc: 'A telegram has been waiting three days for an answer, and answers cost money by the word.',
  offer: { label: 'What is that message on the hook?', text: "Three days old. 'ARRIVED SAFE STOP PLEASE ANSWER.' From a son, to old Leopold Krantz the watchmaker. He comes by, reads it and leaves. Ten words cost more than he has, and he is too proud to say so. Would you go and find out what he would say, if it cost nothing?", yes: 'I will ask him.' },
  stages: {
    a: { text: "The watchmaker's shop is on Depot Avenue.", goals: [exam('krantz', 'Ask at the watchmaker’s door', "Watchmaker's Door", [885, 745.4], 'none', 'Knock', '"Tell him?" says a voice behind the door. "Tell him his mother\'s clock is running again. Tell him the room is as he left it. Tell him I was wrong about the hat." The voice stops. "It is too many words, is it not?"', [{ t: 'It is exactly enough.' }], { y: 1.2 })] },
    b: { text: 'Lydia Ross can fit a great deal into ten words.', goals: [talk('lross', 'send', 'Word the answer with Lydia Ross', 'He has more than ten words.', "They always do. Clock, room, hat. All right. Ten words. How shall we say it?", [
      { t: '"CLOCK RUNS AGAIN STOP ROOM READY STOP WRONG ABOUT HAT STOP."', say: 'That is ten. Sent. Oh, he is answering already. "WHICH HAT." They will be fine.' },
      { t: '"COME HOME STOP ALL FORGIVEN STOP BRING THE HAT STOP FATHER."', say: 'That is ten. Sent. Oh, he is answering already. "WEARING IT NOW." They will be fine.' }])] },
  },
});

/* ── Regional ── */
quest({
  id: 'tworoads', title: 'Two Roads Home', giver: 'delaney', money: 2200, reward: '+3 community', fx: good(3, 'Two roads home'),
  desc: 'A widow is taking her mother\'s table from Slatewater home to Willow Crossing, and there are two roads.',
  offer: { label: 'Any work for a rider?', text: "There's a lady with a table. Her mother's, solid oak, has to go to Willow Crossing. I can take her as far as the fork, but somebody should ride one of the roads first: the river road by Ambrose Farm, with mud, or the high road by Redfern, with wind. She'll take whichever you say.", yes: 'I will ride it and tell her.' },
  stages: {
    a: { text: 'Pick a road and look at it: south by Ambrose Farm, or north by Redfern Ranch.', any: true, goals: [
      event('low', 'loc:ambrose', 'Look over the river road at Ambrose Farm', { poi: 'ambrose' }), event('high', 'loc:redfern', 'Or look over the high road at Redfern Ranch', { poi: 'redfern' })] },
    b: { text: 'Nora Whitfield is waiting for the table in Willow Crossing. Tell her which way it comes.', goals: [talk('whitfield', 'tell', 'Tell Nora Whitfield which road to expect', 'The table is on its way.', "Mother's table! No, not mine, Martha Dunbar's mother's. But I have eaten at it. Which way are they coming?", [
      { t: 'By the river. Slow, but no wind to tip it.', say: 'Then they will arrive muddy and in one piece. I will heat water.', fx: (g) => g.log('tworoads', 'The table came home by the river road.') },
      { t: 'By the high road. Cold, but dry wheels.', say: 'Then they will arrive frozen and on time. I will heat water.', fx: (g) => g.log('tworoads', 'The table came home by the high road.') }])] },
  },
});
quest({
  id: 'notice', title: "The Sheriff's Notice", giver: 'brandt', money: 3000, reward: '+4 law', fx: (g) => g.rep('law', 4, 'Notice served'),
  desc: 'Two men have been collecting a "bridge toll" on the freight corridor. There is no bridge.',
  offer: { label: 'Anything the law needs done?', text: "Two men on the freight corridor, east of Larkspur Farm, collecting a bridge toll. There is no bridge. I want them told to stop. Alive, please. If they give up, take their word and send them to me. If they will not, you are allowed to defend yourself.", yes: 'I will read them the notice.' },
  stages: {
    a: { text: 'They have a camp by the road between Larkspur and Ellery. Talk first.', enter: (g) => { g.resetEncounter('toll_men'); }, goals: [event('camp', 'enc:toll_men', 'Deal with the toll men, by talking or otherwise', { enc: 'toll_men' })] },
    b: { text: 'Constable Brandt has the customs house on Dock Street.', goals: [talk('brandt', 'done', 'Report to Constable Brandt', 'The toll is closed.', "They have been here already. One of them paid a fine to himself out of habit. Good work. You would be surprised how few people read the notice first.", [{ t: 'It was a short notice.' }])] },
  },
});
node('toll_talk', 'Toll Collector', 'Bridge toll. Fifty cents for a rider. Do not ask about the bridge, everyone asks about the bridge.', [
  { t: 'I have a notice here from Constable Brandt. It mentions the bridge.', to: 'toll_talk2' }, { t: 'You are going to stop. Now.', fx: (g) => g.provoke('toll_men') }, { t: 'I will come back when there is a bridge.' }]);
node('toll_talk2', 'Toll Collector', 'She wrote "please." Nobody has written "please" to us since… Dell, she wrote please. Are we arrested?', [{ t: 'A fine and a warning, if you walk in yourselves.', fx: (g) => { g.log('notice', 'The toll men gave themselves up.'); g.clearEncounter('toll_men', true); } }, { t: 'Think it over.' }]);

/* ── Repeatable work: stable instance numbers, one payment per instance, a day of rest in between ── */
const job = (id: string, title: string, giver: string, money: number, desc: string, label: string, text: string, stages: Parameters<typeof quest>[0]['stages'], x: { items?: Record<string, [string, string]>; law?: number; cooldown?: number } = {}) =>
  quest({ id, title, giver, money, desc, repeatable: true, cooldown: x.cooldown ?? 1200, reward: x.law ? `+${x.law} law` : '+1 community', offer: { label, text, yes: 'I will do it.' }, stages, ...(x.items ? { items: x.items } : {}), fx: (g) => (x.law ? g.rep('law', x.law, title) : g.rep('community', 1, title)) });
job('j_parcel', 'Freight Parcel', 'bvale', 1600, 'A freight parcel from the Rivermark dock to the Slatewater depot.', 'Any parcels going out?', 'One, for the stationmaster at Slatewater. It is on my list, and I would like it to be on hers.', {
  a: { text: 'Take the parcel to Clara Bennett at the depot.', enter: (g) => g.setFlag('qi_jparcel'), goals: [talk('cbennett', 'drop', 'Deliver the parcel to Clara Bennett', 'A parcel from Rivermark.', 'Received, stamped, on time. Mr. Vale will be insufferable.', [{ t: 'Until the next one.', fx: (g) => g.setFlag('qi_jparcel', false) }])] } }, { items: { qi_jparcel: ['Freight Parcel', 'Rivermark to Slatewater, for the stationmaster.'] } });
job('j_stable', 'Stable Hand', 'north', 800, 'An hour of honest work in the Juniper stable.', 'Do the horses need looking after?', 'They always do. Hay, water, and a brush for the grey. In that order, or she sulks.', {
  a: { text: 'Three chores in and around Saddle Way Stable.', goals: [
    exam('hay', 'Fork hay into the manger', 'Hay', inside('jr_stable', -4.6, -1), 'none', 'Fork hay', 'The grey watches you do it wrong, and eats it anyway.', [{ t: 'Next.', fx: (g) => { g.advance(15); g.sfx('cloth'); } }], { y: 0.8 }),
    exam('water', 'Fill the trough', 'Trough', [-13, -1123.6], 'none', 'Fill', 'Four buckets. The fifth is for your boots, apparently.', [{ t: 'Next.', fx: (g) => { g.advance(15); g.sfx('water'); } }], { y: 0.6 }),
    exam('brush', 'Brush the grey mare', 'Grey Mare', inside('jr_stable', 4.4, -1), 'none', 'Brush', 'She leans on you with her whole weight, which is a compliment.', [{ t: 'Done.', fx: (g) => { g.advance(15); const h = g.horse(); h.bond = Math.min(100, h.bond + 1); } }], { y: 1.2 })] } });
job('j_shop', 'Workshop Shift', 'epike', 900, 'Three jobs at the bench in the Copper Bend workshop.', 'Do you need a hand at the bench?', 'I have a pump rod to straighten, tools to sort and coal to shift. Mind your sleeves.', {
  a: { text: 'Three jobs in Pike Workshop.', goals: [
    exam('rod', 'Straighten the pump rod', 'Pump Rod', inside('cb_foundry', 2.4, 0.4), 'none', 'Straighten', 'It bends back almost straight. "Almost" makes Edwin wince, so you do it again.', [{ t: 'Next.', fx: (g) => { g.advance(20); g.sfx('hammer'); } }], { y: 0.9 }),
    exam('tools', 'Sort the tools', 'Tools', inside('cb_foundry', -3.4, 1.8), 'none', 'Sort', 'Nine hammers. Each has a name scratched on it. Two of them are "Edwin."', [{ t: 'Next.', fx: (g) => { g.advance(20); g.sfx('metal'); } }], { y: 0.9 }),
    exam('coal', 'Shift the coal', 'Coal', [455, -431.6], 'crate', 'Shift', 'It was over there. Now it is over here. That is industry.', [{ t: 'Done.', fx: (g) => { g.advance(20); g.sfx('cloth'); } }])] } });
job('j_lost', 'Lost and Found', 'pward', 800, 'Guests of the Grand Junction Hotel lose things. Somebody has to find them.', 'Has a guest lost something?', 'A pocket watch this time. The gentleman remembers the hotel, a bench and a pie. The pie was on Depot Avenue. That is all he remembers.', {
  a: { text: 'Look along Depot Avenue, between the hotel and the stage barn.', goals: [
    exam('find', 'Find the lost watch on Depot Avenue', 'Something Shiny', [921, 744.6], 'spark', 'Pick up', 'A pocket watch in the dust, still running, four minutes slow. The owner will blame the railway.', [{ t: 'Take it back.', fx: (g) => g.setFlag('qi_watch') }])] },
  b: { text: 'Peter Ward holds lost things at the desk.', goals: [talk('pward', 'back', 'Return the watch to Peter Ward', 'One watch. Slightly slow.', 'So is the gentleman, sir. I shall see that he gets it. With the pie bill.', [{ t: 'Much obliged.', fx: (g) => g.setFlag('qi_watch', false) }])] } }, { items: { qi_watch: ["A Guest's Watch", 'Four minutes slow. Belongs to a guest at the Grand Junction Hotel.'] } });
job('j_farm', 'Field Hand', 'hale', 800, 'A few rows in Jonah Hale\'s field.', 'Any field work today?', 'There is always field work. Weeds, water, and then lean on the hoe and look at the weather with me.', {
  a: { text: 'Three jobs in the wheat field.', goals: [
    exam('weed', 'Clear the weeds', 'Weeds', [-594, -366], 'herb', 'Pull', 'Thistles. You take their side for a moment, and then one bites you.', [{ t: 'Next.', fx: (g) => { g.advance(20); g.sfx('cloth'); } }]),
    exam('ditch', 'Open the ditch', 'Water Ditch', [-581, -374], 'none', 'Open', 'The water comes down the row as if it had been waiting for you personally.', [{ t: 'Next.', fx: (g) => { g.advance(20); g.sfx('water'); } }], { y: 0.4 }),
    exam('look', 'Look at the weather', 'Field Edge', [-570, -350], 'none', 'Lean on the fence', '"Might rain," says the field. "Might not," says the sky. You nod, as an expert.', [{ t: 'Done.', fx: (g) => g.advance(10) }], { y: 1 })] } });
job('j_produce', 'Farm Produce for the River', 'monroe', 1300, 'Produce from Ambrose Farm for the shelves of Landing Provisions.', 'Do you need produce hauled?', 'Ambrose has crates standing ready by the barn. If they are here before the next boat, everyone eats and I look clever.', {
  a: { text: 'The crates stand by the barn at Ambrose Farm.', goals: [exam('load', 'Load the crates at Ambrose Farm', 'Produce Crates', [62, 845], 'crate', 'Load', '"For Iris," says the label. "Count the eggs in front of her. She likes that."', [{ t: 'Load them.', fx: (g) => g.setFlag('qi_jcrates') }])] },
  b: { text: 'Iris Monroe is at Landing Provisions on Exchange Avenue.', goals: [talk('monroe', 'drop', 'Deliver the crates to Iris Monroe', 'Shall we count the eggs?', "Eleven, twelve. And one that has clearly been sat on by someone. Lovely. Here you are.", [{ t: 'It was a bumpy road.', fx: (g) => g.setFlag('qi_jcrates', false) }])] } }, { items: { qi_jcrates: ['Ambrose Produce', 'Crates for Landing Provisions in Rivermark.'] } });
job('j_bounty', 'Smugglers on the River Road', 'brandt', 2200, 'A standing notice: untaxed crates have been moving along the river road.', 'Any standing notices?', 'The river road north of the orchard fork. Somebody keeps bringing crates through without a seal. Send them off or bring them in. I am not particular, as long as everyone can still talk.', {
  a: { text: 'The camp is beside the south road, between Ambrose Farm and the river port.', enter: (g) => { g.resetEncounter('river_camp'); }, goals: [event('camp', 'enc:river_camp', 'Clear the smugglers’ camp, by talking or otherwise', { enc: 'river_camp' })] },
  b: { text: 'Constable Brandt pays on report.', goals: [talk('brandt', 'pay', 'Report to Constable Brandt', 'The camp is cleared.', 'I saw them come in with their hats in their hands. Next week it will be their cousins. Here is your pay.', [{ t: 'Until next week, then.' }])] } }, { law: 2, cooldown: 2880 });
node('river_talk', 'Smuggler', "It is only soap! Untaxed soap. Do you know what they charge for clean hands in this county?", [
  { t: 'Pay the duty, keep the soap, and be gone by evening.', fx: (g) => { g.rep('law', 1, 'Settled by talking'); g.clearEncounter('river_camp', true); } }, { t: 'Hands up.', fx: (g) => g.provoke('river_camp') }, { t: 'I saw nothing. Yet.' }]);

/* Medicine for the loggers: picked up during M13, delivered whenever the player passes by. */
NEW_ITEMS['qi_ridgebox'] = ['Medicine for the Camp', 'A sealed box for the loggers at Three Pines Camp.'];
NEW_OBJECTS.push({ id: 'camp_med', name: 'Camp Medicine Chest', prompt: 'Leave the medicine', x: 338, z: -1044, y: 0.4, model: 'crate', main: true, if: (g) => g.flag('qi_ridgebox'), use: (g) => g.openNode('o_camp_med') });
NEW_NODES['o_camp_med'] = { who: 'Camp Medicine Chest', text: 'Celeste Roy lifts the lid, looks inside the box and lets out a breath. "Tell the doctor she is a saint. Tell her the coffee is still terrible, too."', choices: [{ t: 'I will tell her both.', fx: (g) => { g.setFlag('qi_ridgebox', false); g.setFlag('m13_camp'); g.moneyOnce('m13_camp', 500, 'Thanks from the camp'); g.rep('community', 3, 'Medicine for the camp'); } }] };
export const SIDE_IDS = ['room', 'printer', 'porch', 'shift', 'measure', 'gate', 'harvest', 'ridgemed', 'garden', 'letterback', 'crate', 'boatman', 'lantern', 'feed', 'seat', 'wire', 'tworoads', 'notice', ...OUT_SIDE];
export const JOB_IDS = ['j_parcel', 'j_stable', 'j_shop', 'j_lost', 'j_farm', 'j_produce', 'j_bounty', ...OUT_JOBS];
