import * as THREE from 'three';
import { hash2, noise2 } from '../core/rng';
import type { PlantKind } from '../world/World';
import { Geo, MAT } from './geo';
import { litMaterial, wind } from './material';

/** Original leaf, needle, grass and sage sprays, painted once into one atlas (2 x 2). They are tinted by vertex colours. */
function atlas(): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S * 2; const x = c.getContext('2d')!; let n = 0; const r = () => hash2(n++, 17, 5);
  const shade = (l: number, a = 1) => { const v = Math.round(255 * l); return `rgba(${v},${v},${Math.round(v * 0.92)},${a})`; };
  const leaf = (px: number, py: number, a: number, l: number, w: number) => { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.quadraticCurveTo(l * 0.45, w, 0, 0); x.fill(); x.restore(); };
  // Broad leaves on twigs, dark inside, lit at the rim
  x.save(); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  for (let i = 0; i < 9; i++) { const a = r() * 6.28; x.strokeStyle = 'rgba(80,66,50,1)'; x.lineWidth = 3; x.beginPath(); x.moveTo(S / 2, S / 2); x.quadraticCurveTo(S / 2 + Math.cos(a) * 80, S / 2 + Math.sin(a) * 80, S / 2 + Math.cos(a + 0.3) * 170, S / 2 + Math.sin(a + 0.3) * 170); x.stroke(); }
  for (let i = 0; i < 620; i++) { const k = i / 620, a = r() * 6.28, d = Math.sqrt(r()) * 212 * (0.8 + 0.2 * Math.sin(a * 5)); x.fillStyle = shade(0.42 + k * 0.42 + r() * 0.16); leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, a + (r() - 0.5) * 2.4, 22 + r() * 16, 6 + r() * 5); }
  x.restore();
  // A flat pine bough, needles along drooping side shoots, tip to the right
  x.save(); x.translate(S, 0); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  const shoot = (ax: number, ay: number, a: number, l: number, w: number) => { x.strokeStyle = 'rgba(92,72,52,1)'; x.lineWidth = w; x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax + Math.cos(a) * l, ay + Math.sin(a) * l); x.stroke(); for (let t = 0.06; t < 1.02; t += 3.2 / l) for (const s of [-1, 1]) { const q = a + s * (0.75 + r() * 0.35), nl = (18 + r() * 12) * (1.1 - t * 0.45); x.strokeStyle = shade(0.45 + r() * 0.5); x.lineWidth = 2.4; x.beginPath(); const sx = ax + Math.cos(a) * l * t, sy = ay + Math.sin(a) * l * t; x.moveTo(sx, sy); x.lineTo(sx + Math.cos(q) * nl, sy + Math.sin(q) * nl); x.stroke(); } };
  for (let t = 0; t < 1; t += 0.085) for (const s of [-1, 1]) shoot(12 + t * 440, S / 2, s * (1.02 - t * 0.35), (212 - t * 165) * (0.86 + r() * 0.2), 3); shoot(6, S / 2, 0, 486, 6); x.restore();
  // Grass: blades fanning from the bottom edge
  x.save(); x.translate(0, S); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  for (let i = 0; i < 74; i++) { const bx = S * (0.2 + 0.6 * r()), h = S * (0.4 + 0.56 * r()), lean = (bx - S / 2) * 0.55 + (r() - 0.5) * 170, w = 4 + r() * 6, g = x.createLinearGradient(0, S, 0, S - h); const l = 0.55 + r() * 0.35; g.addColorStop(0, shade(l * 0.55)); g.addColorStop(1, shade(l + 0.12)); x.fillStyle = g; x.beginPath(); x.moveTo(bx - w, S); x.quadraticCurveTo(bx + lean * 0.25, S - h * 0.6, bx + lean, S - h); x.quadraticCurveTo(bx + lean * 0.25 + w, S - h * 0.55, bx + w, S); x.fill(); if (i % 5 === 0) for (let k = 0; k < 9; k++) leaf(bx + lean * (1 - k * 0.022), S - h + k * 9, -1.57 + (k % 2 ? 0.7 : -0.7), 13, 3.4); }
  x.restore();
  // Sage: many thin stems with small leaves
  x.save(); x.translate(S, S); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  for (let i = 0; i < 60; i++) { const a = -1.57 + (r() - 0.5) * 2.3, l = S * (0.35 + 0.5 * r()); x.strokeStyle = shade(0.36); x.lineWidth = 3; x.beginPath(); x.moveTo(S / 2 + (r() - 0.5) * 70, S); x.lineTo(S / 2 + Math.cos(a) * l * 0.56, S + Math.sin(a) * l); x.stroke(); for (let t = 0.3; t < 1; t += 0.055) { x.fillStyle = shade(0.5 + r() * 0.45); leaf(S / 2 + Math.cos(a) * l * 0.56 * t, S + Math.sin(a) * l * t, a + (r() - 0.5) * 2, 20, 4.6); } }
  x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t;
}
const CELL = { leaf: [0, 0.5], pine: [0.5, 0.5], grass: [0, 0], sage: [0.5, 0] } as const;
let tex: THREE.CanvasTexture | undefined; const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Leaves keep the crown's own soft normals on both faces, let some light through and move with the wind. */
export function leafMaterial(sway = 0.02): THREE.MeshStandardMaterial {
  const key = 'leaf' + sway; let m = mats.get(key); if (m) return m; tex ??= atlas();
  m = litMaterial({ map: tex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 }, key, (s) => {
    s.uniforms['uT'] = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{float a=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17,k=max(0.,position.y)*${sway.toFixed(3)};transformed.x+=(sin(uT*1.1+a)+.4*sin(uT*2.9+a*2.+position.y))*k;transformed.z+=sin(uT*1.4+a*1.3+position.x)*k*.7;}
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('normal *= faceDirection;', ''))
      .replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.+min(2.,length(fwidth(vMapUv))*90.);\n#include <alphatest_fragment>');
  });
  mats.set(key, m); return m;
}
class Cards {
  p: number[] = []; n: number[] = []; c: number[] = []; u: number[] = []; i: number[] = [];
  /** A quad with corners o, o+a, o+a+b, o+b; `nrm` softens the light, `tint` is its colour. */
  quad(cell: keyof typeof CELL, o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, nrm: THREE.Vector3, tint: THREE.Color, dark = 1) {
    const k = this.p.length / 3, [cu, cv] = CELL[cell];
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { this.p.push(o.x + a.x * s + b.x * t, o.y + a.y * s + b.y * t, o.z + a.z * s + b.z * t); this.n.push(nrm.x, nrm.y, nrm.z); const d = dark + (1 - dark) * t; this.c.push(tint.r * d, tint.g * d, tint.b * d); this.u.push(cu + (0.01 + s * 0.98) * 0.5, cv + (0.01 + t * 0.98) * 0.5); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
}
/** Trunk (group 0, shared surface material) and leaves (group 1) in one geometry. */
function join(g: Geo, l: Cards): THREE.BufferGeometry {
  const a = g.build().toNonIndexed(), n = a.getAttribute('position').count, out = new THREE.BufferGeometry(), get = (k: string) => Array.from(a.getAttribute(k).array as Float32Array);
  out.setAttribute('position', new THREE.Float32BufferAttribute([...get('position'), ...l.p], 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute([...get('normal'), ...l.n], 3)); out.setAttribute('color', new THREE.Float32BufferAttribute([...get('color'), ...l.c], 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute([...get('uv'), ...l.u], 2)); out.setAttribute('mt', new THREE.Float32BufferAttribute([...get('mt'), ...l.p.filter((_, i) => i % 3 === 0).map(() => 0)], 1));
  out.setIndex([...Array.from({ length: n }, (_, i) => i), ...l.i.map((i) => i + n)]); out.addGroup(0, n, 0); if (l.i.length) out.addGroup(n, l.i.length, 1); out.computeBoundingSphere(); return out;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A weathered boulder: a sphere cut by random planes, so it has faces, ledges and worn edges. */
function rock(out: { p: number[]; n: number[]; c: number[]; u: number[]; m: number[] }, at: THREE.Vector3, s: THREE.Vector3, seed: number, color: number, detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.getAttribute('position'), cuts = Array.from({ length: 13 }, (_, i) => { const y = hash2(i, seed, 3) * 2 - 1, a = hash2(i, seed, 4) * 6.28, r = Math.sqrt(1 - y * y); return { n: V(Math.cos(a) * r, y, Math.sin(a) * r), d: 0.62 + hash2(i, seed, 5) * 0.28 }; }), v: THREE.Vector3[] = [], C = new THREE.Color(color);
  for (let i = 0; i < P.count; i++) { const q = V(P.getX(i), P.getY(i), P.getZ(i)), n0 = q.clone(); for (const c of cuts) { const e = q.dot(c.n) - c.d; if (e > 0) q.addScaledVector(c.n, -e); } q.addScaledVector(n0, (noise2(n0.x * 3 + n0.y * 2 + seed, n0.z * 3 - n0.y, seed) - 0.5) * 0.14); v.push(q.multiply(s).add(at)); }
  for (let i = 0; i < v.length; i += 3) { const a = v[i]!, b = v[i + 1]!, c = v[i + 2]!, n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), k = 0.8 + 0.2 * n.y; for (const q of [a, b, c]) { out.p.push(q.x, q.y, q.z); out.n.push(n.x, n.y, n.z); out.c.push(C.r * k, C.g * k, C.b * k); out.m.push(MAT.sandstone); const ay = Math.abs(n.y), ax = Math.abs(n.x); if (ay > 0.7) out.u.push(q.x * 0.4, q.z * 0.4); else if (ax > Math.abs(n.z)) out.u.push(q.z * 0.4, q.y * 0.4); else out.u.push(q.x * 0.4, q.y * 0.4); } }
}
export function rockGeo(seed: number, far: boolean): THREE.BufferGeometry {
  const o = { p: [] as number[], n: [] as number[], c: [] as number[], u: [] as number[], m: [] as number[] }, d = far ? 1 : 3;
  rock(o, V(0, 0.42, 0), V(1.15, 0.95, 1), seed, 0xa58468, d); rock(o, V(0.85, 0.18, 0.4), V(0.55, 0.5, 0.62), seed + 7, 0x967660, d - 1); rock(o, V(-0.75, 0.12, 0.5), V(0.42, 0.34, 0.46), seed + 13, 0xb0907a, d - 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('mt', new THREE.Float32BufferAttribute(o.m, 1)); g.addGroup(0, o.p.length / 3, 0); return g;
}
/** One plant, near or far. Far versions have a tenth of the leaves in larger sprays. */
export function plantGeo(k: PlantKind, far: boolean): THREE.BufferGeometry {
  if (k === 'rock') return rockGeo(3, far);
  const g = new Geo(), l = new Cards(), c = new THREE.Color(), h = (i: number, j: number) => hash2(i, j, 91), up = V(0, 1, 0);
  g.mat = MAT.bark;
  switch (k) {
    case 'pine': {
      const H = 7.4; g.cyl(0, H / 2 - 0.2, 0, 0.03, 0.23, H, 0x7a5c44, {}, far ? 5 : 9); const tiers = far ? 8 : 17;
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1), y = 1.35 + t * (H - 1.6), R = (2.05 * (1 - t) ** 0.85 + 0.22) * (0.86 + h(i, 1) * 0.28), m = far ? 5 : Math.round(7 - t * 2);
        for (let j = 0; j < m; j++) { const a = (j / m) * 6.283 + i * 1.9 + h(i, j) * 0.5, dir = V(Math.cos(a), -0.28 + t * 0.55, Math.sin(a)).normalize(), side = V(-Math.sin(a), 0, Math.cos(a)), W = R * (far ? 1.25 : 0.95), n = V(Math.cos(a) * 0.65, 0.75, Math.sin(a) * 0.65).normalize(); c.setHSL(0.3 + h(j, i) * 0.035, 0.27, 0.2 + t * 0.075 + h(i, j + 5) * 0.05); l.quad('pine', V(0, y, 0).addScaledVector(side, -W / 2), dir.clone().multiplyScalar(R), side.clone().multiplyScalar(W).add(V(0, (h(i, j + 2) - 0.5) * 0.5, 0)), n, c); }
      }
      const cap = c.setHSL(0.31, 0.25, 0.27); for (const a of [0, 1.57]) l.quad('pine', V(Math.cos(a) * -0.42, H - 1.5, Math.sin(a) * -0.42), V(0, 1.7, 0), V(Math.cos(a) * 0.84, 0, Math.sin(a) * 0.84), up, cap); break;
    }
    case 'oak': {
      const n = far ? 6 : 10; g.cyl(0, 1.05, 0, 0.2, 0.36, 2.3, 0x7a624a, { rz: 0.05 }, n); const B = [[0.75, 2.6, 0.2, -0.75, 0.1], [-0.7, 2.75, -0.1, 0.7, -0.15], [0.1, 2.9, 0.65, 0.1, 0.65], [0, 2.9, -0.7, -0.1, -0.7]] as const; if (!far) for (const [bx, by, bz, rz, rx] of B) g.cyl(bx * 0.6, by - 0.15, bz * 0.6, 0.06, 0.15, 1.7, 0x7a624a, { rz, rx }, 7);
      const puffs = [[0, 3.55, 0, 1.45], [1.15, 3.05, 0.35, 1.1], [-1.1, 3.2, -0.3, 1.15], [0.2, 3.05, 1.1, 1], [-0.1, 3.15, -1.15, 1.05], [0.35, 4.35, -0.15, 1.05], [-0.55, 4.15, 0.45, 0.9]] as const, mid = V(0, 3.1, 0);
      puffs.forEach(([px, py, pz, r], i) => { const m = far ? 4 : 15; for (let j = 0; j < m; j++) { const yy = 1 - (2 * (j + 0.5)) / m, a = j * 2.4 + i, q = Math.sqrt(1 - yy * yy), d = V(Math.cos(a) * q, yy * 0.8, Math.sin(a) * q), at = V(px, py, pz).addScaledVector(d, r * (far ? 0.42 : 0.7)), nn = at.clone().sub(mid).add(V(0, 0.45, 0)).normalize(), S = r * (far ? 1.65 : 0.98 + h(i, j) * 0.3), t1 = V(-Math.sin(a + j), (h(j, i) - 0.5) * 0.9, Math.cos(a + j)).normalize(), t2 = d.clone().multiplyScalar(0.35).add(up).cross(t1).normalize(); c.setHSL(0.215 + h(i, j + 3) * 0.05, 0.32, 0.19 + (at.y - 2.2) * 0.045 + h(j, i + 9) * 0.045); l.quad('leaf', at.clone().addScaledVector(t1, -S / 2).addScaledVector(t2, -S / 2), t1.multiplyScalar(S), t2.multiplyScalar(S), nn, c); } }); break;
    }
    case 'bush': { const m = far ? 3 : 7; for (let j = 0; j < m; j++) { const a = (j / m) * 3.14 + h(j, 1), W = 1.15 + h(j, 2) * 0.4, ox = (h(j, 3) - 0.5) * 0.4, oz = (h(j, 4) - 0.5) * 0.4; c.setHSL(0.16 + h(j, 5) * 0.06, 0.2, 0.36 + h(j, 6) * 0.1); l.quad('sage', V(ox - Math.cos(a) * W * 0.5, -0.05, oz - Math.sin(a) * W * 0.5), V(Math.cos(a) * W, 0, Math.sin(a) * W), V((h(j, 7) - 0.5) * 0.5, 0.72 + h(j, 8) * 0.3, (h(j, 9) - 0.5) * 0.5), up, c, 0.55); } break; }
    case 'cactus': {
      const n = far ? 7 : 14, G = 0x6a8a58; g.mat = MAT.plain;
      const limb = (x: number, z: number, y0: number, y1: number, r: number) => { g.cyl(x, (y0 + y1) / 2, z, r * 0.94, r, y1 - y0, G, {}, n).ell(x, y1, z, r * 0.94, r * 0.9, r * 0.94, G); if (!far) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; g.box(x + Math.cos(a) * r, (y0 + y1) / 2, z + Math.sin(a) * r, 0.035, y1 - y0, 0.035, 0x87a372, { ry: -a }); } };
      limb(0, 0, -0.1, 2.5, 0.23); limb(0.62, 0, 1.25, 2.05, 0.13); limb(-0.6, 0.08, 0.95, 1.7, 0.13); g.cyl(0.4, 1.28, 0, 0.13, 0.13, 0.5, G, { rz: 1.57 }, n).cyl(-0.38, 0.98, 0.04, 0.13, 0.13, 0.5, G, { rz: 1.57 }, n).ell(0.62, 1.28, 0, 0.13, 0.13, 0.13, G).ell(-0.6, 0.98, 0.08, 0.13, 0.13, 0.13, G); break;
    }
    case 'dead': { const D = 0x958575; g.cyl(0, 1, 0, 0.09, 0.22, 2.3, D, { rz: 0.08 }, far ? 5 : 9); const arm = (x: number, y: number, z: number, L: number, r: number, rz: number, rx: number) => g.cyl(x, y, z, r * 0.35, r, L, D, { rz, rx }, far ? 4 : 6); arm(0.5, 1.85, 0, 1.4, 0.08, -0.9, 0); arm(-0.4, 2.15, 0.1, 1.2, 0.07, 0.7, 0.1); arm(0.1, 2.4, -0.35, 1.1, 0.06, 0, -0.6); if (!far) { arm(0.95, 2.35, 0.1, 0.8, 0.035, -0.3, 0.3); arm(-0.8, 2.75, 0, 0.7, 0.03, 0.2, -0.2); arm(0.2, 2.9, -0.8, 0.6, 0.03, 0.4, -0.3); arm(-0.1, 2.5, 0.3, 0.8, 0.04, 0.1, 0.5); } break; }
  }
  return join(g, l);
}
/** A tuft of grass: three crossed sprays. */
export function grassGeo(): THREE.BufferGeometry {
  const l = new Cards(), c = new THREE.Color(1, 1, 1); for (let i = 0; i < 3; i++) { const a = i * 1.05, W = 0.62; l.quad('grass', V(-Math.cos(a) * W, -0.02, -Math.sin(a) * W), V(Math.cos(a) * W * 2, 0, Math.sin(a) * W * 2), V(Math.sin(a) * 0.12, 0.62, -Math.cos(a) * 0.12), V(0, 1, 0), c, 0.62); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(l.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(l.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(l.u, 2)); g.setIndex(l.i); return g;
}
