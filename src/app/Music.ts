import { PIANOS, type Piano } from '../content/stations';
import { dist2 } from '../core/math';
import { hashStr } from '../core/rng';
import { doorPoint } from '../world/layout';
import { fileUrl } from '../render/material';
import { keyX, type Playing } from '../render/parlour';
import type { Sim } from '../systems/Sim';
import type { AudioBus, Clip } from './Audio';
import type { Settings } from './Settings';

interface Track { name: string; file: string; seconds: number; notes: number[] }
const EARSHOT = 58;

/**
 * The piano of the nearest saloon. Music exists only while a pianist sits at the instrument and plays; it comes from the
 * place of the piano, is dull behind walls, and the same notes that are heard move the keys and the hands.
 */
export class Music {
  private tracks: Track[] = []; private loading: Promise<void> | null = null; private bufs = new Map<string, Promise<AudioBuffer>>();
  private at: Piano | null = null; private n = 0; private t = 0; private gap = 2; private clip: Clip | null = null; private wait = false; private token = 0; private idx = 0; private hands = { lx: 0.28, rx: -0.22, ll: 0, rl: 0 }; private down = new Set<number>(); private live = false;
  constructor(private audio: AudioBus, private set: () => Settings) {}
  load() { this.loading ??= fetch(fileUrl('music/tracks.json')).then((r) => r.json()).then((l: Track[]) => { this.tracks = l; }).catch(() => undefined); return this.loading; }
  private get track(): Track | undefined { return this.at && this.tracks.length ? this.tracks[(hashStr(this.at.building) + this.n) % this.tracks.length] : undefined; }
  reset() { this.halt(0.1); this.at = null; this.live = false; this.gap = 2; }
  private halt(fade: number) { this.token++; this.clip?.stop(fade); this.clip = null; this.wait = false; }
  /** The piece, its place and whether it is heard; for tests and the developer view. */
  get state() { return { building: this.at?.building ?? '', playing: this.live && this.gap <= 0, track: this.track?.name ?? '', t: this.t, heard: !!this.clip && !this.clip.done }; }
  update(g: Sim, dt: number, held: boolean, inside: string | undefined) {
    const p = g.s.player.position, near = PIANOS.map((q) => ({ q, d: dist2(q.x, q.z, p.x, p.z) })).sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > EARSHOT) { if (this.at) this.reset(); return; }
    if (this.at !== near.q) { this.halt(0.4); this.at = near.q; this.n = g.s.world.dayIndex * 5 + Math.floor(g.hour()); this.t = 0; this.gap = 1.5; }
    if (held) { this.halt(0.12); return; }
    const who = g.actors.find((a) => a.station === this.at!.station && a.act === 'piano' && a.st === 'idle' && !a.path.length && !a.hidden && !g.dialogueWith(a.id) && dist2(a.x, a.z, this.at!.x, this.at!.z) < 1);
    this.live = !!who; if (!who) { if (this.clip || this.wait) this.halt(0.5); this.down.clear(); if (this.gap < 1.5) this.gap = 1.5; return; }
    const tr = this.track; if (!tr) return;
    if (this.gap > 0) { this.gap -= dt; this.down.clear(); if (this.gap <= 0 && this.t >= tr.seconds - 0.5) { this.t = 0; this.n++; } return; }
    const s = this.set(), can = !s.mute && s.master > 0 && s.music > 0 && this.audio.ready;
    if (!can && this.clip) this.halt(0.1);
    if (can && !this.clip && !this.wait) { const tk = ++this.token; this.wait = true; void this.buffer(tr.file).then((b) => { if (tk !== this.token) return; this.wait = false; const c = this.audio.clip(b, 'music', { from: Math.min(this.t, b.duration - 0.1), far: 40 }); if (c) { this.clip = c; this.seat(p, inside, true); } }).catch(() => { this.wait = tk === this.token; }); }
    if (this.clip) { this.t = this.clip.time; this.seat(p, inside); } else this.t += dt;
    if (this.t >= tr.seconds - 0.4) { this.halt(0.3); this.t = tr.seconds; this.gap = 6 + (hashStr(tr.name + this.n) % 9); this.down.clear(); return; }
    this.finger(tr, dt);
  }
  private buffer(f: string): Promise<AudioBuffer> { let b = this.bufs.get(f); if (!b) { b = fetch(fileUrl('music/' + f)).then((r) => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }).then((a) => this.audio.decode(a)); this.bufs.set(f, b); b.catch(() => this.bufs.delete(f)); if (this.bufs.size > 2) this.bufs.delete(this.bufs.keys().next().value!); } return b; }
  /** Inside the room the piano is clear and close; outside it reaches the ear through the walls, or through the door when standing near it. */
  private seat(p: { x: number; z: number }, inside: string | undefined, now = false) {
    const at = this.at!, c = this.clip!; if (inside === at.building) { c.place(at.x, at.z, 0.95, 0, 0.42, now); return; }
    const [dx, dz] = doorPoint(at.building, 0.2), d = dist2(dx, dz, p.x, p.z), k = Math.max(0, 1 - d / 9); c.place(at.x, at.z, 0.34 + k * 0.3, inside ? 0.86 : 0.7 - k * 0.28, 0, now);
  }
  private finger(tr: Track, dt: number) {
    const now = this.t * 100 - 3, N = tr.notes; if ((N[this.idx * 4] ?? 0) > now || this.idx * 4 >= N.length) this.idx = 0; while (this.idx * 4 < N.length && N[this.idx * 4]! < now - 450) this.idx++;
    this.down.clear(); const goal = [{ x: 0, n: 0, hit: 0 }, { x: 0, n: 0, hit: 0 }];
    for (let i = this.idx * 4; i < N.length && N[i]! < now + 34; i += 4) { const on = N[i]!, off = on + N[i + 1]!, m = N[i + 2]!, h = goal[N[i + 3]!]!; if (off < now) continue; if (on <= now) this.down.add(m); const w = on <= now ? 1.6 : 1; h.x += keyX(m) * w; h.n += w; if (on > now && on < now + 16) h.hit = Math.max(h.hit, (on - now) / 16); }
    const k = Math.min(1, dt * 13), H = this.hands; if (goal[0]!.n) H.lx += (goal[0]!.x / goal[0]!.n - H.lx) * k; if (goal[1]!.n) H.rx += (goal[1]!.x / goal[1]!.n - H.rx) * k; H.ll += ((goal[0]!.n ? goal[0]!.hit * 0.16 : 0.14) - H.ll) * k; H.rl += ((goal[1]!.n ? goal[1]!.hit * 0.13 : 0.14) - H.rl) * k;
  }
  /** Hands and keys, or nothing while the pianist rests. */
  get view(): Playing | undefined { return this.live && this.gap <= 0 && this.at ? { building: this.at.building, station: this.at.station, down: this.down, hands: this.hands } : undefined; }
}
