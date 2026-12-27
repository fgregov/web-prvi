import * as THREE from 'three';
import type { Look } from '../content/npcs';
import { clamp } from '../core/math';
import { Geo } from './geo';

export const charMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const part = (f: (g: Geo) => void, parent: THREE.Object3D, x: number, y: number, z: number, shadow = true): THREE.Group => {
  const g = new Geo(); f(g);
  const p = new THREE.Group(); p.position.set(x, y, z);
  if (!g.empty) { const m = new THREE.Mesh(g.build(), charMat); m.castShadow = shadow; p.add(m); }
  parent.add(p);
  return p;
};
const dk = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();

export interface Human { root: THREE.Group; body: THREE.Group; head: THREE.Group; ua: THREE.Group[]; fa: THREE.Group[]; th: THREE.Group[]; sh: THREE.Group[]; gun: THREE.Group; long: THREE.Group; skirt: boolean }
export function makeHuman(l: Look): Human {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const vest = dk(l.coat, 0.62), shirt = 0xd8ccb0, boot = 0x2c211a;
  const torso = part((g) => {
    g.cyl(0, 1.19, 0, 0.235, 0.19, 0.52, l.coat, { ry: 0.39 }, 8);
    g.box(0, 1.24, 0.135, 0.15, 0.36, 0.09, shirt);
    g.box(-0.105, 1.22, 0.15, 0.1, 0.42, 0.09, vest, { rz: 0.09 }).box(0.105, 1.22, 0.15, 0.1, 0.42, 0.09, vest, { rz: -0.09 });
    g.ell(-0.2, 1.4, 0, 0.12, 0.1, 0.12, l.coat).ell(0.2, 1.4, 0, 0.12, 0.1, 0.12, l.coat);
    g.cyl(0, 0.93, 0, 0.2, 0.2, 0.09, 0x3a271a, {}, 8).box(0, 0.93, 0.2, 0.07, 0.06, 0.02, 0xd7b06d);
    if (l.skirt) g.cyl(0, 0.52, 0, 0.2, 0.36, 0.82, l.pants, {}, 9).cyl(0, 0.14, 0, 0.365, 0.38, 0.07, dk(l.pants, 0.7), {}, 9);
    else g.cyl(0, 0.8, -0.015, 0.215, 0.27, 0.3, l.coat, { ry: 0.39 }, 8);
    if (l.apron) g.box(0, 0.86, 0.225, 0.3, 0.62, 0.03, 0xd9cfb6, { rx: l.skirt ? -0.12 : -0.03 }).box(0, 1.26, 0.2, 0.22, 0.26, 0.03, 0xd9cfb6);
    if (!l.skirt) g.box(-0.235, 0.82, 0.02, 0.07, 0.24, 0.12, 0x4a3020, { rx: 0.12 });
    if (l.badge) g.cyl(-0.11, 1.33, 0.2, 0.045, 0.045, 0.02, 0xe2bd62, { rx: Math.PI / 2 }, 5);
    g.cyl(0, 1.475, 0, 0.1, 0.13, 0.07, l.skirt ? shirt : 0x9a3b2c, {}, 8);
  }, body, 0, 0, 0);
  void torso;
  const head = part((g) => {
    g.cyl(0, 0.02, 0, 0.065, 0.075, 0.12, l.skin);
    g.ell(0, 0.16, 0.005, 0.115, 0.145, 0.125, l.skin, {}, 9).box(0, 0.145, 0.13, 0.032, 0.05, 0.04, dk(l.skin, 0.92)).box(0, 0.085, 0.112, 0.06, 0.013, 0.02, dk(l.skin, 0.6));
    g.box(-0.045, 0.18, 0.117, 0.024, 0.02, 0.02, 0x1c1512).box(0.045, 0.18, 0.117, 0.024, 0.02, 0.02, 0x1c1512).box(-0.045, 0.207, 0.117, 0.045, 0.012, 0.02, l.hair).box(0.045, 0.207, 0.117, 0.045, 0.012, 0.02, l.hair);
    g.ell(0, 0.2, -0.028, 0.125, 0.125, 0.12, l.hair, {}, 8);
    if (l.skirt) g.ell(0, 0.24, -0.13, 0.075, 0.075, 0.075, l.hair);
    if (l.beard) g.ell(0, 0.07, 0.052, 0.088, 0.075, 0.08, l.hair).box(0, 0.107, 0.122, 0.1, 0.022, 0.035, dk(l.hair, 0.85));
    if (l.hat !== undefined) { g.cyl(0, 0.262, 0, 0.245, 0.235, 0.025, l.hat, {}, 12).cyl(0, 0.345, 0, 0.108, 0.135, 0.16, l.hat, {}, 9).cyl(0, 0.288, 0, 0.139, 0.139, 0.035, dk(l.hat, 0.5), {}, 9); g.box(-0.232, 0.28, 0, 0.035, 0.03, 0.28, l.hat, { rz: -0.6 }).box(0.232, 0.28, 0, 0.035, 0.03, 0.28, l.hat, { rz: 0.6 }); }
  }, body, 0, 1.5, 0);
  const ua: THREE.Group[] = [], fa: THREE.Group[] = [], th: THREE.Group[] = [], sh: THREE.Group[] = [];
  for (const s of [1, -1]) { // indeks 1 je desna strana (lik gleda prema +Z, desno je −X)
    const u = part((g) => g.cyl(0, -0.14, 0, 0.068, 0.056, 0.31, l.coat, {}, 7), body, s * 0.265, 1.41, 0);
    fa.push(part((g) => { g.cyl(0, -0.12, 0, 0.055, 0.045, 0.26, l.coat, {}, 7).cyl(0, -0.235, 0, 0.052, 0.052, 0.04, vest, {}, 7).ell(0, -0.285, 0.005, 0.042, 0.055, 0.045, l.skin); }, u, 0, -0.29, 0)); ua.push(u);
    const t = part((g) => g.cyl(0, -0.2, 0, 0.095, 0.074, 0.44, l.pants, {}, 7), body, s * 0.105, 0.9, 0);
    sh.push(part((g) => g.cyl(0, -0.1, 0, 0.074, 0.066, 0.24, l.pants, {}, 7).cyl(0, -0.3, 0, 0.075, 0.062, 0.25, boot, {}, 7).box(0, -0.42, 0.045, 0.1, 0.075, 0.25, boot), t, 0, -0.42, 0)); th.push(t);
  }
  const gun = part((g) => g.box(0, 0, 0.09, 0.028, 0.035, 0.26, 0x4a4d52).box(0, 0.002, 0.02, 0.05, 0.05, 0.075, 0x33363a).box(0, -0.06, -0.035, 0.032, 0.11, 0.045, 0x7a4a28, { rx: 0.35 }), fa[1]!, 0, -0.31, 0.02);
  const long = part((g) => g.box(0, 0.01, 0.4, 0.03, 0.035, 0.72, 0x4a4d52).box(0, -0.02, 0.2, 0.042, 0.045, 0.34, 0x7a4a28).box(0, -0.05, -0.2, 0.045, 0.1, 0.34, 0x7a4a28, { rx: 0.18 }), fa[1]!, 0, -0.31, 0.02);
  gun.rotation.x = long.rotation.x = Math.PI / 2; gun.visible = long.visible = false;
  root.scale.setScalar(l.scale ?? 1);
  return { root, body, head, ua, fa, th, sh, gun, long, skirt: !!l.skirt };
}
export interface Pose { speed: number; phase: number; t: number; aim: number; ride: number; gallop: number; down: number; hurt: number; talk: boolean; work?: 'bar' | 'sweep' | undefined; surrender: boolean; long: boolean; reload: number; dodge: number }
export function poseHuman(h: Human, p: Pose) {
  const s = Math.sin(p.phase), run = clamp((p.speed - 3) / 2.5, 0, 1), amp = clamp(p.speed / 3.2, 0, 1) * (0.55 + run * 0.4), br = Math.sin(p.t * 1.7) * 0.012;
  const { body, ua, fa, th, sh, head } = h;
  body.position.set(0, Math.abs(Math.cos(p.phase)) * 0.045 * amp - (amp ? 0.02 : 0), 0); body.rotation.set(0.05 * amp + run * 0.13 + br * 0.3, 0, 0);
  head.rotation.set(-run * 0.1 + br, Math.sin(p.t * 0.6) * 0.12 * (1 - amp), 0);
  for (let i = 0; i < 2; i++) {
    const k = i ? 1 : -1, w = s * k;
    th[i]!.rotation.set(-w * amp, 0, 0); sh[i]!.rotation.set(Math.max(0, Math.sin(p.phase * 1 + (i ? 0 : Math.PI) + 2.2)) * amp * 1.25, 0, 0);
    ua[i]!.rotation.set(w * amp * 0.75 + br, 0, k * (0.09 + run * 0.06)); fa[i]!.rotation.set(-0.18 - run * 0.95 * amp, 0, 0);
  }
  if (h.skirt) for (const t of th) t.rotation.x *= 0.45;
  if (p.work === 'bar') { ua[1]!.rotation.set(-0.85, 0, -0.25 + Math.sin(p.t * 3) * 0.2); fa[1]!.rotation.x = -0.75; ua[0]!.rotation.set(-0.7, 0, 0.1); fa[0]!.rotation.x = -0.9; }
  if (p.work === 'sweep') { const q = Math.sin(p.t * 2.2) * 0.3; ua[1]!.rotation.set(-0.7 + q, 0, -0.3); ua[0]!.rotation.set(-0.7 + q, 0, 0.3); fa[1]!.rotation.x = fa[0]!.rotation.x = -0.6; body.rotation.x = 0.16 + q * 0.2; }
  if (p.talk) { ua[1]!.rotation.set(-0.5 + Math.sin(p.t * 2.6) * 0.22, 0, 0.12); fa[1]!.rotation.x = -1 + Math.sin(p.t * 3.1) * 0.25; }
  if (p.ride) {
    body.position.y += Math.abs(Math.sin(p.phase)) * 0.06 * p.gallop; body.rotation.x = 0.06 + p.gallop * 0.24;
    for (let i = 0; i < 2; i++) { const k = i ? 1 : -1; th[i]!.rotation.set(-1.15, 0, k * 0.52); sh[i]!.rotation.set(1.2, 0, -k * 0.2); ua[i]!.rotation.set(-0.75, 0, k * 0.1); fa[i]!.rotation.set(-0.7, 0, -k * 0.2); }
  }
  if (p.aim > 0) {
    ua[1]!.rotation.set(-1.5 * p.aim, -0.08, 0.02); fa[1]!.rotation.x = -0.07;
    if (p.long) { ua[0]!.rotation.set(-1.32 * p.aim, 0.62, 0); fa[0]!.rotation.x = -0.35; ua[1]!.rotation.set(-1.1 * p.aim, -0.1, 0.3); fa[1]!.rotation.x = -0.45; }
  }
  if (p.reload > 0) { ua[1]!.rotation.set(-0.8, 0, -0.2); fa[1]!.rotation.x = -1; ua[0]!.rotation.set(-0.8, 0, 0.25); fa[0]!.rotation.x = -1.1 + Math.sin(p.t * 14) * 0.18; head.rotation.x = 0.3; }
  if (p.surrender) for (let i = 0; i < 2; i++) { ua[i]!.rotation.set(-0.3, 0, (i ? 1 : -1) * 2.35); fa[i]!.rotation.set(0, 0, (i ? 1 : -1) * 0.5); }
  if (p.hurt > 0) { body.rotation.x -= p.hurt * 0.9; head.rotation.x -= p.hurt * 0.5; }
  if (p.dodge > 0) { body.rotation.x += Math.sin(p.dodge * Math.PI) * 0.75; body.position.y -= Math.sin(p.dodge * Math.PI) * 0.35; }
  if (p.down > 0) { const d = Math.min(1, p.down * 2.2); body.rotation.x = -1.5 * d; body.position.y = 0.16 * d; body.position.z = 0.4 * d; for (const u of ua) u.rotation.z *= 1 + d * 6; }
  for (const u of ua) { u.rotation.y *= -1; u.rotation.z *= -1; } // poze su zapisane za zrcalnu stranu
}

