import { clipKey, compose, rateOf, reply, tintOf, voiceOf } from '../content/voices';
import type { Look } from '../content/npcs';
import type { Mouth } from '../render/human';
import { fileBytes, fileUrl } from '../render/material';
import { mouthAt, readTracks, trackOfText, type Track } from './visemes';
import type { AudioBus, Clip } from './Audio';
import type { Settings } from './Settings';

export interface Talker { id: string; look?: Look | undefined; at?: (() => { x: number; z: number } | undefined) | undefined }
type Phase = 'idle' | 'entering' | 'speaking' | 'awaitingChoice' | 'exiting';
interface Part { key: string; text: string }
interface Utter { who: Talker; text: string; parts: Part[]; i: number }
type Bank = { packs: number; clips: Map<string, [pack: number, off: number, len: number]> };

/**
 * Everything that is spoken. One line at a time is in the foreground; remarks of passers-by come second and give way.
 * Effects of a conversation never wait for a recording: this class only follows what the game has already decided.
 */
export class Speech {
  phase: Phase = 'idle';
  /** Raised with every new foreground line, so that a late download or an old ending can never act on a newer one. */
  token = 0;
  private queue: Utter[] = []; private now: { u: Utter; clip?: Clip; wait: number } | null = null; private side: { id: string; key: string; clip: Clip; at: Talker['at'] }[] = [];
  private bank: Bank | null = null; private loading: Promise<void> | null = null; private packs = new Map<number, Promise<ArrayBuffer>>(); private bufs = new Map<string, AudioBuffer>(); private held: { u: Utter; from: number } | null = null; private hush = false; private pending: { text: string; who: Talker } | null = null; private autoT = 0; private mime: { id: string; t: number; track: Track } | null = null; private tracks = new Map<string, Track>();
  /** Called whenever the visible state of the conversation changes. */
  onChange: () => void = () => undefined;
  /** Called when a line that needs no decision is over and the player asked for automatic progress. */
  onAuto: () => void = () => undefined;
  /** Lines started, for tests and the developer view. */
  readonly stats = { started: 0, skipped: 0, missing: 0, remarks: 0 };
  constructor(private audio: AudioBus, private set: () => Settings) {}

  async load(): Promise<void> {
    this.loading ??= fetch(fileUrl('voice/index.json')).then((r) => (r.ok ? r.json() : null)).then((j: { packs: number; clips: string } | null) => {
      if (!j) return; const clips: Bank['clips'] = new Map(); let pack = 0, off = 0;
      for (const l of j.clips.split(';')) { if (l.startsWith('#')) { pack = Number(l.slice(1)); off = 0; continue; } const [k, n] = l.split(','); if (!k) continue; clips.set(k, [pack, off, Number(n)]); off += Number(n); }
      this.bank = { packs: j.packs, clips }; void fileBytes('voice/visemes.bin').then((b) => { this.tracks = readTracks(b, [...clips.keys()]); }).catch(() => undefined);
    }).catch(() => undefined);
    return this.loading;
  }
  has = (k: string) => !!this.bank?.clips.has(k);
  /** Recorded and unrecorded lines, for the coverage view. */
  get size() { return this.bank?.clips.size ?? 0; }
  private on() { const s = this.set(); return !s.mute && s.master > 0 && this.audio.ready; }
  private async buffer(k: string): Promise<AudioBuffer> {
    const b = this.bufs.get(k); if (b) return b; const [p, o, n] = this.bank!.clips.get(k)!;
    let f = this.packs.get(p); if (!f) { f = fetch(fileUrl(`voice/p${p}.bin`)).then((r) => { if (!r.ok) throw new Error('voice pack ' + p); return r.arrayBuffer(); }); this.packs.set(p, f); f.catch(() => this.packs.delete(p)); if (this.packs.size > 14) this.packs.delete(this.packs.keys().next().value!); }
    const a = await this.audio.decode((await f).slice(o, o + n)); this.bufs.set(k, a); if (this.bufs.size > 60) this.bufs.delete(this.bufs.keys().next().value!); return a;
  }

