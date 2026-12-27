import { h } from '../ui/dom';
import type { App } from './App';

/** Development only. F3 shows live numbers about movement, people, sound and drawing. */
export function debugView(app: App, ui: HTMLElement) {
  const el = h('pre', { hidden: true, style: 'position:absolute;left:50%;top:8px;margin:0;padding:8px 12px;background:#000b;color:#dfe;font:12px/1.35 monospace;pointer-events:none;z-index:5' }); ui.append(el);
  addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); el.hidden = !el.hidden; } });
  setInterval(() => {
    const g = app.sim; if (el.hidden || !g) return; const i = app.r.three.info.render, p = g.s.player.position, a = app.audio.stats(), b = g.world.buildingAt(p.x, p.z);
    const near = g.actors.filter((q) => !q.hidden).map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((x, y) => x.d - y.d).slice(0, 5);
    el.textContent = [`calls ${i.calls}  triangles ${i.triangles}`, `player ${p.x.toFixed(1)} ${p.z.toFixed(1)} speed ${g.playerSpeed.toFixed(1)} in ${b?.id ?? 'open air'} walkable ${g.world.walkable(p.x, p.z)}`, `horse ${g.horse().mode} ${g.gait} ${g.horseSpeed.toFixed(1)} m/s transition ${g.transition?.kind ?? '-'}`, `people ${g.actors.length} reserved spots ${g.life.reserved.size}`, `sound ${a.state} beds ${a.loops} voices ${a.voices}`, ...near.map(({ q, d }) => `${d.toFixed(1)} m ${q.name}: ${q.st} ${q.act ?? ''} ${q.station ?? ''} path ${q.path.length - q.pi}`)].join('\n');
  }, 200);
}
