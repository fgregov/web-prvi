import { ENCOUNTERS } from '../content/encounters';
import { dist2 } from '../core/math';
import type { Actor } from './types';
import type { Sim } from './Sim';

const DYN = ['lost', 'cart', 'debt', 'peddler', 'ambush'] as const;
/** Fiksne i nasumične skupine. Trajno se sprema samo tko je izbačen i što je preuzeto. */
export class EncounterSystem {
  private dynCd = 70;
  private n = 0;
  dynProps: { id: string; x: number; z: number }[] = [];
  constructor(private g: Sim) {}
  state(id: string) { return (this.g.s.encounters[id] ??= { status: 'active', out: [], looted: [] }); }

  update(dt: number) {
    const g = this.g, p = g.s.player.position;
    for (const e of Object.values(ENCOUNTERS)) {
      const cond = e.if(g) && g.s.encounters[e.id]?.status !== 'cleared', here = g.actors.some((a) => a.enc === e.id);
      if (cond && !here && dist2(p.x, p.z, e.x, e.z) < 150) {
        const st = this.state(e.id);
        for (const f of e.foes) if (!st.out.includes(f.id)) {
          const pt = g.world.freeNear(f.x, f.z, 0.5) ?? [f.x, f.z];
          const parley = e.foes.some((q) => q.parley);
          g.addActor({ id: f.id, kind: 'human', name: f.name, faction: e.law === 'company' ? 'company' : 'outlaw', x: pt[0], z: pt[1], yaw: f.yaw ?? 0, hp: f.hp, hostile: !parley, look: f.look, foe: f, enc: e.id, range: f.range, dmg: f.dmg, ...(f.parley ? { node: f.parley } : {}) });
        }
      } else if (here && (!cond || dist2(p.x, p.z, e.x, e.z) > 240)) {
        for (const a of g.actors.filter((q) => q.enc === e.id)) if (dist2(a.x, a.z, p.x, p.z) > 45) g.remove(a.id);
      }
    }
    this.dynamic(dt);
  }
  provoke(id: string) { for (const a of this.g.actors) if (a.enc === id && a.st !== 'defeated' && a.st !== 'surrender') { a.hostile = true; a.st = 'alert'; a.t = 1.1; } }
  out(a: Actor) {
    if (!a.enc) return;
    const st = this.state(a.enc);
    if (!st.out.includes(a.id)) st.out.push(a.id);
    const e = ENCOUNTERS[a.enc];
    if (e && st.status === 'active' && e.foes.every((f) => st.out.includes(f.id))) this.finish(a.enc);
    if (!e && this.g.actors.every((q) => q.enc !== a.enc || q.st === 'defeated' || q.st === 'surrender')) { this.g.toast('The ambush was driven off.', 'info'); this.g.rep('community', 2, 'Safer road'); }
  }
  /** Mirno rješenje: skupina više nije prijetnja. */
  clear(id: string, leave = false) {
    const st = this.state(id);
    if (st.status === 'cleared') return;
    for (const a of this.g.actors.filter((q) => q.enc === id)) {
      if (!st.out.includes(a.id)) st.out.push(a.id);
      a.hostile = false; a.st = 'surrender';
      if (leave) { a.st = 'flee'; a.t = 14; a.think = 0; }
    }
    for (const f of ENCOUNTERS[id]?.foes ?? []) if (!st.out.includes(f.id)) st.out.push(f.id);
    this.finish(id);
  }
  private finish(id: string) {
    this.state(id).status = 'cleared';
    ENCOUNTERS[id]?.onClear?.(this.g);
    this.g.emit('enc:' + id);
  }
  loot(a: Actor) {
    const g = this.g, st = this.state(a.enc ?? 'misc');
    if (a.looted || st.looted.includes(a.id)) return;
    a.looted = true; st.looted.push(a.id);
    if (a.kind === 'deer' || a.kind === 'rabbit') { g.give(a.kind === 'deer' ? 'hide_deer' : 'hide_rabbit', 1); g.remove(a.id); return; }
    const am = Math.min(4, 120 - g.s.player.reserveAmmo);
    g.s.player.reserveAmmo += am;
    g.toast(`+${am} ammunition`, 'info');
    g.money(150, 'Supplies');
  }
  endDyn() { const a = this.g.lastTalk; if (a?.dyn) { a.node = undefined as never; delete a.node; a.st = 'travel'; a.t = 60; } }

  private dynamic(dt: number) {
    const g = this.g, p = g.s.player.position;
    for (const a of g.actors) if (a.dyn && dist2(a.x, a.z, p.x, p.z) > 170) g.remove(a.id);
    this.dynProps = this.dynProps.filter((q) => dist2(q.x, q.z, p.x, p.z) < 170);
    this.dynCd -= dt;
    if (this.dynCd > 0) return;
    this.dynCd = 18;
    const active = new Set(g.actors.filter((a) => a.dyn).map((a) => a.dyn));
    if (active.size >= 2 || g.s.law.wantedLevel > 0 || g.inCombat() || g.storyBusy() || g.world.poiAt(p.x, p.z, 25)) return;
    const node = g.nav.nodes.filter((q) => { const d = dist2(q.x, q.z, p.x, p.z); return d > 65 && d < 120 && !g.world.poiAt(q.x, q.z, 45) && g.world.terrain.riverAt(q.x, q.z) > 30; });
    if (!node.length) return;
    const at = g.rng.pick(node), kind = g.rng.pick(DYN), id = 'dyn' + ++this.n + '_' + Math.floor(g.time);
    const pt = g.world.freeNear(at.x + 2.5, at.z + 1.5, 0.6);
    if (!pt) return;
    this.dynCd = 95;
    const look = { skin: g.rng.pick([0xe0b08c, 0x8a5a3c, 0x5f3d2a, 0xc98f68]), coat: g.rng.pick([0x7a6a50, 0x6a7a8a, 0x8a5a4a, 0x5a6a4a]), pants: 0x3a342c, hat: 0x5a4630, hair: 0x2a1c12 };
    if (kind === 'ambush') {
      for (let i = 0; i < 2; i++) { const q = g.world.freeNear(pt[0] + i * 4, pt[1] + 3, 0.5) ?? pt; g.addActor({ id: id + '_b' + i * 2, kind: 'human', name: 'Highway Robber', faction: 'outlaw', x: q[0], z: q[1], hp: 50, hostile: true, look: { ...look, beard: true }, enc: id, dyn: id, range: 24, dmg: 6, foe: { id: id + i, name: 'Highway Robber', x: q[0], z: q[1], hp: 50, dmg: 6, range: 24, look } }); }
      return;
    }
    g.addActor({ id, kind: 'human', name: { lost: 'Lost Traveler', cart: 'Wagon Driver', debt: 'Woman with a Paper', peddler: 'Traveling Peddler' }[kind], faction: 'civil', x: pt[0], z: pt[1], hp: 50, hostile: false, look: { ...look, ...(kind === 'debt' ? { skirt: true } : {}) }, dyn: id, node: 'dyn_' + kind, range: 0, dmg: 0 });
    if (kind === 'cart' || kind === 'peddler') this.dynProps.push({ id, x: pt[0] + 2.4, z: pt[1] + 0.5 });
  }
}
