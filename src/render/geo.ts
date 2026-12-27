import * as THREE from 'three';

const cache = new Map<string, THREE.BufferGeometry>();
const base = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) { g = f().toNonIndexed(); g.computeVertexNormals(); cache.set(k, g); } return g; };
const M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), V = new THREE.Vector3(), C = new THREE.Color(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export interface Tf { rx?: number; ry?: number; rz?: number; j?: number }

/** Skuplja primitivne oblike u jednu geometriju s bojama po vrhu – malo draw callova. */
export class Geo {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private u: number[] = [];
  root = new THREE.Matrix4();
  get empty() { return this.p.length === 0; }
  private add(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, t: Tf = {}) {
    Q.setFromEuler(E.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0));
    M.compose(V.set(x, y, z), Q, new THREE.Vector3(sx, sy, sz)).premultiply(this.root);
    N3.getNormalMatrix(M);
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    C.set(color);
    if (t.j) C.offsetHSL(0, 0, t.j);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      V.set(px, py, pz).applyMatrix4(M); this.p.push(V.x, V.y, V.z);
      V.set(nx, ny, nz).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z);
      this.c.push(C.r, C.g, C.b);
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ay > ax && ay > az) this.u.push((pz * sz) / 2, (px * sx) / 2); else if (ax > az) this.u.push((pz * sz) / 2, (py * sy) / 2); else this.u.push((px * sx) / 2, (py * sy) / 2);
    }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, t?: Tf) { this.add(base('box', () => new THREE.BoxGeometry(1, 1, 1)), x, y, z, w, h, d, color, t); return this; }
  /** Kutija čije je dno na y. */
  bx(x: number, y: number, z: number, w: number, h: number, d: number, color: number, t?: Tf) { return this.box(x, y + h / 2, z, w, h, d, color, t); }
  cyl(x: number, y: number, z: number, rt: number, rb: number, h: number, color: number, t?: Tf, seg = 8) { const r = Math.max(rt, rb, 0.001); this.add(base(`cyl${seg}_${(rt / r).toFixed(2)}_${(rb / r).toFixed(2)}`, () => new THREE.CylinderGeometry(rt / r, rb / r, 1, seg)), x, y, z, r, h, r, color, t); return this; }
  ell(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, t?: Tf, seg = 8) { this.add(base('sph' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(5, seg - 2))), x, y, z, rx, ry, rz, color, t); return this; }
  ico(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, t?: Tf) { this.add(base('ico', () => new THREE.IcosahedronGeometry(1, 0)), x, y, z, rx, ry, rz, color, t); return this; }
  /** Trostrana prizma (zabat): širina w po x, dubina d po z. */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, color: number, t?: Tf) {
    this.add(base('gable', () => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; }), x, y, z, w, h, d, color, t); return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
}
export function plankTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d')!; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 8; i++) {
    const v = 205 + r() * 50; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, i * 32, 256, 32);
    for (let k = 0; k < 16; k++) { x.fillStyle = `rgba(60,45,30,${r() * 0.09})`; x.fillRect(r() * 220, i * 32 + r() * 30, 30 + r() * 120, 1 + r()); }
    x.fillStyle = 'rgba(30,22,15,.55)'; x.fillRect(0, i * 32, 256, 2);
    x.fillStyle = 'rgba(30,22,15,.4)'; const j = Math.floor(r() * 256); x.fillRect(j, i * 32, 2, 32);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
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
