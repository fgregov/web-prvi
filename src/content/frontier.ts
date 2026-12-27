import type { Sim } from '../systems/Sim';
import { event, exam, goTo, inside, node, quest, talk, type Ans } from './frontierKit';

/** The Frontier Accord: chapters M10 to M19. Starts only after the original campaign has ended and never changes what it decided. */
export const EXPANSION_ORDER = ['m10', 'm11', 'm12', 'm13', 'm14', 'm15', 'm16', 'm17', 'm18', 'm19'];
const X = (g: Sim) => g.s.expansion;
const old = (g: Sim, t: Record<string, string>, other: string) => t[g.s.campaign.endingId] ?? other;
const main = (d: Omit<Parameters<typeof quest>[0], 'main'>) => quest({ ...d, main: true });

/* M10 */
main({
  id: 'm10', title: 'The Morning After', giver: 'miriam', prereq: ['m09'], money: 1800, reward: 'Regional Journal and evidence A1',
  offer: { label: 'Has anything happened while I was gone?', text: "The good news is that nobody has shot at my windows for a week. The other news is Helen Price, up at the market. She counts everything twice, and lately the second count is smaller. She asked for you. Not the hero from the newspaper, she said. The courier.", yes: "I'll go and see her.", no: 'Let me rest first.' },
  desc: 'Life goes on after the Gray Lantern, but shipments go missing and the accounts of three towns disagree.',
  stages: {
    s1: { text: 'Helen Price runs the market on Market Street, north of Founders Avenue.', checkpoint: true, goals: [
      talk('price', 'meet', 'Meet Helen Price at the market', 'Miriam said you wanted a word.', (g) => "So you're the courier. " + old(g, { zora: 'I read every page your sister printed.', zakon: 'I sat through two days of that hearing.', bez_mira: 'People say it ended badly out there. I was not there, so I say nothing.', vlastiti_put: 'Mercy sends good people, and they speak well of you.' }, 'You kept your word, I hear.') + ' Now, the ordinary trouble: goods leave three towns and less of them arrives here. Nobody is stealing. That is what worries me.', [
        { t: 'Where should I start?', say: 'With the people who are short. Ada Miller waits on dry goods, Owen Mercer waits on timber. Ask them separately. They do not suspect the same person.' },
        { t: 'You think it is paperwork?', say: 'I think paper can walk off with a sack of flour, if enough people sign it. Ask Ada Miller and Owen Mercer what they were promised.' }]) ] },
    s2: { text: 'Two merchants, two complaints. Hear both.', goals: [
      talk('ada', 'ada', 'Hear Ada Miller out about her orders', 'Helen says your orders come up short.', "Always by a tenth. The driver swears he delivered what he loaded, and I believe him, because he is a terrible liar. But there is a new line on the bill: 'revised carrying terms.' I never revised anything.", [{ t: 'Did you sign it?', say: 'I signed the old one. This one says I agreed by not objecting within two days. It reached me after three.' }, { t: 'I will look into it.' }]),
      talk('mercer', 'mercer', "Hear Owen Mercer's side of it", 'Has your timber been arriving?', 'Arriving, yes. As firewood. I pay for twelve-foot boards and get nine. The yard up in Juniper says twelve left. Somewhere between, my boards get a haircut and a second invoice.', [{ t: 'Who sends the second invoice?', say: 'A different name each month. Same handwriting. I am a carpenter, I notice joints.' }, { t: 'Keep the invoices.', say: 'All of them. They burn badly anyway.' }]) ] },
    s3: { text: "Isaac Rowan's press set one of the notices. His print shop is on Market Street.", goals: [
      exam('notice', 'Examine the disputed shipment notice at the print shop', 'Shipment Notice', inside('le_press', 2.4, -2.2), 'paper', 'Examine', 'Three proofs lie side by side on the desk. "Revised carrying terms, by general consent." Three towns, three company names, and the same post box in Slatewater Junction at the foot of every one. Rowan has written across the top: "Who consented?"', [{ t: 'Keep a copy.', fx: (g) => g.evidence('A1') }], { y: 0.95 }) ] },
    s4: { text: 'Your sister keeps a desk at the post office.', goals: [
      talk('eleanor', 'plan', 'Decide with Eleanor how to look into it', 'I found something. It looks regional.', "Three names, one box. It's tidier than Vane ever was. We could ask in the open: put it to the market, let every town check its own books. Or you ride first and we say nothing until we can prove it. Either way I'm writing it down.", [
        { t: 'Ask in the open. It belongs to everyone.', say: "Good. I'll talk to Isaac about a notice. People will bring us things we'd never think to look for.", fx: (g) => { X(g).inquiry = 'public'; g.log('m10', 'You opened the freight question as a public inquiry.'); g.rep('community', 3, 'Open inquiry'); } },
        { t: 'Quietly first. Then we print.', say: "Then not a word until it holds. I hate it, and you're probably right.", fx: (g) => { X(g).inquiry = 'quiet'; g.log('m10', 'You chose to gather independent evidence first.'); g.rep('law', 3, 'Careful inquiry'); } }]) ] },
  },
  fx: (g) => { g.setFlag('regional_freight'); g.toast('New topic: Regional Freight. The journal now keeps a regional section.', 'quest'); },
});

