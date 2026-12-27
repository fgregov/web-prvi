import type { Sim } from '../systems/Sim';
import { INNS } from './inns';
import { SERVICES, SHOPS } from './items';
import { NPC } from './npcs';
import { ROUTE_TARGETS } from './quests';

export interface Choice { t: string; to?: string; fx?: (g: Sim) => void; if?: (g: Sim) => boolean; /** Razlog zašto izbor trenutačno nije dostupan. */ need?: (g: Sim) => string | undefined }
export interface Node { who: string; text: string | ((g: Sim) => string); choices: Choice[]; onEnter?: (g: Sim) => void }
export interface Topic { npc: string; t: string | ((g: Sim) => string); if: (g: Sim) => boolean; to: string; main?: boolean }

const D: Record<string, Node> = {};
const T: Topic[] = [];
const n = (id: string, who: string, text: Node['text'], choices: Choice[] = [{ t: 'Go on.' }], onEnter?: Node['onEnter']) => { D[id] = { who, text, choices, ...(onEnter ? { onEnter } : {}) }; };
const topic = (npc: string, t: Topic['t'], cond: Topic['if'], to: string, main = false) => T.push({ npc, t, if: cond, to, main });
const talk = (id: string) => (g: Sim) => g.emit('talk:' + id);

/* ── M01 ─────────────────────────────────────────── */
topic('miriam', 'Eleanor told me to find you.', (g) => g.stage('m01', 's2'), 'm01_1', true);
n('m01_1', 'miriam', "You've got her eyes. And the same habit of being late to everything but trouble. Sit down, Elias.", [{ t: 'Where is she?', to: 'm01_2' }, { t: "I didn't come to sit.", to: 'm01_2b' }]);
n('m01_2', 'miriam', "I don't know. Last time was nine days ago, right here, her fingers black with ink. She was carrying a copy of some ledger.", [{ t: 'What ledger?', to: 'm01_3' }]);
n('m01_2b', 'miriam', "Neither did she. That's why she's gone. But she drank her coffee first, at least.", [{ t: 'Tell me what you know.', to: 'm01_3' }]);
n('m01_3', 'miriam', "Coal you can wash off your hands. What was written in that ledger comes off harder. She left you an envelope, on the table by the piano. Nobody's touched it. I made sure.", [{ t: 'Thank you, Miriam.', fx: talk('miriam:m01') }]);
n('o_envelope', "Eleanor's Envelope", "\"Elias, if you're reading this, I didn't make it back to the bell. Clara Moss works in Copper Bend. She copies out the debts of people who never borrowed a thing. Be careful with her name. Some of the numbers in that ledger traveled in your satchel. I know you didn't know. Now you do. — E.\"", [{ t: 'Keep the letter.', fx: (g) => g.emit('obj:envelope') }]);

/* ── M02 ─────────────────────────────────────────── */
topic('clara', 'Eleanor Reed mentioned your name to me.', (g) => g.stage('m02', 's1'), 'm02_1', true);
n('m02_1', 'clara', 'Keep your voice down. The walls are thin and Rusk has ears in the floorboards. What do you want?', [{ t: "The truth about the debts. Only if you're willing.", to: 'm02_2' }, { t: 'I need proof, and quickly.', to: 'm02_2b' }]);
n('m02_2', 'clara', "You're the first who ever asked. They write the same debt down three times. A man works a full year and owes more than he did the first morning. The ledger's on the table behind me.", [
  { t: "With your permission, I'll copy it.", fx: (g) => { g.setFlag('m02_a'); g.log('m02', 'You worked with Clara, with her permission.'); talk('clara:m02')(g); }, to: 'm02_a' },
  { t: "I don't want to drag you into this. Is there another record?", fx: (g) => { g.setFlag('m02_b'); g.log('m02', "You sought out the public freight record instead of Clara's ledger."); talk('clara:m02')(g); }, to: 'm02_b' }]);
n('m02_2b', 'clara', 'Quickly is their word. But Eleanor trusted you, so I will too, until the first lie.', [{ t: 'Fair enough.', to: 'm02_2' }]);
n('m02_a', 'clara', "Then copy it. I'll be counting crates out loud in the meantime.", [{ t: 'Thank you.' }]);
n('m02_b', 'clara', "There are freight sheets hanging in the side shed at the west edge of town. They're public, but the overseer pretends they aren't.", [{ t: "I'll take a look." }]);
n('o_ledger', 'Debt Ledger', 'The columns are neat. Too neat. Same worker, same debt, three hands. You copy the pages Eleanor marked with a dot in the corner.', [{ t: 'Keep the copy.', fx: (g) => g.evidence('E1') }]);
n('o_freight', 'Public Freight Record', 'The record lists "labor" in the same column as flour and nails. Beside every name a debt, beside every debt the interest. You copy it and hang it back on its nail.', [{ t: 'Keep the copy.', fx: (g) => g.evidence('E1') }]);
n('guard_shed', 'Warehouse Overseer', "This is company property. Turn around while we're still being polite.", [
  { t: 'The records are public. It says so on the door.', to: 'guard_shed2' },
  { t: "Here's $5 for your trouble.", need: (g) => (g.s.player.moneyCents < 500 ? "You don't have $5." : undefined), fx: (g) => { g.money(-500, 'Overseer'); g.clearEncounter('m02_guard'); } },
  { t: 'Step aside.', fx: (g) => g.provoke('m02_guard') }]);
n('guard_shed2', 'Warehouse Overseer', 'It says… well, it does say so. Damned sign painter. Fine, read it. I never saw you.', [{ t: 'Nor I you.', fx: (g) => g.clearEncounter('m02_guard') }]);
topic('clara', 'I have the copy.', (g) => g.stage('m02', 's3'), 'm02_4', true);
n('m02_4', 'clara', "Then the easy part's done. My name… if somebody asks where you got this?", [
  { t: 'Nobody will know until you decide they should.', to: 'm02_5', fx: (g) => { g.s.campaign.protectedWitness = true; g.rep('community', 10, 'Witness protection'); g.log('m02', "You protected Clara's identity."); } },
  { t: "I'll have to tell the truth, including who the witness is.", to: 'm02_5b', fx: (g) => { g.s.campaign.protectedWitness = false; g.rep('law', 3, 'Witness named'); g.rep('community', -4, 'Clara left unprotected'); g.log('m02', "You didn't promise to protect Clara's identity."); } }]);
