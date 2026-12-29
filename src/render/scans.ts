import * as THREE from 'three';
import { fileBytes, light, litMaterial } from './material';
import { photos } from './photos';
import type { Geo } from './geo';

/** Scanned objects: a small mesh each and one photographed colour and relief picture per material (see tools/props.py). */
export interface Scan { id: string; size: [w: number, h: number, d: number]; pos: Float32Array; nor: Int8Array; uv: Uint16Array; mt: Uint8Array; idx: Uint16Array; /** The same surface with a third of the triangles, for the lowest level. */ lite: Uint16Array }
const all = new Map<string, Scan>(); let layers = 0, plain = false;
const tex = { uPc: { value: null as THREE.Texture | null }, uPn: { value: null as THREE.Texture | null } };
export const scanOf = (id: string) => all.get(id);
export async function loadScans(size: 256 | 512 | 1024): Promise<void> {
  plain = size === 256;
  if (!all.size) {
    const b = await fileBytes('props/props.bin'), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { layers: number; items: { id: string; n: number; t: number; size: [number, number, number]; e: number; p: number; q: number; u: number; m: number; i: number; l: number; lt: number }[] }, o = 4 + n; layers = h.layers;
    for (const k of h.items) { const p = new Int16Array(b, o + k.p, k.n * 3); all.set(k.id, { id: k.id, size: k.size, pos: Float32Array.from(p, (v) => (v / 32767) * k.e), nor: new Int8Array(b, o + k.q, k.n * 3), uv: new Uint16Array(b, o + k.u, k.n * 2), mt: new Uint8Array(b, o + k.m, k.n * 2), idx: new Uint16Array(b, o + k.i, k.t * 3), lite: new Uint16Array(b, o + k.l, k.lt * 3) }); }
  }
  const name = (k: string, i: number) => `props/${k}${String(i).padStart(2, '0')}.webp`, L = (k: string) => Array.from({ length: layers }, (_, i) => [k === 'p' ? { url: name('p', i), over: { url: name('q', i), channel: 2 as const } } : { url: name('q', i) }]);
  const [c, r] = await Promise.all([photos({ name: 'props', size, repeat: true, layers: L('p') }), photos({ name: 'props relief', size, normal: true, repeat: true, layers: L('q') })]);
  tex.uPc.value?.dispose(); tex.uPn.value?.dispose(); tex.uPc.value = c; tex.uPn.value = r;
}
export interface Put { rx?: number; ry?: number; rz?: number; /** Size it is brought to; one number keeps the proportions. */ s?: number | [w: number, h: number, d: number]; /** Fit a height and keep the proportions. */ h?: number; tint?: number }
const M = new THREE.Matrix4(), T = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
/** Scanned things standing in one house or one piece of street, drawn together. */
export class Pile {
  private p: number[] = []; private n: number[] = []; private u: number[] = []; private m: number[] = []; private c: number[] = []; private i: number[] = [];
  add(root: THREE.Matrix4, id: string, x: number, y: number, z: number, o: Put = {}): boolean {
    const k = all.get(id); if (!k) return false; const s = o.h ? o.h / k.size[1] : o.s ?? 1, S = typeof s === 'number' ? V.set(s, s, s) : V.set(s[0] / k.size[0], s[1] / k.size[1], s[2] / k.size[2]);
    M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), S).premultiply(root); T.copy(M); N.getNormalMatrix(T); C.set(o.tint ?? 0xffffff); const at = this.p.length / 3, n = k.pos.length / 3;
    const idx = plain ? k.lite : k.idx, to = new Int32Array(n).fill(-1); let c = at;
    for (const i of idx) { if (to[i]! >= 0) continue; to[i] = c++; V.fromArray(k.pos, i * 3).applyMatrix4(T); this.p.push(V.x, V.y, V.z); V.set(k.nor[i * 3]! / 127, k.nor[i * 3 + 1]! / 127, k.nor[i * 3 + 2]! / 127).applyMatrix3(N).normalize(); this.n.push(V.x * 127, V.y * 127, V.z * 127, 0); this.u.push(k.uv[i * 2]!, k.uv[i * 2 + 1]!); this.m.push(k.mt[i * 2]!, k.mt[i * 2 + 1]!); this.c.push(C.r * 255, C.g * 255, C.b * 255, 255); }
    for (const v of idx) this.i.push(to[v]!); return true;
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aPu', new THREE.BufferAttribute(new Uint16Array(this.u), 2)); g.setAttribute('aPm', new THREE.BufferAttribute(new Uint8Array(this.m), 2)); g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material()); m.castShadow = m.receiveShadow = true; return m;
  }
}
/** Adds a scanned object to whatever is being built; false when it is not there, and the caller falls back to its own model. */
export function scan(g: Geo, id: string, x: number, y: number, z: number, o?: Put): boolean { return !g.far && all.has(id) && (g.pile ??= new Pile()).add(g.root, id, x, y, z, o); }
let mat: THREE.Material | undefined;
function material() {
  return (mat ??= litMaterial({ vertexColors: true, roughness: 1, metalness: 1 }, 'scan', (s) => {
    Object.assign(s.uniforms, tex, { uBump: light.uBump });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPu,aPm;varying vec2 vPu,vPm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPu=aPu/4095.;vPm=vec2(aPm.x,aPm.y/255.);');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform mediump sampler2DArray uPc,uPn;uniform float uBump;varying vec2 vPu,vPm;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 pk=vec3(vPu,floor(vPm.x+.5));vec4 pf=texture(uPc,pk);diffuseColor.rgb*=pf.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(pf.a,.3,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=smoothstep(.35,.65,vPm.y);')
      .replace('#include <normal_fragment_maps>', `if(uBump>0.){vec2 rn=texture(uPn,pk).rg*2.-1.;vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 t0=dFdx(vPu),t1=dFdy(vPu);vec3 p1=cross(q1,normal),p0=cross(normal,q0),Tt=p1*t0.x+p0*t1.x,Bt=p1*t0.y+p0*t1.y;float dm=max(dot(Tt,Tt),dot(Bt,Bt));if(dm>0.)normal=normalize(normal*sqrt(max(0.,1.-dot(rn,rn)))+(Tt*rn.x-Bt*rn.y)*inversesqrt(dm));}`);
  }));
}
