import type { Sim } from '../systems/Sim';
import { L } from '../world/layout';
import { EXPANSION_ORDER } from './frontier';
import { NEW_QUESTS } from './frontierKit';
import './frontierSide';

export type Marker = { npc: string } | { obj: string } | { poi: string } | { pos: [number, number] } | { enc: string };
export interface Objective {
  id: string; on: string; n?: number; desc: string; marker?: Marker; optional?: boolean;
  /** Provjera trajnog stanja: priznaje ono što je pronađeno prije etape. */
  done?: (g: Sim) => boolean;
}
export interface Stage { id: string; text: string; objectives: Objective[]; /** One finished objective is enough: the others are alternatives. */ any?: boolean; next?: string | ((g: Sim) => string); onEnter?: (g: Sim) => void; onComplete?: (g: Sim) => void; checkpoint?: boolean }
export interface QuestDef {
  id: string; title: string; main: boolean; desc: string; giver: string; prereq: string[]; auto?: boolean; stages: Stage[];
  reward: { money: number; text: string; fx?: (g: Sim) => void }; repeatable?: boolean; cooldown?: number;
}
const o = (id: string, on: string, desc: string, marker?: Marker, x: Partial<Objective> = {}): Objective => ({ id, on, desc, ...(marker ? { marker } : {}), ...x });
const ev = (id: string, desc: string, marker: Marker): Objective => o('ev' + id, 'ev:' + id, desc, marker, { done: (g) => g.has(id) });
export const ESCORT = ['eleanor', 'josiah', 'hannah', 'daniel', 'pearl'];