n('m02_5', 'clara', 'Then maybe I will decide it. Miriam says you should go to Mercy Station. Ask for Amos Freeman. He keeps a different kind of list.', [{ t: 'Take care of yourself, Clara.', fx: talk('clara:m02b') }]);
n('m02_5b', 'clara', "At least you're honest. I'll give myself a few days to disappear in my own way. Look for Amos Freeman at Mercy Station.", [{ t: "I'm sorry.", fx: talk('clara:m02b') }]);

/* ── M03 ─────────────────────────────────────────── */
topic('amos', 'Clara and Miriam sent me.', (g) => g.stage('m03', 's1'), 'm03_1', true);
n('m03_1', 'amos', 'Elias Reed. Courier. Your name is on eleven waybills in my list.', [{ t: "I didn't know what I was carrying.", to: 'm03_2' }, { t: "I know. That's why I'm here.", to: 'm03_2', fx: (g) => g.rep('community', 2, 'Took responsibility') }]);
n('m03_2', 'amos', "I believe you. That doesn't take your name off the paper, but it might get it written on the other side. Lottie Hayes walked out of Gray Lantern on her own two feet. Talk with her, not about her.", [{ t: 'I understand.', fx: (g) => { g.rep('community', 5, "Amos's trust"); talk('amos:m03')(g); } }]);
topic('lottie', "Amos says it's up to you whether we talk.", (g) => g.stage('m03', 's2'), 'm03_3', true);
n('m03_3', 'lottie', "And I've decided: we do. But I'm no story for the papers. I have eight people outside and more still inside. I'm getting a place ready for them. You can help me with that, or you can just ask questions.", [
  { t: 'Tell me what you need. Questions can wait.', to: 'm03_4', fx: (g) => { g.rep('community', 12, 'Helped without delay'); g.log('m03', 'You offered Lottie help before asking questions.'); g.setFlag('m03_help'); } },
  { t: 'I need to know more first.', to: 'm03_4b', fx: (g) => g.log('m03', 'You asked for more information before helping.') }]);
n('m03_4', 'lottie', "Good. The blankets are in the hall, the oil's by the well, the medicine's in the clinic. Bring them here and then we'll talk properly.", [{ t: "I won't be long.", fx: talk('lottie:m03') }]);
n('m03_4b', 'lottie', "Fair question. Barracks to the north, office to the southeast, two hundred and twelve steps to the fence. You'll get the rest when I've made up my mind. Until then: blankets, oil, medicine.", [{ t: "I'll bring them.", fx: talk('lottie:m03') }]);
for (const [id, name, txt] of [['sup_blanket', 'Folded Blankets', 'Eight blankets, each embroidered with an initial. Somebody thought of everything.'], ['sup_oil', 'Lamp Oil', 'Two cans. The cap reads "for windows, not for watchmen."'], ['sup_med', 'Medicine', "Ruth's tidy bag. A list inside the lid, everything accounted for."]] as const) n('o_' + id, name, txt, [{ t: 'Take it.', fx: (g) => g.emit('obj:' + id) }]);
topic('lottie', 'I brought everything on the list.', (g) => g.stage('m03', 's4'), 'm03_6', true);
n('m03_6', 'lottie', "All accounted for. Then here's my side of it. I speak of my own free will, and I keep the right to stop when I want. Write.", [{ t: "I'll write only what you say.", to: 'm03_7' }]);
n('m03_7', 'lottie', "My name is Lottie Hayes. A debt was written against me while I slept. When the time comes I'll say so out loud. You just see to it the room is full.", [{ t: 'It will be full.', fx: (g) => { g.evidence('E2'); talk('lottie:m03b')(g); } }]);

/* ── M04 ─────────────────────────────────────────── */
topic('ben', "Amos says you have horses, but one's missing.", (g) => g.stage('m04', 's1'), 'm04_1', true);
n('m04_1', 'ben', "Juniper. Best draft mare in the valley. She bolted from Willow Crossing when somebody fired a gun by the fence. Without her there's no team, and without a team there's no transport.", [{ t: "I'll find her.", to: 'm04_2' }]);
n('m04_2', 'ben', 'Go up to her on foot, and slow. If you need your horse for the trip, Cinder eats here free as long as this lasts.', [{ t: "I'm headed to Willow Crossing.", fx: (g) => { g.healHorse(); talk('ben:m04')(g); } }]);
n('o_track1', 'Hoofprints', 'Deep prints, long stride. She ran west, then slowed down.', [{ t: 'Follow the trail.', fx: (g) => g.emit('obj:track1') }]);
n('o_track2', 'Broken Fence', 'Hair on the rail, no blood. You can hear snorting close by.', [{ t: 'Approach slowly.', fx: (g) => g.emit('obj:track2') }]);
n('juniper_calm', 'Juniper', 'The mare pricks her ears. You calmly hold out an open palm. After a long minute, she lowers her head.', [{ t: "Let's go home.", fx: (g) => { g.s.escort['juniper'] = 'follow'; g.emit('talk:juniper:calm'); } }]);
topic('ruth', "Juniper's in the stable. What's the plan?", (g) => g.stage('m04', 's4'), 'm04_4', true);
n('m04_4', 'ruth', "Two wagons, one team, no lights. I've run harder routes with fewer horses. When it's time, I'll be waiting west of the fence.", [{ t: 'And if they spot us?', to: 'm04_5' }, { t: 'I trust you.', to: 'm04_5' }]);
n('m04_5', 'ruth', "Then we'll be slow and loud and tiresome, like folks with every right to be there. Because we have it. Before that: smugglers in Ashfall are holding a crate with a silver seal. Nora would want to see it.", [{ t: "Ashfall Canyon. I'm on my way.", fx: talk('ruth:m04') }]);

/* ── M05 ─────────────────────────────────────────── */
topic('jonah', 'What are you doing in Ashfall?', (g) => (g.stage('m05', 's1') || g.stage('m05', 's2')) && !g.flag('jonah_distract'), 'm05_1', true);
n('m05_1', 'jonah', 'Watching three men guard a hole in the ground. The mine has a back way in, from the north. It also has me, for the right money.', [
  { t: "Draw them off. Here's $8.", need: (g) => (g.s.player.moneyCents < 800 ? "You don't have $8." : undefined), fx: (g) => { g.money(-800, 'Jonah Pike'); g.setFlag('jonah_distract'); g.clearEncounter('m05_smugglers', true); g.log('m05', 'Jonah lured the smugglers away.'); }, to: 'm05_2' },
  { t: 'Do it for the valley.', need: (g) => (g.s.reputation.community < 15 ? 'Requires community trust 15.' : undefined), fx: (g) => { g.setFlag('jonah_distract'); g.setFlag('jonah_ally'); g.clearEncounter('m05_smugglers', true); g.log('m05', 'Jonah helped free of charge.'); }, to: 'm05_2' },
  { t: "I'll manage on my own." }]);