/* M11 */
main({
  id: 'm11', title: 'The Road to Rivermark', giver: 'price', prereq: ['m10'], auto: true, money: 2600, reward: 'Evidence A2 and the services of Rivermark on your map',
  desc: 'A legal parcel and a packet of market records need a rider the whole river road can trust.',
  items: { qi_freight: ['Sealed Market Parcel', 'Records for Bennett Vale at the shipping office in Rivermark Landing.'] },
  stages: {
    s1: { text: 'Helen has the parcel ready at the market.', checkpoint: true, goals: [
      talk('price', 'pkg', 'Collect the parcel from Helen Price', 'You need a rider for Rivermark.', "Everything we shipped down the river road since spring, in a parcel with my seal on it. It goes to Bennett Vale in the shipping office, in his hand. Take the south road. Water your horse at Ambrose Farm, halfway. They are good people and they see every wagon that passes.", [
        { t: 'In his hand. Understood.', fx: (g) => g.setFlag('qi_freight') }, { t: 'Why me?', say: 'Because you once carried letters without asking what was in them, and it cost you. You will not do that twice.', fx: (g) => g.setFlag('qi_freight') }]) ] },
    s2: { text: 'The south road passes the orchard and then Ambrose Farm. The stagecoach stops there too.', goals: [
      goTo('ambrose', 'Stop at Ambrose Farm on the south road'),
      exam('cart', 'Help the farmer with the broken cart', 'Farmer with a Broken Cart', [20, 620], 'crate', 'Help', '"Wheel pin sheared clean off," says the man under the cart. "I have a spare pin, a mallet and a very short arm."', [{ t: 'Set the pin for him.', fx: (g) => { g.advance(15); g.rep('community', 4, 'Help on the road'); g.setFlag('m11_helped'); } }], { optional: true }) ] },
    s3: { text: 'Follow the road south to the river port.', checkpoint: true, goals: [goTo('rivermark', 'Reach Rivermark Landing')] },
    s4: { text: "The shipping office stands on Riverfront Road. Captain Hart's boats lie just across from it.", goals: [
      talk('bvale', 'deliver', 'Hand the parcel to Bennett Vale', 'A parcel from Helen Price. In your hand.', "Seal intact. Thank you, that is rarer than you would think. One moment. Yes. Here is my count for the same weeks. Mine is higher. It is always higher by one in ten. I have been waiting for someone to ask me why.", [
        { t: 'Will you stand by that count?', say: 'It is my count. I would stand by it in a flood. Take a signed copy, and take care of it.', fx: (g) => { g.setFlag('qi_freight', false); g.evidence('A2'); } },
        { t: 'Why did nobody ask before?', say: 'They asked for the summary. The summary is prepared in Slatewater. Here, take the real page.', fx: (g) => { g.setFlag('qi_freight', false); g.evidence('A2'); } }]),
      talk('hart', 'hart', 'Talk to Captain Mae Hart on the riverfront', 'Your freight arrives lighter than it left.', "It leaves my deck at full weight. I weigh it myself, because I was cheated once and did not enjoy it. A broker called Crane buys the 'handling' between my dock and the next town. What he handles, I could not tell you.", [
        { t: 'Have you met him?', say: 'He wears a better coat than anyone who has ever lifted a crate. Slatewater Junction, Depot Avenue. Mind the second page.' }, { t: 'Thank you, Captain.' }]) ] },
  },
  fx: (g) => { if (!g.s.player.discoveredPoIs.includes('rivermark')) g.s.player.discoveredPoIs.push('rivermark'); g.rep('community', 2, 'Parcel delivered'); },
});

/* M12 */
const settle = (mode: 'collective' | 'compromise' | 'corroborate', log: string) => (g: Sim) => { X(g).trade = mode; g.log('m12', log); };
main({
  id: 'm12', title: 'The Price of a Sack of Grain', giver: 'hale', prereq: ['m11'], auto: true, money: 2800, reward: 'Evidence A3',
  desc: 'Independent farmers are told the market does not want their grain. The market is told there is none.',
  items: { qi_grain: ["Jonah Hale's Wheat", 'Six honest sacks for Iris Monroe at Landing Provisions in Rivermark.'] },
  stages: {
    s1: { text: 'Jonah Hale farms the wheat field at the west end of River Road in Willow Crossing.', checkpoint: true, goals: [
      talk('hale', 'hale', 'Talk to Jonah Hale at his wheat field', 'I hear you were paid for thirty-one sacks.', "Forty left, thirty-one were paid. 'Market refused the rest,' says the letter. So I wrote to the market. The market says it never saw me. I keep my own book. You can have the page, and you can say it is mine.", [
        { t: 'Who else keeps a book?', say: 'Nora Whitfield at the farm store. Thomas Grove writes down every load he drives, bless him. And whoever buys at the river end.' }, { t: 'Would you send another load?', say: 'If you ride with it, yes. Six sacks. If six arrive, we have learned something.' }]) ] },
    s2: { text: 'Three people, three books. Ask, do not take. The sacks stand by the wheat field.', goals: [
      talk('whitfield', 'whit', "Ask Nora Whitfield for her price record", 'Would you share your price book?', "Share it? I would frame it. Look: the week the notice said nobody wanted flour, I turned four buyers away for lack of flour. Copy what you like. Leave my cousin's debts out of it.", [{ t: 'Only the prices.' }]),
      talk('grove', 'grove', 'Ask Thomas Grove for his load book', 'Jonah Hale says you write down every load.', "Every load, every rut. Thirty years. Nobody ever asked to read it! Here. The ones with a cross were met on the road by a man who re-tied the tarpaulin. I thought it was kind of him.", [{ t: 'It may have been expensive of him.', say: 'Hm. I shall write that down too.' }, { t: 'Thank you, Thomas.' }]),
      exam('sacks', "Load Jonah Hale's six sacks", 'Six Sacks of Wheat', [-583, -347], 'crate', 'Load', 'Six sacks, stitched and tagged. The tag gives the weight, the field and a name. Someone has underlined the name.', [{ t: 'Load them behind the saddle.', fx: (g) => g.setFlag('qi_grain') }]) ] },
    s3: { text: 'Iris Monroe keeps Landing Provisions on Exchange Avenue in Rivermark.', checkpoint: true, goals: [
      talk('monroe', 'deliver', 'Deliver the wheat to Iris Monroe', 'Six sacks from Jonah Hale. Count them.', "Four, five, six. Six! Do you know I was told Willow had blight? In writing? I have been buying flour from a broker at two cents over. Here is my book, the page and the letter both. I would like that letter answered.", [{ t: 'It will be.', fx: (g) => { g.setFlag('qi_grain', false); g.rep('community', 3, 'Honest delivery'); } }]) ] },
    s4: { text: 'Word is out that the farm wheat arrived. Buyers and growers are arguing at the River Exchange.', goals: [
      exam('exchange', 'Settle the argument at the River Exchange', 'Argument at the Exchange', [-122, 1154.4], 'none', 'Listen', '"If I pay the farm price I am ruined by Friday," says a buyer. "If you pay the broker price I was ruined in April," says a grower. Then both of them look at you, because you are the one who arrived with six sacks and a book.', [
        { t: 'Sell together. One price, one list, every small farm on it.', say: 'There is a silence, then a pencil. "Who holds the list?" "We do," says three people at once. It is loud, and it is a beginning.', fx: settle('collective', 'You backed the small producers selling collectively.') },
        { t: 'Meet in the middle, today, and shake on it.', say: 'They split the difference to the half cent. Nobody is happy, which Helen Price would call a fair price.', fx: settle('compromise', 'You brokered an immediate compromise at the Exchange.') },
        { t: 'Do not agree to anything yet. Check one more book first.', say: '"More paper?" says the buyer. "Better paper," says the grower. Captain Hart, listening from the rail, says her cargo book is open.', fx: settle('corroborate', 'You asked both sides to wait for more corroboration.') }], { y: 1.2 }) ], next: (g) => (X(g).trade === 'corroborate' ? 's5' : 's6') },
    s5: { text: "Captain Hart's cargo book would settle whose numbers are right.", goals: [
      talk('hart', 'book', "Check Captain Hart's cargo book", 'They say your book is open.', "It is open because I am standing on it. There. Same weeks, same farms, full weight. Tell them the river agrees with the farmers. The river usually does.", [{ t: 'That settles it.', fx: (g) => g.rep('law', 2, 'Corroborated record') }]) ] },
    s6: { text: 'Helen Price will want all three records together.', goals: [
      talk('price', 'report', 'Bring the records to Helen Price', 'Three books. They agree with each other.', (g) => ({ collective: 'They are selling together? On one list? I have been trying to get those farms into one room for six years. ', compromise: 'A handshake at the Exchange. Good. It will hold until somebody has a bad week. ', corroborate: "You made them wait for the captain's book. That was the hard thing to ask, and it was right. " }[X(g).trade || 'compromise'] ?? '') + 'Now nobody can call it one farmer with a grudge.', [{ t: 'File it with the rest.', fx: (g) => { g.evidence('A3'); if (X(g).trade === 'collective' || g.s.reputation.community >= 25) { g.setFlag('fair_trade'); g.toast('Fair trade: provisions cost 5% less in the seven towns.', 'info'); } } }]) ] },
  },
  fx: (g) => g.rep('community', X(g).trade === 'collective' ? 5 : 2, 'Fair grain'),
});

