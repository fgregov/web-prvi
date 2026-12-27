import type { Settings } from './Settings';

type Osc = OscillatorType;
/** Svi su zvukovi sintetizirani u pregledniku; nema audio-datoteka ni glazbe. */
export class AudioBus {
  private ctx: AudioContext | undefined; private master!: GainNode; private fx!: GainNode; private amb!: GainNode; private noise!: AudioBuffer;
  private loops: Record<string, GainNode> = {}; private cricketT = 0; private birdT = 4;
  constructor(private set: () => Settings) {}
  /** Smije se pozvati samo iz korisničke geste. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined); return; }
    try {
      const c = (this.ctx = new AudioContext());
      this.master = c.createGain(); this.fx = c.createGain(); this.amb = c.createGain();
      const comp = c.createDynamicsCompressor(); this.fx.connect(this.master); this.amb.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.loop('wind', 'lowpass', 340, 0.6); this.loop('river', 'bandpass', 900, 0.5); this.loop('fire', 'bandpass', 1900, 3); this.loop('rain', 'highpass', 2600, 0.4);
      this.apply();
    } catch { this.ctx = undefined; }
  }
  apply() { if (!this.ctx) return; const s = this.set(), t = this.ctx.currentTime; this.master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, 0.03); this.fx.gain.setTargetAtTime(s.effects, t, 0.03); this.amb.gain.setTargetAtTime(s.ambient, t, 0.03); }
  private loop(id: string, type: BiquadFilterType, f: number, q: number) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0;
    s.connect(b); b.connect(g); g.connect(this.amb); s.start(0, Math.random()); this.loops[id] = g;
  }
  ambience(dt: number, l: { wind: number; river: number; fire: number; rain: number; night: number; wild: number }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = (k: string, v: number) => this.loops[k]!.gain.setTargetAtTime(v, t, 0.5);
    g('wind', l.wind * (0.13 + Math.sin(t * 0.37) * 0.04)); g('river', l.river * 0.16); g('fire', l.fire * (0.05 + Math.random() * 0.12)); g('rain', l.rain * 0.12);
    this.cricketT -= dt; if (l.night > 0.5 && l.wild > 0 && this.cricketT <= 0) { this.cricketT = 0.5 + Math.random() * 1.6; for (let i = 0; i < 3; i++) this.tone('triangle', 4300 + Math.random() * 200, 0, 0.03, 0.012 * l.wild, i * 0.055, this.amb); }
    this.birdT -= dt; if (l.night < 0.4 && l.wild > 0 && this.birdT <= 0) { this.birdT = 5 + Math.random() * 10; const f = 1900 + Math.random() * 900; for (let i = 0; i < 2 + Math.random() * 3; i++) this.tone('sine', f, f * (0.8 + Math.random() * 0.5), 0.09, 0.022 * l.wild, i * 0.14, this.amb); }
  }
  private tone(type: Osc, f0: number, f1: number, dur: number, vol: number, at = 0, out: AudioNode = this.fx) {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  private puff(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, at = 0, q = 0.8) {
    const c = this.ctx!, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(this.fx); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  play(id: string, dist = 0) {
    if (!this.ctx || this.set().mute) return;
    const v = 1 / (1 + (dist / 16) ** 2); if (v < 0.02) return;
    const T = this.tone.bind(this), P = this.puff.bind(this);
    switch (id) {
      case 'shot': P('lowpass', 5200, 260, 0.32, 0.75 * v); T('sine', 170, 45, 0.16, 0.5 * v); P('lowpass', 900, 120, 0.9, 0.14 * v, 0.06); break;
      case 'shot2': P('lowpass', 3800, 170, 0.45, 0.9 * v); T('sine', 130, 36, 0.24, 0.65 * v); P('lowpass', 700, 90, 1.2, 0.2 * v, 0.07); break;
      case 'reload': for (let i = 0; i < 4; i++) P('bandpass', 2600, 1700, 0.05, 0.22, 0.12 + i * 0.36, 5); break;
      case 'loaded': P('bandpass', 1900, 1200, 0.06, 0.35, 0, 4); T('square', 320, 180, 0.04, 0.05); break;
      case 'empty': P('bandpass', 3200, 2500, 0.035, 0.3, 0, 6); break;
      case 'hurt': T('sine', 150, 60, 0.22, 0.42); P('lowpass', 800, 200, 0.16, 0.24); break;
      case 'fall': P('lowpass', 480, 90, 0.26, 0.42 * v); break;
      case 'coin': [1250, 1680, 2100].forEach((f, i) => T('triangle', f, f * 0.98, 0.14, 0.07, i * 0.06)); break;
      case 'quest': [392, 523, 659].forEach((f, i) => T('triangle', f, 0, 0.7, 0.1, i * 0.13)); break;
      case 'done': [392, 494, 587, 784].forEach((f, i) => T('triangle', f, 0, 0.9, 0.1, i * 0.12)); break;
      case 'tick': T('triangle', 660, 0, 0.16, 0.08); T('triangle', 880, 0, 0.2, 0.06, 0.08); break;
      case 'paper': P('highpass', 2400, 3800, 0.18, 0.12); P('highpass', 3000, 2000, 0.14, 0.09, 0.16); break;
      case 'gate': T('sawtooth', 95, 70, 0.7, 0.07); P('bandpass', 420, 240, 0.8, 0.25, 0, 5); break;
      case 'talk': T('triangle', 240, 200, 0.07, 0.06); break;
      case 'mount': P('lowpass', 700, 260, 0.18, 0.28); P('bandpass', 1500, 900, 0.1, 0.09, 0.1); break;
      case 'whistle': T('sine', 1500, 2150, 0.26, 0.12); T('sine', 2150, 1350, 0.34, 0.12, 0.3); break;
      case 'dodge': case 'cloth': P('bandpass', 900, 1700, 0.17, 0.16, 0, 1.2); break;
      case 'heal': [440, 554].forEach((f, i) => T('sine', f, 0, 0.3, 0.08, i * 0.1)); break;
      case 'alarm': for (let i = 0; i < 3; i++) T('triangle', 740, 730, 0.5, 0.14, i * 0.4); break;
      case 'alert': T('square', 520, 760, 0.12, 0.05 * v); break;
      case 'foot_dirt': P('lowpass', 620, 230, 0.07, 0.09); break;
      case 'foot_wood': P('lowpass', 460, 170, 0.08, 0.15); T('sine', 120, 85, 0.05, 0.08); break;
      case 'foot_water': case 'hoof_water': P('bandpass', 1300, 500, 0.2, 0.16, 0, 0.7); break;
      case 'hoof_dirt': for (const a of [0, 0.09]) { P('lowpass', 420, 130, 0.08, 0.2, a); } break;
      case 'hoof_wood': for (const a of [0, 0.09]) { P('lowpass', 900, 260, 0.07, 0.2, a); T('sine', 190, 120, 0.05, 0.12, a); } break;
      case 'ui': T('triangle', 520, 470, 0.05, 0.045); break;
      case 'card': P('highpass', 1800, 3000, 0.09, 0.14); break;
    }
  }
}
