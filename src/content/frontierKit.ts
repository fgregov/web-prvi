import type { Sim } from '../systems/Sim';
import { L } from '../world/layout';
import type { Choice, Node, Topic } from './dialogues';
import type { ObjDef } from './objects';
import type { Marker, Objective, QuestDef, Stage } from './quests';

/**
 * Small authoring kit for the 1.2 stories. One entry describes an objective together with the conversation or
 * object that fulfils it, so a stage can never ask for something the world does not contain.
 */
export const NEW_NODES: Record<string, Node> = {};
export const NEW_TOPICS: Topic[] = [];
export const NEW_OBJECTS: ObjDef[] = [];
export const NEW_QUESTS: QuestDef[] = [];
export const NEW_ITEMS: Record<string, [string, string]> = {};
/** Items and flags that belong to one job and go away when it is abandoned. */
export const QUEST_FLAGS: Record<string, string[]> = {};

export type Ctx = { q: string; s: string; main: boolean };
export type Goal = (c: Ctx) => Objective;
export interface Ans { t: string; say?: Node['text']; fx?: (g: Sim) => void; if?: Choice['if']; need?: Choice['need']; /** Only talk: the objective stays open. */ stay?: boolean }
export const node = (id: string, who: string, text: Node['text'], choices: Choice[]) => { if (NEW_NODES[id]) throw new Error('Duplicate node ' + id); NEW_NODES[id] = { who, text, choices }; };
export const inside = (b: string, x: number, z: number): [number, number] => L(b, x, z);

const answers = (id: string, who: string, back: string, emit: string, a: Ans[]): Choice[] => a.map((r, i): Choice => {
  const done = (g: Sim) => { r.fx?.(g); if (!r.stay) g.emit(emit); }, base = { t: r.t, ...(r.if ? { if: r.if } : {}), ...(r.need ? { need: r.need } : {}) };
  if (r.say === undefined) return { ...base, fx: done };
  node(`${id}_${i}`, who, r.say, [r.stay ? { t: 'I see.', fx: r.fx ?? (() => undefined), to: back } : { t: 'Good.', fx: done }]);
  return { ...base, to: `${id}_${i}` };
});
type X = Partial<Pick<Objective, 'optional' | 'n' | 'done'>>;
/** A conversation with a named person. */
export const talk = (npc: string, key: string, desc: string, label: string, text: Node['text'], a: Ans[], x: X = {}): Goal => (c) => {
  const id = `${c.q}_${key}`, on = `talk:${npc}:${id}`;
  node(id, npc, text, answers(id, npc, id, on, a));
  NEW_TOPICS.push({ npc, t: label, if: (g) => g.stage(c.q, c.s) && !g.quests.goalDone(c.q, key), to: id, main: c.main });
  return { id: key, on, desc, marker: { npc }, ...x };
};
/** Something in the world to examine, take, mend or carry. */
export const exam = (key: string, desc: string, name: string, at: [number, number], model: ObjDef['model'], prompt: string, text: Node['text'], a: Ans[] = [{ t: 'Move on.' }], x: X & { y?: number } = {}): Goal => (c) => {
  const id = `${c.q}_${key}`, nid = 'o_' + id, { y, ...rest } = x;
  node(nid, name, text, answers(nid, name, nid, 'obj:' + id, a));
  NEW_OBJECTS.push({ id, name, prompt, x: at[0], z: at[1], ...(y !== undefined ? { y } : {}), model, main: true, if: (g) => g.stage(c.q, c.s) && !g.quests.goalDone(c.q, key), use: (g) => g.openNode(nid) });
  return { id: key, on: 'obj:' + id, desc, marker: { obj: id }, ...rest };
};
export const goTo = (poi: string, desc: string, x: X = {}): Goal => () => ({ id: 'go_' + poi, on: 'loc:' + poi, desc, marker: { poi }, ...x });
export const event = (id: string, on: string, desc: string, marker: Marker, x: X = {}): Goal => () => ({ id, on, desc, marker, ...x });

export interface StageSpec { text: string; goals: Goal[]; next?: string | ((g: Sim) => string); any?: boolean; enter?: (g: Sim) => void; done?: (g: Sim) => void; checkpoint?: boolean }
export interface QuestSpec {
  id: string; title: string; desc: string; giver: string; prereq?: string[]; auto?: boolean; main?: boolean; repeatable?: boolean; cooldown?: number;
  /** Conversation that offers the job. Omitted for chapters that begin by themselves. */
  offer?: { npc?: string; label: string; text: string; yes: string; no?: string; if?: (g: Sim) => boolean };
  /** Quest items: flag -> [name, description]. */
  items?: Record<string, [string, string]>;
  stages: Record<string, StageSpec>; money: number; reward: string; fx?: (g: Sim) => void;
}
export function quest(d: QuestSpec): void {
  const main = !!d.main, ids = Object.keys(d.stages);
  const stages = ids.map((id, i): Stage => { const s = d.stages[id]!, next = s.next ?? ids[i + 1];
    return { id, text: s.text, objectives: s.goals.map((f) => f({ q: d.id, s: id, main })), ...(next ? { next } : {}), ...(s.any ? { any: true } : {}), ...(s.enter ? { onEnter: s.enter } : {}), ...(s.done ? { onComplete: s.done } : {}), ...(s.checkpoint ? { checkpoint: true } : {}) }; });
  NEW_QUESTS.push({ id: d.id, title: d.title, main, desc: d.desc, giver: d.giver, prereq: d.prereq ?? [], ...(d.auto ? { auto: true } : {}), ...(d.repeatable ? { repeatable: true, cooldown: d.cooldown ?? 1440 } : {}), stages, reward: { money: d.money, text: d.reward, ...(d.fx ? { fx: d.fx } : {}) } });
  if (d.items) { Object.assign(NEW_ITEMS, d.items); QUEST_FLAGS[d.id] = Object.keys(d.items); }
  const f = d.offer; if (!f) return;
  const npc = f.npc ?? d.giver;
  node(d.id + '_offer', npc, f.text, [{ t: f.yes, fx: (g) => g.startQuest(d.id) }, { t: f.no ?? 'Not right now.' }]);
  NEW_TOPICS.push({ npc, t: f.label, if: (g) => g.available(d.id) && (!f.if || f.if(g)), to: d.id + '_offer', main });
}
