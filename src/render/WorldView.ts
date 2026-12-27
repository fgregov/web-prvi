import * as THREE from 'three';
import { hash2, noise2 } from '../core/rng';
import { clamp, dist2, lerp, smooth } from '../core/math';
import { BUILDINGS, FENCES, FIELDS, FURN, L, doorYaw, type Building, type Furn, type Prop } from '../world/layout';
import type { PlantKind, World } from '../world/World';
import { BRIDGES, POIS, RIVER, ROADS, WORLD } from '../world/worldDefinition';
import { Geo, MAT, glowTexture, signTexture, surfaceMaterial } from './geo';

const col = (h: number) => new THREE.Color(h);
const NOISE = `float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`;

export interface Quality { shadows: number; ratio: number; view: number; grass: number; particles: number; /** Distance of the detailed character models. */ detail: number }
export const QUALITY: Record<'low' | 'medium' | 'high', Quality> = {
  low: { shadows: 0, ratio: 0.85, view: 300, grass: 0, particles: 0.4, detail: 16 },
  medium: { shadows: 1024, ratio: 1.25, view: 480, grass: 2600, particles: 0.8, detail: 32 },
  high: { shadows: 2048, ratio: 2, view: 700, grass: 6000, particles: 1, detail: 36 },
};

const win2 = (g: Geo, gl: Geo, x: number, wy: number, z: number, trim: number) => { const o = Math.sign(x); g.box(x + o * 0.13, wy, z, 0.1, 1.5, 1.26, trim); gl.box(x + o * 0.17, wy, z, 0.06, 1.25, 1, 0xffffff); g.box(x + o * 0.2, wy, z, 0.05, 1.25, 0.06, trim); };
/** Statični dio scene, izgrađen iz istih podataka kao kolizije. */
export class WorldView {
  readonly group = new THREE.Group();
  readonly lamps: THREE.Vector3[] = [];
  readonly fires: THREE.Vector3[] = [];
  readonly chimneys: THREE.Vector3[] = [];
  readonly glass = new THREE.MeshBasicMaterial({ color: 0x3a4650 });
  readonly water: { value: number } = { value: 0 };
  readonly gates = new Map<string, THREE.Object3D>();
  private roofs = new Map<string, THREE.Object3D>();
  private wood: THREE.MeshLambertMaterial;
  private plain: THREE.MeshLambertMaterial;
  private foliage = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private mills: THREE.Vector3[] = []; private millRot: number[] = []; private vanes: THREE.Object3D[] = [];
  private chunks: { o: THREE.Object3D; x: number; z: number; near: boolean }[] = [];
  private glow!: THREE.Points;
  private grass: THREE.InstancedMesh | undefined;
  private grassAt = new THREE.Vector2(1e9, 1e9);

  constructor(private w: World) {
    this.wood = this.plain = surfaceMaterial();
    this.terrain(); this.river(); this.structures(); this.fields(); this.grounding(); this.plants(); this.lampGlow();
  }
  private y(x: number, z: number) { return this.w.terrain.height(x, z); }

