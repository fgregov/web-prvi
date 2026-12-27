import * as THREE from 'three';

const cache = new Map<string, THREE.BufferGeometry>();
// Boxes stay flat, cylinders and spheres keep their smooth normals.
const base = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) { g = f(); if (g.index) g = g.toNonIndexed(); if (cache.size > 900) cache.clear(); cache.set(k, g); } return g; };
const M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), V = new THREE.Vector3(), C = new THREE.Color(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export interface Tf { rx?: number; ry?: number; rz?: number; j?: number }
/** A flat colour, or one chosen per vertex (stripes, dapples, socks). */
export type Col = number | ((x: number, y: number, z: number) => number);
/** Surface layers of the shared texture array. */
export const MAT = { plank: 0, shingle: 1, stone: 2, paint: 3, plain: 4, cloth: 5, brick: 6, straw: 7 } as const;
export type Bind = (x: number, y: number, z: number) => [bone: number, weight: number][];
/** One cross-section: position along the axis, half width, half depth, and the offset of its centre. */
export type Ring = [at: number, rx: number, rz: number, oz?: number, ox?: number];

/** Skuplja primitivne oblike u jednu geometriju s bojama po vrhu – malo draw callova. */
export class Geo {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private u: number[] = []; private m: number[] = []; private si: number[] = []; private sw: number[] = [];
  root = new THREE.Matrix4();
  /** Current surface layer for everything added next. */
  mat: number = MAT.plank;
  /** When set, vertices are weighted to bones (positions are in the bind pose). */
  bind: Bind | undefined;
  get empty() { return this.p.length === 0; }
  use(m: number) { this.mat = m; return this; }
  private add(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: Col, t: Tf = {}) {
    Q.setFromEuler(E.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0));
    M.compose(V.set(x, y, z), Q, new THREE.Vector3(sx, sy, sz)).premultiply(this.root);
    N3.getNormalMatrix(M);
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), fn = typeof color === 'function' ? color : undefined;
    if (!fn) { C.set(color as number); if (t.j) C.offsetHSL(0, 0, t.j); }
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      V.set(px, py, pz).applyMatrix4(M); this.p.push(V.x, V.y, V.z);
      if (fn) C.set(fn(V.x, V.y, V.z));
      if (this.bind) { const w = this.bind(V.x, V.y, V.z); for (let k = 0; k < 4; k++) { this.si.push(w[k]?.[0] ?? 0); this.sw.push(w[k]?.[1] ?? 0); } }
      V.set(nx, ny, nz).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z);
      this.c.push(C.r, C.g, C.b); this.m.push(this.mat);
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ay > ax && ay > az) this.u.push((pz * sz) / 2, (px * sx) / 2); else if (ax > az) this.u.push((pz * sz) / 2, (py * sy) / 2); else this.u.push((px * sx) / 2, (py * sy) / 2);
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
  /** Kutija čije je dno na y. */
  bx(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, t?: Tf) { return this.box(x, y + h / 2, z, w, h, d, color, t); }
  cyl(x: number, y: number, z: number, rt: number, rb: number, h: number, color: Col, t?: Tf, seg = 8) { const r = Math.max(rt, rb, 0.001); this.add(base(`cyl${seg}_${(rt / r).toFixed(2)}_${(rb / r).toFixed(2)}`, () => new THREE.CylinderGeometry(rt / r, rb / r, 1, seg)), x, y, z, r, h, r, color, t); return this; }
  ell(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: Col, t?: Tf, seg = 8) { this.add(base('sph' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(5, seg - 2))), x, y, z, rx, ry, rz, color, t); return this; }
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
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('mt', new THREE.Float32BufferAttribute(this.m, 1));
    if (this.si.length) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); }
    g.computeBoundingSphere();
    return g;
  }
}
/** Eight original surfaces painted at start-up; a texture array keeps every building in one draw call. */
export function surfaceArray(): THREE.DataArrayTexture {
  const S = 256, data = new Uint8Array(S * S * 4 * 8), c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d', { willReadFrequently: true })!; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const grey = (v: number, a = 1) => `rgba(${v},${v * 0.985},${v * 0.96},${a})`;
  const speck = (n: number, a: number, len = 3) => { for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(40,30,20,${r() * a})` : `rgba(255,250,235,${r() * a})`; x.fillRect(r() * S, r() * S, 1 + r() * len, 1 + r() * len * 0.6); } };
  const planks = (rows: number, wear: number) => {
    const H = S / rows;
    for (let i = 0; i < rows; i++) {
      x.fillStyle = grey(178 + r() * 40); x.fillRect(0, i * H, S, H);
      for (let k = 0; k < 26; k++) { x.strokeStyle = `rgba(60,42,28,${r() * 0.2})`; x.lineWidth = 0.6 + r(); const y = i * H + r() * H, l = 40 + r() * 170, a = r() * S; x.beginPath(); x.moveTo(a, y); x.bezierCurveTo(a + l * 0.3, y + r() * 3 - 1.5, a + l * 0.6, y + r() * 3 - 1.5, a + l, y); x.stroke(); }
      if (r() < 0.6) { const kx = r() * S, ky = (i + 0.5) * H; x.fillStyle = 'rgba(50,34,22,.5)'; x.beginPath(); x.ellipse(kx, ky, 5, 3, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(60,42,28,.3)'; x.beginPath(); x.ellipse(kx, ky, 9, 5.5, 0, 0, 7); x.stroke(); }
      x.fillStyle = 'rgba(28,19,12,.72)'; x.fillRect(0, i * H, S, 2.2); x.fillStyle = 'rgba(255,245,225,.16)'; x.fillRect(0, i * H + 2.2, S, 1.4);
      const j = Math.floor(r() * S); x.fillStyle = 'rgba(28,19,12,.6)'; x.fillRect(j, i * H, 2, H); x.fillStyle = 'rgba(30,26,24,.7)'; for (const o of [-5, 6]) for (const q of [0.28, 0.72]) x.fillRect((j + o + S) % S, (i + q) * H, 2, 2);
    }
    for (let i = 0; i < wear; i++) { x.fillStyle = `rgba(120,96,72,${0.08 + r() * 0.2})`; x.beginPath(); x.ellipse(r() * S, r() * S, 4 + r() * 26, 1 + r() * 4, 0, 0, 7); x.fill(); }
  };
  const layers: (() => void)[] = [
    () => { planks(8, 10); speck(500, 0.12); },
    () => { x.fillStyle = grey(150); x.fillRect(0, 0, S, S); for (let j = 0; j < 8; j++) for (let i = -1; i < 11; i++) { const w = 20 + r() * 8, px = i * 25.6 + (j % 2) * 12, v = 150 + r() * 70; x.fillStyle = grey(v); x.fillRect(px, j * 32, w, 31); x.fillStyle = 'rgba(25,18,12,.65)'; x.fillRect(px + w, j * 32, 2.4, 32); x.fillRect(px, j * 32 + 28 + r() * 3, w, 4); for (let k = 0; k < 4; k++) { x.fillStyle = `rgba(50,38,28,${r() * 0.25})`; x.fillRect(px + r() * w, j * 32, 1, 28); } } },
    () => { x.fillStyle = grey(120); x.fillRect(0, 0, S, S); for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const v = 150 + r() * 75; x.fillStyle = grey(v); x.beginPath(); x.roundRect(i * 42.6 + (j % 2) * 20 - 18, j * 42.6 + 2, 34 + r() * 9, 38, 9 + r() * 6); x.fill(); } speck(1500, 0.22); },
    () => { planks(7, 0); x.fillStyle = 'rgba(232,228,218,.72)'; x.fillRect(0, 0, S, S); for (let i = 0; i < 46; i++) { x.fillStyle = `rgba(120,98,74,${0.1 + r() * 0.3})`; const px = r() * S, py = Math.floor(r() * 7) * 36.6 + 30 * r(); x.fillRect(px, py, 4 + r() * 22, 1 + r() * 4); } for (let i = 0; i < 7; i++) { x.fillStyle = 'rgba(40,28,18,.42)'; x.fillRect(0, i * 36.57, S, 2); } speck(300, 0.1); },
    () => { x.fillStyle = grey(210); x.fillRect(0, 0, S, S); speck(1400, 0.16, 4); },
    () => { x.fillStyle = grey(212); x.fillRect(0, 0, S, S); for (let i = 0; i < S; i += 3) { x.fillStyle = `rgba(60,50,42,${0.05 + r() * 0.09})`; x.fillRect(i, 0, 1, S); x.fillRect(0, i, S, 1); } speck(260, 0.12, 6); },
    () => { x.fillStyle = grey(190); x.fillRect(0, 0, S, S); for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { x.fillStyle = grey(140 + r() * 75); x.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14); } speck(700, 0.16); },
    () => { x.fillStyle = grey(170); x.fillRect(0, 0, S, S); for (let i = 0; i < 1500; i++) { x.strokeStyle = r() < 0.5 ? `rgba(70,50,24,${r() * 0.4})` : `rgba(255,248,215,${r() * 0.4})`; x.lineWidth = 1 + r(); const a = r() * S, b = r() * S, t = r() * 0.7 - 0.35; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * 26, b + Math.sin(t) * 26); x.stroke(); } },
  ];
  layers.forEach((f, i) => { x.clearRect(0, 0, S, S); f(); data.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); });
  const t = new THREE.DataArrayTexture(data, S, S, 8); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
let surf: THREE.DataArrayTexture | undefined;
/** Vertex-coloured material that multiplies in its surface layer; also gives walls a little grime near the ground. */
export function surfaceMaterial(o: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), tex = (surf ??= surfaceArray());
  m.onBeforeCompile = (s) => {
    s.uniforms['uSurf'] = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mt;varying float vMt;varying vec2 vSu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt=mt;vSu=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uSurf;varying float vMt;varying vec2 vSu;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 sf=texture(uSurf,vec3(vSu,floor(vMt+.5))).rgb;diffuseColor.rgb*=sf*sf*1.45+.08;');
  };
  m.customProgramCacheKey = () => 'surface';
  return m;
}
/** Soft round blob used as a contact shadow at every quality level. */
export function blobTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.62)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export function signTexture(text: string, bg: string, fg: string): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, 512, 96); x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(8, 8, 496, 80);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  let size = 58; do { x.font = `700 ${size}px "Zilla Slab", Rockwell, Georgia, serif`; size -= 3; } while (x.measureText(text).width > 460 && size > 20);
  x.fillText(text, 256, 52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