/* M13 */
main({
  id: 'm13', title: 'The Timber Road', giver: 'ash', prereq: ['m12'], auto: true, money: 3500, reward: 'Evidence A4',
  desc: 'Boards leave Juniper Reach at twelve feet and arrive at nine. A route messenger up there has seen how, and has a family to think of.',
  stages: {
    s1: { text: 'Take the high road north past Tanner Ranch and Pineglass Ridge.', checkpoint: true, goals: [goTo('juniper', 'Reach Juniper Reach')] },
    s2: { text: 'Ask the people travelers talk to: the innkeeper and the guide.', goals: [
      talk('awren', 'inn', 'Ask Alice Wren about the timber freight', 'Who up here would know the freight?', "I will not tell you who sleeps here or what they say. But I can tell you who never sleeps: whoever carries the route book. Buy a man like that a quiet hour, not a drink.", [{ t: 'Fair enough.' }, { t: 'Is somebody frightened?', say: 'Careful is the word he would use. He has two girls. So use his word.' }]),
      talk('north', 'guide', 'Ask Delia North about the route', 'Which way does the timber go down?', "Public road, same as you came. From the yard, down Timber Street, past Three Pines. It is all in the open, that is the clever part. Two men have been sitting by that road since Tuesday, though, and they are not loggers. Boots are too clean.", [{ t: 'I will keep my distance.' }, { t: 'What do they want?', say: 'To be seen, I think. By somebody in particular.' }]) ] },
    s3: { text: 'The yard stands at the end of Ridge Road, by Timber Street. The route is public and marked.', goals: [
      exam('marker', 'Read the route board at the timber yard', 'Timber Route Board', [107.4, -1147], 'paper', 'Read', '"Reach Yard to Slatewater, by Three Pines and the East Range. Tags to be checked at each stop." Somebody has pencilled a tick beside every stop except the last.', [{ t: 'Note the stops.' }], { y: 1.2 }),
      talk('fox', 'fox', 'Ask Gideon Fox about the tags', 'What happens to a tag after it leaves?', "It is meant to come home. Yard, road, junction, buyer, and back in my box. Eleven never did. All eleven went through the same broker. I wrote to him. He wrote back that I was mistaken about my own handwriting.", [{ t: 'Would you say so again?', say: 'To anyone who asks civilly. And louder to anyone who does not.' }, { t: 'Who logs the road?', say: 'Malcolm Ash, at the mail stop. Go easy.' }]) ] },
    s4: { text: 'Malcolm Ash keeps the route book at the Juniper Mail Stop. What happens with his name is up to him.', checkpoint: true, goals: [
      talk('ash', 'ash', 'Speak with Malcolm Ash', 'Nobody sent me. I only want to ask.', "Then you are the first. I log every message and every load on that road. The book says one thing, and the junction's sheets say another, and last week two men asked me whether my daughters like the snow. I will not be brave with other people's children.", [
        { t: 'Then the record speaks, and your name stays out of it.', say: 'You can do that? Copy the pages for the timber loads. Leave the inside cover. That is where I sign.', fx: (g) => { X(g).witness = 'anonymous'; g.log('m13', "You carry the route record without Malcolm Ash's name."); g.rep('community', 4, 'Privacy respected'); } },
        { t: 'Would you ever say it in public? It is entirely your choice.', say: (g) => (g.s.reputation.community >= 20 ? 'I talked it over with Ellen before you came, if you want the truth. She says the girls should see their father say it out loud. So yes. With my name, and with you standing there.' : 'No. Not now, perhaps not ever. But you asked and you did not push, so copy the pages. Without my name.'), fx: (g) => { const yes = g.s.reputation.community >= 20; X(g).witness = yes ? 'public' : 'anonymous'; g.log('m13', yes ? 'Malcolm Ash chose to give his testimony publicly.' : 'Malcolm Ash declined to speak publicly, and that was respected.'); } }]) ] },
    s5: { text: 'Copy what Malcolm allowed, nothing more. If you like, deal with the men by the road and take the medicine to Three Pines.', enter: (g) => g.setFlag('m13_watch'), goals: [
      exam('book', 'Copy the permitted pages of the route book', 'Route Book', inside('jr_post', 1.6, -1), 'book', 'Copy', 'Neat pencil columns. You copy the timber loads and stop where Malcolm said to stop. The loads leave tagged "Reach Yard." At the last stop the same loads are entered as "sundry lumber," under a new name, with a new fee.', [{ t: 'Close the book.', fx: (g) => g.evidence('A4') }], { y: 1.2 }),
      exam('med', 'Pick up the medicine for Three Pines Camp', 'Medicine Box', inside('jr_clinic', 3, 2), 'crate', 'Take', '"For the camp at Three Pines," says the label. "Whoever is going that way. Thank you. S. Linden."', [{ t: 'Take it along.', fx: (g) => g.setFlag('qi_ridgebox') }], { optional: true }),
      event('watch', 'enc:m13_watchers', 'Deal with the men watching the road, by talking or otherwise', { enc: 'm13_watchers' }, { optional: true }) ] },
    s6: { text: 'Tell Malcolm that the pages are safe. Three Pines is on the way east if you still carry the medicine.', goals: [
      talk('ash', 'close', 'Tell Malcolm Ash the copy is made', 'It is done. Only what you marked.', (g) => (g.s.encounters['m13_watchers']?.status === 'cleared' ? 'And those two by the road are gone. Ellen noticed before I did. She is baking. You should leave before you are made to eat it. Or after.' : 'Thank you. Those two are still by the road. They can sit there. The book has already left.'), [{ t: 'Look after them, Malcolm.' }]) ] },
  },
  fx: (g) => { g.setFlag('m13_watch', false); g.rep('community', 2, 'The Reach'); },
});
node('m13_parley', 'Man by the Road', "Nice day for a ride back the way you came. Mr. Crane likes to know who takes an interest in lumber.", [
  { t: 'It is a public road. Who pays you to sit on it?', to: 'm13_parley2' },
  { t: 'Constable Brandt would like your names. So would I.', need: (g) => (g.s.reputation.law >= 10 ? undefined : 'Requires law trust 10.'), fx: (g) => { g.log('m13', 'The watchers left at the mention of the law.'); g.clearEncounter('m13_watchers', true); } },
  { t: 'Out of my way.', fx: (g) => g.provoke('m13_watchers') }, { t: 'Just passing through.' }]);
