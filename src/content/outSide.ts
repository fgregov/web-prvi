import type { Sim } from '../systems/Sim';
import { exam, goTo, quest, talk } from './frontierKit';

/** Work and small stories in the country added in 1.3. Each one leads to at least one place worth the ride. */
const good = (n: number, why: string) => (g: Sim) => g.rep('community', n, why);

quest({
  id: 'o_lamp', title: 'The Last Lamp', giver: 'kowal', money: 1800, reward: '+4 community', fx: good(4, 'The lamp on the pass'),
  desc: 'The lamp at the hut on the pass has been dark for two nights, and the lodge keeper has not slept through either of them.',
  offer: { label: 'You keep looking out of the window.', text: "The lamp on the pass. Signe lights it every evening, and for two evenings it is dark. Either she is ill, or the oil is finished. I would go. But then nobody is here when somebody comes down. There is a can of oil by my firewood. Will you ride up?", yes: 'I will take the oil up.' },
  items: { qi_oil: ['Lamp Oil', 'A full can from Snowline Lodge, for the hut on the pass.'] },
  stages: {
    a: { text: 'The oil stands by the firewood outside Snowline Lodge.', goals: [exam('oil', 'Take the lamp oil from the lodge', 'Can of Lamp Oil', [-1968.6, -1733.4], 'crate', 'Take', 'It is heavier than it looks. Somebody has tied a pair of wool socks to the handle, with no explanation.', [{ t: 'Take the oil. And the socks.', fx: (g) => g.setFlag('qi_oil') }])] },
    b: { text: 'Follow the Hollow Road to its very end, past Cold Spring.', goals: [talk('signe', 'signe', 'Find Signe Dahlgren at Last Lamp', 'Ludwika is worried. I brought oil.', "Two nights, yes. A trader came through who had nothing to burn, and he had a child with him. I gave him the can. I thought, two dark nights against one cold child. I would do it again. But I have not enjoyed it.", [
      { t: 'You did right.', say: 'Perhaps. The pass will tell me, if somebody ever comes up it angry. Light it, please. My hands are cold.', fx: (g) => g.log('o_lamp', 'You told Signe she had done right.') },
      { t: 'Next time send word down.', say: 'With whom? You are the first in nine days. But yes. Next time I hang out a sheet. Light it, please.', fx: (g) => g.log('o_lamp', 'Signe will hang out a sheet the next time the oil runs low.') }])] },
    c: { text: 'The lamp hangs in front of the hut.', goals: [exam('light', 'Fill and light the lamp', 'The Last Lamp', [-2666.4, -2568.6], 'spark', 'Light', 'The flame stands up straight at once, as if it had been waiting behind a door. A long way down in the valley, a second light answers it.', [{ t: 'That will be the lodge.', fx: (g) => { g.setFlag('qi_oil', false); g.advance(10); } }], { y: 1.4 })] },
    d: { text: 'Ludwika will have seen it. Tell her the rest.', goals: [talk('kowal', 'done', 'Tell Ludwika Kowal what happened', 'She gave the oil away. To a family with a child.', "Of course she did. That is why I give her a full can and write down half. Did she take the socks? Good. Sit. You eat first, and then I pay you, so that you cannot argue about either.", [{ t: 'I would not dare.' }])] },
  },
});
quest({
  id: 'o_coach', title: 'The Coach That Was on Time', giver: 'pratt', money: 1500, reward: '+3 community', fx: good(3, 'The coach is found'),
  desc: 'The eastbound coach left Halfmoon on time for once, and has not been seen since.',
  offer: { label: 'Is the coach late?', text: "Worse. It was on time. Nine o'clock, wheels turning, I wrote it on the wall. And then it did not arrive at the other end. Eleven years of late coaches and I never lost one. Would you ride the road east and look for wheel marks that go where they should not?", yes: 'I will look for the marks.' },
  stages: {
    a: { text: 'Search along the Longgrass Road, east of the inn.', goals: [exam('marks', 'Search the road east of Halfmoon', 'Wheel Marks', [-1382, -204], 'track', 'Inspect', 'Three wheels rolled and one was dragged. The marks turn off the road calmly, all four horses walking. Nobody was in a hurry, and nobody was afraid. They go toward the wagons of the tinkers.', [{ t: 'So that is where you went.' }])] },
    b: { text: "Tinkers' Halt lies farther along the Longgrass Road.", goals: [talk('farkas', 'wheel', "Ask Zoltan Farkas about the coach", 'Did a coach stop here with three wheels?', "It stopped here with three and a half. The driver wanted a nail. I looked at the wheel, and I said: a nail, and you are in the ditch by noon. So they waited a day. My wife fed them. One gentleman has learned to play the spoons. Now it is a good wheel, and they are gone an hour.", [{ t: 'What do they owe you?', say: 'He paid. The company will pay too, when Mr. Pratt writes it a letter. He writes good letters. They have commas.', fx: (g) => g.log('o_coach', 'The tinkers held back the coach and mended its wheel properly.') }, { t: 'You could have sent word.', say: 'With what? We are the people one sends word about, not the ones who send it. But you are here. So now it is sent.', fx: (g) => g.log('o_coach', 'The tinkers held back the coach and mended its wheel properly.') }])] },
    c: { text: 'Leland Pratt will want to correct his wall.', goals: [talk('pratt', 'done', 'Report to Leland Pratt', 'A broken wheel. The tinkers would not let it go on.', "They held my coach a day for a wheel. And everyone in it is alive and one of them plays the spoons. I had it down as 'lost.' I shall write 'late.' You have no idea how much better I feel. The letter to the company goes today, with commas.", [{ t: 'Late suits you.' }])] },
  },
});
quest({
  id: 'o_marsh', title: 'Lights over the Marsh', giver: 'osei', money: 1600, reward: '+3 community', fx: good(3, 'The marsh path'),
  desc: 'Two carters have followed the lights off the marsh road this month. Both got out. The third might not.',
  offer: { label: 'What are these lights people talk about?', text: "Gas, says Pearl. Grandmothers, says Tilly. I say two carters up to the axle in one month. There is an honest lamp out there on a post, and it should be the only one a tired man looks at. Go at any hour you like. See why they miss it. I will not pay for grandmothers, only for the reason.", yes: 'I will find the reason.' },
  items: { qi_reeds: ['Cut Reeds', 'Bundles for marking a path through the marsh.'] },
  stages: {
    a: { text: 'Marshlight lies on the Marsh Road, southeast of Reedhaven.', goals: [goTo('marshlight', 'Ride to Marshlight'), exam('post', 'Inspect the lamp post by the road', 'Leaning Lamp Post', [563, 2100.6], 'spark', 'Inspect', 'The post has sunk on one side. From the road the lamp now hangs exactly behind the hut. A man who keeps to the light will ride straight around the hut and into the water.', [{ t: 'So it is not the lights. It is the hut.' }], { y: 1.2 })] },
    b: { text: 'Mark the dry path. There are reeds by the hut.', goals: [
      exam('reeds', 'Gather reeds beside the hut', 'Stack of Reeds', [572.6, 2108], 'herb', 'Gather', 'Dry, light and as tall as you are. There is a knife stuck in the pile, with a note: "Put it back. T. Marsh."', [{ t: 'Put it back.', fx: (g) => g.setFlag('qi_reeds') }]),
      exam('mark', 'Plant the reeds along the dry path', 'Edge of the Water', [548, 2098], 'track', 'Plant', 'One bundle every ten steps, on the side a tired man can touch with his whip. A heron walks behind you and checks each one.', [{ t: 'Satisfied, Your Honor?', fx: (g) => { g.setFlag('qi_reeds', false); g.advance(45); g.sfx('cloth'); } }])] },
    c: { text: 'Kwame Osei is at the counter of Reedhaven House.', goals: [talk('osei', 'done', 'Report to Kwame Osei', 'The lamp post has sunk. From the road it stands behind the hut.', "Behind the hut! We have been arguing about gas and grandmothers, and it is a post. I am going to read that aloud at supper, slowly, and look at each of them. Here. And reeds along the path, you say? Then a blind man could drive it. We have one, as it happens.", [{ t: 'Let him go first.' }])] },
  },
});
quest({
  id: 'o_letters', title: 'Letters from the Third Wagon', giver: 'quarles', money: 2000, reward: '+4 community', fx: good(4, 'Five letters sent on'),
  desc: 'Mail is mail, says the station keeper, even when it is forty years late.',
  offer: { label: 'Does the mail always get through?', text: "All of it but five. There are four wagons out at Broken Wheel, from before the railroad, and there is a tin under one of the seats with letters in it. Everybody who passes reads the top one and puts it back. That is very respectful, and it is not how mail works. Bring me the tin.", yes: 'Then it is time they were posted.' },
  items: { qi_tin: ['Tin of Letters', 'Five letters from the wagons at Broken Wheel, never posted.'] },
  stages: {
    a: { text: 'Broken Wheel lies far to the southeast, on the Plains Road.', goals: [exam('tin', 'Take the tin of letters at Broken Wheel', 'Tin under the Seat', [2697.6, 1339.6], 'cash', 'Take', 'Five letters, one hand. The top one everybody knows. Under it lies one addressed to "Whoever is preaching at Plains Chapel."', [{ t: 'So she knew the chapel was coming.', fx: (g) => g.setFlag('qi_tin') }], { y: 0.7 })] },
    b: { text: 'Plains Chapel is on the same road, farther west.', goals: [talk('whitlow', 'preacher', 'Bring the letter to Reverend Whitlow', 'I think this one is for you.', "Forty years, and it finds me. Listen: \"We did not get where we meant to go. The well is good, however, and I would like it to be used.\" That is our well. We never knew who dug it. We only knew it never ran dry. Leave the others to Mrs. Quarles. This one stays with the water.", [{ t: 'It was addressed to you.', fx: (g) => g.log('o_letters', 'The chapel now knows who dug its well.') }])] },
    c: { text: 'Four letters are left for the mail at Relay Station Nine.', goals: [talk('quarles', 'done', 'Bring the tin to Temperance Quarles', 'Four letters. The fifth has been delivered.', "Four, stamped and entered. Two of these towns are cities now. I shall write 'delayed' in the book, and let them wonder. And the well… I have drunk from it a hundred times and complained about the walk. Well. Here is your carrier's fee, at the rate of 1850 plus my own opinion.", [{ t: 'It is a good opinion.', fx: (g) => g.setFlag('qi_tin', false) }])] },
  },
});
quest({
  id: 'o_window', title: 'The Map with One Hole', giver: 'cordero', money: 1600, reward: '+3 community', fx: good(3, 'A finished map'),
  desc: "Leopold Finch has mapped the whole escarpment except for one blank the size of a thumb. He has been sitting next to it for a month.",
  offer: { label: 'What is your guest drawing?', text: "The escarpment. All of it. Except for a hole here, by the canyon, because the prospectors told him there is a bad echo and he is a nervous man. He has paid me in maps since August. I have eleven. Go and look into his hole for me, before I have to paper the stable with them.", yes: 'I will look into it.' },
  stages: {
    a: { text: 'First hear what Leopold Finch is missing. He works inside the post, and rests outside.', goals: [talk('lfinch', 'ask', 'Ask Leopold Finch about the gap', 'What is supposed to be in the gap?', "That is just it! They say you hear footsteps there, and there is nobody. I have measured Window Rock eleven times rather than go. If somebody would only stand at Echo Wall and tell me what it is. Truthfully. I put it on the map either way.", [{ t: 'I will stand there.' }])] },
    b: { text: 'Echo Wall is beside the Coppertooth Road, before the camp.', goals: [
      exam('wall', 'Stand at Echo Wall and listen', 'Painted Line', [2068, -1232.4], 'track', 'Listen', 'You take four steps. A second later somebody takes four steps. You cough. Somebody else has a cold as well. It is your own walk, sent back so exactly that you find you are limping a little on the left.', [{ t: 'I should have that boot looked at.' }]),
      talk('stokes', 'camp', 'Ask Barney Stokes at Echo Camp about the footsteps', 'Do you hear the footsteps too?', "Only when I walk. We told the map fellow it was bad so he'd stay off till we'd finished prospecting. We've finished. There's nothing here but us and us again. You can tell him that, with my apologies, and with Fritz's.", [{ t: 'He will want it in writing.', say: 'Then write: "Two prospectors, very sorry." Fritz spells it with a W.' }])] },
    c: { text: 'Leopold Finch is waiting at Red Gate Post.', goals: [talk('lfinch', 'tell', 'Tell Leopold Finch what you found', 'It is an echo. A very good one.', "My own feet. A month! I shall write there… no. What would you write?", [
      { t: 'Write "Echo Wall. Speak kindly."', say: 'Speak kindly. Yes. That goes on the map, and on a board as well. Tell Mr. Cordero he may have the first finished copy.', fx: (g) => g.log('o_window', 'The map now says "Echo Wall. Speak kindly."') },
      { t: 'Write "Nothing here. Go and see."', say: 'That is the best thing anyone has ever put on a map. Tell Mr. Cordero he may have the first finished copy.', fx: (g) => g.log('o_window', 'The map now says "Nothing here. Go and see."') }])] },
    d: { text: 'Rafael Cordero is behind his counter.', goals: [talk('cordero', 'done', 'Report to Rafael Cordero', 'The map is finished.', "Finished! Then he will leave. Then… who is going to sit there in the evening and be wrong about the weather? Ah, never mind. I will find him another hole. Here, for you. In money. I know what a map is worth.", [{ t: 'Twelve of them now.' }])] },
  },
});
quest({
  id: 'o_toll', title: 'What the Ravens Took', giver: 'aasen', money: 1500, reward: '+3 community', fx: good(3, 'The tag is back'),
  desc: 'A brass pay tag has gone missing at High Saw Camp, and a man is being blamed for it who only has feathers on his sleeve.',
  offer: { label: 'Any news from the camps?', text: "Bad blood at High Saw. A brass tag is gone, and without a tag there is no pay, and now they look at the climber, Dov. I say: who takes brass and leaves a banknote lying next to it? Not a man. I have lost four buttons to those birds. Go and look at Raven Ledge, before somebody says something he cannot take back.", yes: 'I will ask the birds.' },
  items: { qi_tag: ['Brass Pay Tag', 'Number 17, High Saw Camp. Scratched by a beak.'] },
  stages: {
    a: { text: 'Raven Ledge is at the end of the Northgate Road.', goals: [exam('nest', 'Search among the stones at Raven Ledge', 'Hoard in the Stones', [970.6, -2660.8], 'spark', 'Search', 'Four buttons, half a spectacle, a thimble and a brass tag: 17. A raven watches from two steps away with its head on one side. It would like to negotiate.', [{ t: 'Leave a cartridge case in exchange.', fx: (g) => { g.setFlag('qi_tag'); g.log('o_toll', 'You left the ravens something shiny in exchange.'); } }, { t: 'Take only the tag.', fx: (g) => g.setFlag('qi_tag') }])] },
    b: { text: 'High Saw Camp lies on the High Saw Road, east of Black Fir.', goals: [talk('keel', 'keel', 'Bring the tag to Rufus Keel at High Saw Camp', 'Number seventeen. It was on Raven Ledge.', "Seventeen. With a beak mark on it. Damn. I said some things to Dov on Tuesday. Out loud, with everyone listening. I suppose I had better go and say some others the same way.", [{ t: 'Out loud, with everyone listening.', fx: (g) => { g.setFlag('qi_tag', false); g.log('o_toll', 'Rufus Keel apologized to Dov Marin in front of the whole camp.'); } }])] },
    c: { text: 'Birger Aasen has the store at Northgate.', goals: [talk('aasen', 'done', 'Tell Birger Aasen how it ended', 'It was the ravens. Keel is apologizing.', "Hah! He apologized? Then it was worth more than the tag. I will hang a string of tin on the roof for the birds. If they want to trade, let them come to the counter like everyone else.", [{ t: 'Your buttons are up there too.', say: 'Let them keep the buttons. That is what they cost me: no more climbing.' }])] },
  },
});

