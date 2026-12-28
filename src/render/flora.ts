import * as THREE from 'three';
import { hash2, noise2 } from '../core/rng';
import type { PlantKind } from '../world/World';
import { Geo, MAT } from './geo';
import { NOISE, fading, litMaterial, veg, wind, type Fade, type Shader } from './material';

/** Original leaf, needle, grass and sage sprays, painted once into one atlas (4 x 2). They are tinted by vertex colours. */
function atlas(): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const x = c.getContext('2d')!; let n = 0; const r = () => hash2(n++, 17, 5);
  const shade = (l: number, a = 1) => { const v = Math.round(255 * l); return `rgba(${v},${v},${Math.round(v * 0.92)},${a})`; };
  const leaf = (px: number, py: number, a: number, l: number, w: number) => { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.quadraticCurveTo(l * 0.45, w, 0, 0); x.fill(); x.restore(); };
  // Broad leaves on twigs, dark inside, lit at the rim
  x.save(); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  for (let i = 0; i < 9; i++) { const a = r() * 6.28; x.strokeStyle = 'rgba(80,66,50,1)'; x.lineWidth = 3; x.beginPath(); x.moveTo(S / 2, S / 2); x.quadraticCurveTo(S / 2 + Math.cos(a) * 80, S / 2 + Math.sin(a) * 80, S / 2 + Math.cos(a + 0.3) * 170, S / 2 + Math.sin(a + 0.3) * 170); x.stroke(); }
  for (let i = 0; i < 620; i++) { const k = i / 620, a = r() * 6.28, d = Math.sqrt(r()) * 212 * (0.8 + 0.2 * Math.sin(a * 5)); x.fillStyle = shade(0.42 + k * 0.42 + r() * 0.16); leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, a + (r() - 0.5) * 2.4, 22 + r() * 16, 6 + r() * 5); }
  x.restore();
  // A flat pine bough, needles along drooping side shoots, tip to the right
  x.save(); x.translate(S, 0); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  const shoot = (ax: number, ay: number, a: number, l: number, w: number) => { x.strokeStyle = 'rgba(92,72,52,1)'; x.lineWidth = w; x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax + Math.cos(a) * l, ay + Math.sin(a) * l); x.stroke(); for (let t = 0.06; t < 1.02; t += 2.6 / l) for (const s of [-1, 1]) { const q = a + s * (0.38 + r() * 0.8), nl = (13 + r() * 21) * (1.1 - t * 0.45), v = 0.34 + r() * r() * 0.66; x.strokeStyle = r() < 0.05 ? `rgb(${150 * v + 40},${120 * v + 30},${70 * v + 20})` : shade(v); x.lineWidth = 1.1 + r() * 0.9; x.beginPath(); const sx = ax + Math.cos(a) * l * t, sy = ay + Math.sin(a) * l * t; x.moveTo(sx, sy); x.lineTo(sx + Math.cos(q) * nl, sy + Math.sin(q) * nl); x.stroke(); } };
  for (let t = 0; t < 1; t += 0.06) for (const s of [-1, 1]) shoot(12 + (t + r() * 0.03) * 440, S / 2, s * (1.02 - t * 0.35 + (r() - 0.5) * 0.28), (212 - t * 165) * (0.7 + r() * 0.36), 2.4); shoot(6, S / 2, 0, 486, 6); x.restore();
  // Grass: blades fanning from the bottom edge
  x.save(); x.translate(S * 2, 0); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  for (let i = 0; i < 74; i++) { const bx = S * (0.2 + 0.6 * r()), h = S * (0.4 + 0.56 * r()), lean = (bx - S / 2) * 0.55 + (r() - 0.5) * 170, w = 4 + r() * 6, g = x.createLinearGradient(0, S, 0, S - h); const l = 0.55 + r() * 0.35; g.addColorStop(0, shade(l * 0.55)); g.addColorStop(1, shade(l + 0.12)); x.fillStyle = g; x.beginPath(); x.moveTo(bx - w, S); x.quadraticCurveTo(bx + lean * 0.25, S - h * 0.6, bx + lean, S - h); x.quadraticCurveTo(bx + lean * 0.25 + w, S - h * 0.55, bx + w, S); x.fill(); if (i % 5 === 0) for (let k = 0; k < 9; k++) leaf(bx + lean * (1 - k * 0.022), S - h + k * 9, -1.57 + (k % 2 ? 0.7 : -0.7), 13, 3.4); }
  x.restore();
  // Sage: many thin stems with small leaves
  x.save(); x.translate(S * 3, 0); x.beginPath(); x.rect(0, 0, S, S); x.clip();
  for (let i = 0; i < 60; i++) { const a = -1.57 + (r() - 0.5) * 2.3, l = S * (0.35 + 0.5 * r()); x.strokeStyle = shade(0.36); x.lineWidth = 3; x.beginPath(); x.moveTo(S / 2 + (r() - 0.5) * 70, S); x.lineTo(S / 2 + Math.cos(a) * l * 0.56, S + Math.sin(a) * l); x.stroke(); for (let t = 0.3; t < 1; t += 0.055) { x.fillStyle = shade(0.5 + r() * 0.45); leaf(S / 2 + Math.cos(a) * l * 0.56 * t, S + Math.sin(a) * l * t, a + (r() - 0.5) * 2, 20, 4.6); } }
  x.restore();
  // Second row. Short, dense grass with a broken edge
  const blade = (bx: number, h: number, lean: number, w: number, l: number) => { const g = x.createLinearGradient(0, S, 0, S - h); g.addColorStop(0, shade(l * 0.5)); g.addColorStop(0.7, shade(l)); g.addColorStop(1, shade(Math.min(1, l + 0.16))); x.fillStyle = g; x.beginPath(); x.moveTo(bx - w, S); x.quadraticCurveTo(bx + lean * 0.2, S - h * 0.62, bx + lean, S - h); x.quadraticCurveTo(bx + lean * 0.2 + w, S - h * 0.58, bx + w, S); x.fill(); };
  x.save(); x.translate(0, S); x.beginPath(); x.rect(0, 0, S, S); x.clip(); for (let i = 0; i < 118; i++) { const q = r(), bx = S * (0.1 + 0.8 * q), edge = 1 - Math.abs(q - 0.5) * 1.1; blade(bx, S * (0.3 + 0.66 * r()) * edge, (bx - S / 2) * 0.3 + (r() - 0.5) * 210, 5 + r() * 7, 0.5 + r() * 0.36); } x.restore();
  // Thin stalks under heavy seed heads: grama, bluestem and foxtail
  x.save(); x.translate(S, S); x.beginPath(); x.rect(0, 0, S, S); x.clip(); for (let i = 0; i < 26; i++) blade(S * (0.3 + 0.4 * r()), S * (0.25 + 0.3 * r()), (r() - 0.5) * 190, 4 + r() * 4, 0.45 + r() * 0.3);
  for (let i = 0; i < 17; i++) { const bx = S * (0.36 + 0.28 * r()), h = S * (0.66 + 0.3 * r()), lean = (r() - 0.5) * 260, l = 0.66 + r() * 0.3, tx = bx + lean, ty = S - h, a = Math.atan2(-h * 0.45, lean * 0.8); x.strokeStyle = shade(l * 0.8); x.lineWidth = 3; x.beginPath(); x.moveTo(bx, S); x.quadraticCurveTo(bx + lean * 0.2, S - h * 0.6, tx, ty); x.stroke(); const n2 = 11 + Math.floor(r() * 9); for (let k = 0; k < n2; k++) for (const s of [-1, 1]) { x.fillStyle = shade(Math.min(1, l + (r() - 0.3) * 0.3)); leaf(tx - Math.cos(a) * k * 6.4, ty - Math.sin(a) * k * 6.4, a + s * (0.35 + r() * 0.35), 20 - k * 0.3, 4.2); } } x.restore();
  // Four wild flowers, a quarter each, in their own dull daylight colours: yarrow, lupine, coneflower, paintbrush
  const F = S / 2; for (let k = 0; k < 4; k++) { x.save(); x.translate(S * 2 + (k & 1) * F, S + (1 - (k >> 1)) * F); x.beginPath(); x.rect(0, 0, F, F); x.clip(); for (let i = 0; i < 9; i++) { const bx = F * (0.3 + 0.4 * r()), h = F * (0.5 + 0.42 * r()), tx = bx + (r() - 0.5) * 110, ty = F - h, gr = 70 + r() * 34; x.strokeStyle = `rgb(${gr * 0.86},${gr},${gr * 0.52})`; x.lineWidth = 3; x.beginPath(); x.moveTo(bx, F); x.quadraticCurveTo(bx, F - h * 0.5, tx, ty); x.stroke(); for (let j = 0; j < 7; j++) { x.fillStyle = `rgb(${gr * 0.8},${gr * 0.98},${gr * 0.5})`; const t = 0.08 + j * 0.1; leaf(bx + (tx - bx) * t * t, F - h * t, -1.57 + (j % 2 ? 1 : -1) * (0.7 + r() * 0.4), 34, 5); }
    const dot = (px: number, py: number, q: number, c0: string) => { x.fillStyle = c0; x.beginPath(); x.ellipse(px, py, q, q * 0.8, 0, 0, 6.29); x.fill(); }, v = 0.82 + r() * 0.2, rgb = (a: number, b: number, d: number) => `rgb(${a * v},${b * v},${d * v})`;
    if (k === 0) for (let j = 0; j < 34; j++) { const a = r() * 6.28, d = Math.sqrt(r()); dot(tx + Math.cos(a) * d * 25, ty + 12 + Math.sin(a) * d * 8 - (1 - d) * 5, 3.6, j % 6 ? rgb(214, 206, 184) : rgb(176, 160, 116)); }
    else if (k === 1) for (let j = 0; j < 30; j++) { const t = j / 30; dot(tx + (r() - 0.5) * (6 + t * 21), ty + 6 + t * 62, 4.2 + t * 1.6, j % 4 ? rgb(104, 100, 148) : rgb(148, 142, 178)); }
    else if (k === 2) { for (let j = 0; j < 12; j++) { x.fillStyle = rgb(192, 152, 62); leaf(tx, ty + 14, (j / 12) * 6.28 + r() * 0.2, 23, 5); } dot(tx, ty + 12, 8, rgb(76, 52, 36)); } else for (let j = 0; j < 22; j++) { const t = j / 22; x.fillStyle = j % 3 ? rgb(168, 74, 48) : rgb(190, 110, 66); leaf(tx + (r() - 0.5) * 6, ty + 8 + t * 44, -1.57 + (r() - 0.5) * 1.7, 24, 4.4); } } x.restore(); }
  // Reeds and dry twigs
  x.save(); x.translate(S * 3, S); x.beginPath(); x.rect(0, 0, S, S); x.clip(); for (let i = 0; i < 30; i++) { const bx = S * (0.3 + 0.4 * r()); blade(bx, S * (0.6 + 0.38 * r()), (bx - S / 2) * 0.5 + (r() - 0.5) * 90, 5 + r() * 4, 0.5 + r() * 0.34); } x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t;
}
const CELL = { leaf: [0, 0.5, 0.25, 0.5], pine: [0.25, 0.5, 0.25, 0.5], grass: [0.5, 0.5, 0.25, 0.5], sage: [0.75, 0.5, 0.25, 0.5], short: [0, 0, 0.25, 0.5], seed: [0.25, 0, 0.25, 0.5], flower: [0.5, 0, 0.125, 0.25], reed: [0.75, 0, 0.25, 0.5] } as const;
/** Relief of the painted leaves, taken from their own light and dark. */
function relief(c: HTMLCanvasElement): THREE.CanvasTexture {
  const W = c.width >> 1, H = c.height >> 1, o = document.createElement('canvas'); o.width = W; o.height = H; const x = o.getContext('2d', { willReadFrequently: true })!; x.drawImage(c, 0, 0, W, H); const im = x.getImageData(0, 0, W, H), d = im.data, h = new Float32Array(W * H);
  for (let i = 0; i < h.length; i++) h[i] = ((d[i * 4]! + d[i * 4 + 1]!) / 510) * (d[i * 4 + 3]! / 255);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, dx = (h[i ? k - 1 : k]! - h[i < W - 1 ? k + 1 : k]!) * 1.7, dy = (h[j < H - 1 ? k + W : k]! - h[j ? k - W : k]!) * 1.7, l = 1 / Math.hypot(dx, dy, 1); d[k * 4] = 128 + dx * l * 127; d[k * 4 + 1] = 128 + dy * l * 127; d[k * 4 + 2] = 128 + l * 127; d[k * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); return new THREE.CanvasTexture(o);
}
let tex: THREE.CanvasTexture | undefined, nrm: THREE.CanvasTexture | undefined;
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
  const key = 'leaf' + sway + (fade ?? '') + low; let m = mats.get(key); if (m) return m; tex ??= atlas(); nrm ??= relief(tex.image as HTMLCanvasElement);
  m = litMaterial({ map: tex, normalMap: nrm, normalScale: new THREE.Vector2(0.7, 0.7), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 }, key, (s) => {
    blown(s); s.uniforms['uLow'] = { value: 0 }; if (low) s.uniforms['uLow'] = veg.uLow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND + 'uniform float uLow;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{vec2 ip=instanceMatrix[3].xz;float a=ip.x*.21+ip.y*.17,g=.4+uWind.z*(.5+2.4*gustAt(ip)),k=max(0.,position.y)*${sway.toFixed(3)}*g;transformed.x+=(sin(uT*1.1+a)+.4*sin(uT*2.9+a*2.+position.y)+uWind.x*uWind.z)*k;transformed.z+=(sin(uT*1.4+a*1.3+position.x)*.7+uWind.y*uWind.z)*k;transformed+=vec3(sin(uT*6.+position.x*9.+a),sin(uT*5.+position.z*8.),0.)*.012*g*step(.1,position.y);
${low ? 'transformed+=toLocal(instanceMatrix,tread(ip,clamp(position.y,0.,1.),.7));transformed*=1.-smoothstep(uLow*.78,uLow,distance(ip,uEye.xz));' : ''}}
#endif`);
    fading(s, fade);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('normal *= faceDirection;', ''))
      .replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.+min(2.,length(fwidth(vMapUv))*60.);diffuseColor.rgb*=1.-.22*uWet;\n#include <alphatest_fragment>').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness-uWet*.38;').replace('#include <lights_fragment_end>', THROUGH(0.42));
  });
  mats.set(key, m); return m;
}
class Cards {
  p: number[] = []; n: number[] = []; c: number[] = []; u: number[] = []; i: number[] = [];
  /** A quad with corners o, o+a, o+a+b, o+b; `nrm` softens the light, `tint` is its colour. */
  quad(cell: keyof typeof CELL, o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, nrm: THREE.Vector3, tint: THREE.Color, dark = 1) {
    const k = this.p.length / 3, [cu, cv, cw, ch] = CELL[cell];
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { this.p.push(o.x + a.x * s + b.x * t, o.y + a.y * s + b.y * t, o.z + a.z * s + b.z * t); this.n.push(nrm.x, nrm.y, nrm.z); const d = dark + (1 - dark) * t; this.c.push(tint.r * d, tint.g * d, tint.b * d); this.u.push(cu + (0.01 + s * 0.98) * cw, cv + (0.01 + t * 0.98) * ch); }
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
/** A pebble in the grass: a small lump of twenty faces, a little squashed. */
export function pebbleGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), p = g.getAttribute('position') as THREE.BufferAttribute, n = p.count, c = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + hash2(Math.round(v.x * 9), Math.round(v.y * 9) + Math.round(v.z * 9) * 31, 17) * 0.36; v.multiplyScalar(k); p.setXYZ(i, v.x, v.y * 0.72 + 0.3, v.z * 0.88); c.fill(0.62 + v.y * 0.1, i * 3, i * 3 + 3); }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
/** One plant, near or far. Far versions have a tenth of the leaves in larger sprays. */
export function plantGeo(k: PlantKind, far: boolean): THREE.BufferGeometry {
  if (k === 'rock') return rockGeo(3, far);
  const g = new Geo(), l = new Cards(), c = new THREE.Color(), h = (i: number, j: number) => hash2(i, j, 91), up = V(0, 1, 0);
  g.mat = MAT.bark;
  switch (k) {
    case 'pine': {
      const H = 7.4; g.cyl(0, H / 2 - 0.2, 0, 0.03, 0.23, H, 0x87786a, {}, far ? 5 : 9); const tiers = far ? 8 : 17;
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1), y = 1.35 + t * (H - 1.6), R = (2.05 * (1 - t) ** 0.85 + 0.22) * (0.86 + h(i, 1) * 0.28), m = far ? 5 : Math.round(7 - t * 2);
        for (let j = 0; j < m; j++) { const a = (j / m) * 6.283 + i * 1.9 + h(i, j) * 0.5, dir = V(Math.cos(a), -0.28 + t * 0.55, Math.sin(a)).normalize(), side = V(-Math.sin(a), 0, Math.cos(a)), W = R * (far ? 1.25 : 0.95), n = V(Math.cos(a) * 0.65, 0.75, Math.sin(a) * 0.65).normalize(); c.setHSL(0.3 + h(j, i) * 0.035, 0.27, 0.2 + t * 0.075 + h(i, j + 5) * 0.05); l.quad('pine', V(0, y, 0).addScaledVector(side, -W / 2), dir.clone().multiplyScalar(R), side.clone().multiplyScalar(W).add(V(0, (h(i, j + 2) - 0.5) * 0.5, 0)), n, c); }
      }
      const cap = c.setHSL(0.31, 0.25, 0.27); for (const a of [0, 1.57]) l.quad('pine', V(Math.cos(a) * -0.42, H - 1.5, Math.sin(a) * -0.42), V(0, 1.7, 0), V(Math.cos(a) * 0.84, 0, Math.sin(a) * 0.84), up, cap); break;
    }
    case 'oak': {
      const n = far ? 6 : 10; g.cyl(0, 1.05, 0, 0.2, 0.36, 2.3, 0x8a7d6e, { rz: 0.05 }, n); const B = [[0.75, 2.6, 0.2, -0.75, 0.1], [-0.7, 2.75, -0.1, 0.7, -0.15], [0.1, 2.9, 0.65, 0.1, 0.65], [0, 2.9, -0.7, -0.1, -0.7]] as const; if (!far) for (const [bx, by, bz, rz, rx] of B) g.cyl(bx * 0.6, by - 0.15, bz * 0.6, 0.06, 0.15, 1.7, 0x8a7d6e, { rz, rx }, 7);
      const puffs = [[0, 3.55, 0, 1.45], [1.15, 3.05, 0.35, 1.1], [-1.1, 3.2, -0.3, 1.15], [0.2, 3.05, 1.1, 1], [-0.1, 3.15, -1.15, 1.05], [0.35, 4.35, -0.15, 1.05], [-0.55, 4.15, 0.45, 0.9]] as const, mid = V(0, 3.1, 0);
      puffs.forEach(([px, py, pz, r], i) => { const m = far ? 4 : 15; for (let j = 0; j < m; j++) { const yy = 1 - (2 * (j + 0.5)) / m, a = j * 2.4 + i, q = Math.sqrt(1 - yy * yy), d = V(Math.cos(a) * q, yy * 0.8, Math.sin(a) * q), at = V(px, py, pz).addScaledVector(d, r * (far ? 0.42 : 0.7)), nn = at.clone().sub(mid).add(V(0, 0.45, 0)).normalize(), S = r * (far ? 1.65 : 0.98 + h(i, j) * 0.3), t1 = V(-Math.sin(a + j), (h(j, i) - 0.5) * 0.9, Math.cos(a + j)).normalize(), t2 = d.clone().multiplyScalar(0.35).add(up).cross(t1).normalize(); c.setHSL(0.215 + h(i, j + 3) * 0.05, 0.32, 0.19 + (at.y - 2.2) * 0.045 + h(j, i + 9) * 0.045); l.quad('leaf', at.clone().addScaledVector(t1, -S / 2).addScaledVector(t2, -S / 2), t1.multiplyScalar(S), t2.multiplyScalar(S), nn, c); } }); break;
    }
    case 'bush': { const m = far ? 3 : 7; for (let j = 0; j < m; j++) { const a = (j / m) * 3.14 + h(j, 1), W = 1.15 + h(j, 2) * 0.4, ox = (h(j, 3) - 0.5) * 0.4, oz = (h(j, 4) - 0.5) * 0.4; c.setHSL(0.16 + h(j, 5) * 0.06, 0.2, 0.36 + h(j, 6) * 0.1); l.quad('sage', V(ox - Math.cos(a) * W * 0.5, -0.05, oz - Math.sin(a) * W * 0.5), V(Math.cos(a) * W, 0, Math.sin(a) * W), V((h(j, 7) - 0.5) * 0.5, 0.72 + h(j, 8) * 0.3, (h(j, 9) - 0.5) * 0.5), up, c, 0.55); } break; }
    case 'cactus': {
      const n = far ? 7 : 14, G = 0x5b6c4c; g.mat = MAT.plain;
      const limb = (x: number, z: number, y0: number, y1: number, r: number) => { g.cyl(x, (y0 + y1) / 2, z, r * 0.94, r, y1 - y0, G, {}, n).ell(x, y1, z, r * 0.94, r * 0.9, r * 0.94, G); if (!far) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; g.box(x + Math.cos(a) * r, (y0 + y1) / 2, z + Math.sin(a) * r, 0.035, y1 - y0, 0.035, 0x7c8a66, { ry: -a }); } };
      limb(0, 0, -0.1, 2.5, 0.23); limb(0.62, 0, 1.25, 2.05, 0.13); limb(-0.6, 0.08, 0.95, 1.7, 0.13); g.cyl(0.4, 1.28, 0, 0.13, 0.13, 0.5, G, { rz: 1.57 }, n).cyl(-0.38, 0.98, 0.04, 0.13, 0.13, 0.5, G, { rz: 1.57 }, n).ell(0.62, 1.28, 0, 0.13, 0.13, 0.13, G).ell(-0.6, 0.98, 0.08, 0.13, 0.13, 0.13, G); break;
    }
    case 'dead': { const D = 0x958575; g.cyl(0, 1, 0, 0.09, 0.22, 2.3, D, { rz: 0.08 }, far ? 5 : 9); const arm = (x: number, y: number, z: number, L: number, r: number, rz: number, rx: number) => g.cyl(x, y, z, r * 0.35, r, L, D, { rz, rx }, far ? 4 : 6); arm(0.5, 1.85, 0, 1.4, 0.08, -0.9, 0); arm(-0.4, 2.15, 0.1, 1.2, 0.07, 0.7, 0.1); arm(0.1, 2.4, -0.35, 1.1, 0.06, 0, -0.6); if (!far) { arm(0.95, 2.35, 0.1, 0.8, 0.035, -0.3, 0.3); arm(-0.8, 2.75, 0, 0.7, 0.03, 0.2, -0.2); arm(0.2, 2.9, -0.8, 0.6, 0.03, 0.4, -0.3); arm(-0.1, 2.5, 0.3, 0.8, 0.04, 0.1, 0.5); } break; }
  }
  return join(g, l);
}
const cards = (l: Cards) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(l.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(l.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(l.u, 2)); g.setIndex(l.i); return g; };
/** Crossed sprays of one painted kind of grass, a little askew so that no two sides look alike. */
export function cardGeo(cell: 'grass' | 'short' | 'seed' | 'reed', W: number, H: number, n: number): THREE.BufferGeometry {
  const l = new Cards(), c = new THREE.Color(1, 1, 1); for (let i = 0; i < n; i++) { const a = (i / n) * 3.14 + hash2(i, n, 3) * 0.4, ox = (hash2(i, n, 4) - 0.5) * 0.24, oz = (hash2(i, n, 5) - 0.5) * 0.24, q = 0.86 + hash2(i, n, 6) * 0.28; l.quad(cell, V(ox - Math.cos(a) * W * 0.5, -0.02, oz - Math.sin(a) * W * 0.5), V(Math.cos(a) * W, 0, Math.sin(a) * W), V(Math.sin(a) * 0.1, H * q, -Math.cos(a) * 0.1), V(Math.sin(a) * 0.28, 0.95, -Math.cos(a) * 0.28).normalize(), c, 0.62); } return cards(l);
}
export function flowerGeo(): THREE.BufferGeometry { const l = new Cards(), c = new THREE.Color(1, 1, 1); for (let i = 0; i < 2; i++) { const a = i * 1.57 + 0.3; l.quad('flower', V(-Math.cos(a) * 0.2, -0.02, -Math.sin(a) * 0.2), V(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4), V(0, 0.46, 0), V(0, 1, 0), c, 0.7); } return cards(l); }
/** Real blades for the ground at one's feet: each its own height, width and curve, bent along its length. */
export function bladesGeo(n = 13): THREE.BufferGeometry {
  const p: number[] = [], nn: number[] = [], c: number[] = [], u: number[] = [], ix: number[] = [], h = (i: number, j: number) => hash2(i, j, 57);
  for (let i = 0; i < n; i++) {
    const a = h(i, 1) * 6.28, r = Math.sqrt(h(i, 2)) * 0.3, H = 0.2 + h(i, 3) ** 1.4 * 0.4, W = 0.0055 + h(i, 4) * 0.0065, f = h(i, 5) * 6.28, lean = (0.12 + h(i, 6) * 0.75) * H, bx = Math.cos(a) * r, bz = Math.sin(a) * r, sx = Math.cos(f), sz = Math.sin(f), k = p.length / 3, v = 0.74 + h(i, 7) * 0.32;
    for (let j = 0; j < 4; j++) { const t = j / 3, w = W * (1 - t * t * 0.75), y = H * (t - 0.14 * t * t * (lean / H)), o = lean * t * t, nx = -sz * 0.35, nz = sx * 0.35; for (const s of j < 3 ? [-1, 1] : [0]) { p.push(bx - sz * o + sx * w * s, y - 0.01, bz + sx * o + sz * w * s); const m = Math.hypot(nx + sx * s * 0.45, 0.9, nz + sz * s * 0.45); nn.push((nx + sx * s * 0.45) / m, 0.9 / m, (nz + sz * s * 0.45) / m); c.push(v, v, v); u.push(0, t * (H / 0.6)); } if (j < 2) ix.push(k + j * 2, k + j * 2 + 1, k + j * 2 + 3, k + j * 2, k + j * 2 + 3, k + j * 2 + 2); else if (j === 2) ix.push(k + 4, k + 5, k + 6); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
/** Ground cover between `near` (where modelled blades take over) and `far`, where it has shrunk into the painted earth. */
export function grassMaterial(kind: 'blades' | 'tall' | 'short' | 'seed' | 'flower' | 'stone', near: number, far: number): THREE.MeshStandardMaterial {
  const key = 'grass:' + kind; let m = mats.get(key); if (m) { (m.userData['uGr'] as { value: THREE.Vector2 }).value.set(near, far); return m; } tex ??= atlas(); nrm ??= relief(tex.image as HTMLCanvasElement); const uGr = { value: new THREE.Vector2(near, far) }, card = kind !== 'blades' && kind !== 'stone', H = { blades: 0.6, tall: 0.66, short: 0.3, seed: 0.84, flower: 0.46, stone: 1 }[kind], soft = { blades: 0.85, tall: 0.75, short: 0.45, seed: 1, flower: 0.6, stone: 0 }[kind];
  m = litMaterial({ vertexColors: true, roughness: 0.9, side: kind === 'stone' ? THREE.FrontSide : THREE.DoubleSide, ...(card ? { map: tex, normalMap: nrm, normalScale: new THREE.Vector2(0.5, 0.5), alphaTest: 0.4 } : {}) }, key, (s) => {
    blown(s); s.uniforms['uGr'] = uGr;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTip;varying vec3 vTp;varying float vHh;uniform vec2 uGr;' + BEND).replace('#include <begin_vertex>', `#include <begin_vertex>
vTp=aTip;vHh=clamp(position.y/${H.toFixed(2)},0.,1.);
#ifdef USE_INSTANCING
{vec2 ip=instanceMatrix[3].xz;float d=distance(ip,uEye.xz),gw=1.-smoothstep(uGr.y*.7,uGr.y*.97,d);${kind === 'blades' || kind === 'flower' || kind === 'stone' ? '' : 'gw*=mix(.5,1.,smoothstep(uGr.x*.55,uGr.x*1.05+.01,d));'}transformed*=gw;
${kind === 'stone' ? '' : `float ln=length(instanceMatrix[1].xyz)*${H.toFixed(2)}*gw;transformed+=toLocal(instanceMatrix,blow(ip,vHh,ln,${soft.toFixed(2)}*(1.-.3*uWet0))+tread(ip,vHh,ln));`}}
#endif`).replace(/uWet0/g, '0.') + '';
    if (kind === 'flower') s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv+=aTip.xy*vec2(.125,.25);vNormalMapUv=vMapUv;');
    // Dark and close at the root, sunlit in the middle, dry at the tips
    const body = kind === 'flower' || kind === 'stone' ? 'diffuseColor.rgb*=mix(.55,1.,vHh);' : 'float rt=mix(.42,1.,smoothstep(0.,.42,vHh));diffuseColor.rgb*=mix(rt,1.12,smoothstep(12.,60.,length(vViewPosition)));diffuseColor.rgb=mix(diffuseColor.rgb,vTp*mix(1.,sg,.5),smoothstep(.3,.95,vHh)*.8);';
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp;varying float vHh;').replace('#include <map_fragment>', (card ? 'float sg=1.;\n#include <map_fragment>' + (kind === 'flower' ? '' : '\nsg=sampledDiffuseColor.g*1.75;diffuseColor.rgb=vec3(sg);') : 'float sg=1.;')).replace('#include <color_fragment>', `#include <color_fragment>\n${body}diffuseColor.rgb*=1.-.26*uWet;`)
      .replace('#include <normal_fragment_begin>', kind === 'stone' ? '#include <normal_fragment_begin>' : THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('normal *= faceDirection;', ''))
      .replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.+min(2.2,length(fwidth(vMapUv))*60.);\n#include <alphatest_fragment>'.replace(card ? '\0' : /^.*\n/, '')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness-uWet*.4;').replace('#include <lights_fragment_end>', kind === 'stone' ? '#include <lights_fragment_end>' : THROUGH(0.5));
  });
  m.userData['uGr'] = uGr; mats.set(key, m); return m;
}
