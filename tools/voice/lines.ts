/** Collects every line that somebody says in the game, with the voice that says it. Run through tools/voice/build.sh. */
import { writeFileSync } from 'node:fs';
import { NODES, TOPICS, dynamicNode, hub, news as newsOf, type Node } from '../../src/content/dialogues';
import { ENCOUNTERS } from '../../src/content/encounters';
import { BARKS, FOLK } from '../../src/content/folk';
import { NPC, NPCS, type NpcDef } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { CONCERNS, ENDING_TALK, FREIGHT_AFTER, FREIGHT_TALK, TOWN_TALK } from '../../src/content/townTalk';
import { VOICES, clipKey, isWoman, reply, spoken, stranger, voiceOf } from '../../src/content/voices';
import { recordings } from '../../src/content/persona';
import { POIS } from '../../src/world/worldDefinition';

interface Line { lineId: string; voice: string; characterId: string; text: string; context: string; tier: 1 | 2 | 3 }
const out = new Map<string, Line>();
const add = (voice: string, who: string, raw: string, context: string, tier: 1 | 2 | 3) => { const text = spoken(raw); if (!/[a-z]{2}/i.test(text) || text.length < 2) return; const lineId = clipKey(voice, text), o = out.get(lineId); if (!o || o.tier > tier) out.set(lineId, { lineId, voice, characterId: who, text, context, tier }); };
/** Texts that depend on the moment are built from literal pieces; each piece that is a sentence gets its own recording. */
const literals = (f: unknown): string[] => {
  if (typeof f === 'string') return [f]; if (typeof f !== 'function') return [];
  const s = f.toString(), l: string[] = [], re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) { const q = (m[1] ?? m[2] ?? m[3] ?? '').replace(/\\u([0-9a-f]{4})/gi, (_a, h: string) => String.fromCharCode(parseInt(h, 16))).replace(/\\(['"`\\])/g, '$1'); if (m[3] !== undefined && q.includes('${')) { for (const p of q.split(/\$\{[^}]*\}/)) for (const z of p.match(/[A-Z][^.!?]*[.!?]+["']?(?=\s|$)/g) ?? []) if (z.length > 9) l.push(z); continue; } if (/^["A-Z].*[.!?…]["']?$/s.test(q.trim()) && q.trim().length > 3) l.push(q.trim()); }
  return l;
};
const all: NpcDef[] = [...NPCS, ...FOLK], MAIN = /^m\d\d/, foes = Object.values(ENCOUNTERS).flatMap((e) => e.foes), objName = new Set(OBJECTS.map((o) => o.name));
const person = (who: string): { voice: string; id: string } | undefined => { if (NPC[who]) return { voice: voiceOf(who, NPC[who]!.look), id: who }; const f = foes.find((q) => q.name === who); if (f) return { voice: voiceOf(f.id, f.look), id: f.id }; const o = FOLK.find((q) => q.id === who); if (o) return { voice: voiceOf(who, o.look), id: who }; const v = stranger(who); return v ? { voice: v, id: who } : undefined; };
const unknown = new Set<string>(), replies = new Set<string>();
const answer = (t: unknown, ctx: string, tier: 1 | 2 | 3) => { for (const q of literals(t)) { const r = reply(q); if (r) { replies.add(q); add('elias', 'elias', r, ctx, tier); } } };
const visit = (id: string, d: Node, tier: 1 | 2 | 3) => {
  const p = person(d.who); if (!p) { if (!objName.has(d.who)) unknown.add(d.who); return; }
  const texts = literals(d.text); for (const t of texts) add(p.voice, p.id, t, id, tier); for (const c of d.choices) answer(c.t, id, tier);
};
for (const [id, d] of Object.entries(NODES)) visit(id, d, MAIN.test(id) ? 1 : 2);
for (const t of TOPICS) answer(t.t, t.to, t.main ? 1 : 2);
// Everyday talk: only the voices that live in a town need its shared lines
const news = literals((dynamicNode as unknown as { toString(): string })), hubLines = literals(hub);
const NEWS = literals(newsOf), PLAIN = [...news.filter((q) => /^(Ask away|Where do you want|A few people have been|Not today\. Try|It helped to say|Words are cheap|You said your piece)/.test(q)), ...hubLines.filter((q) => /^(Not here\.|Folks are saying|Elias! You're)/.test(q))];
for (const d of all) {
  const v = voiceOf(d.id, d.look), k = POIS.find((q) => q.id === d.poi), town = TOWN_TALK[d.poi] ? d.poi : k && (k.kind === 'farm' || k.id === 'halfway') ? 'farm' : 'last_ember', named = NPCS.includes(d), tier = named ? 2 : 3;
  for (const t of d.lines) add(v, d.id, t, 'greeting', tier); if (d.night) add(v, d.id, d.night, 'greeting at night', tier);
  for (const t of [...TOWN_TALK[town]!, ...CONCERNS[town]!, FREIGHT_TALK[town]!, ...Object.values(FREIGHT_AFTER), ...Object.values(ENDING_TALK).flat(), ...PLAIN, ...NEWS]) add(v, d.id, t, 'talk of ' + town, 3);
  const o = (dynamicNode as (g: unknown, k: string) => Node | undefined)({ actor: () => ({ def: d }), s: { met: [], topics: [], cooldowns: {}, world: {} }, heard: [], hear: (t: string) => t, talkCount: () => 0 }, 'intro:' + d.id); if (o) add(v, d.id, o.text as string, 'introduction', tier);
}
for (const t of literals(dynamicNode).concat(["Tell me about this town."])) if (/^(Something else|Goodbye|Where would I|Mark it|Where else|Give me half|I hear you|I was wrong|Where can I settle|Never mind|Put \$3|Share a|Tell me)/.test(t)) answer(t, 'everyday talk', 2);
for (const t of ['Introduce yourself.', 'What is it like out here?', 'Can you give me directions?', 'Is there any work around here?', 'Any news?', 'Is something troubling you?', 'I would like to make amends.', 'Let me ask you something.', 'Show me your goods.', 'Goodbye.', 'A bed for the night', 'Something to eat', 'A general store', 'A doctor', 'A stable', 'A gunsmith', 'The sheriff or the court', 'The post office or the stage', ...POIS.map((p) => `Tell me about ${p.name}.`)]) answer(t, 'everyday talk', 2);
for (const l of Object.values(BARKS)) for (const t of l) for (const v of ['m1', 'm2', 'm3', 'm4', 'm5', 'w1', 'w2', 'w3', 'w4']) add(v, 'passer-by', t, 'remark in passing', 3);
for (const [v, t, what] of recordings(Object.keys(VOICES) as (keyof typeof VOICES)[])) add(v, v === 'elias' ? 'elias' : 'everyday', t, what, 3);
void isWoman;
const L = [...out.values()], chars = (q: Line[]) => q.reduce((a, l) => a + l.text.length, 0);
writeFileSync(process.env['OUT']!, JSON.stringify({ voices: VOICES, lines: L }));
console.log('lines', L.length, 'chars', chars(L), 'hours', (chars(L) / 14.5 / 3600).toFixed(2)); for (const t of [1, 2, 3]) { const q = L.filter((l) => l.tier === t); console.log(' tier', t, q.length, chars(q)); }
console.log('elias', L.filter((l) => l.voice === 'elias').length); console.log('no voice for:', [...unknown].join(' | ')); if (process.env['SHOW']) console.log([...replies].slice(0, 900).join('\n'));
