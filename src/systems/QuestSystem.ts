import { QUEST_FLAGS } from '../content/frontierKit';
import { STORY_ORDER, QUESTS, ROUTE_TARGETS, type Marker, type Objective, type Stage } from '../content/quests';
import { SIDE_IDS } from '../content/frontierSide';
import { NPC } from '../content/npcs';
import { OBJECTS } from '../content/objects';
import { ENCOUNTERS } from '../content/encounters';
import type { QuestProgress } from '../state';
import { poiById } from '../world/worldDefinition';
import type { Sim } from './Sim';

/** Podatkovno vođen quest engine: idempotentni događaji, etape, jednokratne nagrade po instanceId. */
export class QuestSystem {
  constructor(private g: Sim) {}
  private get q() { return this.g.s.quests; }

  init() {
    for (const d of Object.values(QUESTS)) if (!this.q[d.id]) this.q[d.id] = { id: d.id, instanceId: d.id + '#1', status: 'locked', stageId: '', objectiveProgress: {}, rewardClaimed: false, choiceIds: [] };
    this.unlock();
  }
  private unlock() {
    for (const d of Object.values(QUESTS)) {
      const p = this.q[d.id]!;
      if (p.status !== 'locked' || !d.prereq.every((x) => this.q[x]?.status === 'completed')) continue;
      p.status = 'available';
      if (d.main && !d.auto) this.g.toast(`Story continues: ${NPC[d.giver]!.name} would like a word.`, 'quest');
      if (d.auto) this.start(d.id);
    }
  }
  get(id: string): QuestProgress | undefined { return this.q[id]; }
  available(id: string): boolean {
    const p = this.q[id], d = QUESTS[id];
    if (!p || !d) return false;
    if (p.status === 'available') return true;
    return p.status === 'completed' && !!d.repeatable && this.g.minutes() - (this.g.s.cooldowns['q_' + id] ?? -1e9) >= (d.cooldown ?? 0);
  }
  start(id: string) {
    const p = this.q[id], d = QUESTS[id];
    if (!p || !d || !this.available(id)) return;
    if (p.status === 'completed') {
      const n = Number(p.instanceId.split('#')[1]) + 1;
      Object.assign(p, { instanceId: `${id}#${n}`, rewardClaimed: false, objectiveProgress: {}, choiceIds: [] });
    }
    p.status = 'active';
    this.g.toast((d.main ? 'New main quest: ' : 'Job accepted: ') + d.title, 'quest');
    this.g.bus.emit('sfx', { id: 'quest' });
    const cur = this.q[this.g.s.trackedQuest];
    if (d.main || !cur || cur.status !== 'active') this.g.s.trackedQuest = id;
    this.enter(p, d.stages[0]!);
  }
  stage(p: QuestProgress): Stage | undefined { return QUESTS[p.id]?.stages.find((s) => s.id === p.stageId); }
  private enter(p: QuestProgress, s: Stage) {
    p.stageId = s.id;
    p.objectiveProgress = {};
    s.onEnter?.(this.g);
    if (s.checkpoint) this.g.requestCheckpoint(p.id + ':' + s.id);
    this.g.bus.emit('quest', { id: p.id });
    this.check(p);
  }
  isDone(p: QuestProgress, o: Objective) { return (p.objectiveProgress[o.id] ?? 0) >= (o.n ?? 1) || (o.done?.(this.g) ?? false); }