export interface Quad { root: THREE.Group; body: THREE.Group; neck: THREE.Group; tail: THREE.Group; up: THREE.Group[]; lo: THREE.Group[]; saddle?: THREE.Object3D; k: number }
export function makeHorse(color: number, mane: number, saddle = true): Quad {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const low = dk(color, 0.72);
  part((g) => {
    g.ell(0, 1.22, -0.02, 0.3, 0.33, 0.62, color, {}, 10).ell(0, 1.27, -0.52, 0.31, 0.34, 0.36, color, {}, 9).ell(0, 1.24, 0.5, 0.27, 0.33, 0.32, color, {}, 9);
    g.ell(0, 1.06, 0, 0.24, 0.22, 0.5, low, {}, 8);
  }, body, 0, 0, 0);
  const neck = part((g) => {
    g.cyl(0, 0.28, 0.16, 0.13, 0.23, 0.78, color, { rx: 0.62 }, 8);
    g.ell(0, 0.62, 0.42, 0.12, 0.15, 0.2, color, {}, 8).cyl(0, 0.5, 0.63, 0.075, 0.11, 0.42, color, { rx: 1.95 }, 7).ell(0, 0.43, 0.8, 0.078, 0.075, 0.085, dk(color, 0.55));
    g.cyl(-0.065, 0.79, 0.36, 0.005, 0.038, 0.13, color, { rz: 0.15 }, 5).cyl(0.065, 0.79, 0.36, 0.005, 0.038, 0.13, color, { rz: -0.15 }, 5);
    g.box(-0.108, 0.64, 0.5, 0.02, 0.035, 0.04, 0x14100d).box(0.108, 0.64, 0.5, 0.02, 0.035, 0.04, 0x14100d);
    for (let i = 0; i < 6; i++) g.box(0, 0.12 + i * 0.12, -0.03 + i * 0.066, 0.05, 0.2, 0.13, mane, { rx: 0.62, j: (i % 2) * 0.03 });
    g.box(0, 0.75, 0.47, 0.06, 0.07, 0.12, mane);
    if (saddle) { g.box(0, 0.5, 0.64, 0.235, 0.035, 0.05, 0x3a2416, { rx: 0.3 }).box(-0.112, 0.57, 0.52, 0.016, 0.03, 0.3, 0x3a2416, { rx: 0.6 }).box(0.112, 0.57, 0.52, 0.016, 0.03, 0.3, 0x3a2416, { rx: 0.6 }); for (const s of [-1, 1]) g.box(s * 0.15, 0.3, 0.33, 0.014, 0.02, 0.78, 0x3a2416, { rx: 0.52, ry: s * 0.1 }); }
  }, body, 0, 1.33, 0.52);
  const tail = part((g) => g.cyl(0, -0.3, -0.03, 0.055, 0.09, 0.62, mane, { rx: 0.1 }, 6).cyl(0, -0.64, 0, 0.09, 0.02, 0.22, mane, {}, 6), body, 0, 1.4, -0.85);
  const up: THREE.Group[] = [], lo: THREE.Group[] = [];
  for (const [x, z] of [[-0.17, 0.5], [0.17, 0.5], [-0.18, -0.58], [0.18, -0.58]] as const) {
    const u = part((g) => g.cyl(0, -0.24, 0, z < 0 ? 0.13 : 0.105, 0.065, 0.56, color, {}, 7), body, x, 1.12, z);
    lo.push(part((g) => g.cyl(0, -0.24, 0, 0.056, 0.045, 0.5, low, {}, 6).cyl(0, -0.51, 0.01, 0.058, 0.078, 0.11, 0x231a14, {}, 7), u, 0, -0.52, 0)); up.push(u);
  }
  let sd: THREE.Object3D | undefined;
  if (saddle) sd = part((g) => {
    g.box(0, 1.5, 0, 0.5, 0.05, 0.62, 0x8c3f2c).box(-0.27, 1.34, 0, 0.05, 0.34, 0.58, 0x8c3f2c, { rz: -0.25 }).box(0.27, 1.34, 0, 0.05, 0.34, 0.58, 0x8c3f2c, { rz: 0.25 });
    g.ell(0, 1.55, 0, 0.19, 0.08, 0.28, 0x4a2c1a).box(0, 1.64, -0.23, 0.28, 0.14, 0.05, 0x4a2c1a, { rx: -0.3 }).cyl(0, 1.65, 0.22, 0.03, 0.04, 0.13, 0x3a2416);
    g.cyl(0, 1.56, -0.4, 0.09, 0.09, 0.5, 0x5c8d92, { rz: Math.PI / 2 }, 8);
    for (const s of [-1, 1]) g.box(s * 0.33, 1.12, 0.05, 0.02, 0.4, 0.05, 0x3a2416).box(s * 0.34, 0.92, 0.06, 0.05, 0.05, 0.14, 0x55585c).box(s * 0.31, 1.27, -0.36, 0.1, 0.26, 0.26, 0x6a4226);
  }, body, 0, 0, 0);
  return { root, body, neck, tail, up, lo, ...(sd ? { saddle: sd } : {}), k: 1 };
}
export function poseHorse(h: Quad, speed: number, phase: number, t: number, graze = 0) {
  const a = clamp(speed / 6, 0, 1), g = clamp((speed - 8) / 3, 0, 1);
  // hod/kas: dijagonalni parovi; galop: prednje i stražnje noge
  const off = [0, Math.PI, Math.PI, 0], offG = [0, 0.6, 2.7, 3.3];
  for (let i = 0; i < 4; i++) {
    const p = phase + off[i]! * (1 - g) + offG[i]! * g;
    h.up[i]!.rotation.x = -Math.sin(p) * a * (0.42 + g * 0.34);
    h.lo[i]!.rotation.x = Math.max(0, Math.sin(p + 2.1)) * a * (0.75 + g * 0.5);
  }
  h.body.position.y = Math.abs(Math.sin(phase)) * 0.05 * a + Math.sin(phase) * 0.07 * g;
  h.body.rotation.x = Math.sin(phase + 0.8) * 0.055 * g;
  h.neck.rotation.x = graze * 1.35 + g * 0.28 + Math.sin(phase * (g > 0.5 ? 1 : 2)) * 0.05 * a + Math.sin(t * 0.7) * 0.04 * (1 - a);
  h.neck.rotation.y = Math.sin(t * 0.43) * 0.13 * (1 - a) * (1 - graze);
  h.tail.rotation.set(0.12 + a * 0.3 + g * 0.55, 0, Math.sin(t * 1.9) * 0.16);
}
export function makeDeer(): Quad {
  const h = makeHorse(0x9a6b42, 0x7a5232, false);
  part((g) => { for (const s of [-1, 1]) g.cyl(s * 0.12, 0.98, 0.34, 0.012, 0.022, 0.42, 0xd8c8a0, { rz: -s * 0.45 }, 5).cyl(s * 0.24, 1.18, 0.4, 0.008, 0.014, 0.24, 0xd8c8a0, { rx: 0.6 }, 5).cyl(s * 0.17, 1.06, 0.42, 0.008, 0.014, 0.2, 0xd8c8a0, { rx: 0.9 }, 5); }, h.neck, 0, 0, 0);
  h.tail.scale.set(0.8, 0.3, 0.8); h.root.scale.set(0.62, 0.74, 0.66); h.k = 0.7;
  return h;
}
export function makeRabbit(): THREE.Group {
  const r = new THREE.Group(), c = 0xa08a6a;
  part((g) => g.ell(0, 0.16, -0.03, 0.09, 0.11, 0.16, c).ell(0, 0.26, 0.13, 0.06, 0.065, 0.08, c).box(-0.03, 0.37, 0.1, 0.022, 0.15, 0.03, c).box(0.03, 0.37, 0.1, 0.022, 0.15, 0.03, c).ell(0, 0.17, -0.19, 0.04, 0.04, 0.04, 0xf0e8d8), r, 0, 0, 0);
  return r;
}