  /* ── Foreground ── */
  /** What Elias answers. It is heard first; the next line of the other person follows it. */
  /** Recordings are used when the sentence exists; otherwise the subtitle stays alone. */
  answer(label: string, at?: Talker['at'], exact = false) { const t = exact ? label : reply(label); this.pending = t ? { text: t, who: { id: 'elias', at } } : null; }
  /** Starts the line of a new node of a conversation. */
  line(who: Talker | null, text: string) {
    const q: Utter[] = [], mk = (w: Talker, t: string) => { const parts = this.bank ? compose(t, voiceOf(w.id, w.look), this.has) : []; if (parts.some((p) => p.key)) q.push({ who: w, text: t, parts, i: 0 }); else this.stats.missing++; };
    const p = this.pending; this.pending = null; if (p) mk(p.who, p.text); if (who) mk(who, text); this.begin(q); this.mime = who && !this.queue.length ? { id: who.id, t: 0, track: trackOfText(text) } : null;
  }
  /** The conversation is over; a last answer may still be finished. */
  close(last?: { who: Talker; text: string }) {
    const p = this.pending, q: Utter[] = []; this.pending = null; if (this.bank && this.on()) for (const u of [p, last]) { if (!u) continue; const parts = compose(u.text, voiceOf(u.who.id, u.who.look), this.has); if (parts[0]?.key) q.push({ who: u.who, text: u.text, parts, i: 0 }); }
    if (q.length) { this.begin(q); this.phase = 'exiting'; } else this.stop();
  }
  private begin(q: Utter[]) {
    this.token++; this.now?.clip?.stop(0.06); this.now = null; this.held = null; this.queue = this.on() && this.set().dialogue > 0 ? q : []; this.phase = this.queue.length ? 'entering' : 'awaitingChoice'; this.autoT = 0;
    if (this.queue.length) { for (const s of this.side) s.clip.stop(0.25); this.side = []; this.audio.duck(true); } this.next();
  }
  private next(from = 0) {
    const u = this.queue[0], tk = this.token;
    if (!u) { this.now = null; this.audio.duck(false); const was = this.phase; this.phase = was === 'exiting' ? 'idle' : 'awaitingChoice'; this.onChange(); return; }
    const part = u.parts[u.i]; if (!part) { this.queue.shift(); this.next(); return; }
    if (this.phase !== 'exiting') this.phase = 'speaking'; const cur: NonNullable<Speech['now']> = { u, wait: 0 }; this.now = cur; this.onChange();
    if (!part.key) { cur.wait = 0.35 + part.text.length * 0.034; return; } // no recording for this part: leave time to read it
    void this.buffer(part.key).then((b) => {
      if (tk !== this.token || this.now !== cur) return; const c = this.audio.clip(b, 'voice', { rate: rateOf(u.who.id), from, far: 16, tint: tintOf(u.who.id) }); if (!c) { this.skip(); return; }
      this.stats.started++; cur.clip = c; this.seat(c, u.who, true); c.onend = () => { if (tk === this.token && this.now === cur) { u.i++; this.next(); } };
      const n = u.parts[u.i + 1] ?? this.queue[1]?.parts[0]; if (n?.key) void this.buffer(n.key).catch(() => undefined);
    }).catch(() => { if (tk === this.token && this.now === cur) { this.stats.missing++; u.i++; this.next(); } });
  }
  private seat(c: Clip, who: Talker, now = false) { const p = who.at?.(); if (p) c.place(p.x, p.z, 1, this.wall(p.x, p.z) * 0.6, 0.62, now); }
  /** How much of a wall stands between the listener and a point, 0…1. */
  wall: (x: number, z: number) => number = () => 0;
  /** Ends the current line. Returns false when nobody was speaking. */
  skip(): boolean { if (!this.now) return false; this.stats.skipped++; this.token++; this.now.clip?.stop(0.06); this.now = null; this.queue.shift(); this.next(); return true; }
  stop() { this.token++; this.queue = []; this.now?.clip?.stop(0.08); this.now = null; this.held = null; this.pending = null; this.mime = null; this.phase = 'idle'; this.audio.duck(false); this.onChange(); }
  reset() { this.stop(); for (const s of this.side) s.clip.stop(0.1); this.side = []; this.hush = false; }
  /** A menu or a hidden window: the line waits and continues from the same word. */
  hold(on: boolean) {
    if (on && this.phase === 'exiting' || on === this.hush) return; this.hush = on;
    if (on) { const n = this.now; if (n) { this.held = { u: n.u, from: n.clip?.time ?? 0 }; this.token++; n.clip?.stop(0.05); this.now = null; } for (const s of this.side) s.clip.stop(0.1); this.side = []; } else if (this.held) { const f = this.held.from; this.held = null; this.next(f); }
  }
  /** Who is being heard and what, for the subtitle. */
  get current(): { id: string; text: string } | null { const u = this.now?.u ?? this.held?.u; return u ? { id: u.who.id, text: u.text } : null; }
  /** Whether the whole of a text exists as a recording of this person. */
  get covered(): boolean { const u = this.now?.u ?? this.held?.u; return !!u && u.parts.every((p) => p.key); }

