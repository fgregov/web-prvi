import type { Tint } from '../content/voices';
import type { Settings } from './Settings';
import type { Gait } from '../systems/Sim';
import type { StepEvent, Surface } from '../render/Renderer';

type Osc = OscillatorType;
type Bus = 'fx' | 'horse' | 'amb' | 'talk' | 'voice' | 'music';
/** One sound event: its bus, how far it carries, how often it may repeat, and how it is synthesised. */
interface Def { bus?: Bus; far?: number; gap?: number; voices?: number; make: (v: Voice, e: Emit) => void }
interface Emit { power: number; surf: Surface; gait: Gait; pitch: number }
const MAX_VOICES = 32;

/** Nodes of a single event. Everything hangs from one gain/panner that is released when the sound ends. */
class Voice {
  constructor(private c: AudioContext, private noise: AudioBuffer, private out: AudioNode, private r: () => number) {}
  end = 0;
  private env(t: number, vol: number, dur: number, atk: number) { const g = this.c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(this.out); this.end = Math.max(this.end, t + dur); return g; }
  tone(type: Osc, f0: number, f1: number, dur: number, vol: number, at = 0, atk = 0.006) { const t = this.c.currentTime + at, o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(this.env(t, vol, dur, atk)); o.start(t); o.stop(t + dur + 0.02); }
  puff(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, at = 0, q = 0.8, atk = 0.003) { const t = this.c.currentTime + at, s = this.c.createBufferSource(), b = this.c.createBiquadFilter(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); s.connect(b); b.connect(this.env(t, vol, dur, atk)); s.start(t, this.r() * 1.5); s.stop(t + dur + 0.02); }
  /**
   * A mouth whistle: narrow breath noise around the note plus a soft, slightly unsteady tone with a scooped
   * attack, a held body with vibrato and a falling release.
   */
  whistle(f: number, vol: number) {
    const c = this.c, t = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), vib = c.createOscillator(), vg = c.createGain(), g = c.createGain(), b = c.createBiquadFilter(), n = c.createBufferSource(), ng = c.createGain(), h = c.createGain();
    const curve: [number, number][] = [[0, f * 0.78], [0.07, f * 1.02], [0.2, f], [0.3, f * 1.34], [0.52, f * 1.3], [0.66, f * 1.04], [0.86, f * 0.86]];
    for (const p of [o.frequency, b.frequency]) { p.setValueAtTime(curve[0]![1], t); for (const [a, q] of curve) p.linearRampToValueAtTime(q, t + a); }
    o2.frequency.setValueAtTime(curve[0]![1] * 2, t); for (const [a, q] of curve) o2.frequency.linearRampToValueAtTime(q * 2.01, t + a);
    vib.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.011, t + 0.4); vib.connect(vg); vg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.055); g.gain.setValueAtTime(vol, t + 0.17); g.gain.linearRampToValueAtTime(vol * 0.55, t + 0.23); g.gain.linearRampToValueAtTime(vol * 1.1, t + 0.32); g.gain.linearRampToValueAtTime(vol * 0.75, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.92);
    h.gain.value = 0.07; b.type = 'bandpass'; b.Q.value = 14; n.buffer = this.noise; ng.gain.value = 1.5;
    o.connect(g); o2.connect(h); h.connect(g); n.connect(b); b.connect(ng); ng.connect(g); g.connect(this.out);
    for (const x of [o, o2, vib]) { x.start(t); x.stop(t + 0.95); } n.start(t, this.r()); n.stop(t + 0.95); this.end = t + 0.95;
  }
  /** A whinny: a pulsing, falling voice through two throat resonances, with breath on top. */
  neigh(vol: number, k: number, long: boolean) {
    const c = this.c, t = c.currentTime, d = long ? 1.35 : 0.5, o = c.createOscillator(), am = c.createOscillator(), ag = c.createGain(), g = c.createGain(), pulse = c.createGain(), n = c.createBufferSource(), ng = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(420 * k, t); o.frequency.linearRampToValueAtTime(980 * k, t + d * 0.16); o.frequency.linearRampToValueAtTime(860 * k, t + d * 0.45); o.frequency.exponentialRampToValueAtTime(300 * k, t + d);
    am.frequency.setValueAtTime(13, t); am.frequency.linearRampToValueAtTime(8.5, t + d); ag.gain.value = 0.42; pulse.gain.value = 0.58; am.connect(ag); ag.connect(pulse.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.07); g.gain.setValueAtTime(vol * 0.85, t + d * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.buffer = this.noise; ng.gain.value = 0.35; o.connect(pulse); n.connect(ng); ng.connect(pulse);
    for (const [f, q, a] of [[950, 3.2, 0.9], [2100, 4, 0.42], [3300, 5, 0.16]] as const) { const b = c.createBiquadFilter(), w = c.createGain(); b.type = 'bandpass'; b.frequency.value = f * k; b.Q.value = q; w.gain.value = a; pulse.connect(b); b.connect(w); w.connect(g); }
    g.connect(this.out); for (const x of [o, am]) { x.start(t); x.stop(t + d + 0.02); } n.start(t, this.r()); n.stop(t + d + 0.02); this.end = t + d;
  }
}