node('m13_parley2', 'Man by the Road', 'Nobody told us it was about somebody\'s kids. He said "discourage a clerk." I have kids. This is a stupid job.', [{ t: 'Then resign from it.', fx: (g) => { g.log('m13', 'You talked the watchers into leaving.'); g.rep('community', 2, 'Talked it down'); g.clearEncounter('m13_watchers', true); } }, { t: 'I will leave you to think.' }]);

/* M14 */
main({
  id: 'm14', title: 'A Town Between Tracks', giver: 'cbennett', prereq: ['m13'], auto: true, money: 3500, reward: 'Evidence A5 and half fares on the stage line',
  desc: 'Every road in the inquiry ends in Slatewater Junction, where the trains are on time and the paperwork is not.',
  stages: {
    s1: { text: 'The junction lies southeast, where the rails meet the stage lines.', checkpoint: true, goals: [goTo('slatewater', 'Reach Slatewater Junction')] },
    s2: { text: 'Walk the town before you ask about it: the depot, the freight warehouse and Slate Row.', goals: [
      exam('timetable', 'Read the timetable in the depot', 'Depot Timetable', inside('sj_depot', -1, -3.9), 'paper', 'Read', 'Every train is ruled in ink. The freight cars are ruled in pencil. "10:40 freight, contents as amended." Amended is underlined.', [{ t: 'Note the 10:40.' }], { y: 1.6 }),
      exam('freight', 'Read the freight notice at the warehouse', 'Freight Notice', [821, 744.4], 'paper', 'Read', '"All goods in transit are re-entered by the undersigned as agent for the owner. A. Crane." Below, smaller: "Owners who object may apply in person, Tuesdays, between two and a quarter past."', [{ t: 'Copy it down.' }], { y: 1.4 }),
      exam('rent', 'Read the rent notice on Slate Row', 'Rent Notice', [874, 641.4], 'paper', 'Read', 'Eleven houses, one landlord. "Tenants employed at the station or the telegraph office are reminded that courtesy is a condition of tenancy. A. Crane."', [{ t: 'So that is how.' }], { y: 1.4 }) ] },
    s3: { text: 'Clara Bennett runs the depot. Lydia Ross works the telegraph. They do not agree about what to do.', checkpoint: true, goals: [
      talk('cbennett', 'clara', 'Speak to stationmaster Clara Bennett', 'The 10:40 leaves on time. Its papers do not.', "You read timetables. Good. The cars leave as loaded. An hour later a corrected sheet arrives and I am instructed to file it. I file it. I also keep the one it replaced. Regulations do not say I must burn things.", [{ t: 'Would you release the old sheets?', say: 'To someone with a proper request, yes. Lydia would say throw them from the roof. We have discussed it.' }]),
      talk('lross', 'lydia', 'Speak to Lydia Ross at the telegraph office', 'You send the corrections. Do you read them?', "I send every one. He stands there and dictates, and I can hear eleven people's rent in it, and one of them is my mother's. Clara wants a form. I want a brick through a window. What I will do is give you the message log. I decided that this morning, not because you came.", [
        { t: 'Thank you. It stays your decision to the end.', say: 'Then write that down as well. That I decided.', fx: (g) => { g.rep('community', 3, 'Her own decision'); g.setFlag('lydia_trust'); } }, { t: 'What about the rent?', say: 'Constance Yee says there is a room above the store. I have started moving the plates.' }]) ] },
    s4: { text: 'The old sheets can be asked for openly, over the depot counter, or through the independent auditor.', goals: [
      talk('hartley', 'audit', 'Coordinate the request with auditor Silas Hartley', 'Would you put your name to a request?', "I would put my fee to it. An auditor's request is dull, slow and very hard to refuse. We shall ask for everything, so that nobody knows which page we wanted.", [{ t: 'Dull suits me. Send it.', fx: (g) => { X(g).station = 'audit'; g.log('m14', 'The station records were requested through the auditor.'); g.rep('law', 4, 'Audit'); } }]),
      talk('cbennett', 'open', 'Or ask Clara Bennett openly, at the counter', 'I am asking for the old sheets. Out loud.', "Out loud. In my depot. With the 10:40 passengers listening. Very well: the request is lawful, and the sheets are public. There. Half the platform is now reading over your shoulder.", [{ t: 'Let them read.', fx: (g) => { X(g).station = 'open'; g.log('m14', 'You asked for the station records openly.'); g.rep('community', 4, 'Asked in the open'); } }]) ], any: true },
    s5: { text: 'The original freight sheets are waiting at the records office on Exchange Street.', goals: [
      exam('sheets', 'Collect the original freight sheets', 'Original Freight Sheets', inside('sj_records', 3.6, 1.6), 'book', 'Take a copy', "Two sheets for every car: one written before it left, one written after. You lay Lydia's message log beside them. The changes follow each message within the hour, and every message has the same account number.", [{ t: 'Keep the copies.', fx: (g) => g.evidence('A5') }], { y: 0.95 }) ] },
    s6: { text: 'The account belongs to a warehouse on Depot Avenue.', goals: [
      talk('acrane', 'meet', 'Look Arthur Crane in the eye', 'Mr. Crane. I carried a parcel past your door.', "The courier! I have read about you. Do you know what I admire? Seals. You never opened a single one. Everything I do is signed by the very people who complain of it. If they did not read it, that is a sad thing, and not a crime. Will there be anything else?", [
        { t: 'Yes. The first page and the second page do not match.', say: 'How closely you read, for a man who delivers. Do be careful. People who read closely tend to need good eyes and good friends.', fx: (g) => g.rep('company', -5, 'Crane noticed you') }, { t: 'Not today.', say: 'Then have a punctual afternoon.' }]) ] },
  },
  fx: (g) => { g.setFlag('rail_pass'); g.toast('Clara Bennett arranged half fares for you on the stage line.', 'info'); },
});

