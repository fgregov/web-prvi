import { QUESTS } from '../content/quests';
import type { Sim } from '../systems/Sim';
import { CATS, PLACES, type Place, type PlaceCat } from '../world/places';
import { LANDMARKS } from '../world/landmarks';
import { COUNTY_ROADS, STREETS } from '../world/streets';
import { REGIONS } from '../world/outlands';
import { POIS, ROADS, WORLD } from '../world/worldDefinition';
import { PLACE_ICON, iconPath } from './dom';

/** Base map image: 2 m per pixel. */
export const project = (x: number, z: number): [number, number] => [(x + WORLD.half) / 2, (z + WORLD.half) / 2];
export type Filters = Record<PlaceCat | 'main' | 'side' | 'names', boolean>;
export const defaultFilters = (): Filters => ({ main: true, side: true, names: true, ...(Object.fromEntries(Object.keys(CATS).map((k) => [k, true])) as Record<PlaceCat, boolean>) });
export interface MapOpts { S: number; H: number; cx: number; cz: number; ppm: number; clampEdge: boolean; filters: Filters; yaw: number; route?: { path: [number, number][]; road: boolean } | undefined; selected?: string | undefined }
/** Something on the map that can be pointed at. */
export interface Hit { id: string; x: number; z: number; X: number; Y: number; r: number; kind: 'place' | 'quest' | 'poi' | 'horse' | 'landmark'; place?: Place; label: string }

const paths = new Map<string, Path2D>();
const glyphPath = (id: string) => { let p = paths.get(id); if (!p) paths.set(id, (p = new Path2D(iconPath(id)))); return p; };
/** What stays visible while zoomed out: ranches everywhere, then lodging, medicine, weapons, stables and coaches. */
const WIDE = new Set<PlaceCat>(['farm', 'ranch']), KEY = new Set<PlaceCat>(['hotel', 'inn', 'gunsmith', 'doctor', 'stable', 'sheriff', 'transport', 'store']);
/** Region names, written large across the land when zoomed out; settlements claim their spots in order of size. */
const LAND_AT: Record<string, [number, number]> = { north: [560, -2130], hollow: [-2420, -1900], longgrass: [-2260, 60], riverlands: [420, 2250], plains: [2500, 1080], redstone: [2360, -640] };
const LANDS: [string, number, number][] = [...REGIONS.map((r): [string, number, number] => [r.name, ...LAND_AT[r.id]!]), ['Ravenwash County', 60, 330]];
const RANK = { town: 0, inn: 1, farm: 2, wild: 3 } as Record<string, number>, BY_SIZE = [...POIS].sort((a, b) => (RANK[a.kind] ?? 2) - (RANK[b.kind] ?? 2));
const ROAD_LINES = [...ROADS.slice(0, 12), ...COUNTY_ROADS.map((r) => r.pts)];
const INK = '#2a1d13', PAPER = '#f4e8c9';

