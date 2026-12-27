import * as THREE from 'three';
import { HORSES, WEAPONS } from '../content/items';
import { OBJECTS } from '../content/objects';
import { clamp, dist2, lerp, smooth, wrapAngle } from '../core/math';
import { SAGE, type Sim } from '../systems/Sim';
import type { Actor } from '../systems/types';
import type { World } from '../world/World';
import { Effects } from './Effects';
import { Geo, glowTexture } from './geo';
import { charMat, makeDeer, makeHorse, makeHuman, makeRabbit, poseHorse, poseHuman, type Human, type Pose, type Quad } from './models';
import { QUALITY, WorldView, type Quality } from './WorldView';

export interface CamState { yaw: number; pitch: number; aim: boolean; shake: number }
type View = { h?: Human; q?: Quad; r?: THREE.Group; phase: number; root: THREE.Object3D };
const COATS: Record<string, number> = { default: 0x6b4a35, teal: 0x3f7378, dark: 0x2c2a2e };
const HATS: Record<string, number> = { default: 0x4a3423, light: 0xcdb587 };

/** Čita stanje simulacije i crta ga. Nikad ne mijenja domensko stanje. */
export class SceneRenderer {
  readonly three: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(58, 1, 0.12, 1500);
  readonly world: WorldView;
  readonly fx: Effects;
  private sun = new THREE.DirectionalLight(0xfff0d8, 3);
  private hemi = new THREE.HemisphereLight(0xcfe0ea, 0x8a6a48, 1.2);
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private fog = new THREE.Fog(0xd9c7a2, 90, 480);
  private lights: THREE.PointLight[] = [];
  private roomLight = new THREE.PointLight(0xffc07a, 0, 16, 1.2);
  private views = new Map<string, View>();
  private player!: View; private playerLook = '';
  private horse!: View; private horseType = '';
  private objs = new Map<string, THREE.Object3D>();
  private beacon: THREE.Group; private ring: THREE.Mesh; private alertGeo: THREE.BufferGeometry;
  private camPos = new THREE.Vector3(); private camDist = 6; private fov = 58; private first = true;
  private t = 0; private q: Quality = QUALITY.medium; private stepT = 0; private smokeT = 0;
  private night = 0; private dyn = new Map<string, THREE.Object3D>();
  reduceFx = false; onStep: ((k: 'foot' | 'hoof', surf: string) => void) | undefined;
  viewScale = 1;

  constructor(canvas: HTMLCanvasElement, private w: World) {
    this.three = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.three.toneMapping = THREE.ACESFilmicToneMapping; this.three.toneMappingExposure = 1.05;
    this.three.shadowMap.type = THREE.PCFShadowMap;
    this.world = new WorldView(w); this.scene.add(this.world.group);
    this.scene.fog = this.fog; this.scene.add(this.hemi, this.sun, this.sun.target, this.roomLight);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -52; sc.right = sc.top = 52; sc.near = 1; sc.far = 240; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffb060, 0, 19, 1.4); this.lights.push(l); this.scene.add(l); }
    this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3() }, night: { value: 0 }, cloud: { value: 0 }, t: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 top,hor,sunC,sunD;uniform float night,cloud,t;varying vec3 vD;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 p){return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*8.7)*.08;}