/* M15 */
const share = (mode: 'all' | 'withheld', log: string) => (g: Sim) => { X(g).sharing = mode; g.log('m15', log); g.evidence('A6'); };
main({
  id: 'm15', title: 'Names Worth Keeping', giver: 'amos', prereq: ['m14'], auto: true, money: 2400, reward: 'Evidence A6',
  desc: 'Paper shows what happened to the freight. People know what it did. Whether they say so is for them to decide.',
  stages: {
    s1: { text: 'Amos Freeman and Lottie Hayes can both tell you how people at Mercy feel about being written down again. Ask either of them.', checkpoint: true, any: true, goals: [
      talk('amos', 'amos', 'Ask Amos Freeman how to ask', 'I need statements. I do not want to take them.', "We got people home. That's not a small thing. But a man's freedom ought to survive beyond the next signature on a piece of paper. So here is how we do it: every page says who may read it, and any page can be taken back.", [
        { t: 'What do you need?', say: 'Someone to bring in the people from Copper Bend. Vivian Locke for the miners. Grace Avery will keep the pages. Then we sit down, all of us.' }, { t: 'Let them decide how their stories are told.', say: 'I was hoping you would say it before I did. See Vivian Locke and Grace Avery.', fx: (g) => g.rep('community', 3, 'Their own words') }]),
      talk('lottie', 'lottie', 'Or ask Lottie Hayes how to ask', 'Would people speak about the freight?', "Some will. I said my piece once and I meant it as once. You will not ask me again, and you will not ask the ones who told you no before. The rest, ask properly: Vivian Locke, Grace Avery, then the hall.", [{ t: 'You have my word.', fx: (g) => g.rep('community', 3, 'Kept a promise') }]) ] },
    s2: { text: 'Two viewpoints that owe each other nothing: the miners of Copper Bend and the record keeper of Mercy.', goals: [
      talk('locke', 'locke', 'Hear Vivian Locke at the cooperative', 'Did the freight terms reach the mine?', "They reached the supper table. Timber props came short, so the drift was propped short, so we stopped the shift ourselves and lost two weeks' pay. I will say that with my name on it. Four others will say it without theirs.", [{ t: 'Both kinds count.' }]),
      talk('avery', 'avery', 'Hear Grace Avery at Mercy Station', 'How do you keep pages safe?', "Three copies, three roofs, and a list of who may open each. People here were ledgers once, Mr. Reed. I teach them to write so that the next book about them is in their own hand. I will tell you what I saw: the flour that came short in March, and who went without.", [{ t: 'Then it goes in, in your words.' }]) ] },
    s3: { text: 'Everyone is gathering in the Common Hall at Mercy Station.', checkpoint: true, goals: [
      exam('meeting', 'Sit in on the community meeting', 'Community Meeting', inside('ms_hall', 0, 1.8), 'none', 'Take a seat', 'It takes two hours. People agree, disagree, laugh once, and stop for tea. Nobody says "the victims." At the end Grace Avery lays the pages on the table in two piles. "These may travel," she says. "These may not. Not yet, or not ever."', [{ t: 'Help make the safe copies.', fx: (g) => g.advance(120) }], { y: 1 }) ] },
    s4: { text: 'Two piles of pages on the long table.', goals: [
      exam('copies', 'Decide which permitted pages travel with you', 'Two Piles of Pages', inside('ms_hall', -2.6, 0), 'paper', 'Decide', 'The first pile is signed and may be read by anyone. Between the two lies a third, thin stack: signed, with the names folded under. "Those people said it is up to you," says Grace, "and that they would rather you were careful than quick."', [
        { t: 'Take every page that may travel, names showing where they allowed it.', fx: share('all', 'You carry all consented statements, named where people allowed it.') },
        { t: 'Take the pages, but keep the folded names folded.', fx: share('withheld', 'You carry the statements with the doubtful names withheld.') }], { y: 0.95 }) ] },
  },
  fx: (g) => { g.setFlag('mercy_meetings'); g.rep('community', 4, 'Names worth keeping'); },
});

