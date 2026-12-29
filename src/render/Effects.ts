import * as THREE from 'three';
import { air } from './air';

const N = 420;
/** Jedan pool čestica i tragova; ništa se ne alocira po sličici. */
export class Effects {
  readonly group = new THREE.Group();
  private pos = new Float32Array(N * 3); private col = new Float32Array(N * 4); private size = new Float32Array(N);
  private vel = new Float32Array(N * 3); private life = new Float32Array(N); private max = new Float32Array(N); private grow = new Float32Array(N); private al = new Float32Array(N);
  private i = 0;
  private geo = new THREE.BufferGeometry();
  private tracers: { m: THREE.Mesh; t: number }[] = [];
  private flash = new THREE.PointLight(0xffc070, 0, 14, 1.6); private flashT = 0;
  private rain: THREE.LineSegments; private rainOff = new Float32Array(500 * 3);
  scale = 1;
  constructor(tex: THREE.Texture) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('acol', new THREE.BufferAttribute(this.col, 4)); this.geo.setAttribute('asize', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, uSunG: air.uSunG, uAmb: air.uAmb }, transparent: true, depthWrite: false, vertexShader: 'attribute vec4 acol;attribute float asize;varying vec4 vC;void main(){vC=acol;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(asize*420./max(.5,-p.z),260.);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform sampler2D map;uniform vec3 uSunG,uAmb;varying vec4 vC;void main(){float a=texture2D(map,gl_PointCoord).a*vC.a;if(a<.01)discard;gl_FragColor=vec4(vC.r>.95?vC.rgb*vC.rgb*7.:vC.rgb*vC.rgb*(uSunG*.16+uAmb*.32)+vC.rgb*.004,a);}' });
    const p = new THREE.Points(this.geo, m); p.frustumCulled = false; this.group.add(p);
    const tg = new THREE.BoxGeometry(0.02, 0.02, 1); tg.translate(0, 0, 0.5);
    for (let k = 0; k < 8; k++) { const t = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.8, depthWrite: false })); t.visible = false; this.group.add(t); this.tracers.push({ m: t, t: 0 }); }
    this.group.add(this.flash);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(500 * 6), 3));
    for (let k = 0; k < 1500; k++) this.rainOff[k] = Math.random();
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xa8bcc4, transparent: true, opacity: 0.4 })); this.rain.frustumCulled = false; this.rain.visible = false; this.group.add(this.rain);
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, r: number, g: number, b: number, a: number) {
    if (this.scale < 1 && Math.random() > this.scale) return;
    const i = (this.i = (this.i + 1) % N);
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.life[i] = this.max[i] = life; this.size[i] = size; this.grow[i] = grow; this.col.set([r, g, b, a], i * 4); this.al[i] = a;
  }
  dust(x: number, y: number, z: number, n: number, s = 0.35, wet = false) { for (let k = 0; k < n; k++) this.emit(x + (Math.random() - 0.5) * 0.6, y + 0.12, z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.9, 0.35 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9, 0.7 + Math.random() * 0.5, s, wet ? 0.3 : 1.1, wet ? 0.55 : 0.5, wet ? 0.68 : 0.36, wet ? 0.7 : 0.21, wet ? 0.5 : 0.28); }
  shot(f: [number, number, number], t: [number, number, number], hit: string, soft: boolean) {
    const dx = t[0] - f[0], dy = t[1] - f[1], dz = t[2] - f[2], l = Math.hypot(dx, dy, dz) || 1, ux = dx / l, uy = dy / l, uz = dz / l;
    const tr = this.tracers.reduce((a, b) => (a.t < b.t ? a : b));
    tr.m.position.set(f[0] + ux * 0.7, f[1], f[2] + uz * 0.7); tr.m.lookAt(t[0], t[1], t[2]); tr.m.scale.set(1, 1, Math.max(0.1, l - 0.7)); tr.m.visible = true; tr.t = 0.07;
    const k = soft ? 0.35 : 1;
    this.emit(f[0] + ux * 0.75, f[1] + uy * 0.75, f[2] + uz * 0.75, 0, 0, 0, 0.07, 0.55 * k, 2, 1, 0.75, 0.35, 0.95 * k);
    for (let i = 0; i < 4; i++) this.emit(f[0] + ux * 0.8, f[1] + uy * 0.8, f[2] + uz * 0.8, ux * 1.5 + Math.random() - 0.5, 0.5 + Math.random() * 0.4, uz * 1.5 + Math.random() - 0.5, 0.8, 0.2, 0.8, 0.6, 0.57, 0.52, 0.3);
    if (!soft) { this.flash.position.set(f[0] + ux, f[1] + 0.2, f[2] + uz); this.flashT = 0.06; }
    if (hit === 'wall') for (let i = 0; i < 6; i++) this.emit(t[0] - ux * 0.1, t[1], t[2] - uz * 0.1, -ux * 1.4 + (Math.random() - 0.5) * 1.8, 0.6 + Math.random() * 1.3, -uz * 1.4 + (Math.random() - 0.5) * 1.8, 0.55, 0.14, 0.7, 0.62, 0.48, 0.32, 0.55);
    if (hit === 'actor') for (let i = 0; i < 5; i++) this.emit(t[0], t[1], t[2], (Math.random() - 0.5) * 2, Math.random() * 1.4, (Math.random() - 0.5) * 2, 0.4, 0.13, 0.8, 0.93, 0.87, 0.7, 0.6);
  }
  update(dt: number, cam: THREE.Vector3, rain: boolean, ground: number) {
    for (let i = 0; i < N; i++) {
      if (this.life[i]! <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i]! -= dt; const k = i * 3;
      this.pos[k]! += this.vel[k]! * dt; this.pos[k + 1]! += this.vel[k + 1]! * dt; this.pos[k + 2]! += this.vel[k + 2]! * dt;
      this.vel[k]! *= 1 - dt * 1.5; this.vel[k + 2]! *= 1 - dt * 1.5; this.size[i]! += this.grow[i]! * dt;
      this.col[i * 4 + 3] = this.al[i]! * Math.max(0, this.life[i]! / this.max[i]!);
    }
    for (const a of ['position', 'acol', 'asize']) this.geo.getAttribute(a).needsUpdate = true;
    for (const t of this.tracers) if (t.t > 0) { t.t -= dt; if (t.t <= 0) t.m.visible = false; }
    this.flashT = Math.max(0, this.flashT - dt); this.flash.intensity = this.flashT > 0 ? 30 : 0;
    this.rain.visible = rain;
    if (rain) {
      const p = this.rain.geometry.getAttribute('position') as THREE.BufferAttribute, a = p.array as Float32Array, o = this.rainOff, t = performance.now() / 1000;
      for (let i = 0; i < 500; i++) { const x = cam.x + (o[i * 3]! - 0.5) * 34, z = cam.z + (o[i * 3 + 2]! - 0.5) * 34, y = ground + 16 - ((o[i * 3 + 1]! * 18 + t * 17) % 18); a.set([x, y, z, x + 0.06, y + 0.55, z], i * 6); }
      p.needsUpdate = true;
    }
  }
}
