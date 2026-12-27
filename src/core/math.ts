export interface Vec3 { x: number; y: number; z: number }
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dist2 = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const turnTo = (a: number, b: number, max: number) => {
  const d = wrapAngle(b - a);
  return wrapAngle(a + clamp(d, -max, max));
};
/** Konvencija: yaw 0 gleda prema +Z (jug); smjer = (sin yaw, cos yaw). */
export const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz);

/** Udaljenost točke od dužine i parametar najbliže točke. */
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t];
}