  /* ── Remarks in passing ── */
  remark(who: Talker, text: string): boolean {
    const k = clipKey(voiceOf(who.id, who.look), text); if (!this.on() || this.hush || this.now || this.side.length > 1 || this.set().ambientVoice <= 0 || !this.has(k)) return false; const tk = this.token;
    void this.buffer(k).then((b) => { if (tk !== this.token || this.now || this.hush) return; const c = this.audio.clip(b, 'talk', { rate: rateOf(who.id), far: 9, tint: tintOf(who.id) }); if (!c) return; const p = who.at?.(); if (p) c.place(p.x, p.z, 0.9, this.wall(p.x, p.z), 0, true); this.stats.remarks++; this.side.push({ id: who.id, key: k, clip: c, at: who.at }); }).catch(() => undefined);
    return true;
  }
  update(dt: number) {
    if (this.mime && !this.hush && (this.mime.t += dt) > this.mime.track.end) this.mime = null;
    const n = this.now; if (n && !this.hush) { if (n.clip) this.seat(n.clip, n.u.who); else if (n.wait > 0 && (n.wait -= dt) <= 0) { n.u.i++; this.next(); } }
    for (const s of this.side) { const p = s.at?.(); if (p) { const w = this.wall(p.x, p.z); s.clip.place(p.x, p.z, 0.9 - w * 0.35, w * 0.8); } } this.side = this.side.filter((s) => !s.clip.done);
    if (this.phase === 'awaitingChoice' && this.set().autoAdvance && !this.hush) { const o = this.autoT; this.autoT += dt; if (o < 0.7 && this.autoT >= 0.7) this.onAuto(); }
  }
  /** Shape of a person's mouth right now, or nothing when they are silent. Recordings bring their own shapes; lines without one are mouthed from the words. */
  mouth(id: string): Mouth | undefined {
    const n = this.now; if (n && n.u.who.id === id) { if (!n.clip) return this.words(n.u.parts[n.u.i]?.text ?? '', id); return this.shape(n.u.parts[n.u.i]!.key, n.clip); }
    const s = this.side.find((q) => q.id === id); if (s) return this.shape(s.key, s.clip); const m = this.mime; return m && m.id === id ? mouthAt(m.track, m.t, 0.7) : undefined;
  }
  private shape(key: string, c: Clip): Mouth { const t = this.tracks.get(key), l = c.level(); return t ? mouthAt(t, c.time, l) : { jaw: l, up: l * 0.4, lo: l * 0.4, wide: 0.1, press: 0, level: l }; }
  private said = ''; private saidT = 0; private saidTrack: Track | null = null;
  private words(text: string, id: string): Mouth { const now = performance.now() / 1000; if (this.said !== id + text) { this.said = id + text; this.saidT = now; this.saidTrack = trackOfText(text); } return mouthAt(this.saidTrack!, now - this.saidT, 0.7); }
}
