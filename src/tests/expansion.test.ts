import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCENTS, SOUNDS } from '../app/Audio';
import { serialize, validateSave } from '../systems/SaveSystem';
import { FOLK } from '../content/folk';
import { NODES, TOPICS, dynamicNode } from '../content/dialogues';
import { ENCOUNTERS } from '../content/encounters';
import { EXPANSION_ORDER } from '../content/frontier';
import { NEW_OBJECTS, NEW_QUESTS } from '../content/frontierKit';
import { JOB_IDS, SIDE_IDS } from '../content/frontierSide';
import { INNS } from '../content/inns';
import { ITEMS, SHOPS, WEAPONS } from '../content/items';
import { NPCS } from '../content/npcs';
import { OBJECTS } from '../content/objects';
import { QUESTS, type Marker } from '../content/quests';
import { CHANGES } from '../content/changes';
import { BOAT_STOPS, STAGE_STOPS } from '../content/travel';
import { expansionEnding } from '../content/expansionEndings';
import { EXPANSION_START, newGameState, type ExpansionState, type GameState } from '../state';
import { Sim } from '../systems/Sim';
import { BUILDINGS, buildingById } from '../world/layout';
import { LANDMARKS } from '../world/landmarks';
import { PLACES } from '../world/places';
import { POIS } from '../world/worldDefinition';
import { Bot, DT, nav, world } from './bot';
import { NO_INTENT } from '../systems/types';