  /** set: postavlja napredak na apsolutnu vrijednost (npr. broj ljudi na sigurnom). */
  emit(topic: string, set?: number) {
    for (const p of Object.values(this.q)) {
      if (p.status !== 'active') continue;
      const s = this.stage(p);
      if (!s) continue;
      let touched = false;
      for (const o of s.objectives) if (o.on === topic && (p.objectiveProgress[o.id] ?? 0) < (o.n ?? 1)) {
        p.objectiveProgress[o.id] = Math.min(o.n ?? 1, set ?? (p.objectiveProgress[o.id] ?? 0) + 1);
        touched = true;
      }
      if (touched) { this.g.bus.emit('quest', { id: p.id }); this.check(p); }
    }
  }
  private check(p: QuestProgress) {
    const s = this.stage(p);
    if (!s || p.status !== 'active') return;
    for (const o of s.objectives) if (o.done?.(this.g)) p.objectiveProgress[o.id] = o.n ?? 1;
    if (s.any ? !s.objectives.some((o) => !o.optional && this.isDone(p, o)) : !s.objectives.every((o) => o.optional || this.isDone(p, o))) return;
    s.onComplete?.(this.g);
    const nx = typeof s.next === 'function' ? s.next(this.g) : s.next;
    const ns = nx ? QUESTS[p.id]!.stages.find((q) => q.id === nx) : undefined;
    if (ns) { this.enter(p, ns); this.g.bus.emit('sfx', { id: 'tick' }); } else this.complete(p);
  }
  private complete(p: QuestProgress) {
    const d = QUESTS[p.id]!;
    p.status = 'completed';
    this.g.s.cooldowns['q_' + p.id] = this.g.minutes();
    if (this.g.claim('quest:' + p.instanceId)) {
      p.rewardClaimed = true;
      this.g.toast('Completed: ' + d.title, 'quest');
      this.g.money(d.reward.money, d.title);
      d.reward.fx?.(this.g);
    }
    if (this.g.s.trackedQuest === p.id) this.g.s.trackedQuest = '';
    this.unlock();
    if (!this.g.s.trackedQuest) this.g.s.trackedQuest = [...STORY_ORDER, ...Object.keys(this.q)].find((x) => this.q[x]?.status === 'active') ?? '';
    this.g.bus.emit('sfx', { id: 'done' });
    this.g.bus.emit('quest', { id: p.id });
    this.g.requestCheckpoint(p.id + ':done');
  }
  routeTarget(): string {
    const n = Number(this.q['r1']?.instanceId.split('#')[1] ?? 1);
    return ROUTE_TARGETS[(n + this.g.s.world.seed) % ROUTE_TARGETS.length]!;
  }
  /** Whether one objective of the current stage is finished. */
  goalDone(q: string, id: string): boolean { const p = this.q[q], o = p && this.stage(p)?.objectives.find((x) => x.id === id); return !p || !o || this.isDone(p, o); }
  /** Side stories and jobs may be put down again; they start over from the beginning and pay only when finished. */
  canAbandon(id: string): boolean { return this.q[id]?.status === 'active' && !QUESTS[id]!.main && (id === 'r1' || id in QUEST_FLAGS || !!QUESTS[id]!.repeatable || SIDE_IDS.includes(id)); }
  abandon(id: string): boolean {
    const p = this.q[id]; if (!p || !this.canAbandon(id)) return false;
    for (const f of id === 'r1' ? ['qi_mail'] : QUEST_FLAGS[id] ?? []) this.g.setFlag(f, false);
    Object.assign(p, { status: 'available', stageId: '', objectiveProgress: {} });
    if (this.g.s.trackedQuest === id) this.g.s.trackedQuest = STORY_ORDER.find((x) => this.q[x]?.status === 'active') ?? '';
    this.g.toast('Job put down: ' + QUESTS[id]!.title + '. You can accept it again later.', 'info'); this.g.bus.emit('quest', { id });
    return true;
  }
  objDone(q: string, objId: string): boolean {
    const p = this.q[q], s = p && this.stage(p);
    const o = s?.objectives.find((x) => x.on === 'obj:' + objId);
    return !p || !o || this.isDone(p, o);
  }
  markerPos(q: string, o: Objective): [number, number] | undefined {
    const g = this.g;
    if (q === 'm02' && o.on === 'ev:E1') return this.pos({ obj: g.flag('m02_a') ? 'ledger' : 'freight' });
    if (q === 'm07' && o.id === 'gate') return g.s.campaign.lawSupport ? this.pos({ npc: 'nora' }) : this.pos({ obj: 'side_gate' });
    if (q === 'm08' && o.id === 'partner') return [532, -46];
    if (q === 'r1') return this.pos({ npc: this.routeTarget() });
    return o.marker ? this.pos(o.marker) : undefined;
  }
  private pos(m: Marker): [number, number] {
    if ('pos' in m) return m.pos;
    if ('poi' in m) { const p = poiById(m.poi); return p.safe; }
    if ('npc' in m) { const a = this.g.actor(m.npc); if (a) return [a.x, a.z]; const w = NPC[m.npc]!.work; return [w[0], w[1]]; }
    if ('enc' in m) { const a = this.g.actors.find((x) => x.enc === m.enc && x.st !== 'defeated' && x.st !== 'surrender'); const e = ENCOUNTERS[m.enc]!; return a ? [a.x, a.z] : [e.x, e.z]; }
    const o = OBJECTS.find((x) => x.id === m.obj)!;
    return [o.x, o.z];
  }
  tracked() {
    const p = this.q[this.g.s.trackedQuest];
    if (!p || p.status !== 'active') return undefined;
    const s = this.stage(p)!;
    return { def: QUESTS[p.id]!, stage: s, objectives: s.objectives.map((o) => ({ o, done: this.isDone(p, o), n: p.objectiveProgress[o.id] ?? 0, pos: this.markerPos(p.id, o) })) };
  }
}