export function drawMarkers(c: CanvasRenderingContext2D, g: Sim, o: MapOpts): Hit[] {
  const hits: Hit[] = [], mini = o.clampEdge, R = o.S / 2 - 20;
  const at = (x: number, z: number): [number, number, boolean] => {
    let X = (x - o.cx) * o.ppm, Y = (z - o.cz) * o.ppm, edge = false;
    if (mini) { const d = Math.hypot(X, Y); if (d > R) { X *= R / d; Y *= R / d; edge = true; } }
    return [o.S / 2 + X, o.H / 2 + Y, edge];
  };
  const off = (X: number, Y: number) => X < -30 || Y < -30 || X > o.S + 30 || Y > o.H + 30;
  c.lineJoin = c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  // Labels never cover one another: the first to claim a spot keeps it
  const taken: [number, number, number, number][] = [];
  const label = (t: string, X: number, Y: number, px: number, serif: boolean, dim = false) => {
    c.font = `${dim ? 'italic 600' : '700'} ${px}px ${serif ? '"Old Standard TT", serif' : '"Alegreya Sans", sans-serif'}`;
    const w = c.measureText(t).width / 2 + 3, b: [number, number, number, number] = [X - w, Y - px / 2, X + w, Y + px / 2];
    if (taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return;
    taken.push(b); c.lineWidth = serif ? 5 : 4; c.strokeStyle = 'rgba(244,232,201,.9)'; c.strokeText(t, X, Y); c.fillStyle = dim ? '#5d4a35' : INK; c.fillText(t, X, Y);
  };
  // Zoomed out, the roads would vanish into the picture: they are drawn again at a readable width
  if (!mini && o.ppm < 0.75) for (const [w, st] of [[3.6, 'rgba(107,74,48,.9)'], [1.8, '#f6ead0']] as const) { c.lineWidth = w; c.strokeStyle = st; for (const r of ROAD_LINES) { c.beginPath(); r.forEach(([x, z], i) => { const [X, Y] = at(x, z); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke(); } }
  if (o.route && o.route.path.length > 1) {
    c.save(); c.beginPath(); o.route.path.forEach(([x, z], i) => { const X = o.S / 2 + (x - o.cx) * o.ppm, Y = o.H / 2 + (z - o.cz) * o.ppm; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); });
    c.lineWidth = 6; c.strokeStyle = 'rgba(244,232,201,.85)'; c.stroke(); c.setLineDash(o.route.road ? [10, 7] : [2, 9]); c.lineWidth = 3.4; c.strokeStyle = '#1f6f78'; c.stroke(); c.restore();
  }
  // Street names once a town fills the view, written along the street itself
  if (!mini && o.filters.names && o.ppm > 1.5) {
    c.font = '600 12px "Old Standard TT", serif';
    for (const s of STREETS) {
      let b = 0, len = 0; for (let i = 0; i < s.pts.length - 1; i++) { const l = Math.hypot(s.pts[i + 1]![0] - s.pts[i]![0], s.pts[i + 1]![1] - s.pts[i]![1]); if (l > len) { len = l; b = i; } }
      const [ax, az] = s.pts[b]!, [bx, bz] = s.pts[b + 1]!, w = c.measureText(s.name).width; if (w > len * o.ppm - 14) continue;
      let X = 0, Y = 0, ok = false; // the first stretch of the street that no service symbol covers
      for (const t of [0.5, 0.3, 0.7, 0.18, 0.82]) { const half = (w / 2 + 6) / (len * o.ppm); if (t - half < 0 || t + half > 1) continue; [X, Y] = at(ax + (bx - ax) * t, az + (bz - az) * t); const ux = (bx - ax) / len, uz = (bz - az) / len; if (!PLACES.some((p) => { if (!o.filters[p.cat]) return false; const [px, py] = at(p.x, p.z), dx = px - X, dy = py - Y; return Math.abs(dx * ux + dy * uz) < w / 2 + 14 && Math.abs(dy * ux - dx * uz) < 17; })) { ok = true; break; } }
      if (!ok || off(X, Y)) continue; let a = Math.atan2(bz - az, bx - ax); if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI;
      c.save(); c.translate(X, Y); c.rotate(a); c.lineWidth = 4; c.strokeStyle = 'rgba(241,226,186,.95)'; c.strokeText(s.name, 0, 1); c.fillStyle = '#4a3524'; c.fillText(s.name, 0, 1); c.restore();
    }
  }
  // Settlements first, so that their names win over shop names
  if (!mini && o.filters.names && o.ppm < 0.24) for (const [t, x, z] of LANDS) { const [X, Y] = at(x, z); if (off(X, Y)) continue; c.save(); c.font = `600 ${o.ppm < 0.13 ? 13 : 21}px "Old Standard TT", serif`; c.fillStyle = 'rgba(74,50,32,.5)'; if ('letterSpacing' in c) c.letterSpacing = o.ppm < 0.13 ? '2px' : '4px'; c.fillText(t.toUpperCase(), X, Y); c.restore(); }
  if (!mini && o.filters.names) for (const p of BY_SIZE) {
    const [X, Y] = at(p.x, p.z); if (off(X, Y)) continue; const known = g.s.player.discoveredPoIs.includes(p.id), wild = p.kind === 'wild';
    if (wild) { c.save(); c.translate(X, Y); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(-8, 6); c.lineTo(-2, -5); c.lineTo(2, 1); c.lineTo(5, -3); c.lineTo(10, 6); c.stroke(); c.restore(); hits.push({ id: 'poi_' + p.id, x: p.safe[0], z: p.safe[1], X, Y, r: 14, kind: 'poi', label: p.name }); }
    label(p.name, X, wild ? Y - 17 : Y - Math.max(24, p.r * o.ppm * 0.72), p.kind === 'town' ? 19 : 15, true, !known);
  }
  const near = o.ppm > 1.05, badge = mini ? 13 : near ? 13 : 9.5;
  for (const p of PLACES) {
    if (!o.filters[p.cat]) continue; const [X, Y, e] = at(p.x, p.z); if (e || off(X, Y)) continue;
    // Zoomed out, a town shows only its landmark services; the rest appear on the way in
    if (!mini && o.ppm < (WIDE.has(p.cat) ? 0 : KEY.has(p.cat) ? 0.42 : 0.95) && o.selected !== p.id) continue;
    const sel = o.selected === p.id;
    c.beginPath(); c.arc(X, Y, badge + (sel ? 4 : 0), 0, 7); c.fillStyle = sel ? '#e8b64c' : PAPER; c.fill(); c.beginPath(); c.arc(X, Y, badge - 1.5, 0, 7); c.fillStyle = CATS[p.cat].color; c.fill();
    const k = (badge * 1.22) / 24; c.save(); c.translate(X - 12 * k, Y - 12 * k); c.scale(k, k); c.strokeStyle = '#fff7e2'; c.lineWidth = 2.3; c.stroke(glyphPath(PLACE_ICON[p.cat]!)); c.restore();
    hits.push({ id: p.id, x: p.x, z: p.z, X, Y, r: badge + 5, kind: 'place', place: p, label: p.name });
    if (!mini && (near || sel)) label(p.name, X, Y + badge + 9, 13, false);
  }
  if (!mini && o.filters.discovery) for (const l of LANDMARKS) {
    if (!g.s.discoveries.includes(l.id)) continue; const [X, Y] = at(l.x, l.z); if (off(X, Y)) continue; const s = near ? 11 : 8, k = (s * 1.2) / 24;
    c.beginPath(); c.arc(X, Y, s + 1.5, 0, 7); c.fillStyle = PAPER; c.fill(); c.beginPath(); c.arc(X, Y, s, 0, 7); c.fillStyle = CATS.discovery.color; c.fill(); c.save(); c.translate(X - 12 * k, Y - 12 * k); c.scale(k, k); c.strokeStyle = '#fff7e2'; c.lineWidth = 2.3; c.stroke(glyphPath(PLACE_ICON['discovery']!)); c.restore();
    hits.push({ id: 'lm_' + l.id, x: l.x, z: l.z, X, Y, r: s + 5, kind: 'landmark', label: l.name }); if (o.ppm > 0.5) label(l.name, X, Y + s + 9, 12, false);
  }
  const pin = (x: number, z: number, kind: 'diamond' | 'dot' | 'flag', col: string, s: number, text = ''): [number, number, boolean] => {
    const [X, Y, e] = at(x, z); if (off(X, Y)) return [X, Y, e]; c.beginPath();
    if (kind === 'diamond') { c.moveTo(X, Y - s); c.lineTo(X + s, Y); c.lineTo(X, Y + s); c.lineTo(X - s, Y); c.closePath(); } else if (kind === 'dot') c.arc(X, Y, s * 0.8, 0, 7); else { c.moveTo(X, Y); c.lineTo(X, Y - s * 2); c.lineTo(X + s * 1.3, Y - s * 1.5); c.lineTo(X, Y - s); }
    c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); c.fill(); if (text && !mini) label(text, X, Y - s - 10, 14, false); return [X, Y, e];
  };
  const hr = g.horse(); if (!g.s.player.mounted) { const [X, Y] = pin(hr.x, hr.z, 'dot', '#8a5a38', 8, near ? 'Your horse' : ''); hits.push({ id: 'horse', x: hr.x, z: hr.z, X, Y, r: 12, kind: 'horse', label: 'Your horse' }); }
  if (mini) for (const a of g.actors) if (!a.hidden && a.st !== 'defeated' && (a.hostile || (a.faction === 'law' && g.s.law.wantedLevel > 0)) && (a.st === 'combat' || a.st === 'cover' || a.st === 'search')) pin(a.x, a.z, 'dot', '#c8452e', 6);
  for (const q of Object.values(g.s.quests)) {
    if (q.status !== 'active') continue; const d = QUESTS[q.id]!; if (!(d.main ? o.filters.main : o.filters.side)) continue;
    const tr = q.id === g.s.trackedQuest; if (mini && !tr) continue; const s = g.quests.stage(q); if (!s) continue;
    for (const ob of s.objectives) { if (g.quests.isDone(q, ob)) continue; const p = g.quests.markerPos(q.id, ob); if (!p) continue; const [X, Y] = pin(p[0], p[1], 'diamond', d.main ? '#e8b64c' : '#8fb7c9', tr ? 11 : 9, tr ? d.title : ''); hits.push({ id: 'q_' + q.id + ob.id, x: p[0], z: p[1], X, Y, r: 15, kind: 'quest', label: `${d.title}: ${ob.desc}` }); }
  }
  if (g.s.waypoint) pin(g.s.waypoint.x, g.s.waypoint.z, 'flag', '#7fd0d6', 11);
  // Igrač
  const p = g.s.player, [X, Y] = at(p.position.x, p.position.z);
  c.save(); c.translate(X, Y); c.save(); c.rotate(-o.yaw + Math.PI); c.fillStyle = 'rgba(243,231,200,.28)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-20, -40); c.lineTo(20, -40); c.closePath(); c.fill(); c.restore();
  c.rotate(-p.yaw + Math.PI); c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.fillStyle = '#fff7e2'; c.strokeStyle = '#1d1712'; c.lineWidth = 3; c.stroke(); c.fill(); c.restore();
  return hits;
}
/** Compass rose and scale bar, drawn over the finished map. */
export function drawFrame(c: CanvasRenderingContext2D, W: number, H: number, s: { metres: number; px: number }) {
  c.save(); c.translate(W - 40, 46); c.lineJoin = 'round'; c.fillStyle = 'rgba(244,232,201,.92)'; c.beginPath(); c.arc(0, 0, 28, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
  for (let i = 0; i < 4; i++) { c.fillStyle = i ? INK : '#a3402f'; c.beginPath(); c.moveTo(0, -17); c.lineTo(4, 0); c.lineTo(-4, 0); c.closePath(); c.fill(); c.rotate(Math.PI / 2); }
  c.font = '700 11px "Old Standard TT", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; for (const [t, x, y] of [['N', 0, -22], ['E', 22, 0], ['S', 0, 22], ['W', -22, 0]] as const) c.fillText(t, x, y); c.restore();
  const x = W - s.px - 18, y = H - 20; c.fillStyle = 'rgba(244,232,201,.9)'; c.fillRect(x - 10, y - 22, s.px + 20, 34); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y + 3); c.lineTo(x + s.px, y + 3); c.lineTo(x + s.px, y - 4); c.stroke();
  c.fillStyle = INK; c.font = '700 13px "Alegreya Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(s.metres >= 1000 ? s.metres / 1000 + ' km' : s.metres + ' m', x + s.px / 2, y - 7);
}