const FOOT: Record<Surface, (v: Voice, p: number, k: number) => void> = {
  dirt: (v, p, k) => { v.puff('lowpass', 620 * k, 210, 0.08, 0.1 * p); v.puff('highpass', 2600, 3400, 0.04, 0.012 * p, 0.01); },
  dust: (v, p, k) => { v.puff('lowpass', 480 * k, 180, 0.09, 0.1 * p); v.puff('bandpass', 1700 * k, 900, 0.07, 0.02 * p, 0.012); },
  grass: (v, p, k) => { v.puff('bandpass', 1500 * k, 700, 0.11, 0.05 * p, 0, 0.7, 0.012); v.puff('lowpass', 360, 140, 0.08, 0.07 * p); },
  stone: (v, p, k) => { v.puff('bandpass', 2100 * k, 1100, 0.045, 0.11 * p, 0, 1.4); v.tone('triangle', 300 * k, 170, 0.035, 0.035 * p); },
  wood: (v, p, k) => { v.puff('lowpass', 520 * k, 170, 0.08, 0.15 * p); v.tone('sine', 128 * k, 84, 0.07, 0.1 * p); },
  water: (v, p, k) => { v.puff('bandpass', 1300 * k, 500, 0.2, 0.14 * p, 0, 0.7, 0.012); v.puff('highpass', 3000, 1800, 0.14, 0.03 * p, 0.05); },
};
const HOOF: Record<Surface, (v: Voice, p: number, k: number) => void> = {
  dirt: (v, p, k) => { v.puff('lowpass', 430 * k, 110, 0.1, 0.27 * p); v.tone('sine', 104 * k, 52, 0.09, 0.2 * p); },
  dust: (v, p, k) => { v.puff('lowpass', 360 * k, 100, 0.11, 0.25 * p); v.tone('sine', 94 * k, 50, 0.08, 0.15 * p); v.puff('bandpass', 1500, 800, 0.08, 0.02 * p, 0.015); },
  grass: (v, p, k) => { v.puff('lowpass', 310 * k, 90, 0.12, 0.24 * p); v.puff('bandpass', 1300 * k, 600, 0.12, 0.035 * p, 0.01, 0.7); v.tone('sine', 88 * k, 48, 0.08, 0.14 * p); },
  stone: (v, p, k) => { v.puff('bandpass', 1900 * k, 1200, 0.04, 0.26 * p, 0, 2.4); v.tone('triangle', 720 * k, 420, 0.05, 0.08 * p); v.tone('sine', 150 * k, 80, 0.06, 0.12 * p); },
  wood: (v, p, k) => { v.puff('lowpass', 900 * k, 220, 0.09, 0.27 * p); v.tone('sine', 176 * k, 96, 0.12, 0.24 * p); },
  water: (v, p, k) => { v.puff('bandpass', 1000 * k, 380, 0.26, 0.24 * p, 0, 0.6, 0.012); v.puff('highpass', 2600, 1600, 0.2, 0.05 * p, 0.05); },
};
const chord = (type: Osc, fs: number[], dur: number, vol: number, step: number) => (v: Voice) => fs.forEach((f, i) => v.tone(type, f, 0, dur, vol, i * step));

