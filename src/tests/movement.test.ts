import { describe, expect, it } from 'vitest';
import { newGameState } from '../state';
import { Sim } from '../systems/Sim';
import { NO_INTENT } from '../systems/types';
import { nav, world } from './bot';

const DT = 1 / 60, go = (mx: number, mz: number, sprint = false) => ({ ...NO_INTENT, mx, mz, sprint });
const start = () => { const g = new Sim(world, nav, newGameState(4)); g.teleport(-60, 40); for (let i = 0; i < 30; i++) g.update(DT, NO_INTENT); g.s.player.yaw = Math.PI / 2; return g; };
const run = (g: Sim, sec: number, it: ReturnType<typeof go> | typeof NO_INTENT, each?: () => void) => { for (let i = 0; i < Math.round(sec / DT); i++) { g.update(DT, it); each?.(); } };

describe('walking', () => {
  it('gathers speed over a step or two and never jumps to it', () => {
    const g = start(); let last = 0, jump = 0; run(g, 0.1, go(1, 0)); expect(g.playerSpeed).toBeLessThan(2); run(g, 1.2, go(1, 0), () => { jump = Math.max(jump, g.playerSpeed - last); last = g.playerSpeed; }); expect(g.playerSpeed).toBeCloseTo(3.5, 0);
    run(g, 1.2, go(1, 0, true), () => { jump = Math.max(jump, g.playerSpeed - last); last = g.playerSpeed; }); expect(g.playerSpeed).toBeGreaterThan(5); expect(jump).toBeLessThan(1.1);
  });
  it('comes to rest within a stride and stays there', () => {
    const g = start(); run(g, 2, go(1, 0)); const x = g.s.player.position.x; run(g, 0.8, NO_INTENT); const rest = g.s.player.position.x; expect(rest - x).toBeGreaterThan(0.1); expect(rest - x).toBeLessThan(1.1); expect(g.playerSpeed).toBe(0); run(g, 1, NO_INTENT); expect(g.s.player.position.x).toBe(rest);
  });
  it('turns the body into the new direction instead of sliding backwards', () => {
    const g = start(); run(g, 1.5, go(1, 0)); let slide = 0; run(g, 1.2, go(-1, 0), () => { const p = g.s.player; if (g.playerSpeed > 2.4 && Math.cos(p.yaw + Math.PI / 2) < 0) slide++; }); expect(Math.sin(g.s.player.yaw)).toBeLessThan(-0.95); expect(slide).toBeLessThan(6);
  });
  it('reports the speed that was really covered, also along a wall', () => {
    const g = start(); g.teleport(-13, 28); for (let i = 0; i < 30; i++) g.update(DT, NO_INTENT); run(g, 3, go(0, -1)); const p = { ...g.s.player.position }; run(g, 0.5, go(0, -1)); const moved = Math.hypot(g.s.player.position.x - p.x, g.s.player.position.z - p.z) / 0.5; expect(moved).toBeLessThan(0.3); expect(g.playerSpeed).toBeLessThan(0.9);
  });
});