/** A finished original campaign with a chosen ending. */
export function finished(ending: 'zora' | 'zakon' | 'bez_mira' | 'vlastiti_put' = 'zora'): GameState {
  const s = newGameState(5), g = new Sim(world, nav, s);
  for (const id of ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08', 'm09']) Object.assign(g.s.quests[id]!, { status: 'completed', stageId: '', rewardClaimed: true });
  Object.assign(s.campaign, { evidenceIds: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'], safeGroup: true, protectedWitness: true, confrontationOutcome: ending === 'bez_mira' ? 'revenge' : 'exposed', partner: 'public', finalEvidenceRecipient: 'public', campaignCompleted: true, endingId: ending });
  for (const e of ['eleanor', 'josiah', 'hannah', 'daniel', 'pearl']) s.escort[e] = 'safe';
  for (const id of ['gate_main', 'gate_side']) s.world.flags[id] = true;
  s.trackedQuest = ''; s.world.timeMinutes = 600; s.reputation.community = 40; s.reputation.law = 25;
  return s;
}
type Pick = (texts: string[], node: string) => number;
/** Fulfils objectives through the same interactions a player uses, moving between them by setting the position. */
class Runner {
  g: Sim; steps = 0; log: string[] = [];
  constructor(s: GameState, public pick: Pick = () => 0) { this.g = new Sim(world, nav, s); this.tick(); }
  tick(n = 1) { for (let i = 0; i < n; i++) this.g.update(DT, NO_INTENT); }
  put(x: number, z: number) { this.g.dismountForce(); this.g.teleport(x, z); }
  /** Answers until the conversation closes. */
  finish() { for (let k = 0; k < 40 && this.g.dialogue; k++) { const c = this.g.choices(), ok = c.map((q, i) => [q, i] as const).filter(([q]) => !q.why); if (!ok.length) throw new Error('Stuck in ' + this.g.dialogue.id); const id = this.g.dialogue.id, w = this.pick(ok.map(([q]) => String(q.c.t)), id); this.g.choose(ok[Math.min(w, ok.length - 1)]![1]); } if (this.g.dialogue) throw new Error('Endless conversation ' + this.g.dialogue.id); }
  objective(q: string, id: string) {
    const g = this.g, st = QUESTS[q]!.stages.find((s) => s.id === g.s.quests[q]!.stageId)!, o = st.objectives.find((x) => x.id === id)!, m = o.marker!;
    if ('npc' in m) {
      for (const h of [10, 14, 19, 8]) { const a = g.actor(m.npc); if (a && !a.hidden) break; g.passTime(g.hoursUntil(h), false); this.tick(2); }
      const a = g.actor(m.npc); if (!a || a.hidden) throw new Error(`${q}: ${m.npc} is never available`);
      this.put(a.x, a.z); if (g.s.player.position && Math.hypot(g.s.player.position.x - a.x, g.s.player.position.z - a.z) > 3) throw new Error(`${q}: cannot stand next to ${m.npc}`);
      g.talkTo(a); const cs = g.choices(), i = cs.findIndex((c) => !c.why && c.c.to === `${q}_${id}`), j = i >= 0 ? i : cs.findIndex((c) => String(c.c.t).startsWith('◆'));
      if (j < 0) throw new Error(`${q}/${id}: ${m.npc} offers nothing: ${cs.map((c) => c.c.t).join(' | ')}`); g.choose(j); this.finish();
    } else if ('obj' in m) {
      const ob = OBJECTS.find((x) => x.id === m.obj)!; if (ob.if && !ob.if(g)) throw new Error(`${q}/${id}: ${m.obj} is not there`);
      const spot = nearObj(ob); if (!spot) throw new Error(`${q}/${id}: ${m.obj} cannot be reached`); this.put(...spot);
      const p = g.s.player; p.yaw = Math.atan2(ob.x - p.position.x, ob.z - p.position.z); const t = g.target(); if (t?.kind !== 'obj' || t.obj.id !== ob.id) throw new Error(`${q}/${id}: E targets ${t?.label} instead of ${ob.name}; want ${spot} at ${p.position.x},${p.position.z}; ${g.dialogue?.id} ${g.downed} ${!!g.transition} ${p.mounted}; ${world.buildingAt(p.position.x, p.position.z)?.id} obj ${ob.x},${ob.z}`);
      g.interact(); this.finish();
    } else if ('poi' in m) { const p = POIS.find((x) => x.id === m.poi)!; this.put(...p.safe); this.tick(40); }
    else if ('enc' in m) { const e = ENCOUNTERS[m.enc]!; this.put(e.x + 8, e.z + 8); this.tick(30); g.clearEncounter(m.enc, true); this.tick(2); }
    this.tick(3); this.steps++;
  }
  quest(q: string, optional = false) {
    for (let k = 0; k < 60; k++) {
      const p = this.g.s.quests[q]!; if (p.status !== 'active') return;
      const st = this.g.quests.stage(p)!, o = [...st.objectives].sort((a, b) => Number(!!b.optional) - Number(!!a.optional)).filter((x) => !this.g.quests.isDone(p, x) && (optional || !x.optional)); if (!o.length) throw new Error(`${q}/${st.id} has nothing left to do`);
      const alt = st.any ? o[this.pick(o.map((x) => x.desc), `${q}/${st.id}`) % o.length]! : o[0]!; this.log.push(`${q}/${st.id}/${alt.id}`); this.objective(q, alt.id);
    }
    throw new Error(q + ' never ends');
  }
  accept(q: string) { const d = QUESTS[q]!; for (const h of [10, 14, 8]) { const a = this.g.actor(d.giver); if (a && !a.hidden) break; this.g.passTime(this.g.hoursUntil(h), false); this.tick(2); } const a = this.g.actor(d.giver)!; this.put(a.x, a.z); this.g.talkTo(a); const i = this.g.choices().findIndex((c) => c.c.to === q + '_offer'); if (i < 0) throw new Error(`${q}: ${d.giver} does not offer it`); this.g.choose(i); this.g.choose(0); expect(this.g.active(q), q + ' started').toBe(true); this.g.closeDialogue(); }
}
/** A walkable place inside reach of an object, in the same room. */
const nearObj = (o: { x: number; z: number; id: string }): [number, number] | undefined => { const b = world.buildingAt(o.x, o.z)?.id; for (const r of [0.9, 1.2, 1.6, 2]) for (let i = 0; i < 16; i++) { const x = o.x + Math.cos(i * 0.393) * r, z = o.z + Math.sin(i * 0.393) * r; if (world.walkable(x, z, 0.5) && world.buildingAt(x, z)?.id === b) return [x, z]; } return undefined; };

describe('content', () => {
  it('has unique identifiers and names', () => {
    const uniq = (l: string[], w: string) => expect(l.filter((x, i) => l.indexOf(x) !== i), w).toEqual([]);
    uniq(NPCS.map((n) => n.id), 'npc'); uniq(FOLK.map((n) => n.id), 'folk'); uniq(OBJECTS.map((o) => o.id), 'objects'); uniq(NEW_QUESTS.map((q) => q.id), 'quests'); uniq(PLACES.map((p) => p.id), 'places'); uniq(BUILDINGS.map((b) => b.id), 'buildings'); uniq(LANDMARKS.map((b) => b.id), 'landmarks');
    uniq([...NPCS, ...FOLK].map((n) => n.name), 'names');
  });
  it('resolves every reference', () => {
    const npc = new Set([...NPCS, ...FOLK].map((n) => n.id).concat('juniper')), obj = new Set(OBJECTS.map((o) => o.id)), poi = new Set(POIS.map((p) => p.id)), bad: string[] = [];
    const mark = (m: Marker | undefined, w: string) => { if (!m) return; if ('npc' in m && !npc.has(m.npc)) bad.push(w + ' npc ' + m.npc); if ('obj' in m && !obj.has(m.obj)) bad.push(w + ' obj ' + m.obj); if ('poi' in m && !poi.has(m.poi)) bad.push(w + ' poi ' + m.poi); if ('enc' in m && !ENCOUNTERS[m.enc]) bad.push(w + ' enc ' + m.enc); };
    for (const q of Object.values(QUESTS)) { if (q.giver !== 'board' && !npc.has(q.giver)) bad.push(q.id + ' giver'); for (const p of q.prereq) if (!QUESTS[p]) bad.push(q.id + ' prereq'); const ids = q.stages.map((s) => s.id); if (new Set(ids).size !== ids.length) bad.push(q.id + ' stages'); for (const s of q.stages) { if (typeof s.next === 'string' && !ids.includes(s.next)) bad.push(q.id + ' next ' + s.next); if (!s.objectives.some((o) => !o.optional)) bad.push(q.id + '/' + s.id + ' empty'); for (const o of s.objectives) mark(o.marker, q.id); } }
    for (const [id, n] of Object.entries(NODES)) { if (n.who !== 'x' && /^[a-z]+$/.test(n.who) && !npc.has(n.who)) bad.push(id + ' speaker ' + n.who); for (const c of n.choices) if (c.to && !NODES[c.to] && !c.to.includes(':')) bad.push(id + ' -> ' + c.to); }
    for (const t of TOPICS) { if (!npc.has(t.npc)) bad.push('topic ' + t.npc); if (!NODES[t.to]) bad.push('topic -> ' + t.to); }
    const all = new Set([...npc, ...FOLK.map((f) => f.id), 'enc_peddler']);
    for (const d of Object.values(SHOPS)) { if (!all.has(d.keeper)) bad.push('keeper ' + d.keeper); if (d.building) buildingById(d.building); for (const i of Object.keys(d.sells)) if (i !== 'ammo' && !ITEMS[i]) bad.push(d.id + ' sells ' + i); for (const w of d.weapons ?? []) if (!WEAPONS[w]) bad.push(d.id + ' weapon ' + w); }
    for (const i of Object.values(INNS)) { if (!npc.has(i.keeper)) bad.push('innkeeper ' + i.keeper); buildingById(i.building); }
    for (const n of [...NPCS, ...FOLK]) { if (!poi.has(n.poi)) bad.push(n.id + ' poi'); if (n.homeId) buildingById(n.homeId); if (n.lines.length < (n.profile || n.id.startsWith('folk_') ? 3 : 1)) bad.push(n.id + ' lines'); }
    expect(bad).toEqual([]);
  });
  it('puts every object, landmark, stop and marker where a player can stand', () => {
    const bad: string[] = [];
    for (const o of OBJECTS) if (!nearObj(o)) bad.push(`${o.id} ${o.x.toFixed(1)},${o.z.toFixed(1)}`);
    for (const p of PLACES) if (!world.freeNear(p.x, p.z, 0.5, 3)) bad.push('place ' + p.id);
    for (const s of [...Object.values(STAGE_STOPS), ...Object.values(BOAT_STOPS)]) { const q = world.freeNear(s.out[0], s.out[1], 0.6, 14); if (!q || world.poiAt(q[0], q[1])?.id !== s.poi) bad.push('stop ' + s.poi); }
    for (const e of Object.values(ENCOUNTERS)) for (const f of e.foes) if (!world.walkable(f.x, f.z, 0.4)) bad.push('foe ' + f.id);
    for (const c of CHANGES) if (!world.walkable(c.x, c.z, 0.2) && !CHANGES.some((q) => q !== c && q.x === c.x && q.z === c.z) || world.buildingAt(c.x, c.z)) bad.push(`change ${c.k} ${c.x},${c.z}`);
    expect(bad).toEqual([]);
  });
  it('can be walked to from the road, not only stood next to', () => {
    const bad: string[] = [], check = (id: string, x: number, z: number, r: number) => { const p = nav.poiFor(x, z); if (!p || p.id === 'gray_lantern') return; /* the company yard is closed by gates until the story opens them */ const s = nearObj({ x, z, id }) ?? [x, z] as [number, number], w = nav.local(p, p.safe[0], p.safe[1], s[0], s[1]), e = w?.[w.length - 1]; if (!e || Math.hypot(e[0] - x, e[1] - z) > r) bad.push(`${id} ${e ? Math.hypot(e[0] - x, e[1] - z).toFixed(1) : 'none'}`); };
    for (const o of OBJECTS) check(o.id, o.x, o.z, 3.2); for (const n of NPCS) check(n.id, n.work[0], n.work[1], 3.1); for (const p of PLACES) check(p.id, p.x, p.z, 4); for (const l of LANDMARKS) if (!nearObj({ x: l.x, z: l.z + (l.k === 'railcar' ? 1.8 : 0), id: l.id })) bad.push(l.id);
    expect(bad).toEqual([]);
  }, 60000);
  it('plays only sounds that exist, and gives each settlement its own', () => {
    const dir = 'src/', ids = new Set<string>(), walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) { if (e.name !== 'tests') walk(d + e.name + '/'); } else if (e.name.endsWith('.ts')) for (const m of fs.readFileSync(d + e.name, 'utf8').matchAll(/\bsfx\('([a-z0-9_]+)'/g)) ids.add(m[1]!); }; walk(dir);
    expect([...ids].filter((i) => !SOUNDS[i])).toEqual([]); for (const [t, l] of Object.entries(ACCENTS)) { expect(POIS.some((p) => p.id === t)).toBe(true); expect(l.filter((i) => !SOUNDS[i])).toEqual([]); } expect(new Set(Object.values(ACCENTS).map((l) => [...l].sort().join())).size).toBe(7);
  });
  it('has the promised amount of work', () => { expect(EXPANSION_ORDER.every((q) => QUESTS[q]!.main)).toBe(true); expect(SIDE_IDS.length).toBeGreaterThanOrEqual(15); for (const id of SIDE_IDS) { expect(QUESTS[id]!.stages.length, id).toBeGreaterThanOrEqual(2); expect(QUESTS[id]!.reward.money).toBeGreaterThanOrEqual(800); expect(QUESTS[id]!.reward.money).toBeLessThanOrEqual(3500); } for (const id of JOB_IDS) expect(QUESTS[id]!.repeatable).toBe(true); expect(NEW_OBJECTS.length).toBeGreaterThan(30); });
});

describe('the Frontier Accord', () => {
  it('waits for the original campaign', () => { const g = new Sim(world, nav, newGameState(3)); expect(g.s.quests['m10']!.status).toBe('locked'); expect(EXPANSION_ORDER.every((q) => g.s.quests[q]!.status === 'locked')).toBe(true); });
  const HEAR = [['A2', 'A4, A5', 'exactly as far as each']];
  const plan = (want: Record<string, string>): Pick => (t, n) => { const w = want[n]; if (w) { const i = t.findIndex((x) => x.includes(w)); if (i >= 0) return i; } if (/^m18_c\d$/.test(n)) { const i = t.findIndex((x) => HEAR[0]!.some((q) => x.includes(q))); return Math.max(0, i); } return 0; };
  const cases: [string, ExpansionState['endingId'], 'zora' | 'zakon' | 'bez_mira' | 'vlastiti_put', Record<string, string>][] = [
    ['formal and open', 'fairer', 'zora', { m18_end: 'before the court' }],
    ['formal and quiet', 'long_road', 'zakon', { m10_plan: 'Quietly', m15_copies: 'folded names folded', 'o_m15_copies': 'folded names folded', m17_plan: 'Neighbors', m12_exchange: 'middle', 'o_m12_exchange': 'middle', m18_end: 'before the court' }],
    ['negotiated', 'accord', 'vlastiti_put', { 'o_m12_exchange': 'Do not agree', m17_plan: 'Nobody', 'm16/s4': 'Helen Price', 'm14/s4': 'openly', m18_end: 'Offer terms' }],
    ['public', 'accord', 'zora', { 'm16/s4': 'Helen Price', 'm15/s1': 'Lottie', m18_end: 'Read it out' }],
    ['incomplete', 'costly', 'bez_mira', { m18_c1: 'A3', m18_c2: 'A1', m18_c3: 'did not', m18_end: 'Let the record' }],
  ];
  for (const [name, ending, first, want] of cases) it(`plays from M10 to M19: ${name}`, () => {
    const s = finished(first), before = structuredClone(s.campaign), money = s.player.moneyCents, r = new Runner(s, plan(want)), g = r.g; let ended = 0; g.bus.on('ending', () => ended++);
    expect(g.available('m10')).toBe(true); r.accept('m10');
    for (const q of EXPANSION_ORDER) { expect(g.active(q), q).toBe(true); r.quest(q, name !== 'incomplete'); expect(g.done(q), q).toBe(true); }
    expect(ended).toBe(1); expect(g.s.expansion.endingId).toBe(ending); expect(g.s.expansion.completed).toBe(true); expect([...g.s.expansion.evidenceIds].sort()).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']); expect(g.s.expansion.alliance).toBe(true);
    expect(g.s.campaign).toEqual(before); expect(g.s.player.moneyCents).toBeGreaterThanOrEqual(money + EXPANSION_ORDER.reduce((n, q) => n + QUESTS[q]!.reward.money, 0) - 1000); expect(g.s.player.moneyCents).toBeLessThanOrEqual(money + EXPANSION_ORDER.reduce((n, q) => n + QUESTS[q]!.reward.money, 0) + 2500);
    expect(CHANGES.filter((c) => c.if(g.s)).length).toBeGreaterThanOrEqual(3); expect(Object.keys(g.s.world.flags).filter((f) => f.startsWith('qi_'))).toEqual(name === 'incomplete' ? [] : ['qi_ridgebox']);
    const keys = g.s.completedRewardKeys.filter((k) => /^quest:m1/.test(k)); expect(new Set(keys).size).toBe(keys.length); r.tick(60); expect(ended).toBe(1);
  }, 30000);
  it('keeps a declined witness out of every later line', () => {
    const r = new Runner(finished(), plan({ m15_name: 'out', 'o_m15_name': 'out' })), g = r.g; r.accept('m10'); for (const q of EXPANSION_ORDER.slice(0, 7)) r.quest(q); expect(['anonymous', 'public']).toContain(g.s.expansion.witness); expect(validateSave(serialize(g.s, 'slot1')).expansion.witness).toBe(g.s.expansion.witness);
  }, 20000);
  it('survives a save and a reload in every stage', () => {
    const answer = plan({ m18_end: 'before the court' }); let r = new Runner(finished(), answer), n = 0; r.accept('m10');
    for (let k = 0; k < 400 && !r.g.s.expansion.completed; k++) {
      const q = EXPANSION_ORDER.find((x) => r.g.active(x))!, p = r.g.s.quests[q]!, st = r.g.quests.stage(p)!, o = st.objectives.find((x) => !x.optional && !r.g.quests.isDone(p, x))!; r.objective(q, o.id); n++;
      r = new Runner(validateSave(serialize(r.g.s, 'slot1')), answer);
    }
    expect(r.g.s.expansion.completed).toBe(true); expect(n).toBeGreaterThan(40); expect(new Set(r.g.s.completedRewardKeys).size).toBe(r.g.s.completedRewardKeys.length);
  }, 60000);
  it('does not start twice or pay twice', () => { const r = new Runner(finished()), g = r.g; r.accept('m10'); g.startQuest('m10'); r.quest('m10'); r.tick(60); const m = g.s.player.moneyCents; g.startQuest('m10'); r.tick(30); expect(g.done('m10')).toBe(true); expect(g.s.player.moneyCents).toBe(m); });
  it('decides endings without chance', () => { const x = EXPANSION_START(); for (const o of ['formalInquiry', 'publicExposure', 'negotiatedAccord', 'incompleteAccountability'] as const) expect(expansionEnding({ ...x, outcome: o })).toBe(expansionEnding({ ...x, outcome: o })); });
});

describe('the larger county on horseback', () => {
  it('rides a full loop through every settlement and back by another road', () => {
    const b = new Bot(finished()), g = b.g; b.maxMs = 100000; b.travel('last_ember');
    for (const id of ['copper_bend', 'juniper', 'willow_crossing', 'mercy_station', 'rivermark', 'slatewater', 'last_ember']) { b.travel(id); expect(world.poiAt(g.s.player.position.x, g.s.player.position.z, 12)?.id, id).toBe(id); expect(g.s.player.mounted).toBe(false); }
    expect(b.downs).toBe(0); expect(new Set(g.actors.map((a) => a.id)).size).toBe(g.actors.length);
  }, 100000);
  it('fights and settles the new encounters without shortcuts', () => {
    for (const [enc, quest, stage] of [['toll_men', 'notice', 'a'], ['river_camp', 'j_bounty', ''], ['m13_watchers', 'm13', '']] as const) {
      const s = finished(); if (quest === 'm13') for (const q of ['m10', 'm11', 'm12']) s.quests[q] = { ...s.quests['m09']!, status: 'completed' }; s.player.reserveAmmo = 60; const b = new Bot(s), g = b.g, e = ENCOUNTERS[enc]!; b.maxMs = 60000; g.startQuest(quest); g.setFlag('m13_watch'); expect(g.active(quest)).toBe(true); if (stage) expect(g.s.quests[quest]!.stageId).toBe(stage);
      g.teleport(e.x + 26, e.z + 20); b.wait(1); expect(g.actors.filter((a) => a.enc === enc).length).toBeGreaterThanOrEqual(2); g.enc.provoke(enc); b.fightAll(enc); expect(g.s.encounters[enc]!.status, enc).toBe('cleared'); expect(new Set(g.actors.map((a) => a.id)).size).toBe(g.actors.length);
    }
  }, 100000);
});

describe('side stories and jobs', () => {
  for (const id of [...SIDE_IDS, ...JOB_IDS]) it(`${id} can be accepted, put down, finished and paid once`, () => {
    const r = new Runner(finished()), g = r.g; r.accept(id); expect(g.quests.canAbandon(id)).toBe(true); expect(g.abandon(id)).toBe(true); expect(g.active(id)).toBe(false); expect(Object.keys(g.s.world.flags).filter((f) => f.startsWith('qi_'))).toEqual([]);
    r.accept(id); r.quest(id, true); expect(g.done(id)).toBe(true); expect(g.s.completedRewardKeys.filter((k) => k.startsWith(`quest:${id}#`)).length).toBe(1); expect(g.available(id)).toBe(false); expect(Object.keys(g.s.world.flags).filter((f) => f.startsWith('qi_'))).toEqual([]);
    if (QUESTS[id]!.repeatable) { g.passTime(60, false); r.tick(5); expect(g.available(id)).toBe(true); r.accept(id); r.quest(id, true); expect(g.s.completedRewardKeys.filter((k) => k.startsWith(`quest:${id}#`)).length).toBe(2); }
  }, 20000);
});

describe('everyday life', () => {
  it('gives every person a full conversation without dead ends', () => {
    const g = new Sim(world, nav, finished()), bad: string[] = [], met = new Set<string>();
    for (const p of POIS) { g.teleport(...p.safe); for (let i = 0; i < 90; i++) g.update(DT, NO_INTENT); g.closeDialogue(); for (const a of g.actors) {
      if (!a.def || a.kind !== 'human' || met.has(a.id)) continue; met.add(a.id);
      g.talkTo(a); if (!g.dialogue) { bad.push(a.id + ' silent'); continue; }
      const seen = new Set<string>(), go = [`hub:${a.id}`]; let options = 0;
      while (go.length) { const id = go.pop()!; if (seen.has(id)) continue; seen.add(id); const n = NODES[id] ?? dynamicNode(g, id); if (!n) { bad.push(`${a.id} -> ${id}`); continue; } const text = typeof n.text === 'function' ? n.text(g) : n.text; if ((!text && n.choices.length) || /undefined|NaN/.test(text)) bad.push(`${id}: ${text}`); const c = n.choices.filter((q) => !q.if || q.if(g)); if (id.startsWith('hub:') || id.startsWith('ask:')) options += c.length - 1; for (const q of c) if (q.to) go.push(q.to); }
      if (options < 4) bad.push(`${a.id} only ${options} options`); g.closeDialogue();
    } }
    expect(bad).toEqual([]); expect(met.size).toBeGreaterThanOrEqual(225);
  }, 30000);
  it('does not repeat an opening line within three neighbours', () => { const g = new Sim(world, nav, newGameState(9)), l = g.actors.filter((a) => a.def?.poi === 'last_ember' && a.kind === 'human').slice(0, 60).map((a) => { g.talkTo(a); const t = String(g.dialogue!.node.text); g.closeDialogue(); return t; }); let twice = 0; l.forEach((t, i) => { if (l.slice(Math.max(0, i - 2), i).includes(t)) twice++; }); expect(twice).toBe(0); });
  it('limits kindness, apologies and directions to honest effects', () => {
    const s = newGameState(9); s.reputation.community = -30; const g = new Sim(world, nav, s), l = g.actors.filter((a) => a.def?.poi === 'last_ember' && a.def.faction === 'civil' && a.kind === 'human' && !a.hidden).slice(0, 8);
    for (const a of l) { g.talkTo(a); g.openNode('worry:' + a.id); g.choose(g.choices().findIndex((c) => String(c.c.t).startsWith('I hear you'))); g.closeDialogue(); } expect(g.s.reputation.community).toBe(-28);
    for (const a of l) { g.talkTo(a); g.openNode('amend:' + a.id); const i = g.choices().findIndex((c) => String(c.c.t).startsWith('I was wrong')); if (i >= 0) g.choose(i); g.closeDialogue(); } expect(g.s.reputation.community).toBe(-26);
    g.talkTo(l[0]!); g.openNode(`way:${l[0]!.id}|doc`); g.choose(g.choices().findIndex((c) => String(c.c.t).startsWith('Mark'))); expect(g.s.waypoint).not.toBeNull();
    g.openNode('intro:' + l[0]!.id); expect(g.s.met).toEqual([l[0]!.id]); g.openNode('intro:' + l[0]!.id); expect(g.s.met.length).toBe(1);
  });
  it('answers every door, signpost, notice board and bench', () => {
    const g = new Sim(world, nav, finished()), bad: string[] = []; for (const h of [12, 23]) { g.passTime(g.hoursUntil(h), false); for (const b of BUILDINGS) if (!b.enter) { const n = dynamicNode(g, 'door:' + b.id)!, t = String(n.text); if (/undefined/.test(t) || !t) bad.push(b.id + ': ' + t); } } for (const p of world.props) { if (p.k === 'signpost') { const n = dynamicNode(g, `sign:${p.x}:${p.z}`)!; if (n.choices.length < 3) bad.push('sign ' + p.x); } } for (const p of POIS) if (p.kind !== 'wild') { const n = dynamicNode(g, 'notice:' + p.id)!; if (/undefined/.test(String(n.text))) bad.push(p.id); }
    expect(bad).toEqual([]);
    const sit = g.actors[0] && world.props.find((p) => p.k === 'bench')!; g.teleport(sit.x, sit.z + 1); const t = g.target(); expect(t?.prompt).toContain('Sit'); g.interact(); expect(g.seat).toBeTruthy(); const at = { ...g.s.player.position }; for (let i = 0; i < 60; i++) g.update(DT, NO_INTENT); expect(g.seat).toBeTruthy(); expect(g.s.player.position).toEqual(at); g.interact(); expect(g.seat).toBeNull(); expect(world.walkable(g.s.player.position.x, g.s.player.position.z, 0.4)).toBe(true);
  });
  it('charges a coach and a boat once, moves the clock once and refuses in danger', () => {
    const s = finished(), g = new Sim(world, nav, s), f = g.coachFare('last_ember', 'rivermark'), m = s.player.moneyCents, t = s.world.timeMinutes, a = STAGE_STOPS['last_ember']!; g.teleport(...a.out);
    expect(g.coach('last_ember', 'rivermark')).toBeFalsy(); expect(s.player.moneyCents).toBe(m - f.cents); expect(s.world.timeMinutes - t).toBeGreaterThanOrEqual(f.minutes - 1); expect(s.world.timeMinutes - t).toBeLessThan(f.minutes + 5); expect(world.poiAt(s.player.position.x, s.player.position.z)?.id).toBe('rivermark');
    expect(Math.hypot(g.horse().x - s.player.position.x, g.horse().z - s.player.position.z)).toBeLessThan(30);
    s.player.moneyCents = 10; expect(g.coach('rivermark', 'last_ember')).toBeTruthy(); expect(s.player.moneyCents).toBe(10); s.player.moneyCents = 5000; s.law.wantedLevel = 2; expect(g.canRide()).toBeTruthy(); expect(g.coach('rivermark', 'last_ember')).toBeTruthy(); expect(s.player.moneyCents).toBe(5000);
    s.law.wantedLevel = 0; g.teleport(...BOAT_STOPS['rivermark']!.out); expect(g.boat('rivermark', 'widows_ford')).toBeTruthy(); g.setFlag('boat_pass'); expect(g.boat('rivermark', 'widows_ford')).toBeFalsy(); expect(s.player.moneyCents).toBe(4950); expect(world.poiAt(s.player.position.x, s.player.position.z, 20)?.id).toBe('widows_ford'); expect(g.boat('widows_ford', 'rivermark')).toBeFalsy(); expect(s.player.moneyCents).toBe(4900); expect(world.poiAt(s.player.position.x, s.player.position.z, 20)?.id).toBe('rivermark');
  });
  it('leaves no profit in carrying goods between towns', () => { const g = new Sim(world, nav, finished()), bad: string[] = []; for (const d of Object.values(SHOPS)) for (const i of Object.keys(d.sells)) if (ITEMS[i]) for (const o of Object.values(SHOPS)) if (g.eco.sellPrice(i) >= g.eco.buyPrice(i, d.id) && g.eco.sellPrice(i) > 0) bad.push(`${d.id} ${i} -> ${o.id}`); expect([...new Set(bad)]).toEqual([]); });
  it('eats, sleeps, heals and buys a weapon in the new towns', () => {
    const s = finished(), g = new Sim(world, nav, s); s.player.moneyCents = 90000;
    for (const [inn, d] of Object.entries(INNS)) { if (inn === 'saloon') continue; const r = d.rooms.find((q) => !g.lodge.occupied(inn, q.id))!, m = s.player.moneyCents; expect(g.lodge.rent(inn, r.id).ok, inn).toBe(true); expect(s.player.moneyCents).toBe(m - r.priceCents); expect(g.lodge.rent(inn, r.id).ok).toBe(false); g.teleport(...g.lodge.bed(inn)!); s.player.rest = 40; s.player.hp = 50; const t = s.world.timeMinutes + s.world.dayIndex * 1440; expect(g.lodge.sleep(inn, 8).ok, inn).toBe(true); expect(s.world.timeMinutes + s.world.dayIndex * 1440 - t).toBeCloseTo(480, 0); expect(s.player.hp).toBe(100); }
    for (const n of ['tate', 'doyle', 'arnaud', 'linden', 'sato']) { s.player.hp = 40; const m = s.player.moneyCents; g.openNode('heal_' + n); g.choose(0); expect(s.player.hp, n).toBe(100); expect(s.player.moneyCents).toBe(m - 800); }
    g.passTime(g.hoursUntil(11), false); const w = SHOPS['ward_guns']!.weapons!.find((x) => !s.player.weapons.includes(x))!, m = s.player.moneyCents; expect(g.eco.buy('ward_guns', w).ok).toBe(true); expect(s.player.moneyCents).toBeLessThan(m); expect(g.eco.buy('ward_guns', w).ok).toBe(false); expect(s.player.weapons.filter((x) => x === w).length).toBe(1);
  });
  it('sends one person to another town without making a second', () => {
    const at: Record<string, string[]> = {}; for (let day = 0; day < 6; day++) { const s = finished(); s.world.dayIndex = day; s.world.timeMinutes = 660; const g = new Sim(world, nav, s); for (const t of ['last_ember', 'willow_crossing']) { g.teleport(...POIS.find((p) => p.id === t)!.safe); for (let i = 0; i < 60; i++) g.update(DT, NO_INTENT); const l = g.actors.filter((a) => a.id === 'grove'); expect(l.length).toBeLessThanOrEqual(1); if (l[0] && !l[0].hidden) (at[day] ??= []).push(world.poiAt(l[0].x, l[0].z, 30)?.id ?? 'road'); } }
    const places = new Set(Object.values(at).flat()); expect(places.has('last_ember')).toBe(true); expect(places.size).toBeGreaterThan(1);
  });
  it('makes every ending change something you can use', () => {
    const run = (e: ExpansionState['endingId']) => { const s = finished(), g = new Sim(world, nav, s); Object.assign(s.expansion, { outcome: { fairer: 'formalInquiry', accord: 'negotiatedAccord', costly: 'incompleteAccountability', long_road: 'formalInquiry' }[e || 'costly'], support: 'markets', archive: 'towns', ...(e === 'long_road' ? { sharing: 'withheld', witness: 'anonymous', inquiry: 'quiet' } : {}) }); g.setFlag('support_markets'); g.finishExpansion(); expect(s.expansion.endingId).toBe(e); return g; };
    const base = new Sim(world, nav, finished()); base.setFlag('rail_pass'); expect(run('accord').coachFare('last_ember', 'rivermark').cents).toBe(base.coachFare('last_ember', 'rivermark').cents / 2); expect(run('fairer').eco.buyPrice('meal', 'miller')).toBeLessThan(base.eco.buyPrice('meal', 'miller'));
    for (const e of ['fairer', 'accord', 'costly', 'long_road'] as const) expect(CHANGES.filter((c) => c.if(run(e).s) && !c.if(base.s)).length, e).toBeGreaterThanOrEqual(3);
  });
  it('keeps the population in the agreed range', () => { const n = (p: string) => NPCS.filter((x) => x.poi === p).length + FOLK.filter((x) => x.poi === p).length, t = Object.fromEntries(POIS.map((p) => [p.id, n(p.id)]).filter(([, c]) => c)); fs.writeFileSync('/tmp/zz_people.json', JSON.stringify({ t, named: NPCS.length, folk: FOLK.length }) + '\n' + JSON.stringify({ shops: Object.keys(SHOPS).length, inns: Object.keys(INNS).length, places: PLACES.length, objects: OBJECTS.length, quests: Object.keys(QUESTS).length, landmarks: LANDMARKS.length, changes: CHANGES.length, nodes: Object.keys(NODES).length, topics: TOPICS.length, stops: Object.keys(STAGE_STOPS).length })); expect(NPCS.length + FOLK.length).toBeGreaterThanOrEqual(225); });
});
void Bot;
