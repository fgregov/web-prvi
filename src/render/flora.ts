import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2, noise2 } from '../core/rng';
import type { PlantKind } from '../world/World';
import { Geo, MAT } from './geo';
import { photos } from './photos';
import rocks from './rocks.json';
import { NOISE, fading, litMaterial, veg, wind, type Fade, type Shader } from './material';

/** Boughs, grass, shrubs and flowers photographed from scanned plants (Poly Haven, CC0) into one sheet of 4 x 4 pictures; vertex colours give each its hue. */
type CellName = 'leaf' | 'leaf2' | 'leaf3' | 'pine' | 'pine2' | 'grass' | 'seed' | 'short' | 'reed' | 'sage' | 'sage2' | 'flower' | 'weed' | 'spray';
const at4 = (c: number, r: number, k = 1): readonly [number, number, number, number] => [c / 4, (r + 1) / 4, k / 4, -k / 4];
const CELL: Record<CellName, readonly [number, number, number, number]> = { leaf: at4(0, 0), leaf2: at4(1, 0), leaf3: at4(0, 3), pine: at4(2, 0), pine2: at4(3, 0), grass: at4(0, 1), seed: at4(1, 1), short: at4(2, 1), reed: at4(3, 1), sage: at4(0, 2), sage2: at4(1, 2), flower: at4(2, 2, 0.5), weed: at4(3, 2), spray: at4(1, 3) };
let tex: THREE.Texture | undefined, nrm: THREE.Texture | undefined;
/** How much of each picture is solid; every level of detail keeps to it. */
const SOLID = [0.2487, 0.163, 0.171, 0.1775, 0.1225, 0.1148, 0.1135, 0.1535, 0.3616, 0.2632, 0.0738, 0.0914, 0.2725, 0.197, 0.1225, 0.1135];
/** Loads the sheet before the first plant is drawn; called again when the texture setting changes. */
export async function loadFlora(size: 1024 | 2048 | 4096): Promise<void> {
  const [c, n] = await Promise.all([photos({ name: 'plants', size, flat: true, cells: SOLID, layers: [[{ url: 'flora/leaves.webp', over: { url: 'flora/leaves_a.webp', channel: 1 } }]] }), photos({ name: 'plant relief', size: Math.min(2048, size), flat: true, normal: true, layers: [[{ url: 'flora/leaves_n.webp' }]] })]);
  const old = [tex, nrm]; tex = c; nrm = n; for (const m of mats.values()) { if (m.map) m.map = c; if (m.normalMap) m.normalMap = n; } for (const t of old) t?.dispose();
}
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t; };
/** The relief holds two channels; the third follows from them. */
const SHARP = '#ifdef USE_MAP\nvec4 sampledDiffuseColor=texture2D(map,vMapUv,-.9);diffuseColor*=sampledDiffuseColor;\n#endif';
const RELIEF = 'vec3 mapN=vec3((texture2D(normalMap,vNormalMapUv).xy*2.-1.)*normalScale,0.);mapN.z=sqrt(max(0.,1.-dot(mapN.xy,mapN.xy)));normal=normalize(tbn*mapN);';
/** Wind that arrives in waves, and grass or twigs pushed aside. `dw` is a shift in world space for a point `hh` (0…1) up the plant and `ln` metres long. */
const BEND = `uniform float uT;uniform vec3 uEye;uniform vec4 uWind;uniform sampler2D uPress;
${NOISE}
float gustAt(vec2 p){float g=vn(p*.034-uWind.xy*uWind.w*.034*1.);return g*g*(.5+.9*vn(p*.11-uWind.xy*uWind.w*.13));}
vec3 toLocal(mat4 m,vec3 d){mat3 q=mat3(m);return vec3(dot(q[0],d)/max(1e-5,dot(q[0],q[0])),dot(q[1],d)/max(1e-5,dot(q[1],q[1])),dot(q[2],d)/max(1e-5,dot(q[2],q[2])));}
vec3 blow(vec2 p,float hh,float ln,float soft){float g=gustAt(p),a=uWind.z*(.16+1.5*g)*soft,k=pow(hh,1.6)*ln,ph=hh2(p)*6.28;vec2 d=uWind.xy*a+vec2(sin(uT*2.3+ph),cos(uT*1.9+ph*1.7))*(.03+.12*a)+vec2(sin(uT*7.+ph*3.))*.02*a;return vec3(d.x*k,-dot(d,d)*k*.42,d.y*k);}
vec3 tread(vec2 p,float hh,float ln){float m=1.-smoothstep(19.,21.,distance(p,uEye.xz));if(m<=0.)return vec3(0.);vec3 q=texture2D(uPress,p/44.8).rgb;float f=q.b*m;vec2 d=(q.rg-.502)*2.4;float k=pow(hh,1.2)*ln*f;return vec3(d.x*k,-.72*hh*ln*f,d.y*k);}`.replace('float gustAt', 'float hh2(vec2 p){return hh(floor(p*8.));}\nfloat gustAt');
const blown = (s: Shader) => { Object.assign(s.uniforms, { uT: wind, uEye: veg.uEye, uWind: veg.uWind, uPress: veg.uPress }); };
/** Light that comes through a leaf from behind, and a sheen that rain brings out. */
const THROUGH = (k: number) => `
#if NUM_DIR_LIGHTS > 0
{float bk=pow(max(0.,-dot(geometryViewDir,directLight.direction)),2.5);reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.,.55)*directLight.color*(bk*${k.toFixed(2)}+.05);}
#endif
#include <lights_fragment_end>`; const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Leaves keep the crown's own soft normals on both faces, let some light through and move with the wind. */
export function leafMaterial(sway = 0.02, fade?: Fade, low = false): THREE.MeshStandardMaterial {
  const key = 'leaf' + sway + (fade ?? '') + low; let m = mats.get(key); if (m) return m; tex ??= blank(); nrm ??= blank();
  m = litMaterial({ map: tex, normalMap: nrm, normalScale: new THREE.Vector2(0.8, -0.8), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 }, key, (s) => {
    blown(s); s.uniforms['uLow'] = { value: 0 }; if (low) s.uniforms['uLow'] = veg.uLow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND + 'uniform float uLow;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{vec2 ip=instanceMatrix[3].xz;float a=ip.x*.21+ip.y*.17,g=.4+uWind.z*(.5+2.4*gustAt(ip)),k=max(0.,position.y)*${sway.toFixed(3)}*g;transformed.x+=(sin(uT*1.1+a)+.4*sin(uT*2.9+a*2.+position.y)+uWind.x*uWind.z)*k;transformed.z+=(sin(uT*1.4+a*1.3+position.x)*.7+uWind.y*uWind.z)*k;transformed+=vec3(sin(uT*6.+position.x*9.+a),sin(uT*5.+position.z*8.),0.)*.012*g*step(.1,position.y);
${low ? 'transformed+=toLocal(instanceMatrix,tread(ip,clamp(position.y,0.,1.),.7));transformed*=1.-smoothstep(uLow*.78,uLow,distance(ip,uEye.xz));' : ''}}
#endif`);
    fading(s, fade);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', SHARP).replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('normal *= faceDirection;', ''))
      .replace('#include <normal_fragment_maps>', RELIEF).replace('#include <alphatest_fragment>', 'diffuseColor.rgb*=1.-.22*uWet;\n#include <alphatest_fragment>').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness-uWet*.38;').replace('#include <lights_fragment_end>', THROUGH(0.42));
  });
  mats.set(key, m); return m;
}
class Cards {
  p: number[] = []; n: number[] = []; c: number[] = []; u: number[] = []; i: number[] = [];
  /** A quad with corners o, o+a, o+a+b, o+b; `nrm` softens the light, `tint` is its colour. */
  quad(cell: CellName, o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, nrm: THREE.Vector3, tint: THREE.Color, dark = 1) {
    const k = this.p.length / 3, [cu, cv, cw, ch] = CELL[cell];
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { this.p.push(o.x + a.x * s + b.x * t, o.y + a.y * s + b.y * t, o.z + a.z * s + b.z * t); this.n.push(nrm.x, nrm.y, nrm.z); const d = dark + (1 - dark) * t; this.c.push(tint.r * d, tint.g * d, tint.b * d); this.u.push(cu + (0.01 + s * 0.98) * cw, cv + (0.01 + t * 0.98) * ch); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** A picture laid along a bent line, `w` wide across; darker where it leaves the trunk. */
  bough(cell: CellName, P: THREE.Vector3[], w: THREE.Vector3, nrm: THREE.Vector3, tint: THREE.Color, dark: number) {
    const k = this.p.length / 3, [cu, cv, cw, ch] = CELL[cell], n = P.length - 1;
    P.forEach((p, i) => { const s = i / n, d = dark + (1 - dark) * Math.min(1, s * 1.5); for (const t of [0, 1]) { this.p.push(p.x + w.x * (t - 0.5), p.y + w.y * (t - 0.5), p.z + w.z * (t - 0.5)); this.n.push(nrm.x, nrm.y, nrm.z); this.c.push(tint.r * d, tint.g * d, tint.b * d); this.u.push(cu + (0.015 + s * 0.975) * cw, cv + (0.01 + t * 0.98) * ch); } });
    for (let i = 0; i < n; i++) { const a = k + i * 2; this.i.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  }
}
/** Trunk (group 0, shared surface material) and leaves (group 1) in one geometry. */
function join(g: Geo, l: Cards, o?: Raw): THREE.BufferGeometry {
  const a = o ? solid(o) : ((q) => (q.index ? q.toNonIndexed() : q))(g.build()), n = a.getAttribute('position').count, out = new THREE.BufferGeometry(), get = (k: string) => Array.from(a.getAttribute(k).array as Float32Array);
  out.setAttribute('position', new THREE.Float32BufferAttribute([...get('position'), ...l.p], 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute([...get('normal'), ...l.n], 3)); out.setAttribute('color', new THREE.Float32BufferAttribute([...get('color'), ...l.c], 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute([...get('uv'), ...l.u], 2)); out.setAttribute('mt', new THREE.Float32BufferAttribute([...get('mt'), ...l.p.filter((_, i) => i % 3 === 0).map(() => 0)], 1));
  out.setIndex([...Array.from({ length: n }, (_, i) => i), ...l.i.map((i) => i + n)]); out.addGroup(0, n, 0); if (l.i.length) out.addGroup(n, l.i.length, 1); out.computeBoundingSphere(); return out;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
interface Raw { p: number[]; n: number[]; c: number[]; u: number[]; m: number[] }
const raw = (): Raw => ({ p: [], n: [], c: [], u: [], m: [] });
/** One scanned boulder, set down at `at`, turned and stretched; stone lies on it by the way each face looks. */
function rock(o: Raw, k: number, far: boolean, at: THREE.Vector3, s: THREE.Vector3, turn: number, color: number) {
  const { p, i } = rocks[k]![far ? 1 : 0]!, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.map((v) => v / 1000), 3)); g.setIndex(i); g.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), s)); g.computeVertexNormals();
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), C = new THREE.Color(color), T = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  for (let q = 0; q < i.length; q += 3) { T.forEach((v, j) => v.fromBufferAttribute(P, i[q + j]!)); const f = T[1]!.clone().sub(T[0]!).cross(T[2]!.clone().sub(T[0]!)), ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    for (let j = 0; j < 3; j++) { const v = T[j]!, e = i[q + j]!, d = 0.66 + 0.34 * Math.min(1, Math.max(0, (v.y - at.y) / (s.y * 0.7) + 0.25)); o.p.push(v.x, v.y, v.z); o.n.push(N.getX(e), N.getY(e), N.getZ(e)); o.c.push(C.r * d, C.g * d, C.b * d); o.m.push(MAT.sandstone); if (ay > ax && ay > az) o.u.push(v.x * 0.42, v.z * 0.42); else if (ax > az) o.u.push(v.z * 0.42, v.y * 0.42); else o.u.push(v.x * 0.42, v.y * 0.42); } }
  g.dispose();
}
const solid = (o: Raw) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('mt', new THREE.Float32BufferAttribute(o.m, 1)); g.addGroup(0, o.p.length / 3, 0); return g; };
export function rockGeo(seed: number, far: boolean): THREE.BufferGeometry {
  const o = raw(), a = seed % 3; rock(o, a, far, V(0, -0.12, 0), V(1.15, a === 1 ? 0.8 : 1.15, 1), seed, 0xa58a70); rock(o, (a + 1) % 3, true, V(0.95, -0.08, 0.45), V(0.42, 0.3, 0.46), seed * 2, 0x97826e); if (!far) rock(o, (a + 2) % 3, true, V(-0.85, -0.06, 0.6), V(0.3, 0.28, 0.33), seed * 3, 0xa8927c); return solid(o);
}
/** A limb that bends and tapers through the given points. */
function tube(o: Raw, P: THREE.Vector3[], R: number[], seg: number, color: number) {
  const C = new THREE.Color(color), rings: { v: THREE.Vector3; n: THREE.Vector3 }[][] = [], along: number[] = [0], side = V(1, 0, 0);
  P.forEach((p, i) => { const d = P[Math.min(P.length - 1, i + 1)]!.clone().sub(P[Math.max(0, i - 1)]!).normalize(); side.addScaledVector(d, -side.dot(d)); if (side.lengthSq() < 1e-4) side.set(d.y, -d.x, 0.01); side.normalize(); const b = d.clone().cross(side); if (i) along.push(along[i - 1]! + p.distanceTo(P[i - 1]!)); rings.push(Array.from({ length: seg + 1 }, (_, k) => { const a = (k / seg) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); return { v: p.clone().addScaledVector(n, R[i]!), n }; })); });
  const wide = Math.max(1, Math.round(R[0]! * 6.28 * 0.8)) / 1.2;
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) for (const [e, q] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) { const r = rings[i + e]![k + q]!; o.p.push(r.v.x, r.v.y, r.v.z); o.n.push(r.n.x, r.n.y, r.n.z); o.c.push(C.r, C.g, C.b); o.m.push(MAT.bark); o.u.push(((k + q) / seg) * wide, along[i + e]! * 0.55); }
}
/** Grows a crown: every limb bends towards the light, forks and thins; the ends are returned for leaves. */
function grow(o: Raw, p: THREE.Vector3, d: THREE.Vector3, len: number, r: number, depth: number, id: number, far: boolean, spread: number, color: number, ends: { p: THREE.Vector3; d: THREE.Vector3; k: number }[]) {
  const h = (j: number) => hash2(id, j, 77), n = far ? 2 : depth ? 4 : 3, P = [p.clone()], R = [r], dir = d.clone(), at = p.clone();
  for (let i = 1; i <= n; i++) { dir.add(V((h(i) - 0.5) * 0.42, 0.1 + (h(i + 9) - 0.4) * 0.2, (h(i + 18) - 0.5) * 0.42)).normalize(); at.addScaledVector(dir, len / n); P.push(at.clone()); R.push(r * (1 - (i / n) * (depth ? 0.42 : 0.86))); }
  if (!far || depth > 1) tube(o, P, R, far ? 4 : depth > 2 ? 10 : depth > 1 ? 7 : 5, color); if (depth <= 1) for (const i of depth ? [n, n - 1] : [n, n - 1, 1]) ends.push({ p: P[i]!, d: dir.clone(), k: id * 7 + i }); if (!depth) return;
  const m = depth > 2 ? 4 : 3, base = h(30) * 6.28, u = V(dir.y, -dir.x, 0.02).normalize(), w = dir.clone().cross(u);
  for (let i = 0; i < m; i++) { const a = base + (i / m) * 6.283 + (h(40 + i) - 0.5) * 0.7, t = i === m - 1 ? 0.12 : spread * (0.8 + h(50 + i) * 0.5), q = dir.clone().multiplyScalar(Math.cos(t)).addScaledVector(u, Math.sin(t) * Math.cos(a)).addScaledVector(w, Math.sin(t) * Math.sin(a)).normalize(), s = depth > 2 ? P[n]! : P[Math.max(1, n - (i % 2))]!; grow(o, s, q, len * (0.66 + h(60 + i) * 0.2), r * (i === m - 1 ? 0.56 : 0.46), depth - 1, id * 5 + i + 1, far, spread, color, ends); }
}
/** A pebble in the grass: a small lump of twenty faces, a little squashed. */
export function pebbleGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position') as THREE.BufferAttribute, n = p.count, c = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + hash2(Math.round(v.x * 9), Math.round(v.y * 9) + Math.round(v.z * 9) * 31, 17) * 0.36; v.multiplyScalar(k); p.setXYZ(i, v.x, v.y * 0.72 + 0.3, v.z * 0.88); c.fill(0.62 + v.y * 0.1, i * 3, i * 3 + 3); }
  const s = mergeVertices(new THREE.BufferGeometry().setAttribute('position', p), 0.02); s.computeVertexNormals(); s.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(s.getAttribute('position').count * 3).fill(0.66), 3)); g.dispose(); return s;
}
/** One plant, near or far. Far versions have a tenth of the leaves in larger sprays. */
export function plantGeo(k: PlantKind, far: boolean): THREE.BufferGeometry {
  if (k === 'rock') return rockGeo(3, far);
  const g = new Geo(), l = new Cards(), c = new THREE.Color(), h = (i: number, j: number) => hash2(i, j, 91), up = V(0, 1, 0);
  g.mat = MAT.bark;
  switch (k) {
    case 'pine': {
      const H = 7.6, o = raw(), tiers = far ? 9 : 22, mid = V(0, 0, 0); tube(o, [V(0, -0.3, 0), V(0.03, 0.5, 0), V(0.05, 2.6, 0.03), V(-0.02, 5.4, 0.02), V(0, H - 0.1, 0)], [0.27, 0.19, 0.145, 0.07, 0.012], far ? 5 : 10, 0x86725f);
      // Real boughs: each hangs from the trunk, rises a little at the tip, and a second one lies askew across it for depth
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1), y = 0.95 + t ** 0.94 * (H - 1.25), R = (2.25 * (1 - t) ** 0.72 + 0.28) * (0.8 + h(i, 1) * 0.36), m = far ? 5 : Math.round(6.4 - t * 1.6);
        for (let j = 0; j < m; j++) {
          const a = (j / m) * 6.283 + i * 2.4 + h(i, j) * 0.6, rr = R * (0.82 + h(j, i + 40) * 0.36), rise = -0.34 + t * 0.95 + (h(i, j + 60) - 0.5) * 0.24, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), W = rr * (far ? 1.15 : 1.02), cell: CellName = h(i, j + 9) > 0.5 ? 'pine' : 'pine2', g0 = 0.72 + h(j, i + 7) * 0.4;
          c.setRGB(0.115 * g0, 0.185 * g0 * (0.94 + t * 0.14), 0.098 * g0);
          for (const roll of far ? [0.2] : [h(i, j + 21) * 0.5 - 0.25, 0.95 + h(i, j + 22) * 0.4]) { const k = roll > 0.7 ? 0.78 : 1, wd = side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll)), p0 = V(0, y, 0).addScaledVector(out, 0.04), p1 = p0.clone().addScaledVector(out, rr * k * 0.52).addScaledVector(up, rr * rise * 0.42), p2 = p0.clone().addScaledVector(out, rr * k).addScaledVector(up, rr * (rise * 0.5 + 0.1)); mid.copy(out).multiplyScalar(0.72).addScaledVector(up, 0.62).normalize(); l.bough(cell, [p0, p1, p2], wd.multiplyScalar(W * k), mid, c, 0.34); }
        }
      }
      c.setRGB(0.1, 0.16, 0.08); for (const a of [0, 1.57]) l.quad('pine', V(Math.cos(a) * -0.4, H - 1.15, Math.sin(a) * -0.4), V(0, 1.35, 0), V(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8), up, c); return join(g, l, o);
    }
    case 'oak': {
      const o = raw(), ends: { p: THREE.Vector3; d: THREE.Vector3; k: number }[] = [], mid = V(0, 2.9, 0); grow(o, V(0, -0.25, 0), V(0.1, 1, 0.04).normalize(), 1.85, 0.34, 3, 1, far, 0.72, 0x8c7c6c, ends);
      const R = 2.3; ends.forEach((e, i) => { if (far && i % 4) return; const m = far ? 1 : i % 2 ? 1 : 2; for (let j = 0; j < m; j++) { const at = e.p.clone().addScaledVector(e.d, 0.16).add(V((h(i, j) - 0.5) * 0.3, (h(i, j + 3) - 0.5) * 0.3, (h(i, j + 6) - 0.5) * 0.3)), rel = at.clone().sub(mid), nn = rel.clone().add(V(0, 0.7, 0)).normalize(), S = (far ? 2.1 : 1.16) * (0.85 + h(i, j + 9) * 0.4), a = h(i, j + 12) * 6.283, t2 = V((h(i, j + 15) - 0.5) * 0.9, 1, (h(i, j + 18) - 0.5) * 0.9).normalize(), t1 = V(Math.cos(a), 0, Math.sin(a)).addScaledVector(t2, -Math.cos(a) * t2.x - Math.sin(a) * t2.z).normalize(), deep = 0.42 + 0.58 * Math.min(1, rel.length() / R), v = deep * (0.8 + h(j, i + 21) * 0.36);
        c.setRGB(0.235 * v, 0.285 * v, 0.1 * v); l.quad((['leaf', 'leaf2', 'leaf3'] as const)[Math.floor(h(i, j + 24) * 3)]!, at.clone().addScaledVector(t1, -S / 2).addScaledVector(t2, -S / 2), t1.multiplyScalar(S), t2.multiplyScalar(S), nn, c); } }); return join(g, l, o);
    }
    case 'bush': { const m = far ? 2 : 5; for (let j = 0; j < m; j++) { const a = (j / m) * 3.14 + h(j, 1) * 0.6, big = j % 3 === 1, W = big ? 1.15 : 1 + h(j, 2) * 0.3, ox = (h(j, 3) - 0.5) * 0.34, oz = (h(j, 4) - 0.5) * 0.34, v = 0.86 + h(j, 5) * 0.3; c.setRGB(0.42 * v, 0.41 * v, 0.25 * v); l.quad(big ? 'sage' : 'sage2', V(ox - Math.cos(a) * W * 0.5, -0.04, oz - Math.sin(a) * W * 0.5), V(Math.cos(a) * W, 0, Math.sin(a) * W), V((h(j, 7) - 0.5) * 0.3, W * 0.98, (h(j, 8) - 0.5) * 0.3), V(Math.sin(a) * 0.35, 0.94, -Math.cos(a) * 0.35).normalize(), c, 0.42); } break; }
    case 'cactus': {
      const n = far ? 7 : 14, G = 0x5b6c4c; g.mat = MAT.plain;
      const limb = (x: number, z: number, y0: number, y1: number, r: number) => { g.cyl(x, (y0 + y1) / 2, z, r * 0.94, r, y1 - y0, G, {}, n).ell(x, y1, z, r * 0.94, r * 0.9, r * 0.94, G); if (!far) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; g.box(x + Math.cos(a) * r, (y0 + y1) / 2, z + Math.sin(a) * r, 0.035, y1 - y0, 0.035, 0x7c8a66, { ry: -a }); } };
      limb(0, 0, -0.1, 2.5, 0.23); limb(0.62, 0, 1.25, 2.05, 0.13); limb(-0.6, 0.08, 0.95, 1.7, 0.13); g.cyl(0.4, 1.28, 0, 0.13, 0.13, 0.5, G, { rz: 1.57 }, n).cyl(-0.38, 0.98, 0.04, 0.13, 0.13, 0.5, G, { rz: 1.57 }, n).ell(0.62, 1.28, 0, 0.13, 0.13, 0.13, G).ell(-0.6, 0.98, 0.08, 0.13, 0.13, 0.13, G); break;
    }