/** The registry. Every id the game emits is listed here; there are no audio files. */
export const SOUNDS: Record<string, Def> = {
  shot: { far: 90, make: (v) => { v.puff('lowpass', 5200, 260, 0.32, 0.75); v.tone('sine', 170, 45, 0.16, 0.5); v.puff('lowpass', 900, 120, 0.9, 0.14, 0.06); } },
  shot2: { far: 110, make: (v) => { v.puff('lowpass', 3800, 170, 0.45, 0.9); v.tone('sine', 130, 36, 0.24, 0.65); v.puff('lowpass', 700, 90, 1.2, 0.2, 0.07); } },
  reload: { make: (v) => { for (let i = 0; i < 4; i++) v.puff('bandpass', 2600, 1700, 0.05, 0.22, 0.12 + i * 0.36, 5); } },
  loaded: { make: (v) => { v.puff('bandpass', 1900, 1200, 0.06, 0.35, 0, 4); v.tone('square', 320, 180, 0.04, 0.05); } },
  empty: { make: (v) => v.puff('bandpass', 3200, 2500, 0.035, 0.3, 0, 6) },
  hurt: { make: (v) => { v.tone('sine', 150, 60, 0.22, 0.42); v.puff('lowpass', 800, 200, 0.16, 0.24); } },
  fall: { make: (v) => { v.puff('lowpass', 480, 90, 0.26, 0.42); v.puff('lowpass', 300, 80, 0.2, 0.2, 0.18); } },
  foot: { far: 14, gap: 0.05, voices: 6, make: (v, e) => FOOT[e.surf](v, 0.55 + e.power * 0.6, e.pitch) },
  hoof: { bus: 'horse', far: 26, gap: 0.02, voices: 9, make: (v, e) => HOOF[e.surf](v, 0.45 + e.power * 0.65, e.pitch) },
  whistle: { gap: 1.2, voices: 1, make: (v, e) => v.whistle(1560 * (0.97 + (e.pitch - 1) * 0.5), 0.13) },
  neigh: { bus: 'horse', far: 60, gap: 1.2, voices: 2, make: (v, e) => v.neigh(0.34, e.pitch, true) },
  snort: { bus: 'horse', far: 24, gap: 0.8, voices: 2, make: (v, e) => { v.puff('bandpass', 420 * e.pitch, 260, 0.42, 0.34, 0, 1.4, 0.03); for (let i = 0; i < 6; i++) v.puff('lowpass', 700, 300, 0.045, 0.18, 0.06 + i * 0.05); } },
  leather: { bus: 'horse', far: 12, gap: 0.12, voices: 2, make: (v, e) => { v.puff('bandpass', 620 * e.pitch, 1150, 0.14, 0.1, 0, 7, 0.03); v.puff('bandpass', 900 * e.pitch, 520, 0.12, 0.07, 0.11, 8, 0.02); } },
  stirrup: { bus: 'horse', far: 12, make: (v) => { v.puff('bandpass', 2500, 1900, 0.05, 0.12, 0, 7); v.tone('triangle', 1900, 1750, 0.09, 0.022, 0.01); v.puff('bandpass', 700, 1050, 0.16, 0.1, 0.05, 6, 0.03); } },
  mount: { bus: 'horse', far: 14, make: (v) => { v.puff('lowpass', 520, 150, 0.16, 0.3); v.puff('bandpass', 640, 1000, 0.2, 0.12, 0.05, 6, 0.03); v.puff('bandpass', 900, 600, 0.12, 0.07, 0.2, 7, 0.02); } },
  land: { far: 14, make: (v) => { v.puff('lowpass', 460, 120, 0.13, 0.32); v.puff('lowpass', 380, 110, 0.1, 0.2, 0.09); } },
  gate: { far: 24, make: (v) => { v.tone('sawtooth', 95, 70, 0.7, 0.07); v.puff('bandpass', 420, 240, 0.8, 0.25, 0, 5); } },
  door: { far: 14, gap: 0.5, make: (v, e) => { for (let i = 0; i < 5; i++) v.puff('bandpass', (480 + i * 60) * e.pitch, 420, 0.06, 0.07, i * 0.05, 9, 0.015); v.puff('lowpass', 420, 120, 0.12, 0.18, 0.34); } },
  coin: { make: (v) => [1250, 1680, 2100].forEach((f, i) => v.tone('triangle', f, f * 0.98, 0.14, 0.07, i * 0.06)) },
  eat: { gap: 0.4, make: (v) => { for (let i = 0; i < 4; i++) v.puff('bandpass', 900 + (i % 2) * 500, 500, 0.07, 0.12, i * 0.17, 1.6); v.tone('triangle', 1500, 1450, 0.12, 0.02, 0.72); } },
  sleep: { make: (v) => { chord('sine', [330, 277, 220, 165], 1.1, 0.07, 0.24)(v); v.puff('bandpass', 700, 300, 0.5, 0.08, 0, 1, 0.1); } },
  quest: { make: chord('triangle', [392, 523, 659], 0.7, 0.1, 0.13) },
  done: { make: chord('triangle', [392, 494, 587, 784], 0.9, 0.1, 0.12) },
  tick: { make: (v) => { v.tone('triangle', 660, 0, 0.16, 0.08); v.tone('triangle', 880, 0, 0.2, 0.06, 0.08); } },
  paper: { make: (v) => { v.puff('highpass', 2400, 3800, 0.18, 0.12, 0, 0.8, 0.03); v.puff('highpass', 3000, 2000, 0.14, 0.09, 0.16); } },
  talk: { bus: 'talk', gap: 0.08, make: (v, e) => { for (let i = 0; i < 3; i++) v.tone('triangle', (190 + i * 22) * e.pitch, 170 * e.pitch, 0.075, 0.07, i * 0.085, 0.02); } },
  /** Unvoiced murmur under an ambient caption; the game has no recorded speech. */
  bark: { bus: 'talk', far: 12, gap: 1, voices: 2, make: (v, e) => { for (let i = 0; i < 5; i++) v.tone('triangle', (150 + ((i * 37) % 50)) * e.pitch, 140 * e.pitch, 0.09, 0.055, i * 0.12, 0.025); } },
  cloth: { make: (v) => v.puff('bandpass', 900, 1700, 0.17, 0.16, 0, 1.2) },
  dodge: { make: (v) => v.puff('bandpass', 900, 1700, 0.17, 0.16, 0, 1.2) },
  heal: { make: chord('sine', [440, 554], 0.3, 0.08, 0.1) },
  alarm: { far: 90, make: (v) => { for (let i = 0; i < 3; i++) v.tone('triangle', 740, 730, 0.5, 0.14, i * 0.4); } },
  alert: { far: 30, make: (v) => v.tone('square', 520, 760, 0.12, 0.05) },
  hover: { gap: 0.05, make: (v) => { v.tone('triangle', 310, 250, 0.035, 0.022); v.tone('sine', 1250, 900, 0.012, 0.006); } },
  ui: { gap: 0.03, make: (v) => v.tone('triangle', 520, 470, 0.05, 0.045) },
  card: { make: (v) => v.puff('highpass', 1800, 3000, 0.09, 0.14) },
  metal: { make: (v) => { v.puff('bandpass', 2600, 1700, 0.07, 0.2, 0, 5); v.tone('triangle', 980, 940, 0.28, 0.06); v.tone('triangle', 1530, 1490, 0.18, 0.03, 0.01); } },
  water: { make: (v) => { v.puff('bandpass', 1300, 480, 0.3, 0.22, 0, 0.8, 0.02); v.puff('bandpass', 900, 1400, 0.22, 0.12, 0.2, 1.4, 0.04); } },
  // What a town sounds like between its people: played now and then from somewhere nearby
  anvil: { bus: 'amb', far: 46, gap: 0.3, voices: 2, make: (v, e) => { for (const i of [0, 0.34, 0.68]) { v.tone('triangle', 1720 * e.pitch, 1700 * e.pitch, 0.34, 0.05, i); v.tone('triangle', 2590 * e.pitch, 2560 * e.pitch, 0.2, 0.022, i); v.puff('bandpass', 2400, 1500, 0.04, 0.06, i, 4); } } },
  mill: { bus: 'amb', far: 60, gap: 1, voices: 1, make: (v) => { for (let i = 0; i < 4; i++) { v.puff('lowpass', 190, 60, 0.26, 0.24, i * 0.62); v.tone('sine', 70, 44, 0.2, 0.12, i * 0.62); } } },
  saw: { bus: 'amb', far: 50, gap: 1, voices: 1, make: (v, e) => { for (let i = 0; i < 4; i++) v.puff('bandpass', (i % 2 ? 1500 : 1050) * e.pitch, (i % 2 ? 1050 : 1500) * e.pitch, 0.42, 0.07, i * 0.46, 3, 0.12); } },
  lap: { bus: 'amb', far: 40, gap: 0.6, voices: 2, make: (v, e) => { v.puff('lowpass', 700 * e.pitch, 240, 0.7, 0.12, 0, 0.8, 0.22); v.puff('bandpass', 1500 * e.pitch, 800, 0.4, 0.035, 0.3, 1.2, 0.12); } },
  timber: { bus: 'amb', far: 40, gap: 0.6, voices: 2, make: (v, e) => { v.puff('bandpass', 330 * e.pitch, 470, 0.5, 0.09, 0, 9, 0.16); v.puff('lowpass', 420, 130, 0.13, 0.2, 0.62); } },
  cart: { bus: 'amb', far: 40, gap: 1, voices: 1, make: (v, e) => { for (let i = 0; i < 7; i++) v.puff('lowpass', (240 + (i % 3) * 60) * e.pitch, 110, 0.13, 0.1, i * 0.17); v.puff('bandpass', 520, 610, 0.5, 0.03, 0.2, 9, 0.2); } },
  pans: { bus: 'amb', far: 26, gap: 0.6, voices: 1, make: (v, e) => { v.tone('triangle', 1250 * e.pitch, 1230 * e.pitch, 0.2, 0.024); v.tone('triangle', 840 * e.pitch, 830 * e.pitch, 0.26, 0.02, 0.16); } },
  // Work and animals
  hammer: { far: 22, gap: 0.2, voices: 2, make: (v, e) => { v.puff('bandpass', 1500 * e.pitch, 700, 0.06, 0.24, 0, 1.6); v.tone('sine', 240 * e.pitch, 140, 0.07, 0.14); } },
  chop: { far: 26, gap: 0.3, voices: 2, make: (v, e) => { v.puff('lowpass', 1300 * e.pitch, 260, 0.09, 0.34); v.tone('sine', 170 * e.pitch, 90, 0.09, 0.18); } },
  hoe: { far: 12, gap: 0.3, voices: 2, make: (v, e) => v.puff('lowpass', 900 * e.pitch, 260, 0.11, 0.16) },
  sweep: { far: 9, gap: 0.3, voices: 2, make: (v, e) => v.puff('bandpass', 2300 * e.pitch, 3200, 0.3, 0.05, 0, 0.7, 0.09) },
  moo: { bus: 'amb', far: 38, gap: 3, voices: 1, make: (v, e) => { v.tone('sawtooth', 105 * e.pitch, 132 * e.pitch, 0.5, 0.06, 0, 0.16); v.tone('sawtooth', 132 * e.pitch, 84 * e.pitch, 0.9, 0.07, 0.42, 0.05); v.puff('lowpass', 420, 240, 1.2, 0.05, 0, 1, 0.2); } },
  baa: { bus: 'amb', far: 28, gap: 2, voices: 1, make: (v, e) => { for (let i = 0; i < 7; i++) v.tone('sawtooth', 330 * e.pitch, 300 * e.pitch, 0.075, 0.045, i * 0.08, 0.02); } },
  cluck: { bus: 'amb', far: 18, gap: 0.5, voices: 2, make: (v, e) => { for (let i = 0; i < 3; i++) v.tone('square', 640 * e.pitch, 430 * e.pitch, 0.05, 0.018, i * 0.15); v.tone('square', 560 * e.pitch, 900 * e.pitch, 0.16, 0.02, 0.48, 0.03); } },
  clink: { bus: 'amb', gap: 0.4, voices: 2, make: (v, e) => { v.tone('triangle', 2300 * e.pitch, 2250 * e.pitch, 0.16, 0.022); v.tone('triangle', 3450 * e.pitch, 3400 * e.pitch, 0.1, 0.01, 0.01); } },
  thunder: { bus: 'amb', gap: 6, voices: 1, make: (v) => { v.puff('lowpass', 260, 60, 2.6, 0.4, 0, 0.6, 0.2); v.puff('lowpass', 160, 45, 3.2, 0.3, 0.6, 0.6, 0.4); } },
};