n('m05_2', 'jonah', "Three greedy men, one made-up vein of gold. Give me a hat and two minutes. There, they're running already.", [{ t: "I'm never playing cards with you." }]);
n('o_order', 'Crate with a Silver Seal', 'Under a layer of socks lies a bundle of warrants. The judge signed the last one three months after his own funeral.', [{ t: 'Take the warrant.', fx: (g) => g.evidence('E3') }]);
topic('nora', 'Take a look at this seal.', (g) => g.stage('m05', 's3'), 'm05_4', true);
n('m05_4', 'nora', "The silver seal. I've carried ten warrants like this to people's doors. Ten. What do you mean to do with it?", [
  { t: "I'm giving it to you now. Do your job.", to: 'm05_5', fx: (g) => { g.rep('law', 12, 'Evidence handed over'); g.setFlag('law_copy'); g.log('m05', 'You showed Nora the warrant right away.'); } },
  { t: "I'm holding on to it for now. Too many ears.", to: 'm05_5b', fx: (g) => { g.rep('law', 2, 'Honesty'); g.log('m05', 'You held the warrant back until a safer moment.'); } }]);
n('m05_5', 'nora', "Then I'll do it. Slowly, and on paper, so it can't be burned with a single match. When you move on Gray Lantern, I might be standing beside you.", [{ t: "I'll hold you to that.", fx: talk('nora:m05') }]);
n('m05_5b', 'nora', 'Smart. Insulting, but smart. Come back when you have more. And ask Miriam about the ridge and the graveyard. Your sister asked about both.', [{ t: 'I will.', fx: talk('nora:m05') }]);

/* ── M06 ─────────────────────────────────────────── */
n('o_msg_ridge', 'Tin Box', "\"First half: 18 – 7 – … The other rests with the one nobody comes to clean. I can see the compound's lights. Too many of them for empty barracks. — E.\"", [{ t: 'Remember the numbers.', fx: (g) => { g.setFlag('found_msg_ridge'); g.emit('obj:msg_ridge'); } }]);
n('o_msg_grave', 'Paper Under a Stone', "\"Second half: … – 4 – 31. The station safe. If they catch me, I'll let them think they've silenced me. You hear better from the inside. — E.\"", [{ t: 'Remember the numbers.', fx: (g) => { g.setFlag('found_msg_grave'); g.emit('obj:msg_grave'); } }]);
n('o_station_locked', 'Station Safe', "A locked dial with four numbers. Somebody oiled it recently. It won't open without the combination.", [{ t: 'Leave it.' }]);
n('o_station_box', 'Station Safe', "18 – 7 – 4 – 31. Inside: a contract signed by Vane and Rusk, and a note from Eleanor: \"Barracks, Gray Lantern. I'm all right. I'm collecting names.\"", [{ t: 'Take the contract.', fx: (g) => g.evidence('E4') }]);
topic('june', "I'm looking for my sister. She writes.", (g) => g.stage('m06', 's1') && !g.flag('found_msg_ridge'), 'm06_june', true);
n('m06_june', 'june', "The reporter. She sat by my fire and counted lamps. Left a tin box beside the log. She said you'd come, and that you'd look guilty.", [{ t: 'She was right.' }]);
topic('ezra', 'Did Eleanor Reed come through here?', (g) => g.stage('m06', 's1') && !g.flag('found_msg_grave'), 'm06_ezra', true);
n('m06_ezra', 'ezra', 'She asked which grave nobody visits. Middle row, middle stone. People usually ask the opposite.', [{ t: 'Thank you.' }]);
topic('miriam', 'Eleanor is at Gray Lantern.', (g) => g.stage('m06', 's3'), 'm06_4', true);
n('m06_4', 'miriam', "Of course she is. Why study a prison from the outside? Listen: Amos already has a plan. I'll play that night, loud, so the company men stay right here.", [{ t: "So there's cause for the piano after all.", to: 'm06_5' }]);
n('m06_5', 'miriam', "There is. Go to Mercy. And think on whether you want Nora's badge beside you or only our hands. Either could work.", [{ t: "I'll think it over.", fx: talk('miriam:m06') }]);

/* ── M07 ─────────────────────────────────────────── */
topic('amos', "I'm ready for Gray Lantern.", (g) => g.stage('m07', 's1'), 'm07_1', true);
n('m07_1', 'amos', "They've been ready longer than we have. Josiah loosened the hinges on the north gate, Hannah counted the shifts. We only hold the door. How are you going in?", [
  { t: 'With the sheriff, through the main gate.', need: (g) => (g.s.reputation.law < 10 ? 'Requires law trust 10 (now ' + g.s.reputation.law + ').' : undefined), fx: (g) => { g.s.campaign.lawSupport = true; g.setFlag('nora_gl'); g.log('m07', 'You chose the backing of the law.'); }, to: 'm07_2' },
  { t: 'Quietly, with the community, through the north gate.', fx: (g) => { g.s.campaign.lawSupport = false; g.log('m07', 'You chose a quiet arrangement with the community.'); }, to: 'm07_2b' }]);
