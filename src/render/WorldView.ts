import * as THREE from 'three';
import { hash2, noise2 } from '../core/rng';
import { clamp, dist2, lerp, smooth } from '../core/math';
import { BUILDINGS, FENCES, FIELDS, furnOf, L, buildingById, doorYaw, type Building, type Furn, type Prop } from '../world/layout';
import type { PlantKind, World } from '../world/World';
import { regionMix } from '../world/outlands';
import { BRIDGES, CREEKS, POIS, RAIL, RIVER, ROADS, WORLD } from '../world/worldDefinition';
import { CHANGES, changeKey } from '../content/changes';
import type { GameState } from '../state';
import { COUNTY_ROADS, JUNCTIONS, STREETS, STREET_WIDTH } from '../world/streets';
import { Geo, MAT, glowTexture, signTexture } from './geo';
import { grassGeo, leafMaterial, plantGeo } from './flora';
import { ceiling, holes, openRoof, room, roomBox, styleOf, wallSide } from './interior';
import { NOISE, allMaterials, light, litMaterial, setRoom, surfaceMaterial, wind, type Shader } from './material';

const col = (h: number) => new THREE.Color(h);
export interface Quality { shadows: number; ratio: number; view: number; grass: number; particles: number; /** Distance of the detailed character models. */ detail: number; /** Range in which streets are built with every detail; beyond it buildings are simple shapes. */ street: number; /** Local lights, relief, reflected sky and texture size. */ lights: number; bump: number; env: boolean; tex: 256 | 512 }
export const QUALITY: Record<'low' | 'medium' | 'high', Quality> = {
  low: { shadows: 0, ratio: 0.85, view: 300, grass: 0, particles: 0.4, detail: 16, street: 85, lights: 3, bump: 0, env: false, tex: 256 },
  medium: { shadows: 1024, ratio: 1.25, view: 480, grass: 5200, particles: 0.8, detail: 32, street: 125, lights: 5, bump: 0.8, env: true, tex: 512 },
  high: { shadows: 2048, ratio: 2, view: 700, grass: 11000, particles: 1, detail: 36, street: 165, lights: 6, bump: 1, env: true, tex: 512 },
};

const win2 = (g: Geo, gl: Geo, x: number, wy: number, z: number, trim: number) => { const o = Math.sign(x); g.box(x + o * 0.13, wy, z, 0.1, 1.5, 1.26, trim); gl.box(x + o * 0.17, wy, z, 0.06, 1.25, 1, 0xffffff); g.box(x + o * 0.2, wy, z, 0.05, 1.25, 0.06, trim); };
/** Paint and timber that have stood in the sun: hues calm down toward the grey of old boards. */
const AGE = new THREE.Color(0x8b7f6f), TMP = new THREE.Color();
const aged = (c: number, k = 0.34) => TMP.set(c).lerp(AGE, k).multiplyScalar(0.94).getHex();
interface Cell { x: number; z: number; b: Building[]; p: Prop[]; f: (typeof FENCES)[number][]; bridges: (typeof BRIDGES)[number][]; level: 0 | 1 | 2; g?: THREE.Group; lamps: THREE.Vector3[]; fires: THREE.Vector3[]; chimneys: THREE.Vector3[]; vanes: THREE.Object3D[] }
/** Props large enough to matter in the distance. */
const BIG = new Set(['watertower', 'windmill', 'headframe', 'tower', 'tent', 'wagon', 'pole', 'appletree', 'tree', 'pinetree', 'stand', 'outhouse', 'scaffold', 'cratestack', 'logpile', 'railcar', 'engine', 'watertank', 'crane', 'stones', 'ruin', 'hay', 'lamp', 'campfire', 'arch', 'spring', 'snag', 'bones']);
/** Statični dio scene, izgrađen iz istih podataka kao kolizije. */
export class WorldView {
  readonly group = new THREE.Group();
  lamps: THREE.Vector3[] = [];
  fires: THREE.Vector3[] = [];
  chimneys: THREE.Vector3[] = [];
  readonly glass = new THREE.MeshBasicMaterial({ color: 0x3a4650 });
  readonly water: { value: number } = { value: 0 };
  readonly gates = new Map<string, THREE.Object3D>();
  /** Lamp chimneys and stove doors indoors: always alight. */
  readonly bulb = new THREE.MeshBasicMaterial({ color: 0xffd08a });
  /** Real panes: you can see through them both ways, and lamplight warms them after dark. */
  readonly pane = new THREE.MeshStandardMaterial({ color: 0x8fa3a6, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, emissive: 0xffa850, emissiveIntensity: 0 });
  private paneGeo = new Geo();
  /** Hanging lamps of the rooms that are built right now. */
  readonly roomLamps = new Map<string, THREE.Vector3[]>();
  private wood = surfaceMaterial();
  private plain = this.wood;
  private vanes: THREE.Object3D[] = []; private vaneGeo: THREE.BufferGeometry;
  private chunks: { o: THREE.Object3D; x: number; z: number; near: boolean }[] = [];
  /** Terrain, vegetation and rails: made the first time they come into view, released far behind. */
  private lazy: { x: number; z: number; near: boolean; make: () => THREE.Object3D[]; o?: THREE.Object3D[]; vis?: boolean }[] = [];
  /** 64 m cells of buildings, props and fences. */
  private cells: Cell[] = [];
  private interiors = new Map<string, THREE.Object3D[]>();
  streetRange = 125; treeRange = 130;
  private glow!: THREE.Points;
  private grass: THREE.InstancedMesh | undefined;
  private grassAt = new THREE.Vector2(1e9, 1e9);

  constructor(private w: World) {
    this.vaneGeo = this.vane(); this.terrain(); this.river(); this.structures(); this.fields(); this.plants(); this.rails(); this.lampGlow();
  }
  private y(x: number, z: number) { return this.w.terrain.height(x, z); }

