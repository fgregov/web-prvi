import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Music } from '../app/Music';
import { defaults } from '../app/Settings';
import { CARD_TABLES, PIANOS } from '../content/stations';
import { newGameState } from '../state';
import { Sim } from '../systems/Sim';
import { NO_INTENT } from '../systems/types';
import { DT, nav, world } from './bot';

/* What goes on in the saloons, watched over whole games instead of single frames. */
const at = (x: number, z: number, minutes: number) => { const s = newGameState(3); s.world.timeMinutes = minutes; s.player.position = { x, y: 0, z }; return new Sim(world, nav, s); };
const tables = JSON.parse(fs.readFileSync(new URL('../../public/music/tracks.json', import.meta.url), 'utf8')) as { name: string; file: string; seconds: number; notes: number[] }[];

describe('card tables', () => {
  it('play whole rounds with real cards, and nobody ever holds a card twice', () => {
    const def = CARD_TABLES.find((t) => t.building === 'saloon')!, g = at(def.x + 3, def.z + 3, 20 * 60), seen = new Set<string>(); let rounds = 0, tricks = 0, last = '';
    for (let i = 0; i < 150 / DT; i++) {
      g.update(DT, NO_INTENT); const t = g.tables.tables.get(def.id); if (!t) continue;
      const cards = [...t.seats.flatMap((s) => s.hand), ...t.down.map((d) => d.card)]; if (new Set(cards).size !== cards.length || cards.some((c) => c < 0 || c > 51)) throw new Error('Card dealt twice: ' + cards);
      for (const s of t.seats) if (s.hand.length > 4) throw new Error('Too many cards'); if (t.phase !== last) { if (t.phase === 'take') tricks++; if (t.phase === 'show') { rounds++; expect(t.seats.reduce((n, s) => n + s.tricks, 0)).toBe(4); expect(t.seats.every((s) => !s.hand.length)).toBe(true); expect(t.seats[t.winner]!.tricks).toBe(Math.max(...t.seats.map((s) => s.tricks))); } last = t.phase; seen.add(last); }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['deal', 'play', 'take', 'show', 'rest'])); expect(rounds).toBeGreaterThan(0); expect(tricks).toBeGreaterThanOrEqual(rounds * 4);
  });
  it('stop without a trace when somebody gets up, and when the player leaves', () => {
    const def = CARD_TABLES.find((t) => t.building === 'saloon')!, g = at(def.x + 3, def.z + 3, 20 * 60); let t = g.tables.tables.get(def.id); for (let i = 0; i < 60 / DT && t?.phase !== 'play'; i++) { g.update(DT, NO_INTENT); t = g.tables.tables.get(def.id); }
    expect(t!.phase).toBe('play'); const ids = t!.seats.map((s) => s.id), a = g.actor(ids[0]!)!; a.x += 1.5; g.tables.update(DT); expect(t!.seats).toEqual([]); expect(ids.every((id) => !g.actor(id)!.beat)).toBe(true);
    g.s.player.position.x += 300; g.tables.update(DT); expect(g.tables.tables.size).toBe(0);
  });
  it('cost and pay nothing', () => { const def = CARD_TABLES[0]!, g = at(def.x + 3, def.z + 3, 20 * 60); for (let i = 0; i < 2 / DT; i++) g.update(DT, NO_INTENT); const money = g.s.player.moneyCents; for (let i = 0; i < 40 / DT; i++) g.update(DT, NO_INTENT); expect(g.s.player.moneyCents).toBe(money); });
});

(globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/' };

describe('saloon piano', () => {
  const setup = () => {
    let made = 0, live = 0; const clip = () => { made++; live++; const c = { time: 0, done: false, place() { /* position only */ }, stop() { if (!c.done) { c.done = true; live--; } } }; return c; };
    const bus = { ready: true, decode: async () => ({}), clip }, set = defaults(); const m = new Music(bus as never, () => set); (m as unknown as { tracks: unknown; loading: unknown }).tracks = tables;
    return { m, set, bus, count: () => ({ made, live }) };
  };
  const p = PIANOS.find((q) => q.building === 'saloon')!;
  it('sounds only while somebody sits and plays, and moves the keys that are in the piece', async () => {
    const old = globalThis.fetch; globalThis.fetch = (async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })) as never;
    try {
      const { m, set, count } = setup(), g = at(p.x + 2, p.z + 2, 18.5 * 60), keys = new Set<number>(); let silent = 0;
      for (let i = 0; i < 40 / DT; i++) { g.update(DT, NO_INTENT); m.update(g, DT, false, 'saloon'); const c = (m as unknown as { clip: { time: number } | null }).clip; if (c) c.time += DT; if (i % 60 === 0) await new Promise((r) => setTimeout(r)); m.view?.down.forEach((k) => keys.add(k)); }
      const st = m.state, notes = tables.find((t) => t.name === st.track)!.notes; expect(st.heard).toBe(true); expect(count()).toEqual({ made: 1, live: 1 }); expect(keys.size).toBeGreaterThan(5); const all = new Set(notes.filter((_n, i) => i % 4 === 2)); for (const k of keys) expect(all.has(k)).toBe(true);
      // Mute, menu, an empty stool and the open country all end the sound
      set.music = 0; m.update(g, DT, false, 'saloon'); expect(count().live).toBe(0); set.music = 0.6; m.update(g, DT, false, 'saloon'); await new Promise((r) => setTimeout(r, 5)); m.update(g, DT, false, 'saloon'); expect(count().live).toBe(1);
      m.update(g, DT, true, 'saloon'); expect(count().live).toBe(0); m.update(g, DT, false, 'saloon'); await new Promise((r) => setTimeout(r, 5)); m.update(g, DT, false, 'saloon'); expect(count().live).toBe(1);
      const who = g.actors.find((a) => a.act === 'piano' && Math.hypot(a.x - p.x, a.z - p.z) < 1)!; who.x += 3; m.update(g, DT, false, 'saloon'); expect(count().live).toBe(0); expect(m.view).toBeUndefined(); who.x -= 3;
      g.s.player.position.x += 400; m.update(g, DT, false, undefined); expect(m.state.building).toBe(''); expect(count().live).toBe(silent = 0);
    } finally { globalThis.fetch = old; }
  });
  it('has pieces whose notes lie on a piano and inside the recording', () => { expect(tables.length).toBe(6); for (const t of tables) { expect(fs.existsSync(new URL('../../public/music/' + t.file, import.meta.url))).toBe(true); for (let i = 0; i < t.notes.length; i += 4) { expect(t.notes[i]! + t.notes[i + 1]!).toBeLessThan((t.seconds + 1) * 100); expect(t.notes[i + 2]!).toBeGreaterThanOrEqual(21); expect(t.notes[i + 2]!).toBeLessThanOrEqual(108); expect([0, 1]).toContain(t.notes[i + 3]); } } });
});
