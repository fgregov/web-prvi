import { QUESTS } from '../content/quests';
import { wrapAngle } from '../core/math';
import type { Sim } from '../systems/Sim';
import type { World } from '../world/World';
import { BUILDINGS, FENCES } from '../world/layout';
import { PLACES } from '../world/places';
import { COUNTY_ROADS, RAIL, STREETS } from '../world/streets';
import { ROADS } from '../world/worldDefinition';
import { PLACE_ICON, iconPath } from './dom';

/** Colours of the small map: old paper, ink and a few faded washes. */
export const TONE = { paper: '#C8B58D', road: '#8F7959', house: '#504231', water: '#748C90', green: '#79815B', player: '#F7EED9', danger: '#9C382D', edge: '#4B3927', gold: '#B98A35' };
const HALF = 230, K = 3, S = HALF * 2 * K; // one sheet covers 460 m at three pixels per metre
type Line = { p: readonly (readonly [number, number])[]; w: number };
const lines: Line[] = [...ROADS.slice(0, 12).map((p) => ({ p, w: 5.4 })), ...COUNTY_ROADS.map((r) => ({ p: r.pts, w: 5 })), ...STREETS.map((s) => ({ p: s.pts, w: s.type === 'lane' ? 3.8 : 6.2 }))];
const glyphs = new Map<string, Path2D>(); const glyph = (id: string) => { let g = glyphs.get(id); if (!g) glyphs.set(id, (g = new Path2D(iconPath(id)))); return g; };

/**
 * The round map in the corner. It is drawn from the world itself in every frame, so it slides and turns without steps;
 * the land under it is a sheet that is painted anew only after the player has ridden a good part of the way across it.
 */
export class MiniMap {
  private sheet = document.createElement('canvas'); private sx = 1e9; private sz = 1e9; private grain: CanvasPattern | null | undefined; private paper: HTMLImageElement | undefined;
  private x = 1e9; private z = 0; private a = 0; private zoom = 0;
  constructor(readonly el: HTMLCanvasElement, private w: World) { this.sheet.width = this.sheet.height = S; const im = new Image(); im.onload = () => { this.paper = im; this.sx = 1e9; }; im.src = new URL('art/paper.webp', document.baseURI).href; }
  reset() { this.x = 1e9; }

