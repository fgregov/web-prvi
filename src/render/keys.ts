/** What the piano is doing right now: which keys are down and where the two hands are. */
export interface Playing { building: string; station: string; down: ReadonlySet<number>; hands: { lx: number; rx: number; ll: number; rl: number } }
export const LOW = 21, WHITES = 52, STEP = 0.0246, BLACK = new Set([1, 3, 6, 8, 10]);
/** Middle of a key, measured from the middle of the keyboard towards the player's left. */
export function keyX(m: number): number { let w = 0; for (let i = LOW; i < m; i++) if (!BLACK.has(i % 12)) w++; return (WHITES / 2 - w - (BLACK.has(m % 12) ? 0 : 0.5)) * STEP; }