/* M16 */
main({
  id: 'm16', title: 'The Ledger and the Lantern', giver: 'cfinch', prereq: ['m15'], auto: true, money: 4200, reward: 'The Freight Dossier, A7',
  desc: 'Six records from six places. Before anyone else sees them they have to be laid side by side and made to agree.',
  items: { qi_survey: ['Old Survey Sheet', "Caleb Finch's authorized copy of the company boundary survey."] },
  stages: {
    s1: { text: "Caleb Finch, who carried the chain for the old survey, waits near the south end of Copper Avenue.", checkpoint: true, goals: [
      talk('cfinch', 'finch', "Get Caleb Finch's authorized survey copy", 'Vivian Locke says you kept some paper.', "I kept my own copies. It is allowed. I checked, and then I had someone else check. The company's warehouses were never sold, you see. They were re-lettered. Same corners, same stones. The new owner's name is on the back of this sheet. I would like it to leave my house, please.", [{ t: 'It leaves with me.', fx: (g) => g.setFlag('qi_survey') }]) ] },
    s2: { text: 'The County Records Office stands on Courthouse Lane in Last Ember. Compare the records two by two.', checkpoint: true, goals: [
      exam('c1', 'Compare the trade notice with the cargo record', 'Notice and Cargo Record', inside('le_records', 1.6, -1.6), 'paper', 'Compare', 'A1 beside A2. The notice says a tenth was "refused at the dock." Bennett Vale\'s count says the dock never refused a thing. Which line gives it away?', [
        { t: 'The date. The notice was printed before the boats arrived.', say: 'Exactly so. You cannot refuse a cargo that has not come in yet.' }, { t: 'The signature.', say: 'The signatures are real. That is what makes it clever. Look at when, not who.', stay: true }], { y: 0.95 }),
      exam('c2', 'Compare the farm books with the route record', 'Farm Books and Route Record', inside('le_records', -3.2, 2), 'book', 'Compare', 'A3 beside A4. Wheat from the south, timber from the north. They never share a road until the last stop. What do they share?', [
        { t: 'The new name each load is given at Slatewater.', say: 'The same three names, taken in turns, one for each month.' }, { t: 'The driver.', say: 'Different drivers, and honest ones. Look at where the names change.', stay: true }], { y: 0.95 }),
      exam('c3', 'Compare the station sheets with the statements', 'Station Sheets and Statements', inside('le_records', 3.4, 1.8), 'paper', 'Compare', "A5 beside A6. One is in tenths and hours, the other is in suppers and shifts. Caleb Finch's old survey lies underneath. What ties them together?", [
        { t: "The warehouse. It stands on the company's old corner, under a new name.", say: 'And there it is. The Gray Lantern sold its walls to a friend, and the friend kept the habit.', fx: (g) => g.setFlag('qi_survey', false) }, { t: 'The weather in March.', say: 'It was a wet March. It was not that wet. Look at the survey.', stay: true }], { y: 0.95 }) ],
      done: (g) => g.evidence('A7') },
    s3: { text: 'The dossier needs a second pair of eyes that owes you nothing: Silas Hartley in Slatewater, or Eleanor and her editor right here.', any: true, goals: [
      talk('hartley', 'verify', 'Have Silas Hartley verify the dossier', 'Add this up for me. Then try to break it.', "I have tried for an hour. I dislike two of your adjectives and none of your numbers. I will sign it. I charge the same for good news.", [{ t: 'Worth every cent.', fx: (g) => { g.setFlag('audited'); g.rep('law', 3, 'Independent audit'); } }]),
      talk('rowan', 'verify2', 'Or have Isaac Rowan check it line by line', 'Read it as if you wanted to refuse it.', "I read everything that way. It is how I still have a press. Page four needs a date. The rest stands, and nobody is named who did not agree to be. That is the part I read twice.", [{ t: 'Then it is ready.', fx: (g) => g.rep('community', 3, 'Checked in the open') }]) ] },
    s4: { text: 'Decide who carries it forward: the sheriff, formally, or the towns themselves, with Helen Price as chair.', any: true, checkpoint: true, goals: [
      talk('nora', 'formal', 'Ask Sheriff Flint for a formal review', 'I have a file I would like you to be difficult about.', (g) => (g.s.campaign.lawSupport ? 'Last time you brought me one of those I did not sleep for a week. ' : "You didn't come to me the last time. I noticed. ") + "Audited, dated, sourced. Fine. Formal review, county seal, and it goes where the evidence goes, even if that is somewhere with a nice carpet.", [{ t: 'That is all I ask.', fx: (g) => { X(g).review = 'sheriff'; g.log('m16', 'Sheriff Flint opened a formal review.'); g.rep('law', 6, 'Formal review'); } }]),
      talk('price', 'civic', 'Or ask Helen Price for the support of the towns', 'Will the towns stand behind this?', "Seven towns, seven opinions, one vote each. I have already asked four of them. You are not the only one who rides. Yes, courier. They will stand behind it, and they will expect to be in the room.", [{ t: 'They will be.', fx: (g) => { X(g).review = 'civic'; g.log('m16', 'The towns agreed to stand behind the dossier.'); g.rep('community', 6, 'Civic support'); } }]) ] },
  },
});

/* M17 */
main({
  id: 'm17', title: 'The Weight of a Promise', giver: 'shaw', prereq: ['m16'], auto: true, money: 4500, reward: 'The alliance of the seven towns',
  desc: 'The people who are willing to speak have to reach Slatewater Junction rested, together and unafraid.',
  stages: {
    s1: { text: "Beatrice Shaw's boarding house on Market Street is where nobody asks questions.", checkpoint: true, goals: [
      talk('shaw', 'plan', 'Arrange a safe meeting with Beatrice Shaw', 'I need a house where people can wait safely.', "You are standing in it. Six beds, a back stair and a very dull guest ledger. They leave on the morning wagon. How they travel is the question. I would want to know who rides beside them.", [
        { t: 'The law. Openly, with badges.', say: "Then talk to Sheriff Flint, and tell her deputies to wipe their feet.", fx: (g) => { X(g).escort = 'law'; g.log('m17', 'The witnesses travel with a law escort.'); } },
        { t: 'Neighbors. A dozen ordinary people on the same road.', say: 'I like that. Nobody notices a market crowd. Ben Cole has the horses, and Ruth Carter knows everyone.', fx: (g) => { X(g).escort = 'community'; g.log('m17', 'The witnesses travel among neighbors.'); } },
        { t: 'Nobody. We change the route and tell no one.', say: 'Then somebody had better ride it first and look at it. I will keep the kettle on.', fx: (g) => { X(g).escort = 'route'; g.log('m17', 'The witnesses travel by an alternate route.'); } }]) ], next: (g) => ({ law: 'law', community: 'folk', route: 'route' }[X(g).escort || 'route'] ?? 'route') },
    law: { text: 'Ask for deputies, and make sure the road is posted.', next: 'depart', goals: [
      talk('nora', 'escort', 'Ask Sheriff Flint for an escort', 'Six people, one wagon, one long road.', "Two deputies in front, one behind, and I send word ahead to Constable Brandt. Nobody hides. If someone wants to stop that wagon, they can do it in front of a badge and explain it to me.", [{ t: 'Thank you, Sheriff.', fx: (g) => g.rep('law', 3, 'Escort') }]),
      exam('post', 'Post the travel order at the stage office', 'Travel Order', inside('le_depot', -1, -3.9), 'paper', 'Post', 'You pin the order beside the timetable: "Under escort of the county. Not to be delayed." The clerk reads it twice and straightens it.', [{ t: 'Good.' }], { y: 1.5 }) ] },
    folk: { text: 'Horses from Ben Cole, company from Ruth Carter.', next: 'depart', goals: [
      talk('ben', 'horses', 'Ask Ben Cole to lend his horses', 'I need every quiet horse you have.', "Quiet ones? That's four and a mule. Take them. My father's saddle goes on the grey, that one's never thrown anybody.", [{ t: 'They will come back.', fx: (g) => g.rep('community', 2, 'Lent horses') }]),
      talk('ruth', 'company', 'Ask Ruth Carter to gather company', 'Who would ride with six nervous people?', "Who wouldn't? Esther is already packing. I'll bring the bag with the bandages, in the hope of carrying it there and back for nothing.", [{ t: 'That is the best kind of trip.', fx: (g) => g.rep('community', 2, 'Company') }]) ] },
    route: { text: 'The usual road runs by Halfway Inn. Look over the quiet one instead: the orchard road, then the freight corridor.', next: 'depart', goals: [
      exam('scout1', 'Check the ford at the orchard road', 'Orchard Road Bend', [10, 470], 'track', 'Look over', 'Dry, firm, and no view of it from any house. Fresh hoofprints, but only of cows.', [{ t: 'It will do.' }]),
      exam('scout2', 'Check the freight corridor by Larkspur Farm', 'Freight Corridor', [286, 1118], 'track', 'Look over', 'Wide enough for a wagon to turn. The Winslows wave from the yard. They will not remember having seen anyone.', [{ t: 'It will do.' }]) ] },
    depart: { text: 'The wagon stands at the stage office on Station Road.', checkpoint: true, enter: (g) => g.setFlag('m17_wagon'), goals: [
      exam('wagon', 'See the witnesses onto the wagon', 'Waiting Wagon', [86.4, -5], 'none', 'Help them aboard', 'Six people, two trunks and a birdcage. One of them asks if there is still time to change her mind. "Always," you say. She thinks about it, and climbs up.', [{ t: 'Drive on. I will ride ahead.', fx: (g) => { g.setFlag('m17_wagon', false); g.setFlag('m17_wagon2'); g.advance(30); } }], { y: 1 }) ] },
    half: { text: 'Ride ahead of the wagon and meet it at Dry Creek, where it stops for water. If you are delayed, it waits.', checkpoint: true, goals: [
      goTo('drycreek', 'Ride ahead to Dry Creek Homestead'),
      exam('water', 'Water the team and check on everyone', 'The Wagon at Dry Creek', [962, 116], 'none', 'Check on them', 'All six are here. The birdcage has fallen in love with the Tuttles\' hen. Nobody has followed you, and somebody has started to sing, badly.', [{ t: 'Last stretch.', fx: (g) => { g.setFlag('m17_wagon2', false); g.setFlag('m17_wagon3'); g.advance(20); } }], { y: 1 }) ] },
    arrive: { text: 'Peter Ward has rooms ready at the Grand Junction Hotel.', goals: [
      talk('pward', 'safe', 'Make sure everyone has arrived with Peter Ward', 'Six guests, one birdcage.', "All six are upstairs, sir, on the quiet side, under the name of Smith. We have never had so many Smiths. Miss Ross sent flowers. Mr. Crane sent a card, which I have unfortunately mislaid.", [{ t: 'You are a good man, Mr. Ward.' }]) ],
      done: (g) => { g.setFlag('m17_wagon3', false); X(g).alliance = true; } },
  },
  fx: (g) => { g.rep('community', 4, 'Promise kept'); g.rep('law', 2, 'Safe passage'); },
});