export const QUESTS: Record<string, QuestDef> = Object.fromEntries(([
  {
    id: 'm01', title: 'The Letter Beneath the Bell', main: true, giver: 'miriam', prereq: [], auto: true,
    desc: 'Eleanor is missing. Her message mentions a bell and a woman named Miriam.',
    stages: [
      { id: 's1', text: 'The road runs straight to Last Ember.', objectives: [o('go', 'loc:last_ember', 'Reach Last Ember', { poi: 'last_ember' })], next: 's2' },
      { id: 's2', text: 'The Hollow Bell Saloon stands on the north side of Main Street.', objectives: [o('miriam', 'talk:miriam:m01', 'Talk to Miriam Bell in the saloon', { npc: 'miriam' })], next: 's3' },
      { id: 's3', text: 'Eleanor left an envelope on the table by the piano.', objectives: [o('env', 'obj:envelope', "Examine Eleanor's envelope", { obj: 'envelope' })] },
    ],
    reward: { money: 1200, text: 'Evidence journal unlocked' },
  },
  {
    id: 'm02', title: 'Ledgers of Ash', main: true, giver: 'clara', prereq: ['m01'], auto: true,
    desc: "Clara Moss, a copyist in Copper Bend, is transcribing debts that don't add up.",
    stages: [
      { id: 's1', text: 'Clara works in the warehouse on the west side of Copper Bend.', objectives: [o('clara', 'talk:clara:m02', 'Talk to Clara Moss', { npc: 'clara' })], next: 's2', checkpoint: true },
      { id: 's2', text: "Find a record of the debts: the ledger in the warehouse, with Clara's permission, or the freight record in the side shed.", objectives: [o('evE1', 'ev:E1', 'Obtain proof of the false debts', undefined, { done: (g) => g.has('E1') })], next: 's3' },
      { id: 's3', text: "Clara needs to know what you'll do with her name.", objectives: [o('back', 'talk:clara:m02b', 'Return to Clara', { npc: 'clara' })] },
    ],
    reward: { money: 1800, text: 'Evidence E1' },
  },
  {
    id: 'm03', title: 'People Without Numbers', main: true, giver: 'amos', prereq: ['m02'], auto: true,
    desc: 'Amos Freeman at Mercy Station keeps a list of the people the company books as debt.',
    stages: [
      { id: 's1', text: 'Mercy Station lies to the southwest, across the river.', objectives: [o('amos', 'talk:amos:m03', 'Meet Amos Freeman', { npc: 'amos' })], next: 's2' },
      { id: 's2', text: 'Lottie alone decides when she speaks, and to whom.', objectives: [o('lottie', 'talk:lottie:m03', 'Hear out Lottie Hayes', { npc: 'lottie' })], next: 's3' },
      { id: 's3', text: 'Lottie is preparing shelter for the others. She needs supplies.', objectives: [o('bl', 'obj:sup_blanket', 'Collect the blankets from the common hall', { obj: 'sup_blanket' }), o('oil', 'obj:sup_oil', 'Collect the lamp oil by the well', { obj: 'sup_oil' }), o('med', 'obj:sup_med', 'Collect the medicine from the clinic', { obj: 'sup_med' })], next: 's4' },
      { id: 's4', text: "The plan is Lottie's. Go back to her.", objectives: [o('lottie2', 'talk:lottie:m03b', 'Return to Lottie', { npc: 'lottie' })] },
    ],
    reward: { money: 1500, text: "Evidence E2, given with the witness's consent" },
  },
  {
    id: 'm04', title: 'Horses Across the River', main: true, giver: 'ben', prereq: ['m03'], auto: true,
    desc: "Moving people takes horses. Ben's mare Juniper went missing near Willow Crossing.",
    stages: [
      { id: 's1', text: 'Ben Cole runs the Flint & Hoof stable in Last Ember.', objectives: [o('ben', 'talk:ben:m04', 'Talk to Ben Cole', { npc: 'ben' })], next: 's2' },
      { id: 's2', text: 'The tracks lead west from the ranch stable.', objectives: [o('tr1', 'obj:track1', 'Examine the hoofprints', { obj: 'track1' }), o('tr2', 'obj:track2', 'Examine the broken fence', { obj: 'track2' })], next: 's3' },
      { id: 's3', text: "Juniper is frightened. Approach her on foot, then lead her to the stable. She'll follow you on her own.", objectives: [o('calm', 'talk:juniper:calm', 'Calm Juniper', { npc: 'juniper' }), o('barn', 'safe:juniper', 'Lead Juniper to the ranch stable', { pos: L('wc_barn', 0, 10) })], next: 's4' },
      { id: 's4', text: 'Ruth is waiting for you in front of the stable.', objectives: [o('ruth', 'talk:ruth:m04', 'Arrange the transport with Ruth Carter', { npc: 'ruth' })] },
    ],
    reward: { money: 2200, text: 'Horse recovery', fx: (g) => { g.healHorse(); g.rep('community', 8, 'Horse returned'); } },
  },
  {
    id: 'm05', title: 'The Silver Seal', main: true, giver: 'nora', prereq: ['m04'], auto: true,
    desc: "Ruth's routes run past Ashfall Canyon. Smugglers there are guarding a company crate.",
    stages: [
      { id: 's1', text: 'The mine has a front entrance by the camp and a back one on the north side. Jonah Pike is lurking near the road.', objectives: [o('go', 'loc:ashfall', 'Reach Ashfall Canyon', { poi: 'ashfall' })], next: 's2', checkpoint: true },
      { id: 's2', text: "The crate is in the mine. You don't have to fight: the back entrance is on the north side, and Jonah is offering a distraction.", objectives: [ev('E3', 'Find the forged warrant in the mine', { obj: 'order' })], next: 's3', checkpoint: true },
      { id: 's3', text: 'The sheriff needs to see the seal, or at least hear about it.', objectives: [o('nora', 'talk:nora:m05', 'Talk to Sheriff Flint', { npc: 'nora' })] },
    ],
    reward: { money: 3000, text: 'Evidence E3' },
  },
  {
    id: 'm06', title: 'A Voice Behind the Door', main: true, giver: 'miriam', prereq: ['m05'], auto: true,
    desc: 'Eleanor left more messages: one on the ridge, the other among the graves.',
    stages: [
      { id: 's1', text: "June Alder on Pineglass Ridge and Ezra Holt at Crow's Rest may have seen her. The order doesn't matter.", objectives: [o('ridge', 'obj:msg_ridge', 'Search the camp on Pineglass Ridge', { obj: 'msg_ridge' }, { done: (g) => g.flag('found_msg_ridge') }), o('grave', 'obj:msg_grave', "Find the message in the Crow's Rest cemetery", { obj: 'msg_grave' }, { done: (g) => g.flag('found_msg_grave') })], next: 's2' },
      { id: 's2', text: 'The two halves of the message give the combination to the safe in the abandoned station.', objectives: [ev('E4', "Open the safe in the Crow's Rest station", { obj: 'station_box' })], next: 's3', checkpoint: true },
      { id: 's3', text: 'Eleanor is at Gray Lantern. Miriam knows how to arrange a meeting with allies.', objectives: [o('miriam', 'talk:miriam:m06', 'Tell Miriam where Eleanor is', { npc: 'miriam' })] },
    ],
    reward: { money: 2500, text: 'Location of the compound' },
  },
  {
    id: 'm07', title: 'Lanterns Before Dawn', main: true, giver: 'amos', prereq: ['m06'], auto: true,
    desc: 'Amos, Ruth and Lottie have a plan. The people inside Gray Lantern already know it.',
    stages: [
      { id: 's1', text: 'The plan is being settled in the common hall at Mercy Station.', objectives: [o('amos', 'talk:amos:m07', 'Agree on the plan with Amos', { npc: 'amos' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'With the law: Nora waits outside the main gate to the west. With the community: Josiah has loosened the hinges of the north gate.', objectives: [o('gate', 'obj:gate_open', 'Open a way into the compound', undefined)], next: 's3', checkpoint: true },
      { id: 's3', text: "Eleanor and the others are waiting in the workers' barracks by the north fence.", objectives: [o('eleanor', 'talk:eleanor:m07', 'Talk to Eleanor in the barracks', { npc: 'eleanor' })], next: 's4', checkpoint: true },
      { id: 's4', text: "The group is making its own way to Ruth's wagons. Stay between them and the guards.", objectives: [o('safe', 'safe:gl_group', 'Get the group to safety', { pos: [526, -44] }, { n: 5 })], next: 's5', onEnter: (g) => g.startEscort() },
      { id: 's5', text: 'Everyone is accounted for.', objectives: [o('amos2', 'talk:amos:m07b', 'Talk to Amos by the wagons', { npc: 'amos' })], onEnter: (g) => { g.s.campaign.safeGroup = true; } },
    ],
    reward: { money: 3500, text: 'Evidence E5', fx: (g) => { g.evidence('E5'); g.rep('community', 12, 'The group is safe'); g.rep('company', -20, 'Freed from Gray Lantern'); } },
  },
  {
    id: 'm08', title: 'A Debt of Blood, a Debt of Truth', main: true, giver: 'eleanor', prereq: ['m07'], auto: true,
    desc: "Silas Vane is burning his papers. The master ledger is still in the overseer's office.",
    stages: [
      { id: 's1', text: "The overseer's office is in the southeast of the compound.", objectives: [ev('E6', "Secure the master ledger in the overseer's office", { obj: 'ledger6' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'Vane and Rusk are waiting in the yard. You can demand their arrest, expose them publicly, or choose a reckoning.', objectives: [o('silas', 'custom:confrontation', 'Confront Silas Vane', { npc: 'silas' }, { done: (g) => g.s.campaign.confrontationOutcome !== 'none' })], next: 's3', checkpoint: true },
      { id: 's3', text: 'Give the originals to someone you trust: Nora (the law), Eleanor (the public) or Amos (the community).', objectives: [o('partner', 'custom:partner', 'Hand the originals to an ally', { npc: 'eleanor' }, { done: (g) => g.s.campaign.partner !== 'none' })] },
    ],
    reward: { money: 5000, text: 'Evidence E6, conflict resolved' },
  },
  {
    id: 'm09', title: "The Valley's Oath", main: true, giver: 'eleanor', prereq: ['m08'], auto: true,
    desc: 'Everyone who made it through is gathering beneath the bell. The decision is no longer yours alone.',
    stages: [
      { id: 's1', text: 'The meeting is in the Hollow Bell Saloon.', objectives: [o('go', 'loc:last_ember', 'Return to Last Ember', { poi: 'last_ember' })], next: 's2', checkpoint: true },
      { id: 's2', text: 'Eleanor is chairing the meeting. Copies of the evidence are on the table.', objectives: [o('meet', 'talk:eleanor:m09', 'Join the meeting and decide about the copies', { npc: 'eleanor' })], next: 's3' },
      { id: 's3', text: 'Amos wants a word before folks head home.', objectives: [o('amos', 'talk:amos:m09', 'Talk to Amos', { npc: 'amos' })] },
    ],
    reward: { money: 10000, text: 'End of the campaign', fx: (g) => g.finishCampaign() },
  },
  // Sporedne
  {
    id: 's1', title: 'The Lost Saddle', main: false, giver: 'ben', prereq: [], desc: "Ben's father's saddle fell off a wagon somewhere around Willow Crossing.",
    stages: [
      { id: 's1', text: 'Three clues around Willow Crossing.', objectives: [o('a', 'obj:sad1', 'Wagon track by the bridge', { obj: 'sad1' }), o('b', 'obj:sad2', 'Torn strap by the fence', { obj: 'sad2' }), o('c', 'obj:sad3', 'Saddle in the tall grass', { obj: 'sad3' })], next: 's2' },
      { id: 's2', text: 'Ben is waiting at the stable.', objectives: [o('ben', 'talk:ben:s1', 'Return the saddle to Ben', { npc: 'ben' })] },
    ],
    reward: { money: 1400, text: '+5 community', fx: (g) => g.rep('community', 5, 'Saddle returned') },
  },
  {
    id: 's2', title: 'A Parcel for Mercy', main: false, giver: 'samuel', prereq: [], desc: 'A parcel of bandages for the clinic at Mercy Station.',
    stages: [{ id: 's1', text: 'No deadline. If you make it within five game hours, Ruth adds a tip.', objectives: [o('ruth', 'talk:ruth:s2', 'Deliver the parcel to Ruth Carter', { npc: 'ruth' })] }],
    reward: { money: 1600, text: '+3 community', fx: (g) => g.rep('community', 3, 'Delivery') },
  },
  {
    id: 's3', title: 'Tracks by the River', main: false, giver: 'ines', prereq: [], desc: 'A traveler has gone missing near the shallows. Ines found only his pipe.',
    stages: [
      { id: 's1', text: "Look for tracks along the bank at Widow's Ford.", objectives: [o('a', 'obj:riv1', 'Examine the overturned boat', { obj: 'riv1' }), o('b', 'obj:riv2', 'Examine the cold campfire', { obj: 'riv2' })], next: 's2' },
      { id: 's2', text: 'The tracks lead south, to a lonely camp.', objectives: [o('isaac', 'talk:isaac:s3', 'Talk to Isaac', { npc: 'isaac' })], next: 's3' },
      { id: 's3', text: 'Ines needs an answer.', objectives: [o('ines', 'talk:ines:s3', 'Return to Ines', { npc: 'ines' })] },
    ],
    reward: { money: 1800, text: '+4 community', fx: (g) => g.rep('community', 4, 'Traveler found') },
  },
  {
    id: 'b1', title: 'Wanted: Dusty Crane', main: false, giver: 'nora', prereq: [], desc: 'Wanted for road robberies. Seen south of Ashfall Canyon. Alive.',
    stages: [
      { id: 's1', text: 'Approach with your weapon holstered and you can talk, or incapacitate him.', objectives: [o('def', 'enc:bounty_crane', 'Bring in Dusty Crane (talk or fight)', { enc: 'bounty_crane' })], next: 's2' },
      { id: 's2', text: "The reward is waiting at the sheriff's office.", objectives: [o('nora', 'talk:nora:b1', 'Report the capture to the sheriff', { npc: 'nora' })] },
    ],
    reward: { money: 4000, text: '+5 law', fx: (g) => g.rep('law', 5, 'Bounty') },
  },
  {
    id: 'b2', title: 'Wanted: Mabel Quick', main: false, giver: 'nora', prereq: [], desc: 'Wanted for forging freight tickets. Camped near Pineglass Ridge.',
    stages: [
      { id: 's1', text: 'Mabel would rather talk than shoot.', objectives: [o('def', 'enc:bounty_mabel', 'Bring in Mabel Quick (talk or fight)', { enc: 'bounty_mabel' })], next: 's2' },
      { id: 's2', text: "The reward is waiting at the sheriff's office.", objectives: [o('nora', 'talk:nora:b2', 'Report the capture to the sheriff', { npc: 'nora' })] },
    ],
    reward: { money: 2500, text: '+4 law', fx: (g) => g.rep('law', 4, 'Bounty') },
  },
  {
    id: 's5', title: "The Miners' Shipment", main: false, giver: 'hollis', prereq: [], desc: 'Hollis is selling honest copper to Ada Miller, bypassing the company wagons.',
    stages: [{ id: 's1', text: 'On the road you may meet a traveler who needs help. The choice is yours.', objectives: [o('ada', 'talk:ada:s5', 'Deliver the shipment to Ada Miller', { npc: 'ada' }), o('trav', 'custom:traveler', 'Help the traveler by the road', { pos: [247, -112] }, { optional: true })] }],
    reward: { money: 2000, text: '+2 community', fx: (g) => g.rep('community', 2, 'Fair trade') },
  },
  {
    id: 's6', title: 'The Letter with No Address', main: false, giver: 'samuel', prereq: [], desc: "A letter for \"the one who cleans the names.\" Samuel doesn't know whose it is.",
    stages: [
      { id: 's1', text: "Names get cleaned in cemeteries. Look for the inscriptions at Crow's Rest.", objectives: [o('a', 'obj:grave1', 'Read the cleaned headstone', { obj: 'grave1' }), o('b', 'obj:grave2', 'Read the second inscription', { obj: 'grave2' })], next: 's2' },
      { id: 's2', text: 'The same hand tends both stones.', objectives: [o('ezra', 'talk:ezra:s6', 'Deliver the letter', { npc: 'ezra' })] },
    ],
    reward: { money: 1200, text: '+3 community', fx: (g) => g.rep('community', 3, 'The letter arrived') },
  },
  {
    id: 'r1', title: 'Mail Route', main: false, giver: 'board', prereq: [], repeatable: true, cooldown: 360, desc: 'Repeatable delivery of the daily mail.',
    stages: [{ id: 's1', text: 'Take the mailbag to the recipient marked on the map.', objectives: [o('del', 'talk:route:any', 'Deliver the mail to the recipient', undefined)] }],
    reward: { money: 900, text: '+1 community', fx: (g) => g.rep('community', 1, 'Mail') },
  },
  ...NEW_QUESTS,
] satisfies QuestDef[]).map((q) => [q.id, q as QuestDef]));
export const MAIN_ORDER = ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08', 'm09'];
/** Every main chapter in order of play. */
export const STORY_ORDER = [...MAIN_ORDER, ...EXPANSION_ORDER];
export const ROUTE_TARGETS = ['hollis', 'wade', 'ezra', 'june', 'ines', 'amos'];
