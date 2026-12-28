import * as THREE from 'three';
import { PIANOS } from '../content/stations';
import { dist2 } from '../core/math';
import type { Sim } from '../systems/Sim';
import type { World } from '../world/World';
import { Geo } from './geo';
import { MAT } from './material';
import type { Human } from './human';
import { charMat } from './models';
import { B } from './people';

/** What the piano is doing right now: which keys are down and where the two hands are. */
export interface Playing { building: string; station: string; down: ReadonlySet<number>; hands: { lx: number; rx: number; ll: number; rl: number } }
const LOW = 21, WHITES = 52, STEP = 0.0246, BLACK = new Set([1, 3, 6, 8, 10]);
/** Middle of a key, measured from the middle of the keyboard towards the player's left. */
export function keyX(m: number): number { let w = 0; for (let i = LOW; i < m; i++) if (!BLACK.has(i % 12)) w++; return (WHITES / 2 - w - (BLACK.has(m % 12) ? 0 : 0.5)) * STEP; }
const KEYS = Array.from({ length: 88 }, (_v, i) => ({ m: LOW + i, x: keyX(LOW + i), black: BLACK.has((LOW + i) % 12) }));
const SUIT = [0x9c2f28, 0x2a2624, 0x9c2f28, 0x2a2624];
const CARDS = 72;

/** Small moving things of a saloon: the keys of the piano, and the cards in hands and on tables. */
export class Parlour {
  private white: THREE.InstancedMesh; private black: THREE.InstancedMesh; private faces: THREE.InstancedMesh[] = []; private n = [0, 0]; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private P = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1); private down = new Float32Array(88); private W = new THREE.Vector3(); private quat = new THREE.Quaternion();
  constructor(scene: THREE.Scene, private w: World) {
    const mk = (f: (g: Geo) => void, n: number) => { const g = new Geo(); g.use(MAT.plain); f(g); const m = new THREE.InstancedMesh(g.build(), charMat, n); m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
    this.white = mk((g) => g.box(0, 0, 0, STEP - 0.0016, 0.02, 0.148, 0xefe7d2), WHITES); this.black = mk((g) => g.box(0, 0.014, 0.026, 0.0125, 0.02, 0.094, 0x17120f), 36);
    // Two faces of a pack: red and black pips on the front, a plain woven back
    for (const s of [0, 1]) this.faces.push(mk((g) => { g.box(0, 0.0006, 0, 0.066, 0.0008, 0.094, 0xf1e8d2).box(0, -0.0006, 0, 0.066, 0.0008, 0.094, 0xf1e8d2).box(0, -0.0012, 0, 0.056, 0.0005, 0.084, 0x6a2c2a); for (const [x, z] of [[0, 0], [-0.017, -0.026], [0.017, 0.026], [0.017, -0.026], [-0.017, 0.026]] as const) g.box(x, 0.0013, z, 0.0085, 0.0005, 0.0085, SUIT[s]!, { ry: 0.785 }); }, CARDS));
  }
  private put(im: THREE.InstancedMesh, i: number) { this.M.compose(this.P, this.Q, this.S); im.setMatrixAt(i, this.M); }
  private card(c: number) { const s = Math.floor(c / 13) % 2; if (this.n[s]! < CARDS) this.put(this.faces[s]!, this.n[s]!++); }
  update(g: Sim, px: number, pz: number, dt: number, play: Playing | undefined, body: (id: string) => Human | undefined) {
    // Keys of the nearest piano
    const p = PIANOS.map((q) => ({ q, d: dist2(q.x, q.z, px, pz) })).sort((a, b) => a.d - b.d)[0]; let wi = 0, bi = 0;
    if (p && p.d < 26) {
      const { q } = p, y = this.w.ground(q.x - Math.sin(q.yaw), q.z - Math.cos(q.yaw)) + 0.722, C = Math.cos(q.yaw), S = Math.sin(q.yaw), on = play?.building === q.building ? play.down : undefined;
      KEYS.forEach((k, i) => { const t = on?.has(k.m) ? 1 : 0; this.down[i]! += (t - this.down[i]!) * Math.min(1, dt * (t ? 60 : 24)); this.E.set(this.down[i]! * 0.075, q.yaw, 0); this.Q.setFromEuler(this.E); this.P.set(q.x + k.x * C, y - this.down[i]! * 0.005, q.z - k.x * S); if (k.black) this.put(this.black, bi++); else this.put(this.white, wi++); });
    }
    this.white.count = wi; this.black.count = bi; this.white.instanceMatrix.needsUpdate = this.black.instanceMatrix.needsUpdate = true;
    // Cards
    this.n = [0, 0];
    for (const t of g.tables.tables.values()) {
      if (dist2(t.def.x, t.def.z, px, pz) > 22) continue; const top = this.w.terrain.height(t.def.x, t.def.z) + 0.845;
      t.seats.forEach((s) => {
        const h = body(s.id), f = [Math.sin(s.yaw), Math.cos(s.yaw)] as const;
        if (h && s.hand.length) { // a fan in the left hand, faces towards their owner
          const b = h.bones[B.hdL]!; b.updateWorldMatrix(true, false); b.getWorldPosition(this.W); const n = s.hand.length;
          s.hand.forEach((c, k) => { const a = (k - (n - 1) / 2) * 0.24; this.E.set(-1.12, s.yaw, 0); this.Q.setFromEuler(this.E); this.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); this.Q.multiply(this.quat); this.P.set(0, k * 0.0016, 0.05).applyQuaternion(this.Q); this.P.x += this.W.x + f[0] * 0.035; this.P.y += this.W.y - 0.02; this.P.z += this.W.z + f[1] * 0.035; this.card(c); });
        }
        for (let k = 0; k < s.tricks; k++) { this.E.set(Math.PI, s.yaw + 0.3 + k * 0.5, 0); this.Q.setFromEuler(this.E); this.P.set(s.x + f[0] * 0.86 - f[1] * 0.2, top + k * 0.003, s.z + f[1] * 0.86 + f[0] * 0.2); this.card(k); }
      });
      t.down.forEach((d, k) => { const s = t.seats[d.seat]!; this.E.set(0, s.yaw + ((d.card % 7) - 3) * 0.06, 0); this.Q.setFromEuler(this.E); this.P.set(t.def.x - Math.sin(s.yaw) * 0.16, top + k * 0.0018, t.def.z - Math.cos(s.yaw) * 0.16); this.card(d.card); });
      if (t.phase === 'deal' || t.phase === 'wait' || t.phase === 'rest') { this.E.set(Math.PI, 0.4, 0); this.Q.setFromEuler(this.E); const n = t.phase === 'deal' ? 4 : 6; for (let k = 0; k < n; k++) { this.P.set(t.def.x + 0.2, top + k * 0.0022, t.def.z + 0.12); this.card(k); } }
    }
    this.faces.forEach((m, i) => { m.count = this.n[i]!; m.instanceMatrix.needsUpdate = true; });
  }
}