  private terrain() {
    const T = this.w.terrain, n = T.n, seg = 50, chunks = (n - 1) / seg;
    // Earth, grass, leaf litter and rock are blended per pixel from the same baked surfaces as the buildings; `sp` holds their shares
    const compile = (s: Shader) => {
      s.uniforms['uSurf'] = light.uSurf; s.uniforms['uBump'] = light.uBump;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 sp;varying vec3 vSp,vGn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSp=sp;vGn=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
uniform mediump sampler2DArray uSurf;uniform float uBump;varying vec3 vSp,vGn;float tH;
vec4 tx(vec2 u,float l){return texture(uSurf,vec3(u,l));}
vec4 tl(vec2 p,float l,float k){return mix(tx(p*k,l),tx(p.yx*k*.37+.31,l),smoothstep(.3,.7,vn(p*.13)));}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec2 gp=vWp.xz;vec4 ge=tl(gp,10.,.36),gg=tl(gp,14.,.5),gl=tl(gp,13.,.8);vec3 an=abs(vGn);vec4 gr=an.x>an.z?tx(vWp.zy*.17,11.):tx(vWp.xy*.17,11.);gr=mix(gr,tx(gp*.2,11.),smoothstep(.75,.95,an.y));
vec4 wg=vec4(max(0.,1.-vSp.x-vSp.y-vSp.z),vSp)+vec4(ge.a,gg.a,gr.a,gl.a)*.55;wg*=vec4(max(0.,1.-vSp.x-vSp.y-vSp.z),vSp);float gm=max(max(wg.x,wg.y),max(wg.z,wg.w));wg=pow(max(wg-gm*.45,0.),vec4(1.5));wg/=dot(wg,vec4(1.))+1e-5;
vec4 gc=ge*wg.x+gg*wg.y+gr*wg.z+gl*wg.w;tH=gc.a;float far=smoothstep(60.,260.,distance(vWp,cameraPosition));
diffuseColor.rgb*=mix(gc.rgb*4.,vec3(1.),far*.6)*(.8+.22*vn(gp*.045)+.18*vn(gp*.31));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=1.-uWet*(.45+.25*vn(gp*.4));')
        .replace('#include <normal_fragment_maps>', `if(uBump>0.){float bk=uBump*(1.-smoothstep(9.,38.,length(vViewPosition)));if(bk>.01){float hx=dFdx(tH),hy=dFdy(tH);vec3 sp=-vViewPosition,px=dFdx(sp),py=dFdy(sp),R1=cross(py,normal),R2=cross(normal,px);float dt=dot(px,R1);normal=normalize(abs(dt)*normal-sign(dt)*(hx*R1+hy*R2)*bk*.05);}}`);
    };
    const share = (x: number, z: number, i: number, j: number): [number, number, number] => {
      const rd = T.road[j * n + i]!, rv = T.river[j * n + i]!, sl = T.slope(x, z), p = this.w.poiAt(x, z), east = clamp((x - 40) / 380, 0, 1) * clamp((z + 380) / 280, 0, 1) * (1 - smooth(780, 1000, z) * (1 - smooth(380, 660, x))), k = noise2(x / 38, z / 38, 23), q = regionMix(x, z), far = q.north + q.hollow + q.longgrass + q.riverlands + q.plains + q.redstone;
      const rock = smooth(0.42, 0.85, sl), bare = Math.max(smooth(8, 3.5, rd), smooth(18, 13, rv), p ? smooth(p.r, p.r * 0.72, dist2(x, z, p.x, p.z)) * 0.8 : 0), leaf = lerp(clamp((-z - 250) / 420, 0, 1), q.north + q.hollow * 0.6 + q.riverlands * 0.35, Math.min(1, far)) * smooth(0.45, 0.7, noise2(x / 120, z / 120, this.w.seed + 40)) * (1 - bare) * (1 - rock);
      const grass = clamp(0.85 - lerp(east, q.redstone * 0.9 + q.plains * 0.16 + q.hollow * 0.3 - q.longgrass * 0.15 - q.riverlands * 0.2, Math.min(1, far)) * 1.25 + (k - 0.5) * 1.1 + (rv < 70 ? 0.35 : 0), 0, 1) * (1 - bare) * (1 - rock) * (1 - leaf);
      return [grass, rock, leaf];
    };
    const plainMat = litMaterial({ vertexColors: true, roughness: 1 }, 'ground', compile);
    const rock = col(0x9a5236), rock2 = col(0xc07a4e), dry = col(0xb99a5c), green = col(0x7d8a4a), pine = col(0x5f7044), road = col(0xc9a673), sand = col(0xcdb07c), wet = col(0x6d6a48), red = col(0xb4714a), straw = col(0xd2b468), lush = col(0x74884a), alpine = col(0x8d9068), frost = col(0xdfe4e2), c = new THREE.Color();
    const tint = new THREE.Color(), add = new THREE.Color();
    const color = (i: number, j: number) => {
      const x = i * T.cell - WORLD.half, z = j * T.cell - WORLD.half, h = T.h[j * n + i]!, rd = T.road[j * n + i]!, rv = T.river[j * n + i]!;
      const south = smooth(780, 1000, z) * (1 - smooth(380, 660, x)), sl = T.slope(x, z), nn = noise2(x / 60, z / 60, 5), east = clamp((x - 40) / 380, 0, 1) * clamp((z + 380) / 280, 0, 1) * (1 - south), north = clamp((-z - 140) / 420, 0, 1);
      c.copy(dry).lerp(green, clamp(0.55 - east * 0.6 + (nn - 0.5) * 0.9, 0, 0.85)).lerp(pine, north * 0.7).lerp(red, east * (0.55 + nn * 0.3));
      if (south) c.lerp(green, south * 0.35); if (z < -840) c.lerp(pine, 0.35);
      const q = regionMix(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > 1440) { const m = Math.min(1, q.north + q.hollow + q.longgrass + q.riverlands + q.plains + q.redstone); tint.copy(dry).multiplyScalar(1 - m).add(add.copy(pine).multiplyScalar(q.north)).add(add.copy(alpine).multiplyScalar(q.hollow)).add(add.copy(straw).multiplyScalar(q.longgrass * 0.94 + q.plains)).add(add.copy(lush).multiplyScalar(q.riverlands)).add(add.copy(red).multiplyScalar(q.redstone)); c.lerp(tint, m * 0.86).lerp(green, (nn - 0.35) * 0.3 * (q.longgrass + q.north + q.riverlands)); if (q.hollow) c.lerp(frost, q.hollow * smooth(46, 78, h + (nn - 0.5) * 16) * (1 - smooth(0.55, 0.9, sl)) * 0.9); }
      if (rv < 60) c.lerp(green, 0.6 * (1 - rv / 60));
      if (rv < 17) c.lerp(h < -0.9 ? wet : sand, 0.85);
      const p = this.w.poiAt(x, z); if (p) c.lerp(sand, 0.5 * smooth(p.r, p.r * 0.5, dist2(x, z, p.x, p.z)));
      if (sl > 0.5) c.lerp(Math.sin(h * 1.15 + nn * 3) > 0.1 ? rock2 : rock, smooth(0.5, 0.95, sl));
      if (rd < 7) c.lerp(road, smooth(7, 2.5, rd) * 0.85);
      return c;
    };
    const make = (ci: number, cj: number) => (): THREE.Object3D[] => {
      const map = this.roadTexture(ci * 200 - WORLD.half, cj * 200 - WORLD.half), mat = map ? litMaterial({ vertexColors: true, roughness: 1, map }, 'ground', compile) : plainMat;
      const pos: number[] = [], nor: number[] = [], cl: number[] = [], uv: number[] = [], sp: number[] = [], idx: number[] = [], s1 = seg + 1;
      for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
        const gi = ci * seg + i, gj = cj * seg + j, x = gi * T.cell - WORLD.half, z = gj * T.cell - WORLD.half;
        pos.push(x, T.h[gj * n + gi]!, z);
        const hx = T.h[gj * n + Math.min(n - 1, gi + 1)]! - T.h[gj * n + Math.max(0, gi - 1)]!, hz = T.h[Math.min(n - 1, gj + 1) * n + gi]! - T.h[Math.max(0, gj - 1) * n + gi]!, l = Math.hypot(hx, 8, hz);
        nor.push(-hx / l, 8 / l, -hz / l);
        const k = color(gi, gj); cl.push(k.r, k.g, k.b); uv.push(i / seg, 1 - j / seg); sp.push(...share(x, z, gi, gj));
        if (i < seg && j < seg) { const a = j * s1 + i, b = a + 1, d = a + s1, e = d + 1; idx.push(a, d, b, b, d, e); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('sp', new THREE.Float32BufferAttribute(sp, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
      return [m];
    };
    for (let cj = 0; cj < chunks; cj++) for (let ci = 0; ci < chunks; ci++) this.lazy.push({ x: (ci + 0.5) * 200 - WORLD.half, z: (cj + 0.5) * 200 - WORLD.half, near: false, make: make(ci, cj) });
  }
  /** Kolotrazi i rubovi cesta u visokoj rezoluciji; iste točke kao kolizije i karta. */
  private roadTexture(x0: number, z0: number): THREE.Texture | undefined {
    const M = 200, edge = 9, hit = ([ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) => Math.min(ax, bx) < x0 + M + edge && Math.max(ax, bx) > x0 - edge && z0 + M + edge > Math.min(az, bz) && !(Math.max(az, bz) < z0 - edge);
    const segs: [readonly [number, number], readonly [number, number], number][] = []; let town = false;
    for (const s of STREETS) for (let i = 0; i < s.pts.length - 1; i++) if (hit(s.pts[i]!, s.pts[i + 1]!)) { segs.push([s.pts[i]!, s.pts[i + 1]!, STREET_WIDTH[s.type]]); town = true; }
    for (const r of [...ROADS.slice(0, 12), ...COUNTY_ROADS.map((q) => q.pts)]) for (let i = 0; i < r.length - 1; i++) if (hit(r[i]!, r[i + 1]!)) segs.push([r[i]!, r[i + 1]!, 5.6]);
    const rail: typeof segs = []; for (let i = 0; i < RAIL.length - 1; i++) if (hit(RAIL[i]!, RAIL[i + 1]!)) rail.push([RAIL[i]!, RAIL[i + 1]!, 4]);
    if (!segs.length && !rail.length) return undefined;
    const S = town ? 512 : 256, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d')!, k = S / M;
    x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round';
    const line = (l: typeof segs, off: number, wide: (w: number) => number, st: string) => {
      x.strokeStyle = st;
      for (const [[ax, az], [bx, bz], w] of l) { const L = dist2(ax, az, bx, bz), o = off * (w / 5.6), nx = (-(bz - az) / L) * o, nz = ((bx - ax) / L) * o; x.lineWidth = wide(w) * k; x.beginPath(); x.moveTo((ax + nx - x0) * k, (az + nz - z0) * k); x.lineTo((bx + nx - x0) * k, (bz + nz - z0) * k); x.stroke(); }
    };
    line(rail, 0, () => 4.4, 'rgba(150,140,128,.95)');
    line(segs, 0, (w) => w * 1.42, 'rgba(255,240,215,.35)'); line(segs, 0, (w) => w, 'rgba(255,246,228,.75)'); line(segs, -1, () => 0.9, 'rgba(150,110,75,.45)'); line(segs, 1, () => 0.9, 'rgba(150,110,75,.45)');
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  /**
   * River and creeks: a strip in nine columns that knows its depth and its own direction, so the bed shows through near the
   * banks, the middle is dark, ripples run downstream and the surface takes the colour of the sky at a flat angle.
   */
  private river() {
    const pos: number[] = [], idx: number[] = [], wet: number[] = [], N = 9;
    for (const [line, half, y] of [[RIVER, 21, WORLD.waterY], ...CREEKS.map((c) => [c.pts, 21 / c.w, WORLD.waterY - 0.02] as const)] as const) {
      const base = pos.length / 3, long = line.reduce((s, p, i) => s + (i ? dist2(p[0], p[1], line[i - 1]![0], line[i - 1]![1]) : 0), 0), P = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', line === RIVER ? 0.5 : 0.2).getPoints(Math.round(long / 7)); let run = 0;
      P.forEach((p, i) => {
        const a = P[Math.max(0, i - 1)]!, b = P[Math.min(P.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; if (i) run += dist2(p.x, p.z, a.x, a.z);
        for (let c = 0; c < N; c++) { const o = (1 - (2 * c) / (N - 1)) * half, x = p.x + nx * o, z = p.z + nz * o; pos.push(x, y, z); wet.push(Math.max(-0.4, y - this.w.terrain.height(x, z)), run, o); }
        if (i) for (let c = 1; c < N; c++) { const k = base + i * N + c; idx.push(k - N - 1, k - N, k - 1, k - 1, k - N, k); }
      });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aWet', new THREE.Float32BufferAttribute(wet, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, shininess: 210, specular: 0xb8b0a0, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.uniforms['uT'] = this.water;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aWet;varying vec3 vWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet=aWet;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWet;uniform float uT;
${NOISE}
float wave(vec2 p){return vn(vec2(p.x*.42-uT*.55,p.y*.8))*.5+vn(vec2(p.x*1.15-uT*1.25+7.,p.y*1.9+uT*.12))*.32+vn(vec2(p.x*3.1-uT*1.9,p.y*4.3-uT*.4))*.18;}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec2 wp=vWet.yz;float dp=vWet.x+(vn(wp*.35)-.5)*.22,wv=wave(wp),fade=1./(1.+dot(vViewPosition,vViewPosition)*.0009),e=.22;
vec2 gr=vec2(wave(wp+vec2(e,0.))-wv,wave(wp+vec2(0.,e))-wv)*fade;
diffuseColor.rgb=mix(vec3(.23,.2,.115),vec3(.034,.07,.058),smoothstep(.05,1.5,dp));
float foam=smoothstep(.3,.04,dp)*smoothstep(.5,.72,vn(wp*vec2(1.1,1.6)-vec2(uT*.35,0.)))+smoothstep(.76,.84,wv)*.1*fade;
diffuseColor.rgb+=foam*vec3(.34,.36,.33);diffuseColor.a=clamp(smoothstep(-.02,.16,dp)*(.6+.36*smoothstep(.1,1.1,dp)),0.,1.);`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(normal+(viewMatrix*vec4(gr.x,0.,gr.y,0.)).xyz*.62);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef USE_FOG
{float c=clamp(dot(normal,normalize(vViewPosition)),0.,1.),fr=.03+.9*pow(1.-c,4.2);vec3 sk=mix(fogColor,fogColor*vec3(.5,.68,.98),smoothstep(.05,.6,c+gr.x*.8));totalEmissiveRadiance+=sk*fr*.92;diffuseColor.rgb*=1.-fr;diffuseColor.a=max(diffuseColor.a,fr*smoothstep(-.02,.1,dp));}
#endif`);
    };
    const o = new THREE.Mesh(g, m); o.receiveShadow = true;
    this.group.add(o);
  }

  /* ── Zgrade i rekviziti ── */
  private structures() {
    const S = 64, by = new Map<string, Cell>(), at = (x: number, z: number) => { const i = Math.floor(x / S), j = Math.floor(z / S), k = i + ':' + j; let c = by.get(k); if (!c) { c = { x: (i + 0.5) * S, z: (j + 0.5) * S, b: [], p: [], f: [], bridges: [], level: 0, lamps: [], fires: [], chimneys: [], vanes: [] }; by.set(k, c); } return c; };
    for (const b of BUILDINGS) at(b.x, b.z).b.push(b);
    for (const p of this.w.props) if (p.k !== 'tree' && p.k !== 'pinetree') at(p.x, p.z).p.push(p);
    for (const f of FENCES) if (f[6]) { const g = new Geo(); this.fence(g, f[1], f[2], f[3], f[4], f[5], true); const m = new THREE.Mesh(g.build(), this.wood); m.castShadow = true; this.gates.set(f[6], m); this.group.add(m); } else at((f[1] + f[3]) / 2, (f[2] + f[4]) / 2).f.push(f);
    for (const b of BRIDGES) at((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2).bridges.push(b);
    this.cells = [...by.values()];
  }
  private sink: Pick<Cell, 'lamps' | 'fires' | 'chimneys' | 'vanes'> = { lamps: [], fires: [], chimneys: [], vanes: [] };
  private clearCell(c: Cell) {
    if (c.g) { this.group.remove(c.g); c.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry !== this.vaneGeo) m.geometry.dispose(); }); delete c.g; }
    for (const b of c.b) this.dropInterior(b.id);
    c.lamps = []; c.fires = []; c.chimneys = []; c.vanes = []; c.level = 0;
  }
  private dropInterior(id: string) { for (const o of this.interiors.get(id) ?? []) { this.group.remove(o); (o as THREE.Mesh).geometry.dispose(); } this.interiors.delete(id); this.roomLamps.delete(id); }
  /** Level 2 has every shutter and railing; level 1 keeps the silhouette, colours and lit windows. */
  private buildCell(c: Cell, level: 1 | 2) {
    this.clearCell(c);
    const group = new THREE.Group(), wood = new Geo(), plain = new Geo(), glass = new Geo(), full = level === 2; plain.mat = MAT.plain;
    this.sink = c; this.into = group; this.paneGeo = new Geo();
    for (const b of c.b) if (full) { this.building(b, wood, glass); if (b.sign) group.add(this.sign(b)); } else this.shell(b, wood, glass);
    for (const q of c.p) if (full || BIG.has(q.k)) { wood.mat = MAT.plank; plain.mat = MAT.plain; this.prop(q, wood, plain, glass); if (full && (q.k === 'streetsign' || q.k === 'signpost')) group.add(q.k === 'signpost' ? this.wayPost(q) : this.streetSign(q));  }
    wood.mat = MAT.plank;
    for (const [, x0, z0, x1, z1, tall] of c.f) if (full || tall) this.fence(wood, x0, z0, x1, z1, tall, false);
    for (const b of c.bridges) this.bridge(wood, b);
    wood.root.identity(); plain.root.identity();
    for (const [g, m] of [[wood, this.wood], [plain, this.plain], [glass, this.glass]] as const) if (!g.empty) { const o = new THREE.Mesh(g.build(), m); o.castShadow = full && m !== this.glass; o.receiveShadow = true; group.add(o); }
    if (!this.paneGeo.empty) { const o = new THREE.Mesh(this.paneGeo.build(), this.pane); o.renderOrder = 3; group.add(o); }
    const gm = this.grounding(c.b, full ? c.p : []); if (gm) group.add(gm);
    c.g = group; c.level = level; this.group.add(group);
  }
  private into!: THREE.Group;
  /** Linings, ceiling, lamps and furniture are made for houses the player is close to, well before the door. */
  private interior(b: Building) {
    const g = new Geo(), gl = new Geo(), root = new THREE.Matrix4().makeRotationY(doorYaw[b.door]).setPosition(b.x, this.y(b.x, b.z), b.z), out: THREE.Object3D[] = [];
    g.root.copy(root); gl.root.copy(root); for (const f of furnOf(b)) this.furn(g, gl, f, b);
    this.roomLamps.set(b.id, room(b, g, gl).map((q) => new THREE.Vector3(...q).applyMatrix4(root)));
    for (const [q, m] of [[g, this.wood], [gl, this.bulb]] as const) if (!q.empty) { const o = new THREE.Mesh(q.build(), m); o.receiveShadow = true; o.castShadow = q === g; this.group.add(o); out.push(o); }
    this.interiors.set(b.id, out);
  }
  /** Distant version of a building. */
  private shell(b: Building, g: Geo, gl: Geo) {
    const y = this.y(b.x, b.z), root = new THREE.Matrix4().makeRotationY(doorYaw[b.door]).setPosition(b.x, y, b.z), { w, d, h } = b, trim = aged(b.trim, 0.2), hw = w / 2, hd = d / 2, c = aged(b.color), roofC = this.roofColor(b);
    g.root.copy(root); gl.root.copy(root);
    g.use(this.wallMat(b)).bx(0, -1.2, 0, w + 0.3, 1.22, d + 0.3, 0x8d8272).bx(0, 0, 0, w, h, d, c).use(MAT.paint).bx(0, 0.1, hd + 0.04, Math.min(b.doorW, 3), 2.3, 0.1, trim);
    for (const x of [-hw * 0.6, hw * 0.6]) for (let f = 0; f < b.floors; f++) { g.box(x, 1.7 + f * 2.9, hd + 0.04, 1.26, 1.5, 0.08, trim); gl.box(x, 1.7 + f * 2.9, hd + 0.09, 1, 1.25, 0.05, 0xffffff); }
    for (const s of [-1, 1]) gl.box(s * (hw + 0.03), 1.7, 0, 0.05, 1.2, 1, 0xffffff);
    if (this.porch(b)) g.use(MAT.shingle).box(0, 2.86, hd + 1.15, w + 0.6, 0.12, 2.5, roofC, { rx: 0.13 }).use(MAT.paint).bx(-hw + 0.1, 0, hd + 2, 0.15, 2.72, 0.15, trim).bx(hw - 0.1, 0, hd + 2, 0.15, 2.72, 0.15, trim);
    this.roof(b, g, g, roofC, this.wallMat(b));
    if (b.kind === 'church') g.use(MAT.paint).bx(0, h, hd - 1.6, 2.8, 4.6, 2.8, c).cyl(0, h + 6.1, hd - 1.6, 0.05, 2.1, 2.8, 0x4a4f50, { ry: Math.PI / 4 }, 4);
  }
  private porch(b: Building) { return !['mine', 'stable', 'church', 'shed', 'warehouse', 'barracks', 'sawmill', 'smithy', 'depot'].includes(b.kind); }
  private roofColor(b: Building) { return b.kind === 'church' ? 0x4a4f50 : (b.style === 'brick' ? [0x4a4744, 0x5a4a42, 0x454b50, 0x53443c] : b.style === 'log' ? [0x4c4436, 0x57503a, 0x5a4634, 0x4a4a3c] : b.style === 'dock' ? [0x56605f, 0x5f5a50, 0x6b5848, 0x4c565a] : [0x5a4030, 0x6b4a35, 0x50473c, 0x74503a])[Math.floor(hash2(b.x, b.z, 2) * 4)]!; }
  private wallMat(b: Building) {
    if (b.style) return { brick: MAT.brick, log: MAT.plank, workshop: MAT.plank, barn: MAT.plank, dock: hash2(b.x, b.z, 5) > 0.5 ? MAT.plank : MAT.paint, shopfront: MAT.paint, cottage: hash2(b.x, b.z, 5) > 0.7 ? MAT.plank : MAT.paint }[b.style];
    const raw = ['stable', 'warehouse', 'shed', 'mine', 'barracks'].includes(b.kind) || (b.kind === 'deco' && hash2(b.x, b.z, 5) > 0.62);
    return b.id === 'd_bank' ? MAT.brick : b.kind === 'sheriff' ? MAT.stone : raw ? MAT.plank : MAT.paint;
  }
  /** False front, gable or hipped roof; `r` takes the roof itself, `g` the walls that rise into it. */
  private roof(b: Building, g: Geo, r: Geo, roofC: number, wall: number) {
    const { w, d, h } = b, trim = aged(b.trim, 0.2), hw = w / 2, hd = d / 2, c = aged(b.color), dark = new THREE.Color(c).multiplyScalar(0.8).getHex();
    r.use(MAT.shingle); g.use(wall);
    if (b.roof === 'front') {
      r.use(MAT.shingle).box(0, h + 0.2, -0.1, w + 0.3, 0.16, d + 0.3, roofC, { rx: -0.05 });
      g.use(wall).bx(0, h, hd + 0.14, w + 0.5, 1.9, 0.22, c).bx(0, h + 1.85, hd + 0.16, w + 0.9, 0.18, 0.45, trim).bx(0, h - 0.12, hd + 0.18, w + 0.6, 0.14, 0.34, trim);
      const v = b.style ? Math.floor(hash2(b.x, b.z, 12) * 3) : w > 11 ? 0 : 3;
      if (v === 0) g.bx(0, h + 1.9, hd + 0.14, w * 0.4, 0.55, 0.2, c).bx(0, h + 2.42, hd + 0.16, w * 0.4 + 0.3, 0.14, 0.4, trim);
      else if (v === 1) g.gable(0, h + 2, hd + 0.14, w * 0.7, 0.9, 0.2, c).box(-w * 0.175, h + 2.48, hd + 0.16, w * 0.35 + 0.3, 0.12, 0.36, trim, { rz: Math.atan2(0.9, w * 0.35) }).box(w * 0.175, h + 2.48, hd + 0.16, w * 0.35 + 0.3, 0.12, 0.36, trim, { rz: -Math.atan2(0.9, w * 0.35) });
      else if (v === 2) for (const s of [-1, 0, 1]) g.bx(s * w * 0.42, h + 1.95, hd + 0.16, 0.5, 0.45, 0.4, trim);
    } else if (b.roof === 'hip') {
      const rh = Math.min(w, d) * 0.3; r.use(MAT.shingle).hip(0, h, 0, w + 1, rh, d + 1, roofC); r.use(MAT.paint).box(0, h + 0.02, 0, w + 1.04, 0.14, d + 1.04, trim);
    } else {
      const rh = w * 0.3, a = Math.atan2(rh, hw), sl = Math.hypot(rh, hw) + 0.55;
      g.use(wall).gable(0, h, hd - 0.14, w, rh, 0.28, c).gable(0, h, -hd + 0.14, w, rh, 0.28, dark); r.use(MAT.shingle);
      for (const s of [-1, 1]) r.box(s * (hw / 2 + 0.16), h + rh / 2 - 0.03, 0, sl, 0.14, d + 1, roofC, { rz: -s * a });
      r.use(MAT.plank).box(0, h + rh + 0.06, 0, 0.3, 0.12, d + 1.02, trim); for (const s of [-1, 1]) for (const e of [-1, 1]) r.box(s * (hw / 2 + 0.16), h + rh / 2 + 0.02, e * (hd + 0.5), sl, 0.24, 0.07, trim, { rz: -s * a });
    }
  }
  private signTex = new Map<string, THREE.MeshStandardMaterial>();
  /** Corner post with the names of the two streets that meet there. */
  private streetSign(p: Prop): THREE.Mesh {
    const j = JUNCTIONS.reduce((a, b) => (dist2(b.x, b.z, p.x, p.z) < dist2(a.x, a.z, p.x, p.z) ? b : a));
    return this.boards(p, j.streets.slice(0, 2).map((s): [string, number, number] => { let dx = 1, dz = 0, bd = 1e9; for (let k = 0; k < s.pts.length - 1; k++) { const [ax, az] = s.pts[k]!, [bx, bz] = s.pts[k + 1]!, l = dist2(ax, az, bx, bz), t = clamp(((j.x - ax) * (bx - ax) + (j.z - az) * (bz - az)) / (l * l), 0, 1), d = dist2(j.x, j.z, ax + (bx - ax) * t, az + (bz - az) * t); if (d < bd) { bd = d; dx = (bx - ax) / l; dz = (bz - az) / l; } } return [s.name, dx, dz]; }), 2.78, 0);
  }
  /** County signpost: the two nearest settlements, each board pointing the way. */
  private wayPost(p: Prop): THREE.Mesh {
    const l = POIS.filter((q) => dist2(q.x, q.z, p.x, p.z) > q.r + 4).sort((a, b) => (a.kind === 'wild' ? 500 : a.kind === 'farm' ? 150 : 0) + dist2(a.x, a.z, p.x, p.z) - (b.kind === 'wild' ? 500 : b.kind === 'farm' ? 150 : 0) - dist2(b.x, b.z, p.x, p.z)).slice(0, 2);
    return this.boards(p, l.map((q): [string, number, number] => { const d = dist2(q.x, q.z, p.x, p.z); return [q.name, (q.x - p.x) / d, (q.z - p.z) / d]; }), 2.2, 0.86);
  }
  /** Lettered boards on a post, readable from both sides; `shift` slides a board toward where it points. */
  private boards(p: Prop, two: [string, number, number][], top: number, shift: number): THREE.Mesh {
    const key = two.map((s) => s[0]).join('|'); let mat = this.signTex.get(key);
    if (!mat) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 192; const x = c.getContext('2d')!;
      two.forEach(([name], i) => { x.fillStyle = i ? '#2f4a45' : '#3a2a1e'; x.fillRect(0, i * 96, 512, 96); x.strokeStyle = '#e6d6b2'; x.lineWidth = 5; x.strokeRect(7, i * 96 + 7, 498, 82); x.fillStyle = '#f4e8c9'; x.textAlign = 'center'; x.textBaseline = 'middle'; let q = 58; do { x.font = `700 ${q}px "Zilla Slab", Georgia, serif`; q -= 3; } while (x.measureText(name).width > 460 && q > 20); x.fillText(name, 256, i * 96 + 51); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mat = litMaterial({ map: t, roughness: 0.8 }, 'map'); this.signTex.set(key, mat);
    }
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], y = this.y(p.x, p.z);
    two.forEach(([, dx, dz], i) => {
      for (const f of [1, -1]) { const n = pos.length / 3, h = top - i * 0.36, W = 0.85, ux = dx * f, uz = dz * f, ox = -uz * 0.075 + dx * shift, oz = ux * 0.075 + dz * shift; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { pos.push(p.x + ux * a * W + ox, y + h + b * 0.16, p.z + uz * a * W + oz); uv.push((a + 1) / 2, 1 - (i + (1 - b) / 2) / 2); nor.push(-uz, 0, ux); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return new THREE.Mesh(g, mat);
  }
  private changes = ''; private added = new Set<Prop>();
  /** Props that exist because of the story: only the blocks they stand in are rebuilt, and only when something changed. */
  setChanges(s: GameState) {
    const key = changeKey(s); if (key === this.changes) return; this.changes = key;
    const S = 64, touched = new Set<Cell>();
    for (const c of this.cells) if (c.p.some((p) => this.added.has(p))) { c.p = c.p.filter((p) => !this.added.has(p)); touched.add(c); }
    this.added.clear();
    for (const q of CHANGES) { if (!q.if(s)) continue; const p: Prop = { k: q.k, x: q.x, z: q.z, rot: q.rot ?? 0, s: q.s ?? 1 }, x = (Math.floor(p.x / S) + 0.5) * S, z = (Math.floor(p.z / S) + 0.5) * S; let c = this.cells.find((o) => o.x === x && o.z === z); if (!c) this.cells.push((c = { x, z, b: [], p: [], f: [], bridges: [], level: 0, lamps: [], fires: [], chimneys: [], vanes: [] })); c.p.push(p); this.added.add(p); touched.add(c); }
    for (const c of touched) if (c.level) this.clearCell(c);
  }
  /** The railway: sleepers and rails follow the levelled bed. */
  private rails() {
    for (let i = 0; i < RAIL.length - 1; i++) {
      const [ax, az] = RAIL[i]!, [bx, bz] = RAIL[i + 1]!, L = dist2(ax, az, bx, bz), n = Math.ceil(L / 60), yaw = Math.atan2(bx - ax, bz - az), P = (t: number): [number, number] => [ax + ((bx - ax) * t) / L, az + ((bz - az) * t) / L];
      for (let k = 0; k < n; k++) { const t0 = (k * L) / n, t1 = ((k + 1) * L) / n, [mx, mz] = P((t0 + t1) / 2); this.lazy.push({ x: mx, z: mz, near: true, make: () => {
        const g = new Geo(); for (let t = t0; t < t1; t += 0.85) { const [x, z] = P(t); g.box(x, this.y(x, z) + 0.09, z, 2.3, 0.16, 0.26, 0x4a3728, { ry: yaw, j: hash2(Math.round(t * 9), k, 3) * 0.05 }); }
        g.use(MAT.plain); for (let t = t0; t < t1 - 0.1; t += 6) { const e = Math.min(t1, t + 6), [x, z] = P(t), [x2, z2] = P(e), y = this.y(x, z), y2 = this.y(x2, z2), l = e - t; for (const s of [-0.72, 0.72]) g.box((x + x2) / 2 + Math.cos(yaw) * s, (y + y2) / 2 + 0.23, (z + z2) / 2 - Math.sin(yaw) * s, 0.09, 0.13, l + 0.05, 0x8a8f94, { ry: yaw, rx: -Math.atan2(y2 - y, l) }); }
        const m = new THREE.Mesh(g.build(), this.wood); m.receiveShadow = true; return [m];
      } }); }
    }
  }
  private signMat(t: string, dark: boolean) { const k = t + dark; let m = this.signTex.get(k); if (!m) { m = litMaterial({ map: signTexture(t, dark ? '#2b2621' : '#cbbd9c', dark ? '#c9a566' : '#3a2417'), roughness: 0.8 }, 'map'); this.signTex.set(k, m); } return m; }
  private sign(b: Building): THREE.Mesh {
    const w = Math.min(b.w * 0.72, 7.5), h = (w / 512) * 96, dark = b.kind === 'office' || b.kind === 'sheriff';
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.signMat(b.sign!, dark));
    const y = this.y(b.x, b.z), [x, z] = L(b, 0, b.d / 2 + 0.36);
    m.position.set(x, y + (b.roof === 'front' ? b.h + 0.95 : b.roof === 'hip' ? b.h - 0.55 : b.h + 0.55), z); m.rotation.y = doorYaw[b.door];
    return m;
  }
  private building(b: Building, g: Geo, gl: Geo) {
    const y = this.y(b.x, b.z), root = new THREE.Matrix4().makeRotationY(doorYaw[b.door]).setPosition(b.x, y, b.z);
    g.root.copy(root); gl.root.copy(root); this.paneGeo.root.copy(root);
    const { w, d, h } = b, trim = aged(b.trim, 0.2), hw = w / 2, hd = d / 2, c = aged(b.color), T = 0.28, roofC = this.roofColor(b), pn = this.paneGeo;
    const dark = new THREE.Color(c).multiplyScalar(0.8).getHex();
    const wall = this.wallMat(b);
    g.use(MAT.stone).bx(0, -1.2, 0, w + 0.3, 1.22, d + 0.3, 0x8d8272).use(wall); // temelj
    if (b.enter) {
      const list = holes(b);
      g.use(MAT.plank).bx(0, 0.02, 0, w, 0.12, d, styleOf(b).floor).use(wall);
      for (const q of ['f', 'b', 'l', 'r'] as const) wallSide(g, b, q, list, 0, h, T, 0, q === 'f' || (q === 'b' && b.back) ? c : dark);
      // Otvorena vratnica
      for (const z of b.back ? [hd, -hd] : [hd]) { const lw = Math.min(b.doorW * 0.5, 1.6), dw = b.doorW / 2; g.bx(-dw - 0.05, 0.14, z + 0.14 * Math.sign(z) + (lw / 2) * Math.sign(z), 0.08, 2.35, lw, trim); if (b.doorW > 3) g.bx(dw + 0.05, 0.14, z + 0.14 + lw / 2, 0.08, 2.35, lw, trim); }
    } else {
      g.bx(0, 0, 0, w, h, d, c);
      if (b.kind !== 'church') g.bx(0, 0.1, hd + 0.04, 1.15, 2.25, 0.1, trim).bx(0, 0.2, hd + 0.09, 0.95, 2, 0.06, new THREE.Color(trim).multiplyScalar(0.7).getHex()); else g.bx(0, 0.1, hd + 0.04, 1.7, 2.6, 0.12, 0x5b4330);
    }
    // Okviri, kutovi, prozori
    g.use(MAT.paint);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.bx(sx * (hw + T / 2 + 0.02), 0, sz * (hd - 0.04), 0.06, h, 0.36, trim).bx(sx * (hw - 0.04), 0, sz * (hd + T / 2 + 0.02), 0.36, h, 0.06, trim);
    // Frames stand proud of the wall, muntins sit in the opening; an enterable house has real glass, a closed one dark panes
    const win = (x: number, wy: number, z: number, side: boolean, ww = 1, wh = 1.25, real = b.enter && wy < 3) => {
      const o = side ? Math.sign(x) : Math.sign(z), put = (n: number, a: number, y: number, dn: number, da: number, hh: number, color: number, q = g) => (side ? q.box(x + o * n, y, z + a, dn, hh, da, color) : q.box(x + a, y, z + o * n, da, hh, dn, color));
      for (const e of [-1, 1]) { put(0.16, e * (ww / 2 + 0.07), wy, 0.1, 0.14, wh + 0.28, trim); put(0.16, 0, wy + e * (wh / 2 + 0.07), 0.1 + (e < 0 ? 0.08 : 0), ww + 0.32, 0.14, trim); }
      put(0.02, 0, wy, 0.05, 0.05, wh, trim); put(0.02, 0, wy, 0.05, ww, 0.05, trim); put(0.03, 0, wy + wh * 0.25, 0.03, ww, 0.03, trim);
      if (real) put(0, 0, wy, 0.012, ww, wh, 0xffffff, pn); else { put(0.143, 0, wy, 0.01, ww, wh, 0xffffff, gl); }
    };
    if (b.kind !== 'mine') {
      const fx = b.enter ? (hw + b.doorW / 2) / 2 : hw * 0.58;
      if (b.enter) { for (const o of holes(b)) if (!o.door) { if (o.side === 'f') win(o.c, 1.7, hd, false); else win(o.side === 'l' ? -hw : hw, 1.7, o.c, true); } }
      else if (b.kind !== 'stable' || w > 14) { win(-fx, 1.7, hd, false); win(fx, 1.7, hd, false); }
      if (b.floors === 2) for (const x of [-fx, 0, fx]) win(x, 4.6, hd, false);
      if (!b.enter) for (const s of [-1, 1]) { win(s * hw, 1.7, -d * 0.18, true); if (d > 10) win(s * hw, 1.7, d * 0.24, true); }
    }
    // Trijem
    if (this.porch(b)) {
      const pd = 2.2, pz = hd + pd / 2;
      g.use(MAT.plank).bx(0, 0, pz, w + 0.2, 0.1, pd, 0x9c7b56).bx(0, 0, hd + pd + 0.2, 1.8, 0.06, 0.5, 0x86654a).use(MAT.shingle);
      g.box(0, 2.86, pz + 0.05, w + 0.6, 0.1, pd + 0.35, roofC, { rx: 0.13 }).use(MAT.paint);
      for (const x of [-hw + 0.1, hw - 0.1, ...(w > 10 ? [-w * 0.2, w * 0.2] : [])]) g.bx(x, 0, hd + pd - 0.12, 0.15, 2.72, 0.15, trim).box(x, 2.55, hd + pd - 0.12, 0.6, 0.08, 0.1, trim);
      for (const s of [-1, 1]) { const len = hw - 1.9; if (len > 1) { g.bx(s * (hw - len / 2), 0.86, hd + pd - 0.12, len, 0.07, 0.07, trim).bx(s * (hw - len / 2), 0.2, hd + pd - 0.12, len, 0.05, 0.05, trim); for (let q = 0.25; q < len; q += 0.42) g.bx(s * (hw - q), 0.24, hd + pd - 0.12, 0.04, 0.62, 0.04, trim); } }
    }
    // The roof is part of the house: it never lifts away, whoever is inside
    const r = g; this.detail(b, g, gl, r, y);
    this.roof(b, g, r, roofC, wall);
    g.use(MAT.paint); if (b.kind === 'church') { g.bx(0, h, hd - 1.6, 2.8, 4.6, 2.8, c).bx(0, h + 4.6, hd - 1.6, 3.2, 0.2, 3.2, trim).cyl(0, h + 6.1, hd - 1.6, 0.05, 2.1, 2.8, 0x4a4f50, { ry: Math.PI / 4 }, 4).cyl(0, h + 3.4, hd - 0.15, 0.3, 0.55, 0.8, 0xb58a3a, {}, 10).box(0, h + 7.9, hd - 1.6, 0.1, 1.1, 0.1, trim).box(0, h + 8.05, hd - 1.6, 0.6, 0.1, 0.1, trim); for (const s of [-1, 1]) win(s * hw, 2.2, 1, true, 0.8, 2); }
    if (!['mine', 'church', 'stable', 'warehouse', 'shed', 'sawmill', 'workshop'].includes(b.kind) && hash2(b.x, b.z, 9) > 0.25) { const cx = hw * 0.55, cz = -hd * 0.5; r.use(b.kind === 'deco' ? MAT.stone : MAT.brick).bx(cx, h + 0.12, cz, 0.7, b.roof === 'front' ? 1.2 : 2.3, 0.7, b.kind === 'deco' ? 0x9a8e7e : 0xa4604a).bx(cx, h + (b.roof === 'front' ? 1.3 : 2.4), cz, 0.85, 0.16, 0.85, 0x5a3a2e); const [wx, wz] = L(b, cx, cz); this.sink.chimneys.push(new THREE.Vector3(wx, y + h + 2.2, wz)); }
  }
  /** What tells one house from the next: each trade and each farm has its own features. */
  private detail(b: Building, g: Geo, gl: Geo, r: Geo, y: number) {
    const { w, d, h } = b, trim = aged(b.trim, 0.2), hw = w / 2, hd = d / 2, rh = b.roof === 'gable' ? w * 0.3 : 0, fz = hd + 2.2, D = 0x553823, I = 0x3a3d40;
    const shutters = (x: number, wy: number, c: number) => { for (const s of [-1, 1]) { g.box(x + s * 0.83, wy, hd + 0.16, 0.42, 1.42, 0.06, c); for (let i = 0; i < 4; i++) g.box(x + s * 0.83, wy - 0.5 + i * 0.33, hd + 0.2, 0.32, 0.05, 0.03, new THREE.Color(c).multiplyScalar(0.75).getHex()); } };
    const flowers = (x: number, wy: number) => { g.use(MAT.plank).box(x, wy - 0.78, hd + 0.3, 1.2, 0.2, 0.26, D).use(MAT.plain); for (let i = 0; i < 6; i++) g.ico(x - 0.48 + i * 0.19, wy - 0.62, hd + 0.31, 0.1, 0.1, 0.1, [0xc8553a, 0x6f8a45, 0xe0b050][i % 3]!, { ry: i }); g.use(MAT.paint); };
    const xb = (x: number, y0: number, ww: number, hh: number, z: number) => { const l = Math.hypot(ww, hh), a = Math.atan2(hh, ww); g.box(x, y0 + hh / 2, z, l, 0.1, 0.05, trim, { rz: a }).box(x, y0 + hh / 2, z, l, 0.1, 0.05, trim, { rz: -a }).box(x, y0, z, ww, 0.1, 0.06, trim).box(x, y0 + hh, z, ww, 0.1, 0.06, trim); };
    const hang = (x: number, f: () => void) => { g.box(x, 2.62, hd + 1.55, 0.05, 0.05, 1.3, I).box(x, 2.45, hd + 1.55, 0.02, 0.3, 0.02, I); f(); };
    const wx = b.enter ? (hw + b.doorW / 2) / 2 : hw * 0.58;
    g.use(MAT.paint);
    if (b.roof === 'gable' && !['mine', 'church'].includes(b.kind)) g.box(0, h + rh * 0.45, hd + 0.03, 0.8, 0.6, 0.08, trim).box(0, h + rh * 0.45, hd + 0.08, 0.6, 0.42, 0.04, 0x2a2420).box(0, h + rh * 0.45, hd + 0.11, 0.6, 0.05, 0.03, trim);
    if (b.style === 'log') { for (let q = 0.18; q < h - 0.1; q += 0.42) { for (const s of [-1, 1]) g.use(MAT.plank).box(s * (hw + 0.06), q, 0, 0.16, 0.3, d + 0.7, b.color, { j: ((q * 10) % 3) * 0.02 - 0.02 }); g.box(0, q + 0.2, -hd - 0.06, w + 0.7, 0.3, 0.16, b.color); } g.use(MAT.stone).bx(0, 0, -hd - 0.12, w * 0.98, 0.5, 0.2, 0x8a8478).use(MAT.paint); }
    if (b.style === 'brick') { for (let q = 0; q < Math.floor(w / 1.1); q++) g.bx(-hw + 0.7 + q * 1.1, h - 0.42, hd + 0.16, 0.42, 0.3, 0.2, trim); g.bx(0, h - 0.5, hd + 0.13, w + 0.1, 0.1, 0.16, trim); }
    if (b.style === 'dock') { for (const s of [-1, 1]) g.use(MAT.stone).bx(s * (hw - 0.3), -1, hd + 2, 0.5, 1.05, 0.5, 0x8a8478); g.use(MAT.paint); if (b.floors === 2) { g.use(MAT.plank).bx(0, 3.02, hd + 1.05, w * 0.7, 0.1, 2, 0x8c765a).use(MAT.paint).bx(0, 3.95, hd + 1.98, w * 0.7, 0.07, 0.07, trim); for (let x = -w * 0.35; x <= w * 0.35; x += 0.45) g.bx(x, 3.12, hd + 1.98, 0.045, 0.84, 0.045, trim); for (const s of [-1, 1]) g.bx(s * w * 0.35, 3.95, hd + 1, 0.07, 0.07, 2, trim); } }
    if (b.style === 'shopfront' && !b.enter) for (const x of [-wx, wx]) { g.bx(x, 0.35, hd + 0.18, 1.9, 0.5, 0.22, trim).box(x, 2.62, hd + 0.2, 1.9, 0.14, 0.26, trim); gl.box(x, 1.7, hd + 0.19, 1.7, 1.45, 0.05, 0xffffff); }
    if (b.story && !b.enter) { g.use(MAT.plank).box(-hw * 0.18 - 0.9, 1.55, hd + 0.2, 0.5, 0.36, 0.04, 0xe6d6b2).box(-hw * 0.18 - 0.9, 1.6, hd + 0.23, 0.36, 0.03, 0.02, 0x3a2417).box(-hw * 0.18 - 0.9, 1.5, hd + 0.23, 0.3, 0.03, 0.02, 0x3a2417).use(MAT.paint); }
    switch (b.kind) {
      case 'cafe': case 'bakery': case 'tavern': { const [a, c] = b.kind === 'cafe' ? [0x4f7a8a, 0xf0e6cc] : b.kind === 'bakery' ? [0xc98a4a, 0xf4ecd8] : [0x6a2f26, 0xd9c79f]; for (let i = 0; i < 12; i++) g.box(-hw + (i + 0.5) * (w / 12), 2.6, fz + 0.4, w / 12, 0.04, 0.85, i % 2 ? c : a, { rx: 0.5 }); for (const x of [-wx, wx]) flowers(x, 1.7); if (b.kind === 'tavern') for (const x of [-w * 0.32, w * 0.32]) { g.cyl(x, 2.55, fz - 0.2, 0.05, 0.09, 0.08, I, {}, 7); gl.cyl(x, 2.4, fz - 0.2, 0.08, 0.06, 0.2, 0xffffff, {}, 7); } break; }
      case 'tailor': hang(hw * 0.42, () => g.cyl(hw * 0.42, 2.05, hd + 1.55, 0.2, 0.2, 0.5, 0xb0506a, { rx: Math.PI / 2 }, 10).cyl(hw * 0.42, 2.05, hd + 1.28, 0.26, 0.26, 0.05, 0xe6d6b2, { rx: Math.PI / 2 }, 10).cyl(hw * 0.42, 2.05, hd + 1.82, 0.26, 0.26, 0.05, 0xe6d6b2, { rx: Math.PI / 2 }, 10)); for (const x of [-wx, wx]) shutters(x, 1.7, 0x5a4a6a); break;
      case 'barber': for (let i = 0; i < 9; i++) g.cyl(-hw * 0.36, 0.9 + i * 0.16, hd + 0.4, 0.1, 0.1, 0.16, [0xb03a2c, 0xf4ecd8, 0x3a5a8a][i % 3]!, {}, 10); g.ell(-hw * 0.36, 2.4, hd + 0.4, 0.13, 0.13, 0.13, 0xd8ab4c); break;
      case 'court': for (const x of [-hw + 0.6, -w * 0.2, w * 0.2, hw - 0.6]) g.cyl(x, 2.9, hd + 1.9, 0.2, 0.26, 5.8, 0xf0e6cc, {}, 12).bx(x, 0, hd + 1.9, 0.62, 0.3, 0.62, 0xcfc4a8).bx(x, 5.7, hd + 1.9, 0.62, 0.24, 0.62, 0xcfc4a8); g.bx(0, 5.94, hd + 1.1, w + 0.2, 0.5, 2.4, trim).gable(0, 6.44, hd + 1.1, w + 0.2, 1.7, 2.4, b.color); r.use(MAT.paint).bx(0, h + 2.4, 0, 2.4, 2.6, 2.4, trim).cyl(0, h + 5.8, 0, 0.1, 1.5, 1.7, 0x4a5a58, {}, 8); break;
      case 'school': r.use(MAT.paint).bx(0, h + rh * 0.7, hd - 1, 1.3, 1.6, 1.3, trim).cyl(0, h + rh * 0.7 + 1.0, hd - 1, 0.2, 0.36, 0.5, 0xb58a3a, {}, 10).use(MAT.shingle).cyl(0, h + rh * 0.7 + 2.1, hd - 1, 0.05, 1.15, 1, 0x4a4f50, { ry: Math.PI / 4 }, 4); break;
      case 'press': for (const x of [-wx, wx]) g.box(x, 1.7, hd + 0.23, 0.7, 0.9, 0.02, 0xf0e6cc).box(x, 1.95, hd + 0.25, 0.56, 0.12, 0.02, 0x2a2018); hang(-hw * 0.42, () => g.box(-hw * 0.42, 2.05, hd + 1.55, 0.05, 0.6, 0.8, 0xf0e6cc).box(-hw * 0.42 + 0.03, 2.2, hd + 1.55, 0.02, 0.1, 0.6, 0x2a2018)); break;
      case 'depot': g.use(MAT.shingle).box(0, 3.1, hd + 1.9, w + 3, 0.12, 4, 0x4a4744, { rx: 0.08 }).use(MAT.paint); for (const x of [-hw - 0.6, -w * 0.22, w * 0.22, hw + 0.6]) g.bx(x, 0, hd + 3.5, 0.18, 2.95, 0.18, trim).box(x, 2.7, hd + 3.1, 0.1, 0.1, 0.9, trim, { rx: 0.7 }); g.use(MAT.plank).bx(0, 0, hd + 1.9, w + 2, 0.1, 3.8, 0x9c7b56).use(MAT.paint).cyl(0, h + 0.9, hd + 0.3, 0.45, 0.45, 0.08, 0xf0ead8, { rx: Math.PI / 2 }, 18).box(0, h + 1, hd + 0.36, 0.04, 0.3, 0.02, I).box(0.09, h + 0.9, hd + 0.36, 0.22, 0.04, 0.02, I); break;
      case 'telegraph': g.cyl(hw - 0.4, 5.4, -hd * 0.3, 0.1, 0.13, 6, 0x6a4c33, {}, 7).box(hw - 0.4, 7.9, -hd * 0.3, 1.7, 0.1, 0.1, D); for (const s of [-0.7, -0.3, 0.3, 0.7]) g.cyl(hw - 0.4 + s, 8.04, -hd * 0.3, 0.05, 0.06, 0.18, 0x5c8d92, {}, 6); break;
      case 'smithy': for (const s of [-1, 1]) g.cyl(s * wx, 1.7, hd + 0.24, 0.3, 0.3, 0.05, 0x7a7268, { rx: Math.PI / 2 }, 12); r.use(MAT.brick).bx(-hw * 0.5, h - 0.2, -hd * 0.6, 1.1, 3.2, 1.1, 0x8a5548); this.sink.chimneys.push(new THREE.Vector3(...((q) => [q[0], y + h + 3.2, q[1]] as [number, number, number])(L(b, -hw * 0.5, -hd * 0.6)))); break;
      case 'sawmill': xb(-wx, 0.3, 2.6, 2.6, hd + 0.2); xb(wx, 0.3, 2.6, 2.6, hd + 0.2); if (b.id === 'rm_mill') { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.use(MAT.plank).box(-hw - 0.9, 1.6 + Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0.9, 0.12, 0.75, D, { rx: a }).box(-hw - 0.9, 1.6 + Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0.1, 1.9, 0.1, 0x7a5a3c, { rx: a }); } g.cyl(-hw - 0.6, 1.6, 0, 0.15, 0.15, 1.6, I, { rz: Math.PI / 2 }, 8).use(MAT.paint); } break;
      case 'workshop': xb(-wx, 0.3, 1.9, 2.4, hd + 0.2); g.use(MAT.plank); for (let i = 0; i < 4; i++) g.box(wx + 0.9 - i * 0.22, 1.2, hd + 0.35 + i * 0.05, 0.16, 2.6, 0.06, i % 2 ? 0xb89466 : 0xa07c4c, { rx: -0.12 }); g.use(MAT.paint); break;
      case 'home': for (const x of [-wx, wx]) shutters(x, 1.7, [0x4f6a58, 0x3f5f7a, 0x7a3a2c][Math.floor(hash2(b.x, b.z, 11) * 3)]!); flowers(wx, 1.7); break;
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
  private furn12(g: Geo, gl: Geo, f: Furn): boolean {
    const { x, z, w, d, h } = f, br = 0x7a5335, dk = 0x553823, b = 0.14, I = 0x3a3d40, long = w > d;
    switch (f.k) {
      case 'oven': g.use(MAT.brick).bx(x, b, z, w, h - 0.5, d, 0xa4604a).gable(x, h - 0.4, z, w, 0.5, d, 0x9a5848).use(MAT.plain).box(x, 0.95, z + d / 2 + 0.02, 0.7, 0.5, 0.05, 0x1a1412); gl.box(x, 0.88, z + d / 2 + 0.05, 0.5, 0.26, 0.03, 0xffffff); break;
      case 'bolts': g.bx(x, b, z, w, h, d * 0.4, dk); g.use(MAT.cloth); for (let r = 0; r < 4; r++) for (let i = 0; i < Math.floor(w / 0.42); i++) g.cyl(x - w / 2 + 0.3 + i * 0.42, 0.5 + r * 0.5, z + 0.12, 0.15, 0.15, 0.42, [0xb0506a, 0x3f6f7a, 0xd9b06a, 0x6a7a4a, 0xe6d6b2, 0x4a3a5a][(i * 3 + r) % 6]!, { rx: Math.PI / 2 }, 8); break;
      case 'dummy': g.cyl(x, 0.5, z, 0.03, 0.03, 0.8, dk).cyl(x, 0.17, z, 0.2, 0.24, 0.06, dk).use(MAT.cloth).loft(x, 0.85, z, [[0, 0.17, 0.13], [0.2, 0.15, 0.11], [0.45, 0.2, 0.13], [0.62, 0.19, 0.11], [0.7, 0.06, 0.06]], z > 1 ? 0x5a3a5a : 0x3f5f5a); break;
      case 'mirror': g.bx(x, 0.8, z, w, h - 0.7, d, 0x6a4226).use(MAT.plain); if (long) g.box(x, 0.8 + (h - 0.7) / 2, z + d / 2 + 0.02, w * 0.84, h * 0.55, 0.02, 0xa8bcc0); else g.box(x + (x < 0 ? 1 : -1) * (w / 2 + 0.02), 0.8 + (h - 0.7) / 2, z, 0.02, h * 0.55, d * 0.84, 0xa8bcc0); break;
      case 'barberchair': g.cyl(x, 0.32, z, 0.08, 0.26, 0.4, I).use(MAT.cloth).bx(x, 0.52, z, 0.56, 0.12, 0.56, 0x7a2f26).box(x, 0.95, z - 0.27, 0.54, 0.75, 0.1, 0x7a2f26, { rx: -0.15 }).use(MAT.plank).box(x - 0.32, 0.8, z, 0.07, 0.06, 0.5, br).box(x + 0.32, 0.8, z, 0.07, 0.06, 0.5, br).box(x, 0.25, z + 0.42, 0.4, 0.05, 0.2, I); break;
      case 'bench_high': g.bx(x, b, z + d / 2 - 0.1, w, h - 0.1, 0.12, 0x6a4226).bx(x, h, z + d / 2 - 0.25, w + 0.2, 0.07, 0.5, dk).bx(x - w / 2, b, z, 0.12, h - 0.1, d, 0x6a4226).bx(x + w / 2, b, z, 0.12, h - 0.1, d, 0x6a4226).bx(x, b, z - 0.1, w, 0.4, d * 0.7, br).bx(x, 0.95, z - 0.35, 0.6, 1.1, 0.1, 0x7a2f26); break;
      case 'rail': g.bx(x, h - 0.08, z, w, 0.1, 0.14, dk); for (let i = 0; i < w; i += 0.4) g.bx(x - w / 2 + 0.1 + i, b, z, 0.06, h - 0.2, 0.06, br); break;
      case 'pew': g.bx(x, 0.44, z, w, 0.06, d * 0.75, br).bx(x, 0.5, z + d * 0.36, w, 0.45, 0.06, br); for (const s of [-1, 0, 1]) g.bx(x + s * (w / 2 - 0.1), b, z, 0.07, 0.35, d * 0.7, dk); break;
      case 'flagstand': g.cyl(x, 1.35, z, 0.025, 0.03, 2.4, 0xc7a04e, {}, 7).use(MAT.cloth).box(x + 0.22, 1.95, z, 0.45, 0.9, 0.05, 0x5c8d92, { rz: 0.06 }); break;
      case 'press': g.bx(x, b, z, w, 0.7, d, dk).use(MAT.plain).bx(x - w * 0.36, 0.8, z, 0.14, 1.3, 0.3, I).bx(x + w * 0.36, 0.8, z, 0.14, 1.3, 0.3, I).bx(x, 2, z, w * 0.86, 0.2, 0.36, I).cyl(x, 1.55, z, 0.07, 0.07, 0.8, 0x6d7176).box(x, 1.12, z, w * 0.5, 0.1, d * 0.5, 0x6d7176).box(x + 0.42, 1.7, z + 0.2, 0.7, 0.05, 0.05, 0xb0a070, { ry: 0.6 }).box(x, 0.9, z + 0.1, w * 0.56, 0.04, d * 0.7, 0xf0e6cc); break;
      case 'papers': g.bx(x, b, z, w, 0.3, d, br).use(MAT.plain); for (let i = 0; i < 3; i++) g.bx(x, 0.44 + i * 0.1, z - d * 0.28 + i * d * 0.26, w * 0.7, 0.1 + i * 0.05, d * 0.24, 0xe8dfc8); break;
      case 'slate': g.bx(x, 0.9, z, w, 1.3, 0.08, dk).box(x, 1.55, z + 0.05, w * 0.94, 1.15, 0.03, 0x2a3a34).use(MAT.plain); for (let i = 0; i < 4; i++) g.box(x - w * 0.18 + (i % 2) * 0.3, 1.9 - i * 0.22, z + 0.075, w * (0.5 - (i % 3) * 0.1), 0.03, 0.01, 0xd8dcd0); break;
      case 'timetable': g.bx(x, 0.9, z, w, h - 0.9, 0.08, 0x2f3438).use(MAT.plain); for (let i = 0; i < 6; i++) g.box(x - w * 0.2, 2 - i * 0.18, z + 0.06, w * 0.45, 0.05, 0.01, 0xe6d6b2).box(x + w * 0.32, 2 - i * 0.18, z + 0.06, w * 0.18, 0.05, 0.01, 0xd8ab4c); break;
      case 'telegraph': g.bx(x, h - 0.07, z, w, 0.07, d, br).bx(x - w / 2 + 0.2, b, z, 0.3, h - 0.2, d * 0.9, dk).bx(x + w / 2 - 0.2, b, z, 0.3, h - 0.2, d * 0.9, dk).box(x - 0.2, h + 0.03, z, 0.5, 0.05, 0.26, 0x6a4226).box(x - 0.2, h + 0.09, z, 0.3, 0.03, 0.05, 0xc7a04e).cyl(x - 0.04, h + 0.13, z, 0.04, 0.04, 0.05, 0x1c1511).cyl(x + 0.6, h + 0.14, z, 0.16, 0.16, 0.24, 0xc7a04e, { rx: Math.PI / 2 }, 12).use(MAT.plain).box(x + 0.35, h + 0.01, z + 0.2, 0.7, 0.01, 0.05, 0xf4ecd8); break;
      case 'sawtable': g.bx(x, h - 0.1, z, w, 0.1, d, br); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.bx(x + a * (w / 2 - 0.12), b, z + c * (d / 2 - 0.2), 0.14, h - 0.24, 0.14, dk); g.use(MAT.plain).cyl(x, h + 0.05, z, 0.45, 0.45, 0.03, 0xa8acb0, { rz: Math.PI / 2 }, 18).use(MAT.plank).box(x + w * 0.2, h + 0.08, z + d * 0.12, 0.4, 0.14, d * 0.7, 0xc49a66); break;
      case 'logpile': for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) g.cyl(x - w * 0.36 + (i + r * 0.5) * w * 0.25, b + 0.28 + r * 0.48, z, 0.27, 0.29, d, 0x7a5a3c, { rx: Math.PI / 2, j: ((i + r) % 3) * 0.02 }, 9); break;
      case 'planks': for (let r = 0; r < Math.floor(h / 0.14); r++) for (let i = 0; i < 3; i++) g.bx(x + (i - 1) * w * 0.32, b + r * 0.14, z + ((r + i) % 2) * 0.08, w * 0.3, 0.1, d * 0.96, 0xc49a66, { j: ((i * 5 + r) % 4) * 0.02 - 0.03 }); break;
      case 'forge': g.use(MAT.brick).bx(x, b, z, w, h - 0.4, d, 0x8a5548).bx(x, 1.9, z - d * 0.2, w * 0.9, 1, d * 0.6, 0x8a5548).use(MAT.plain).box(x, h - 0.2, z + 0.1, w * 0.7, 0.1, d * 0.6, 0x2a2220); gl.box(x, h - 0.14, z + 0.1, w * 0.45, 0.06, d * 0.36, 0xffffff); break;
      case 'anvil': g.cyl(x, 0.4, z, 0.24, 0.28, 0.5, 0x6f5237, {}, 10).use(MAT.plain).box(x, 0.72, z, 0.28, 0.14, 0.18, I).box(x, 0.84, z, 0.62, 0.12, 0.2, 0x5a5e62).cyl(x + 0.4, 0.85, z, 0.012, 0.07, 0.24, 0x5a5e62, { rz: -Math.PI / 2 }, 8); break;
      case 'sacks': g.use(MAT.cloth); for (const [a, c, e] of [[-0.3, 0.3, 0], [0.3, 0.3, 0.1], [0, 0.6, 0]] as const) g.ell(x + a * w * 0.8, b + c - 0.12, z + e, 0.3, 0.2, 0.42, 0xd2c096); break;
      default: return false;
    }
    return true;
  }
  private furn(g: Geo, gl: Geo, f: Furn, bd: Building) {
    g.use(MAT.plank);
    if (this.furn12(g, gl, f)) return;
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
      case 'piano': { // An upright: the keys themselves are separate, because they move
        const a = f.rot ?? 0, S = Math.sin(a), C = Math.cos(a), W = 1.56, at = (l: number, y: number, k: number, sw: number, sh: number, sd: number, c: number, t: { rx?: number } = {}) => g.box(x + l * C + k * S, b + y, z - l * S + k * C, sw, sh, sd, c, { ry: a, ...t }), D = 0x40261a, E = 0x2a1710, T = 0x5c3822;
        at(0, 0.66, 0.27, W, 1.24, 0.34, D); at(0, 1.3, 0.24, W + 0.08, 0.05, 0.44, E); at(0, 0.06, 0.27, W + 0.05, 0.12, 0.38, E); at(0, 0.95, 0.09, W - 0.16, 0.5, 0.02, T); for (const s of [-1, 1]) at(s * 0.42, 0.95, 0.075, 0.5, 0.36, 0.02, D); at(0, 0.36, 0.09, W - 0.16, 0.42, 0.02, T);
        at(0, 0.655, -0.12, W, 0.07, 0.46, E); at(0, 0.79, 0.055, W - 0.18, 0.14, 0.03, E, { rx: 0.18 }); for (const s of [-1, 1]) { at(s * 0.71, 0.74, -0.12, 0.14, 0.12, 0.46, D); at(s * 0.7, 0.32, -0.27, 0.09, 0.62, 0.09, T); at(s * 0.7, 0.05, -0.12, 0.11, 0.1, 0.5, E); }
        g.use(MAT.plain); at(0, 0.698, -0.13, W - 0.28, 0.012, 0.24, 0x1c1410); at(0, 0.7, -0.255, W - 0.3, 0.05, 0.012, T); at(0, 1.05, 0.05, 0.62, 0.3, 0.02, E, { rx: 0.2 }); for (const s of [-1, 1]) { at(s * 0.13, 1.06, 0.03, 0.23, 0.27, 0.006, 0xece1c4, { rx: 0.2 }); at(s * 0.06, 0.09, 0.02, 0.05, 0.02, 0.13, 0xb08d45); const [px, pz] = [x + s * 0.62 * C - 0.02 * S, z - s * 0.62 * S - 0.02 * C]; g.cyl(px, b + 1.06, pz, 0.035, 0.02, 0.03, 0xb08d45, {}, 8).cyl(px, b + 1.13, pz, 0.014, 0.014, 0.12, 0xf0ead8, {}, 6); gl.ell(px, b + 1.215, pz, 0.012, 0.028, 0.012, 0xffffff); }
        g.use(MAT.plank); break;
      }
      case 'pianostool': case 'stool': { const y = b + (f.k === 'stool' ? 0.6 : 0.42); g.cyl(x, y, z, 0.18, 0.17, 0.05, f.k === 'stool' ? br : 0x5a1f22, {}, 14); if (f.k === 'stool') { for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, sx = Math.sin(a), cz = Math.cos(a); g.cyl(x + sx * 0.15, b + 0.29, z + cz * 0.15, 0.018, 0.022, 0.58, dk, { rx: -cz * 0.12, rz: sx * 0.12 }, 6); } g.cyl(x, b + 0.24, z, 0.17, 0.17, 0.025, dk, {}, 12); } else { g.cyl(x, b + 0.26, z, 0.03, 0.03, 0.3, dk, {}, 8); for (let i = 0; i < 3; i++) g.box(x + Math.sin(i * 2.1) * 0.1, b + 0.06, z + Math.cos(i * 2.1) * 0.1, 0.05, 0.06, 0.24, dk, { ry: i * 2.1 }); } break; }
      case 'cardtable': g.cyl(x, h, z, w / 2, w / 2, 0.07, br, {}, 20).cyl(x, 0.45, z, 0.07, 0.1, 0.7, dk).cyl(x, 0.18, z, 0.35, 0.4, 0.06, dk).use(MAT.cloth).cyl(x, h + 0.037, z, w / 2 - 0.09, w / 2 - 0.09, 0.006, 0x3f5f45, {}, 20).use(MAT.plank); break;
      case 'cell': g.bx(x, h - 0.1, z, w, 0.1, d, 0x3a3d40); for (let i = 0; i <= 10; i++) { const o = -w / 2 + (i * w) / 10; g.bx(x + o, b, z + d / 2, 0.05, h - 0.2, 0.05, 0x3a3d40).bx(x + w / 2, b, z + o, 0.05, h - 0.2, 0.05, 0x3a3d40); } g.bx(x - 0.4, 0.4, z - d / 2 + 0.4, 1.8, 0.1, 0.7, br); break;
      case 'crate': case 'crates': { const n = f.k === 'crates' ? 2 : 1, s = w / n; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) for (let v = 0; v < n; v++) { const sz = d / n, sh = (h - b) / n; if (n > 1 && v === 1 && jit(i * 2 + k) < 0.3) continue; const px = x - w / 2 + s * (i + 0.5), pz = z - d / 2 + sz * (k + 0.5), py = b + v * sh; g.bx(px, py, pz, s * 0.94, sh * 0.96, sz * 0.94, 0x9a7446, { j: jit(i + k * 3 + v * 5) * 0.06 - 0.03 }).bx(px, py + sh * 0.4, pz, s * 0.97, sh * 0.12, sz * 0.97, dk); } break; }
      case 'stall': g.bx(x, b, z, 0.14, h, d, br).bx(x, b, z + d / 2, 0.22, h + 1.2, 0.22, dk); break;
      case 'hay': for (let i = 0; i < 3; i++) g.bx(x + (i % 2) * 0.3 - 0.1, b + i * 0.38, z, w * 0.75, 0.37, d * 0.9, 0xc9a24a, { ry: i * 0.12, j: i * 0.02 }); break;
      case 'trough': g.bx(x, b, z, w, h - 0.2, d, dk).bx(x, h - 0.12, z, w * 0.8, 0.04, d * 0.92, 0x4a7a80); break;
      case 'stove': g.bx(x, b, z, w * 0.8, 0.8, d * 0.8, 0x2c2c2e).cyl(x, 2.4, z, 0.09, 0.09, 3, 0x2c2c2e); gl.box(x, 0.5, z + d * 0.41, 0.35, 0.22, 0.03, 0xffffff); break;
      case 'safe': g.bx(x, b, z, w, h - 0.15, d, 0x33383a).cyl(x, 0.75, z + d / 2 + 0.03, 0.12, 0.12, 0.06, 0xb0a070, { rx: Math.PI / 2 }); break;
      case 'post': g.bx(x, b, z, w, h, d, dk); if (x > 0) g.bx(0, h - 0.25, z, Math.abs(x) * 2 + 0.6, 0.35, 0.4, dk); break;
      case 'chair': { const a = f.rot ?? 0, S = Math.sin(a), C = Math.cos(a), at = (lx: number, lz: number): [number, number] => [x + lx * C + lz * S, z - lx * S + lz * C]; g.box(x, 0.5 + b * 0.3, z, 0.44, 0.05, 0.44, br, { ry: a }); for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const [cx, cz] = at(i * 0.18, k * 0.18); g.box(cx, 0.33, cz, 0.045, 0.42, 0.045, dk, { ry: a }); if (k < 0) g.box(cx, 0.8, cz, 0.045, 0.52, 0.045, dk, { ry: a }); } const [bx, bz] = at(0, -0.19); g.box(bx, 1.0, bz, 0.4, 0.12, 0.035, br, { ry: a }).box(bx, 0.8, bz, 0.4, 0.07, 0.03, br, { ry: a }); break; }
      case 'lintel': { const t = ceiling(bd), S = styleOf(bd); g.use(S.high[0]).bx(x, h, z, w, t - h, d, S.high[1]).use(MAT.plank).bx(x, h - 0.04, z, w, 0.12, d + 0.07, S.beam); for (const e of [-1, 1]) g.bx(x + (e * w) / 2, b, z, 0.1, h - b, d + 0.07, S.beam); break; }
      case 'iwall': { const t = ceiling(bd) - b, S = styleOf(bd); g.use(S.high[0]).bx(x, b, z, w, t, d, S.high[1]).use(MAT.plank).bx(x, b, z, w + (w > d ? 0 : 0.05), 0.88, d + (w > d ? 0.05 : 0), S.low?.[1] ?? 0x8a6444, { v: 1 }).bx(x, b + 0.88, z, w + (w > d ? 0 : 0.09), 0.06, d + (w > d ? 0.09 : 0), S.beam); break; }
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
      case 'lamp': g.bx(0, 0, 0, 0.13, 3, 0.13, D).box(0.25, 2.95, 0, 0.6, 0.08, 0.08, D).cyl(0.5, 2.88, 0, 0.03, 0.15, 0.1, I, {}, 6); gl.cyl(0.5, 2.68, 0, 0.1, 0.08, 0.26, 0xffffff, {}, 6); this.sink.lamps.push(new THREE.Vector3(0.5, 2.65, 0).applyMatrix4(m)); break;
      case 'board': g.bx(-0.7, 0, 0, 0.12, 2.2, 0.12, D).bx(0.7, 0, 0, 0.12, 2.2, 0.12, D).bx(0, 0.9, 0, 1.5, 1.1, 0.08, W).box(0, 2.15, 0.05, 1.9, 0.08, 0.5, 0x6b4a35, { rx: 0.2 }); for (const [a, b, c] of [[-0.45, 1.55, 0.05], [0, 1.35, -0.06], [0.42, 1.6, 0.03], [0.35, 1.15, 0.08], [-0.4, 1.12, -0.04]] as const) r.box(a, b, 0.06, 0.32, 0.4, 0.02, 0xe6d6b2, { rz: c }); break;
      case 'campfire': for (let i = 0; i < 8; i++) r.ico(Math.sin(i * 0.785) * 0.55, 0.08, Math.cos(i * 0.785) * 0.55, 0.17, 0.14, 0.17, 0x7a7268, { ry: i }); for (let i = 0; i < 3; i++) g.cyl(0, 0.16, 0, 0.06, 0.07, 0.85, D, { rz: 1.3, ry: i * 1.05 }, 6); this.sink.fires.push(new THREE.Vector3(p.x, y + 0.25, p.z)); break;
      case 'tent': r.use(MAT.cloth).gable(0, 0, 0, 2.3, 1.7, 2.6, 0xcbbd98).gable(0, 0, 1.31, 1.1, 1.3, 0.04, 0x3a332a); break;
      case 'grave': r.use(MAT.stone).bx(0, 0, 0, 0.55, 0.75, 0.13, 0x8f8a80).cyl(0, 0.75, 0, 0.275, 0.275, 0.13, 0x8f8a80, { rx: Math.PI / 2 }, 10).bx(0, 0, 0.75, 0.7, 0.1, 1.4, 0x7a6248); break;
      case 'headframe': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.box(a * 1.5, 4.5, b * 1.5, 0.3, 9.2, 0.3, D, { rz: a * 0.11, rx: -b * 0.11 }); for (const q of [2.5, 5, 7.5]) g.box(0, q, 1.6 - q * 0.1, 3.8 - q * 0.22, 0.2, 0.2, W).box(0, q, -1.6 + q * 0.1, 3.8 - q * 0.22, 0.2, 0.2, W); g.bx(0, 9, 0, 2.4, 0.2, 2.4, W); wheel(0, 9.9, 0, 1); r.cyl(0, 0.1, 0, 1.5, 1.5, 0.2, 0x15110e, {}, 10); break;
      case 'pole': g.cyl(0, 3.5, 0, 0.1, 0.15, 7, 0x6a4c33, {}, 6).box(0, 6.4, 0, 1.9, 0.12, 0.12, D); for (const s of [-0.8, -0.35, 0.35, 0.8]) r.cyl(s, 6.55, 0, 0.04, 0.05, 0.16, 0x5c8d92, {}, 5); break;
      case 'log': g.cyl(0, 0.28, 0, 0.28, 0.3, 2, 0x6f5237, { rz: Math.PI / 2, ry: 0.5 }, 8); break;
      case 'trough': g.bx(0, 0.15, 0, 2, 0.55, 0.7, D).bx(0, 0.62, 0, 1.8, 0.04, 0.55, 0x4a7a80); break;
      case 'hitch': g.bx(-1.1, 0, 0, 0.13, 1.1, 0.13, D).bx(1.1, 0, 0, 0.13, 1.1, 0.13, D).box(0, 1, 0, 2.5, 0.11, 0.11, W); break;
      case 'signpost': g.bx(0, 0, 0, 0.14, 2.5, 0.14, D).box(0, 2.54, 0, 0.22, 0.08, 0.22, W); break;
      case 'tower': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.bx(a * 1.1, 0, b * 1.1, 0.24, 7.6, 0.24, D); g.bx(0, 5, 0, 3, 0.16, 3, W); for (const s of [-1, 1]) g.bx(s * 1.45, 5.1, 0, 0.1, 1, 3, W).bx(0, 5.1, s * 1.45, 3, 1, 0.1, W); g.cyl(0, 8.1, 0, 0.1, 2.4, 1.1, 0x4a4f50, { ry: Math.PI / 4 }, 4); gl.cyl(0, 7, 0, 0.18, 0.14, 0.4, 0xffffff); this.sink.lamps.push(new THREE.Vector3(p.x, y + 6.9, p.z)); break;
      case 'boat': g.ell(0, 0.4, 0, 0.75, 0.42, 1.9, W, {}, 8).box(0, 0.8, 0, 0.12, 0.1, 3.5, D); break;
      case 'garden': for (let i = 0; i < 4; i++) { r.bx(-2.4 + i * 1.6, 0, 0, 1, 0.12, 5.4, 0x5b3f2a); for (let k = 0; k < 6; k++) r.ico(-2.4 + i * 1.6, 0.26, -2.3 + k * 0.92, 0.26, 0.24, 0.26, i % 2 ? 0x6a8a3a : 0x84953f, { ry: k }).ico(-2.2 + i * 1.6, 0.2, -2.1 + k * 0.92, 0.12, 0.11, 0.12, i % 2 ? 0xc96a2a : 0x7a9a4a); } break;
      case 'bench': g.bx(0, 0.42, 0, 1.6, 0.06, 0.42, W).box(0, 0.72, -0.2, 1.6, 0.14, 0.04, W, { rx: -0.12 }).box(0, 0.9, -0.23, 1.6, 0.1, 0.04, W, { rx: -0.12 }); for (const s of [-1, 1]) g.bx(s * 0.68, 0, 0.14, 0.07, 0.44, 0.07, D).bx(s * 0.68, 0, -0.17, 0.07, 0.95, 0.07, D, { rx: -0.06 }); break;
      case 'rainbarrel': g.cyl(0, 0.3, 0, 0.44, 0.36, 0.6, W, {}, 14).cyl(0, 0.86, 0, 0.37, 0.44, 0.54, W, {}, 14).cyl(0, 0.3, 0, 0.445, 0.43, 0.05, I, {}, 14).cyl(0, 0.85, 0, 0.445, 0.445, 0.05, I, {}, 14); r.cyl(0, 1.1, 0, 0.33, 0.33, 0.02, 0x4a7a80, {}, 14); g.box(0.1, 2, -0.3, 0.09, 1.8, 0.09, D); break;
      case 'windmill': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.box(a * 0.72, 4.2, b * 0.72, 0.12, 8.5, 0.12, W, { rz: a * 0.12, rx: -b * 0.12 }); for (let i = 0; i < 4; i++) { const q = 1.3 + i * 1.9, ww = 2.5 - i * 0.46; for (const s of [-1, 1]) g.box(0, q, s * ww / 2, ww, 0.07, 0.07, W).box(s * ww / 2, q, 0, 0.07, 0.07, ww, W).box(0, q + 0.9, s * (ww - 0.22) / 2, Math.hypot(ww, 1.8), 0.05, 0.05, D, { rz: s * 0.7 }); } r.box(0, 8.6, -0.9, 0.05, 0.7, 1.2, 0x9aa0a2).box(0, 8.6, 0.1, 0.12, 0.14, 1.6, I); this.addVane(new THREE.Vector3(0, 8.6, 0.95).applyMatrix4(m), p.rot); break;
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
      case 'streetsign': g.bx(0, 0, 0, 0.12, 3, 0.12, D).cyl(0, 3.05, 0, 0.02, 0.09, 0.12, I, {}, 6); break;
      case 'planter': g.bx(0, 0, 0, 0.95, 0.42, 0.42, D).box(0, 0.36, 0, 1.02, 0.06, 0.48, W); for (let i = 0; i < 6; i++) r.ico(-0.36 + i * 0.145, 0.54 + (i % 2) * 0.05, (i % 3) * 0.08 - 0.08, 0.12, 0.13, 0.12, [0x6f8a45, 0xc8553a, 0x7d9a48, 0xe0b050][i % 4]!, { ry: i }); break;
      case 'tree': g.cyl(0, 1, 0, 0.14, 0.24, 2.1, 0x6a5038, { rz: 0.03 }, 8).cyl(0.35, 2.1, 0.1, 0.06, 0.1, 1.1, 0x6a5038, { rz: -0.7 }, 6); r.ico(0, 3.1, 0, 1.5, 1.2, 1.45, 0x6f8a3f, { ry: 0.4 }).ico(0.9, 2.7, 0.4, 0.95, 0.8, 0.95, 0x7d9a48).ico(-0.8, 2.8, -0.3, 1, 0.85, 1, 0x638038, { ry: 1 }).ico(0.1, 3.9, -0.1, 0.9, 0.75, 0.9, 0x86a34c); break;
      case 'pinetree': g.cyl(0, 0.9, 0, 0.14, 0.24, 1.9, 0x5a4030, {}, 7); for (let i = 0; i < 4; i++) r.cyl(0, 2 + i * 1.2, 0, 0.12, 1.6 - i * 0.35, 1.7, [0x3f5a38, 0x466340, 0x4c6b45, 0x54754b][i]!, { ry: i * 0.7 }, 8); break;
      case 'logpile': for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - k; i++) g.cyl(-0.85 + (i + k * 0.5) * 0.56, 0.28 + k * 0.48, 0, 0.27, 0.29, 3.6, 0x7a5a3c, { rx: Math.PI / 2, j: ((i + k) % 3) * 0.02 }, 9); for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) g.bx(x, 0, z, 0.12, 1.4, 0.12, D); break;
      case 'bollard': g.cyl(0, 0.45, 0, 0.2, 0.22, 0.9, D, {}, 10).cyl(0, 0.92, 0, 0.26, 0.24, 0.1, I, {}, 10); r.use(MAT.cloth).cyl(0, 0.5, 0, 0.27, 0.27, 0.16, 0xc8b48a, {}, 10); break;
      case 'railcar': g.bx(0, 0.75, 0, 2.2, 0.2, 5.6, D).bx(0, 0.95, 0, 2.1, 1.9, 5.2, 0x7a3f30).box(0, 2.95, 0, 2.4, 0.14, 5.7, 0x4a4744).bx(1.07, 0.98, 0, 0.06, 1.75, 1.5, 0x8c5040).bx(-1.07, 0.98, 0, 0.06, 1.75, 1.5, 0x8c5040); for (const a of [-0.72, 0.72]) for (const z of [-1.9, -1.1, 1.1, 1.9]) r.cyl(a, 0.62, z, 0.36, 0.36, 0.1, I, { rz: Math.PI / 2 }, 14); break;
      case 'engine': r.bx(0, 0.75, 0.2, 2, 0.24, 6.4, 0x2f3438).cyl(0, 1.75, 0.9, 0.78, 0.78, 3.8, 0x3a4246, { rx: Math.PI / 2 }, 16).cyl(0, 1.75, 2.85, 0.82, 0.82, 0.14, 0x22262a, { rx: Math.PI / 2 }, 16).cyl(0, 3, 2.2, 0.42, 0.2, 1.1, 0x2a2e32, {}, 12).ell(0, 2.6, 0.7, 0.32, 0.4, 0.32, 0xc7a04e).cyl(0, 2.55, 1.35, 0.12, 0.16, 0.4, 0xc7a04e); for (const z of [-0.2, 0.9, 1.9]) r.cyl(0, 1.75, z, 0.8, 0.8, 0.07, 0xc7a04e, { rx: Math.PI / 2 }, 16);
        g.use(MAT.paint).bx(0, 0.95, -1.9, 2.1, 1.1, 1.7, 0x6a2f26).box(0, 3.1, -1.9, 2.4, 0.14, 2.2, 0x3a2a22); for (const a of [-0.95, 0.95]) for (const z of [-2.65, -1.15]) g.bx(a, 2, z, 0.12, 1.1, 0.12, 0x6a2f26); for (const a of [-0.8, 0.8]) { for (const z of [-0.9, 0.4]) { r.cyl(a, 0.78, z, 0.62, 0.62, 0.1, 0x7a2f26, { rz: Math.PI / 2 }, 18).cyl(a, 0.78, z, 0.5, 0.5, 0.12, 0x2a2e32, { rz: Math.PI / 2 }, 18); } r.box(a * 1.12, 0.78, -0.25, 0.06, 0.1, 1.5, 0xb0b4b2); for (const z of [1.7, 2.5]) r.cyl(a, 0.55, z, 0.33, 0.33, 0.1, I, { rz: Math.PI / 2 }, 14); } for (let i = 0; i < 7; i++) r.box((i - 3) * 0.28, 0.5, 3.75, 0.08, 0.1, 1.1, 0x7a2f26, { rx: 0.6 }); r.cyl(0, 2.75, 3, 0.2, 0.2, 0.3, 0xc7a04e, { rx: Math.PI / 2 }, 12); break;
      case 'watertank': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.bx(a * 1.05, 0, b * 1.05, 0.24, 3.2, 0.24, D); g.bx(0, 3.1, 0, 2.9, 0.16, 2.9, W).cyl(0, 4.4, 0, 1.35, 1.45, 2.4, 0x7d6247, {}, 16).cyl(0, 3.6, 0, 1.47, 1.47, 0.08, I, {}, 16).cyl(0, 5, 0, 1.42, 1.42, 0.08, I, {}, 16).use(MAT.shingle).cyl(0, 6, 0, 0.1, 1.7, 0.9, 0x4a4744, {}, 16); r.cyl(0, 3.4, 1.8, 0.1, 0.1, 1.3, I, { rx: 1.1 }, 8); break;
      case 'crane': g.bx(0, 0, 0, 1.6, 0.3, 1.6, D).bx(0, 0.3, 0, 0.36, 5, 0.36, W).box(0, 4.7, 1.4, 0.22, 0.22, 4.2, W, { rx: -0.35 }).box(0, 3.4, 0.8, 0.16, 0.16, 2.4, D, { rx: -0.9 }); r.cyl(0, 4.1, 3.2, 0.015, 0.015, 2.6, 0xb39a6a, {}, 5).cyl(0, 2.8, 3.2, 0.08, 0.08, 0.2, I, {}, 8); g.bx(0, 2, 3.2, 0.8, 0.7, 0.8, 0x9a7446); break;
      case 'stones': r.use(MAT.stone); for (let i = 0; i < 5; i++) { const a = i * 1.26; r.box(Math.cos(a) * 1.5, 0.9 + (i % 3) * 0.2, Math.sin(a) * 1.5, 0.5, 2 + (i % 3) * 0.4, 0.36, 0x9a9080, { ry: -a, rz: (i % 2 ? 1 : -1) * 0.06 }); } break;
      case 'ruin': r.use(MAT.stone).bx(-1.4, 0, 0, 0.5, 2.6, 3, 0x8b8276).bx(0.2, 0, -1.4, 3, 1.4, 0.5, 0x968c7c).bx(1.6, 0, 0.4, 0.5, 0.7, 1.6, 0x8b8276); g.box(0.4, 0.7, 0.4, 0.2, 0.2, 3, D, { rx: 0.35, ry: 0.6 }); break;
      case 'cairn': r.use(MAT.stone); for (let i = 0; i < 6; i++) r.ico(Math.sin(i * 2) * 0.1, 0.16 + i * 0.23, Math.cos(i * 2) * 0.1, 0.62 - i * 0.09, 0.17, 0.56 - i * 0.08, i % 2 ? 0x9a9080 : 0x857c6e, { ry: i * 1.3 }); break;
      case 'notice': g.bx(-0.55, 0, 0, 0.11, 2.1, 0.11, D).bx(0.55, 0, 0, 0.11, 2.1, 0.11, D).bx(0, 0.95, 0, 1.25, 1, 0.07, W).box(0, 2.08, 0.04, 1.5, 0.07, 0.4, 0x6b4a35, { rx: 0.2 }); for (const [a, b] of [[-0.34, 1.6], [0.08, 1.45], [0.4, 1.62], [0.32, 1.18], [-0.3, 1.2]] as const) r.box(a, b, 0.05, 0.28, 0.34, 0.01, 0xf0e6cc, { rz: a * 0.12 }); break;
      case 'arch': { r.use(MAT.stone); for (let i = 0; i <= 22; i++) { const t = i / 22, a = Math.PI * (1 - t), low = 1 - Math.sin(a), k = hash2(i, 3, 9), y = Math.sin(a) * 8.4 - 0.4, w = 1.5 + low * 1.5 + k * 0.5; r.ell(Math.cos(a) * (5.4 + low * 0.5), y, (hash2(i, 5, 9) - 0.5) * 0.7, w * 1.12, w * (0.95 + low * 0.35), w * 1.18, k > 0.6 ? 0xb8683f : k > 0.3 ? 0xa75a3a : 0x9c5236, { rz: a - Math.PI / 2, ry: k }); } for (const [x, z, q] of [[-8.6, 1.4, 1.6], [8.4, -1.2, 1.4], [-6.4, -3, 1], [6.6, 2.8, 1.1]] as const) r.ell(x, 0.3, z, q * 1.3, q, q * 1.15, 0x9a5236, { ry: x }); break; }
      case 'spring': r.use(MAT.stone); for (let i = 0; i < 13; i++) { const a = i * 0.4833, k = 1.75 + (i % 3) * 0.12; r.ico(Math.sin(a) * k, 0.06, Math.cos(a) * k, 0.42, 0.24 + (i % 4) * 0.05, 0.36, i % 2 ? 0x8f8676 : 0x7d766a, { ry: i }); } r.use(MAT.plain).cyl(0, 0.05, 0, 1.68, 1.68, 0.05, 0x3f8f92, {}, 20).cyl(0, 0.085, 0, 1.1, 1.1, 0.02, 0x58b0ac, {}, 18); break;
      case 'snag': g.use(MAT.plank).cyl(0, 2.1, 0, 0.13, 0.26, 4.4, 0x241f1b, { rz: 0.04 }, 7).cyl(0.42, 3.3, 0, 0.03, 0.08, 1.2, 0x2a2420, { rz: -0.9 }, 5).cyl(-0.38, 2.6, 0.1, 0.03, 0.07, 1, 0x2a2420, { rz: 0.8 }, 5).cyl(0.05, 3.6, -0.36, 0.02, 0.06, 0.9, 0x1f1b18, { rx: -0.8 }, 5); for (let i = 0; i < 5; i++) r.ico(Math.sin(i * 1.3) * 0.7, 0.16, Math.cos(i * 1.3) * 0.7, 0.16, 0.22, 0.16, i % 2 ? 0xa84f78 : 0x7a8a4a, { ry: i }); break;
      case 'bones': r.use(MAT.plain); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) r.cyl(s * 0.42, 0.42, -0.8 + i * 0.32, 0.025, 0.035, 0.95, 0xe6dfca, { rz: s * -0.62 }, 6); r.cyl(0, 0.78, 0, 0.05, 0.06, 2.1, 0xe0d8c2, { rx: Math.PI / 2 }, 7).ell(0, 0.32, 1.55, 0.2, 0.18, 0.36, 0xeae3d0); for (const s of [-1, 1]) r.cyl(s * 0.36, 0.46, 1.4, 0.02, 0.05, 0.6, 0xd8cfb6, { rz: s * -1.1 }, 6); break;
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
    if (b.z1 - b.z0 > b.x1 - b.x0) { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, hl = (b.z1 - b.z0) / 2, hw = (b.x1 - b.x0) / 2; g.root.makeRotationY(Math.PI / 2).setPosition(x, 0, z); b = { x0: -hl, x1: hl, z0: -hw, z1: hw, y: b.y }; }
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
  }
  /** Wind pumps turn slowly; the wheel belongs to the cell of its tower. */
  private vane() { const v = new Geo(); v.mat = MAT.plain; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; v.box(Math.sin(a) * 0.75, Math.cos(a) * 0.75, 0, 0.19, 0.95, 0.02, 0xb0b4b2, { rz: -a, ry: 0 }); } v.cyl(0, 0, 0, 0.13, 0.13, 0.16, 0x3a3d40, { rx: Math.PI / 2 }, 9); return v.build(); }
  private addVane(q: THREE.Vector3, rot: number) { const o = new THREE.Mesh(this.vaneGeo, this.plain), h = new THREE.Group(); h.position.copy(q); h.rotation.y = rot; h.add(o); o.castShadow = true; this.sink.vanes.push(o); this.into.add(h); }
  /** Darkening where walls meet the ground: works without shadow maps, so Low is not left floating. */
  private groundMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private grounding(buildings: Building[], props: Prop[]): THREE.Mesh | undefined {
    const pos: number[] = [], cl: number[] = [], idx: number[] = [], O = 1.5;
    const ring = (x: number, z: number, hw: number, hd: number, a: number, o: number) => {
      const n = pos.length / 3, c: [number, number, number][] = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
      for (const [sx, sz, e] of c) { const px = x + sx * (hw + e * o), pz = z + sz * (hd + e * o); pos.push(px, this.y(px, pz) + 0.045, pz); cl.push(0.1, 0.07, 0.05, e ? 0 : a); }
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(n + i, n + 4 + i, n + j, n + j, n + 4 + i, n + 4 + j); }
    };
    for (const b of buildings) { const s = b.door === 'e' || b.door === 'w'; ring(b.x, b.z, (s ? b.d : b.w) / 2, (s ? b.w : b.d) / 2, 0.55, O); }
    for (const p of props) if (!['garden', 'pole', 'lamp', 'laundry', 'signpost', 'streetsign', 'stones', 'ruin'].includes(p.k)) { const r = Math.min(1.6, (p.k === 'appletree' ? 0.25 : 0.42) * p.s); ring(p.x, p.z, r, r, 0.4, 0.45); }
    if (!idx.length) return undefined;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, this.groundMat); m.renderOrder = 1; return m;
  }

  /* ── Vegetacija ── */
  private plants() {
    const S = 160, N = Math.round((WORLD.half * 2) / 160), H = WORLD.half, kinds: PlantKind[] = ['pine', 'oak', 'cactus', 'rock', 'bush', 'dead'], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    // Trees planted in towns and yards are the same trees as in the woods
    const all = [...this.w.plants, ...this.w.props.filter((p) => p.k === 'tree' || p.k === 'pinetree').map((p) => ({ k: (p.k === 'tree' ? 'oak' : 'pine') as PlantKind, x: p.x, z: p.z, s: p.s * (p.k === 'tree' ? 0.78 : 0.7), rot: p.rot + ((p.x * 7.3 + p.z * 3.1) % 3 + 3) % 3 }))];
    for (const k of kinds) {
      const geo = [plantGeo(k, false), plantGeo(k, true)] as const, mat = [this.wood, leafMaterial(k === 'bush' ? 0.05 : 0.012)], by = new Map<number, typeof all>();
      for (const p of all) if (p.k === k) { const id = Math.floor((p.x + H) / S) * N + Math.floor((p.z + H) / S); const l = by.get(id); if (l) l.push(p); else by.set(id, [p]); }
      for (const [id, l] of by) this.lazy.push({ x: (Math.floor(id / N) + 0.5) * S - H, z: ((id % N) + 0.5) * S - H, near: k === 'bush', make: () => {
        const im = new THREE.InstancedMesh(geo[1], geo[1].groups.length > 1 || k === 'bush' ? mat : this.wood, l.length); im.userData['lod'] = geo;
        l.forEach((p, i) => { const s = p.s * (k === 'pine' ? 1.25 : 1); m.compose(new THREE.Vector3(p.x, this.y(p.x, p.z) - 0.12, p.z), q.setFromAxisAngle(up, p.rot), new THREE.Vector3(s, s * (0.9 + (p.rot % 0.3)), s)); im.setMatrixAt(i, m); const v = 0.86 + (p.rot / 6.28) * 0.26; im.setColorAt(i, c.setRGB(v, v, v * 0.97)); });
        im.castShadow = k !== 'bush'; im.receiveShadow = true; im.computeBoundingSphere(); im.boundingSphere!.radius += 5;
        return [im];
      } });
    }
  }
  setGrass(n: number) {
    if (this.grass) { this.group.remove(this.grass); this.grass.dispose(); this.grass = undefined; }
    this.grassAt.set(1e9, 1e9);
    if (!n) return;
    this.grass = new THREE.InstancedMesh(grassGeo(), leafMaterial(0.14), n);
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
      let s = (0.3 + hash2(ix, iz, 3) * 0.75) * (0.6 + dens * 0.7);
      if (T.roadAt(x, z) < 4.5 || T.riverAt(x, z) < 13 || dens < 0.38 + 0.2 * hash2(ix, iz, 5) + (T.height(x, z) > 58 ? regionMix(x, z).hollow * 0.24 : 0) || (['Eastern Canyons', 'Redstone Escarpment'].includes(this.w.region(x, z)) && dens < 0.6) || Math.hypot(x - px, z - pz) > R || (this.w.poiAt(x, z, -12) && dens < 0.62) || this.w.col.floorAt(x, z) !== undefined) s = 0;
      m.makeRotationY(hash2(ix, iz, 4) * 6.28).scale(new THREE.Vector3(s, s, s)).setPosition(x, s ? T.height(x, z) - 0.02 : -50, z);
      gr.setMatrixAt(i, m);
      const q = regionMix(x, z), e = clamp(lerp(clamp(x / 420, 0, 1), q.redstone + q.plains * 0.9 + q.longgrass * 0.55 + q.hollow * 0.2, Math.min(1, q.north + q.hollow + q.longgrass + q.riverlands + q.plains + q.redstone)), 0, 1); gr.setColorAt(i++, c.setRGB(lerp(0.5, 0.66, e) + dens * 0.16 + hash2(ix, iz, 6) * 0.14, lerp(0.5, 0.47, e) + dens * 0.1 + hash2(ix, iz, 7) * 0.08, lerp(0.15, 0.2, e)));
    }
    while (i < gr.count) gr.setMatrixAt(i++, m.makeScale(0, 0, 0));
    gr.instanceMatrix.needsUpdate = true; if (gr.instanceColor) gr.instanceColor.needsUpdate = true;
  }
  private lampGlow() {
    this.glow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowTexture(), color: 0xffb45a, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.glow.frustumCulled = false; this.group.add(this.glow);
  }
  /** Counts for the developer view and the performance notes. */
  stats() { return { cells: this.cells.filter((c) => c.level).length, detailed: this.cells.filter((c) => c.level === 2).length, ground: this.lazy.filter((l) => l.o).length, interiors: this.interiors.size }; }
  private stream(px: number, pz: number, view: number) {
    const t0 = performance.now(), spare = () => performance.now() - t0 < 5;
    let todo: (typeof this.lazy)[number][] | undefined;
    for (const c of this.lazy) {
      const d = dist2(c.x, c.z, px, pz), vis = d < view * (c.near ? 0.5 : 1) + 145;
      if (vis && !c.o) { if (d < 260) { c.o = c.make(); for (const o of c.o) { this.group.add(o); o.visible = true; } } else (todo ??= []).push(c); }
      else if (!vis && c.o && d > view + 520) { for (const o of c.o) { this.group.remove(o); const m = o as THREE.Mesh; if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else { m.geometry.dispose(); const t = (m.material as THREE.MeshStandardMaterial).map; if (t) { t.dispose(); (m.material as THREE.Material).dispose(); allMaterials.delete(m.material as THREE.Material); } } } delete c.o; }
      if (c.o) for (const o of c.o) { o.visible = vis; const lod = o.userData['lod'] as [THREE.BufferGeometry, THREE.BufferGeometry] | undefined; if (vis && lod) { const g = lod[d < this.treeRange ? 0 : 1]; if ((o as THREE.Mesh).geometry !== g) (o as THREE.Mesh).geometry = g; } }
    }
    if (todo) { todo.sort((a, b) => dist2(a.x, a.z, px, pz) - dist2(b.x, b.z, px, pz)); for (const c of todo) { if (!spare()) break; c.o = c.make(); for (const o of c.o) this.group.add(o); } }
    let changed = false; const queue: [Cell, 1 | 2, number][] = [];
    for (const c of this.cells) {
      const d = dist2(c.x, c.z, px, pz), want = d < this.streetRange + (c.level === 2 ? 26 : 0) ? 2 : d < view + 70 ? 1 : 0;
      if (want === 0) { if (c.level && d > view + 160) { this.clearCell(c); changed = true; } else if (c.g) c.g.visible = false; continue; }
      if (c.g) c.g.visible = true;
      if (c.level !== want) queue.push([c, want as 1 | 2, d]);
    }
    if (queue.length) { queue.sort((a, b) => a[2] - b[2]); let n = 0; for (const [c, w, d] of queue) { if (d > 95 && n > 0 && !spare()) break; if (d <= 95 && c.level && n > 1) break; this.buildCell(c, w); n++; changed = true; } }
    if (changed) {
      this.lamps = this.cells.flatMap((c) => c.lamps); this.fires = this.cells.flatMap((c) => c.fires); this.chimneys = this.cells.flatMap((c) => c.chimneys); this.vanes = this.cells.flatMap((c) => c.vanes);
      this.glow.geometry.dispose(); this.glow.geometry = new THREE.BufferGeometry().setFromPoints(this.lamps.length ? this.lamps : [new THREE.Vector3(0, -99, 0)]);
    }
    for (const b of this.w.near(px, pz)) if (b.enter && !this.interiors.has(b.id) && dist2(b.x, b.z, px, pz) < 34) this.interior(b);
    if (this.interiors.size > 2) for (const id of this.interiors.keys()) { const b = buildingById(id); if (dist2(b.x, b.z, px, pz) > 60) this.dropInterior(id); }
  }
  update(px: number, pz: number, view: number, night: number, inside: string | undefined, t: number) {
    this.water.value = t;
    for (const c of this.chunks) c.o.visible = dist2(c.x, c.z, px, pz) < view * (c.near ? 0.5 : 1) + 145;
    this.stream(px, pz, view);
    for (const c of this.crops) { const d = dist2(c.x, c.z, px, pz); c.im.geometry = d < this.cropNear ? c.hi : c.lo; c.im.castShadow = c.tall && d < 45; }
    wind.value = t;
    // The rooms around the player, nearest first: this is what keeps sky and sun out of them
    const day = 1 - night, near = [...this.interiors.keys()].map((id) => { const b = buildingById(id); return { b, d: id === inside ? -1 : dist2(b.x, b.z, px, pz) }; }).sort((a, b) => a.d - b.d);
    for (let i = 0; i < 4; i++) { const q = near[i]?.b; if (!q) { setRoom(i); continue; } const y = this.y(q.x, q.z), barn = openRoof(q); setRoom(i, roomBox(q), y - 0.5, y + (barn ? q.h + q.w * 0.3 : q.h), q.kind === 'mine' ? 0.1 : barn ? 0.34 + day * 0.3 : 0.24 + day * 0.4, lerp(barn ? 0.5 : 1.2, barn ? 0.42 : 0.85, day)); }
    light.uFill.value.setRGB(1, lerp(0.8, 0.9, day), lerp(0.58, 0.77, day));
    this.pane.opacity = lerp(0.2, 0.55, night); this.pane.emissiveIntensity = night * 0.7; this.pane.color.setRGB(lerp(0.28, 0.1, night), lerp(0.34, 0.1, night), lerp(0.36, 0.1, night));
    this.vanes.forEach((v, i) => (v.rotation.z = -t * (0.8 + i * 0.13)));
    this.layGrass(px, pz);
    this.glass.color.setRGB(lerp(0.16, 1, night), lerp(0.2, 0.72, night), lerp(0.24, 0.34, night));
    (this.glow.material as THREE.PointsMaterial).opacity = night * 0.85;
  }
}
/** The county map painted from the same terrain, roads and buildings as the world: 1 px = 2 m. */
export function paintMap(w: World): HTMLCanvasElement {
  const S = WORLD.half, H = WORLD.half, c = document.createElement('canvas'); c.width = c.height = S;
  const M = S / 2, x = c.getContext('2d')!, im = x.createImageData(M, M), T = w.terrain, n = T.n, at = (a: Float32Array, i: number, j: number) => a[Math.min(n - 1, j) * n + Math.min(n - 1, i)]!;
  // Terrain is known every 4 m: painted at that size and enlarged, which is quick and smooth
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const h = at(T.h, i, j), sh = clamp((h - at(T.h, i + 1, j + 1)) * 0.085, -0.34, 0.34), rv = at(T.river, i, j), e = clamp(h / 46, 0, 1), g = hash2(i, j, 1) * 6, wz = j * 4 - H, wx = i * 4 - H, Q = regionMix(wx, wz), far = 1 - Math.min(1, Q.north + Q.hollow + Q.longgrass + Q.riverlands + Q.plains + Q.redstone);
    const hi = smooth(-700, -1050, wz) * far + Q.north * 1.5 + Q.hollow * 0.4 + Q.riverlands * 0.9, dry = smooth(500, 950, wx) * smooth(1200, 500, wz) * smooth(-900, -300, wz) * far + Q.redstone * 2, ice = Q.hollow * smooth(46, 78, h) * 24;
    let r = lerp(219, 190, e) - hi * 16 + dry * 5 + ice, gg = lerp(199, 160, e) - hi * 2 - dry * 8 + ice * 1.6, bb = lerp(158, 112, e) - hi * 12 - dry * 16 + ice * 2.4 - (Q.longgrass + Q.plains) * 14;
    if (rv < 10) { r = 108; gg = 150; bb = 150; } else if (rv < 14) { r = 90; gg = 110; bb = 100; }
    const k = 1 + sh, q = (j * M + i) * 4;
    im.data[q] = r * k - g; im.data[q + 1] = gg * k - g; im.data[q + 2] = bb * k - g; im.data[q + 3] = 255;
  }
  const small = document.createElement('canvas'); small.width = small.height = M; small.getContext('2d')!.putImageData(im, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(small, 0, 0, S, S);
  const u = (v: number) => (v + H) / 2, path = (r: readonly (readonly [number, number])[]) => { x.beginPath(); r.forEach(([a, b], i) => (i ? x.lineTo(u(a), u(b)) : x.moveTo(u(a), u(b)))); x.stroke(); };
  x.lineCap = x.lineJoin = 'round';
  const county = [...ROADS.slice(0, 12), ...COUNTY_ROADS.map((q) => q.pts)];
  for (const [lw, st] of [[4.2, '#6b4a30'], [2.4, '#f1e2ba']] as const) { x.strokeStyle = st; for (const r of county) { x.lineWidth = lw; path(r); } for (const s of STREETS) { x.lineWidth = lw * (s.type === 'lane' ? 0.66 : 0.95); path(s.pts); } }
  x.strokeStyle = '#4a4038'; x.lineWidth = 1.6; path(RAIL); x.lineWidth = 3.6; x.setLineDash([0.9, 3.2]); path(RAIL); x.setLineDash([]);
  for (const p of w.plants) if (p.k === 'pine') { x.fillStyle = 'rgba(66,86,52,.55)'; x.beginPath(); x.moveTo(u(p.x), u(p.z) - 2.6); x.lineTo(u(p.x) + 1.8, u(p.z) + 1.4); x.lineTo(u(p.x) - 1.8, u(p.z) + 1.4); x.fill(); }
  for (const b of BUILDINGS) { const s = b.door === 'e' || b.door === 'w', bw = (s ? b.d : b.w) / 2, bd = (s ? b.w : b.d) / 2; x.fillStyle = b.enter ? '#7a2f22' : '#5b4330'; x.fillRect(u(b.x) - bw / 2, u(b.z) - bd / 2, bw, bd); }
  x.strokeStyle = '#3a2a1c'; x.lineWidth = 1; for (const [, x0, z0, x1, z1, tall] of FENCES) if (tall) path([[x0, z0], [x1, z1]]);
  return c;
}