void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.62,y),.65));
float s=max(dot(d,sunD),0.);c+=sunC*(pow(s,900.)*4.+pow(s,24.)*.3+pow(s,5.)*.14);
if(d.y>.02){vec2 p=d.xz/(d.y+.16)*1.3;float m=f(p+vec2(t*.004,0.));float a=smoothstep(.56-cloud*.32,.86-cloud*.18,m)*smoothstep(.02,.2,d.y);vec3 cc=mix(mix(vec3(1.),hor,.45)*(1.-cloud*.32),top*1.9,night*.85);cc+=sunC*pow(s,6.)*.35;c=mix(c,cc,a*(.75-night*.35));
vec2 g=floor(d.xz/(d.y+.35)*170.);float st=step(.9975,h(g))*night*(1.-a);c+=vec3(.85,.9,1.)*st*(.35+.65*h(g+3.));}
gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -1; this.scene.add(this.sky);
    this.fx = new Effects(glowTexture()); this.scene.add(this.fx.group);
    const bm = new THREE.MeshBasicMaterial({ color: 0xf0c66a, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.beacon = new THREE.Group(); const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 26, 10, 1, true), bm); cone.position.y = 13; this.beacon.add(cone); this.scene.add(this.beacon); this.beacon.visible = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 24), new THREE.MeshBasicMaterial({ color: 0xf0c66a, transparent: true, opacity: 0.85, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.scene.add(this.ring);
    const ag = new Geo(); ag.box(0, 0.2, 0, 0.08, 0.3, 0.08, 0xe0562f).box(0, -0.05, 0, 0.08, 0.08, 0.08, 0xe0562f); this.alertGeo = ag.build();
  }
  setQuality(k: 'low' | 'medium' | 'high') {
    this.q = QUALITY[k];
    this.three.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.ratio));
    const on = this.q.shadows > 0;
    if (this.three.shadowMap.enabled !== on) { this.three.shadowMap.enabled = on; this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; }); }
    this.sun.castShadow = on;
    if (on && this.sun.shadow.mapSize.x !== this.q.shadows) { this.sun.shadow.mapSize.set(this.q.shadows, this.q.shadows); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.world.setGrass(this.q.grass);
    this.fx.scale = this.q.particles;
    this.resize();
  }
  resize() { const c = this.three.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; this.three.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  /** Nova sesija: ukloni sve entitete stare sesije i oslobodi njihovu geometriju. */
  reset() {
    for (const v of this.views.values()) this.kill(v.root);
    this.views.clear();
    for (const o of this.objs.values()) this.kill(o); this.objs.clear();
    for (const o of this.dyn.values()) this.kill(o); this.dyn.clear();
    if (this.player) { this.kill(this.player.root); this.playerLook = ''; }
    if (this.horse) { this.kill(this.horse.root); this.horseType = ''; }
    this.first = true;
  }
  private kill(o: THREE.Object3D) { this.scene.remove(o); o.traverse((m) => { if ((m as THREE.Mesh).isMesh && (m as THREE.Mesh).geometry !== this.alertGeo) (m as THREE.Mesh).geometry.dispose(); }); }

  private viewFor(a: Actor): View {
    let v = this.views.get(a.id);
    if (v) return v;
    if (a.kind === 'human') { const h = makeHuman(a.look!); const al = new THREE.Mesh(this.alertGeo, charMat); al.position.y = 2.25; al.name = 'alert'; al.visible = false; h.root.add(al); v = { h, phase: Math.random() * 6, root: h.root }; }
    else if (a.kind === 'horse') { const q = makeHorse(0x8d6a48, 0x2a1c14, false); v = { q, phase: 0, root: q.root }; }
    else if (a.kind === 'deer') { const q = makeDeer(); v = { q, phase: 0, root: q.root }; }
    else { const r = makeRabbit(); v = { r, phase: 0, root: r }; }
    this.views.set(a.id, v); this.scene.add(v.root);
    return v;
  }
  private objModel(kind: string): THREE.Object3D {
    const g = new Geo();
    switch (kind) {
      case 'paper': g.box(0, 0.03, 0, 0.3, 0.02, 0.22, 0xf4ead0, { ry: 0.4 }).box(0.02, 0.045, 0, 0.05, 0.02, 0.05, 0x9a2b20, { ry: 0.4 }); break;
      case 'book': g.box(0, 0.05, 0, 0.36, 0.09, 0.28, 0x5a2a20, { ry: 0.25 }).box(0.01, 0.05, 0.01, 0.34, 0.06, 0.28, 0xeadfc0, { ry: 0.25 }); break;
      case 'crate': g.bx(0, 0, 0, 0.7, 0.42, 0.48, 0x8a5f35).bx(0, 0.17, 0, 0.74, 0.08, 0.52, 0x3a3d40).bx(0, 0.42, 0, 0.72, 0.05, 0.5, 0x6f4a28); break;
      case 'track': for (let i = 0; i < 5; i++) g.cyl((i % 2) * 0.3 - 0.15, 0.03, i * 0.42 - 0.8, 0.1, 0.1, 0.02, 0x4a3323, {}, 8); break;
      case 'lever': g.bx(0, 0, 0, 0.16, 1.1, 0.16, 0x4a3323).box(0.1, 1.1, 0, 0.5, 0.06, 0.06, 0xb0a070, { rz: 0.5 }); break;
      case 'saddle': g.ell(0, 0.24, 0, 0.26, 0.15, 0.36, 0x6a3f22).box(0, 0.38, -0.3, 0.34, 0.2, 0.06, 0x6a3f22, { rx: -0.3 }).cyl(0, 0.4, 0.26, 0.04, 0.05, 0.16, 0x3a2416); break;
      case 'cash': g.box(0, 0.09, 0, 0.38, 0.18, 0.26, 0x4a5a5c).box(0, 0.19, 0, 0.4, 0.03, 0.28, 0xb0a070); break;
      case 'herb': for (let i = 0; i < 7; i++) g.cyl(Math.sin(i) * 0.14, 0.22, Math.cos(i * 2) * 0.14, 0.012, 0.03, 0.45, 0x7f9a70, { rx: Math.sin(i) * 0.4, rz: Math.cos(i) * 0.4 }, 4).ico(Math.sin(i) * 0.2, 0.44, Math.cos(i * 2) * 0.2, 0.045, 0.06, 0.045, 0x8a7ab8); break;
      case 'spark': g.ico(0, 0, 0, 0.09, 0.14, 0.09, 0xf0c66a); break;
    }
    const m = new THREE.Mesh(g.build(), kind === 'spark' ? new THREE.MeshBasicMaterial({ color: 0xf6d27a }) : charMat); m.castShadow = kind !== 'spark';
    return m;
  }
  private objects(g: Sim, px: number, pz: number) {
    for (const o of OBJECTS) {
      if (o.model === 'none') continue;
      const vis = dist2(o.x, o.z, px, pz) < 90 && (!o.if || o.if(g));
      let m = this.objs.get(o.id);
      if (vis && !m) { m = this.objModel(o.model); this.objs.set(o.id, m); this.scene.add(m); }
      if (!m) continue;
      m.visible = vis;
      if (vis) { m.position.set(o.x, this.w.ground(o.x, o.z) + (o.y ? o.y - 0.14 : 0) + (o.model === 'spark' ? 1.35 + Math.sin(this.t * 2) * 0.08 : 0), o.z); if (o.model === 'spark') m.rotation.y = this.t * 1.5; }
    }
    SAGE.forEach(([x, z], i) => { const id = 'sage' + i, vis = dist2(x, z, px, pz) < 70 && g.cooldownReady(id); let m = this.objs.get(id); if (vis && !m) { m = this.objModel('herb'); m.position.set(x, this.w.ground(x, z), z); this.objs.set(id, m); this.scene.add(m); } if (m) m.visible = vis; });
    for (const d of g.enc.dynProps) if (!this.dyn.has(d.id)) { const b = new Geo(); b.bx(0, 0.55, 0, 1.4, 0.6, 2.6, 0x8a6644).cyl(0, 1.25, 0, 0.75, 0.75, 2.4, 0xd0b890, { rx: 1.57 }, 9); for (const a of [-0.8, 0.8]) for (const c of [-0.8, 0.8]) b.cyl(a, 0.5, c, 0.5, 0.5, 0.08, 0x553823, { rz: 1.57 }, 11); const m = new THREE.Mesh(b.build(), charMat); m.position.set(d.x, this.w.ground(d.x, d.z), d.z); m.castShadow = true; this.dyn.set(d.id, m); this.scene.add(m); }
    for (const [id, m] of this.dyn) if (!g.enc.dynProps.some((d) => d.id === id)) { this.kill(m); this.dyn.delete(id); }
    for (const [id, m] of this.world.gates) { const open = g.flag(id); m.visible = !open; }
  }

  private daylight(g: Sim, px: number, pz: number, py: number) {
    const h = g.hour(), wt = g.s.world.weather, cloud = { clear: 0.12, dusty: 0.35, overcast: 0.85, rain: 1 }[wt];
    const day = smooth(5, 7.4, h) * (1 - smooth(18.6, 20.8, h)), gold = Math.max(0, 1 - Math.abs(h - 6.6) / 1.9) + Math.max(0, 1 - Math.abs(h - 18.9) / 2);
    this.night = 1 - day;
    const a = ((h - 6) / 13.4) * Math.PI, sun = this.skyU['sunD']!.value as THREE.Vector3;
    if (day > 0.02) sun.set(Math.cos(a) * 0.95, Math.max(0.1, Math.sin(a)), 0.42).normalize(); else sun.set(-0.45, 0.72, 0.35).normalize();
    const c = (d: number, n: number, gd: number) => new THREE.Color(n).lerp(new THREE.Color(d), day).lerp(new THREE.Color(gd), clamp(gold, 0, 1) * 0.72);
    const top = c(0x4f86ad, 0x0c1730, 0x5a6f96), hor = c(0xe3d3ad, 0x25344d, 0xf0a868), grey = new THREE.Color(0x8d9290).multiplyScalar(0.25 + day * 0.75);
    top.lerp(grey, cloud * 0.62); hor.lerp(grey, Math.max(0, cloud - 0.3) * 0.75); if (wt === 'dusty') hor.lerp(new THREE.Color(0xd0a468).multiplyScalar(0.25 + 0.75 * day), 0.6);
    (this.skyU['top']!.value as THREE.Color).copy(top); (this.skyU['hor']!.value as THREE.Color).copy(hor);
    (this.skyU['sunC']!.value as THREE.Color).copy(c(0xffeecb, 0x9fb4d8, 0xffa860)).multiplyScalar(day > 0.02 ? 1 - cloud * 0.75 : 0.35);
    this.skyU['night']!.value = this.night; this.skyU['cloud']!.value = cloud; this.skyU['t']!.value = this.t;
    this.fog.color.copy(hor); const vis = { clear: 1, dusty: 0.5, overcast: 0.85, rain: 0.6 }[wt];
    this.fog.near = this.q.view * 0.22 * vis; this.fog.far = this.q.view * vis * 1.02;
    // Mjesečina je namjerno jaka: noć mora biti čitljiva bez dizanja svjetline.
    this.sun.color.copy(c(0xfff1d6, 0x9db8e8, 0xffb878)); this.sun.intensity = lerp(1.7, 2.7 * (1 - cloud * 0.55), day);
    this.hemi.color.copy(c(0xd4e2ea, 0x7088b4, 0xf0c8a0)); this.hemi.groundColor.copy(c(0xb8946a, 0x46506a, 0xb08058)); this.hemi.intensity = lerp(2.9, 2.1 + cloud * 0.5, day);
    const st = 104 / 1024;
    const sx = Math.round(px / st) * st, sz = Math.round(pz / st) * st;
    this.sun.target.position.set(sx, py, sz); this.sun.position.set(sx + sun.x * 110, py + sun.y * 110, sz + sun.z * 110);
    // Mali fiksni skup lokalnih svjetala na najbližim fenjerima i vatrama
    const src = [...this.world.fires.map((p) => ({ p, f: true })), ...(this.night > 0.15 ? this.world.lamps.map((p) => ({ p, f: false })) : [])].map((s) => ({ ...s, d: dist2(s.p.x, s.p.z, px, pz) })).filter((s) => s.d < 60).sort((x, y) => x.d - y.d);
    this.lights.forEach((l, i) => { const s = src[i]; if (!s) { l.intensity = 0; return; } l.position.copy(s.p); if (s.f) l.position.y += 0.6; l.intensity = s.f ? (12 + Math.sin(this.t * 11) * 2 + Math.sin(this.t * 17) * 1.5) * (0.35 + this.night) : 22 * this.night; });
  }

  private pose(o: Partial<Pose>): Pose { return { speed: 0, phase: 0, t: this.t, aim: 0, ride: 0, gallop: 0, down: 0, hurt: 0, talk: false, work: undefined, surrender: false, long: false, reload: 0, dodge: 0, ...o }; }
  private aimK = 0;

  render(g: Sim, alpha: number, dt: number, cs: CamState, playing: boolean, showPlayer = true) {
    this.t += dt;
    const s = g.s, p = s.player, ip = g.interp(playing ? alpha : 1), py = this.w.ground(ip.x, ip.z);
    // Igrač
    const look = p.coat + p.hat;
    if (look !== this.playerLook) { if (this.player) this.kill(this.player.root); this.playerLook = look; const h = makeHuman({ skin: 0xc98f68, coat: COATS[p.coat] ?? COATS['default']!, pants: 0x3a3f4a, hat: HATS[p.hat] ?? HATS['default']!, hair: 0x33211a, beard: true }); this.player = { h, phase: 0, root: h.root }; this.scene.add(h.root); }
    if (s.horses.active !== this.horseType) { if (this.horse) this.kill(this.horse.root); this.horseType = s.horses.active; const d = HORSES[s.horses.active], q = makeHorse(d.color, d.mane); this.horse = { q, phase: 0, root: q.root }; this.scene.add(q.root); }
    const hx = p.mounted ? ip.x : ip.hx, hz = p.mounted ? ip.z : ip.hz, hy = this.w.ground(hx, hz), hs = playing ? g.horseSpeed : 0;
    this.horse.phase += hs * dt * (hs > 8 ? 0.95 : 1.5);
    const f = 0.7, sh = Math.sin(ip.hyaw), ch = Math.cos(ip.hyaw), tilt = Math.atan2(this.w.ground(hx - sh * f, hz - ch * f) - this.w.ground(hx + sh * f, hz + ch * f), f * 2);
    this.horse.root.position.set(hx, hy, hz); this.horse.root.rotation.set(0, ip.hyaw, 0); this.horse.root.rotateX(clamp(tilt, -0.4, 0.4));
    poseHorse(this.horse.q!, hs, this.horse.phase, this.t, !p.mounted && hs < 0.2 && Math.sin(this.t * 0.21) > 0.35 ? smooth(0.35, 0.6, Math.sin(this.t * 0.21)) : 0);
    this.horse.root.visible = this.player.root.visible = showPlayer;
    const h = this.player.h!, sp = playing ? g.playerSpeed : 0, w = WEAPONS[p.activeWeaponId]!;
    this.aimK += ((cs.aim || (p.weaponDrawn && g.combat.fireCd > 0) ? 1 : 0) - this.aimK) * Math.min(1, dt * 14);
    if (p.mounted) this.player.phase = this.horse.phase; else this.player.phase += sp * dt * (sp > 4 ? 2.05 : 2.5);
    poseHuman(h, this.pose({ speed: p.mounted ? 0 : sp, phase: this.player.phase, aim: this.aimK, ride: p.mounted ? 1 : 0, gallop: clamp((sp - 6) / 6, 0, 1), down: g.downed ? 1 : 0, long: w.long, reload: g.combat.reloadLeft > 0 ? 1 : 0, dodge: g.combat.dodge / 0.42, talk: !!g.dialogue && Math.sin(this.t * 0.7) > 0.4 }));
    h.gun.visible = p.weaponDrawn && !w.long; h.long.visible = p.weaponDrawn && w.long;
    const bob = p.mounted ? this.horse.q!.body.position.y : 0;
    h.root.position.set(ip.x, py + (p.mounted ? 0.64 + bob : 0), ip.z); h.root.rotation.y = p.mounted && this.aimK < 0.3 ? ip.hyaw : ip.yaw;
    if (p.mounted) h.root.position.add(new THREE.Vector3(-sh * 0.02, 0, -ch * 0.02));
    // Koraci i prašina
    this.stepT -= dt * sp;
    if (playing && sp > 1 && this.stepT <= 0) { const wet = g.inWater, fl = this.w.col.floorAt(ip.x, ip.z) !== undefined; this.stepT = p.mounted ? (sp > 9 ? 3.1 : 2) : 1.35; this.onStep?.(p.mounted ? 'hoof' : 'foot', wet ? 'water' : fl ? 'wood' : 'dirt'); if (!fl) this.fx.dust(ip.x - sh * (p.mounted ? 0.7 : 0), py, ip.z - ch * (p.mounted ? 0.7 : 0), p.mounted ? (sp > 9 ? 6 : 3) : sp > 4 ? 2 : 1, p.mounted ? 0.42 : 0.2, wet || s.world.weather === 'rain'); }
    // Entiteti
    const seen = new Set<string>();
    for (const a of g.actors) {
      seen.add(a.id);
      const d = dist2(a.x, a.z, ip.x, ip.z);
      if (a.hidden || d > Math.min(this.q.view * 0.5, 190)) { const v = this.views.get(a.id); if (v) v.root.visible = false; continue; }
      const v = this.viewFor(a), k = d < 110 && playing ? alpha : 1, x = lerp(a.px, a.x, k), z = lerp(a.pz, a.z, k);
      v.root.visible = true;
      const mv = playing && (d < 110) ? a.moving : a.path.length && playing ? a.speed : 0;
      if (v.h) {
        v.phase += mv * dt * (mv > 3 ? 2.05 : 2.6);
        const aim = a.st === 'combat' ? 1 : 0, talk = g.dialogueWith(a.id) && Math.sin(this.t * 1.1) > -0.4;
        poseHuman(v.h, this.pose({ speed: mv, phase: v.phase, t: this.t + v.root.id, aim, down: a.st === 'defeated' ? Math.max(0.05, a.t) : 0, hurt: a.hurtT, surrender: a.st === 'surrender', talk, long: false, work: !mv && !talk && a.def && a.st === 'idle' ? (a.look?.apron || a.id === 'miriam' ? 'bar' : a.id === 'miner1' || a.id === 'miner2' || a.id === 'elsie' ? 'sweep' : undefined) : undefined }));
        v.h.gun.visible = a.hostile || (a.faction === 'law' && s.law.wantedLevel >= 2 && a.id.startsWith('law'));
        const al = v.root.getObjectByName('alert')!; al.visible = a.st === 'alert' && (a.hostile || a.faction === 'law'); al.rotation.y = this.t * 3;
      } else if (v.q) { v.phase += mv * dt * (mv > 7 ? 1 : 1.7); poseHorse(v.q, mv, v.phase, this.t + v.root.id, a.st === 'graze' && mv < 0.2 ? 0.85 : 0); v.root.rotation.z = a.st === 'defeated' ? 1.45 : 0; }
      else if (v.r) { v.phase += mv * dt * 2.4; v.r.position.y = 0; }
      v.root.position.set(x, this.w.ground(x, z) + (v.r ? Math.abs(Math.sin(v.phase)) * 0.22 * Math.min(1, mv) : 0), z); v.root.rotation.y = a.pyaw + wrapAngle(a.yaw - a.pyaw) * k;
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.kill(v.root); this.views.delete(id); }
    this.objects(g, ip.x, ip.z);
    // Trag i meta
    const tg = playing ? g.target() : undefined;
    this.ring.visible = !!tg;
    if (tg) { const q = tg.kind === 'obj' ? tg.obj : tg.actor; this.ring.position.set(q.x, this.w.ground(q.x, q.z) + 0.04, q.z); (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.t * 5) * 0.25; }
    const tr = playing ? g.quests.tracked()?.objectives.find((o) => !o.done && o.pos && !o.o.optional)?.pos : undefined, bp = tr ?? (s.waypoint ? [s.waypoint.x, s.waypoint.z] : undefined);
    this.beacon.visible = false;
    if (bp) { const d = dist2(bp[0]!, bp[1]!, ip.x, ip.z); if (d > 14 && d < 420) { this.beacon.visible = true; this.beacon.position.set(bp[0]!, this.w.terrain.height(bp[0]!, bp[1]!), bp[1]!); const m = (this.beacon.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial; m.opacity = 0.12 + smooth(9, 60, d) * 0.2; this.beacon.scale.set(1 + d / 160, 1, 1 + d / 160); } }
    // Dim i vatre
    this.smokeT -= dt;
    if (this.smokeT <= 0) { this.smokeT = 0.16; for (const f0 of this.world.fires) if (dist2(f0.x, f0.z, ip.x, ip.z) < 80) { for (let i = 0; i < 2; i++) this.fx.emit(f0.x + (Math.random() - 0.5) * 0.3, f0.y, f0.z + (Math.random() - 0.5) * 0.3, 0, 1.3 + Math.random(), 0, 0.45, 0.5, -0.5, 1, 0.42 + Math.random() * 0.2, 0.1, 0.8); if (Math.random() < 0.5) this.fx.emit(f0.x, f0.y + 0.8, f0.z, 0.25, 1.1, 0.1, 2.6, 0.4, 0.55, 0.42, 0.4, 0.38, 0.17); } if (Math.random() < 0.6) for (const c of this.world.chimneys) if (dist2(c.x, c.z, ip.x, ip.z) < 110 && Math.random() < 0.5) this.fx.emit(c.x, c.y, c.z, 0.45, 0.9, 0.1, 4, 0.55, 0.6, 0.55, 0.52, 0.5, 0.2); }
    if (s.world.weather === 'dusty' && Math.random() < dt * 14) { const an = Math.random() * 6.28, r = 6 + Math.random() * 22; this.fx.emit(ip.x + Math.sin(an) * r, py + 0.5 + Math.random() * 2, ip.z + Math.cos(an) * r, 5, 0.2, 1.2, 1.8, 1.6, 1, 0.66, 0.48, 0.29, 0.13); }
    const inside = this.w.buildingAt(ip.x, ip.z);
    this.daylight(g, ip.x, ip.z, py);
    if (inside) { this.roomLight.position.set(inside.x, this.w.terrain.height(inside.x, inside.z) + inside.h - 0.5, inside.z); this.roomLight.intensity = 9 + this.night * 14; this.roomLight.distance = Math.max(inside.w, inside.d) * 1.3; } else this.roomLight.intensity = 0;
    if (showPlayer) this.camera(g, ip.x, py, ip.z, dt, cs, inside);
    this.world.update(ip.x, ip.z, this.q.view, this.night, inside?.id, this.t);
    this.fx.update(playing ? dt : 0, this.cam.position, s.world.weather === 'rain' && !inside && !this.reduceFx, py);
    this.sky.position.copy(this.cam.position);
    this.three.render(this.scene, this.cam);
  }

  private camera(g: Sim, x: number, y: number, z: number, dt: number, cs: CamState, inside: ReturnType<World['buildingAt']>) {
    const m = g.s.player.mounted, sp = g.playerSpeed, dlg = g.dialogue && g.lastTalk && !g.lastTalk.hidden ? g.lastTalk : undefined;
    const want = cs.aim ? (m ? 3.9 : 2.5) : inside ? 4.4 : m ? 8 + clamp((sp - 6) / 7, 0, 1) * 1.6 : 5.9;
    const pitch = inside && !cs.aim ? clamp(cs.pitch, 0.3, 1.15) : cs.pitch;
    const side = cs.aim ? 0.72 : inside ? 0.2 : 0.35, py = y + (m ? 2.35 : 1.62);
    const cy = Math.cos(cs.yaw), sy = Math.sin(cs.yaw), cp = Math.cos(pitch), spc = Math.sin(pitch);
    // desno od smjera pogleda (sy,cy) je (-cy, sy)
    const tx = x - cy * side, tz = z + sy * side, dx = -sy * cp, dy = spc, dz = -cy * cp;
    let d = want * this.viewScale;
    const px = x + (tx - x) * Math.max(0, this.w.col.ray(x, py, z, tx, py, tz) - 0.1), pz = z + (tz - z) * Math.max(0, this.w.col.ray(x, py, z, tx, py, tz) - 0.1);
    const t = this.w.ray(px, py, pz, px + dx * (d + 0.35), py + dy * (d + 0.35), pz + dz * (d + 0.35));
    if (t < 1) d = Math.max(0.55, t * (d + 0.35) - 0.35);
    this.camDist = d < this.camDist ? d : lerp(this.camDist, d, Math.min(1, dt * 5));
    if (this.first) this.camDist = d;
    const c = new THREE.Vector3(px + dx * this.camDist, py + dy * this.camDist, pz + dz * this.camDist);
    c.y = Math.max(c.y, this.w.ground(c.x, c.z) + 0.35);
    this.camPos.lerp(c, this.first ? 1 : Math.min(1, dt * 26)); this.first = false;
    this.cam.position.copy(this.camPos);
    if (cs.shake > 0 && !this.reduceFx) this.cam.position.add(new THREE.Vector3((Math.random() - 0.5) * cs.shake * 0.16, (Math.random() - 0.5) * cs.shake * 0.16, 0));
    if (dlg && !m) {
      // Razgovor: pogled preko ramena prema sugovorniku
      const ax = dlg.x - x, az = dlg.z - z, l = Math.hypot(ax, az) || 1, ux = ax / l, uz = az / l, ex = x - ux * 1.25 - uz * 0.75, ez = z - uz * 1.25 + ux * 0.75, k = Math.max(0.2, this.w.col.ray(x, y + 1.75, z, ex, y + 1.8, ez) - 0.12);
      this.cam.position.set(x + (ex - x) * k, y + 1.82, z + (ez - z) * k); this.camPos.copy(this.cam.position);
      this.cam.lookAt(dlg.x, this.w.ground(dlg.x, dlg.z) + (dlg.kind === 'human' ? 1.5 : 1.4), dlg.z);
    } else this.cam.lookAt(this.cam.position.x - dx * 10, this.cam.position.y - dy * 10, this.cam.position.z - dz * 10);
    const f = dlg ? 44 : cs.aim ? 46 : 58 + clamp((sp - 7) / 6, 0, 1) * 7;
    this.fov = lerp(this.fov, f, Math.min(1, dt * 8));
    if (Math.abs(this.fov - this.cam.fov) > 0.02) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
    this.player.root.visible = this.camDist > 0.9 || !!dlg;
    // Lik koji zaklanja kadar razgovora ne crta se
    if (dlg) for (const [id, v] of this.views) { if (id === dlg.id || !v.root.visible) continue; const c = this.cam.position, q = v.root.position, ax = dlg.x - c.x, az = dlg.z - c.z, l2 = ax * ax + az * az, u = clamp(((q.x - c.x) * ax + (q.z - c.z) * az) / l2, 0, 1); if (u < 0.9 && Math.hypot(q.x - c.x - ax * u, q.z - c.z - az * u) < 0.75) v.root.visible = false; }
  }
  /** Točka u svijetu na koju pokazuje sredina zaslona. */
  aimPoint(g: Sim, range: number): [number, number, number] {
    const c = this.cam.position, d = new THREE.Vector3(); this.cam.getWorldDirection(d);
    const p = g.s.player.position, skip = Math.hypot(c.x - p.x, c.z - p.z) + 0.3, R = range + 12;
    const ax = c.x + d.x * skip, ay = c.y + d.y * skip, az = c.z + d.z * skip, bx = c.x + d.x * R, by = c.y + d.y * R, bz = c.z + d.z * R;
    let t = this.w.ray(ax, ay, az, bx, by, bz);
    for (const a of g.actors) {
      if (a.hidden || a.st === 'defeated') continue;
      const y = this.w.ground(a.x, a.z) + (a.kind === 'rabbit' ? 0.25 : 1), dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz, u = ((a.x - ax) * dx + (y - ay) * dy + (a.z - az) * dz) / l2;
      if (u <= 0 || u >= t) continue;
      if (Math.hypot(ax + dx * u - a.x, az + dz * u - a.z) < 0.5 && Math.abs(ay + dy * u - y) < 1) t = u;
    }
    return [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
  }
  menuCamera(t: number) {
    const a = t * 0.018 - 0.5; this.cam.position.set(-6 + Math.sin(a) * 16 - 46, 6.8, 40.5 + Math.sin(t * 0.03) * 2.2);
    this.cam.lookAt(24, 2.6, 38); if (this.cam.fov !== 48) { this.cam.fov = 48; this.cam.updateProjectionMatrix(); } this.fov = 48;
  }
}