n('m07_2', 'amos', 'Good. Nora will meet you outside the west gate. Ruth and I will be with the wagons, just beyond the fence. Nobody stays behind.', [{ t: 'Nobody.', fx: talk('amos:m07') }]);
n('m07_2b', 'amos', "The north side, then. Ruth and I will wait with the wagons, west of the fence. If shooting starts, make sure they're looking at you and not at them.", [{ t: 'That I know how to do.', fx: talk('amos:m07') }]);
n('o_side_gate', 'North Gate', "The hinges give without a sound. On the far side somebody has written in chalk: \"Barracks. We're waiting.\"", [{ t: 'Open the gate.', fx: (g) => { g.openGate('gate_side'); g.emit('obj:gate_open'); } }]);
n('o_main_gate', 'Main Gate', "A heavy gate with the company crest, locked from the inside. It won't open without the sheriff or an arrangement within.", [{ t: 'Step back.' }]);
topic('nora', "It's time. Let's open the gate.", (g) => g.stage('m07', 's2') && g.s.campaign.lawSupport, 'm07_3', true);
n('m07_3', 'nora', "In the name of Ravenwash County! Open this gate or I'll write it down as the first charge! … See? Paper knows how to knock, too.", [{ t: 'Hold the entrance.', fx: (g) => { g.openGate('gate_main'); g.emit('obj:gate_open'); } }]);
topic('eleanor', 'Eleanor.', (g) => g.stage('m07', 's3'), 'm07_4', true);
n('m07_4', 'eleanor', "Elias. You're nine days and twenty minutes late. Josiah leads, Pearl counts, Daniel carries the list. I carry what they wrote down. We know the way.", [{ t: 'What do you need from me?', to: 'm07_5' }, { t: 'I should have come sooner.', to: 'm07_5b' }]);
n('m07_5b', 'eleanor', 'You should have. Carry the guilt later, right now you need both hands.', [{ t: 'What do you need from me?', to: 'm07_5' }]);
n('m07_5', 'eleanor', "Stand between us and the guards. We're heading for Ruth's wagons. We don't rush, and we don't stop.", [{ t: 'Go.', fx: talk('eleanor:m07') }]);
topic('amos', 'Is that everyone?', (g) => g.stage('m07', 's5'), 'm07_6', true);
n('m07_6', 'amos', "Josiah. Hannah. Daniel. Pearl. Eleanor. Everyone. First time I've closed this page without a blank space. Take a copy. Beside each name is what you're allowed to say.", [{ t: "I'll honor that.", fx: talk('amos:m07b') }]);

/* ── M08 ─────────────────────────────────────────── */
n('o_ledger6', 'Master Ledger', 'The stove is hot, but the ledger was too thick to burn. Through the window you see Vane and Rusk waiting in the yard.', [{ t: 'Take the ledger.', fx: (g) => g.evidence('E6') }]);
topic('silas', "It's over, Vane.", (g) => g.stage('m08', 's2'), 'm08_1', true);
topic('abel', 'Step aside, Rusk.', (g) => g.stage('m08', 's2'), 'm08_1', true);
n('m08_1', 'silas', 'Courier. Do you know how many shipments went through with your signature on them? If I fall, your name falls too. This valley was dust before me.', [
  { t: "You're under arrest. The sheriff has enough for a trial.", need: (g) => (g.s.campaign.lawSupport || g.s.reputation.law >= 20 ? undefined : "Requires the law's backing or law trust 20."), to: 'm08_arrest' },
  { t: "My name's already in the ledger. Now everybody will read yours, too.", need: (g) => (g.s.reputation.community >= 20 && g.s.campaign.evidenceIds.length >= 5 ? undefined : 'Requires community trust 20 and five pieces of evidence.'), to: 'm08_expose' },
  { t: 'This is for Eleanor. (Reckoning)', to: 'm08_revenge' },
  { t: 'Withdraw for now.' }]);
n('m08_arrest', 'abel', "I hold a contract that says \"no record,\" with his signature above mine. I'm not going down alone, Mr. Vane. (Rusk lays his weapon on the ground.)", [{ t: 'Smart. Both of you, toward the gate.', fx: (g) => g.resolveConfrontation('arrest') }]);
n('m08_expose', 'silas', "Read it? Who's going to read it to them… (The people from the barracks stand behind you. Eleanor opens her notebook. One by one, the guards take off their company armbands.)", [{ t: "They will. They'll read it themselves.", fx: (g) => g.resolveConfrontation('exposed') }]);
n('m08_revenge', 'silas', "I knew you'd turn out to be just a brother with a gun. Rusk!", [{ t: 'So be it.', fx: (g) => { g.setFlag('silas_fight'); g.log('m08', 'You chose a personal reckoning.'); } }, { t: "No. I won't give you that story.", to: 'm08_1' }]);
topic('nora', 'The originals are yours. Let the law do its work.', (g) => g.stage('m08', 's3'), 'm08_law', true);
topic('eleanor', 'The originals belong to the public. You keep them.', (g) => g.stage('m08', 's3'), 'm08_public', true);
topic('amos', 'The originals belong to the people on the list.', (g) => g.stage('m08', 's3'), 'm08_comm', true);
const partner = (p: 'law' | 'public' | 'community', txt: string) => (g: Sim) => { g.s.campaign.partner = p; if (p === 'law') g.rep('law', 12, 'Evidence given to the law'); if (p === 'community') g.rep('community', 6, 'Evidence given to the community'); g.log('m08', txt); g.emit('custom:partner'); };
n('m08_law', 'nora', "Every page gets a number, every number gets a witness. I'll see you beneath the bell. You keep the copies, I insist.", [{ t: 'Beneath the bell.', fx: partner('law', 'You gave the originals to Sheriff Flint.') }]);
n('m08_public', 'eleanor', 'Printers in three towns, three different editors. One they can buy. Three is harder. See you beneath the bell, everyone.', [{ t: 'Beneath the bell.', fx: partner('public', 'You gave the originals to Eleanor for a public inquiry.') }]);
n('m08_comm', 'amos', "Then every name will decide for itself. It's slower. And it's right. We'll gather beneath the bell.", [{ t: 'Beneath the bell.', fx: partner('community', 'You gave the originals to the community.') }]);

/* ── M09 ─────────────────────────────────────────── */
topic('eleanor', "Everyone's here. Let's begin.", (g) => g.stage('m09', 's2'), 'm09_1', true);
n('m09_1', 'eleanor', 'Six bundles on one table. Three weeks ago they were only voices behind a door. Lottie has asked for the floor.', [{ t: "We're listening.", to: 'm09_2' }]);
n('m09_2', 'lottie', (g) => (g.s.campaign.protectedWitness ? "My name is Lottie Hayes and I'm saying this out loud. Clara Moss is standing beside me, because she decided for herself to come. That's the difference." : "My name is Lottie Hayes and I'm saying this out loud. Clara Moss isn't here. Somebody spoke her name before she could."), [{ t: 'Go on.', to: 'm09_3' }]);
n('m09_3', 'miriam', (g) => (g.s.campaign.confrontationOutcome === 'revenge' ? 'Vane is no threat now. But the way it ended… folks were silent the whole road here, Elias.' : 'It ended for Vane without one needless bullet. Folks noticed. They sang on the road here, too.'), [{ t: 'That leaves the copies to decide.', to: 'm09_4' }]);
const final = (r: 'law' | 'public' | 'community', txt: string) => (g: Sim) => { g.s.campaign.finalEvidenceRecipient = r; g.log('m09', txt); };
n('m09_4', 'eleanor', 'The copies are ready. Who gets them? Yours is one vote among many, but you carried them the longest.', [
  { t: 'An independent public inquiry and the newspapers.', fx: final('public', 'The copies go to an independent public inquiry.'), to: 'm09_5' },
  { t: 'The court, through Sheriff Flint.', fx: final('law', 'The copies go to the court.'), to: 'm09_5' },
  { t: 'Mercy Station. Let the community decide.', fx: final('community', 'The copies go to the community at Mercy.'), to: 'm09_5' }]);
