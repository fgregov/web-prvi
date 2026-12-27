import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioBus, SOUNDS } from '../app/Audio';
import { loadSettings, saveSettings } from '../app/Settings';
import { INNS } from '../content/inns';
import { SHOPS } from '../content/items';
import { newGameState } from '../state';
import { Sim } from '../systems/Sim';
import { NO_INTENT } from '../systems/types';
import { MapView, WORLD } from '../ui/mapView';
import { openState } from '../ui/hours';
import { BUILDINGS } from '../world/layout';
import { PLACES } from '../world/places';
import { POIS } from '../world/worldDefinition';
import { nav, world } from './bot';

const sim = () => { const s = newGameState(5); s.world.timeMinutes = 600; return new Sim(world, nav, s); };

describe('county map', () => {
  const view = (W: number, H: number, ppm: number, cx = 0, cz = 0) => { const v = new MapView(); v.resize(W, H); v.center(cx, cz, ppm); return v; };
  it('world → screen → world returns the same point for every place, zoom and size', () => {
    for (const [W, H] of [[1000, 640], [320, 480], [1900, 900]] as const) for (const ppm of [0.4, 1, 2.7, 4]) for (const p of [...PLACES, ...POIS]) { const v = view(W, H, ppm, p.x * 0.7, p.z * 0.5), [X, Y] = v.toScreen(p.x, p.z), [x, z] = v.toWorld(X, Y); expect(Math.hypot(x - p.x, z - p.z)).toBeLessThan(1e-6); }
  });
  it('fits the whole county, never less, and never leaves its bounds', () => {
    const v = view(900, 600, 1); v.fit(); for (const [x, z] of [[-WORLD, -WORLD], [WORLD, WORLD]] as const) { const [X, Y] = v.toScreen(x, z); expect(X).toBeGreaterThanOrEqual(-0.01); expect(X).toBeLessThanOrEqual(900.01); expect(Y).toBeGreaterThanOrEqual(-0.01); expect(Y).toBeLessThanOrEqual(600.01); }
    for (let i = 0; i < 20; i++) v.zoomAt(0.5, 10, 10); expect(v.ppm).toBeCloseTo(v.min); for (let i = 0; i < 20; i++) v.zoomAt(2, 10, 10); expect(v.ppm).toBe(v.max); for (let i = 0; i < 50; i++) v.pan(5000, -5000); expect(v.toWorld(0, 300)[0]).toBeGreaterThanOrEqual(-WORLD - 0.01); expect(v.toWorld(450, 600)[1]).toBeLessThanOrEqual(WORLD + 0.01);
  });
  it('zooming keeps the point under the pointer', () => { const v = view(900, 600, 1); const a = v.toWorld(200, 150); v.zoomAt(1.7, 200, 150); const b = v.toWorld(200, 150); expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-6); });
  it('north is up and east is right', () => { const v = view(900, 600, 1); expect(v.toScreen(0, -100)[1]).toBeLessThan(v.toScreen(0, 100)[1]); expect(v.toScreen(100, 0)[0]).toBeGreaterThan(v.toScreen(-100, 0)[0]); });
  it('every marker is a real, reachable place, and every service is on the map', () => {
    const g = sim(); expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
    for (const p of PLACES) { expect(world.freeNear(p.x, p.z, 0.45, 2), p.id).toBeDefined(); expect(POIS.some((q) => q.id === p.poi)).toBe(true); g.teleport(-120, 120); expect(nav.find(-120, 120, p.x, p.z)?.length, p.id).toBeGreaterThan(0); }
    for (const i of Object.values(INNS)) expect(PLACES.find((p) => p.id === i.building)?.services.join(), i.id).toMatch(/Rooms from/);
    const listed = PLACES.flatMap((p) => p.shops); for (const s of Object.keys(SHOPS)) if (s !== 'peddler') expect(listed, s).toContain(s);
    for (const f of POIS.filter((p) => p.kind === 'farm')) expect(PLACES.some((p) => p.poi === f.id && (p.cat === 'farm' || p.cat === 'ranch')), f.id).toBe(true);
    expect(PLACES.some((p) => BUILDINGS.find((b) => b.id === p.id)?.kind === 'deco')).toBe(false);
  });
  it('opening hours read correctly', () => { expect(openState([8, 19], 10)).toBe('Open until 19:00'); expect(openState([8, 19], 20)).toBe('Closed. Opens at 8:00'); expect(openState(undefined, 3)).toBe('Open all day'); });
  it('a waypoint lands on reachable ground, routes by road, and clears on arrival', () => {
    const g = sim(); g.teleport(-120, 120); const r = g.setWaypoint(-378, -245)!; expect(r).toBeDefined(); expect(world.walkable(r.x, r.z, 0.5)).toBe(true); expect(r.moved).toBe(true); // the middle of the river
    const h = PLACES.find((p) => p.id === 'hotel')!, w = g.setWaypoint(h.x, h.z)!; expect(w.moved).toBe(false); const q = g.routeTo(w.x, w.z); expect(q.road).toBe(true); expect(q.length).toBeGreaterThanOrEqual(Math.hypot(w.x + 120, w.z - 120) - 1); expect(q.path.length).toBeGreaterThan(2);
    g.teleport(w.x, w.z); g.update(1 / 60, NO_INTENT); expect(g.s.waypoint).toBeNull();
  });
});