/* M18: a structured hearing. Three claims, each answered by the right record. */
const claim = (n: number, text: string, picks: [string, boolean, string][], next: string) => {
  node('m18_c' + n, 'acrane', text, picks.map(([t, ok, say], i) => { node(`m18_c${n}_${i}`, ok ? 'hartley' : 'acrane', say, [{ t: 'Go on.', to: next }]); return { t, to: `m18_c${n}_${i}`, fx: (g: Sim) => { g.setFlag('m18_p' + n, ok); } }; }));
};
claim(1, '"A tenth was refused at the dock. It is regrettable, and it is in writing. Shall we hear from anyone who was actually on the dock?"', [
  ['Lay down the cargo record from Rivermark (A2).', true, "Bennett Vale's own count, dated and signed. Nothing was refused. Mr. Crane, your notice was printed two days before the boats came in."],
  ['Lay down the farm and market books (A3).', false, 'Farm books! Charming. But the farms were not on the dock, were they? Shall we move on.'],
  ['Lay down the statements (A6).', false, 'Very moving. And none of these people was on the dock. Shall we move on.']], 'm18_c2');
claim(2, '"If goods are re-entered under other names, that is a matter for those companies. I cannot answer for strangers."', [
  ['Lay down the disputed notice (A1).', false, 'A notice with three company names on it. Precisely my point: three companies. None of them mine.'],
  ['Lay down the route record and the station sheets (A4, A5).', true, "Three names in turn, one account number behind all of them. It is Mr. Crane's. I have checked it, and then I checked it again because I enjoyed it."],
  ['Ask who the strangers are.', false, 'I should be delighted to find out. Do write to them. Shall we move on.']], 'm18_c3');
claim(3, '"Then it is an irregularity in ink. No one was harmed. Name me one person who was harmed!"', [
  ['Name a witness who asked not to be named.', false, 'There is a murmur, and somebody at the back gets up and leaves. You have the fact, and it has cost you the room.'],
  ['Read the statements, exactly as far as each person allowed (A6).', true, 'You read of short timber, short flour and a shift stopped by the miners themselves. Where a name is folded, you say so and stop. Nobody coughs. Nobody asks for the names.'],
  ['Show the rent notice from Slate Row.', false, 'A landlord may ask for courtesy, I think. Even in this town. Is that all?']], 'm18_end');
const strength = (g: Sim) => [1, 2, 3].filter((n) => g.flag('m18_p' + n)).length;
const close = (o: 'formalInquiry' | 'publicExposure' | 'negotiatedAccord' | 'incompleteAccountability', log: string) => (g: Sim) => { X(g).outcome = o; g.log('m18', log); g.emit('custom:m18_done'); };
node('m18_end', 'hartley', (g) => ['The papers are on the table, and very little has been said about the right ones. We can ask for more time, or let the record stand as it is.', 'One point has been made. It is a good point. One is not many.', 'Two of three. That is a case, if a narrow one. What do you want done with it?', 'I have audited for twenty-six years and I have never seen a column close like that. What do you want done with it?'][strength(g)]!, [
  { t: 'Put it before the court. All of it, on the record.', need: (g) => (strength(g) >= 2 && (X(g).review === 'sheriff' || g.flag('audited')) ? undefined : strength(g) < 2 ? 'Requires two answered claims.' : 'Requires a formal review or an audited dossier.'), fx: close('formalInquiry', 'The dossier went to a formal inquiry.') },
  { t: 'Read it out on Depot Avenue, with the towns listening.', need: (g) => (strength(g) >= 2 && (X(g).review === 'civic' || X(g).inquiry === 'public') ? undefined : strength(g) < 2 ? 'Requires two answered claims.' : 'Requires the support of the towns or an open inquiry.'), fx: close('publicExposure', 'The dossier was read out in public.') },
  { t: 'Offer terms: open books, repaid tenths, and the towns at the table.', need: (g) => (strength(g) >= 2 ? undefined : 'Requires two answered claims.'), fx: close('negotiatedAccord', 'Crane signed an accord with open books.') },
  { t: 'Ask for the evening, and go through the papers again.', if: (g) => strength(g) < 3, fx: (g) => { for (const n of [1, 2, 3]) g.setFlag('m18_p' + n, false); g.advance(60); } },
  { t: 'Let the record stand as it is.', if: (g) => strength(g) < 3, fx: close('incompleteAccountability', 'The hearing ended with the record incomplete.') }]);