/** A recording that is playing: a voice line or a piano piece. It can be moved, muffled, faded and measured. */
export class Clip {
  private src: AudioBufferSourceNode; private g: GainNode; private f: BiquadFilterNode; private pan: StereoPannerNode | null = null; private space: PannerNode | null = null; private tint: BiquadFilterNode[] = []; private an: AnalyserNode; private t0: number; private buf = new Float32Array(512); private vol = 1;
  done = false; onend: (() => void) | undefined;
  constructor(private c: AudioContext, readonly buffer: AudioBuffer, out: AudioNode, private rate: number, private from: number, private far: number, private ear: AudioBus, tint?: Tint) {
    this.src = c.createBufferSource(); this.src.buffer = buffer; this.src.playbackRate.value = rate; this.g = c.createGain(); this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 18000; this.f.Q.value = 0.4; this.an = c.createAnalyser(); this.an.fftSize = 512;
    this.src.connect(this.an); let at: AudioNode = this.src; if (tint) for (const [type, f, gain] of [['lowshelf', 220, tint.low], ['peaking', tint.at, tint.mid], ['highshelf', 4200, tint.high]] as const) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = gain; b.Q.value = 0.8; at.connect(b); at = b; this.tint.push(b); } at.connect(this.f); this.f.connect(this.g);
    // Voices and music stand somewhere in space: heard through a model of the head, so that behind differs from in front. Distance is applied by hand
    if (typeof c.createPanner === 'function') { const s = (this.space = c.createPanner()); s.panningModel = 'HRTF'; s.distanceModel = 'linear'; s.rolloffFactor = 0; s.positionX.value = 0; s.positionZ.value = -1; this.g.connect(s); s.connect(out); } else { this.pan = c.createStereoPanner(); this.g.connect(this.pan); this.pan.connect(out); }
     this.t0 = c.currentTime; this.src.onended = () => this.release(true); this.src.start(0, from);
  }
  private release(natural: boolean) { if (this.done) return; this.done = true; for (const n of [this.src, ...this.tint, this.f, this.g, this.pan, this.space, this.an]) n?.disconnect(); if (natural) this.onend?.(); }
  /** Seconds of the recording that have been heard. */
  get time() { return Math.min(this.buffer.duration, this.from + (this.c.currentTime - this.t0) * this.rate); }
  /** Where it comes from. `muffle` 0…1 closes the filter for walls between the source and the listener. */
  place(x: number, z: number, gain = 1, muffle = 0, floor = 0, now = false) {
    const p = this.ear.place(x, z, this.far), t = this.c.currentTime, k = now ? 0.005 : 0.12; this.vol = Math.max(floor, p.vol) * gain; const s = this.space, near = Math.min(1, p.d / 1.6), sx = Math.sin(p.a) * near, sz = -(1 - near + Math.cos(p.a) * near); if (s) for (const [q, v] of [[s.positionX, sx], [s.positionZ, sz]] as const) { if (now) q.value = v; else q.setTargetAtTime(v, t, k); }
    if (now) { this.g.gain.value = this.vol; if (this.pan) this.pan.pan.value = p.pan; this.f.frequency.value = 18000 * (1 - muffle) ** 3 + 420; } else { this.g.gain.setTargetAtTime(this.vol, t, k); this.pan?.pan.setTargetAtTime(p.pan, t, k); this.f.frequency.setTargetAtTime(18000 * (1 - muffle) ** 3 + 420, t, 0.2); }
  }
  /** Loudness right now, 0…1, for the jaw. */
  level(): number { if (this.done) return 0; this.an.getFloatTimeDomainData(this.buf); let s = 0; for (const v of this.buf) s += v * v; return Math.min(1, Math.sqrt(s / this.buf.length) * 5.5); }
  stop(fade = 0.05) { if (this.done) return; const t = this.c.currentTime; this.onend = undefined; this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(0, t, fade / 3); try { this.src.stop(t + fade + 0.02); } catch { this.release(false); } }
}