n('m09_5', 'eleanor', (g) => ({ public: "Then I'm writing until morning. With bylines, this time.", law: 'Then Nora needs a bigger cabinet. And somebody to remind her every week.', community: 'Then today I only listen. Unusual. Good.', none: '' })[g.s.campaign.finalEvidenceRecipient], [{ t: 'So be it.', fx: talk('eleanor:m09') }]);
topic('amos', 'You wanted a word.', (g) => g.stage('m09', 's3'), 'm09_6', true);
n('m09_6', 'amos', 'I crossed your name off those eleven waybills. Not because the debt is paid. Because you stopped counting.', [{ t: 'And now?', to: 'm09_7' }]);
n('m09_7', 'amos', "Now? The well at Mercy needs a new windlass, the bridge needs two boards. An oath isn't what you say beneath the bell, Elias. It's what you do tomorrow.", [{ t: 'Until tomorrow, then.', fx: talk('amos:m09') }]);

/* ── Sporedne ────────────────────────────────────── */
const avail = (q: string) => (g: Sim) => g.available(q);
topic('ben', 'Got any work?', avail('s1'), 's1_1');
n('s1_1', 'ben', "My father's saddle fell off my wagon somewhere around Willow Crossing. It isn't worth much money, which is why nobody's looking very hard.", [{ t: "I'll look for it.", fx: (g) => g.startQuest('s1') }, { t: 'Maybe later.' }]);
n('o_sad1', 'Wagon Track', 'The wheel jumped on a bridge plank. By the depth of the rut, the wagon was full here and lighter farther on.', [{ t: 'Move on.', fx: (g) => g.emit('obj:sad1') }]);
n('o_sad2', 'Torn Strap', 'Old leather, neatly stitched. Initials "J. C." Somebody dragged the saddle toward the east end of the fence.', [{ t: 'Move on.', fx: (g) => g.emit('obj:sad2') }]);
n('o_sad3', 'Old Saddle', "It lay in the grass, dry and whole. Carved underneath: \"For Ben, when he's grown.\"", [{ t: 'Take the saddle.', fx: (g) => { g.setFlag('qi_saddle'); g.emit('obj:sad3'); } }]);
topic('ben', 'I found the saddle.', (g) => g.stage('s1', 's2'), 's1_2');
n('s1_2', 'ben', "\"When he's grown.\" I'm forty-three, I suppose I've grown enough. Thank you, Elias.", [{ t: 'Take care of it.', fx: (g) => { g.setFlag('qi_saddle', false); talk('ben:s1')(g); } }]);
topic('samuel', 'Need a courier?', avail('s2'), 's2_1');
n('s2_1', 'samuel', "Once a courier… Here's a parcel for the clinic at Mercy. Bandages. There's no deadline, but Ruth appreciates speed.", [{ t: "I'll take it.", fx: (g) => { g.startQuest('s2'); g.setFlag('qi_package'); g.s.cooldowns['s2_start'] = g.now(); } }, { t: 'Not now.' }]);
topic('ruth', 'A parcel from Last Ember.', (g) => g.stage('s2', 's1'), 's2_2');
n('s2_2', 'ruth', (g) => (g.now() - (g.s.cooldowns['s2_start'] ?? 0) <= 300 ? 'Already? Take this on top of what was agreed. Out here speed can matter more than medicine.' : "It got here in one piece, that's what counts. Thank you, Elias."), [{ t: 'Glad to help.', fx: (g) => { if (g.now() - (g.s.cooldowns['s2_start'] ?? 0) <= 300) g.moneyOnce('s2_bonus', 400, 'Tip for speed'); g.setFlag('qi_package', false); talk('ruth:s2')(g); } }]);
topic('ines', 'You seem worried.', avail('s3'), 's3_1');
n('s3_1', 'ines', "A traveler named Isaac was due to cross yesterday. I found his pipe on a rock, still warm. Look at the boat and that campfire to the south. I don't like the quiet.", [{ t: "I'll take a look.", fx: (g) => g.startQuest('s3') }, { t: "I haven't got time." }]);
n('o_riv1', 'Overturned Boat', 'Somebody turned it over on purpose and hid the oars. The footprints lead away from the road, at a walk.', [{ t: 'Remember this.', fx: (g) => g.emit('obj:riv1') }]);
n('o_riv2', 'Cold Campfire', 'Ashes smothered with sand. Beside them, a scrap of a company notice: "RUNAWAY DEBTOR."', [{ t: 'Remember this.', fx: (g) => g.emit('obj:riv2') }]);
topic('isaac', 'Are you Isaac?', (g) => g.stage('s3', 's2'), 's3_2');
n('s3_2', 'isaac', "Depends who's asking. If you're from the company, I'm not. If you're from Ines, tell her I'm all right and I miss my pipe.", [
  { t: 'Mercy Station takes people in, no questions asked.', fx: (g) => { g.log('s3', 'You pointed Isaac to Mercy Station.'); g.rep('community', 3, 'Safe advice'); talk('isaac:s3')(g); } },
  { t: "I'll only tell her you're alive.", fx: (g) => { g.log('s3', "You kept Isaac's hiding place secret."); talk('isaac:s3')(g); } }]);