case 'dead': { const o = raw(); grow(o, V(0, -0.25, 0), V(0.14, 1, -0.05).normalize(), 1.6, 0.2, 2, 4, far, 0.8, 0xa79a8c, []); return join(g, l, o); }
  }
  return join(g, l);
}
const cards = (l: Cards) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(l.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(l.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(l.u, 2)); g.setIndex(l.i); return g; };
/** Crossed sprays of one painted kind of grass, a little askew so that no two sides look alike. */
export function cardGeo(cell: CellName, W: number, H: number, n: number): THREE.BufferGeometry {
  const l = new Cards(), c = new THREE.Color(1, 1, 1); for (let i = 0; i < n; i++) { const a = (i / n) * 3.14 + hash2(i, n, 3) * 0.4, ox = (hash2(i, n, 4) - 0.5) * 0.24, oz = (hash2(i, n, 5) - 0.5) * 0.24, q = 0.86 + hash2(i, n, 6) * 0.28; l.quad(cell, V(ox - Math.cos(a) * W * 0.5, -0.02, oz - Math.sin(a) * W * 0.5), V(Math.cos(a) * W, 0, Math.sin(a) * W), V(Math.sin(a) * 0.1, H * q, -Math.cos(a) * 0.1), V(Math.sin(a) * 0.28, 0.95, -Math.cos(a) * 0.28).normalize(), c, 0.62); } return cards(l);
}
/** Low tufts lean outwards from their middle, so that they are a cushion from above and not a star. */
export function tuftGeo(cell: CellName, W: number, H: number, n: number): THREE.BufferGeometry {
  const l = new Cards(), c = new THREE.Color(1, 1, 1); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + hash2(i, n, 3) * 0.7, r = 0.03 + hash2(i, n, 4) * 0.13, q = 0.7 + hash2(i, n, 6) * 0.5, lean = 0.25 + hash2(i, n, 7) * 0.55, w = W * (0.7 + hash2(i, n, 8) * 0.4), dx = Math.cos(a), dz = Math.sin(a); l.quad(cell, V(dx * r + dz * w * 0.5, -0.02, dz * r - dx * w * 0.5), V(-dz * w, 0, dx * w), V(dx * H * q * lean, H * q, dz * H * q * lean), V(dx * 0.3, 0.95, dz * 0.3).normalize(), c, 0.62); } return cards(l);
}
export function flowerGeo(): THREE.BufferGeometry { const l = new Cards(), c = new THREE.Color(1, 1, 1); for (let i = 0; i < 2; i++) { const a = i * 1.57 + 0.3; l.quad('flower', V(-Math.cos(a) * 0.2, -0.02, -Math.sin(a) * 0.2), V(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4), V(0, 0.46, 0), V(0, 1, 0), c, 0.7); } return cards(l); }
/** Real blades for the ground at one's feet: each its own height, width and curve, bent along its length. */
export function bladesGeo(n = 22): THREE.BufferGeometry {
  const p: number[] = [], nn: number[] = [], c: number[] = [], u: number[] = [], ix: number[] = [], h = (i: number, j: number) => hash2(i, j, 57);
  for (let i = 0; i < n; i++) {
    const a = h(i, 1) * 6.28, r = Math.sqrt(h(i, 2)) * 0.3, H = 0.16 + h(i, 3) ** 1.6 * 0.42, W = 0.0032 + h(i, 4) * 0.004, f = h(i, 5) * 6.28, lean = (0.15 + h(i, 6) * 1.05) * H, bx = Math.cos(a) * r, bz = Math.sin(a) * r, sx = Math.cos(f), sz = Math.sin(f), k = p.length / 3, v = 0.74 + h(i, 7) * 0.32;
    for (let j = 0; j < 4; j++) { const t = j / 3, w = W * (1 - t * t * 0.75), y = H * (t - 0.14 * t * t * (lean / H)), o = lean * t * t, nx = -sz * 0.35, nz = sx * 0.35; for (const s of j < 3 ? [-1, 1] : [0]) { p.push(bx - sz * o + sx * w * s, y - 0.01, bz + sx * o + sz * w * s); const m = Math.hypot(nx + sx * s * 0.45, 0.9, nz + sz * s * 0.45); nn.push((nx + sx * s * 0.45) / m, 0.9 / m, (nz + sz * s * 0.45) / m); c.push(v, v, v); u.push(0, t * (H / 0.6)); } if (j < 2) ix.push(k + j * 2, k + j * 2 + 1, k + j * 2 + 3, k + j * 2, k + j * 2 + 3, k + j * 2 + 2); else if (j === 2) ix.push(k + 4, k + 5, k + 6); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
/** Ground cover between `near` (where modelled blades take over) and `far`, where it has shrunk into the painted earth. */
export function grassMaterial(kind: 'blades' | 'tall' | 'short' | 'seed' | 'flower' | 'stone', near: number, far: number): THREE.MeshStandardMaterial {
  const key = 'grass:' + kind; let m = mats.get(key); if (m) { (m.userData['uGr'] as { value: THREE.Vector2 }).value.set(near, far); return m; } tex ??= blank(); nrm ??= blank(); const uGr = { value: new THREE.Vector2(near, far) }, card = kind !== 'blades' && kind !== 'stone', H = { blades: 0.6, tall: 0.66, short: 0.3, seed: 0.84, flower: 0.46, stone: 1 }[kind], soft = { blades: 0.85, tall: 0.75, short: 0.45, seed: 1, flower: 0.6, stone: 0 }[kind];
  m = litMaterial({ vertexColors: true, roughness: 0.9, side: kind === 'stone' ? THREE.FrontSide : THREE.DoubleSide, ...(card ? { map: tex, normalMap: nrm, normalScale: new THREE.Vector2(0.55, -0.55), alphaTest: 0.42 } : {}) }, key, (s) => {
    blown(s); s.uniforms['uGr'] = uGr;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTip;varying vec3 vTp;varying float vHh;uniform vec2 uGr;' + BEND).replace('#include <begin_vertex>', `#include <begin_vertex>
vTp=aTip;vHh=clamp(position.y/${H.toFixed(2)},0.,1.);
#ifdef USE_INSTANCING
{vec2 ip=instanceMatrix[3].xz;float d=distance(ip,uEye.xz),gw=1.-smoothstep(uGr.y*.7,uGr.y*.97,d);${kind === 'blades' || kind === 'flower' || kind === 'stone' ? '' : 'gw*=mix(.82,1.,smoothstep(uGr.x*.55,uGr.x*1.05+.01,d));'}transformed*=gw;
${kind === 'stone' ? '' : `float ln=length(instanceMatrix[1].xyz)*${H.toFixed(2)}*gw;transformed+=toLocal(instanceMatrix,blow(ip,vHh,ln,${soft.toFixed(2)}*(1.-.3*uWet0))+tread(ip,vHh,ln));`}}
#endif`).replace(/uWet0/g, '0.') + '';
    if (kind === 'flower') s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv+=aTip.xy*vec2(.125,-.125);vNormalMapUv=vMapUv;');
    // Dark and close at the root, sunlit in the middle, dry at the tips
    const body = kind === 'flower' || kind === 'stone' ? (kind === 'stone' ? 'diffuseColor.rgb*=mix(.6,1.,vHh)*(.7+.35*vn(vWp.xz*26.+vWp.y*31.)+.25*vn(vWp.zx*71.-vWp.y*53.));' : 'diffuseColor.rgb*=mix(.55,1.,vHh);') : `float rt=mix(${kind === 'short' ? '.8' : '.52'},1.,smoothstep(0.,.42,vHh));diffuseColor.rgb*=mix(rt,1.12,smoothstep(12.,60.,length(vViewPosition)));diffuseColor.rgb=mix(diffuseColor.rgb,vTp*mix(1.,sg,.5),smoothstep(.3,.95,vHh)*.8);`;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp;varying float vHh;').replace('#include <map_fragment>', (card ? 'float sg=1.;\n' + SHARP + (kind === 'flower' ? '' : '\nsg=dot(sampledDiffuseColor.rgb,vec3(.333))*2.2;diffuseColor.rgb=mix(vec3(sg),sampledDiffuseColor.rgb*2.2,.6);') : 'float sg=1.;')).replace('#include <color_fragment>', `#include <color_fragment>\n${body}diffuseColor.rgb*=1.-.26*uWet;`)
      .replace('#include <normal_fragment_begin>', kind === 'stone' ? '#include <normal_fragment_begin>' : THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('normal *= faceDirection;', ''))
      .replace('#include <normal_fragment_maps>', card ? RELIEF : '').replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.+min(.6,length(fwidth(vMapUv))*20.);\n#include <alphatest_fragment>'.replace(card ? '\0' : /^.*\n/, '')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness-uWet*.4;').replace('#include <lights_fragment_end>', kind === 'stone' ? '#include <lights_fragment_end>' : THROUGH(0.5));
  });
  m.userData['uGr'] = uGr; mats.set(key, m); return m;
}