  private paint(cx: number, cz: number) {
    this.sx = cx; this.sz = cz; const c = this.sheet.getContext('2d')!, T = this.w.terrain, u = (x: number) => (x - cx + HALF) * K, v = (z: number) => (z - cz + HALF) * K, near = (x: number, z: number, r = 0) => Math.abs(x - cx) < HALF + r && Math.abs(z - cz) < HALF + r;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = TONE.paper; c.fillRect(0, 0, S, S); c.lineJoin = c.lineCap = 'round';
    // Woods and brush: soft green washes, heavier where trees stand close together
    c.fillStyle = TONE.green; c.globalAlpha = 0.34; c.beginPath(); for (const p of this.w.plants) if (p.k !== 'rock' && p.k !== 'cactus' && p.k !== 'dead' && near(p.x, p.z, 8)) { const r = (p.k === 'bush' ? 1.4 : 3.4) * p.s * K; c.moveTo(u(p.x) + r, v(p.z)); c.arc(u(p.x), v(p.z), r, 0, 7); } c.fill(); c.globalAlpha = 1;
    // Water: the same field that shapes the river bed, with a darker line along the bank
    const n = HALF + 1, im = c.createImageData(n, n); let wet = false; const R = 0x74, G = 0x8c, B = 0x90;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = Math.abs(T.riverAt(cx - HALF + i * 2, cz - HALF + j * 2)); if (d > 13) continue; wet = true; const k = (j * n + i) * 4, a = Math.max(0, Math.min(1, (11 - d) / 1.6)), bank = Math.max(0, 1 - Math.abs(d - 10.4) / 1.8); im.data[k] = R - bank * 34; im.data[k + 1] = G - bank * 34; im.data[k + 2] = B - bank * 34; im.data[k + 3] = Math.max(a, bank * 0.75) * 255; }
    if (wet) { const t = document.createElement('canvas'); t.width = t.height = n; t.getContext('2d')!.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(t, -K, -K, n * 2 * K, n * 2 * K); }
    const path = (p: Line['p']) => { c.beginPath(); p.forEach(([x, z], i) => { if (i) c.lineTo(u(x), v(z)); else c.moveTo(u(x), v(z)); }); c.stroke(); };
    const here = lines.filter((l) => l.p.some(([x, z], i) => { const q = l.p[i + 1]; return near(x, z, 12) || (q !== undefined && Math.min(x, q[0]) < cx + HALF && Math.max(x, q[0]) > cx - HALF && Math.min(z, q[1]) < cz + HALF && Math.max(z, q[1]) > cz - HALF); }));
    c.strokeStyle = TONE.house; c.globalAlpha = 0.4; for (const l of here) { c.lineWidth = (l.w + 1.5) * K; path(l.p); } c.globalAlpha = 1; c.strokeStyle = TONE.road; for (const l of here) { c.lineWidth = l.w * K; path(l.p); }
    c.strokeStyle = TONE.house; c.lineWidth = 1 * K; path(RAIL); c.lineWidth = 2.6 * K; c.lineCap = 'butt'; c.setLineDash([0.7 * K, 2.6 * K]); path(RAIL); c.setLineDash([]);
    c.globalAlpha = 0.55; c.lineWidth = 0.7 * K; for (const [, x0, z0, x1, z1] of FENCES) if (near(x0, z0) || near(x1, z1)) path([[x0, z0], [x1, z1]]); c.globalAlpha = 1;
    for (const b of BUILDINGS) { if (!near(b.x, b.z, 14)) continue; const s = b.door === 'e' || b.door === 'w', bw = s ? b.d : b.w, bd = s ? b.w : b.d; c.fillStyle = TONE.house; c.fillRect(u(b.x) - (bw / 2) * K, v(b.z) - (bd / 2) * K, bw * K, bd * K); c.strokeStyle = 'rgba(200,181,141,.38)'; c.lineWidth = 0.5 * K; c.beginPath(); if (bw > bd) { c.moveTo(u(b.x) - (bw / 2) * K, v(b.z)); c.lineTo(u(b.x) + (bw / 2) * K, v(b.z)); } else { c.moveTo(u(b.x), v(b.z) - (bd / 2) * K); c.lineTo(u(b.x), v(b.z) + (bd / 2) * K); } c.stroke(); }
    // Fibres and creases of the sheet go over everything, as if it had been printed on
    if (this.paper) { this.grain ??= c.createPattern(this.paper, 'repeat'); if (this.grain) { c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.5; c.fillStyle = this.grain; c.fillRect(0, 0, S, S); c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.16; c.fillRect(0, 0, S, S); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; } }
  }

  /** `yaw` is where the camera looks; without `turn` north stays at the top. Returns the angle at which north lies on the rim. */
  draw(g: Sim, yaw: number, turn: boolean, dt: number): number {
    const css = this.el.clientWidth || 190, px = Math.round(css * Math.min(2, devicePixelRatio || 1)); if (this.el.width !== px) this.el.width = this.el.height = px;
    const c = this.el.getContext('2d')!, p = g.s.player.position, far = Math.hypot(p.x - this.x, p.z - this.z) > 30, k = far ? 1 : 1 - Math.exp(-dt * 16), inside = g.world.buildingAt(p.x, p.z);
    this.x += (p.x - this.x) * k; this.z += (p.z - this.z) * k; const want = turn ? yaw + Math.PI : 0; this.a = far ? want : this.a + wrapAngle(want - this.a) * (1 - Math.exp(-dt * 14));
    // Metres from the middle to the rim: close in a room, wide on horseback
    const reach = inside ? 32 : g.s.player.mounted ? 125 : 82; this.zoom = far || !this.zoom ? reach : this.zoom + (reach - this.zoom) * (1 - Math.exp(-dt * 2.2));
    if (Math.max(Math.abs(p.x - this.sx), Math.abs(p.z - this.sz)) > HALF - this.zoom - 14 || this.sx > 1e8) this.paint(p.x, p.z);
    const m = px / 2 / this.zoom, R = px / 2, U = px / 190, cos = Math.cos(this.a), sin = Math.sin(this.a);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = TONE.paper; c.fillRect(0, 0, px, px); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.translate(R, R); c.rotate(this.a); c.scale(m / K, m / K); c.drawImage(this.sheet, (this.sx - HALF - this.x) * K, (this.sz - HALF - this.z) * K); c.setTransform(1, 0, 0, 1, 0, 0);
    const rim = R - 11 * U, at = (x: number, z: number): [number, number, boolean] => { const dx = (x - this.x) * m, dz = (z - this.z) * m; let X = dx * cos - dz * sin, Y = dx * sin + dz * cos; const d = Math.hypot(X, Y), out = d > rim; if (out) { X *= rim / d; Y *= rim / d; } return [R + X, R + Y, out]; };
    c.lineJoin = c.lineCap = 'round';
    // Services, stables and lodging: small ink stamps, only while they are really in sight on the sheet
    for (const s of PLACES) { if (Math.abs(s.x - this.x) > this.zoom || Math.abs(s.z - this.z) > this.zoom) continue; const [X, Y, out] = at(s.x, s.z); if (out) continue; const r = 7.6 * U, q = (r * 1.34) / 24; c.beginPath(); c.arc(X, Y, r, 0, 7); c.fillStyle = 'rgba(58,45,32,.94)'; c.fill(); c.lineWidth = 0.9 * U; c.strokeStyle = '#D8C6A4'; c.stroke(); c.save(); c.translate(X - 12 * q, Y - 12 * q); c.scale(q, q); c.lineWidth = 2; c.strokeStyle = '#EFE3C6'; c.stroke(glyph(PLACE_ICON[s.cat]!)); c.restore(); }
    const mark = (x: number, z: number, kind: 'diamond' | 'dot' | 'flag', col: string, s: number) => { const [X, Y] = at(x, z); s *= U; c.beginPath(); if (kind === 'diamond') { c.moveTo(X, Y - s); c.lineTo(X + s * 0.78, Y); c.lineTo(X, Y + s); c.lineTo(X - s * 0.78, Y); c.closePath(); } else if (kind === 'dot') c.arc(X, Y, s, 0, 7); else { c.moveTo(X, Y + s); c.lineTo(X, Y - s); c.lineTo(X + s * 1.2, Y - s * 0.45); c.lineTo(X, Y + s * 0.1); } c.fillStyle = col; c.strokeStyle = 'rgba(30,22,15,.92)'; c.lineWidth = 2 * U; c.stroke(); c.fill(); };
    const hr = g.horse(); if (!g.s.player.mounted) mark(hr.x, hr.z, 'dot', '#7A4A2A', 3.6);
    for (const a of g.actors) if (!a.hidden && a.st !== 'defeated' && (a.hostile || (a.faction === 'law' && g.s.law.wantedLevel > 0)) && (a.st === 'combat' || a.st === 'cover' || a.st === 'search')) mark(a.x, a.z, 'dot', TONE.danger, 3.8);
    const q = g.s.trackedQuest ? g.s.quests[g.s.trackedQuest] : undefined; if (q?.status === 'active') { const d = QUESTS[q.id]!, st = g.quests.stage(q); if (st) for (const ob of st.objectives) { if (g.quests.isDone(q, ob)) continue; const o = g.quests.markerPos(q.id, ob); if (o) mark(o[0], o[1], 'diamond', d.main ? TONE.gold : TONE.player, 7); } }
    if (g.s.waypoint) mark(g.s.waypoint.x, g.s.waypoint.z, 'flag', '#A9BFC0', 6.5);
    // The player, exactly in the middle: what the camera sees, then the arrow
    const see = c.createRadialGradient(R, R, 0, R, R, 46 * U); see.addColorStop(0, 'rgba(247,238,217,.42)'); see.addColorStop(1, 'rgba(247,238,217,0)'); const v = this.a - yaw - Math.PI / 2 + Math.PI; c.beginPath(); c.moveTo(R, R); c.arc(R, R, 46 * U, v - 0.46, v + 0.46); c.closePath(); c.fillStyle = see; c.fill();
    c.save(); c.translate(R, R); c.rotate(this.a - g.s.player.yaw + Math.PI); c.scale(U, U); c.beginPath(); c.moveTo(0, -8.4); c.lineTo(5.6, 6); c.lineTo(0, 3); c.lineTo(-5.6, 6); c.closePath(); c.lineWidth = 2.4; c.strokeStyle = 'rgba(30,22,15,.95)'; c.stroke(); c.fillStyle = TONE.player; c.fill(); c.restore();
    // Edges of an old print darken
    const sh = c.createRadialGradient(R, R, R * 0.66, R, R, R); sh.addColorStop(0, 'rgba(60,42,24,0)'); sh.addColorStop(1, 'rgba(48,33,19,.5)'); c.fillStyle = sh; c.fillRect(0, 0, px, px);
    return this.a;
  }
}