/* ── Regional work, once a day, one payment per run ── */
const job = (id: string, title: string, giver: string, money: number, desc: string, label: string, text: string, stages: Parameters<typeof quest>[0]['stages'], items: Record<string, [string, string]>) =>
  quest({ id, title, giver, money, desc, repeatable: true, cooldown: 1440, reward: '+1 community', offer: { label, text, yes: 'I will do it.' }, stages, items, fx: (g) => g.rep('community', 1, title) });
job('j_plainsmail', 'Plains Mail', 'quarles', 1500, 'A small mailbag for the farms along the Plains Road.', 'Is there mail to carry?', "Two stops: Harlan's, and the Velas at Mesquite Ranch. The Harlans will read it in front of you. The Velas will offer you coffee. Accept neither, or you will be back at midnight.", {
  a: { text: 'Harlan Wheat Farm and Mesquite Ranch both lie on the Plains Road.', enter: (g) => g.setFlag('qi_mail'), goals: [
    exam('harlan', "Leave the mail at Harlan's", 'Mailbox', [2216, 462], 'crate', 'Leave the mail', 'Before you have closed the lid, somebody in the house shouts: "Is it from Aunt Lou?"', [{ t: 'It is from Aunt Lou.' }], { y: 0.8 }),
    exam('mesquite', 'Leave the mail at Mesquite Ranch', 'Mailbox', [1966, 1266], 'crate', 'Leave the mail', 'There is a cup of coffee standing on the box, still hot, with a saucer over it. They know when you ride.', [{ t: 'Drink it standing up.' }], { y: 0.8 })] },
  b: { text: 'Mrs. Quarles signs the route book herself.', goals: [talk('quarles', 'done', 'Report to Temperance Quarles', 'Both delivered.', 'I can smell the coffee. Never mind, everybody accepts the coffee. Signed and paid.', [{ t: 'Until tomorrow.', fx: (g) => g.setFlag('qi_mail', false) }])] },
}, { qi_mail: ['Plains Mailbag', 'Letters for the farms along the Plains Road.'] });
job('j_cairns', 'Counting the Cairns', 'kowal', 1400, 'After every storm somebody has to ride the ridge and see which cairns are still standing.', 'Is there work on the ridge?', "The cairns. Snow pushes them, goats stand on them. Ride the Ridge Trail to Eagle's Seat, put back what has fallen, and tell me the number. The number is not important. I only want to know that somebody was there.", {
  a: { text: "The Ridge Trail leads north from the lodge to Eagle's Seat.", enter: (g) => g.setFlag('qi_chalk'), goals: [
    exam('c1', 'Mend the cairn on the climb', 'Fallen Cairn', [-1850, -2050], 'track', 'Rebuild', 'Six stones, flat ones at the bottom. On the last but one, a goat has left its opinion.', [{ t: 'Turn that one over.', fx: (g) => { g.advance(10); g.sfx('hammer'); } }]),
    exam('c2', "Mark the cairn at Eagle's Seat", 'Summit Cairn', [-1757, -2369.4], 'track', 'Mark', 'You draw today\'s line in chalk next to all the others. Some of the lines are quite old, and all of them are the same height.', [{ t: 'And one more look at the view.', fx: (g) => g.advance(5) }], { y: 0.8 })] },
  b: { text: 'Ludwika is at the counter.', goals: [talk('kowal', 'done', 'Report to Ludwika Kowal', 'They are standing.', 'How many? No, do not tell me. You were there, I can see it on your ears. Sit by the fire. Here is your money.', [{ t: 'Gladly.', fx: (g) => g.setFlag('qi_chalk', false) }])] },
}, { qi_chalk: ['Piece of Chalk', 'For marking the cairns on the Ridge Trail.'] });
job('j_ferry', 'Bread for the Ferry', 'osei', 1200, 'The ferryman and the farm next door bake badly. Reedhaven bakes well.', 'Do you need anything delivered?', "Bread. For Blythe at the Old Ferry, who has not had a passenger since the bridge, and for Jessamy Carrow, who has a farm, a flood and no time. Tell them it is left over. It is not left over. But tell them.", {
  a: { text: 'The Old Ferry is south along the Riverlands Road, Carrow Farm east along the Marsh Road.', enter: (g) => g.setFlag('qi_loaves'), goals: [
    talk('blythe', 'ferry', 'Bring bread to Cornelius Blythe at the Old Ferry', 'Some bread. It was left over.', "Left over, warm, with my initial cut into it. Tell Kwame that the ferry thanks him. Should he ever fall into the river, he crosses free.", [{ t: 'I will tell him exactly that.' }]),
    talk('jcarrow', 'carrow', 'Bring bread to Jessamy Carrow at Carrow Farm', 'Bread from Reedhaven. Left over.', "Left over. On a Tuesday, a Wednesday and every other day. I know what he is doing. Do not tell him that I know. He would stop.", [{ t: 'Not a word.' }])] },
  b: { text: 'Back to Reedhaven House.', goals: [talk('osei', 'done', 'Report to Kwame Osei', 'Both loaves delivered.', 'And did they believe it? Good. A small lie, but it rises well. Here is yours.', [{ t: 'Bread?', say: 'Money. The bread was left over, and now it is all gone.', fx: (g) => g.setFlag('qi_loaves', false) }])] },
}, { qi_loaves: ['Reedhaven Bread', 'Two loaves, officially left over.'] });
export const OUT_SIDE = ['o_lamp', 'o_coach', 'o_marsh', 'o_letters', 'o_window', 'o_toll'];
export const OUT_JOBS = ['j_plainsmail', 'j_cairns', 'j_ferry'];
