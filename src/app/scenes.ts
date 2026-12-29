import type { World } from '../world/World';

type V3 = readonly [number, number, number];
/** One view behind the main menu: a place in the county at an hour of its own, with a slow camera. Everything in it is the game's own world. */
export interface Scene {
  id: string; /** Minutes since midnight. */ time: number; weather: 'clear' | 'dusty' | 'overcast' | 'rain'; day?: number;
  /** Where Elias stands and which way he looks; the people around him come from the simulation. */ at: [number, number, number]; shown: boolean; mounted?: boolean; seat?: boolean;
  /** The horse, when he is not on it. */ horse?: [number, number, number];
  fov: number; cam: (t: number, w: World) => [V3, V3];
}
const sway = (t: number, k: number, s: number) => Math.sin(t * k + s);
export const SCENES: Scene[] = [
  { id: 'street', time: 18.35 * 60, weather: 'clear', at: [-80, 34, 1.5], shown: false, fov: 42, cam: (t, w) => [[-49 + Math.min(14, t * 0.12), w.ground(-49, 40) + 2.3 + sway(t, 0.11, 0) * 0.12, 42.5 + sway(t, 0.05, 1) * 0.8], [20, w.ground(0, 40) + 3.4, 37]] },
  { id: 'rider', time: 8.3 * 60, weather: 'clear', at: [92, -628, 0.35], shown: true, mounted: true, fov: 38, cam: (t, w) => { const a = 0.35 + Math.PI - 0.42 + sway(t, 0.03, 0) * 0.1, y = w.ground(92, -628); return [[92 + Math.sin(a) * 7.4, y + 2.4, -628 + Math.cos(a) * 7.4], [97.5, y + 2.35, -608]]; } },
  { id: 'saloon', time: 19.05 * 60, weather: 'clear', at: [-30, 60, 0], shown: true, horse: [-20.5, 38.6, 1.9], fov: 44, cam: (t, w) => [[-27 + sway(t, 0.04, 0) * 0.7, w.ground(-27, 42) + 1.7, 42.4], [-12, w.ground(-13, 38) + 2.7, 34.5]] },
  { id: 'mountains', time: 7.6 * 60, weather: 'clear', at: [-1905, -1840, 0.2], shown: false, fov: 40, cam: (t, w) => [[-1880 + t * 0.05, w.ground(-1880, -1940) + 3.4, -1940 + t * 0.08], [-1942 + sway(t, 0.02, 0) * 5, w.ground(-1942, -1684) + 4, -1684]] },
  { id: 'ranch', time: 18.8 * 60, weather: 'clear', at: [-62, -166, 1.4], shown: false, fov: 40, cam: (t, w) => [[-49 + sway(t, 0.035, 0) * 2, w.ground(-49, -157) + 2.2, -157], [-8, w.ground(-12, -172) + 3.4, -181]] },
  { id: 'station', time: 17.6 * 60, weather: 'dusty', at: [800, 760, 0], shown: false, fov: 40, cam: (t, w) => [[869 + sway(t, 0.03, 0) * 1.6, w.ground(869, 809) + 1.9, 809.5], [915, w.ground(900, 812) + 3.6, 812]] },
  { id: 'campfire', time: 21.7 * 60, weather: 'clear', at: [-168.2, 614.4, 0.95], shown: true, seat: true, horse: [-172.5, 611, 1.2], fov: 36, cam: (t, w) => [[-161 + sway(t, 0.05, 0) * 0.7, w.ground(-162, 618) + 1.35, 619.5], [-168.6, w.ground(-168, 614) + 1.05, 614]] },
];
