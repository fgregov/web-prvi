import * as THREE from 'three';
import { MAT } from './material';
import type { Pile } from './scans';
export { MAT, surfaceMaterial } from './material';

const cache = new Map<string, THREE.BufferGeometry>();
// Boxes stay flat, cylinders and spheres keep their smooth normals.
const base = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) { g = f(); if (g.index) g = g.toNonIndexed(); if (cache.size > 900) cache.clear(); cache.set(k, g); } return g; };
const M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), V = new THREE.Vector3(), C = new THREE.Color(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export interface Tf { rx?: number; ry?: number; rz?: number; j?: number; /** Turn the surface a quarter: boards run upright instead of lengthwise. */ v?: 1 }
/** A flat colour, or one chosen per vertex (stripes, dapples, socks). */
export type Col = number | ((x: number, y: number, z: number) => number);
export type Bind = (x: number, y: number, z: number) => [bone: number, weight: number][];
/** One cross-section: position along the axis, half width, half depth, and the offset of its centre. */
export type Ring = [at: number, rx: number, rz: number, oz?: number, ox?: number];

/** Skuplja primitivne oblike u jednu geometriju s bojama po vrhu – malo draw callova. */
export class Geo {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private u: number[] = []; private m: number[] = []; private si: number[] = []; private sw: number[] = [];
  root = new THREE.Matrix4();
  /** Current surface layer for everything added next. */
  mat: number = MAT.plank;
  /** Repeats of the surface: larger for small objects seen from close by. */
  tile = 1; private ju = 0; private jv = 0;
  /** When set, vertices are weighted to bones (positions are in the bind pose). */
  bind: Bind | undefined;
  /** While set, everything added remembers how high above the ground and how far below the eaves it is: rain, splashed mud and dust read it. */
  weather: { ground: number; eave: number } | undefined; private w: number[] = [];
  /** Paper labels keep the texture coordinates they were made with. */
  keepUv = false;
  /** Scanned objects standing among what is built here. */
  pile: Pile | undefined;
  /** Seen only from afar: scanned objects are replaced by simple shapes. */
  far = false;
  get empty() { return this.p.length === 0; }
  use(m: number) { this.mat = m; return this; }
  private add(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: Col, t: Tf = {}) {
    Q.setFromEuler(E.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0));
    M.compose(V.set(x, y, z), Q, new THREE.Vector3(sx, sy, sz)).premultiply(this.root);
    N3.getNormalMatrix(M);
    const own = this.keepUv ? g.getAttribute('uv') : undefined, pos = g.getAttribute('position'), nor = g.getAttribute('normal'), fn = typeof color === 'function' ? color : undefined;
    if (!fn) { C.set(color as number); if (t.j) C.offsetHSL(0, 0, t.j); }
    this.ju = (Math.abs(x * 3.7 + z * 5.3 + y * 1.9) * 0.37) % 1; this.jv = sy > 1.5 || sx > 1.5 || sz > 1.5 ? 0 : (Math.abs(x * 1.3 + y * 7.1 + z * 2.9) * 0.61) % 1;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      V.set(px, py, pz).applyMatrix4(M); this.p.push(V.x, V.y, V.z);
      if (fn) C.set(fn(V.x, V.y, V.z));
      if (this.bind) { const w = this.bind(V.x, V.y, V.z); for (let k = 0; k < 4; k++) { this.si.push(w[k]?.[0] ?? 0); this.sw.push(w[k]?.[1] ?? 0); } }
      V.set(nx, ny, nz).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z);
      this.c.push(C.r, C.g, C.b); this.m.push(this.mat); if (this.weather) this.w.push(1 + Math.max(0, this.p[this.p.length - 2]! - this.weather.ground), 1 + Math.max(0, this.weather.eave - this.p[this.p.length - 2]!)); else this.w.push(0, 0);
      if (own) { this.u.push(own.getX(i), own.getY(i)); continue; }
      // Bark runs up the trunk; its sides are told from the ends by the real, scaled slope, because trunks taper a lot
      const bark = this.mat === MAT.bark, ax = Math.abs(nx), ay = Math.abs(ny) * (bark ? Math.max(sx, sz) / sy : 1), az = Math.abs(nz);
      let u: number, v: number;
      if (ay > ax && ay > az) { u = (pz * sz) / 2; v = (px * sx) / 2; if (sx > sz * 1.6 && !t.v) [u, v] = [v, u]; } else if (ax > az) { u = (pz * sz) / 2; v = (py * sy) / 2; } else { u = (px * sx) / 2; v = (py * sy) / 2; }
      // Boards follow the long side of narrow upright pieces; each piece starts at another place in the texture
      if (t.v || (!bark && sy > sx * 1.8 && sy > sz * 1.8 && ay < 0.5)) [u, v] = [v, u];
      this.u.push(u * this.tile + this.ju, v * this.tile + this.jv);
    }
  }
  /** Smooth body through elliptical cross-sections along +y (rotate it for other axes). Ends are closed. */
  loft(x: number, y: number, z: number, rings: Ring[], color: Col, t?: Tf, seg = 10) {
    this.add(base('loft' + seg + JSON.stringify(rings), () => {
      const P: THREE.Vector3[][] = rings.map(([at, rx, rz, oz = 0, ox = 0]) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * rx + ox, at, Math.cos(a) * rz + oz); }));
      const pos: number[] = [], idx: number[] = [], n = rings.length;
      for (const r of P) for (const v of r) pos.push(v.x, v.y, v.z);
      const up = rings[n - 1]![0] > rings[0]![0];
      const tri = (a: number, b: number, c: number) => (up ? idx.push(a, b, c) : idx.push(a, c, b));
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; tri(a, b, d); tri(a, d, c); }
      for (const j of [0, n - 1]) { const r = rings[j]!, c = pos.length / 3; pos.push(r[4] ?? 0, r[0], r[3] ?? 0); for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg); if (j) tri(a, b, c); else tri(b, a, c); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    }), x, y, z, 1, 1, 1, color, t); return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, t?: Tf) { this.add(base('box', () => new THREE.BoxGeometry(1, 1, 1)), x, y, z, w, h, d, color, t); return this; }
  /** One weatherboard: a face that stands out at its lower edge, the shadow line under it and its two ends. Four sides fewer than a box. */
  lap(x: number, y: number, z: number, w: number, h: number, t: number, color: Col, tf?: Tf) {
    this.add(base('lap', () => { const a = [-0.5, -0.5, 1], b = [0.5, -0.5, 1], c = [0.5, 0.5, 0.3], d = [-0.5, 0.5, 0.3], e = [-0.5, -0.5, 0], f = [0.5, -0.5, 0], pos: number[] = []; for (const q of [a, b, c, a, c, d, e, f, b, e, b, a, a, d, e, b, f, c]) pos.push(...q); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; }), x, y, z, w, h, t, color, tf); return this;
  }
  /** Kutija čije je dno na y. */
  bx(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, t?: Tf) { return this.box(x, y + h / 2, z, w, h, d, color, t); }
  cyl(x: number, y: number, z: number, rt: number, rb: number, h: number, color: Col, t?: Tf, seg = 8) { const r = Math.max(rt, rb, 0.001); this.add(base(`cyl${seg}_${(rt / r).toFixed(2)}_${(rb / r).toFixed(2)}`, () => new THREE.CylinderGeometry(rt / r, rb / r, 1, seg)), x, y, z, r, h, r, color, t); return this; }
  ell(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: Col, t?: Tf, seg = 8) { this.add(base('sph' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(5, seg - 2))), x, y, z, rx, ry, rz, color, t); return this; }
  /** Any prepared geometry. */
  raw(q: THREE.BufferGeometry, x: number, y: number, z: number, color: Col, t?: Tf) { this.add(q.index ? q.toNonIndexed() : q, x, y, z, 1, 1, 1, color, t); return this; }
  ico(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: Col, t?: Tf) { this.add(base('ico', () => new THREE.IcosahedronGeometry(1, 0)), x, y, z, rx, ry, rz, color, t); return this; }
  /** Trostrana prizma (zabat): širina w po x, dubina d po z. */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, t?: Tf) {
    this.add(base('gable', () => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; }), x, y, z, w, h, d, color, t); return this;
  }
  /** Hipped roof over a w × d plan with the ridge along the longer side. */
  hip(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, t?: Tf) {
    const rx = Math.max(0, (w - d) / w / 2), rz = Math.max(0, (d - w) / d / 2);
    this.add(base(`hip${rx.toFixed(2)}_${rz.toFixed(2)}`, () => {
      const A = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]], E = [[-rx, 1, -rz], [rx, 1, rz]], pos: number[] = [], tri = (...q: number[][]) => { for (const v of q) pos.push(...v); };
      if (rx > 0) { tri(A[3]!, A[2]!, E[1]!, A[3]!, E[1]!, E[0]!); tri(A[1]!, A[0]!, E[0]!, A[1]!, E[0]!, E[1]!); tri(A[0]!, A[3]!, E[0]!); tri(A[2]!, A[1]!, E[1]!); }
      else { tri(A[2]!, A[1]!, E[0]!, A[2]!, E[0]!, E[1]!); tri(A[0]!, A[3]!, E[1]!, A[0]!, E[1]!, E[0]!); tri(A[3]!, A[2]!, E[1]!); tri(A[1]!, A[0]!, E[0]!); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
    }), x, y, z, w, h, d, color, t); return this;
  }
  /** A curved sheet through a grid of points. */
  sheet(rows: number, cols: number, at: (r: number, c: number) => [number, number, number], color: Col) {
    const g = new THREE.BufferGeometry(), p: number[] = [], u: number[] = [], x: number[] = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { p.push(...at(r, c)); u.push(c / cols, r / rows); if (r < rows && c < cols) { const i = r * (cols + 1) + c; x.push(i, i + 1, i + cols + 2, i, i + cols + 2, i + cols + 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(x); g.computeVertexNormals(); this.add(g.toNonIndexed(), 0, 0, 0, 1, 1, 1, color); return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('mt', new THREE.Float32BufferAttribute(this.m, 1));
    if (this.w.some((v) => v > 0)) g.setAttribute('we', new THREE.Float32BufferAttribute(this.w, 2));
    if (this.si.length) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); }
    g.computeBoundingSphere();
    return g;
  }
}
/** Soft round blob used as a contact shadow at every quality level. */
export function blobTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.62)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