main({
  id: 'm18', title: 'The Junction Reckoning', giver: 'hartley', prereq: ['m17'], auto: true, money: 7000, reward: 'The outcome of the inquiry',
  desc: 'Seven towns, one dossier and a man who has never lost an argument about paper.',
  stages: {
    s1: { text: 'The hearing is held at the Junction Records Office on Exchange Street.', checkpoint: true, goals: [
      talk('hartley', 'open', 'Present the dossier to Silas Hartley', 'The dossier. All seven parts.', "Received, numbered, and I have hidden a copy in the most boring cabinet in the county. Before he comes in: some of these people allowed their words and not their names. How shall I run the room?", [
        { t: 'Names stay folded unless the person stands up and says otherwise.', say: "Then that is the first rule, and I shall read it aloud.", fx: (g) => { g.log('m18', 'You protected the privacy of the witnesses at the hearing.'); g.rep('community', 4, 'Privacy at the hearing'); } },
        { t: 'By the book. Whatever they signed, exactly that.', say: 'I have waited years for somebody to say "by the book" and mean it kindly.', fx: (g) => { g.log('m18', 'The hearing followed the signed permissions to the letter.'); g.rep('law', 4, 'By the book'); } }]) ] },
    s2: { text: 'Arthur Crane is in the records office. Answer his claims with the record that fits, not the loudest one. You can always ask for more time.', checkpoint: true, goals: [
      event('hearing', 'custom:m18_done', "Answer Arthur Crane's claims at the hearing", { npc: 'acrane' }, { done: (g) => X(g).outcome !== '' }) ] },
    s3: { text: 'Lydia Ross is waiting outside the hearing, and so is most of the town.', goals: [
      talk('lross', 'after', 'Tell Lydia Ross how it ended', 'It is over. Do you want to hear it?', (g) => ({ formalInquiry: 'I already know. I sent the summons myself. My hand did not shake once.', publicExposure: 'Hear it? They could hear it in the next county. My mother opened a window.', negotiatedAccord: 'He signed? With the towns in the room? I will believe it when the first tenth comes back. But I will keep the wire open for it.', incompleteAccountability: 'So he walks home to his supper. Well. He walks home with everyone looking at him. That is not nothing, Elias.' }[X(g).outcome || 'incompleteAccountability'] ?? ''), [{ t: 'You decided it first, that morning.' }]) ] },
  },
  fx: (g) => { g.rep('community', X(g).outcome === 'incompleteAccountability' ? 2 : 8, 'The reckoning'); },
});
/** The hearing opens as an ordinary topic, so leaving the room simply pauses it. */
export const HEARING = { npc: 'acrane', t: 'The hearing is open, Mr. Crane.', if: (g: Sim) => g.stage('m18', 's2'), to: 'm18_c1', main: true };

/* M19 */
const back = (k: 'markets' | 'records' | 'roads', log: string) => (g: Sim) => { X(g).support = k; g.setFlag('support_' + k); g.log('m19', log); };
const farewell = (npc: string, key: string, name: string, text: Ans['say'] & string): ReturnType<typeof talk> => talk(npc, key, `Say a proper goodbye to ${name}`, 'I came to say thank you.', text, [{ t: 'Until next time.', fx: (g) => g.rep('community', 1, 'Farewell') }], { optional: true });
main({
  id: 'm19', title: 'A Frontier of Our Own', giver: 'price', prereq: ['m18'], auto: true, money: 10000, reward: 'The end of the Frontier Accord',
  desc: 'The papers have done what papers can do. The rest is for the people who have to live here.',
  stages: {
    s1: { text: 'Eleanor is setting the last page. Read it before anyone else does.', checkpoint: true, goals: [
      talk('eleanor', 'review', 'Go over the outcome with Eleanor', 'Read me the last page.', (g) => ({ formalInquiry: '"The court has the dossier, and the court has a clock on it." It isn\'t a trumpet, Elias. It\'s a hinge.', publicExposure: '"On Depot Avenue it was read aloud, and nobody left." I didn\'t have to improve a single word.', negotiatedAccord: '"The books are open on Mondays." It\'s the dullest victory I ever wrote. I love it.', incompleteAccountability: '"The record is incomplete." I wanted to write something braver. You\'d have crossed it out.' }[X(g).outcome || 'incompleteAccountability'] ?? '') + ' People are coming in from all seven towns. They want to know what happens to the records, and what we do first.', [{ t: 'So do I.' }]) ] },
    s2: { text: 'Decide what the towns take on first, and who keeps the records. If you like, say goodbye to the people who helped.', goals: [
      talk('price', 'support', 'Decide with Helen Price what the towns support first', 'What do we do first?', "One thing first. Not three. I have run a market, I know what happens when you do three.", [
        { t: 'Markets. A shared list and a common stall in every town.', say: 'A stall in every town. I shall need more pencils.', fx: back('markets', 'The towns will support shared markets first.') },
        { t: 'Records. A public reading desk, open to everyone.', say: 'So that the next Mr. Crane has readers. Good.', fx: back('records', 'The towns will support public records first.') },
        { t: 'Roads. Lamps, water and benches where people travel.', say: 'Nobody ever thanks you for a road. They just arrive. I like it.', fx: back('roads', 'The towns will support the roads first.') }]),
      talk('rowan', 'records', 'Decide with Isaac Rowan who keeps the permitted records', 'Who should hold the pages?', 'I can print what may be printed. The rest needs a roof. Yours to say, since you carried it.', [
        { t: 'Every town keeps a copy of what may be read.', fx: (g) => { X(g).archive = 'towns'; g.log('m19', 'Every town keeps a copy of the permitted records.'); } }, { t: 'Mercy keeps them. They know how.', fx: (g) => { X(g).archive = 'mercy'; g.log('m19', 'Mercy Station keeps the permitted records.'); } }]),
      farewell('miriam', 'bye1', 'Miriam Bell', "You walked in here late, with her eyes and no idea. Now look. You're still late. I tuned the piano, Elias. Sit down for one song."),
      farewell('north', 'bye2', 'Delia North', 'Goodbye? You will be back for the lookout. Everyone is. Mind the horse going down. Down is where they stumble.'),
      farewell('hart', 'bye3', 'Captain Mae Hart', "I don't do goodbyes. I do 'high water' and 'low water.' High water, Mr. Reed.") ] },
    s3: { text: 'The courthouse in Last Ember has not been this full since it was built.', checkpoint: true, goals: [
      exam('final', 'Attend the meeting of the seven towns', 'Meeting of the Seven Towns', inside('le_court', 0, 0.8), 'none', 'Take your place', 'Miners sit next to millers. The stationmaster has brought a clock. Somebody from Juniper is complaining about the heat. Helen Price raps on the table with a pencil and says, "Right. What do we owe each other?" and the answers take the whole evening.', [{ t: 'Listen to all of it.', fx: (g) => g.advance(180) }], { y: 1 }) ] },
  },
  fx: (g) => g.finishExpansion(),
});
