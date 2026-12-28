import * as THREE from 'three';
import { PIANOS } from '../content/stations';
import { dist2 } from '../core/math';
import type { Sim } from '../systems/Sim';
import type { World } from '../world/World';
import { Geo } from './geo';
import { BLACK, LOW, STEP, WHITES, keyX, type Playing } from './keys';
import { MAT } from './material';
import { charMat } from './models';
import { BOTTLES, CUPS, bottle, crystal, cup, labelMat, type Cup, type Ware } from './props';
import type { Saloon, Thing } from './saloon';

const KEYS = Array.from({ length: 88 }, (_v, i) => ({ m: LOW + i, x: keyX(LOW + i), black: BLACK.has((LOW + i) % 12) }));
const SUIT = [0x9c2f28, 0x2a2624], CARDS = 90, KINDS = Object.keys(CUPS) as Cup[];

/** Small moving things of a saloon: the keys of the piano, cards, glasses, bottles and what is poured from them. */
export class Parlour {
  private all: THREE.InstancedMesh[] = []; private n = new Map<THREE.InstancedMesh, number>(); private white: THREE.InstancedMesh; private black: THREE.InstancedMesh; private faces: THREE.InstancedMesh[]; private chip: THREE.InstancedMesh[]; private jet: THREE.InstancedMesh; private cups = new Map<Cup, { glass: THREE.InstancedMesh; drink: THREE.InstancedMesh }>(); private jugs = new Map<number, THREE.InstancedMesh[]>();
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(); private P = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1); private down = new Float32Array(88); private C = new THREE.Color(); private A = new THREE.Quaternion();
  constructor(private scene: THREE.Scene, private w: World) {
    this.white = this.mk((g) => g.box(0, 0, 0, STEP - 0.0016, 0.02, 0.148, 0xefe7d2), WHITES); this.black = this.mk((g) => g.box(0, 0.014, 0.026, 0.0125, 0.02, 0.094, 0x17120f), 36);
    // Two faces of a pack: red and black pips on the front, a plain woven back
    this.faces = [0, 1].map((s) => this.mk((g) => { g.box(0, 0.0004, 0, 0.064, 0.0006, 0.09, 0xf1e8d2).box(0, -0.0004, 0, 0.064, 0.0006, 0.09, 0xf1e8d2).box(0, -0.0008, 0, 0.055, 0.0003, 0.081, 0x6a2c2a).box(0, -0.001, 0, 0.044, 0.0003, 0.07, 0x8a4a3e); for (const [x, z] of [[0, 0], [-0.017, -0.026], [0.017, 0.026], [0.017, -0.026], [-0.017, 0.026]] as const) g.box(x, 0.0008, z, 0.0085, 0.0003, 0.0085, SUIT[s]!, { ry: 0.785 }); for (const e of [-1, 1]) g.box(e * 0.026, 0.0008, e * 0.037, 0.005, 0.0003, 0.008, SUIT[s]!); }, CARDS));
    this.chip = [0xb8a888, 0x8d3a30].map((c) => this.mk((g) => g.cyl(0, 0.0016, 0, 0.0195, 0.0195, 0.0031, c, {}, 14).cyl(0, 0.0017, 0, 0.0125, 0.0125, 0.0033, 0xd8ccb0, {}, 12), 80));
    for (const k of KINDS) { const w0 = this.ware(); cup(w0, k, 0, 0, 0, 0, 0, 16); const [r0, r1] = CUPS[k].in, g = new Geo(); g.use(MAT.plain).cyl(0, 0.5, 0, r1, r0, 1, 0xffffff, {}, 16); if (k === 'mug') g.use(MAT.cloth).cyl(0, 1.05, 0, r1 * 0.98, r1, 0.1, 0xf6ecd4, {}, 14); this.cups.set(k, { drink: this.mk(g, 40, crystal, 1), glass: this.mk(w0.cr, 40, crystal, 2) }); }
    this.jet = this.mk((g) => g.cyl(0, 0.5, 0, 0.0036, 0.0022, 1, 0xffffff, {}, 7), 8, crystal, 1);
  }
  private ware(): Ware { return { g: new Geo(), gl: new Geo(), cr: new Geo(), lb: new Geo() }; }
  private mk(f: ((g: Geo) => void) | Geo, n: number, mat: THREE.Material = charMat, order = 0) { let g: Geo; if (f instanceof Geo) g = f; else { g = new Geo(); g.use(MAT.plain); f(g); } const m = new THREE.InstancedMesh(g.build(), mat, n); m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = order; m.receiveShadow = mat !== crystal; this.scene.add(m); this.all.push(m); return m; }
  private jug(k: number) { let l = this.jugs.get(k); if (!l) { const w = this.ware(); bottle(w, BOTTLES[k]!, 0, 0, 0, { fill: 0.6, seg: 16, open: true }); const lb = this.ware(); bottle(lb, BOTTLES[k]!, 0, 0, 0, { fill: 0 }); l = [this.mk(w.cr, 14, crystal, 2), this.mk(lb.lb, 14, labelMat())]; this.jugs.set(k, l); } return l; }
  private put(im: THREE.InstancedMesh, col?: number) { const i = this.n.get(im) ?? 0; if (i >= im.instanceMatrix.count) return; this.n.set(im, i + 1); this.M.compose(this.P, this.Q, this.S); im.setMatrixAt(i, this.M); if (col !== undefined) im.setColorAt(i, this.C.set(col)); }
  /** Sets position and rotation for something held or standing in the axes of a person at x, z turned by yaw. */
  private at(t: Thing, x: number, y: number, z: number, yaw: number) { const S = Math.sin(yaw), C = Math.cos(yaw); this.P.set(x + t.p[0] * C + t.p[2] * S, y + t.p[1], z - t.p[0] * S + t.p[2] * C); this.Q.setFromAxisAngle(UP, yaw).multiply(this.A.setFromAxisAngle(AZ, -t.b)).multiply(this.A.setFromAxisAngle(AX, -t.a)).multiply(this.A.setFromAxisAngle(UP, t.s)); }
  private glass(k: Cup, level: number, drink: number) { const c = this.cups.get(k)!, [, , y0, y1] = CUPS[k].in; this.put(c.glass); if (level > 0.03) { const h = (y1 - y0) * level, p = this.P.clone(); this.P.add(new THREE.Vector3(0, y0, 0).applyQuaternion(this.Q)); this.S.set(1, h, 1); this.put(c.drink, drink); this.S.set(1, 1, 1); this.P.copy(p); } }
  update(g: Sim, px: number, pz: number, dt: number, play: Playing | undefined, sal: Saloon) {
    this.n.clear();
    // Keys of the nearest piano
    const p = PIANOS.map((q) => ({ q, d: dist2(q.x, q.z, px, pz) })).sort((a, b) => a.d - b.d)[0];
    if (p && p.d < 26) {
      const { q } = p, y = this.w.ground(q.x - Math.sin(q.yaw), q.z - Math.cos(q.yaw)) + 0.722, C = Math.cos(q.yaw), S = Math.sin(q.yaw), on = play?.building === q.building ? play.down : undefined;
      KEYS.forEach((k, i) => { const t = on?.has(k.m) ? 1 : 0; this.down[i]! += (t - this.down[i]!) * Math.min(1, dt * (t ? 60 : 24)); this.E.set(this.down[i]! * 0.075, q.yaw, 0, 'YXZ'); this.Q.setFromEuler(this.E); this.P.set(q.x + k.x * C, y - this.down[i]! * 0.005, q.z - k.x * S); this.put(k.black ? this.black : this.white); });
    }
    for (const t of g.tables.tables.values()) if (dist2(t.def.x, t.def.z, px, pz) < 22) { sal.table(t); t.seats.forEach((s) => { const sp = sal.spotAt(s.x, s.z); if (!sp) return; const n = 3 + Math.min(9, t.wins?.get(s.id) ?? 0), y = sal.floor(sp); for (let i = 0; i < n; i++) { const pile = i % 2; this.at({ p: [0.2 + pile * 0.045, sp.top + Math.floor(i / 2) * 0.0033, sp.edge + 0.3], a: 0, b: 0, s: i }, sp.x, y, sp.z, sp.yaw); this.put(this.chip[pile]!); } }); }
    for (const c of sal.cards) { this.P.copy(c.p); this.Q.copy(c.q); this.put(this.faces[Math.floor(c.card / 13) % 2]!); }
    for (const s of sal.around) {
      const y = sal.floor(s), gl = s.glass; if (gl && gl.at.p[1] > -5) { const d = BOTTLES[gl.bottle]!.drink; if (gl.out) { this.P.set(gl.out.x, gl.out.y, gl.out.z); this.Q.setFromAxisAngle(UP, gl.out.s); } else this.at(gl.at, s.x, y, s.z, s.yaw); this.glass(gl.k, gl.level, d); if (s.pour) { const T = s.top; this.at({ p: [gl.rest[0], T + 0.015, gl.rest[2]], a: 0, b: 0, s: 0 }, s.x, y, s.z, s.yaw); this.S.set(1, CUPS[gl.k].h + 0.02, 1); this.put(this.jet, d); this.S.set(1, 1, 1); } }
      if (s.jug) { this.at(s.jug.at, s.x, y, s.z, s.yaw); for (const m of this.jug(s.jug.k)) this.put(m); }
    }
    for (const K of sal.keepers.values()) { const f = K.frame; if (!f) continue; if (K.bottle) { this.at(K.bottle.at, f.x, f.y, f.z, f.yaw); for (const m of this.jug(K.bottle.k)) this.put(m); } if (K.glass) { this.at(K.glass, f.x, f.y, f.z, f.yaw); this.glass('tumbler', 0, 0); } if (K.beer && K.serve?.glass) { this.at(K.beer, f.x, f.y, f.z, f.yaw); this.glass('mug', K.serve.glass.level, BOTTLES[2]!.drink); } }
    this.Q.identity(); for (const s of sal.stream) { this.P.set(s.x, s.y0, s.z); this.S.set(1.3, s.y1 - s.y0, 1.3); this.put(this.jet, s.c); } this.S.set(1, 1, 1);
    for (const m of this.all) { const n = this.n.get(m) ?? 0; m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  }
}
const UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);