/** Just enough of Web Audio to count what is created and connected. */
class Param { value = 0; setValueAtTime() { return this; } linearRampToValueAtTime() { return this; } exponentialRampToValueAtTime() { return this; } setTargetAtTime(v: number) { this.value = v; return this; } }
let made: { kind: string; started: number; loop?: boolean; gain?: Param; pan?: Param }[] = [], clock = 0, ctxs = 0;
class FakeCtx {
  constructor() { ctxs++; } sampleRate = 8000; state = 'running'; destination = {}; get currentTime() { return clock; }
  private n(kind: string, o = {}) { const x = { kind, started: 0, loop: false, gain: new Param(), pan: new Param(), frequency: new Param(), Q: new Param(), connect() {}, disconnect() {}, start() { x.started++; }, stop() {}, ...o }; made.push(x); return x; }
  createGain() { return this.n('gain'); } createOscillator() { return this.n('osc'); } createBufferSource() { return this.n('buf'); } createBiquadFilter() { return this.n('filter'); } createDynamicsCompressor() { return this.n('comp'); } createStereoPanner() { return this.n('pan'); } createConvolver() { return this.n('conv'); } createAnalyser() { return this.n('an'); }
  createBuffer(_c: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  suspend() { this.state = 'suspended'; return Promise.resolve(); } resume() { this.state = 'running'; return Promise.resolve(); }
}
describe('sound', () => {
  const s = { ...loadSettings(), master: 1, effects: 0.5, horse: 0.4, ambient: 0.3, dialogue: 0.2, mute: false };
  beforeEach(() => { made = []; clock = 0; ctxs = 0; vi.stubGlobal('AudioContext', FakeCtx); });
  const bus = (o = {}) => { const a = new AudioBus(() => ({ ...s, ...o })); a.unlock(); a.listener(0, 0, 0); return a; };
  const quiet = { wind: 1, river: 0, fire: 0, rain: 0, night: 0, wild: 0, crowd: 0, saloon: 0, farm: 0, forest: 0, ride: 0, town: "", near: 0 };
  it('every id in the registry can be synthesised and ends', () => { for (const id of Object.keys(SOUNDS)) { const a = bus(); a.play(id); expect(a.played.get(id), id).toBe(1); expect(a.stats().voices, id).toBe(1); clock += 9; expect(a.stats().voices, id).toBe(0); } });
  it('unlocking again, pausing and resuming never adds a second set of loops', () => { const a = bus(); for (let i = 0; i < 5; i++) { a.unlock(); a.suspend(true); a.suspend(false); a.ambience(0.016, quiet); } expect(ctxs).toBe(1); expect(made.filter((x) => x.loop).length).toBe(6); expect(a.stats().loops).toBe(6); });
  it('holds a voice limit, a cooldown per event, and one whistle at a time', () => { const a = bus(); for (let i = 0; i < 10; i++) a.play('whistle'); expect(a.played.get('whistle')).toBe(1); for (let i = 0; i < 200; i++) a.play('coin'); expect(a.stats().voices).toBeLessThanOrEqual(32); });
  it('mute and a hidden page stop everything new', () => { const m = bus({ mute: true }); m.play('neigh'); expect(m.played.size).toBe(0); const a = bus(); a.suspend(true); a.play('neigh'); a.step({ kind: 'hoof', surf: 'dirt', x: 0, z: 0, own: true, power: 1, gait: 'walk' }); expect(a.played.size).toBe(0); expect(a.stats().state).toBe('suspended'); });
  it('distance fades, direction pans, and far sounds are skipped', () => { const a = bus(); expect(a.place(2, 0, 20).vol).toBeGreaterThan(a.place(15, 0, 20).vol); expect(a.place(100, 0, 20).vol).toBe(0); const w = a.place(-8, 0, 20).pan, e = a.place(8, 0, 20).pan; expect(Math.sign(w)).toBe(-Math.sign(e)); expect(e).toBeLessThan(0); /* facing south, east is on the left */ a.play('foot', { x: 400, z: 0 }); expect(a.played.size).toBe(0); });
  it('each step event makes one sound, whatever the surface', () => { const a = bus(); for (const surf of ['dirt', 'grass', 'dust', 'stone', 'wood', 'water'] as const) { clock += 1; a.step({ kind: 'hoof', surf, x: 1, z: 0, own: false, power: 0.8, gait: 'trot' }); } expect(a.played.get('hoof')).toBe(6); });
  it('categories have their own volume and settings survive a reload', () => {
    const store = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    const a = loadSettings(); Object.assign(a, { horse: 0.25, dialogue: 0.1, shake: 0, reducedMotion: true, barks: false }); saveSettings(a); expect(loadSettings()).toMatchObject({ horse: 0.25, dialogue: 0.1, shake: 0, reducedMotion: true, barks: false });
    store.set('prah-i-prisega:postavke', '{"master":0.4,"horse":99,"shake":"x"}'); const b = loadSettings(); expect(b.master).toBe(0.4); expect(b.horse).toBeGreaterThanOrEqual(0); expect(b.horse).toBeLessThanOrEqual(1); expect(b.shake).toBe(1); vi.unstubAllGlobals();
  });
});