topic('ines', 'Isaac is alive.', (g) => g.stage('s3', 's3'), 's3_3');
n('s3_3', 'ines', "Alive! Then I'll hold his pipe for him, and I owe you more than this. For now it's all I have.", [{ t: "It's enough.", fx: talk('ines:s3') }]);
topic('hollis', 'Need anything hauled?', avail('s5'), 's5_1');
n('s5_1', 'hollis', 'Copper for Ada Miller. Paid for, counted, mine. The company wagons would want half. You get $20, and you have my word on it.', [{ t: 'Load it up.', fx: (g) => { g.startQuest('s5'); g.setFlag('qi_copper'); } }, { t: 'Another time.' }]);
n('o_traveler', 'Traveler by the Wagon', "A woman is bracing the wagon with her back. \"The wheel. I only need it held for five minutes, and I've only got two hands.\"", [{ t: 'Hold up the wagon.', fx: (g) => { g.setFlag('s5_help'); g.advance(20); g.rep('community', 4, 'Help on the road'); g.emit('custom:traveler'); } }, { t: "I'm in a hurry. Forgive me." }]);
topic('ada', 'Copper from Hollis.', (g) => g.stage('s5', 's1'), 's5_2');
n('s5_2', 'ada', 'Full measure. See how it looks when nobody steals along the way? Here.', [{ t: "I'll give Hollis your regards.", fx: (g) => { g.setFlag('qi_copper', false); talk('ada:s5')(g); } }]);
topic('samuel', 'What about the letter with no address?', avail('s6'), 's6_1');
n('s6_1', 'samuel', "All it says is: \"To the one who cleans the names.\" Lovely hand, paper twenty years old. I haven't the heart to throw it out.", [{ t: "I'll find them.", fx: (g) => { g.startQuest('s6'); g.setFlag('qi_letter'); } }, { t: 'Let it wait a little longer.' }]);
n('o_grave1', 'Cleaned Stone', '"Anna Holt, 1829–1851." The letters have been carved afresh, carefully, more than once.', [{ t: 'Move on.', fx: (g) => g.emit('obj:grave1') }]);
n('o_grave2', 'Second Inscription', '"Unknown traveler. Somebody was waiting for him." Same hand, same slant to the letters.', [{ t: 'Move on.', fx: (g) => g.emit('obj:grave2') }]);
topic('ezra', 'I have a letter for the one who cleans the names.', (g) => g.stage('s6', 's2'), 's6_2');
n('s6_2', 'ezra', "Anna's handwriting. She wrote it before she… Twenty years I've been carving her name, and all that time she was writing to me. I'll read it tonight. Slowly.", [{ t: 'Take your time.', fx: (g) => { g.setFlag('qi_letter', false); talk('ezra:s6')(g); } }]);
for (const [b, t, r] of [['b1', 'Crane is in custody.', "Crane? Then the Ashfall road will be dull. I like dull roads. Here's your reward."], ['b2', 'Mabel is in custody.', "Mabel's already asked for pen and paper to file an appeal. With two flawlessly spelled excuses. Here's your reward."]] as const) {
  topic('nora', t, (g) => g.stage(b, 's2'), b + '_t');
  n(b + '_t', 'nora', r, [{ t: 'Thank you, Sheriff.', fx: talk('nora:' + b) }]);
}
n('crane', 'Dusty Crane', "Keep your hands clear of that belt and hear me: I'm hungry, I'm tired, and I've got a partner who can't shoot straight. What do you want?", [
  { t: 'Nora promises a fair trial and a hot meal.', need: (g) => (g.s.reputation.law >= 5 || g.s.reputation.community >= 15 ? undefined : 'Requires law trust 5 or community trust 15.'), fx: (g) => { g.clearEncounter('bounty_crane'); g.log('b1', 'You talked Crane into surrendering.'); }, to: 'crane2' },
  { t: "Here's $10 for the walk to the sheriff. Stay in front of me.", need: (g) => (g.s.player.moneyCents < 1000 ? "You don't have $10." : undefined), fx: (g) => { g.money(-1000, 'Crane'); g.clearEncounter('bounty_crane'); g.log('b1', 'You paid Crane to surrender.'); }, to: 'crane2' },
  { t: 'You. Alive.', fx: (g) => g.provoke('bounty_crane') }, { t: 'Just passing through.' }]);
n('crane2', 'Dusty Crane', "A hot meal. Selling my freedom for beans. Well, I've had worse rates.", [{ t: "Let's go." }]);
n('mabel', 'Mabel Quick', "Before you read me that poster: my forged tickets were cheaper than the real ones. So who's the thief here?", [
  { t: "Tell it to the judge. You're convincing.", fx: (g) => { g.clearEncounter('bounty_mabel'); g.log('b2', 'Mabel gave herself up after a talk.'); }, to: 'mabel2' },
  { t: 'Enough talk.', fx: (g) => g.provoke('bounty_mabel') }, { t: "I'll think about it." }]);
n('mabel2', 'Mabel Quick', 'You think so? All right. But I pick which horse I ride.', [{ t: 'Fair enough.' }]);

/* ── Ploča i ponovljiva ruta ─────────────────────── */
n('board', 'Notice Board', (g) => (g.s.campaign.campaignCompleted ? 'A new sheet is pasted over the old company notices: "Committee meeting, everyone welcome."' : 'Papers flutter on their nails. The notice "Gray Lantern hiring workers" has been crossed out in charcoal.'), [
  { t: 'Wanted: Dusty Crane, $40', if: avail('b1'), fx: (g) => g.startQuest('b1'), to: 'board' },
  { t: 'Wanted: Mabel Quick, $25', if: avail('b2'), fx: (g) => g.startQuest('b2'), to: 'board' },
  { t: 'Mail Route, $9', if: avail('r1'), fx: (g) => { g.startQuest('r1'); g.setFlag('qi_mail'); }, to: 'board' },
  { t: 'Step back.' }]);
for (const id of ROUTE_TARGETS) topic(id, "Today's mail for you.", (g) => g.stage('r1', 's1') && g.routeTarget() === id, 'r1_' + id);
for (const id of ROUTE_TARGETS) n('r1_' + id, id, "Mail, and the same day? Samuel's improving. Thank you.", [{ t: 'Until next time.', fx: (g) => { g.setFlag('qi_mail', false); g.emit('talk:route:any'); } }]);