  private terrain() {
    const T = this.w.terrain, n = T.n, seg = 50, chunks = (n - 1) / seg, map = this.roadTexture();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\nfloat n1=vn(vW.xz*.55),n2=vn(vW.xz*2.7),n3=vn(vec2(vW.x+vW.z,vW.y*3.)*.7),n4=vn(vW.xz*11.),n5=vn(vW.xz*.045),nr=1.-smoothstep(14.,46.,distance(vW,cameraPosition));diffuseColor.rgb*=.72+.2*n1+.17*n2+.08*n3+.16*n5;diffuseColor.rgb*=1.+nr*((n4-.5)*.26-smoothstep(.8,.86,vn(vW.xz*5.3+7.))*.2);');
    };
    const rock = col(0x9a5236), rock2 = col(0xc07a4e), dry = col(0xb99a5c), green = col(0x7d8a4a), pine = col(0x5f7044), road = col(0xc9a673), sand = col(0xcdb07c), wet = col(0x6d6a48), red = col(0xb4714a), c = new THREE.Color();
    const color = (i: number, j: number) => {
      const x = i * T.cell - WORLD.half, z = j * T.cell - WORLD.half, h = T.h[j * n + i]!, rd = T.road[j * n + i]!, rv = T.river[j * n + i]!;
      const sl = T.slope(x, z), nn = noise2(x / 60, z / 60, 5), east = clamp((x - 40) / 380, 0, 1) * clamp((z + 380) / 280, 0, 1), north = clamp((-z - 140) / 420, 0, 1);
      c.copy(dry).lerp(green, clamp(0.55 - east * 0.6 + (nn - 0.5) * 0.9, 0, 0.85)).lerp(pine, north * 0.7).lerp(red, east * (0.55 + nn * 0.3));
      if (rv < 60) c.lerp(green, 0.6 * (1 - rv / 60));
      if (rv < 17) c.lerp(h < -0.9 ? wet : sand, 0.85);
      const p = this.w.poiAt(x, z); if (p) c.lerp(sand, 0.5 * smooth(p.r, p.r * 0.5, dist2(x, z, p.x, p.z)));
      if (sl > 0.5) c.lerp(Math.sin(h * 1.15 + nn * 3) > 0.1 ? rock2 : rock, smooth(0.5, 0.95, sl));
      if (rd < 7) c.lerp(road, smooth(7, 2.5, rd) * 0.85);
      return c;
    };
    for (let cj = 0; cj < chunks; cj++) for (let ci = 0; ci < chunks; ci++) {
      const pos: number[] = [], nor: number[] = [], cl: number[] = [], uv: number[] = [], idx: number[] = [], s1 = seg + 1;
      for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
        const gi = ci * seg + i, gj = cj * seg + j, x = gi * T.cell - WORLD.half, z = gj * T.cell - WORLD.half;
        pos.push(x, T.h[gj * n + gi]!, z);
        const hx = T.h[gj * n + Math.min(n - 1, gi + 1)]! - T.h[gj * n + Math.max(0, gi - 1)]!, hz = T.h[Math.min(n - 1, gj + 1) * n + gi]! - T.h[Math.max(0, gj - 1) * n + gi]!, l = Math.hypot(hx, 8, hz);
        nor.push(-hx / l, 8 / l, -hz / l);
        const k = color(gi, gj); cl.push(k.r, k.g, k.b); uv.push((x + WORLD.half) / 1600, 1 - (z + WORLD.half) / 1600);
        if (i < seg && j < seg) { const a = j * s1 + i, b = a + 1, d = a + s1, e = d + 1; idx.push(a, d, b, b, d, e); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
      this.group.add(m);
      this.chunks.push({ o: m, x: (ci + 0.5) * 200 - 800, z: (cj + 0.5) * 200 - 800, near: false });
    }
    void lerp;
  }
  /** Kolotrazi i rubovi cesta u visokoj rezoluciji; iste točke kao kolizije i karta. */
  private roadTexture() {
    const S = 2048, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d')!, k = S / 1600, u = (v: number) => (v + 800) * k;
    x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round';
    const line = (off: number, w: number, st: string) => {
      x.strokeStyle = st; x.lineWidth = w * k;
      for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) {
        const [ax, az] = r[i]!, [bx, bz] = r[i + 1]!, l = dist2(ax, az, bx, bz), nx = (-(bz - az) / l) * off, nz = ((bx - ax) / l) * off;
        x.beginPath(); x.moveTo(u(ax + nx), u(az + nz)); x.lineTo(u(bx + nx), u(bz + nz)); x.stroke();
      }
    };
    line(0, 8, 'rgba(255,240,215,.35)'); line(0, 5.6, 'rgba(255,246,228,.75)'); line(-1, 0.9, 'rgba(150,110,75,.45)'); line(1, 0.9, 'rgba(150,110,75,.45)');
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  private river() {
    const curve = new THREE.CatmullRomCurve3(RIVER.map(([x, z]) => new THREE.Vector3(x, WORLD.waterY, z))), P = curve.getPoints(160), pos: number[] = [], idx: number[] = [];
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)]!, b = P[Math.min(P.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z), nx = (-(b.z - a.z) / l) * 21, nz = ((b.x - a.x) / l) * 21;
      pos.push(p.x + nx, WORLD.waterY, p.z + nz, p.x - nx, WORLD.waterY, p.z - nz);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshPhongMaterial({ color: 0x3f7f86, transparent: true, opacity: 0.84, shininess: 90, specular: 0x9fc4c0, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.uniforms['uT'] = this.water;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uT;\n' + NOISE)
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat r1=vn(vec2(vW.x*.5,vW.z*.16-uT*.5)),r2=vn(vec2(vW.x*1.7+3.,vW.z*.6-uT*1.1));diffuseColor.rgb*=.78+.35*r1;diffuseColor.rgb+=smoothstep(.74,.9,r1*.5+r2*.55)*.25;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(normal+vec3(r1-.5,0.,r2-.5)*.35);');
    };
    const o = new THREE.Mesh(g, m); o.receiveShadow = true;
    this.group.add(o);
  }

  /* ── Zgrade i rekviziti ── */
  private structures() {
    const signs: THREE.Mesh[] = [];
    for (const p of [...POIS.map((q) => q.id), '']) {
      const wood = new Geo(), plain = new Geo(), glass = new Geo(); plain.mat = MAT.plain;
      const poi = POIS.find((q) => q.id === p);
      for (const b of BUILDINGS.filter((q) => q.poi === p)) { this.building(b, wood, glass); if (b.sign) signs.push(this.sign(b)); }
      for (const q of this.w.props) { wood.mat = MAT.plank; plain.mat = MAT.plain; const near = POIS.find((a) => dist2(a.x, a.z, q.x, q.z) < a.r * 1.25)?.id ?? ''; if (near === p) this.prop(q, wood, plain, glass); }
      wood.mat = MAT.plank;
      for (const [fp, x0, z0, x1, z1, tall, id] of FENCES) if (fp === p) {
        if (id) { const g = new Geo(); this.fence(g, x0, z0, x1, z1, tall, true); const m = new THREE.Mesh(g.build(), this.wood); m.castShadow = true; this.gates.set(id, m); this.group.add(m); } else this.fence(wood, x0, z0, x1, z1, tall, false);
      }
      if (!p) for (const b of BRIDGES) this.bridge(wood, b);
      wood.root.identity(); plain.root.identity();
      for (const [g, m] of [[wood, this.wood], [plain, this.plain], [glass, this.glass]] as const) if (!g.empty) {
        const o = new THREE.Mesh(g.build(), m); o.castShadow = m !== this.glass; o.receiveShadow = true; this.group.add(o);
        if (poi) this.chunks.push({ o, x: poi.x, z: poi.z, near: false });
      }
    }
    for (const s of signs) this.group.add(s);
  }
  private sign(b: Building): THREE.Mesh {
    const w = Math.min(b.w * 0.72, 7.5), h = (w / 512) * 96, dark = b.kind === 'office' || b.kind === 'sheriff';
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: signTexture(b.sign!, dark ? '#2b2621' : '#e6d6b2', dark ? '#d7b06d' : '#3a2417') }));
    const y = this.y(b.x, b.z), [x, z] = L(b, 0, b.d / 2 + 0.36);
    m.position.set(x, y + b.h + (b.roof === 'front' ? 0.95 : 0.55), z); m.rotation.y = doorYaw[b.door];
    return m;
  }
  private building(b: Building, g: Geo, gl: Geo) {
    const y = this.y(b.x, b.z), root = new THREE.Matrix4().makeRotationY(doorYaw[b.door]).setPosition(b.x, y, b.z);
    g.root.copy(root); gl.root.copy(root);
    const { w, d, h, trim } = b, hw = w / 2, hd = d / 2, c = b.color, T = 0.28, roofC = b.kind === 'church' ? 0x4a4f50 : [0x5a4030, 0x6b4a35, 0x50473c, 0x74503a][Math.floor(hash2(b.x, b.z, 2) * 4)]!;
    const dark = new THREE.Color(c).multiplyScalar(0.8).getHex();
    const raw = ['stable', 'warehouse', 'shed', 'mine', 'barracks'].includes(b.kind) || (b.kind === 'deco' && hash2(b.x, b.z, 5) > 0.62), wall = b.id === 'd_bank' ? MAT.brick : b.kind === 'sheriff' ? MAT.stone : raw ? MAT.plank : MAT.paint;
    g.use(MAT.stone).bx(0, -1.2, 0, w + 0.3, 1.22, d + 0.3, 0x8d8272).use(wall); // temelj
    if (b.enter) {
      g.use(MAT.plank).bx(0, 0.02, 0, w, 0.12, d, 0x9a7852).use(wall);
      g.bx(-hw, 0, 0, T, h, d, dark).bx(hw, 0, 0, T, h, d, dark);
      const dw = b.doorW / 2, side = (z: number) => { const s = hw - dw; g.bx(-dw - s / 2, 0, z, s, h, T, c).bx(dw + s / 2, 0, z, s, h, T, c).bx(0, 2.6, z, b.doorW, h - 2.6, T, c); };
      side(hd); if (b.back) side(-hd); else g.bx(0, 0, -hd, w, h, T, dark);
      // Otvorena vratnica
      for (const z of b.back ? [hd, -hd] : [hd]) { const lw = Math.min(b.doorW * 0.5, 1.6); g.bx(-dw - 0.05, 0.14, z + 0.14 * Math.sign(z) + (lw / 2) * Math.sign(z), 0.08, 2.35, lw, trim); if (b.doorW > 3) g.bx(dw + 0.05, 0.14, z + 0.14 + lw / 2, 0.08, 2.35, lw, trim); }
      g.use(MAT.plank); for (const f of FURN[b.kind] ?? []) this.furn(g, gl, f);
    } else {
      g.bx(0, 0, 0, w, h, d, c);
      if (b.kind !== 'church') g.bx(0, 0.1, hd + 0.04, 1.15, 2.25, 0.1, trim).bx(0, 0.2, hd + 0.09, 0.95, 2, 0.06, new THREE.Color(trim).multiplyScalar(0.7).getHex()); else g.bx(0, 0.1, hd + 0.04, 1.7, 2.6, 0.12, 0x5b4330);
    }
    // Okviri, kutovi, prozori
    g.use(MAT.paint);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.bx(sx * hw, 0, sz * hd, T + 0.1, h, T + 0.1, trim);
    const win = (x: number, wy: number, z: number, side: boolean, ww = 1, wh = 1.25) => {
      const o = side ? 0 : Math.sign(z), ox = side ? Math.sign(x) : 0;
      if (side) { g.box(x + ox * 0.13, wy, z, 0.1, wh + 0.26, ww + 0.26, trim); gl.box(x + ox * 0.17, wy, z, 0.06, wh, ww, 0xffffff); g.box(x + ox * 0.2, wy, z, 0.05, wh, 0.06, trim).box(x + ox * 0.2, wy, z, 0.05, 0.06, ww, trim); if (b.enter) gl.box(x - ox * 0.16, wy, z, 0.04, wh, ww, 0xffffff); }
      else { g.box(x, wy, z + o * 0.13, ww + 0.26, wh + 0.26, 0.1, trim); gl.box(x, wy, z + o * 0.17, ww, wh, 0.06, 0xffffff); g.box(x, wy, z + o * 0.2, 0.06, wh, 0.05, trim).box(x, wy, z + o * 0.2, ww, 0.06, 0.05, trim); if (b.enter) gl.box(x, wy, z - o * 0.16, ww, wh, 0.04, 0xffffff); }
    };
    if (b.kind !== 'mine') {
      const fx = b.enter ? (hw + b.doorW / 2) / 2 : hw * 0.58;
      if (b.kind !== 'stable' || w > 14) { win(-fx, 1.7, hd, false); win(fx, 1.7, hd, false); }
      if (b.floors === 2) for (const x of [-fx, 0, fx]) win(x, 4.6, hd, false);
      for (const s of [-1, 1]) { win(s * hw, 1.7, -d * 0.18, true); if (d > 10) win(s * hw, 1.7, d * 0.24, true); }
    }
    // Trijem
    if (!['mine', 'stable', 'church', 'shed', 'warehouse', 'barracks'].includes(b.kind)) {
      const pd = 2.2, pz = hd + pd / 2;
      g.use(MAT.plank).bx(0, 0, pz, w + 0.2, 0.1, pd, 0x9c7b56).bx(0, 0, hd + pd + 0.2, 1.8, 0.06, 0.5, 0x86654a).use(MAT.shingle);
      g.box(0, 2.86, pz + 0.05, w + 0.6, 0.1, pd + 0.35, roofC, { rx: 0.13 }).use(MAT.paint);
      for (const x of [-hw + 0.1, hw - 0.1, ...(w > 10 ? [-w * 0.2, w * 0.2] : [])]) g.bx(x, 0, hd + pd - 0.12, 0.15, 2.72, 0.15, trim).box(x, 2.55, hd + pd - 0.12, 0.6, 0.08, 0.1, trim);
      for (const s of [-1, 1]) { const len = hw - 1.9; if (len > 1) { g.bx(s * (hw - len / 2), 0.86, hd + pd - 0.12, len, 0.07, 0.07, trim).bx(s * (hw - len / 2), 0.2, hd + pd - 0.12, len, 0.05, 0.05, trim); for (let q = 0.25; q < len; q += 0.42) g.bx(s * (hw - q), 0.24, hd + pd - 0.12, 0.04, 0.62, 0.04, trim); } }
    }
    // Krov (zasebno za interijere da se može sakriti)
    const r = b.enter ? new Geo() : g; r.root.copy(root); this.detail(b, g, gl, r, y);
    r.use(MAT.shingle); g.use(wall);
    if (b.roof === 'front') {
      r.box(0, h + 0.2, -0.1, w + 0.3, 0.16, d + 0.3, roofC, { rx: -0.05 });
      g.bx(0, h, hd + 0.14, w + 0.5, 1.9, 0.22, c).bx(0, h + 1.85, hd + 0.16, w + 0.9, 0.18, 0.45, trim).bx(0, h - 0.12, hd + 0.18, w + 0.6, 0.14, 0.34, trim);
      if (w > 11) g.bx(0, h + 1.9, hd + 0.14, w * 0.4, 0.55, 0.2, c).bx(0, h + 2.42, hd + 0.16, w * 0.4 + 0.3, 0.14, 0.4, trim);
    } else {
      const rh = w * 0.3, a = Math.atan2(rh, hw), sl = Math.hypot(rh, hw) + 0.55;
      g.gable(0, h, hd - 0.14, w, rh, 0.28, c).gable(0, h, -hd + 0.14, w, rh, 0.28, dark);
      for (const s of [-1, 1]) r.box(s * (hw / 2 + 0.16), h + rh / 2 - 0.03, 0, sl, 0.14, d + 1, roofC, { rz: -s * a });
      r.use(MAT.plank).box(0, h + rh + 0.06, 0, 0.3, 0.12, d + 1.02, trim); for (const s of [-1, 1]) for (const e of [-1, 1]) r.box(s * (hw / 2 + 0.16), h + rh / 2 + 0.02, e * (hd + 0.5), sl, 0.24, 0.07, trim, { rz: -s * a });
    }
    g.use(MAT.paint); if (b.kind === 'church') { g.bx(0, h, hd - 1.6, 2.8, 4.6, 2.8, c).bx(0, h + 4.6, hd - 1.6, 3.2, 0.2, 3.2, trim).cyl(0, h + 6.1, hd - 1.6, 0.05, 2.1, 2.8, 0x4a4f50, { ry: Math.PI / 4 }, 4).cyl(0, h + 3.4, hd - 0.15, 0.3, 0.55, 0.8, 0xb58a3a, {}, 10).box(0, h + 7.9, hd - 1.6, 0.1, 1.1, 0.1, trim).box(0, h + 8.05, hd - 1.6, 0.6, 0.1, 0.1, trim); for (const s of [-1, 1]) win(s * hw, 2.2, 1, true, 0.8, 2); }
    if (!['mine', 'church', 'stable', 'warehouse', 'shed'].includes(b.kind) && hash2(b.x, b.z, 9) > 0.25) { const cx = hw * 0.55, cz = -hd * 0.5; r.use(b.kind === 'deco' ? MAT.stone : MAT.brick).bx(cx, h - 0.2, cz, 0.7, b.roof === 'front' ? 1.5 : 2.6, 0.7, b.kind === 'deco' ? 0x9a8e7e : 0xa4604a).bx(cx, h + (b.roof === 'front' ? 1.3 : 2.4), cz, 0.85, 0.16, 0.85, 0x5a3a2e); const [wx, wz] = L(b, cx, cz); this.chimneys.push(new THREE.Vector3(wx, y + h + 2.2, wz)); }
    if (b.enter) { const m = new THREE.Mesh(r.build(), this.wood); m.castShadow = true; m.receiveShadow = true; this.roofs.set(b.id, m); this.group.add(m); const p = POIS.find((q) => q.id === b.poi)!; this.chunks.push({ o: m, x: p.x, z: p.z, near: false }); }
  }
  /** What tells one house from the next: each trade and each farm has its own features. */
  private detail(b: Building, g: Geo, gl: Geo, r: Geo, y: number) {
    const { w, d, h, trim } = b, hw = w / 2, hd = d / 2, rh = b.roof === 'gable' ? w * 0.3 : 0, fz = hd + 2.2, D = 0x553823, I = 0x3a3d40;
    const shutters = (x: number, wy: number, c: number) => { for (const s of [-1, 1]) { g.box(x + s * 0.83, wy, hd + 0.16, 0.42, 1.42, 0.06, c); for (let i = 0; i < 4; i++) g.box(x + s * 0.83, wy - 0.5 + i * 0.33, hd + 0.2, 0.32, 0.05, 0.03, new THREE.Color(c).multiplyScalar(0.75).getHex()); } };
    const flowers = (x: number, wy: number) => { g.use(MAT.plank).box(x, wy - 0.78, hd + 0.3, 1.2, 0.2, 0.26, D).use(MAT.plain); for (let i = 0; i < 6; i++) g.ico(x - 0.48 + i * 0.19, wy - 0.62, hd + 0.31, 0.1, 0.1, 0.1, [0xc8553a, 0x6f8a45, 0xe0b050][i % 3]!, { ry: i }); g.use(MAT.paint); };
    const xb = (x: number, y0: number, ww: number, hh: number, z: number) => { const l = Math.hypot(ww, hh), a = Math.atan2(hh, ww); g.box(x, y0 + hh / 2, z, l, 0.1, 0.05, trim, { rz: a }).box(x, y0 + hh / 2, z, l, 0.1, 0.05, trim, { rz: -a }).box(x, y0, z, ww, 0.1, 0.06, trim).box(x, y0 + hh, z, ww, 0.1, 0.06, trim); };
    const hang = (x: number, f: () => void) => { g.box(x, 2.62, hd + 1.55, 0.05, 0.05, 1.3, I).box(x, 2.45, hd + 1.55, 0.02, 0.3, 0.02, I); f(); };
    const wx = b.enter ? (hw + b.doorW / 2) / 2 : hw * 0.58;
    g.use(MAT.paint);
    if (b.roof === 'gable' && !['mine', 'church'].includes(b.kind)) g.box(0, h + rh * 0.45, hd + 0.03, 0.8, 0.6, 0.08, trim).box(0, h + rh * 0.45, hd + 0.08, 0.6, 0.42, 0.04, 0x2a2420).box(0, h + rh * 0.45, hd + 0.11, 0.6, 0.05, 0.03, trim);
    switch (b.kind) {
      case 'salon':
        for (const s of [-1, 1]) g.box(s * 0.72, 1.25, hd + 0.2, 0.62, 1.05, 0.05, 0x7a3a26, { ry: s * 0.8 }).box(s * 0.72, 1.25, hd + 0.23, 0.44, 0.8, 0.04, 0x5a2a1c, { ry: s * 0.8 });
        for (const x of [-w * 0.32, w * 0.32]) { g.cyl(x, 2.55, fz - 0.2, 0.05, 0.09, 0.08, I, {}, 7); gl.cyl(x, 2.4, fz - 0.2, 0.08, 0.06, 0.2, 0xffffff, {}, 7); }
        for (let i = 0; i < 9; i++) g.box(-hw + 1 + i * ((w - 2) / 8), 2.72, fz + 0.1, 0.5, 0.22, 0.04, i % 2 ? 0xe6d6b2 : 0x7a2f22, { rz: 0.785 });
        break;
      case 'hotel': // Balcony on the upper floor, carried by the porch posts
        g.use(MAT.plank).bx(0, 3.02, hd + 1.15, w + 0.4, 0.1, 2.3, 0x9c7b56).use(MAT.paint);
        for (const x of [-hw + 0.1, -w * 0.2, w * 0.2, hw - 0.1]) g.bx(x, 3.1, fz - 0.1, 0.13, 2.4, 0.13, trim);
        g.bx(0, 3.95, fz - 0.1, w, 0.07, 0.07, trim); for (let x = -hw + 0.4; x < hw; x += 0.4) g.bx(x, 3.12, fz - 0.1, 0.045, 0.84, 0.045, trim);
        for (const s of [-1, 1]) { g.bx(s * hw, 3.95, hd + 1.1, 0.07, 0.07, 2.2, trim); for (let z = 0.3; z < 2.1; z += 0.4) g.bx(s * hw, 3.12, hd + z, 0.045, 0.84, 0.045, trim); }
        g.use(MAT.shingle).box(0, 5.55, hd + 1.2, w + 0.6, 0.1, 2.6, 0x6b4a35, { rx: 0.13 }).use(MAT.paint);
        for (const x of [-wx, wx]) { flowers(x, 1.7); shutters(x, 4.6, 0x3f5f5a); }
        for (const s of [-1, 1]) win2(g, gl, s * hw, 4.6, -d * 0.2, trim);
        break;
      case 'inn': for (const x of [-wx, wx]) { shutters(x, 1.7, 0x7a3a2c); flowers(x, 1.7); } g.bx(-hw - 0.5, 0, fz + 1.2, 0.14, 3.1, 0.14, D).box(-hw + 0.05, 2.95, fz + 1.2, 1.2, 0.08, 0.08, D).box(-hw + 0.15, 2.5, fz + 1.2, 0.9, 0.6, 0.06, 0xe6d6b2).cyl(-hw + 0.15, 2.52, fz + 1.25, 0.17, 0.17, 0.03, 0xd79a3a, { rx: Math.PI / 2 }, 14); break;
      case 'store': for (let i = 0; i < 12; i++) g.box(-hw + (i + 0.5) * (w / 12), 2.6, fz + 0.45, w / 12, 0.04, 0.95, i % 2 ? 0xe6dcc4 : 0x9a3b2c, { rx: 0.5 }); for (const s of [-1, 1]) { g.use(MAT.plank).bx(s * wx, 0.1, hd + 0.6, 1.7, 0.6, 0.6, 0x9a7446).use(MAT.plain); for (let i = 0; i < 10; i++) g.ico(s * wx - 0.65 + (i % 5) * 0.32, 0.78, hd + 0.45 + (i > 4 ? 0.28 : 0), 0.13, 0.12, 0.13, s > 0 ? 0xb5402c : 0xc99a3c, { ry: i }); g.use(MAT.paint); } break;
      case 'sheriff': for (const x of [-wx, wx]) for (let i = 0; i < 5; i++) g.bx(x - 0.4 + i * 0.2, 1.08, hd + 0.24, 0.035, 1.25, 0.035, I); hang(hw * 0.4, () => g.cyl(hw * 0.4, 2.1, hd + 1.55, 0.3, 0.3, 0.05, 0xd8ab4c, { rx: Math.PI / 2, ry: Math.PI / 2 }, 5)); break;
      case 'post': g.cyl(-hw + 0.3, 5.6, hd + 0.1, 0.03, 0.04, 3.4, 0xd8ccb0, {}, 7).use(MAT.cloth).box(-hw + 0.95, 6.8, hd + 0.1, 1.2, 0.7, 0.03, 0x5c8d92, { rz: 0.04 }).box(-hw + 0.95, 6.8, hd + 0.1, 1.2, 0.2, 0.04, 0xe6d6b2, { rz: 0.04 }).use(MAT.paint).bx(wx, 0.75, hd + 0.3, 0.55, 0.7, 0.35, 0x7a2f22).box(wx, 1.25, hd + 0.49, 0.36, 0.04, 0.02, 0x1c1511); break;
      case 'doctor': hang(-hw * 0.45, () => { g.box(-hw * 0.45, 2.05, hd + 1.55, 0.04, 0.55, 0.7, 0xf0ead8).cyl(-hw * 0.45 + 0.03, 1.98, hd + 1.55, 0.16, 0.1, 0.22, 0x4a7a80, {}, 10).cyl(-hw * 0.45 + 0.03, 2.16, hd + 1.62, 0.02, 0.03, 0.26, 0x4a7a80, { rx: 0.6 }, 6); }); for (const x of [-wx, wx]) shutters(x, 1.7, 0x4a7a80); break;
      case 'gunsmith': hang(hw * 0.42, () => g.box(hw * 0.42, 2.1, hd + 1.5, 0.06, 0.09, 1.0, I).box(hw * 0.42, 2.06, hd + 1.2, 0.1, 0.17, 0.26, 0x6d7176).box(hw * 0.42, 1.9, hd + 1.0, 0.08, 0.36, 0.14, 0x7a4a28, { rx: -0.35 })); for (const x of [-wx, wx]) for (let i = 0; i < 4; i++) g.box(x, 1.25 + i * 0.3, hd + 0.23, 1, 0.025, 0.025, I); break;
      case 'stable': g.box(0, h + rh * 0.42, hd + 0.05, 1.7, 1.5, 0.08, trim).use(MAT.plank).box(0, h + rh * 0.42, hd + 0.1, 1.45, 1.28, 0.05, 0x6a4a34).use(MAT.paint); xb(0, h + rh * 0.42 - 0.62, 1.4, 1.24, hd + 0.14); g.box(0, h + rh * 0.86, hd + 0.8, 0.14, 0.14, 1.7, D).cyl(0, h + rh * 0.86 - 0.6, hd + 1.45, 0.015, 0.015, 1, 0xb39a6a, {}, 5);
        for (const s of [-1, 1]) if (hw - b.doorW / 2 > 2) xb(s * (hw + b.doorW / 2) / 2, 0.35, (hw - b.doorW / 2) * 0.72, 2.4, hd + 0.18);
        r.use(MAT.paint).bx(0, h + rh, -hd * 0.25, 1.3, 0.9, 1.3, b.color).use(MAT.shingle).cyl(0, h + rh + 1.25, -hd * 0.25, 0.05, 1.05, 0.7, 0x5a4030, { ry: Math.PI / 4 }, 4).use(MAT.plain).cyl(0, h + rh + 1.9, -hd * 0.25, 0.02, 0.02, 0.8, I, {}, 5).box(0, h + rh + 2.1, -hd * 0.25, 0.04, 0.12, 0.7, I); break;
      case 'warehouse': case 'barracks': for (const s of [-1, 1]) xb(s * wx, 0.3, 1.9, 2.4, hd + 0.2); break;
      case 'office': for (const x of [-wx, wx]) for (let i = 0; i < 3; i++) g.bx(x - 0.3 + i * 0.3, 1.08, hd + 0.24, 0.035, 1.25, 0.035, I); break;
      case 'deco': {
        const v = Math.floor(hash2(b.x, b.z, 11) * 4), c = [0x4f6a58, 0x7a3a2c, 0x4a5a6a, 0x8a6a3a][v]!;
        if (b.id === 'd_bank') { for (const x of [-hw + 0.5, -w * 0.17, w * 0.17, hw - 0.5]) g.cyl(x, 3, hd + 0.35, 0.2, 0.25, 6, 0xe0d5ba, {}, 12).bx(x, 0, hd + 0.35, 0.6, 0.3, 0.6, 0xcfc4a8).bx(x, 5.8, hd + 0.35, 0.6, 0.22, 0.6, 0xcfc4a8); g.cyl(0, 6.9, hd + 0.3, 0.55, 0.55, 0.1, 0xf0ead8, { rx: Math.PI / 2 }, 20).box(0, 7.03, hd + 0.37, 0.05, 0.36, 0.02, I).box(0.1, 6.9, hd + 0.37, 0.26, 0.05, 0.02, I); break; }
        if (v !== 1) for (const x of [-wx, wx]) shutters(x, 1.7, c); if (v !== 2) flowers(-wx, 1.7);
        if (b.roof === 'gable' && b.floors === 1 && w > 9.5) { const x = hw * 0.45; r.use(MAT.paint).bx(x, h + 0.35, hd * 0.35, 1.5, 1.2, 1.4, b.color).use(MAT.shingle).gable(x, h + 1.5, hd * 0.35, 1.9, 0.6, 1.7, 0x5a4030); gl.box(x, h + 1, hd * 0.35 + 0.73, 0.75, 0.75, 0.04, 0xffffff); }
        // A rocking chair waits on the porch
        g.use(MAT.plank).box(wx, 0.5, hd + 1.1, 0.5, 0.05, 0.5, 0x7a5335).box(wx, 0.86, hd + 0.86, 0.5, 0.75, 0.05, 0x7a5335, { rx: -0.2 }); for (const s of [-1, 1]) g.box(wx + s * 0.24, 0.16, hd + 1.08, 0.05, 0.05, 0.85, D).box(wx + s * 0.24, 0.34, hd + 1.1, 0.04, 0.36, 0.04, D).box(wx + s * 0.26, 0.74, hd + 1.1, 0.05, 0.04, 0.5, 0x7a5335);
        break;
      }
      case 'church': g.use(MAT.stone).bx(0, 0, hd + 0.5, 2.6, 0.14, 1, 0x9a9080); break;
    }
    void y;
  }
  private furn(g: Geo, gl: Geo, f: Furn) {
    g.use(MAT.plank);
    const { x, z, w, d, h } = f, br = 0x7a5335, dk = 0x553823, b = 0.14, jit = (i: number) => hash2(i, Math.round(x * 10), 3);
    const goods = [0xb96b42, 0x5c8d92, 0xe6d6b2, 0x8a3a2a, 0xd7b06d, 0x6a7a4a];
    switch (f.k) {
      case 'counter': g.bx(x, b, z, w, h - 0.2, d, br).bx(x, h - 0.06, z, w + 0.2, 0.09, d + 0.16, dk); for (let i = 0; i < 4; i++) g.cyl(x - w * 0.35 + i * w * 0.2, h + 0.1, z, 0.05, 0.04, 0.14, goods[i]!, {}, 7); break;
      case 'bottles': case 'shelf': {
        const long = w > d; g.bx(x, b, z, w, h, d, dk);
        for (let r = 0; r < 4; r++) { const sy = 0.45 + r * 0.5; if (sy > h) break; g.box(x, sy, z, w + (long ? 0 : 0.14), 0.05, d + (long ? 0.14 : 0), br); const n = Math.floor((long ? w : d) / 0.34); for (let i = 0; i < n; i++) { const o = -(long ? w : d) / 2 + 0.2 + i * 0.34, sgn = long ? 1 : -Math.sign(x), c = goods[Math.floor(jit(i + r * 20) * 6)]!; const px = long ? x + o : x + sgn * (w / 2 + 0.02), pz = long ? z + d / 2 + 0.02 : z + o; if (f.k === 'bottles') g.cyl(px, sy + 0.16, pz, 0.03, 0.055, 0.27, [0x4a6a3a, 0x8a5a2a, 0x5c8d92, 0x6a2a2a][Math.floor(jit(i * 3 + r) * 4)]!, {}, 6); else g.bx(px, sy + 0.03, pz, long ? 0.22 : 0.16, 0.18 + jit(i + r) * 0.14, long ? 0.16 : 0.22, c); } } break;
      }
      case 'table': g.cyl(x, h, z, w / 2, w / 2, 0.07, br, {}, 10).cyl(x, 0.45, z, 0.07, 0.1, 0.7, dk).cyl(x, 0.18, z, 0.35, 0.4, 0.06, dk); g.box(x + 0.15, h + 0.05, z, 0.12, 0.01, 0.17, 0xf0e6cc, { ry: 0.4 }).box(x - 0.1, h + 0.05, z + 0.15, 0.12, 0.01, 0.17, 0xf0e6cc, { ry: -0.5 }).cyl(x - 0.25, h + 0.1, z - 0.15, 0.045, 0.04, 0.13, 0xc9a050, {}, 7); break;
      case 'longtable': g.bx(x, h - 0.08, z, w, 0.08, d, br); for (const s of [-1, 1]) g.bx(x, b, z + s * (d / 2 - 0.4), w * 0.7, h - 0.2, 0.12, dk).bx(x + s * (w / 2 + 0.35), 0.42, z, 0.3, 0.06, d * 0.9, br).bx(x + s * (w / 2 + 0.35), b, z, 0.12, 0.3, d * 0.6, dk); break;
      case 'desk': g.bx(x, h - 0.07, z, w, 0.07, d, br).bx(x - w / 2 + 0.25, b, z, 0.45, h - 0.2, d * 0.9, dk).bx(x + w / 2 - 0.25, b, z, 0.45, h - 0.2, d * 0.9, dk).box(x - 0.4, h + 0.01, z, 0.3, 0.02, 0.22, 0xf0e6cc).cyl(x + w * 0.38, h + 0.1, z - 0.2, 0.05, 0.07, 0.18, 0xc9a050); gl.cyl(x + w * 0.38, h + 0.25, z - 0.2, 0.05, 0.05, 0.14, 0xffffff); break;
      case 'bed': g.bx(x, b, z, w, h - 0.24, d, dk).bx(x, h - 0.12, z, w - 0.1, 0.16, d - 0.1, 0xd8ccb0).bx(x, h - 0.05, z + d * 0.14, w - 0.04, 0.13, d * 0.66, goods[Math.floor(jit(4) * 6)]!).bx(x, h, z - d / 2 + 0.3, w * 0.7, 0.13, 0.36, 0xf4ecd8).bx(x, b, z - d / 2, w, 1, 0.1, br); break;
      case 'piano': g.bx(x, b, z, w * 0.6, h, d, 0x3a2418).bx(x + 0.3, 0.78, z, 0.45, 0.14, d, 0x2c1a12).bx(x + 0.36, 0.92, z, 0.28, 0.02, d * 0.9, 0xf0e6cc); break;
      case 'cell': g.bx(x, h - 0.1, z, w, 0.1, d, 0x3a3d40); for (let i = 0; i <= 10; i++) { const o = -w / 2 + (i * w) / 10; g.bx(x + o, b, z + d / 2, 0.05, h - 0.2, 0.05, 0x3a3d40).bx(x + w / 2, b, z + o, 0.05, h - 0.2, 0.05, 0x3a3d40); } g.bx(x - 0.4, 0.4, z - d / 2 + 0.4, 1.8, 0.1, 0.7, br); break;
      case 'crate': case 'crates': { const n = f.k === 'crates' ? 2 : 1, s = w / n; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) for (let v = 0; v < n; v++) { const sz = d / n, sh = (h - b) / n; if (n > 1 && v === 1 && jit(i * 2 + k) < 0.3) continue; const px = x - w / 2 + s * (i + 0.5), pz = z - d / 2 + sz * (k + 0.5), py = b + v * sh; g.bx(px, py, pz, s * 0.94, sh * 0.96, sz * 0.94, 0x9a7446, { j: jit(i + k * 3 + v * 5) * 0.06 - 0.03 }).bx(px, py + sh * 0.4, pz, s * 0.97, sh * 0.12, sz * 0.97, dk); } break; }
      case 'stall': g.bx(x, b, z, 0.14, h, d, br).bx(x, b, z + d / 2, 0.22, h + 1.2, 0.22, dk); break;
      case 'hay': for (let i = 0; i < 3; i++) g.bx(x + (i % 2) * 0.3 - 0.1, b + i * 0.38, z, w * 0.75, 0.37, d * 0.9, 0xc9a24a, { ry: i * 0.12, j: i * 0.02 }); break;
      case 'trough': g.bx(x, b, z, w, h - 0.2, d, dk).bx(x, h - 0.12, z, w * 0.8, 0.04, d * 0.92, 0x4a7a80); break;
      case 'stove': g.bx(x, b, z, w * 0.8, 0.8, d * 0.8, 0x2c2c2e).cyl(x, 2.4, z, 0.09, 0.09, 3, 0x2c2c2e); gl.box(x, 0.5, z + d * 0.41, 0.35, 0.22, 0.03, 0xffffff); break;
      case 'safe': g.bx(x, b, z, w, h - 0.15, d, 0x33383a).cyl(x, 0.75, z + d / 2 + 0.03, 0.12, 0.12, 0.06, 0xb0a070, { rx: Math.PI / 2 }); break;
      case 'post': g.bx(x, b, z, w, h, d, dk); if (x > 0) g.bx(0, h - 0.25, z, Math.abs(x) * 2 + 0.6, 0.35, 0.4, dk); break;
      case 'chair': { const a = f.rot ?? 0, S = Math.sin(a), C = Math.cos(a), at = (lx: number, lz: number): [number, number] => [x + lx * C + lz * S, z - lx * S + lz * C]; g.box(x, 0.5 + b * 0.3, z, 0.44, 0.05, 0.44, br, { ry: a }); for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const [cx, cz] = at(i * 0.18, k * 0.18); g.box(cx, 0.33, cz, 0.045, 0.42, 0.045, dk, { ry: a }); if (k < 0) g.box(cx, 0.8, cz, 0.045, 0.52, 0.045, dk, { ry: a }); } const [bx, bz] = at(0, -0.19); g.box(bx, 1.0, bz, 0.4, 0.12, 0.035, br, { ry: a }).box(bx, 0.8, bz, 0.4, 0.07, 0.03, br, { ry: a }); break; }
      case 'iwall': g.use(MAT.paint).bx(x, b, z, w, h, d, 0xcdbd98).use(MAT.plank).bx(x, b, z, w + (w > d ? 0 : 0.05), 0.95, d + (w > d ? 0.05 : 0), 0x8a6444).bx(x, b + 0.95, z, w + (w > d ? 0 : 0.09), 0.06, d + (w > d ? 0.09 : 0), dk); break;
      case 'washstand': g.bx(x, b, z, w, h - 0.2, d, br).use(MAT.plain).cyl(x, h + 0.02, z, 0.2, 0.12, 0.13, 0xf0ead8, {}, 14).cyl(x, h + 0.07, z, 0.17, 0.17, 0.01, 0x7aa0a4, {}, 14).loft(x + w * 0.3, h - 0.04, z - 0.08, [[0, 0.05, 0.05], [0.09, 0.08, 0.08], [0.19, 0.04, 0.04], [0.24, 0.055, 0.055]], 0xf0ead8, undefined, 10).use(MAT.cloth).box(x - w * 0.38, h - 0.2, z + d / 2 + 0.02, 0.16, 0.42, 0.02, 0xe8dfc8).use(MAT.plain).box(x, 1.65, z - d / 2 + 0.04, 0.42, 0.56, 0.03, 0x6a4226).box(x, 1.65, z - d / 2 + 0.06, 0.34, 0.48, 0.02, 0xa9bcc0); break;
      case 'wardrobe': g.bx(x, b, z, w, h, d, 0x6a4226).bx(x, b + h, z, w + 0.1, 0.08, d + 0.1, dk); for (const s of [-1, 1]) g.box(x + w / 2 + 0.01, b + h / 2, z + s * d * 0.24, 0.03, h * 0.86, d * 0.42, 0x7f5232).box(x + w / 2 + 0.04, b + h / 2, z + s * 0.06, 0.03, 0.08, 0.02, 0xc7a04e); break;
      case 'keys': g.bx(x, 1, z, w, 1.1, 0.1, br); for (let i = 0; i < 8; i++) g.box(x - w / 2 + 0.25 + (i % 4) * ((w - 0.5) / 3), 1.75 - Math.floor(i / 4) * 0.45, z + 0.08, 0.05, 0.13, 0.02, 0xc7a04e); break;
      case 'stairs': { const n = 13; for (let i = 0; i < n; i++) { const sz = z + d / 2 - (i + 0.5) * (d / n), sh = ((i + 1) / n) * 3.0; g.bx(x, b + sh - 0.24, sz, w, 0.24, d / n + 0.02, i % 2 ? br : 0x86603f); if (i % 2 === 0) g.bx(x - w / 2 + 0.05, b + sh, sz, 0.05, 0.85, 0.05, dk); } g.box(x - w / 2 + 0.05, b + 2.42, z, 0.08, 0.08, Math.hypot(d, 3), dk, { rx: Math.atan2(3, d) }).box(x - w / 2 + 0.03, b + 0.75, z - d * 0.2, 0.05, 1.5, d * 0.6, 0x7a5a3c); break; }
      case 'plant': g.use(MAT.plain).cyl(x, b + 0.2, z, 0.2, 0.15, 0.4, 0xa4603e, {}, 10); for (let i = 0; i < 9; i++) g.ell(x + Math.sin(i * 2.4) * 0.17, 0.75 + (i % 3) * 0.16, z + Math.cos(i * 2.4) * 0.17, 0.05, 0.26, 0.13, i % 2 ? 0x5f7d42 : 0x70904c, { rx: Math.cos(i * 2.4) * 0.6, rz: -Math.sin(i * 2.4) * 0.6 }, 6); break;
      case 'rug': g.use(MAT.cloth).box(x, b + 0.012, z, w, 0.02, d, 0x8a3a2c).box(x, b + 0.018, z, w * 0.82, 0.02, d * 0.86, 0xd7b06d).box(x, b + 0.024, z, w * 0.7, 0.02, d * 0.78, 0x4a6a6c); break;
      case 'gunrack': { const long = w > d, n = Math.floor((long ? w : d) / 0.55), sx = long ? 0 : 1; g.bx(x, b, z, w, h, d * (long ? 0.4 : 1), dk); for (let i = 0; i < n; i++) { const o = -(long ? w : d) / 2 + 0.35 + i * 0.55, px = long ? x + o : x + w / 2 + 0.05, pz = long ? z + 0.17 : z + o; g.use(MAT.plain).box(px, 1.55, pz, 0.03, 0.75, 0.03, 0x4a4e54, { rx: sx ? 0 : 0.06 }).box(px, 1.0, pz, 0.05, 0.42, 0.06, [0x7a4a28, 0x5f3a20, 0x8a5530][i % 3]!, { rx: sx ? 0 : 0.06 }); } g.use(MAT.plank).box(x, 1.55, z + (long ? 0.13 : 0), long ? w : w + 0.1, 0.07, long ? 0.12 : d, br).box(x, 0.75, z + (long ? 0.13 : 0), long ? w : w + 0.16, 0.07, long ? 0.2 : d, br); break; }
      case 'workbench': g.bx(x, h - 0.1, z, w, 0.1, d, br).bx(x, b, z, w * 0.8, h - 0.25, d * 0.85, dk).use(MAT.plain).box(x, h + 0.05, z - 0.4, 0.2, 0.1, 0.3, 0x4a4e54).box(x - 0.1, h + 0.02, z + 0.3, 0.05, 0.04, 0.6, 0x4a4e54, { ry: 0.4 }).cyl(x + 0.2, h + 0.07, z + 0.7, 0.05, 0.05, 0.14, 0xb98a4a, {}, 9); break;
      case 'ore': for (let i = 0; i < 9; i++) g.ico(x + (jit(i) - 0.5) * w, b + 0.2 + jit(i + 9) * 0.4, z + (jit(i + 20) - 0.5) * d, 0.35, 0.3, 0.35, i % 3 ? 0x6a5a50 : 0xb9774a, { ry: i }); break;
    }
  }
  private prop(p: Prop, g: Geo, r: Geo, gl: Geo) {
    const y = this.y(p.x, p.z), m = new THREE.Matrix4().makeRotationY(p.rot).scale(new THREE.Vector3(p.s, p.s, p.s)).setPosition(p.x, y, p.z);
    g.root.copy(m); r.root.copy(m); gl.root.copy(m);
    const W = 0x9a7450, D = 0x5f3f28, I = 0x3a3d40;
    const spoke = (x: number, wy: number, z: number, rad: number) => { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.box(x, wy + Math.cos(a) * rad * 0.94, z + Math.sin(a) * rad * 0.94, 0.07, rad * 0.12, rad * 0.54, D, { rx: a }); if (i % 2) g.box(x, wy + Math.cos(a) * rad * 0.48, z + Math.sin(a) * rad * 0.48, 0.04, rad * 0.9, 0.045, W, { rx: a }); } };
    const wheel = (x: number, wy: number, z: number, rad: number) => { g.cyl(x, wy, z, rad, rad, 0.08, D, { rz: Math.PI / 2 }, 12).cyl(x, wy, z, rad * 0.72, rad * 0.72, 0.1, 0xa98a62, { rz: Math.PI / 2 }, 12).cyl(x, wy, z, 0.12, 0.12, 0.2, D, { rz: Math.PI / 2 }); };
    switch (p.k) {
      case 'barrel': g.cyl(0, 0.28, 0, 0.42, 0.34, 0.56, W, {}, 10).cyl(0, 0.82, 0, 0.34, 0.42, 0.54, W, {}, 10).cyl(0, 0.3, 0, 0.42, 0.42, 0.06, I, {}, 10).cyl(0, 0.8, 0, 0.42, 0.42, 0.06, I, {}, 10); break;
      case 'crate': g.bx(0, 0, 0, 1, 0.95, 1, 0x9a7446).bx(0, 0.4, 0, 1.04, 0.14, 1.04, D); break;
      case 'cratestack': g.bx(-0.45, 0, 0, 0.95, 0.95, 1.3, 0x9a7446).bx(0.5, 0, 0.1, 0.9, 0.95, 1.2, 0x8a6840, { ry: 0.1 }).bx(0, 0.95, 0, 1.1, 0.95, 1.1, 0xa07c4c, { ry: 0.3 }).bx(0, 1.35, 0, 1.14, 0.12, 1.14, D, { ry: 0.3 }); break;
      case 'well': r.use(MAT.stone).cyl(0, 0.4, 0, 1.1, 1.2, 0.85, 0x8b8276, {}, 10); g.bx(-1, 0, 0, 0.16, 2.3, 0.16, D).bx(1, 0, 0, 0.16, 2.3, 0.16, D).box(0, 1.8, 0, 2, 0.14, 0.14, W); for (const s of [-1, 1]) g.box(0, 2.45, s * 0.42, 2.6, 0.08, 1.1, 0x6b4a35, { rx: s * 0.6 }); r.cyl(0, 0.84, 0, 0.85, 0.85, 0.02, 0x1c2a2c, {}, 10); break;
      case 'watertower': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.bx(a * 1.3, 0, b * 1.3, 0.22, 5, 0.22, D, { rz: a * 0.03 }); g.box(0, 2.4, 1.3, 2.9, 0.12, 0.1, W, { rz: 0.7 }).box(0, 2.4, -1.3, 2.9, 0.12, 0.1, W, { rz: -0.7 }).bx(0, 5, 0, 3.4, 0.16, 3.4, W).cyl(0, 6.6, 0, 1.6, 1.7, 3, 0x9a7148, {}, 12).cyl(0, 5.8, 0, 1.73, 1.73, 0.1, I, {}, 12).cyl(0, 7.4, 0, 1.67, 1.67, 0.1, I, {}, 12).cyl(0, 8.7, 0, 0.1, 1.9, 1.2, 0x6b4a35, {}, 12); break;
      case 'wagon': g.bx(0, 0.75, 0, 1.4, 0.14, 2.9, W).bx(-0.7, 0.85, 0, 0.08, 0.5, 2.9, W).bx(0.7, 0.85, 0, 0.08, 0.5, 2.9, W).box(0, 0.55, 2.1, 0.09, 0.09, 1.8, D); for (const a of [-0.85, 0.85]) { spoke(a, 0.55, 0.95, 0.5); spoke(a, 0.62, -0.95, 0.6); } r.use(MAT.cloth).cyl(0, 1.35, 0, 0.78, 0.78, 2.7, 0xe6dabc, { rx: Math.PI / 2 }, 10); break;
      case 'cart': g.bx(0, 0.5, 0, 1, 0.55, 1.4, D).box(0, 1.02, 0, 0.85, 0.05, 1.25, 0x3a332c); for (const a of [-0.5, 0.5]) for (const b of [-0.45, 0.45]) wheel(a, 0.28, b, 0.28); for (let i = 0; i < 6; i++) r.ico((hash2(i, 1, 1) - 0.5) * 0.7, 1.08, (hash2(i, 2, 1) - 0.5) * 1, 0.24, 0.2, 0.24, i % 2 ? 0xb9774a : 0x6a5a50); break;
      case 'hay': r.use(MAT.straw).bx(0, 0, 0, 1.4, 0.55, 0.9, 0xc9a24a).bx(0.1, 0.55, 0, 1.1, 0.5, 0.85, 0xbd9642, { ry: 0.3 }); break;
      case 'lamp': g.bx(0, 0, 0, 0.13, 3, 0.13, D).box(0.25, 2.95, 0, 0.6, 0.08, 0.08, D).cyl(0.5, 2.88, 0, 0.03, 0.15, 0.1, I, {}, 6); gl.cyl(0.5, 2.68, 0, 0.1, 0.08, 0.26, 0xffffff, {}, 6); this.lamps.push(new THREE.Vector3(0.5, 2.65, 0).applyMatrix4(m)); break;
      case 'board': g.bx(-0.7, 0, 0, 0.12, 2.2, 0.12, D).bx(0.7, 0, 0, 0.12, 2.2, 0.12, D).bx(0, 0.9, 0, 1.5, 1.1, 0.08, W).box(0, 2.15, 0.05, 1.9, 0.08, 0.5, 0x6b4a35, { rx: 0.2 }); for (const [a, b, c] of [[-0.45, 1.55, 0.05], [0, 1.35, -0.06], [0.42, 1.6, 0.03], [0.35, 1.15, 0.08], [-0.4, 1.12, -0.04]] as const) r.box(a, b, 0.06, 0.32, 0.4, 0.02, 0xe6d6b2, { rz: c }); break;
      case 'campfire': for (let i = 0; i < 8; i++) r.ico(Math.sin(i * 0.785) * 0.55, 0.08, Math.cos(i * 0.785) * 0.55, 0.17, 0.14, 0.17, 0x7a7268, { ry: i }); for (let i = 0; i < 3; i++) g.cyl(0, 0.16, 0, 0.06, 0.07, 0.85, D, { rz: 1.3, ry: i * 1.05 }, 6); this.fires.push(new THREE.Vector3(p.x, y + 0.25, p.z)); break;
      case 'tent': r.use(MAT.cloth).gable(0, 0, 0, 2.3, 1.7, 2.6, 0xcbbd98).gable(0, 0, 1.31, 1.1, 1.3, 0.04, 0x3a332a); break;
      case 'grave': r.use(MAT.stone).bx(0, 0, 0, 0.55, 0.75, 0.13, 0x8f8a80).cyl(0, 0.75, 0, 0.275, 0.275, 0.13, 0x8f8a80, { rx: Math.PI / 2 }, 10).bx(0, 0, 0.75, 0.7, 0.1, 1.4, 0x7a6248); break;
      case 'headframe': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.box(a * 1.5, 4.5, b * 1.5, 0.3, 9.2, 0.3, D, { rz: a * 0.11, rx: -b * 0.11 }); for (const q of [2.5, 5, 7.5]) g.box(0, q, 1.6 - q * 0.1, 3.8 - q * 0.22, 0.2, 0.2, W).box(0, q, -1.6 + q * 0.1, 3.8 - q * 0.22, 0.2, 0.2, W); g.bx(0, 9, 0, 2.4, 0.2, 2.4, W); wheel(0, 9.9, 0, 1); r.cyl(0, 0.1, 0, 1.5, 1.5, 0.2, 0x15110e, {}, 10); break;
      case 'pole': g.cyl(0, 3.5, 0, 0.1, 0.15, 7, 0x6a4c33, {}, 6).box(0, 6.4, 0, 1.9, 0.12, 0.12, D); for (const s of [-0.8, -0.35, 0.35, 0.8]) r.cyl(s, 6.55, 0, 0.04, 0.05, 0.16, 0x5c8d92, {}, 5); break;
      case 'log': g.cyl(0, 0.28, 0, 0.28, 0.3, 2, 0x6f5237, { rz: Math.PI / 2, ry: 0.5 }, 8); break;
      case 'trough': g.bx(0, 0.15, 0, 2, 0.55, 0.7, D).bx(0, 0.62, 0, 1.8, 0.04, 0.55, 0x4a7a80); break;
      case 'hitch': g.bx(-1.1, 0, 0, 0.13, 1.1, 0.13, D).bx(1.1, 0, 0, 0.13, 1.1, 0.13, D).box(0, 1, 0, 2.5, 0.11, 0.11, W); break;
      case 'signpost': g.bx(0, 0, 0, 0.13, 2.4, 0.13, D).box(0.35, 2.1, 0.02, 1.1, 0.26, 0.06, 0xcbb78c, { rz: 0.04 }).box(-0.3, 1.72, 0.02, 1, 0.24, 0.06, 0xbda87c, { rz: -0.05 }); break;
      case 'tower': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.bx(a * 1.1, 0, b * 1.1, 0.24, 7.6, 0.24, D); g.bx(0, 5, 0, 3, 0.16, 3, W); for (const s of [-1, 1]) g.bx(s * 1.45, 5.1, 0, 0.1, 1, 3, W).bx(0, 5.1, s * 1.45, 3, 1, 0.1, W); g.cyl(0, 8.1, 0, 0.1, 2.4, 1.1, 0x4a4f50, { ry: Math.PI / 4 }, 4); gl.cyl(0, 7, 0, 0.18, 0.14, 0.4, 0xffffff); this.lamps.push(new THREE.Vector3(p.x, y + 6.9, p.z)); break;
      case 'boat': g.ell(0, 0.4, 0, 0.75, 0.42, 1.9, W, {}, 8).box(0, 0.8, 0, 0.12, 0.1, 3.5, D); break;
      case 'garden': for (let i = 0; i < 4; i++) { r.bx(-2.4 + i * 1.6, 0, 0, 1, 0.12, 5.4, 0x5b3f2a); for (let k = 0; k < 6; k++) r.ico(-2.4 + i * 1.6, 0.26, -2.3 + k * 0.92, 0.26, 0.24, 0.26, i % 2 ? 0x6a8a3a : 0x84953f, { ry: k }).ico(-2.2 + i * 1.6, 0.2, -2.1 + k * 0.92, 0.12, 0.11, 0.12, i % 2 ? 0xc96a2a : 0x7a9a4a); } break;
      case 'bench': g.bx(0, 0.42, 0, 1.6, 0.06, 0.42, W).box(0, 0.72, -0.2, 1.6, 0.14, 0.04, W, { rx: -0.12 }).box(0, 0.9, -0.23, 1.6, 0.1, 0.04, W, { rx: -0.12 }); for (const s of [-1, 1]) g.bx(s * 0.68, 0, 0.14, 0.07, 0.44, 0.07, D).bx(s * 0.68, 0, -0.17, 0.07, 0.95, 0.07, D, { rx: -0.06 }); break;
      case 'rainbarrel': g.cyl(0, 0.3, 0, 0.44, 0.36, 0.6, W, {}, 14).cyl(0, 0.86, 0, 0.37, 0.44, 0.54, W, {}, 14).cyl(0, 0.3, 0, 0.445, 0.43, 0.05, I, {}, 14).cyl(0, 0.85, 0, 0.445, 0.445, 0.05, I, {}, 14); r.cyl(0, 1.1, 0, 0.33, 0.33, 0.02, 0x4a7a80, {}, 14); g.box(0.1, 2, -0.3, 0.09, 1.8, 0.09, D); break;
      case 'windmill': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.box(a * 0.72, 4.2, b * 0.72, 0.12, 8.5, 0.12, W, { rz: a * 0.12, rx: -b * 0.12 }); for (let i = 0; i < 4; i++) { const q = 1.3 + i * 1.9, ww = 2.5 - i * 0.46; for (const s of [-1, 1]) g.box(0, q, s * ww / 2, ww, 0.07, 0.07, W).box(s * ww / 2, q, 0, 0.07, 0.07, ww, W).box(0, q + 0.9, s * (ww - 0.22) / 2, Math.hypot(ww, 1.8), 0.05, 0.05, D, { rz: s * 0.7 }); } r.box(0, 8.6, -0.9, 0.05, 0.7, 1.2, 0x9aa0a2).box(0, 8.6, 0.1, 0.12, 0.14, 1.6, I); this.mills.push(new THREE.Vector3(0, 8.6, 0.95).applyMatrix4(m)); this.millRot.push(p.rot); break;
      case 'appletree': g.cyl(0, 0.85, 0, 0.13, 0.2, 1.8, 0x6a5038, { rz: 0.05 }, 8).cyl(0.35, 1.85, 0.05, 0.06, 0.1, 1, 0x6a5038, { rz: -0.8 }, 6).cyl(-0.3, 1.9, 0, 0.06, 0.1, 0.9, 0x6a5038, { rz: 0.8 }, 6); r.ico(0, 2.75, 0, 1.25, 0.95, 1.2, 0x6f8a3f).ico(0.75, 2.4, 0.3, 0.8, 0.65, 0.8, 0x7d9a48).ico(-0.75, 2.45, -0.2, 0.85, 0.68, 0.8, 0x648038); for (let i = 0; i < 16; i++) { const a = i * 2.4, q = 0.9 + (i % 4) * 0.12; r.ico(Math.sin(a) * q * 1.15, 2.15 + (i % 5) * 0.24, Math.cos(a) * q * 1.1, 0.075, 0.075, 0.075, i % 3 ? 0xb8402c : 0xd3a03c); } break;
      case 'scarecrow': g.bx(0, 0, 0, 0.09, 1.9, 0.09, D).box(0, 1.4, 0, 1.5, 0.07, 0.07, D); r.use(MAT.cloth).box(0, 1.2, 0, 0.46, 0.62, 0.22, 0x7a4a34).box(0.45, 1.4, 0, 0.55, 0.18, 0.16, 0x7a4a34, { rz: -0.08 }).box(-0.45, 1.4, 0, 0.55, 0.18, 0.16, 0x7a4a34, { rz: 0.08 }).ell(0, 1.75, 0, 0.14, 0.17, 0.14, 0xd8c59a, {}, 9).cyl(0, 1.87, 0, 0.3, 0.3, 0.03, 0xb08a4a, {}, 12).cyl(0, 1.96, 0, 0.11, 0.15, 0.17, 0xb08a4a, {}, 10); break;
      case 'stand': g.bx(0, 0.7, 0.3, 2.3, 0.08, 0.9, W).bx(0, 0, 0.6, 2.2, 0.7, 0.06, D); for (const s of [-1, 1]) g.bx(s * 1.1, 0, 0.7, 0.09, 2.2, 0.09, D).bx(s * 1.1, 0, -0.6, 0.09, 2.45, 0.09, D); r.use(MAT.cloth); for (let i = 0; i < 8; i++) r.box(-1.05 + i * 0.3, 2.33, 0.05, 0.3, 0.04, 1.6, i % 2 ? 0xe6dcc4 : 0x6f8a45, { rx: 0.17 }); r.use(MAT.plain); for (let i = 0; i < 18; i++) r.ico(-0.95 + (i % 9) * 0.235, 0.87, 0.12 + Math.floor(i / 9) * 0.32, 0.1, 0.09, 0.1, [0xb8402c, 0x7d9a48, 0xd3a03c][Math.floor(i / 3) % 3]!, { ry: i }); break;
      case 'beehive': g.bx(0, 0, 0, 0.6, 0.25, 0.5, D).bx(0, 0.25, 0, 0.5, 0.35, 0.45, 0xe0d5ba).bx(0, 0.62, 0, 0.5, 0.3, 0.45, 0xd2c6a8).bx(0, 0.92, 0, 0.6, 0.07, 0.55, W).box(0, 0.33, 0.235, 0.24, 0.04, 0.02, 0x1c1511); break;
      case 'firewood': for (let i = 0; i < 17; i++) { const row = i < 7 ? 0 : i < 13 ? 1 : 2, k = i - [0, 7, 13][row]!; g.cyl(-0.72 + k * 0.24 + row * 0.12, 0.13 + row * 0.21, 0, 0.12, 0.12, 0.9, i % 2 ? 0x8a6a48 : 0x7a5a3c, { rx: Math.PI / 2, j: (i % 3) * 0.02 }, 7); } break;
      case 'outhouse': g.bx(0, 0, 0, 1.2, 2.1, 1.2, 0x8a7050).bx(0, 0.1, 0.61, 0.75, 1.75, 0.05, 0x6a5038).cyl(0, 1.5, 0.65, 0.09, 0.09, 0.02, 0x1c1511, { rx: Math.PI / 2 }, 10).use(MAT.shingle).box(0, 2.22, 0, 1.45, 0.08, 1.55, 0x6b4a35, { rx: -0.16 }); break;
      case 'laundry': for (const s of [-1, 1]) g.bx(s * 2.1, 0, 0, 0.09, 1.95, 0.09, D).box(s * 2.1, 1.85, 0, 0.07, 0.07, 0.7, D); r.box(0, 1.86, 0, 4.2, 0.012, 0.012, 0xd8ccb0).use(MAT.cloth); for (const [x, ww, hh, c] of [[-1.5, 0.7, 0.95, 0xe8dfc8], [-0.6, 0.5, 0.7, 0x7a9aa0], [0.2, 0.75, 1.05, 0xe8dfc8], [1.1, 0.5, 0.75, 0xb0604a], [1.7, 0.4, 0.55, 0xd7b06d]] as const) r.box(x, 1.85 - hh / 2, 0.02, ww, hh, 0.02, c, { rx: 0.06 }); break;
      case 'coop': g.bx(0, 0.35, 0, 1.6, 0.9, 1.1, 0xa0805a).use(MAT.shingle); for (const s of [-1, 1]) g.box(0, 1.42, s * 0.33, 1.85, 0.06, 0.85, 0x6b4a35, { rx: s * 0.6 }); g.use(MAT.plank).box(0.3, 0.7, 0.56, 0.36, 0.45, 0.04, 0x1c1511).box(0.3, 0.24, 0.95, 0.34, 0.04, 0.95, W, { rx: 0.5 }); for (const a of [-0.7, 0.7]) for (const b of [-0.45, 0.45]) g.bx(a, 0, b, 0.08, 0.4, 0.08, D); break;
      case 'anvil': g.cyl(0, 0.25, 0, 0.26, 0.3, 0.5, 0x6f5237, {}, 10); r.box(0, 0.56, 0, 0.3, 0.1, 0.2, I).box(0, 0.65, 0, 0.16, 0.1, 0.12, I).box(0, 0.74, 0, 0.44, 0.11, 0.17, 0x5a5e62).cyl(0.31, 0.75, 0, 0.012, 0.07, 0.24, 0x5a5e62, { rz: -Math.PI / 2 }, 8); break;
      case 'sacks': r.use(MAT.cloth); for (const [x, y, z, a] of [[-0.3, 0.17, 0, 0.1], [0.3, 0.17, 0.05, -0.2], [0, 0.17, 0.42, 1.4], [0, 0.45, 0.1, 0.5]] as const) r.loft(x, y, z, [[-0.34, 0.05, 0.05], [-0.27, 0.19, 0.13], [0.2, 0.2, 0.15], [0.31, 0.08, 0.06], [0.37, 0.1, 0.05]], 0xc8b48a, { rx: Math.PI / 2, ry: a }, 10); break;
      case 'scaffold': for (const a of [-1.3, 1.3]) for (const b of [-0.8, 0.8]) g.bx(a, 0, b, 0.16, 4.6, 0.16, D); g.bx(0, 2, 0, 3, 0.1, 1.9, W).bx(0, 4, 0, 3, 0.1, 1.9, W).box(0, 2.3, 0.85, 3.7, 0.1, 0.08, W, { rz: 0.9 }); break;
    }
  }
  private fence(g: Geo, x0: number, z0: number, x1: number, z1: number, tall: boolean, gate: boolean) {
    const l = Math.hypot(x1 - x0, z1 - z0), y = this.y((x0 + x1) / 2, (z0 + z1) / 2), al = Math.abs(x1 - x0) > 0.1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, D = 0x5a4632;
    g.root.identity();
    if (tall) {
      const n = Math.round(l / 0.42);
      for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * l, h = 2.7 + hash2(i, Math.round(x0), 4) * 0.22; g.bx(al ? cx + t : cx, y - 0.2, al ? cz : cz + t, al ? 0.36 : 0.14, h, al ? 0.14 : 0.36, gate ? 0x7a5a34 : 0x6b5540, { j: hash2(i, 3, Math.round(z0)) * 0.07 - 0.04 }); }
      for (const q of [0.7, 2]) g.box(cx + (al ? 0 : 0.12), y + q, cz + (al ? 0.12 : 0), al ? l : 0.1, 0.16, al ? 0.1 : l, gate ? 0x3a3d40 : D);
    } else {
      const n = Math.max(1, Math.round(l / 2.4));
      for (let i = 0; i <= n; i++) { const t = (i / n - 0.5) * l; g.bx(al ? cx + t : cx, y - 0.3, al ? cz : cz + t, 0.16, 1.55, 0.16, D); }
      for (const q of [0.55, 1.05]) g.box(cx, y + q, cz, al ? l : 0.08, 0.13, al ? 0.08 : l, 0x8a6a48);
    }
  }
  private bridge(g: Geo, b: (typeof BRIDGES)[number]) {
    g.root.identity();
    const l = b.x1 - b.x0, cz = (b.z0 + b.z1) / 2, w = b.z1 - b.z0, n = Math.round(l / 0.5);
    for (let i = 0; i < n; i++) g.box(b.x0 + (i + 0.5) * (l / n), b.y - 0.08, cz, l / n - 0.04, 0.16, w + 0.5, 0x8a6a48, { j: hash2(i, 1, 8) * 0.08 - 0.04 });
    for (const z of [b.z0 - 0.1, b.z1 + 0.1]) {
      g.box((b.x0 + b.x1) / 2, b.y - 0.4, z, l, 0.4, 0.3, 0x553823).box((b.x0 + b.x1) / 2, b.y + 1.05, z, l - 8, 0.12, 0.12, 0x6b4a35).box((b.x0 + b.x1) / 2, b.y + 0.6, z, l - 8, 0.09, 0.09, 0x6b4a35);
      for (let x = b.x0 + 4; x <= b.x1 - 3; x += 3) g.bx(x, b.y, z, 0.16, 1.15, 0.16, 0x553823);
      for (let x = b.x0 + 8; x <= b.x1 - 7; x += 7) g.bx(x, -4.5, z, 0.4, 4.6, 0.4, 0x4a3323);
    }
  }

  /** Rows of crops on turned soil; the same rectangles are used by farm hands and by the map. */
  cropNear = 20; private crops: { im: THREE.InstancedMesh; hi: THREE.BufferGeometry; lo: THREE.BufferGeometry; x: number; z: number; tall: boolean }[] = [];
  private fields() {
    const soil = new Geo(); soil.mat = MAT.plain;
    const crop: Record<string, Geo> = { corn: new Geo(), wheat: new Geo(), cabbage: new Geo() };
    const c = crop['corn']!, wh = crop['wheat']!, cb = crop['cabbage']!; for (const q of [c, wh, cb]) q.mat = MAT.plain;
    c.cyl(0, 0.85, 0, 0.014, 0.024, 1.7, 0x7f9a48, {}, 5); for (let i = 0; i < 7; i++) { const a = i * 2.3; c.box(Math.sin(a) * 0.1, 0.5 + i * 0.16, Math.cos(a) * 0.1, 0.045, 0.01, 0.24, i % 2 ? 0x86a34c : 0x748f40, { ry: a, rx: -0.7 }).box(Math.sin(a) * 0.27, 0.52 + i * 0.16, Math.cos(a) * 0.27, 0.035, 0.01, 0.24, i % 2 ? 0x86a34c : 0x748f40, { ry: a, rx: 0.55 }); } c.ell(0.05, 1.05, 0.03, 0.04, 0.12, 0.04, 0xd9b04c, { rz: -0.3 }, 6).cyl(0, 1.75, 0, 0.005, 0.03, 0.2, 0xcdb46a, {}, 5);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.06 + (i % 3) * 0.07; wh.box(Math.sin(a) * q, 0.4, Math.cos(a) * q, 0.014, 0.8, 0.014, 0xcda850, { rx: Math.cos(a) * 0.16, rz: -Math.sin(a) * 0.16 }).ell(Math.sin(a) * q * 2, 0.84, Math.cos(a) * q * 2, 0.022, 0.08, 0.022, 0xdcbc62, {}, 5); }
    cb.ico(0, 0.16, 0, 0.17, 0.15, 0.17, 0x9ab86a); for (let i = 0; i < 6; i++) cb.ell(Math.sin(i * 1.05) * 0.2, 0.1, Math.cos(i * 1.05) * 0.2, 0.13, 0.03, 0.15, i % 2 ? 0x6f9250 : 0x7da05a, { rx: Math.cos(i * 1.05) * 0.5, rz: -Math.sin(i * 1.05) * 0.5 }, 6);
    // Across the county a stalk is a few crossed blades: a tenth of the triangles, the same rows
    const far: Record<string, Geo> = { corn: new Geo(), wheat: new Geo(), cabbage: new Geo() }; for (const q of Object.values(far)) q.mat = MAT.plain;
    far['corn']!.box(0, 0.85, 0, 0.05, 1.7, 0.03, 0x7f9a48).box(0, 1, 0, 0.62, 0.2, 0.03, 0x7a9644, { rz: 0.5 }).box(0, 0.9, 0, 0.03, 0.2, 0.62, 0x86a34c, { rx: 0.5 }); far['wheat']!.box(0, 0.42, 0, 0.26, 0.84, 0.03, 0xcda850, { ry: 0.6 }).box(0, 0.44, 0, 0.03, 0.84, 0.26, 0xd2b058); far['cabbage']!.ico(0, 0.13, 0, 0.27, 0.15, 0.27, 0x86a861);
    const geo = { corn: c.build(), wheat: wh.build(), cabbage: cb.build() }, low = { corn: far['corn']!.build(), wheat: far['wheat']!.build(), cabbage: far['cabbage']!.build() }, m = new THREE.Matrix4(), col2 = new THREE.Color();
    for (const f of FIELDS) {
      const gap = f.crop === 'cabbage' ? 1.4 : f.crop === 'corn' ? 1.25 : 0.62, step = f.crop === 'wheat' ? 0.5 : f.crop === 'corn' ? 0.62 : 0.85, at: [number, number][] = [];
      for (let x = f.x0 + 0.5; x < f.x1; x += gap) { for (let z = f.z0 + 0.4; z < f.z1; z += step) if (!this.w.props.some((p) => dist2(p.x, p.z, x, z) < 0.9) && hash2(Math.round(x * 9), Math.round(z * 9), 6) > 0.06) at.push([x, z]); if (f.crop !== 'wheat') for (let z = f.z0; z < f.z1; z += 2) { const a = this.y(x, z), b = this.y(x, z + 2); soil.box(x, (a + b) / 2 + 0.015, z + 1, 0.62, 0.14, 2.03, 0x6a4a32, { rx: -Math.atan2(b - a, 2), j: hash2(x, z, 2) * 0.03 }); } }
      // Tiles of about 11 m: only the rows around the player use the detailed plant
      const T = 11, tiles = new Map<string, [number, number][]>(); for (const q of at) { const k = Math.floor((q[0] - f.x0) / T) + ':' + Math.floor((q[1] - f.z0) / T); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k)!.push(q); }
      for (const l of tiles.values()) {
        const im = new THREE.InstancedMesh(low[f.crop], this.plain, l.length); let mx = 0, mz = 0;
        l.forEach(([x, z], i) => { const s0 = Math.round(x * 31 + z * 17), q = 0.82 + hash2(s0, 3, 7) * 0.36; mx += x; mz += z; m.makeRotationY(hash2(s0, 1, 7) * 6.28).scale(new THREE.Vector3(q, q, q)).setPosition(x + (hash2(s0, 4, 7) - 0.5) * 0.16, this.y(x, z) + 0.05, z); im.setMatrixAt(i, m); const v = 0.86 + hash2(s0, 2, 7) * 0.22; im.setColorAt(i, col2.setRGB(v, v, v)); });
        im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im); const o = { o: im, x: mx / l.length, z: mz / l.length, near: true }; this.chunks.push(o); this.crops.push({ im, hi: geo[f.crop], lo: low[f.crop], x: o.x, z: o.z, tall: f.crop === 'corn' });
      }
    }
    const sm = new THREE.Mesh(soil.build(), this.plain); sm.receiveShadow = true; this.group.add(sm);
    // Wind pumps turn slowly
    const v = new Geo(); v.mat = MAT.plain; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; v.box(Math.sin(a) * 0.75, Math.cos(a) * 0.75, 0, 0.19, 0.95, 0.02, 0xb0b4b2, { rz: -a, ry: 0 }); } v.cyl(0, 0, 0, 0.13, 0.13, 0.16, 0x3a3d40, { rx: Math.PI / 2 }, 9); const vg = v.build();
    this.mills.forEach((q, i) => { const o = new THREE.Mesh(vg, this.plain), h = new THREE.Group(); h.position.copy(q); h.rotation.y = this.millRot[i]!; h.add(o); o.castShadow = true; this.vanes.push(o); this.group.add(h); this.chunks.push({ o: h, x: q.x, z: q.z, near: false }); });
  }
  /** Darkening where walls meet the ground: works without shadow maps, so Low is not left floating. */
  private grounding() {
    const pos: number[] = [], cl: number[] = [], idx: number[] = [], O = 1.5;
    const ring = (x: number, z: number, hw: number, hd: number, a: number, o: number) => {
      const n = pos.length / 3, c: [number, number, number][] = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
      for (const [sx, sz, e] of c) { const px = x + sx * (hw + e * o), pz = z + sz * (hd + e * o); pos.push(px, this.y(px, pz) + 0.045, pz); cl.push(0.1, 0.07, 0.05, e ? 0 : a); }
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(n + i, n + 4 + i, n + j, n + j, n + 4 + i, n + 4 + j); }
    };
    for (const b of BUILDINGS) { const s = b.door === 'e' || b.door === 'w'; ring(b.x, b.z, (s ? b.d : b.w) / 2, (s ? b.w : b.d) / 2, 0.55, O); }
    for (const p of this.w.props) if (!['garden', 'pole', 'lamp', 'laundry', 'signpost'].includes(p.k)) { const r = Math.min(1.6, (p.k === 'appletree' ? 0.25 : 0.42) * p.s); ring(p.x, p.z, r, r, 0.4, 0.45); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; this.group.add(m);
  }

  /* ── Vegetacija ── */
  private plantGeo(k: PlantKind): THREE.BufferGeometry {
    const g = new Geo();
    switch (k) {
      case 'pine': g.cyl(0, 0.8, 0, 0.13, 0.24, 1.9, 0x5a4030, {}, 6); for (let i = 0; i < 4; i++) g.cyl(0, 2 + i * 1.25, 0, 0.12, 1.75 - i * 0.38, 1.75, [0x3f5a38, 0x466340, 0x4c6b45, 0x54754b][i]!, { ry: i * 0.7, rz: 0.03 }, 7); break;
      case 'oak': g.cyl(0, 1.1, 0, 0.18, 0.3, 2.4, 0x6a5038, { rz: 0.05 }, 6).cyl(0.4, 2.3, 0.1, 0.08, 0.14, 1.2, 0x6a5038, { rz: -0.7 }, 5).ico(0, 3.4, 0, 1.55, 1.25, 1.5, 0x73863f, { ry: 0.4 }).ico(0.95, 2.85, 0.45, 1, 0.8, 1, 0x7f9148).ico(-0.9, 3, -0.3, 1.05, 0.85, 1, 0x687b3a, { ry: 1 }).ico(0.1, 4.2, -0.2, 0.95, 0.75, 0.9, 0x86984c); break;
      case 'cactus': g.cyl(0, 1.15, 0, 0.24, 0.26, 2.4, 0x5f7d4a, {}, 8).ell(0, 2.35, 0, 0.24, 0.22, 0.24, 0x5f7d4a); for (const s of [-1, 1]) g.cyl(s * 0.42, 1.1 + s * 0.2, 0, 0.14, 0.14, 0.5, 0x587546, { rz: 1.57 }, 7).cyl(s * 0.62, 1.45 + s * 0.2, 0, 0.13, 0.14, 0.8, 0x668650, {}, 7).ell(s * 0.62, 1.86 + s * 0.2, 0, 0.13, 0.12, 0.13, 0x668650); break;
      case 'rock': g.ico(0, 0.45, 0, 1.05, 0.95, 1, 0x9a7a62, { ry: 0.5, rx: 0.3 }).ico(0.75, 0.2, 0.35, 0.55, 0.5, 0.6, 0x8a6a54, { ry: 1.4 }).ico(-0.6, 0.18, 0.55, 0.4, 0.35, 0.42, 0xa88a6e); break;
      case 'bush': g.ico(0, 0.3, 0, 0.6, 0.42, 0.58, 0x8f8a52).ico(0.42, 0.24, 0.2, 0.4, 0.32, 0.4, 0x7f7f48, { ry: 1 }).ico(-0.35, 0.22, -0.2, 0.42, 0.3, 0.4, 0x9a9258, { ry: 2 }); break;
      case 'dead': g.cyl(0, 1, 0, 0.07, 0.2, 2.2, 0x7a6550, { rz: 0.08 }, 6).cyl(0.45, 1.75, 0, 0.03, 0.08, 1.2, 0x7a6550, { rz: -0.9 }, 5).cyl(-0.35, 2.05, 0.1, 0.03, 0.07, 1, 0x7a6550, { rz: 0.7 }, 5).cyl(0.1, 2.3, -0.3, 0.02, 0.06, 0.9, 0x7a6550, { rx: -0.6 }, 5); break;
    }
    return g.build();
  }
  private plants() {
    const N = 10, S = 160, kinds: PlantKind[] = ['pine', 'oak', 'cactus', 'rock', 'bush', 'dead'], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (const k of kinds) {
      const geo = this.plantGeo(k), by = new Map<number, typeof this.w.plants>();
      for (const p of this.w.plants) if (p.k === k) { const id = Math.floor((p.x + 800) / S) * N + Math.floor((p.z + 800) / S); const l = by.get(id); if (l) l.push(p); else by.set(id, [p]); }
      for (const [id, l] of by) {
        const im = new THREE.InstancedMesh(geo, this.foliage, l.length);
        l.forEach((p, i) => { const s = p.s * (k === 'pine' ? 1.25 : 1); m.compose(new THREE.Vector3(p.x, this.y(p.x, p.z) - 0.12, p.z), q.setFromAxisAngle(up, p.rot), new THREE.Vector3(s, s * (0.9 + (p.rot % 0.3)), s)); im.setMatrixAt(i, m); const v = 0.86 + (p.rot / 6.28) * 0.26; im.setColorAt(i, c.setRGB(v, v, v * 0.97)); });
        im.castShadow = k !== 'bush'; im.receiveShadow = true; im.computeBoundingSphere();
        this.group.add(im);
        this.chunks.push({ o: im, x: (Math.floor(id / N) + 0.5) * S - 800, z: ((id % N) + 0.5) * S - 800, near: k === 'bush' });
      }
    }
  }
  setGrass(n: number) {
    if (this.grass) { this.group.remove(this.grass); this.grass.dispose(); this.grass = undefined; }
    this.grassAt.set(1e9, 1e9);
    if (!n) return;
    const pos: number[] = [], cl: number[] = [];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, dx = Math.cos(a) * 0.022, dz = Math.sin(a) * 0.022, ox = Math.sin(a * 2) * 0.13, oz = Math.cos(a * 3) * 0.13, h = 0.2 + (i % 4) * 0.075; pos.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox + Math.sin(a) * 0.16, h, oz + Math.cos(a) * 0.16); cl.push(0.55, 0.5, 0.36, 0.55, 0.5, 0.36, 1, 0.95, 0.72); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    this.grass = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), n);
    this.grass.frustumCulled = false; this.grass.receiveShadow = true;
    this.group.add(this.grass);
  }
  private layGrass(px: number, pz: number) {
    const gr = this.grass;
    if (!gr || Math.hypot(px - this.grassAt.x, pz - this.grassAt.y) < 7) return;
    this.grassAt.set(px, pz);
    const R = 46, st = (R * 2) / Math.sqrt(gr.count), m = new THREE.Matrix4(), c = new THREE.Color(), T = this.w.terrain;
    let i = 0;
    const g0 = Math.floor((px - R) / st), g1 = Math.floor((pz - R) / st), n = Math.floor(Math.sqrt(gr.count));
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const ix = g0 + a, iz = g1 + b, x = (ix + hash2(ix, iz, 1)) * st, z = (iz + hash2(ix, iz, 2)) * st, dens = noise2(x / 16, z / 16, 31);
      let s = 0.7 + hash2(ix, iz, 3) * 0.9;
      if (T.roadAt(x, z) < 4.5 || T.riverAt(x, z) < 13 || dens < 0.36 || Math.hypot(x - px, z - pz) > R || (this.w.poiAt(x, z, -12) && dens < 0.62) || this.w.col.floorAt(x, z) !== undefined) s = 0;
      m.makeRotationY(hash2(ix, iz, 4) * 6.28).scale(new THREE.Vector3(s, s, s)).setPosition(x, s ? T.height(x, z) - 0.02 : -50, z);
      gr.setMatrixAt(i, m);
      const e = clamp(x / 420, 0, 1); gr.setColorAt(i++, c.setRGB(lerp(0.62, 0.8, e) + dens * 0.15, lerp(0.62, 0.56, e) + dens * 0.1, 0.3));
    }
    while (i < gr.count) gr.setMatrixAt(i++, m.makeScale(0, 0, 0));
    gr.instanceMatrix.needsUpdate = true; if (gr.instanceColor) gr.instanceColor.needsUpdate = true;
  }
  private lampGlow() {
    const g = new THREE.BufferGeometry().setFromPoints(this.lamps);
    this.glow = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture(), color: 0xffb45a, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.group.add(this.glow);
  }
  update(px: number, pz: number, view: number, night: number, inside: string | undefined, t: number) {
    this.water.value = t;
    for (const c of this.chunks) c.o.visible = dist2(c.x, c.z, px, pz) < view * (c.near ? 0.5 : 1) + 145;
    for (const c of this.crops) { const d = dist2(c.x, c.z, px, pz); c.im.geometry = d < this.cropNear ? c.hi : c.lo; c.im.castShadow = c.tall && d < 45; }
    for (const [id, r] of this.roofs) if (id === inside) r.visible = false; // chunk petlja iznad vraća vidljivost
    this.vanes.forEach((v, i) => (v.rotation.z = -t * (0.8 + i * 0.13)));
    this.layGrass(px, pz);
    this.glass.color.setRGB(lerp(0.16, 1, night), lerp(0.2, 0.72, night), lerp(0.24, 0.34, night));
    (this.glow.material as THREE.PointsMaterial).opacity = night * 0.85;
  }
}
/** Crtana karta iz istog heightfielda, cesta i zgrada kao svijet (1 px = 2 m). */
export function paintMap(w: World): HTMLCanvasElement {
  const S = 800, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!, im = x.createImageData(S, S), T = w.terrain;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const wx = i * 2 - 799, wz = j * 2 - 799, h = T.height(wx, wz), sh = clamp((h - T.height(wx + 5, wz + 5)) * 0.09, -0.32, 0.32), rv = T.riverAt(wx, wz), e = clamp(h / 34, 0, 1), g = hash2(i, j, 1) * 6;
    let r = lerp(219, 190, e), gg = lerp(199, 160, e), b = lerp(158, 112, e);
    if (rv < 10) { r = 108; gg = 150; b = 150; } else if (rv < 13) { r = 90; gg = 110; b = 100; }
    const k = 1 + sh, q = (j * S + i) * 4;
    im.data[q] = r * k - g; im.data[q + 1] = gg * k - g; im.data[q + 2] = b * k - g; im.data[q + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const u = (v: number) => (v + 800) / 2;
  x.lineCap = x.lineJoin = 'round';
  for (const [lw, st] of [[4.2, '#6b4a30'], [2.4, '#f1e2ba']] as const) for (const r of ROADS) { x.lineWidth = lw; x.strokeStyle = st; x.beginPath(); r.forEach(([a, b], i) => (i ? x.lineTo(u(a), u(b)) : x.moveTo(u(a), u(b)))); x.stroke(); }
  x.fillStyle = '#5b3a24';
  for (const p of w.plants) if (p.k === 'pine') { x.fillStyle = 'rgba(66,86,52,.55)'; x.beginPath(); x.moveTo(u(p.x), u(p.z) - 2.6); x.lineTo(u(p.x) + 1.8, u(p.z) + 1.4); x.lineTo(u(p.x) - 1.8, u(p.z) + 1.4); x.fill(); }
  for (const b of BUILDINGS) { const s = b.door === 'e' || b.door === 'w', bw = (s ? b.d : b.w) / 2, bd = (s ? b.w : b.d) / 2; x.fillStyle = b.enter ? '#7a2f22' : '#5b4330'; x.fillRect(u(b.x) - bw / 2, u(b.z) - bd / 2, bw, bd); }
  x.strokeStyle = '#3a2a1c'; x.lineWidth = 1; for (const [, x0, z0, x1, z1, tall] of FENCES) if (tall) { x.beginPath(); x.moveTo(u(x0), u(z0)); x.lineTo(u(x1), u(z1)); x.stroke(); }
  return c;
}
