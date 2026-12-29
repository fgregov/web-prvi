import * as THREE from 'three';
import { HORSES, WEAPONS } from '../content/items';
import { OBJECTS } from '../content/objects';
import { clamp, dist2, lerp, smooth, wrapAngle } from '../core/math';
import { SAGE, gaitFor, type Gait, type Sim } from '../systems/Sim';
import type { Actor } from '../systems/types';
import type { World } from '../world/World';
import { Effects } from './Effects';
import { Parlour } from './parlour';
import type { Playing } from './keys';
import { Saloon, type Spot } from './saloon';
import { furnOf, BUILDINGS, L } from '../world/layout';
import { Geo, MAT, blobTexture, glowTexture } from './geo';
import { BEATS, STRIDE, charMat, makeCart, makeCow, makeDeer, horseDetail, makeHen, makeHorse, makeRabbit, makeSheep, poseHorse, type HorseLook, type Quad } from './models';
import { detail, hold, load, makeHuman, poseHuman, strideOf, toolFor, type Human, type Mouth, type Pose } from './human';
import { QUALITY, WorldView, tuned, type Quality, type QualityName } from './WorldView';
import { plainGraphics, type Graphics } from '../app/Settings';
import { ceiling, openRoof } from './interior';
import { loadFlora } from './flora';
import { loadScans } from './scans';
import { light, loadSurfaces, veg } from './material';
import { B, loadPeople } from './people';
import { forget, probe } from './photos';
import { Air, air, skyMaterial } from './air';
import { haze, Post, screen } from './post';
import { WORLD } from '../world/worldDefinition';
import { loadAnimals } from './animals';

const ZERO = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export interface CamState { yaw: number; pitch: number; aim: boolean; shake: number }
type View = { was?: THREE.Vector3; /** Wants to sit where there is no chair. */ stand?: boolean; h?: Human; q?: Quad; r?: THREE.Group; cart?: ReturnType<typeof makeCart>; phase: number; stride: number; root: THREE.Object3D; x: number; z: number; yaw: number; seat: boolean; act: string; spot?: Spot | undefined; tuck: number };
const view = (root: THREE.Object3D, o: Partial<View> = {}): View => ({ root, phase: Math.random(), stride: 0, x: 1e9, z: 0, yaw: 0, seat: false, act: '', tuck: 0, ...o });
export type Surface = 'dirt' | 'grass' | 'dust' | 'stone' | 'wood' | 'water';
export interface StepEvent { kind: 'foot' | 'hoof'; surf: Surface; x: number; z: number; own: boolean; power: number; gait?: Gait }
/** Everything a person can sit on, taken from the same furniture and props that build the world. */
const SEATS: [number, number][] = [];
const HORSE_LOOK: Record<string, Pick<HorseLook, 'pattern' | 'blanket'>> = { cinder: { pattern: 'socks', blanket: 0x8c3f2c }, dustrunner: { pattern: 'solid', blanket: 0x3f6a70 }, ironhoof: { pattern: 'dapple', blanket: 0x6a3a5a } };
const damp = (r: number, dt: number) => 1 - Math.exp(-r * dt);
const COATS: Record<string, number> = { default: 0x6b4a35, teal: 0x3f7378, dark: 0x2c2a2e };
const HATS: Record<string, number> = { default: 0x2f2b28, light: 0xcdb587 };

/** Čita stanje simulacije i crta ga. Nikad ne mijenja domensko stanje. */
const ELIAS = { id: 'elias', act: 'sit' as const };
/** Scanned objects need sharp pictures only when somebody stands right in front of them. */
const scanSize = (k: QualityName, tex: number): 256 | 512 | 1024 => (tex < 1024 ? 256 : k === 'high' ? 512 : 1024);
export class SceneRenderer {
  readonly three: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(58, 1, 0.12, 5200);
  readonly world: WorldView;
  readonly fx: Effects;
  private hemi = new THREE.HemisphereLight(0xcfe0ea, 0x8a6a48, 1.2);
  private sky: THREE.Mesh; private readonly air: Air; readonly post: Post; private readonly after = new THREE.Scene();
  /** Nested shadow maps of the one sun: the first also carries its colour. */ private suns = [0, 1, 2].map(() => new THREE.DirectionalLight(0xffffff, 0)); private csm: { x: number; y: number; z: number; sx: number; sy: number }[] = [];
  private fog = new THREE.Fog(0xd9c7a2, 90, 480);
  private lights: THREE.PointLight[] = [];
  private env: THREE.WebGLRenderTarget | undefined; private envKey = ''; private pmrem: THREE.PMREMGenerator | undefined;
  private views = new Map<string, View>();
  /** People drawn in the last frame, by model tier; for the developer view and measurements. */
  crowd() { const l = [...this.views.values()].filter((v) => v.h && v.root.visible); return { near: l.filter((v) => v.h!.near.visible).length, far: l.filter((v) => !v.h!.near.visible).length }; }
  private player!: View; private playerLook = '';
  private horse!: View; private horseType = '';
  private objs = new Map<string, THREE.Object3D>();
  private beacon: THREE.Group; private ring: THREE.Mesh; private alertGeo: THREE.BufferGeometry;
  private camPos = new THREE.Vector3(); private camDist = 6; private fov = 58; private first = true;
  private t = 0; private q: Quality = QUALITY.medium; private smokeT = 0;
  private night = 0; private dyn = new Map<string, THREE.Object3D>();
  reduceFx = false; reducedMotion = false; shakeScale = 1; onStep: ((e: StepEvent) => void) | undefined;
  private blobs: THREE.InstancedMesh; private nb = 0; private bm = new THREE.Matrix4(); private bq = new THREE.Quaternion(); private frame = 0;
  private eye = new THREE.Vector3(1e9, 0, 0); private rideK = 0; private footY = 1e9; private turn = 0; private lastYaw = 0;
  /** Chosen by the player: metres behind the shoulder, and the vertical angle of view on foot. */
  camSet = { dist: 2.7, fov: 55 }; /** Lines to render at, 0 for those of the screen. */ lines = 0; private sharpness = 1;