/* ── Usluge ──────────────────────────────────────── */
const shop = (npc: string, id: string, label = 'Show me your goods.') => topic(npc, label, (g) => g.shopRefusal(id) === undefined, 'shop_' + id);
for (const [npc, id] of [['ada', 'miller'], ['hollis', 'hollis'], ['vale', 'vale'], ['ruth', 'mercy'], ['calloway', 'gunsmith']] as const) { shop(npc, id); }
for (const id of ['miller', 'hollis', 'vale', 'mercy', 'bar', 'peddler', 'gunsmith', 'stand_bw', 'stand_sw']) n('shop_' + id, 'x', '', [], (g) => g.ui('shop', id));
for (const [npc, id] of [['ada', 'miller'], ['hollis', 'hollis'], ['calloway', 'gunsmith']] as const) {
  topic(npc, (g) => 'Are you trading? (' + (g.shopRefusal(id) ?? '') + ')', (g) => g.shopRefusal(id) !== undefined, 'closed_' + id);
  n('closed_' + id, npc, (g) => (g.s.law.wantedLevel >= 2 ? "Not while you're wanted. Settle it with Nora, then come back." : `We're closed. I open at ${SHOPS[id]!.open} in the morning. You're welcome to wait on the porch.`), [{ t: 'Wait until opening.', if: (g) => g.s.law.wantedLevel < 2, fx: (g) => g.waitUntil(SHOPS[id]!.open) }, { t: "I'll be back." }]);
}
topic('miriam', 'What are you serving?', () => true, 'bar');
n('bar', 'miriam', 'Stew, wild sage lemonade, and something stronger for the careful sort. Nobody has to order just to sit here.', [
  { t: 'Order a Meal', to: 'meals_saloon' },
  { t: 'Trail Ration ($3)', to: 'shop_bar' },
  { t: 'Lemonade ($1, +20 stamina)', need: (g) => (g.s.player.moneyCents < 100 ? "You don't have $1." : undefined), fx: (g) => { g.money(-100, 'Lemonade'); g.s.player.stamina = Math.min(100, g.s.player.stamina + 20); }, to: 'bar' },
  { t: 'Rent a Room ($5)', to: 'lodging_saloon' }, { t: 'Nothing, thanks.' }]);
const restCh = (h: number, room: boolean): Choice => ({ t: h === 99 ? 'Until morning (8:00)' : h + ' hours', fx: (g) => g.rest(h === 99 ? g.hoursUntil(8) : h, room) });
for (const id of Object.keys(INNS)) { n('lodging_' + id, 'x', '', [], (g) => g.ui('lodging', id)); n('meals_' + id, 'x', '', [], (g) => g.ui('meals', id)); }
for (const [npc, id] of [['harriet', 'hotel'], ['gideon', 'inn']] as const) { topic(npc, 'I need a room.', () => true, 'lodging_' + id); topic(npc, 'What is cooking?', () => true, 'meals_' + id); }
topic('ruth', 'Could you spare a bowl of soup?', (g) => g.s.player.moneyCents < 200 && g.s.player.nourishment < 45, 'soup');
n('soup', 'ruth', 'Nobody leaves Mercy hungry. Sit. You can owe me a kindness, not a debt.', [{ t: 'Thank you, Ruth.', fx: (g) => { const r = g.well.charity(); if (!r.ok) g.toast(r.why, 'warn'); } }]);
/* Farm produce: collected at the farm, carried to a buyer, paid once per load. */
for (const [farm, npc, name] of [['bw', 'folk_bw2', 'Bellweather'], ['sw', 'folk_sw2', 'Sweetwater']] as const) {
  n('load_' + farm, `${name} produce`, 'Two crates stand ready by the barn, tagged for Miller’s store in Last Ember. The tag says the carrier is paid on delivery.', [
    { t: 'Load the crates.', fx: (g) => { if (g.flag('load_' + farm)) return; g.setFlag('load_' + farm); g.s.cooldowns['load_' + farm] = g.minutes() + 1440; g.s.waypoint = { x: 12, z: 33 }; g.toast(`${name} produce loaded. Deliver it to Ada Miller.`, 'quest'); g.sfx('cloth'); } }, { t: 'Leave them.' }]);
  topic('ada', `Produce from ${name}.`, (g) => g.flag('load_' + farm), 'sold_' + farm);
  n('sold_' + farm, 'ada', 'Fresh, dry and counted. That is how I like it. Here is the carrying fee.', [{ t: 'Pleasure doing business.', fx: (g) => { if (!g.flag('load_' + farm)) return; g.setFlag('load_' + farm, false); g.moneyOnce(`produce:${farm}:${Math.floor(g.s.cooldowns['load_' + farm] ?? 0)}`, 600, 'Produce delivery'); g.rep('community', 1, 'Produce delivery'); } }]);
  void npc;
}
n('rest_camp', 'Campfire', 'You can rest by the fire for free, but it restores only part of your health.', [restCh(6, false), restCh(12, false), restCh(99, false), { t: 'Not now.' }]);
for (const [npc, id] of [['vale', 'heal_vale'], ['ruth', 'heal_ruth']] as const) {
  topic(npc, 'I need treatment ($8).', (g) => g.s.player.hp < 100, id);
  n(id, npc, "Sit down. This will sting, and then it won't.", [{ t: 'Pay $8.', need: (g) => (g.s.player.moneyCents < SERVICES.heal ? "You don't have $8." : undefined), fx: (g) => { g.money(-SERVICES.heal, 'Treatment'); g.s.player.hp = 100; g.sfx('heal'); } }, { t: 'On second thought, no.' }]);
}
topic('ben', 'Show me your horses.', (g) => g.s.law.wantedLevel < 2, 'stable');
topic('wade', 'Can I use the stable?', (g) => g.s.law.wantedLevel < 2, 'stable');
n('stable', 'x', '', [], (g) => g.ui('stable', ''));
topic('otis', 'Three Bells?', () => true, 'cards');
topic('jonah', 'A hand of Three Bells?', (g) => !g.active('m05'), 'cards');
n('cards', 'x', '', [], (g) => g.ui('cards', ''));
topic('nora', 'I want to pay my fine.', (g) => g.s.law.bountyCents > 0, 'fine');
n('fine', 'nora', (g) => (g.s.law.wantedLevel > 1 ? "Not while my people are still after you. Surrender (G) or let things cool down, then we'll talk." : `You owe ${g.fmt(g.s.law.bountyCents)}. Money settles the bounty, not what people remember.`), [
  { t: "I'll pay.", if: (g) => g.s.law.wantedLevel <= 1, need: (g) => (g.s.player.moneyCents < 1 ? "You don't have the money." : undefined), fx: (g) => g.payFine() }, { t: 'Later.' }]);
