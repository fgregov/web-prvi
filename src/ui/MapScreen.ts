import type { App } from '../app/App';
import { dist2 } from '../core/math';
import { CATS, PLACES, type PlaceCat } from '../world/places';
import { POIS, WORLD } from '../world/worldDefinition';
import { streetAt } from '../content/dialogues';
import { PLACE_ICON, clear, h, icon } from './dom';
import { drawFrame, drawMarkers, type Filters, type Hit } from './map';
import { openState } from './hours';
import { MapView } from './mapView';

const metres = (d: number) => (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m');

/** The county map. It only reads world data and asks the simulation to set waypoints or travel. */
export function mapBody(app: App, close: () => void): HTMLElement {
  const g = app.sim!, p = g.s.player.position, f = app.mapFilters, v = new MapView();
  const cv = h('canvas', { class: 'mapc', tabindex: '0', 'aria-label': 'Map of Ravenwash County. Drag or use the arrow keys to pan, scroll or use plus and minus to zoom, Enter sets a waypoint at the center.' });
  const info = h('div', { class: 'minfo', role: 'status' }); let hits: Hit[] = [], sel: Hit | undefined, first = true, route = g.s.waypoint ? g.routeTo(g.s.waypoint.x, g.s.waypoint.z) : undefined, note = '';
  const draw = () => {
    if (!cv.isConnected) return; const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = r.width, H = r.height; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    v.resize(W, H); if (first) { first = false; v.around(p.x, p.z); }
    const c = cv.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#cdb88a'; c.fillRect(0, 0, cv.width, cv.height); const z = v.ppm * 2 * dpr;
    c.setTransform(z, 0, 0, z, (W / 2) * dpr - ((v.cx + WORLD.half) / 2) * z, (H / 2) * dpr - ((v.cz + WORLD.half) / 2) * z); c.imageSmoothingQuality = 'high'; c.drawImage(app.mapImage, 0, 0); c.lineWidth = 2; c.strokeStyle = '#5b4330'; c.strokeRect(0, 0, WORLD.half, WORLD.half); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    hits = drawMarkers(c, g, { S: W, H, cx: v.cx, cz: v.cz, ppm: v.ppm, clampEdge: false, filters: f, yaw: app.input.yaw, route, selected: sel?.id }); drawFrame(c, W, H, v.scale());
  };
  const wpRow = () => { const w = g.s.waypoint; return w && h('div', { class: 'wprow' }, h('p', {}, h('b', {}, 'Waypoint'), route?.road ? ` about ${metres(route.length)} by road, ${metres(dist2(w.x, w.z, p.x, p.z))} direct` : ` ${metres(dist2(w.x, w.z, p.x, p.z))} direct distance`), h('button', { click: () => { g.s.waypoint = null; route = undefined; note = 'Waypoint cleared.'; panel(); draw(); } }, 'Clear Waypoint')); };
  const setWp = (x: number, z: number) => { const r = g.setWaypoint(x, z); if (!r) note = 'There is no way to reach that spot. Pick a place closer to the trail.'; else { note = r.moved ? 'Waypoint set at the nearest reachable ground.' : 'Waypoint set.'; route = g.routeTo(r.x, r.z); } panel(); draw(); };
  const block = g.canFastTravel();
  const panel = () => {
    clear(info); const s = sel, pl = s?.place, poi = s?.kind === 'poi' ? POIS.find((q) => 'poi_' + q.id === s.id) : undefined;
    if (s) {
      const d = dist2(s.x, s.z, p.x, p.z);
      info.append(h('div', { class: 'mcard' }, h('h2', {}, pl ? pl.name : s.label), h('p', { class: 'dim' }, pl ? `${CATS[pl.cat].label} in ${POIS.find((q) => q.id === pl.poi)!.name}${streetAt(pl.x, pl.z) ? ', ' + streetAt(pl.x, pl.z) : ''}` : s.kind === 'quest' ? 'Quest objective' : s.kind === 'horse' ? 'Waiting for you' : s.kind === 'landmark' ? 'A place you discovered' : poi!.desc),
        ...(pl ? [pl.note ? h('p', {}, pl.note) : false, pl.services.length ? h('ul', { class: 'svc' }, pl.services.map((t) => h('li', {}, t))) : false, pl.services.length ? h('p', {}, openState(pl.hours, g.hour())) : false].filter(Boolean) as Node[] : []),
        h('p', {}, `${metres(d)} away`), h('button', { class: 'pri', click: () => setWp(s.x, s.z) }, 'Set Waypoint')));
    } else info.append(h('p', { class: 'dim' }, 'Select a symbol for details, or click open ground to set a waypoint.'));
    if (note) info.append(h('p', { class: note.startsWith('There') ? 'why' : 'okmsg' }, note)); const w = wpRow(); if (w) info.append(w);
  };
  const click = (X: number, Y: number) => {
    const hit = hits.map((q) => [q, Math.hypot(q.X - X, q.Y - Y)] as const).filter(([q, d]) => d < q.r).sort((a, b) => a[1] - b[1])[0]?.[0]; note = '';
    if (hit) { sel = hit; panel(); draw(); return; }
    sel = undefined; const w = g.s.waypoint; if (w) { const [wx, wy] = v.toScreen(w.x, w.z); if (Math.hypot(wx - X, wy - 10 - Y) < 16) { g.s.waypoint = null; route = undefined; note = 'Waypoint cleared.'; panel(); draw(); return; } }
    const [x, z] = v.toWorld(X, Y); if (Math.max(Math.abs(x), Math.abs(z)) > WORLD.half) { note = 'There is no way to reach that spot. It lies outside the county.'; panel(); draw(); return; } setWp(x, z);
  };
  // One finger or the mouse drags; two fingers pinch around their midpoint
  const ptr = new Map<number, [number, number]>(); let moved = 0, pinch = 0;
  const loc = (e: PointerEvent | WheelEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const mid = () => { const [a, b] = [...ptr.values()]; return { d: Math.hypot(a![0] - b![0], a![1] - b![1]), x: (a![0] + b![0]) / 2, y: (a![1] + b![1]) / 2 }; };
  cv.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); ptr.set(e.pointerId, loc(e)); try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } if (ptr.size === 1) moved = 0; else if (ptr.size === 2) { pinch = mid().d; moved = 99; } });
  cv.addEventListener('pointermove', (e) => {
    const a = ptr.get(e.pointerId), q = loc(e); if (!a) { const h0 = hits.some((k) => Math.hypot(k.X - q[0], k.Y - q[1]) < k.r); cv.style.cursor = h0 ? 'pointer' : ''; return; }
    if (ptr.size === 1) { moved += Math.hypot(q[0] - a[0], q[1] - a[1]); if (moved > 5) { v.pan(q[0] - a[0], q[1] - a[1]); draw(); } ptr.set(e.pointerId, q); }
    else if (ptr.size === 2) { const m0 = mid(); ptr.set(e.pointerId, q); const m = mid(); v.pan(m.x - m0.x, m.y - m0.y); if (pinch > 0 && m.d > 0) v.zoomAt(m.d / pinch, m.x, m.y); pinch = m.d; draw(); }
  });
  const up = (e: PointerEvent) => { const had = ptr.delete(e.pointerId); if (had && !ptr.size && moved <= 5 && e.type === 'pointerup') click(...loc(e)); if (ptr.size === 1) moved = 99; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); const [X, Y] = loc(e); v.zoomAt(Math.exp(-Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 32 : e.deltaY)) * 0.0022), X, Y); draw(); }, { passive: false });
  cv.addEventListener('keydown', (e) => { const m: Record<string, () => void> = { ArrowLeft: () => v.pan(60, 0), ArrowRight: () => v.pan(-60, 0), ArrowUp: () => v.pan(0, 60), ArrowDown: () => v.pan(0, -60), '+': () => v.zoomAt(1.25), '=': () => v.zoomAt(1.25), '-': () => v.zoomAt(0.8), Enter: () => { sel = undefined; setWp(v.cx, v.cz); } }, q = m[e.key]; if (q) { e.preventDefault(); e.stopPropagation(); q(); draw(); } });

  const chk = (k: keyof Filters, l: string, sym: Node) => h('label', { class: 'leg' }, h('input', { type: 'checkbox', checked: f[k], on: { change: (e) => { f[k] = (e.target as HTMLInputElement).checked; draw(); } } }), sym, l);
  const legend = h('div', { class: 'legend', hidden: !app.mapLegend },
    chk('main', 'Main story', h('i', { class: 'sym dia gold' })), chk('side', 'Side stories and jobs', h('i', { class: 'sym dia sky' })), chk('names', 'Place names', h('i', { class: 'sym nm' }, 'A')),
    ...(Object.keys(CATS) as PlaceCat[]).filter((c) => c === 'discovery' || PLACES.some((q) => q.cat === c)).map((c) => chk(c, CATS[c].label, h('i', { class: 'badge', style: `--b:${CATS[c].color}` }, icon(PLACE_ICON[c]!)))));
  const lb: HTMLButtonElement = h('button', { 'aria-expanded': String(app.mapLegend), click: () => { app.mapLegend = !app.mapLegend; legend.hidden = !app.mapLegend; lb.textContent = app.mapLegend ? 'Hide Legend' : 'Show Legend'; lb.setAttribute('aria-expanded', String(app.mapLegend)); } }, app.mapLegend ? 'Hide Legend' : 'Show Legend');
  const travel = h('details', { class: 'travel' }, h('summary', { tabindex: '0' }, 'Fast Travel'), h('p', { class: block ? 'why' : 'dim' }, block ?? 'Available between places you have visited. Time passes.'), POIS.filter((q) => g.s.player.discoveredPoIs.includes(q.id)).map((q) => h('button', { disabled: !!block, title: q.desc, click: () => { const w = g.fastTravel(q.id); if (w) { note = 'There is a problem: ' + w; panel(); } else close(); } }, q.name)));
  const body = h('div', { class: 'mapwrap' }, h('div', { class: 'mapbox' }, cv, h('p', { class: 'here' }, 'You are in ', h('b', {}, g.world.region(p.x, p.z))),
    h('div', { class: 'mapbtn' }, h('button', { 'aria-label': 'Zoom In', click: () => { v.zoomAt(1.4); draw(); } }, '+'), h('button', { 'aria-label': 'Zoom Out', click: () => { v.zoomAt(0.71); draw(); } }, '−'), h('button', { click: () => { v.center(p.x, p.z); draw(); } }, 'Center on Player'), h('button', { click: () => { v.fit(); draw(); } }, 'Fit Whole Map'))),
    h('aside', {}, info, lb, legend, travel));
  panel(); requestAnimationFrame(draw); app.onResizeMap = draw;
  return body;
}
