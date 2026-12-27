/** Pure pan/zoom arithmetic of the map. North (−Z) is up, east (+X) is right. */
import { WORLD as W0 } from '../world/worldDefinition';
export const WORLD = W0.half;
export class MapView {
  cx = 0; cz = 0; ppm = 0.2; W = 800; H = 600;
  get min() { return Math.min(this.W, this.H) / (WORLD * 2) || 0.1; }
  get max() { return 4; }
  resize(W: number, H: number) { this.W = W; this.H = H; this.clamp(); }
  toScreen(x: number, z: number): [number, number] { return [this.W / 2 + (x - this.cx) * this.ppm, this.H / 2 + (z - this.cz) * this.ppm]; }
  toWorld(X: number, Y: number): [number, number] { return [this.cx + (X - this.W / 2) / this.ppm, this.cz + (Y - this.H / 2) / this.ppm]; }
  clamp() {
    this.ppm = Math.max(this.min, Math.min(this.max, this.ppm));
    const lim = (view: number) => Math.max(0, WORLD - view / this.ppm / 2), lx = lim(this.W), lz = lim(this.H);
    this.cx = Math.max(-lx, Math.min(lx, this.cx)); this.cz = Math.max(-lz, Math.min(lz, this.cz));
  }
  /** Zooms so that the world point under (X, Y) stays there, as far as the edges allow. */
  zoomAt(k: number, X = this.W / 2, Y = this.H / 2) { const [x, z] = this.toWorld(X, Y); this.ppm = Math.max(this.min, Math.min(this.max, this.ppm * k)); this.cx = x - (X - this.W / 2) / this.ppm; this.cz = z - (Y - this.H / 2) / this.ppm; this.clamp(); }
  pan(dX: number, dY: number) { this.cx -= dX / this.ppm; this.cz -= dY / this.ppm; this.clamp(); }
  fit() { this.cx = this.cz = 0; this.ppm = this.min; this.clamp(); }
  /** Opens on the country around the player instead of the whole territory. */
  around(x: number, z: number) { this.ppm = Math.max(this.min, Math.min(this.W, this.H) / 2600); this.cx = x; this.cz = z; this.clamp(); }
  center(x: number, z: number, ppm = Math.max(this.ppm, 2)) { this.cx = x; this.cz = z; this.ppm = ppm; this.clamp(); }
  /** A round distance whose bar is between 60 and 150 px long. */
  scale(): { metres: number; px: number } { for (const m of [10, 20, 50, 100, 200, 500, 1000, 2000]) if (m * this.ppm >= 60) return { metres: m, px: m * this.ppm }; return { metres: 1000, px: 1000 * this.ppm }; }
}
