import { QUESTS } from '../content/quests';
import { NPCS } from '../content/npcs';
import { SHOPS } from '../content/items';
import type { Sim } from '../systems/Sim';
import { BUILDINGS } from '../world/layout';
import { POIS } from '../world/worldDefinition';

/** Osnovna slika karte: 800×800 px, 2 m po pikselu. */
export const project = (x: number, z: number): [number, number] => [(x + 800) / 2, (z + 800) / 2];
export interface Filters { main: boolean; side: boolean; shops: boolean; stables: boolean; places: boolean }
export interface MapOpts { S: number; H: number; cx: number; cz: number; ppm: number; clampEdge: boolean; filters: Filters; labels: boolean; yaw: number }

const SHOP_POS = Object.values(SHOPS).flatMap((s) => { const n = NPCS.find((q) => q.id === s.keeper); return n ? [{ name: s.name, x: n.work[0], z: n.work[1] }] : []; });
export const STABLES = BUILDINGS.filter((b) => b.kind === 'stable');

export function drawMarkers(c: CanvasRenderingContext2D, g: Sim, o: MapOpts) {
  const k0 = o.ppm;
  const at = (x: number, z: number): [number, number, boolean] => {
    let X = (x - o.cx) * k0, Y = (z - o.cz) * k0, edge = false; const R = o.S / 2 - 20;
    if (o.clampEdge) { const d = Math.hypot(X, Y); if (d > R) { X *= R / d; Y *= R / d; edge = true; } }
    return [o.S / 2 + X, o.H / 2 + Y, edge];
  };
  const k = o.clampEdge ? 1 : 0.9; c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const glyph = (x: number, z: number, kind: 'diamond' | 'dot' | 'square' | 'house' | 'flag', col: string, s: number, label = '', only = false) => {
    const [X, Y, e] = at(x, z); if (only && e) return; if (X < -20 || Y < -20 || X > o.S + 20 || Y > o.H + 20) return;
    c.beginPath(); s *= k;
    if (kind === 'diamond') { c.moveTo(X, Y - s); c.lineTo(X + s, Y); c.lineTo(X, Y + s); c.lineTo(X - s, Y); c.closePath(); }
    else if (kind === 'dot') c.arc(X, Y, s * 0.8, 0, 7);
    else if (kind === 'house') { c.moveTo(X, Y - s); c.lineTo(X + s, Y - s * 0.1); c.lineTo(X + s * 0.7, Y + s * 0.8); c.lineTo(X - s * 0.7, Y + s * 0.8); c.lineTo(X - s, Y - s * 0.1); c.closePath(); }
    else if (kind === 'flag') { c.moveTo(X - 2, Y + s); c.lineTo(X - 2, Y - s); c.lineTo(X + s, Y - s * 0.4); c.lineTo(X - 2, Y); }
    else c.rect(X - s * 0.7, Y - s * 0.7, s * 1.4, s * 1.4);
    c.fillStyle = col; c.strokeStyle = '#1d1712'; c.lineWidth = 3; c.stroke(); c.fill();
    if (label && o.labels) { c.font = '700 14px "Alegreya Sans", sans-serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(29,23,18,.85)'; c.strokeText(label, X, Y - s - 10); c.fillStyle = '#f3e7c8'; c.fillText(label, X, Y - s - 10); }
  };
  if (o.filters.places) for (const p of POIS) { const d = g.s.player.discoveredPoIs.includes(p.id); if (!d) { const [X, Y] = at(p.x, p.z); c.font = '700 20px "Zilla Slab", serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(29,23,18,.75)'; c.strokeText('?', X, Y); c.fillStyle = '#d9c79c'; c.fillText('?', X, Y); } else if (o.labels) { const [X, Y] = at(p.x, p.z - p.r * 0.7); c.font = '700 19px "Zilla Slab", serif'; c.lineWidth = 5; c.strokeStyle = 'rgba(29,23,18,.85)'; c.strokeText(p.name, X, Y); c.fillStyle = '#f3e7c8'; c.fillText(p.name, X, Y); } }
  const near = o.ppm > 0.9;
  if (o.filters.shops) for (const s of SHOP_POS) if (o.clampEdge || near) glyph(s.x, s.z, 'square', '#5c8d92', 7, near && o.labels ? s.name : '', true);
  if (o.filters.stables) for (const s of STABLES) glyph(s.x, s.z, 'house', '#9b8059', 8, near ? s.name : '', true);
  const hr = g.horse(); if (!g.s.player.mounted) glyph(hr.x, hr.z, 'dot', '#8a5a38', 8, o.labels ? 'Horse' : '');
  if (o.clampEdge) for (const a of g.actors) if (!a.hidden && a.st !== 'defeated' && (a.hostile || (a.faction === 'law' && g.s.law.wantedLevel > 0)) && (a.st === 'combat' || a.st === 'cover' || a.st === 'search')) glyph(a.x, a.z, 'dot', '#c8452e', 6);
  for (const q of Object.values(g.s.quests)) {
    if (q.status !== 'active') continue; const d = QUESTS[q.id]!; if (!(d.main ? o.filters.main : o.filters.side)) continue;
    const tr = q.id === g.s.trackedQuest; if (o.clampEdge && !tr) continue; const s = g.quests.stage(q); if (!s) continue;
    for (const ob of s.objectives) { if (g.quests.isDone(q, ob)) continue; const p = g.quests.markerPos(q.id, ob); if (p) glyph(p[0], p[1], 'diamond', d.main ? '#e8b64c' : '#e6d6b2', tr ? 11 : 8, tr ? d.title : ''); }
  }
  if (g.s.waypoint) glyph(g.s.waypoint.x, g.s.waypoint.z, 'flag', '#7fd0d6', 11);
  // Igrač
  const p = g.s.player, [X, Y] = at(p.position.x, p.position.z);
  c.save(); c.translate(X, Y); c.save(); c.rotate(-o.yaw + Math.PI); c.fillStyle = 'rgba(243,231,200,.22)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-20, -40); c.lineTo(20, -40); c.closePath(); c.fill(); c.restore();
  c.rotate(-p.yaw + Math.PI); c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.fillStyle = '#fff7e2'; c.strokeStyle = '#1d1712'; c.lineWidth = 3; c.stroke(); c.fill(); c.restore();
}