  constructor(canvas: HTMLCanvasElement, private w: World) {
    this.three = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.three.info.autoReset = false; this.air = new Air(this.three); this.post = new Post(this.three);
    this.three.shadowMap.type = THREE.PCFShadowMap;
    this.world = new WorldView(w); this.scene.add(this.world.group); this.parlour = new Parlour(this.scene, w); this.saloon = new Saloon(w);
    if (!SEATS.length) { for (const b of BUILDINGS) if (b.enter) for (const f of furnOf(b)) if (['chair', 'stool', 'pianostool'].includes(f.k)) SEATS.push(L(b, f.x, f.z)); for (const q of w.props) if (q.k === 'bench' || q.k === 'log') SEATS.push([q.x, q.z]); }
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    this.blobs = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x17100a, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 260); this.blobs.frustumCulled = false; this.blobs.renderOrder = 2; this.scene.add(this.blobs);
    this.scene.fog = this.fog; this.scene.add(this.hemi);
    for (const l of this.suns) this.scene.add(l, l.target); this.after.add(this.world.after);
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffd9b0, 0, 19, 1.5); this.lights.push(l); this.scene.add(l); }
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4900, 48, 24), skyMaterial());
    this.sky.frustumCulled = false; this.sky.renderOrder = -1; this.scene.add(this.sky);
    this.fx = new Effects(glowTexture()); this.after.add(this.fx.group);
    const bm = new THREE.MeshBasicMaterial({ color: 0xf0c66a, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.beacon = new THREE.Group(); const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 26, 10, 1, true), bm); cone.position.y = 13; this.beacon.add(cone); this.scene.add(this.beacon); this.beacon.visible = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 24), new THREE.MeshBasicMaterial({ color: 0xf0c66a, transparent: true, opacity: 0.85, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.scene.add(this.ring);
    const ag = new Geo(); ag.box(0, 0.2, 0, 0.08, 0.3, 0.08, 0xe0562f).box(0, -0.05, 0, 0.08, 0.08, 0.08, 0xe0562f); this.alertGeo = ag.build();
  }
  private surf = 0; private skin = 0;
  /** Fetches the local textures; awaited once while the game starts. */
  private scanned: 256 | 512 | 1024 = 512;
  async load(k: QualityName, g: Graphics = plainGraphics()) { probe(this.three); const q = tuned(k, g); this.scanned = scanSize(k, q.tex); this.surf = q.tex; this.skin = q.people; await Promise.all([loadSurfaces(q.tex), loadFlora((q.tex * 4) as 1024 | 2048 | 4096), loadScans(scanSize(k, q.tex)), loadPeople(q.people), loadAnimals(q.people)]); this.world.woods.bake(this.three); }
  /** After the graphics driver has thrown everything away: textures whose pixels were not kept in memory are read again. */
  restore(): Promise<void> { forget(); this.air.restore(); this.post.reset(true); this.envKey = ''; this.pmrem = undefined; for (const l of this.suns) l.shadow.needsUpdate = true; return Promise.all([loadSurfaces(this.q.tex), loadFlora((this.q.tex * 4) as 1024 | 2048 | 4096), loadScans(this.scanned), loadPeople(this.q.people), loadAnimals(this.q.people)]).then(() => this.world.woods.bake(this.three)); }
  setQuality(k: QualityName, g: Graphics = plainGraphics()) {
    this.q = tuned(k, g); this.world.setQuality(this.q);
    this.maxRatio = QUALITY[k].ratio; this.sharpness = g.scale;
    const on = this.q.shadows > 0, n = this.suns.filter((l) => l.castShadow).length;
    this.suns.forEach((l, i) => {
      const w = this.q.csm[i], c = l.shadow.camera; l.castShadow = on && w !== undefined; l.visible = i === 0 || l.castShadow; l.shadow.autoUpdate = false; if (w === undefined) return;
      const size = i === 2 ? Math.min(2048, this.q.shadows) : this.q.shadows, px = (2 * w) / size; c.left = c.bottom = -w; c.right = c.top = w; c.near = 1; c.far = 620; c.updateProjectionMatrix(); l.shadow.bias = -(0.012 + px * 1.1) / 619; l.shadow.normalBias = 0.012 + px * 1.1; l.shadow.radius = Math.max(1.1, (0.028 + px * 0.6) / px);
      if (l.shadow.mapSize.x !== size) { l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null; } this.csm[i] = { x: 1e9, y: 0, z: 0, sx: 9, sy: 9 };
    });
    if (this.three.shadowMap.enabled !== on || n !== this.suns.filter((l) => l.castShadow).length) { this.three.shadowMap.enabled = on; this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; }); }
    (this.blobs.material as THREE.MeshBasicMaterial).opacity = on ? (this.q.look.ao ? 0.16 : 0.34) : 0.6; screen.uTaps.value = this.q.taps; this.air.quality(...this.q.sky);
    light.uSunIn.value = on ? 1 : 0; light.uBump.value = this.q.bump; this.envKey = '';
    if (this.surf && this.surf !== this.q.tex) { this.surf = this.q.tex; void loadSurfaces(this.q.tex); void loadFlora((this.q.tex * 4) as 1024 | 2048 | 4096); }
    { const z = scanSize(k, this.q.tex); if (this.scanned !== z) { if (this.surf) void loadScans(z); this.scanned = z; } }
    if (this.skin && this.skin !== this.q.people) { this.skin = this.q.people; void loadPeople(this.q.people); void loadAnimals(this.q.people); }
    this.fx.scale = this.q.particles;
    this.resize();
  }
  private readonly db = new THREE.Vector2(); private maxRatio = 1;
  resize() { const c = this.three.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; this.three.setPixelRatio((this.lines ? this.lines / Math.max(1, h) : Math.min(window.devicePixelRatio || 1, this.maxRatio)) * this.sharpness); this.three.setSize(w, h, false); this.three.getDrawingBufferSize(this.db); this.post.setup(this.q.look, this.db.x, this.db.y); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  /** Nova sesija: ukloni sve entitete stare sesije i oslobodi njihovu geometriju. */
  reset() {
    for (const v of this.views.values()) this.kill(v.root);
    this.views.clear();
    for (const o of this.objs.values()) this.kill(o); this.objs.clear();
    for (const o of this.dyn.values()) this.kill(o); this.dyn.clear();
    if (this.player) { this.kill(this.player.root); this.playerLook = ''; }
    if (this.horse) { this.kill(this.horse.root); this.horseType = ''; }
    this.first = true; this.eye.x = 1e9; this.footY = 1e9;
  }
  private kill(o: THREE.Object3D) { this.scene.remove(o); o.traverse((m) => { const x = m as THREE.SkinnedMesh; if (x.isMesh && x.geometry !== this.alertGeo && !x.geometry.userData['shared']) x.geometry.dispose(); if (x.isSkinnedMesh) { x.skeleton.dispose(); for (const q of Array.isArray(x.material) ? x.material : [x.material]) if (q.name === 'person') q.dispose(); } }); }

  private viewFor(a: Actor): View {
    let v = this.views.get(a.id);
    if (v) return v;
    const n = [...a.id].reduce((q, c) => (q * 31 + c.charCodeAt(0)) % 9973, 7), coats = [0x6b4a30, 0x3a2a20, 0x9a7048, 0x7d7a74, 0xb58a58], hl = (): HorseLook => ({ color: coats[n % 5]!, mane: n % 3 ? 0x1f1712 : 0xcdb98f, saddle: a.ride === 'horse', harness: a.ride === 'cart', pattern: (['solid', 'socks', 'dapple', 'paint'] as const)[n % 4]!, blanket: [0x4a6a6c, 0x7a3a2c, 0x8a7a3a][n % 3]! });
    if (a.kind === 'human') {
      const h = makeHuman(a.look!), al = new THREE.Mesh(this.alertGeo, charMat); al.position.y = 2.25; al.name = 'alert'; al.visible = false; h.root.add(al);
      if (!a.ride) v = view(h.root, { h });
      else { const root = new THREE.Group(), q = makeHorse(hl()); root.add(h.root, q.root); v = view(root, { h, q }); if (a.ride === 'cart') { v.cart = makeCart(); root.add(v.cart.root); q.root.position.z = 3; } }
    } else if (a.kind === 'horse') { const q = makeHorse({ ...hl(), saddle: false, harness: false }); v = view(q.root, { q }); }
    else if (a.kind === 'deer') { const q = makeDeer(); v = view(q.root, { q }); }
    else if (a.kind === 'cow') { const q = makeCow(n); v = view(q.root, { q }); }
    else if (a.kind === 'sheep') { const q = makeSheep(); v = view(q.root, { q }); }
    else { const r = a.kind === 'hen' ? makeHen(n) : makeRabbit(); v = view(r, { r }); }
    this.views.set(a.id, v); this.scene.add(v.root);
    return v;
  }
  private objModel(kind: string): THREE.Object3D {
    if (kind === 'calf') { const q = makeCow(5); q.root.scale.setScalar(0.62); return q.root; }
    const g = new Geo(); g.mat = kind === 'crate' ? MAT.plank : MAT.plain;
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

  /** Everybody who walks through grass parts it; it takes a few seconds to stand up again. */
  private tread(dt: number, g: Sim, px: number, pz: number) {
    const m = this.world.meadow.press, p = g.s.player; if (!p.mounted) m.stamp(px, pz, 0.42, 0.9, Math.sin(p.yaw), Math.cos(p.yaw)); const h = this.horse.root.position; if (this.horse.root.visible && dist2(h.x, h.z, px, pz) < 20) for (const o of [0.7, 0, -0.7]) m.stamp(h.x + Math.sin(this.horse.root.rotation.y) * o, h.z + Math.cos(this.horse.root.rotation.y) * o, 0.6, 1, Math.sin(this.horse.root.rotation.y) * 0.6, Math.cos(this.horse.root.rotation.y) * 0.6);
    for (const a of g.actors) { if (a.hidden || dist2(a.x, a.z, px, pz) > 19) continue; const v = this.views.get(a.id); if (v) m.stamp(v.x, v.z, a.kind === 'human' ? 0.4 : 0.62, 0.85, Math.sin(a.yaw) * 0.6, Math.cos(a.yaw) * 0.6); }
    m.update(dt, px, pz);
  }
  private cloudK = 0.4; private dustK = 1.3; private lastH = -9; private readonly mid = new THREE.Vector2(1e9, 0); private readonly earth = new THREE.Color(0.36, 0.28, 0.2);
  /** Nested maps: the nearest is drawn every frame, the others in turn or when the player or the sun has moved. */
  private shadows(px: number, pz: number, py: number, sun: THREE.Vector3, jump: boolean) {
    if (!this.q.shadows) return; const f = this.cam.getWorldDirection(this.tv);
    this.q.csm.forEach((w, i) => {
      const l = this.suns[i]!, s = this.csm[i]!, a = i ? 0.45 : 0.62, x = px + f.x * w * a, z = pz + f.z * w * a, st = (2 * w) / l.shadow.mapSize.x, far = Math.hypot(x - s.x, z - s.z) > w * (i ? 0.16 : 0.001) || Math.hypot(sun.x - s.sx, sun.y - s.sy) > 0.004, turn = i === 0 || (i === 1 ? this.frame % 3 === 1 : this.frame % 16 === 2 && Math.hypot(x - s.x, z - s.z) + Math.abs(sun.x - s.sx) * 400 > 4);
      if (!jump && !turn && !far) return; if (!jump && far && !turn && i === 2 && this.frame % 4 !== 2) return;
      s.x = x; s.z = z; s.sx = sun.x; s.sy = sun.y; const d = this.sd.copy(sun); if (d.y < 0.075) { d.y = 0.075; d.normalize(); }
      // The middle is moved in whole texels of the map, seen from the sun, so that edges do not crawl
      const q = this.sm.lookAt(d, ZERO, UP), c = this.sc.set(x, py, z).applyMatrix4(this.si.copy(q).invert()); c.x = Math.round(c.x / st) * st; c.y = Math.round(c.y / st) * st; c.applyMatrix4(q); l.target.position.copy(c); l.position.copy(c).addScaledVector(d, 310); l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true;
    });
    const P = this.post.s; P.uS0.value = this.suns[0]!.shadow.map?.depthTexture ?? null; P.uS1.value = (this.suns[1]!.shadow.map ?? this.suns[0]!.shadow.map)?.depthTexture ?? null; P.uHas.value = P.uS0.value && P.uS1.value ? 1 : 0;
  }
  private readonly sd = new THREE.Vector3(); private readonly sc = new THREE.Vector3(); private readonly sm = new THREE.Matrix4(); private readonly si = new THREE.Matrix4();
  private daylight(g: Sim, px: number, pz: number, py: number, dt: number, inside?: string) {
    const h = g.hour(), wt = g.s.world.weather, want = { clear: 0.43, dusty: 0.46, overcast: 0.86, rain: 1 }[wt], jump = Math.abs(h - this.lastH) > 0.12 || Math.hypot(px - this.mid.x, pz - this.mid.y) > 60; this.mid.set(px, pz); this.lastH = h;
    this.cloudK = jump ? want : this.cloudK + (want - this.cloudK) * Math.min(1, dt * 0.08); this.dustK = jump ? (wt === 'dusty' ? 5.5 : 1.35) : this.dustK + ((wt === 'dusty' ? 5.5 : 1.35) - this.dustK) * Math.min(1, dt * 0.1);
    this.air.set(h, g.s.world.dayIndex, this.cloudK, this.dustK, dt); this.air.ambient(this.cloudK); this.three.info.reset(); this.air.render(jump); const A = air.uSunD.value, up = A.y > -0.03, sun = up ? A : air.uMoonD.value, c = this.air;
    this.night = air.uNight.value; const K = this.suns[0]!; K.color.copy(up ? c.sunC : c.moonC); K.intensity = 1;
    // Without a map of reflections the sky's light comes from two colours; with it, only a breath of light from the ground is left
    const env = this.q.env; this.hemi.color.copy(c.up); this.hemi.groundColor.copy(K.color).multiplyScalar(Math.max(0, sun.y) * 0.3).add(c.up).multiply(this.earth).multiplyScalar(env ? 0.25 : 1); if (env) this.hemi.color.multiplyScalar(0.0); this.hemi.intensity = 1;
    this.fog.color.copy(c.rim); const vis = { clear: 1, dusty: 0.42, overcast: 0.8, rain: 0.5 }[wt], far = this.q.horizon * vis; this.fog.near = far * 0.05; this.fog.far = far; haze.uHaze.value.set(1.75 / far, wt === 'clear' ? 1.7 : 1.35, 0.006, py);
    const P = this.post.s, dawn = smooth(4.6, 6.2, h) * (1 - smooth(7.4, 9.4, h)); P.uSunD.value.copy(sun); P.uSunC.value.copy(K.color).multiplyScalar(up ? 1 : 0.7); P.uDens.value = { clear: 0.0016, dusty: 0.011, overcast: 0.002, rain: 0.003 }[wt]; P.uIn.value = 0.0045; P.uMist.value = dawn * 5 + (wt === 'rain' ? 3 : 0); P.uMistY.value = WORLD.waterY;
    light.uDay.value.copy(c.rim).multiplyScalar(1.5).add(new THREE.Color(K.color.r, K.color.g * 0.86, K.color.b * 0.7).multiplyScalar(0.05 * Math.max(0, sun.y)));
    this.shadows(px, pz, py, sun, jump);
    // A small fixed set of local lights serves the nearest fires, street lamps and, first of all, the lamps of the room the player is in
    const src: { p: THREE.Vector3; k: number; f?: boolean; d: number }[] = [];
    const add = (l: readonly THREE.Vector3[], k: number, f = false, near = 0) => { for (const p of l) { const d = dist2(p.x, p.z, px, pz); if (d < 60) src.push({ p, k, f, d: d - near }); } };
    add(this.world.fires, 0, true);
    for (const [id, l] of this.world.roomLamps) if (id === inside) add(l, lerp(3, 8.5, this.night) * Math.min(1, 2.6 / Math.max(1, l.length) + 0.25), false, 40); else if (this.night > 0.15) add(l, 4 * this.night, false, -6);
    if (this.night > 0.15) add(this.world.lamps, 15 * this.night);
    src.sort((x, y) => x.d - y.d);
    this.lights.forEach((l, i) => { const s = i < this.q.lights ? src[i] : undefined; if (!s) { l.intensity = 0; return; } l.position.copy(s.p); l.position.y += s.f ? 0.6 : -0.05; l.intensity = s.f ? (8 + Math.sin(this.t * 11) * 1.4 + Math.sin(this.t * 17)) * (0.35 + this.night) : s.k * (1 + Math.sin(this.t * 7 + i * 2) * 0.02); });
    this.lights.forEach((l, i) => { this.post.s.uL.value[i]!.set(l.position.x, l.position.y, l.position.z, l.intensity > 0 ? 0.012 * (1 - this.roomK * 0.86) : 0); this.post.s.uLC.value[i]!.copy(l.color).multiplyScalar(l.intensity); });
    light.uWet.value += ((wt === 'rain' ? 1 : 0) - light.uWet.value) * 0.01;
    this.reflect();
  }
  /** The sky, seen from the ground, is what metal, water and wet earth reflect. Refreshed only when it has visibly changed. */
  private reflect() {
    if (!this.q.env) { this.scene.environment = null; return; }
    const c = this.air.rim, m = Math.max(c.r, c.g, c.b, 0.02), key = [Math.log2(m) * 5, (c.r / m) * 9, (c.b / m) * 9, this.cloudK * 5, Math.floor(this.t / 40)].map((v) => Math.round(v)).join(); if (key === this.envKey) return; this.envKey = key;
    const sc = new THREE.Scene(), mt = this.sky.material as THREE.ShaderMaterial, sky = new THREE.Mesh(this.sky.geometry, mt), lit = this.suns[0]!.color.clone().multiplyScalar(Math.max(0, air.uSunD.value.y > -0.03 ? air.uSunD.value.y : air.uMoonD.value.y) * 0.8).add(this.air.up).multiply(this.earth).multiplyScalar(0.3183), gr = new THREE.Mesh(new THREE.CircleGeometry(3000, 24), new THREE.MeshBasicMaterial({ color: lit })); gr.rotation.x = -Math.PI / 2; gr.position.y = -14; sc.add(sky, gr); mt.uniforms['uDisc']!.value = 0;
    this.pmrem ??= new THREE.PMREMGenerator(this.three); const next = this.pmrem.fromScene(sc, 0, 0.5, 6000); mt.uniforms['uDisc']!.value = 1;
    this.env?.dispose(); this.env = next; this.scene.environment = next.texture; this.scene.environmentIntensity = 1; gr.geometry.dispose(); gr.material.dispose();
  }

  /** The piano that is being played, set by the application. */
  music: Playing | undefined; private parlour: Parlour; private saloon: Saloon; private chair: Spot | undefined; private sunk = 0;
  /** Mouth of a person: 0…1 while they are heard, -1 when they are silent. Set by the application. */
  /** Shape of a person's mouth right now, or nothing while they are silent. */
  mouth: (id: string) => Mouth | undefined = () => undefined;
  private readonly heightAt = (x: number, z: number) => this.w.ground(x, z);
  private pose(o: Partial<Pose>): Pose { return { speed: 0, phase: 0, t: this.t, aim: 0, ride: false, gait: 0, down: 0, hurt: 0, talk: false, seat: false, carry: false, surrender: false, long: false, reload: 0, dodge: 0, turn: 0, tired: false, ...o }; }
  surfaceAt(x: number, z: number): Surface {
    const w = this.w, T = w.terrain;
    if (w.waterDepth(x, z) > 0.05) return 'water';
    if (w.col.floorAt(x, z) !== undefined) return 'wood';
    const b = w.buildingAt(x, z); if (b) return b.kind === 'mine' ? 'stone' : 'wood';
    if (T.roadAt(x, z) < 4) return 'dirt';
    if (T.slope(x, z) > 0.45 || T.riverAt(x, z) < 17) return 'stone';
    return x > 180 || w.poiAt(x, z) ? 'dust' : 'grass';
  }
  private blob(x: number, y: number, z: number, w: number, l: number, yaw: number) { if (this.nb >= 160) return; this.bq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); this.bm.compose(new THREE.Vector3(x, y + 0.03, z), this.bq, new THREE.Vector3(w, 1, l)); this.blobs.setMatrixAt(this.nb++, this.bm); }
  /** Emits a footfall whenever the animation phase passes one, so sound and dust always match the visible foot. */
  private feet(v: View, x: number, z: number, speed: number, dt: number, own: boolean, y: number) {
    const before = v.phase; v.phase += (speed * dt) / (strideOf(speed / (v.h?.k ?? 1), v.h?.style.stride ?? 1) * (v.h?.k ?? 1));
    if (speed > 0.6 && Math.floor(before * 2 - 0.5) !== Math.floor(v.phase * 2 - 0.5)) { const surf = this.surfaceAt(x, z); this.onStep?.({ kind: 'foot', surf, x, z, own, power: clamp(speed / 6, 0.25, 1) }); if (own && surf !== 'wood') this.fx.dust(x, y, z, speed > 4 ? 2 : 1, 0.2, surf === 'water' || this.wet); }
  }
  private wet = false;
  private hooves(before: number, after: number, gait: Gait, x: number, z: number, yaw: number, y: number, own: boolean, power: number) {
    if (gait === 'idle') return;
    const f0 = Math.floor(before), a = before - f0, b = after - f0, seen: number[] = [];
    BEATS[gait].forEach((t, i) => { if (seen.includes(t)) return; if ((t >= a && t < b) || (t + 1 >= a && t + 1 < b)) { seen.push(t); const fz = i < 2 ? 0.5 : -0.65, hx = x + Math.sin(yaw) * fz, hz = z + Math.cos(yaw) * fz, surf = this.surfaceAt(hx, hz); this.onStep?.({ kind: 'hoof', surf, x: hx, z: hz, own, power, gait }); if (surf !== 'wood' && dist2(x, z, this.eye.x, this.eye.z) < 60) this.fx.dust(hx, y, hz, gait === 'sprint' ? 4 : gait === 'gallop' ? 3 : gait === 'canter' ? 2 : 1, gait === 'walk' ? 0.18 : 0.4, surf === 'water' || this.wet); } });
  }
  private aimK = 0; private downT = 0; /** 1 inside a closed room, 0 outdoors, in between at the door. */
  roomK = 0; private talkY = 0; private paceK = 0; private sideK = 0.46; private lean = 0; private lastSp = 0;
  /** Where somebody's eyes are, for whoever looks at them. */
  private faceOf(id: string, x: number, z: number): [number, number, number] { const h = id === 'elias' ? this.player?.h : this.views.get(id)?.h; if (h && h.near1) { h.bones[B.head]!.getWorldPosition(this.tv); return [this.tv.x, this.tv.y + 0.13 * h.k, this.tv.z]; } return [x, this.w.ground(x, z) + 1.62, z]; }
  private tv = new THREE.Vector3(); private sv = new THREE.Vector3();
  /** Strength of the wind where the player is, 0…1; it moves cloth, manes and grass alike. */
  gust = 0.3; private windT = 0;
  /** The wind follows the weather, swells and drops, and slowly turns. Everything that moves in it reads the same numbers. */
  private blow(dt: number, wt: 'clear' | 'dusty' | 'overcast' | 'rain') { const want = { clear: 0.3, dusty: 1, overcast: 0.52, rain: 0.78 }[wt] * (0.78 + 0.22 * Math.sin(this.t * 0.13) + 0.14 * Math.sin(this.t * 0.37 + 2)); this.gust += (want - this.gust) * Math.min(1, dt * 0.35); this.windT += dt * (3.5 + this.gust * 9); const a = 0.6 + Math.sin(this.t * 0.011) * 0.5; veg.uWind.value.set(Math.cos(a), Math.sin(a), this.gust, this.windT); }
  /** A horse left alone looks at whoever is close to it now and then. */
  private glance(o: THREE.Object3D, x: number, z: number) { const d = dist2(o.position.x, o.position.z, x, z); if (d > 6 || Math.sin(this.t * 0.31 + o.id) < 0.1) return 0; const a = wrapAngle(Math.atan2(x - o.position.x, z - o.position.z) - o.rotation.y); return Math.abs(a) > 2.2 ? 0 : clamp(a, -0.9, 0.9); }
  /** Where the root of a rider stands for a seat in the saddle, following the back of the horse in its stride and on slopes. */
  private saddle(q: Quad, k: number) { q.root.updateMatrix(); this.sv.set(0, 1.7 + q.body.position.y - q.by, -0.06).applyMatrix4(q.root.matrix); this.sv.y -= 0.895 * k; }
  /** Reins in the hands and feet in the stirrups. `n` hands are on the reins: both, the left one, or none. */
  private tack(q: Quad, h: Human, n: number): Partial<Pose> {
    const dy = q.body.position.y - q.by, inv = h.root.matrix.compose(h.root.position, h.root.quaternion, h.root.scale).clone().invert(), at = (x: number, y: number, z: number): [number, number, number] => { const v = this.tv.set(x, y + dy, z).applyMatrix4(q.root.matrix).applyMatrix4(inv); return [v.x, v.y, v.z]; }, r = q.more!.rein, nod = q.neck.rotation.x * 0.12;
    r.position.set(0, (n ? 1.75 : 1.64) - q.by, n ? 0.11 + nod : 0.2); const g = (e: number) => ({ p: at(e * 0.06, 1.89, 0.24 + nod), f: [-e * 0.25, -0.25, 1] as const, n: [-e, -0.15, 0] as const, hand: 'reins' as const, el: [e * 0.5, -0.8, -0.35] as const });
    return { feet: [at(0.3, 0.92, 0.12), at(-0.3, 0.92, 0.12)], ...(n > 0 ? { gL: g(1) } : {}), ...(n > 1 ? { gR: g(-1) } : {}) };
  }
  /** The right hand goes out to whatever was used: down to the ground for a herb, up to a door to knock, and comes back. */
  private touching(g: Sim, h: Human, x: number, z: number, yaw: number): Partial<Pose> {
    const t = g.touch; if (!t || g.s.player.mounted || g.seat) return {}; const u = (g.time - t.t) / 0.95; if (u < 0 || u >= 1) return {}; const w = smooth(0, 0.38, u) * (1 - smooth(0.62, 1, u)), dx = t.x - x, dz = t.z - z, S = Math.sin(yaw), C = Math.cos(yaw), low = clamp((0.95 - t.h) / 0.65, 0, 1);
    const lx = clamp(dx * C - dz * S, -0.45, 0.2), lz = clamp(dx * S + dz * C - 0.16, 0.26, 0.52 + low * 0.12), knock = t.h > 1.25, y = Math.max(t.h, 0.42) + (knock ? Math.sin(u * 40) * 0.012 : 0);
    return { gR: { p: [lerp(-0.2, lx, 0.8) / h.k, y / h.k, (lz + (knock ? Math.max(0, Math.sin(u * 40)) * 0.05 : 0)) / h.k], f: knock ? [0.15, 0.75, 0.6] : [0.1, -0.25 - low * 0.7, 1 - low * 0.5], n: knock ? [0, -0.5, 0.85] : [0.25, -0.9, -0.2 - low * 0.2], hand: knock ? 'fist' : u < 0.42 ? 'open' : 'grip', w, el: [-0.6, -0.7, -0.4] }, add: { cx: w * (0.1 + low * 0.78), nx: w * low * 0.2, cy: w * 0.16 } };
  }
  /** People notice whoever walks past: some look up for a moment, some look away. */
  private attention(a: Actor, v: View, d: number, px: number, pz: number, snub: boolean): [number, number, number] | undefined { if (snub) { const w = Math.atan2(px - v.x, pz - v.z) + 1.9; return [v.x + Math.sin(w) * 3, this.w.ground(v.x, v.z) + 1.3, v.z + Math.cos(w) * 3]; } if (d > 7 || a.st === 'combat') return undefined; const n = Math.sin(this.t * 0.37 + v.root.id * 1.7) + Math.sin(this.t * 0.83 + v.root.id); return n > (d < 3 ? -0.2 : 0.7) ? this.faceOf('elias', px, pz) : undefined; }
  /** Brightness at which a mark on the ground reads the same by day and by night. */
  private glare() { return 0.12 + 0.24 * air.uAmb.value.g + 0.12 * air.uSunG.value.g * (1 - this.roomK); }
  private readonly mv = new THREE.Vector3(); private readonly lastB = new THREE.Vector3(); private readonly lastE = new THREE.Vector3(1e9, 0, 0);
  render(g: Sim, alpha: number, dt: number, cs: CamState, playing: boolean, showPlayer = true, follow = showPlayer) {
    this.t += dt;
    const s = g.s, p = s.player, ip = g.interp(playing ? alpha : 1), py = this.w.ground(ip.x, ip.z);
    // Player and horse
    this.frame++; this.nb = 0; this.wet = s.world.weather === 'rain';
    const look = p.coat + p.hat;
    if (look !== this.playerLook) { if (this.player) this.kill(this.player.root); this.playerLook = look; const h = makeHuman({ skin: 0xc98f68, coat: COATS[p.coat] ?? COATS['default']!, pants: 0x3a3f4a, hat: HATS[p.hat] ?? HATS['default']!, hair: 0x33211a, beard: true, hero: true, ...(p.coat === 'default' ? {} : { heroCoat: COATS[p.coat]! }) }); this.player = view(h.root, { h }); this.scene.add(h.root); }
    if (s.horses.active !== this.horseType) { if (this.horse) this.kill(this.horse.root); this.horseType = s.horses.active; const d = HORSES[s.horses.active], q = makeHorse({ color: d.color, mane: d.mane, saddle: true, ...HORSE_LOOK[d.id] }); this.horse = view(q.root, { q, phase: 0 }); this.scene.add(q.root); }
    const hx = p.mounted ? ip.x : ip.hx, hz = p.mounted ? ip.z : ip.hz, hy = this.w.ground(hx, hz), hs = playing ? g.horseSpeed : 0, hq = this.horse.q!;
    const f = 0.7, sh = Math.sin(ip.hyaw), ch = Math.cos(ip.hyaw), tilt = Math.atan2(this.w.ground(hx - sh * f, hz - ch * f) - this.w.ground(hx + sh * f, hz + ch * f), f * 2);
    this.horse.stride = lerp(this.horse.stride, clamp(tilt, -0.42, 0.42), damp(9, dt));
    this.horse.root.position.set(hx, hy, hz); this.horse.root.rotation.set(0, ip.hyaw, 0); this.horse.root.rotateX(this.horse.stride);
    const hp = this.horse.phase; this.horse.phase = g.gaitPhase;
    if (playing && g.gaitPhase >= hp && g.gaitPhase - hp < 0.6) this.hooves(hp, g.gaitPhase, g.gait, hx, hz, ip.hyaw, hy, true, clamp(hs / 11, 0.25, 1));
    poseHorse(hq, { speed: hs, phase: g.gaitPhase, gait: hs < 0.15 ? 'idle' : g.gait, ground: this.heightAt, look: !p.mounted && hs < 0.2 ? this.glance(this.horse.root, ip.x, ip.z) : p.mounted ? clamp(this.turn, -1, 1) * 0.22 : 0, wind: this.gust, t: this.t, graze: !p.mounted && !g.transition && hs < 0.2 && Math.sin(this.t * 0.21) > 0.35 ? 0.9 : 0 }, dt);
    this.horse.root.visible = this.player.root.visible = showPlayer;
    if (showPlayer) this.blob(hx, hy, hz, 1.15, 2.5, ip.hyaw);
    const h = this.player.h!, sp = playing ? g.playerSpeed : 0, w = WEAPONS[p.activeWeaponId]!, tr0 = g.transition;
    this.aimK += ((cs.aim || (p.weaponDrawn && g.combat.fireCd > 0) ? 1 : 0) - this.aimK) * damp(14, dt);
    this.turn += (clamp(wrapAngle(ip.yaw - this.lastYaw) / Math.max(dt, 0.004) / 4, -1, 1) - this.turn) * damp(8, dt); this.lastYaw = ip.yaw;
    this.lean += (clamp((sp - this.lastSp) / Math.max(dt, 0.004), -12, 9) - this.lean) * damp(9, dt); this.lastSp = sp;
    if (this.footY > 1e8 || Math.abs(py - this.footY) > 0.7) this.footY = py; else this.footY += (py - this.footY) * damp(20, dt);
    let rx = ip.x, rz = ip.z, ry = this.footY, ryaw = ip.yaw, mount: Pose['mount'], walk = sp; this.saddle(hq, h.k);
    if (tr0) {
      const k0 = clamp((tr0.t + (playing ? alpha / 60 : 0)) / tr0.dur, 0, 1), k = tr0.kind === 'mount' ? k0 : 1 - k0, gy = this.w.ground(tr0.to[0], tr0.to[1]);
      if (tr0.kind === 'mount' && k0 < 0.35) walk = dist2(tr0.from[0], tr0.from[1], tr0.to[0], tr0.to[1]) / (tr0.dur * 0.35);
      else { const m = smooth(0.56, 0.88, k), lift = smooth(0.52, 0.76, k); mount = { k, side: tr0.side }; walk = 0; rx = lerp(tr0.to[0], this.sv.x, m); rz = lerp(tr0.to[1], this.sv.z, m); ry = lerp(gy, this.sv.y, lift) + Math.sin(m * Math.PI) * 0.1; ryaw = tr0.kind === 'mount' ? ip.yaw : ip.hyaw; }
    } else if (p.mounted) { ry = this.sv.y; rx = this.sv.x; rz = this.sv.z; ryaw = this.aimK < 0.3 ? ip.hyaw : ip.yaw; }
    if (p.mounted) this.player.phase = 0; else if (playing) this.feet(this.player, rx, rz, walk, dt, true, py);
    const chair = g.seat ? this.saloon.spotAt(p.position.x, p.position.z) : undefined; if (chair) this.chair = chair; this.sunk += ((chair ? 1 : 0) - this.sunk) * damp(5, dt); if (this.chair && this.sunk > 0.01 && !p.mounted && !tr0) { if (chair) { rx = lerp(rx, chair.x, this.sunk); rz = lerp(rz, chair.z, this.sunk); ryaw += wrapAngle(chair.yaw - ryaw) * this.sunk; } else if (dist2(rx, rz, this.chair.x, this.chair.z) > 1.2) this.sunk = 0; }
    h.root.position.set(rx, ry, rz); h.root.rotation.set(0, ryaw, 0);
    const riding = p.mounted && !tr0; detail(h, true);
    hold(h, p.weaponDrawn && !tr0 ? 'w_' + w.id : '');
    const say = this.mouth('elias'), dl = g.dialogue?.actor ? g.actors.find((q) => q.id === g.dialogue!.actor) : undefined; poseHuman(h, this.pose({ speed: riding ? 0 : walk, phase: riding ? g.gaitPhase * Math.PI * 2 : this.player.phase * Math.PI * 2, aim: tr0 ? 0 : this.aimK, ride: riding, gait: clamp((hs - 4) / 7, 0, 1.25), ...(riding && !g.downed ? this.tack(hq, h, this.aimK > 0.3 ? (w.long ? 0 : 1) : 2) : {}), wind: this.gust, down: g.downed ? (this.downT = Math.min(1, this.downT + dt)) + 0.01 : (this.downT = 0), long: w.long, reload: g.combat.reloadLeft > 0 ? 1 : 0, dodge: g.combat.dodge / 0.42, turn: this.turn, dir: cs.aim && sp > 0.3 ? wrapAngle(Math.atan2(g.vel[0], g.vel[1]) - ip.yaw) : 0, lean: this.lean, ground: this.heightAt, look: dl && !dl.hidden ? this.faceOf(dl.id, dl.x, dl.z) : undefined, mouth: say, energy: 0.45, tired: p.stamina < 15, talk: !!g.dialogue && !!say, ...(g.seat ? { act: 'sit' as const, seat: true, ...(h.root.updateMatrixWorld(), this.saloon.seated(ELIAS, h, chair, 'sit', g, playing ? dt : 0, !!g.dialogue, undefined)) } : this.touching(g, h, rx, rz, ryaw)), mount }), dt);
    if (showPlayer) this.blob(rx, p.mounted ? hy : py, rz, 0.8, 0.8, 0);
    // Entities
    this.saloon.begin(ip.x, ip.z);
    const seen = new Set<string>(), far = Math.min(this.q.view * 0.5, 190);
    for (const a of g.actors) {
      seen.add(a.id);
      const d = dist2(a.x, a.z, ip.x, ip.z);
      if (a.hidden || d > far) { const v = this.views.get(a.id); if (v) { v.root.visible = false; v.x = 1e9; } continue; }
      const v = this.viewFor(a), k = d < 110 && playing ? alpha : 1, x0 = lerp(a.px, a.x, k), z0 = lerp(a.pz, a.z, k), y0 = a.pyaw + wrapAngle(a.yaw - a.pyaw) * k;
      // Nearby actors follow the simulation exactly; distant ones, simulated less often, are smoothed.
      const e = d < 48 || Math.hypot(v.x - x0, v.z - z0) > 5 ? 1 : damp(9, dt); v.x = lerp(v.x, x0, e); v.z = lerp(v.z, z0, e); if (e === 1) { v.x = x0; v.z = z0; } v.yaw += wrapAngle(y0 - v.yaw) * (e === 1 && d < 20 && a.st !== 'idle' ? 1 : damp(9, dt));
      const x = v.x, z = v.z, y = this.w.ground(x, z), mv = playing ? (d < 110 ? a.moving : a.path.length ? a.speed : 0) : 0, skip = d > 60 && (this.frame + v.root.id) % 2 === 1;
      v.root.visible = true; v.root.position.set(x, y, z); v.root.rotation.set(0, v.yaw, 0);
      if (v.h) {
        const near = d < this.q.detail; detail(v.h, near, d > 5 && this.q.shadows > 0);
        if (v.q) {
          const cart = !!v.cart, before = v.stride, gait = gaitFor(mv); v.stride += (mv * dt) / STRIDE[gait];
          if (d < 45) this.hooves(before, v.stride, gait, x, z, v.yaw, y, false, clamp(mv / 10, 0.2, 0.8));
          if (d < 60) { const f = 0.7, sn = Math.sin(v.yaw), cs = Math.cos(v.yaw), tl = Math.atan2(this.w.ground(x - sn * f, z - cs * f) - this.w.ground(x + sn * f, z + cs * f), f * 2); v.q.root.rotation.x += (clamp(tl, -0.42, 0.42) - v.q.root.rotation.x) * damp(9, dt); }
          v.root.updateMatrixWorld(); horseDetail(v.q, d < this.q.detail * 1.3); poseHorse(v.q, { speed: mv, phase: v.stride, t: this.t + v.root.id, graze: 0, wind: this.gust, ground: d < 26 ? this.heightAt : undefined }, dt); if (cart) for (const q of v.cart!.wheels) q.rotation.x += (mv * dt) / 0.56;
          if (cart) v.h.root.position.set(0, 0.56, 0.62); else { this.saddle(v.q, v.h.k); v.h.root.position.copy(this.sv); } this.blob(x, y, z, 1.2, 2.5, v.yaw);
          poseHuman(v.h, this.pose({ t: this.t + v.root.id, phase: v.stride * Math.PI * 2, ride: !cart, gait: clamp((mv - 4) / 7, 0, 1), ...(near && !cart ? this.tack(v.q, v.h, 2) : {}), act: cart ? 'sit' : undefined, seat: cart, talk: !!this.mouth(a.id), mouth: this.mouth(a.id) }), dt);
        } else {
          if (playing) this.feet(v, x, z, mv, dt, false, y);
          const act = a.act ?? '', key = act + a.station; if (key !== v.act) {
            v.act = key; v.seat = false; v.spot = undefined;
            if (['sit', 'drink', 'rest', 'write', 'chat', 'stand', 'bar', 'piano', 'cards'].includes(act)) { let at: [number, number] | undefined, best = act === 'sit' ? 1.96 : 0.55; for (const q of SEATS) { const e = dist2(q[0], q[1], a.x, a.z); if (e < best) { best = e; at = q; } } if (at) { v.spot = this.saloon.spotAt(at[0], at[1]); v.seat = best < 0.55 || !!v.spot; } }
            v.stand = act === 'sit' && !v.seat && !!this.w.buildingAt(a.x, a.z);
          }
          const aim = a.st === 'combat' ? 1 : 0, say = d < 40 ? this.mouth(a.id) : undefined, facing = !!g.dialogueWith(a.id), talk = !!say && facing, busy = !mv && (!facing || v.seat) && (a.st === 'idle' || a.st === 'wander' || a.st === 'travel') ? (v.stand ? 'stand' : a.act) : undefined;
          const armed = a.hostile || (a.faction === 'law' && s.law.wantedLevel >= 2 && a.id.startsWith('law'));
          // People at tables, bars and pianos: the chair is drawn up, hands and feet have places of their own
          const sit = v.seat && !!busy, sp = v.spot; v.tuck += ((sit && sp ? 1 : 0) - v.tuck) * damp(5, dt); if (sp && v.tuck > 0.002) { v.root.position.x += (sp.x - x) * v.tuck; v.root.position.z += (sp.z - z) * v.tuck; if (sit) v.root.rotation.y = v.yaw + wrapAngle(sp.yaw - v.yaw) * v.tuck; }
          let more: Partial<Pose> | undefined, tool = toolFor(busy); if (near && d < 24 && playing !== undefined) { v.root.updateMatrixWorld(); if (sit) { more = this.saloon.seated(a, v.h, v.spot, busy!, g, playing ? dt : 0, facing || !!say, busy === 'piano' && this.music && this.music.station === a.station ? this.music : undefined); if (more.gR) tool = ''; } else if ((a.act === 'counter' || busy === 'counter') && !mv && !armed) { const bar = this.saloon.barOf(a); if (bar) { const { dx, dz, yaw, rag, ...rest } = this.saloon.keeper(a, v.h, bar, g, playing ? dt : 0, facing); more = rest; tool = rag ? 'rag' : ''; v.root.position.x += dx; v.root.position.z += dz; if (!facing) v.root.rotation.y = v.yaw = yaw; } } }
          if (near) { hold(v.h, armed ? 'w_ember_six' : tool); load(v.h, !!a.carry && !busy, a.station?.includes(':serve:')); }
          if (!skip) poseHuman(v.h, this.pose({ speed: mv, phase: v.phase * Math.PI * 2, t: this.t + v.root.id * 0.7, aim, down: a.st === 'defeated' ? Math.max(0.05, a.t) : 0, ...(near && d < 22 ? { ground: this.heightAt } : {}), look: near && d < 14 ? (facing ? this.faceOf('elias', ip.x, ip.z) : this.attention(a, v, d, ip.x, ip.z, (a.snub ?? 0) > g.time)) : undefined, mouth: say, ...(near && d < 14 ? { mood: g.moodOf(a), energy: g.energyOf(a) } : {}), wind: this.gust, hurt: a.hurtT, surrender: a.st === 'surrender', talk, act: busy, seat: v.seat && !!busy, carry: !!a.carry && !busy, ...(more ? { ...more, ...(more.mood && !say ? {} : { mood: near && d < 14 ? g.moodOf(a) : undefined }), ...(facing || (d < 5 && !more.look) ? { look: facing ? this.faceOf('elias', ip.x, ip.z) : this.attention(a, v, d, ip.x, ip.z, false) } : {}), ...(more.speed ? { act: undefined } : {}) } : busy === 'cards' ? { beat: a.beat } : {}) }), dt);
          this.blob(x, y, z, a.st === 'defeated' ? 0.9 : 0.75, a.st === 'defeated' ? 1.9 : 0.75, v.yaw);
          const al = v.root.getObjectByName('alert')!; al.visible = a.st === 'alert' && (a.hostile || a.faction === 'law'); al.rotation.y = this.t * 3;
        }
      } else if (v.q) {
        const before = v.stride; v.stride += (mv * dt) / (STRIDE[gaitFor(mv / v.q.k)] * v.q.k);
        if (a.kind === 'horse' && d < 40) this.hooves(before, v.stride, gaitFor(mv), x, z, v.yaw, y, false, clamp(mv / 10, 0.2, 0.8));
        const idle = mv < 0.2, gz = idle && (a.st === 'graze' || a.pen !== undefined) && Math.sin(this.t * 0.17 + v.root.id) > -0.35 ? 0.92 : 0;
        if (!skip) { v.root.updateMatrixWorld(); horseDetail(v.q, d < this.q.detail * 1.3); poseHorse(v.q, { speed: mv, phase: v.stride, t: this.t + v.root.id, graze: gz, wind: this.gust, look: idle && !gz && a.kind === 'horse' ? this.glance(v.root, ip.x, ip.z) : 0, ground: d < 22 && a.st !== 'defeated' ? this.heightAt : undefined }, dt); } v.root.rotation.z = a.st === 'defeated' ? 1.45 : 0;
        const w0 = a.kind === 'sheep' ? 0.6 : a.kind === 'cow' ? 1.1 : 0.9; this.blob(x, y, z, w0, w0 * 2, v.yaw);
      } else if (v.r) {
        v.phase += mv * dt * 2.4; const hen = a.kind === 'hen'; this.blob(x, y, z, 0.34, 0.42, v.yaw);
        v.r.position.y += hen ? Math.abs(Math.sin(v.phase * 3)) * 0.015 * Math.min(1, mv) : Math.abs(Math.sin(v.phase)) * 0.22 * Math.min(1, mv);
        if (hen) v.r.rotation.x = mv < 0.1 && Math.sin(this.t * 0.8 + v.root.id) > 0.1 ? 0.55 + Math.sin(this.t * 9 + v.root.id) * 0.25 : 0;
      }
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.kill(v.root); this.views.delete(id); }
    this.blobs.count = this.nb; this.blobs.instanceMatrix.needsUpdate = true;
    this.parlour.update(g, ip.x, ip.z, dt, this.music, this.saloon);
    this.objects(g, ip.x, ip.z);
    // Trag i meta
    const tg = playing ? g.target() : undefined;
    this.ring.visible = !!tg;
    if (tg) { const q = tg.kind === 'obj' ? tg.obj : tg.actor; this.ring.position.set(q.x, this.w.ground(q.x, q.z) + 0.04, q.z); const rm = this.ring.material as THREE.MeshBasicMaterial; rm.opacity = 0.45 + Math.sin(this.t * 5) * 0.2; rm.color.setRGB(1, 0.72, 0.28).multiplyScalar(this.glare()); }
    const tr = playing && follow ? g.quests.tracked()?.objectives.find((o) => !o.done && o.pos && !o.o.optional)?.pos : undefined, bp = tr ?? (follow && s.waypoint ? [s.waypoint.x, s.waypoint.z] : undefined);
    this.beacon.visible = false;
    if (bp) { const d = dist2(bp[0]!, bp[1]!, ip.x, ip.z); if (d > 14 && d < 420) { this.beacon.visible = true; this.beacon.position.set(bp[0]!, this.w.terrain.height(bp[0]!, bp[1]!), bp[1]!); const m = (this.beacon.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial; m.opacity = 0.07 + smooth(9, 60, d) * 0.16; m.color.setRGB(1, 0.72, 0.28).multiplyScalar(this.glare()); this.beacon.scale.set(0.45 + d / 160, 1, 0.45 + d / 160); } }
    // Dim i vatre
    this.smokeT -= dt; this.fx.fires(this.world.fires, ip.x, ip.z);
    if (this.smokeT <= 0) { this.smokeT = 0.16; for (const f0 of this.world.fires) if (dist2(f0.x, f0.z, ip.x, ip.z) < 80) { if (Math.random() < 0.35) this.fx.emit(f0.x + (Math.random() - 0.5) * 0.3, f0.y + 0.3, f0.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.4) * 0.9, 1.4 + Math.random() * 1.3, (Math.random() - 0.5) * 0.7, 0.9, 0.03, -0.012, 1, 0.5, 0.16, 1); if (Math.random() < 0.5) this.fx.emit(f0.x, f0.y + 0.8, f0.z, 0.25, 1.1, 0.1, 2.6, 0.4, 0.55, 0.42, 0.4, 0.38, 0.17); } if (Math.random() < 0.6) for (const c of this.world.chimneys) if (dist2(c.x, c.z, ip.x, ip.z) < 110 && Math.random() < 0.5) this.fx.emit(c.x, c.y, c.z, 0.45, 0.9, 0.1, 4, 0.55, 0.6, 0.55, 0.52, 0.5, 0.2); }
    if (s.world.weather === 'dusty' && Math.random() < dt * 14) { const an = Math.random() * 6.28, r = 6 + Math.random() * 22; this.fx.emit(ip.x + Math.sin(an) * r, py + 0.5 + Math.random() * 2, ip.z + Math.cos(an) * r, 5, 0.2, 1.2, 1.8, 1.6, 1, 0.66, 0.48, 0.29, 0.13); }
    const inside = this.w.buildingAt(ip.x, ip.z);
    if (follow) this.camera(g, rx, py, rz, dt, cs, inside);
    this.daylight(g, ip.x, ip.z, py, dt, inside?.id);
    this.world.setChanges(s); this.blow(dt, s.world.weather); this.tread(dt, g, ip.x, ip.z); this.world.update(ip.x, ip.z, this.q.view, this.night, inside?.id, this.t, g.hour());
    this.fx.update(playing ? dt : 0, this.cam.position, s.world.weather === 'rain' && !inside && !this.reduceFx, py);
    this.sky.position.copy(this.cam.position);
    const eye = this.cam.position, cut = eye.distanceTo(this.lastE) > 1.2 + dt * 45; this.lastE.copy(eye); if (cut) this.post.reset(); const b = this.player.root.position, m = this.horse?.root.visible && s.player.mounted ? 1.7 : 0.62; this.mv.copy(b).sub(this.lastB); if (this.mv.length() > 3) this.mv.set(0, 0, 0); this.lastB.copy(b); this.post.body(b.x, b.y, b.z, m, this.mv);
    if (this.q.look.aa === 'taa') {
      const mv: { x: number; y: number; z: number; r2: number; mx: number; my: number; mz: number; d: number }[] = [];
      for (const v of this.views.values()) { const p = v.root.position, w = v.was; if (w && v.root.visible) { const mx = p.x - w.x, my = p.y - w.y, mz = p.z - w.z, l = mx * mx + mz * mz, d = p.distanceToSquared(eye); if (l > 1e-6 && l < 2 && d < 4900) mv.push({ x: p.x, y: p.y, z: p.z, r2: v.h ? 0.36 : 2.6, mx, my, mz, d }); } (v.was ??= new THREE.Vector3()).copy(p); }
      this.post.others(mv.sort((a, c) => a.d - c.d));
    }
    this.post.begin(this.cam); this.post.scene(this.scene, this.after, this.cam); this.post.finish(this.cam, dt, { grain: this.reduceFx ? 0 : 0.012, blur: this.q.look.blur && !this.reducedMotion ? 0.45 : 0, focus: this.q.look.dof ? this.focusOn(dt) : 0, bias: lerp(lerp(1, 0.86, this.roomK), 0.5, this.night * (1 - this.roomK)) });
  }

  private camera(g: Sim, x: number, y: number, z: number, dt: number, cs: CamState, inside: ReturnType<World['buildingAt']>) {
    const m = g.s.player.mounted, sp = g.playerSpeed, dlg = g.dialogue && g.lastTalk && !g.lastTalk.hidden ? g.lastTalk : undefined, calm = this.reducedMotion; this.talkTo = dlg?.id;
    // The camera follows a damped anchor: steps, slopes and mounting never jolt it. Damping depends on time, not on frames.
    if (this.first || Math.hypot(this.eye.x - x, this.eye.z - z) > 6) { this.eye.set(x, y, z); this.rideK = m ? 1 : 0; } else { const e = damp(calm ? 40 : 22, dt); this.eye.x = lerp(this.eye.x, x, e); this.eye.z = lerp(this.eye.z, z, e); this.eye.y = lerp(this.eye.y, y, damp(11, dt)); }
    const up = m && g.transition?.kind !== 'dismount' ? 1 : g.transition?.kind === 'mount' && g.transition.t / g.transition.dur > 0.55 ? 1 : 0; this.rideK += (up - this.rideK) * damp(4.5, dt);
    x = this.eye.x; y = this.eye.y; z = this.eye.z; const rk = this.rideK;
    // Indoors the camera comes in over the shoulder and stays under the ceiling, free to look up at it
    this.roomK += ((inside && !openRoof(inside) ? 1 : 0) - this.roomK) * (this.first ? 1 : damp(calm ? 40 : 6, dt)); const ik = this.roomK * (1 - rk);
    // Close enough to read the back of his coat; it falls back a little when he runs and more when the horse does
    const pace = calm ? 0 : clamp((sp - 2.5) / 3, 0, 1); this.paceK += (pace - this.paceK) * damp(2.2, dt); const horseK = calm ? 0 : clamp((sp - 6) / 7, 0, 1.1);
    const D = this.camSet.dist, want = cs.aim ? lerp(1.75, 3.1, rk) : lerp(lerp(Math.min(3.2, D - (inside ? 0.2 : 0) + this.paceK * 0.35), Math.min(D, 2.2) * 0.9, ik), D * 1.72 + horseK * 1.35, rk);
    const pitch = cs.pitch, roof = inside ? this.w.terrain.height(inside.x, inside.z) + (openRoof(inside) ? inside.h - 0.2 : ceiling(inside)) - 0.3 : 1e9;
    this.sideK += ((cs.aim ? 0.55 : lerp(lerp(0.52, 0.45, ik), 0.55, rk)) - this.sideK) * (this.first ? 1 : damp(7, dt)); const side = this.sideK, step = calm || rk > 0.5 ? 0 : this.player.phase * Math.PI * 2, bob = calm ? 0 : rk > 0.5 ? (g.horse().type ? Math.sin(g.gaitPhase * Math.PI * 2) * 0.022 * clamp(sp / 8, 0, 1) : 0) : -Math.cos(step * 2) * 0.012 * clamp(sp / 3, 0, 1.4), py = Math.min(roof, y + lerp(1.62, 2.3, rk) + bob);
    const cy = Math.cos(cs.yaw), sy = Math.sin(cs.yaw), cp = Math.cos(pitch), spc = Math.sin(pitch);
    // desno od smjera pogleda (sy,cy) je (-cy, sy)
    const sw = calm || rk > 0.5 ? 0 : Math.sin(step) * 0.014 * clamp(sp / 3, 0, 1.2), tx = x - cy * (side + sw), tz = z + sy * (side + sw), dx = -sy * cp, dy = spc, dz = -cy * cp;
    let d = want;
    const free = Math.max(0, this.w.col.ray(x, py, z, tx, py, tz) - 0.1), px = x + (tx - x) * free, pz = z + (tz - z) * free;
    // Sweep a small bundle of rays so the lens keeps its distance from wall edges
    let t = 1; for (const [ox, oy] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.2]] as const) t = Math.min(t, this.w.ray(px - cy * ox, py + oy, pz + sy * ox, px + dx * (d + 0.35) - cy * ox, py + dy * (d + 0.35) + oy, pz + dz * (d + 0.35) + sy * ox));
    if (t < 1) d = Math.max(0.55, t * (d + 0.35) - 0.35);
    this.camDist = d < this.camDist ? lerp(this.camDist, d, damp(30, dt)) : lerp(this.camDist, d, damp(4, dt));
    if (this.camDist > d + 0.5) this.camDist = d + 0.5;
    if (this.first) this.camDist = d;
    const c = new THREE.Vector3(px + dx * this.camDist, py + dy * this.camDist, pz + dz * this.camDist);
    c.y = Math.min(roof, Math.max(c.y, this.w.ground(c.x, c.z) + 0.35));
    this.camPos.lerp(c, this.first ? 1 : damp(30, dt)); this.first = false;
    this.cam.position.copy(this.camPos);
    const sk = calm || this.reduceFx ? 0 : cs.shake * this.shakeScale;
    if (sk > 0) this.cam.position.add(new THREE.Vector3((Math.random() - 0.5) * sk * 0.16, (Math.random() - 0.5) * sk * 0.16, 0));
    if (dlg && !m) {
      // Razgovor: pogled preko ramena prema sugovorniku
      const ax = dlg.x - x, az = dlg.z - z, l = Math.hypot(ax, az) || 1, ux = ax / l, uz = az / l, back = !calm && !!this.mouth('elias') && !dlg.ride, ox = back ? dlg.x : x, oz = back ? dlg.z : z, s = back ? -1 : 1, ex = ox - (ux * 0.62 + uz * 0.52) * s, ez = oz - (uz * 0.62 - ux * 0.52) * s, k = Math.max(0.2, this.w.col.ray(ox, y + 1.75, oz, ex, y + 1.8, ez) - 0.12);
      // While Elias answers, the picture turns to him, unless there is no room behind the other person
      const rev = back && k > 0.6, qx = rev ? ox : x, qz = rev ? oz : z, rx2 = x - ux * 0.62 - uz * 0.52, rz2 = z - uz * 0.62 + ux * 0.52, k2 = rev ? k : back ? Math.max(0.2, this.w.col.ray(x, y + 1.75, z, rx2, y + 1.8, rz2) - 0.12) : k, fx = rev || !back ? ex : rx2, fz = rev || !back ? ez : rz2;
      this.cam.position.set(qx + (fx - qx) * k2, y + 1.82, qz + (fz - qz) * k2); this.camPos.copy(this.cam.position);
      if (rev) this.cam.lookAt(x, y + 1.36, z); else { const f = this.views.get(dlg.id)?.h, hd = f?.near1 ? f.bones[B.head]!.getWorldPosition(this.tv).y - (this.cam.aspect > 1.25 ? 0.02 : 0.2) : this.w.ground(dlg.x, dlg.z) + 1.36; this.talkY += (hd - this.talkY) * (Math.abs(hd - this.talkY) > 0.6 ? 1 : damp(6, dt)); this.cam.lookAt(dlg.x, this.talkY, dlg.z); }
      if (this.cam.aspect > 1.25) { this.cam.updateMatrixWorld(); this.cam.rotateY(-0.13); this.cam.rotateX(0.02); }
    } else this.cam.lookAt(this.cam.position.x - dx * 10, this.cam.position.y - dy * 10, this.cam.position.z - dz * 10);
    const f = dlg ? 36 : cs.aim ? 44 : Math.min(68, lerp(this.camSet.fov + this.paceK * 2.5, this.camSet.fov + 2 + horseK * 8, rk) + ik * 4);
    this.fov = lerp(this.fov, f, damp(7, dt));
    if (Math.abs(this.fov - this.cam.fov) > 0.02) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
    this.player.root.visible = this.camDist > 0.9 || !!dlg;
    // Lik koji zaklanja kadar razgovora ne crta se
    if (dlg) for (const [id, v] of this.views) { if (id === dlg.id || !v.root.visible) continue; const c = this.cam.position, q = v.root.position, ax = dlg.x - c.x, az = dlg.z - c.z, l2 = ax * ax + az * az, u = clamp(((q.x - c.x) * ax + (q.z - c.z) * az) / l2, 0, 1); if (u < 0.9 && Math.hypot(q.x - c.x - ax * u, q.z - c.z - az * u) < 0.75) v.root.visible = false; }
  }
  private sharp = 0; private talkTo: string | undefined;
  /** What the lens is set on: the person spoken to, or the target; 0 keeps everything sharp. */
  private eyeAt = new THREE.Vector3(); private eyeTo = new THREE.Vector3();
  private focusOn(dt: number): number { const t = this.talkTo, v = t && this.views.get(t), /* how deep the face lies in the picture, not how far the feet are */ d = v ? Math.max(0.3, this.eyeAt.copy(v.root.position).setY(v.root.position.y + 1.6).sub(this.cam.position).dot(this.cam.getWorldDirection(this.eyeTo))) : 0; if (!d) return (this.sharp = 0); this.sharp = this.sharp ? lerp(this.sharp, d, damp(6, dt)) : d; return this.sharp; }
  /** Screen position above somebody's head, or undefined when out of view. */
  screenOf(id: string): { x: number; y: number; d: number } | undefined {
    const v = this.views.get(id); if (!v?.root.visible) return undefined;
    const q = v.root.position.clone(), d = q.distanceTo(this.cam.position); q.y += v.cart || v.q ? 2.9 : 2.15; q.project(this.cam);
    if (q.z > 1 || Math.abs(q.x) > 0.95 || Math.abs(q.y) > 0.92) return undefined;
    return { x: (q.x * 0.5 + 0.5) * 100, y: (0.5 - q.y * 0.5) * 100, d };
  }
  /** Točka u svijetu na koju pokazuje sredina zaslona. */
  aimPoint(g: Sim, range: number): [number, number, number] {
    const c = this.cam.position, d = new THREE.Vector3(); this.cam.getWorldDirection(d);
    const p = g.s.player.position, skip = Math.hypot(c.x - p.x, c.z - p.z) + 0.3, R = range + 12;
    const ax = c.x + d.x * skip, ay = c.y + d.y * skip, az = c.z + d.z * skip, bx = c.x + d.x * R, by = c.y + d.y * R, bz = c.z + d.z * R;
    let t = this.w.ray(ax, ay, az, bx, by, bz);
    for (const a of g.actors) {
      if (a.hidden || a.st === 'defeated') continue;
      const y = this.w.ground(a.x, a.z) + (a.kind === 'rabbit' || a.kind === 'hen' ? 0.25 : 1), dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz, u = ((a.x - ax) * dx + (y - ay) * dy + (a.z - az) * dz) / l2;
      if (u <= 0 || u >= t) continue;
      if (Math.hypot(ax + dx * u - a.x, az + dz * u - a.z) < 0.5 && Math.abs(ay + dy * u - y) < 1) t = u;
    }
    return [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
  }
  /** Points the lens for a scene of the main menu. */
  look(from: readonly [number, number, number], at: readonly [number, number, number], fov: number) { this.cam.position.set(...from); this.cam.lookAt(...at); if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } this.fov = fov; }
  /** Builds the country around a place without drawing it, as fast as it goes. */
  prepare(x: number, z: number) { this.t += 0.016; this.world.hurry = true; this.world.update(x, z, this.q.view, this.night, undefined, this.t); this.world.hurry = false; return this.world; }

}