topic('nora', 'Any work for me?', (g) => g.available('b1') || g.available('b2'), 'nora_jobs');
n('nora_jobs', 'nora', 'The wanted posters are on the board outside. I want them alive. The dead make poor witnesses.', [{ t: 'Wanted: Dusty Crane, $40', if: avail('b1'), fx: (g) => g.startQuest('b1'), to: 'nora_jobs' }, { t: 'Wanted: Mabel Quick, $25', if: avail('b2'), fx: (g) => g.startQuest('b2'), to: 'nora_jobs' }, { t: 'Thank you.' }]);

/* ── Otkrića ─────────────────────────────────────── */
const vista: [string, string, string][] = [
  ['vista_pg', 'Overlook', 'The whole valley in one look: the river, the bell, and to the east those fixed lights that never flicker like the others.'],
  ['vista_af', 'Carved Names', 'Miners carved their names into the rock. Beside the last one is a date and the word "gone," underlined twice.'],
  ['vista_wf', 'Rock Inscription', '"Here the widow Marsh waited seven springs. On the eighth she built a raft."'],
  ['vista_cr', 'Chapel', 'The door is nailed shut, but somebody keeps leaving fresh flowers on the threshold.'],
  ['vista_wc', 'Bridge Plaque', '"Built in 1859 by people whose names did not fit on this plaque." Somebody has started adding them in charcoal.'],
  ['vista_le', 'Bell', "It's cracked, which is why they call it the Hollow Bell. They say it splits a little more every time the town keeps quiet about something that matters."],
];
for (const [id, name, txt] of vista) n('o_' + id, name, txt, [{ t: 'Write it in the journal.', fx: (g) => g.discover(id) }]);

/* ── Dinamični susreti ───────────────────────────── */
const dynEnd = (g: Sim) => g.endDyn();
n('dyn_lost', 'Lost Traveler', "Pardon me! I've been walking in circles since morning. Which way is this?", [{ t: 'Point the way to the nearest town.', fx: (g) => { g.rep('community', 3, 'Traveler guided'); dynEnd(g); } }, { t: 'Share a ration.', need: (g) => (g.count('meal') < 1 ? 'You have no rations.' : undefined), fx: (g) => { g.take('meal', 1); g.rep('community', 5, 'Ration shared'); g.give('trinket', 1); dynEnd(g); } }, { t: "I can't help.", fx: dynEnd }]);
n('dyn_cart', 'Driver of an Overturned Wagon', "The axle's holding, but I can't lift it alone. One strong arm and we're done.", [{ t: 'Lift the wagon.', fx: (g) => { g.advance(10); g.rep('community', 3, 'Help on the road'); g.money(300, "The driver's thanks"); dynEnd(g); } }, { t: "I'm in a hurry.", fx: dynEnd }]);
n('dyn_debt', 'Woman with a Paper in Hand', "A collector wants four dollars for my late father's debt. The paper has today's date on it, and my father died last year.", [
  { t: "That paper isn't worth a thing. Keep it as evidence.", fx: (g) => { g.rep('community', 4, 'False debt disputed'); g.rep('company', -3, 'False debt disputed'); dynEnd(g); } },
  { t: 'Pay the $4 to quiet them.', need: (g) => (g.s.player.moneyCents < 400 ? "You don't have $4." : undefined), fx: (g) => { g.money(-400, "Someone else's debt"); g.rep('community', 2, "Paid someone else's debt"); dynEnd(g); } }, { t: 'Not my business.', fx: dynEnd }]);
n('dyn_peddler', 'Traveling Peddler', "Everything you need and a few things you don't! The dust is free.", [{ t: 'Show me your goods.', to: 'shop_peddler' }, { t: 'Safe travels.' }]);

export const NODES = D;
export const TOPICS = T;

/** Ulazni čvor razgovora: pozdrav ovisi o reputaciji, vremenu i fazi priče. */
export function hub(g: Sim, id: string): Node {
  const def = NPC[id] ?? g.actor(id)?.def;
  if (!def) return { who: id, text: '…', choices: [{ t: 'Goodbye.' }] };
  const h = g.hour(), rep = g.s.reputation.community, visits = g.talkCount(id);
  let text: string;
  if (g.s.law.wantedLevel >= 2 && def.faction !== 'company') text = "Not here. They're looking for you all over the county.";
  else if (rep <= -25 && def.faction === 'civil') text = 'Folks are saying all sorts about you. Say what you need and go.';
  else if (g.s.campaign.campaignCompleted && visits % 2 === 0 && POST[g.s.campaign.endingId]) text = POST[g.s.campaign.endingId]!;
  else if ((h >= 22 || h < 5) && def.night) text = def.night;
  else if (rep >= 30 && def.faction === 'civil' && visits % 3 === 0) text = "Elias! You're always welcome here. " + def.lines[visits % def.lines.length];
  else text = def.lines[visits % def.lines.length]!;
  const list = TOPICS.filter((t) => t.npc === id && t.if(g)).sort((a, b) => Number(!!b.main) - Number(!!a.main));
  const choices: Choice[] = list.map((t) => ({ t: (t.main ? '◆ ' : '') + (typeof t.t === 'string' ? t.t : t.t(g)), to: t.to }));
  choices.push({ t: 'Goodbye.' });
  if (g.actor(id)?.folk && SHOPS['stand_bw']) for (const sid of ['stand_bw', 'stand_sw']) if (SHOPS[sid]!.keeper === id && !g.shopRefusal(sid)) choices.unshift({ t: 'Show me your goods.', to: 'shop_' + sid });
  return { who: NPC[id] ? id : `${def.name} · ${def.role}`, text, choices };
}
const POST: Record<string, string> = {
  zora: "Read the papers? First time they've written about us and not in place of us.",
  zakon: "They say the trial is dragging on. Let it. First time we've had something to wait for.",
  bez_mira: "Vane's gone. And still, last night somebody was going door to door with new contracts.",
  vlastiti_put: 'We voted last night. Three hours of arguing. It was wonderful.',
};
export const QUEST_ITEMS: Record<string, [string, string]> = { load_bw: ['Bellweather Produce', 'Two crates for Ada Miller.'], load_sw: ['Sweetwater Produce', 'Two crates for Ada Miller.'], qi_saddle: ["Ben Cole's Saddle", 'To be returned to the Flint & Hoof stable.'], qi_package: ['Parcel for Mercy', 'Bandages for the clinic.'], qi_copper: ['Copper from Hollis', 'A shipment for Ada Miller.'], qi_letter: ['Letter with No Address', '"To the one who cleans the names."'], qi_mail: ['Mailbag', 'The daily mail for the recipient on the map.'] };
