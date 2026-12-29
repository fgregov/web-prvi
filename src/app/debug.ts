import { h } from '../ui/dom';
import { STREETS } from '../world/streets';
import { POIS } from '../world/worldDefinition';
import type { App } from './App';

/** Development only. F3 shows live numbers about movement, people, sound and drawing. */
export function debugView(app: App, ui: HTMLElement) {
  Object.assign(globalThis, { game: app });
  const el = h('pre', { hidden: true, style: 'position:absolute;left:50%;top:8px;margin:0;padding:8px 12px;background:#000b;color:#dfe;font:12px/1.35 monospace;pointer-events:none;z-index:5' }); ui.append(el);
  // F4: streets, the road graph, place limits and people around the player, drawn over the view
  const c = h('canvas', { width: 520, height: 520, hidden: true, style: 'position:absolute;right:8px;top:8px;background:#000c;pointer-events:none;z-index:5' }) as HTMLCanvasElement; ui.append(c);
  addEventListener('keydown', (e) => { if (e.code === 'F4') { e.preventDefault(); c.hidden = !c.hidden; } });
  setInterval(() => {
    const g = app.sim, x = c.getContext('2d'); if (c.hidden || !g || !x) return; const p = g.s.player.position, k = 1.3, at = (a: number, b: number): [number, number] => [260 + (a - p.x) * k, 260 + (b - p.z) * k];
    const line = (a: readonly [number, number], b: readonly [number, number]) => { x.beginPath(); x.moveTo(...at(...a)); x.lineTo(...at(...b)); x.stroke(); }; x.clearRect(0, 0, 520, 520); x.font = '11px monospace';
    x.strokeStyle = '#caa24e'; x.lineWidth = 4; for (const s of STREETS) for (let i = 1; i < s.pts.length; i++) line(s.pts[i - 1]!, s.pts[i]!);
    x.strokeStyle = '#5cf'; x.lineWidth = 1; for (const n of g.nav.nodes) if (Math.hypot(n.x - p.x, n.z - p.z) < 260) for (const [m] of n.e) { const q = g.nav.nodes[m]!; line([n.x, n.z], [q.x, q.z]); }
    x.strokeStyle = '#7f7'; x.fillStyle = '#7f7'; for (const q of POIS) { x.beginPath(); x.arc(...at(q.x, q.z), q.r * k, 0, 7); x.stroke(); x.fillText(q.id, ...at(q.x, q.z)); }
    x.fillStyle = '#f66'; for (const a of g.actors) if (!a.hidden) { const [X, Y] = at(a.x, a.z); x.fillRect(X - 2, Y - 2, 4, 4); } x.fillStyle = '#fff'; x.fillRect(257, 257, 6, 6);
  }, 250);
  addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); el.hidden = !el.hidden; } });
  setInterval(() => {
    const g = app.sim; if (el.hidden || !g) return; const i = app.r.three.info.render, p = g.s.player.position, a = app.audio.stats(), b = g.world.buildingAt(p.x, p.z);
    const near = g.actors.filter((q) => !q.hidden).map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((x, y) => x.d - y.d).slice(0, 5);
    const town = [...POIS].sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z))[0]!, census = g.life.census(town.id), tiers = app.r.crowd();
    el.textContent = [`calls ${i.calls}  triangles ${i.triangles}`, `player ${p.x.toFixed(1)} ${p.z.toFixed(1)} speed ${g.playerSpeed.toFixed(1)} in ${b?.id ?? 'open air'} walkable ${g.world.walkable(p.x, p.z)}`, `horse ${g.horse().mode} ${g.gait} ${g.horseSpeed.toFixed(1)} m/s transition ${g.transition?.kind ?? '-'}`, `people ${g.actors.length} reserved spots ${g.life.reserved.size}`, `census ${town.id}: outdoors ${census.outdoors} indoors ${census.indoors} different people ${census.distinct} asleep ${census.asleep}`, `drawn people: full ${tiers.near} light ${tiers.far}  frame ${app.frameMs.toFixed(1)} ms`, `sound ${a.state} beds ${a.loops} voices ${a.voices}`, ...near.map(({ q, d }) => `${d.toFixed(1)} m ${q.name}: ${q.st} ${q.act ?? ''} ${q.station ?? ''} path ${q.path.length - q.pi}`)].join('\n');
  }, 200);
}