export interface Scene {
  wind: number; river: number; fire: number; rain: number; night: number; wild: number;
  /** 0…1: how lively the nearest street, saloon or farm is right now. */
  crowd: number; saloon: number; farm: number; forest: number; ride: number;
  /** Nearest settlement and how close it is, for its own accents. */
  town: string; near: number;
}
/** Each settlement has its own set of working sounds. Trains and whistles are left out: none runs in the game. */
export const ACCENTS: Record<string, string[]> = {
  last_ember: ['cart', 'hammer', 'door', 'cart', 'clink'], copper_bend: ['mill', 'anvil', 'mill', 'cart'], willow_crossing: ['cluck', 'baa', 'hoe', 'moo', 'cart'], mercy_station: ['pans', 'sweep', 'hoe', 'pans'],
  rivermark: ['lap', 'timber', 'lap', 'cart'], juniper: ['saw', 'chop', 'timber', 'saw'], slatewater: ['timber', 'cart', 'anvil', 'cart'],
};

/** Effects are synthesised in the browser; voices and piano pieces are bundled recordings. */
export class AudioBus {
  private ctx: AudioContext | undefined; private master!: GainNode; private bus!: Record<Bus, GainNode>; private noise!: AudioBuffer;
  private loops: Record<string, GainNode> = {}; private cricketT = 0; private birdT = 4; private pianoT = 1; private animalT = 4; private thunderT = 20; private creakT = 0; private accentT = 3;
  private duckG!: GainNode; private roomG!: GainNode; private clips = new Set<Clip>(); /** Sound of the room the listener stands in, 0 outdoors. */ private inside = 0;
  private live: { id: string; end: number; g: GainNode }[] = []; private last = new Map<string, number>(); private ear = { x: 0, z: 0, yaw: 0 }; private quiet = false;
  /** Counts what has been played: used by tests and by the developer view. */
  readonly played = new Map<string, number>();
  constructor(private set: () => Settings) {}
  /** Smije se pozvati samo iz korisničke geste. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.quiet) void this.ctx.resume().catch(() => undefined); return; }
    try {
      const c = (this.ctx = new AudioContext()), comp = c.createDynamicsCompressor();
      this.master = c.createGain(); this.master.connect(comp); comp.connect(c.destination);
      this.bus = { fx: c.createGain(), horse: c.createGain(), amb: c.createGain(), talk: c.createGain(), voice: c.createGain(), music: c.createGain() };
      this.duckG = c.createGain(); this.duckG.connect(this.master); for (const [k, b] of Object.entries(this.bus)) b.connect(k === 'amb' || k === 'music' || k === 'talk' ? this.duckG : this.master);
      // A small wooden room: short, dense and dull. It is only heard indoors
      const conv = c.createConvolver(), n0 = Math.floor(c.sampleRate * 0.55), ir = c.createBuffer(2, n0, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n0; i++) { const t = i / n0, k = 0.5 - t * 0.38; lp += (Math.random() * 2 - 1 - lp) * k; q[i] = lp * Math.exp(-t * 6.5) * (i < 90 ? 0 : 1); } }
      conv.buffer = ir; this.roomG = c.createGain(); this.roomG.gain.value = 0; for (const k of ['fx', 'voice', 'music', 'talk'] as const) this.bus[k].connect(this.roomG); this.roomG.connect(conv); conv.connect(this.master);
      this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // Each bed is created exactly once per page and only ever changes its volume.
      this.loop('wind', 'lowpass', 340, 0.6); this.loop('river', 'bandpass', 900, 0.5); this.loop('fire', 'bandpass', 1900, 3); this.loop('rain', 'highpass', 2600, 0.4); this.loop('crowd', 'bandpass', 420, 1.8); this.loop('leaves', 'bandpass', 3100, 0.7);
      this.apply();
    } catch { this.ctx = undefined; }
  }
  apply() {
    if (!this.ctx) return; const s = this.set(), t = this.ctx.currentTime, set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.03);
    set(this.master, s.mute ? 0 : s.master); set(this.bus.fx, s.effects); set(this.bus.horse, s.horse); set(this.bus.amb, s.ambient); set(this.bus.talk, s.ambientVoice); set(this.bus.voice, s.dialogue); set(this.bus.music, s.music);
  }
  /** Hidden tab: stop the clock of the whole graph instead of leaving loops running. */
  suspend(on: boolean) { this.quiet = on; if (!this.ctx) return; if (on) void this.ctx.suspend().catch(() => undefined); else void this.ctx.resume().catch(() => undefined); }
  get ready() { return !!this.ctx && !this.quiet && this.ctx.state === 'running'; }
  /** Quieter surroundings while somebody important is speaking. */
  duck(on: boolean) { if (this.ctx) this.duckG.gain.setTargetAtTime(on ? 0.38 : 1, this.ctx.currentTime, on ? 0.12 : 0.5); }
  room(k: number) { if (!this.ctx || Math.abs(k - this.inside) < 0.02) return; this.inside = k; this.roomG.gain.setTargetAtTime(k * 0.5, this.ctx.currentTime, 0.25); }
  decode(b: ArrayBuffer): Promise<AudioBuffer> { return this.ctx ? this.ctx.decodeAudioData(b) : Promise.reject(new Error('no audio')); }
  clip(buffer: AudioBuffer, bus: 'voice' | 'talk' | 'music', o: { rate?: number; from?: number; far?: number; tint?: Tint | undefined } = {}): Clip | undefined {
    if (!this.ctx) return undefined; for (const c of this.clips) if (c.done) this.clips.delete(c);
    const k = new Clip(this.ctx, buffer, this.bus[bus], o.rate ?? 1, o.from ?? 0, o.far ?? 14, this, o.tint); this.clips.add(k); return k;
  }
  /** Ends every recording, for example when a session is left. */
  silence() { for (const c of this.clips) c.stop(0.08); this.clips.clear(); this.duck(false); }
  listener(x: number, z: number, yaw: number) { this.ear.x = x; this.ear.z = z; this.ear.yaw = yaw; }
  private loop(id: string, type: BiquadFilterType, f: number, q: number) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0;
    s.connect(b); b.connect(g); g.connect(this.bus.amb); s.start(0, Math.random()); this.loops[id] = g;
  }
  /** Loudness and stereo position of a point, relative to the camera's heading. */
  place(x: number, z: number, far: number): { vol: number; pan: number; d: number; /** Angle from straight ahead, to the right. */ a: number } {
    const dx = x - this.ear.x, dz = z - this.ear.z, d = Math.hypot(dx, dz), vol = 1 / (1 + (d / (far * 0.42)) ** 2);
    const right = -Math.cos(this.ear.yaw) * dx + Math.sin(this.ear.yaw) * dz; // desno od pogleda
    return { vol: d > far * 2.4 ? 0 : vol, pan: d < 0.8 ? 0 : Math.max(-0.85, Math.min(0.85, (right / d) * Math.min(1, d / 6))), d, a: Math.atan2(right, Math.sin(this.ear.yaw) * dx + Math.cos(this.ear.yaw) * dz) };
  }
  play(id: string, at?: { x: number; z: number }, e: Partial<Emit> = {}, gain = 1) {
    const d = SOUNDS[id], c = this.ctx;
    if (!d || !c || this.quiet || c.state !== 'running' || this.set().mute) return;
    const p = at ? this.place(at.x, at.z, d.far ?? 20) : { vol: 1, pan: 0, d: 0, a: 0 }, vol = p.vol * gain, t = c.currentTime;
    if (vol < 0.02) return;
    const k = id + (e.surf ?? '');
    if (d.gap && t - (this.last.get(k) ?? -9) < d.gap) return;
    this.live = this.live.filter((v) => { if (v.end > t) return true; v.g.disconnect(); return false; });
    if (this.live.length >= MAX_VOICES || (d.voices && this.live.filter((v) => v.id === id).length >= d.voices)) return;
    this.last.set(k, t); this.played.set(id, (this.played.get(id) ?? 0) + 1);
    const g = c.createGain(); g.gain.value = vol; let out: AudioNode = this.bus[d.bus ?? 'fx'];
    if (Math.abs(p.pan) > 0.05 && c.createStereoPanner) { const s = c.createStereoPanner(); s.pan.value = p.pan; s.connect(out); out = s; }
    g.connect(out);
    const v = new Voice(c, this.noise, g, Math.random);
    d.make(v, { power: 0.6, surf: 'dirt', gait: 'walk', pitch: 0.93 + Math.random() * 0.14, ...e });
    this.live.push({ id, end: v.end + 0.05, g });
  }
  step(e: StepEvent) {
    this.play(e.kind, e, { power: e.power, surf: e.surf, ...(e.gait ? { gait: e.gait } : {}) }, e.own ? 1 : 0.7);
    if (e.kind === 'hoof' && e.own && e.gait !== 'walk') { const t = this.ctx?.currentTime ?? 0; if (t > this.creakT) { this.creakT = t + 0.5 + Math.random() * 0.7; this.play('leather', undefined, {}, 0.35); } }
  }
  ambience(dt: number, l: Scene) {
    const c = this.ctx; if (!c || this.quiet) return;
    const t = c.currentTime, g = (k: string, v: number) => this.loops[k]!.gain.setTargetAtTime(v, t, 0.5);
    g('wind', l.wind * (0.1 + Math.sin(t * 0.37) * 0.035 + l.ride * 0.09)); g('river', l.river * 0.16); g('fire', l.fire * (0.05 + Math.random() * 0.12)); g('rain', l.rain * 0.12);
    g('crowd', (l.crowd * 0.05 + l.saloon * 0.1) * (0.75 + Math.sin(t * 2.7) * 0.14 + Math.sin(t * 4.3) * 0.11)); g('leaves', l.forest * (0.035 + Math.sin(t * 0.61) * 0.02));
    if (c.state !== 'running' || this.set().mute) return;
    const beep = (type: Osc, f0: number, f1: number, dur: number, vol: number, at: number, atk = 0.006) => { const v = new Voice(c, this.noise, this.bus.amb, Math.random); v.tone(type, f0, f1, dur, vol, at, atk); };
    this.cricketT -= dt; if (l.night > 0.5 && l.wild > 0 && l.rain < 0.5 && this.cricketT <= 0) { this.cricketT = 0.5 + Math.random() * 1.6; for (let i = 0; i < 3; i++) beep('triangle', 4300 + Math.random() * 200, 0, 0.03, 0.012 * l.wild, i * 0.055); }
    this.birdT -= dt; if (l.night < 0.4 && l.wild > 0 && l.rain < 0.5 && this.birdT <= 0) { this.birdT = (l.forest > 0.3 ? 2.5 : 5) + Math.random() * 9; const f = 1900 + Math.random() * 900; for (let i = 0; i < 2 + Math.random() * 3; i++) beep('sine', f, f * (0.8 + Math.random() * 0.5), 0.09, 0.022 * l.wild, i * 0.14); }
    this.pianoT -= dt; if (l.saloon > 0.05 && this.pianoT <= 0) { this.pianoT = 1.5 + Math.random() * 5; this.play(Math.random() < 0.7 ? 'clink' : 'pans', undefined, {}, l.saloon); }
    this.animalT -= dt; if (l.farm > 0.1 && l.night < 0.5 && this.animalT <= 0) { this.animalT = 5 + Math.random() * 9; this.play(['moo', 'cluck', 'cluck', 'baa'][Math.floor(Math.random() * 4)]!, undefined, {}, l.farm * 0.7); }
    this.accentT -= dt; const own = ACCENTS[l.town]; if (own && l.near > 0.08 && this.accentT <= 0) {
      this.accentT = 4 + Math.random() * 7; const id = own[Math.floor(Math.random() * own.length)]!, a = Math.random() * 6.28, d = 7 + Math.random() * 12;
      // Work stops at night; water does not
      if (l.night < 0.5 || id === 'lap') this.play(id, { x: this.ear.x + Math.sin(a) * d, z: this.ear.z + Math.cos(a) * d }, {}, Math.min(1, 0.35 + l.near));
    }
    this.thunderT -= dt; if (l.rain > 0.3 && this.thunderT <= 0) { this.thunderT = 22 + Math.random() * 40; this.play('thunder', undefined, {}, l.rain); }
  }
  /** For tests: how many beds and voices exist. */
  stats() { const t = this.ctx?.currentTime ?? 0; for (const c of this.clips) if (c.done) this.clips.delete(c); return { clips: this.clips.size, loops: Object.keys(this.loops).length, voices: this.live.filter((v) => v.end > t).length, state: this.ctx?.state ?? 'none' }; }
}
