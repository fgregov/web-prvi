import * as THREE from 'three';
import { hash2, noise2 } from '../core/rng';
import { clamp, dist2, lerp, smooth } from '../core/math';
import { BUILDINGS, FENCES, FIELDS, furnOf, L, buildingById, doorYaw, type Building, type Furn, type Prop, tuckOf } from '../world/layout';
import type { PlantKind, World } from '../world/World';
import { regionMix } from '../world/outlands';
import { BRIDGES, CREEKS, POIS, RAIL, RIVER, ROADS, WORLD } from '../world/worldDefinition';
import { CHANGES, changeKey } from '../content/changes';
import type { GameState } from '../state';
import { COUNTY_ROADS, JUNCTIONS, STREETS, STREET_WIDTH } from '../world/streets';
import { Roads } from './roads';
import { Geo, MAT, glowTexture } from './geo';
import { leafMaterial, plantGeo } from './flora';
import { FarWoods, Meadow, biomeAt, shareAt, tone, treeTint, type GrassLevel, type Tree } from './vegetation';
import { OLD, adOf, aged, boardUp, derelict, door, dress, extras, glow, openings, paintSign, roofOf, skinMat } from './facade';
import { fit } from './furniture';
import { barrel, candle, crystal, labelMat } from './props';
import { ceiling, holes, openRoof, room, roomBox, styleOf, wallSide } from './interior';
import { decor } from './decor';
import type { Graphics, Tune } from '../app/Settings';
import { air, DOMEUV } from './air';
import { lookAt, screen, SCREEN, type Look } from './post';
import { crates, dressing, yard } from './dressing';
import { scan } from './scans';
import { DITHER, NOISE, allMaterials, light, litMaterial, setRoom, surfaceMaterial, veg, wind, type Shader } from './material';

const col = (h: number) => new THREE.Color(h);
export type QualityName = 'low' | 'medium' | 'high' | 'ultra' | 'cinematic';
export interface Quality { shadows: number; ratio: number; /** Range of the finely modelled ground. */ view: number; /** Where haze takes everything: plain hills, distant woods and roofs are drawn up to here. */ horizon: number; grass: GrassLevel; particles: number; /** Distance of the detailed character models. */ detail: number; /** Range in which streets are built with every detail; beyond it buildings are simple shapes. */ street: number; /** Trees: full model, then simple model, then picture. */ tree: [number, number]; crop: number; /** Milliseconds per frame that may go into building what lies ahead. */ budget: number; /** Local lights, relief, reflected sky and texture size. */ lights: number; bump: number; env: boolean; tex: 256 | 512 | 1024; /** Water: 0 plain, 1 refraction, 2 also reflections of the shore, 3 long searches. */ water: number; /** Pictures of skin and cloth. */ people: 512 | 1024 | 2048; /** Half the width of each nested shadow map in metres, finest first. */ csm: number[]; /** Samples of a shadow edge. */ taps: number; /** Picture of the clouds, steps through them and towards the sun. */ sky: [number, number, number]; look: Look }
export const QUALITY: Record<QualityName, Quality> = {
  low: { shadows: 0, ratio: 0.85, view: 280, horizon: 1300, grass: { blades: 0, bladeStep: 1, tufts: 22, step: 1.5, flowers: false }, particles: 0.4, detail: 7, street: 64, tree: [36, 120], crop: 13, budget: 3, lights: 3, bump: 0, env: false, tex: 256, water: 0, people: 512, csm: [], taps: 1, sky: [384, 18, 2], look: { aa: 'fxaa', ao: 0, bounce: false, shafts: 0, ssr: 0, bloom: false, blur: false, dof: false, sharp: 0.15 } },
  medium: { shadows: 1024, ratio: 1.25, view: 420, horizon: 2100, grass: { blades: 8, bladeStep: 0.52, tufts: 46, step: 1.05, flowers: true }, particles: 0.8, detail: 20, street: 105, tree: [75, 210], crop: 20, budget: 4, lights: 5, bump: 0.8, env: true, tex: 512, water: 1, people: 1024, csm: [16, 90], taps: 5, sky: [768, 28, 4], look: { aa: 'taa', ao: 1, bounce: false, shafts: 0, ssr: 0, bloom: true, blur: false, dof: false, sharp: 0.35 } },
  high: { shadows: 2048, ratio: 2, view: 640, horizon: 3000, grass: { blades: 14, bladeStep: 0.4, tufts: 76, step: 0.95, flowers: true }, particles: 1, detail: 30, street: 150, tree: [115, 320], crop: 30, budget: 5, lights: 6, bump: 1, env: true, tex: 1024, water: 2, people: 1024, csm: [13, 52, 210], taps: 9, sky: [1024, 40, 5], look: { aa: 'taa', ao: 2, bounce: true, shafts: 12, ssr: 14, bloom: true, blur: false, dof: true, sharp: 0.4 } },
  ultra: { shadows: 4096, ratio: 2, view: 900, horizon: 3800, grass: { blades: 21, bladeStep: 0.36, tufts: 112, step: 0.9, flowers: true }, particles: 1, detail: 48, street: 220, tree: [180, 480], crop: 42, budget: 6, lights: 6, bump: 1, env: true, tex: 1024, water: 3, people: 2048, csm: [12, 46, 260], taps: 14, sky: [1536, 60, 6], look: { aa: 'taa', ao: 3, bounce: true, shafts: 22, ssr: 26, bloom: true, blur: false, dof: true, sharp: 0.4 } },
  cinematic: { shadows: 4096, ratio: 2, view: 1100, horizon: 4400, grass: { blades: 21, bladeStep: 0.36, tufts: 112, step: 0.9, flowers: true }, particles: 1, detail: 70, street: 300, tree: [240, 620], crop: 42, budget: 6, lights: 6, bump: 1, env: true, tex: 1024, water: 3, people: 2048, csm: [12, 46, 260], taps: 24, sky: [2048, 84, 6], look: { aa: 'taa', ao: 3, bounce: true, shafts: 40, ssr: 40, bloom: true, blur: true, dof: true, sharp: 0.4 } },
};

/** A preset with the player's own choices for single parts laid over it. */
export function tuned(k: QualityName, g: Graphics): Quality {
  const q: Quality = { ...QUALITY[k], look: { ...QUALITY[k].look } }, of = (t: Tune) => { const v = g.parts[t]; return v ? QUALITY[v] : undefined; }; let p: Quality | undefined;
  if ((p = of('texture'))) { q.tex = p.tex; q.bump = p.bump; } if ((p = of('shadow'))) { q.shadows = p.shadows; q.csm = p.csm; q.taps = p.taps; } if ((p = of('vegetation'))) { q.grass = p.grass; q.tree = p.tree; q.crop = p.crop; }
  if ((p = of('distance'))) { q.view = p.view; q.horizon = p.horizon; q.street = p.street; } if ((p = of('reflection'))) { q.env = p.env; q.look.ssr = p.look.ssr; } if ((p = of('volumetric'))) { q.sky = p.sky; q.look.shafts = p.look.shafts; }
  if ((p = of('character'))) { q.detail = p.detail; q.people = p.people; } if ((p = of('occlusion'))) { q.look.ao = p.look.ao; q.look.bounce = p.look.bounce; } if ((p = of('water'))) q.water = p.water;
  if (g.aa !== 'preset') q.look.aa = g.aa; if (g.motionBlur !== 'preset') q.look.blur = g.motionBlur === 'on'; if (g.depthOfField !== 'preset') q.look.dof = g.depthOfField === 'on'; q.ratio *= g.scale; return q;
}
const win2 = (g: Geo, gl: Geo, x: number, wy: number, z: number, trim: number) => { const o = Math.sign(x); g.box(x + o * 0.13, wy, z, 0.1, 1.5, 1.26, trim); gl.box(x + o * 0.17, wy, z, 0.06, 1.25, 1, 0xffffff); g.box(x + o * 0.2, wy, z, 0.05, 1.25, 0.06, trim); };
/** What a trade paints on the small board by its door. */
const HANG: Partial<Record<Building['kind'], string>> = { store: 'STORE', sheriff: 'JAIL', post: 'MAIL', hotel: 'ROOMS', inn: 'MEALS', doctor: 'DOCTOR', gunsmith: 'GUNS', bakery: 'BREAD', cafe: 'COFFEE', tailor: 'TAILOR', barber: 'BARBER', tavern: 'BEER', telegraph: 'WIRES', press: 'NEWS' };
interface Cell { x: number; z: number; b: Building[]; p: Prop[]; f: (typeof FENCES)[number][]; bridges: (typeof BRIDGES)[number][]; level: 0 | 2; g?: THREE.Group; /** Entirely nearer than the change to plain shapes: drawn without the dither. */ solid?: boolean; lamps: THREE.Vector3[]; fires: THREE.Vector3[]; chimneys: THREE.Vector3[]; vanes: THREE.Object3D[] }
/** Props large enough to matter in the distance. */
const BIG = new Set(['watertower', 'windmill', 'headframe', 'tower', 'tent', 'wagon', 'pole', 'appletree', 'tree', 'pinetree', 'stand', 'outhouse', 'scaffold', 'cratestack', 'logpile', 'railcar', 'engine', 'watertank', 'crane', 'stones', 'ruin', 'hay', 'lamp', 'campfire', 'arch', 'spring', 'snag', 'bones']);
/** A 192 m block of plain houses, poles and carts, seen from beyond the streets that have every detail. */
interface Tile { x: number; z: number; b: Building[]; p: Prop[]; f: (typeof FENCES)[number][]; bridges: (typeof BRIDGES)[number][]; g?: THREE.Group | undefined; stale: boolean }
type Made = THREE.Object3D[];
interface Lazy { x: number; z: number; r: number; near: boolean; make: () => Generator<undefined, Made>; o?: Made; tree?: true; far?: true }
/** Statični dio scene, izgrađen iz istih podataka kao kolizije. */
export class WorldView {
  readonly group = new THREE.Group();
  lamps: THREE.Vector3[] = [];
  fires: THREE.Vector3[] = [];
  chimneys: THREE.Vector3[] = [];
  readonly glass = new THREE.MeshBasicMaterial({ color: 0x3a4650 });
  readonly water: { value: number } = { value: 0 };
  /** What is drawn after everything solid. */ readonly after = new THREE.Group();
  readonly gates = new Map<string, THREE.Object3D>();
  /** Lamp chimneys and stove doors indoors: always alight. */
  readonly bulb = new THREE.MeshBasicMaterial({ color: 0xffd08a });
  /** Real panes: you can see through them both ways, and lamplight warms them after dark. */
  readonly pane = new THREE.MeshStandardMaterial({ color: 0x8fa3a6, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, emissive: 0xffa850, emissiveIntensity: 0 });
  private paneGeo = new Geo(); private crGeo = new Geo(); private lbGeo = new Geo();
  /** Hanging lamps of the rooms that are built right now. */
  readonly roomLamps = new Map<string, THREE.Vector3[]>();
  private wood = surfaceMaterial();
  private plain = this.wood;
  private woodNear = surfaceMaterial({}, 'streetNear'); private woodFar = surfaceMaterial({}, 'streetFar'); private glassFar = new THREE.MeshBasicMaterial({ color: 0x3a4650 });
  /** How hard it blows this second, 0–1.5: signs hang still in between. */
  private gust(t: number, k: number) { return Math.max(0, Math.sin(t * 0.23 + k) * 0.7 + Math.sin(t * 0.091 + k * 3) * 0.6 + this.windy); }
  private windy = 0.2;
  private vanes: THREE.Object3D[] = []; private vaneGeo: THREE.BufferGeometry;
  private chunks: { o: THREE.Object3D; x: number; z: number; near: boolean }[] = [];
  /** Terrain, vegetation and rails: made the first time they come into view, released far behind. */
  private lazy: Lazy[] = [];
  /** The one thing being built at the moment, a few milliseconds of it per frame. */
  private job: { of: object; run: Generator<undefined, unknown>; done: (v: unknown) => void } | undefined;
  private tiles: Tile[] = [];
  /** 64 m cells of buildings, props and fences. */
  private cells: Cell[] = [];
  private interiors = new Map<string, THREE.Object3D[]>();
  q: Quality = QUALITY.medium;
  private readonly roads = new Roads(); readonly meadow: Meadow; readonly woods: FarWoods; private trees: Tree[];
  private glow!: THREE.Points;
  private vel = { x: 0, z: 0, px: NaN, pz: NaN, t: 0 }; private boost = 40; /** Length of the last frame in seconds. */ private frame = 0;

  constructor(private w: World) {
    // Panes of closed houses: dark glass with the sky in it by day; after dusk each one burns for as long as the people behind it sit up
    for (const g of [this.glass, this.glassFar]) { const far = g === this.glassFar; g.vertexColors = true; g.onBeforeCompile = (o) => {
      Object.assign(o.uniforms, { uEye: veg.uEye, uStreet: veg.uStreet, uNight: this.uNight, uLate: this.uLate, uAmb: air.uAmb }, lookAt()); o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEye;varying float vFd;varying vec3 vGw,vGv;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 gw=modelMatrix*vec4(transformed,1.);vGw=gw.xyz;vGv=gw.xyz-cameraPosition;vFd=distance(gw.xz,uEye.xz);');
      o.fragmentShader = o.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec2 uStreet;uniform float uNight,uLate;varying float vFd;varying vec3 vGw,vGv;uniform vec3 uAmb;${NOISE}${SCREEN}`).replace('#include <fog_fragment>', 'gl_FragColor.rgb=hazed(gl_FragColor.rgb,vGw);').replace('#include <map_fragment>', far ? `if(${DITHER}>=smoothstep(uStreet.x-uStreet.y,uStreet.x+uStreet.y,vFd))discard;` : '').replace('#include <color_fragment>', `
float gi=vColor.r,on=gi>.97?1.:smoothstep(uLate-.04,uLate+.04,1.-gi)>.5?0.:1.;vec3 gn=normalize(cross(dFdx(vGw),dFdy(vGw)));float fr=.08+.92*pow(1.-abs(dot(gn,normalize(vGv))),4.),wv=vn(vGw.xy*1.7+vGw.zz*1.3);vec3 gd=normalize(vGv);if(dot(gn,gd)>0.)gn=-gn;vec3 gr=reflect(gd,normalize(gn+vec3(wv-.5,vn(vGw.zy*1.3)-.5,0.)*.035));vec4 mr=mirror(vGw+gn*.05,gr,60.);vec3 sky=mix(gr.y>0.?skyAt(gr):skyAt(vec3(gr.x,.02,gr.z))*.35,mr.rgb,mr.a);
vec3 day=vec3(.018,.016,.014)*uAmb+sky*fr*1.6;if(gi>.97)day=uAmb*vec3(.27,.235,.17)*(.75+.25*gn.y)+sky*fr*.35;vec3 dust=uAmb*smoothstep(.45,.9,vn(vec2((vGw.x+vGw.z)*2.,vGw.y*2.)))*.022;vec3 lamp=1.35*mix(vec3(1.,.56,.2),vec3(1.,.72,.38),fract(gi*7.3))*(.42+.7*fract(gi*13.7))*(.72+.42*vn(vec2((vGw.x+vGw.z)*3.,vGw.y*1.4)));
diffuseColor.rgb=mix(day+dust,lamp,on*uNight*(gi>.97?1.:.92));`); }; g.customProgramCacheKey = () => 'pane' + far; }
    // Trees planted in towns and yards are the same trees as in the woods
    this.trees = [...w.plants, ...w.props.filter((p) => p.k === 'tree' || p.k === 'pinetree').map((p) => ({ k: (p.k === 'tree' ? 'oak' : 'pine') as PlantKind, x: p.x, z: p.z, s: p.s * (p.k === 'tree' ? 0.78 : 0.7), rot: p.rot + ((p.x * 7.3 + p.z * 3.1) % 3 + 3) % 3 }))];
    this.meadow = new Meadow(w, this.roads); this.woods = new FarWoods(w, this.trees); this.group.add(this.meadow.group, this.woods.group);
    this.vaneGeo = this.vane(); this.terrain(); this.river(); this.structures(); this.fields(); this.plants(); this.rails(); this.lampGlow();
  }
  private y(x: number, z: number) { return this.w.terrain.height(x, z); }

  private readonly uView = { value: 420 }; private readonly uNight = { value: 0 }; private readonly uLate = { value: 1 };
  private terrain() {
    const T = this.w.terrain, n = T.n, seg = 50, chunks = (n - 1) / seg;
    // Earth, grass, leaf litter and rock are blended per pixel from the same photographed surfaces as the buildings; `sp` holds
    // their shares. Along roads a map tells how worn the ground is (red), where the wheels run (green) and where ballast lies (blue)
    const compile = (s: Shader) => {
      s.uniforms['uSurf'] = light.uSurf; s.uniforms['uRel'] = light.uRel; s.uniforms['uBump'] = light.uBump;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 sp;varying vec3 vSp,vGn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSp=sp;vGn=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '').replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
uniform mediump sampler2DArray uSurf,uRel;uniform float uBump;varying vec3 vSp,vGn;float tH,tPud;vec2 tN;
struct Gd{vec4 c;vec2 n;};
Gd gt(vec2 u,float l,float t){Gd g;g.c=texture(uSurf,vec3(u,l));vec2 n=(texture(uRel,vec3(u,l)).rg*2.-1.)*vec2(-1.,1.);g.n=t>.5?n.yx:n;return g;}
Gd tl(vec2 p,float l,float k){float m=smoothstep(.35,.65,vn(p*.17)*.7+vn(p*1.3)*.3);Gd a=gt(p*k,l,0.),b=gt(p.yx*k*.61+.31,l,1.);a.c=mix(a.c,b.c,m);a.n=mix(a.n,b.n,m);return a;}
/** One hoofprint in every cell that has one: the crescent of a shoe, pressed in with a small rim. */
float hoof(vec2 p,float am){vec2 i=floor(p),f=fract(p)-.5;float a=hh(i)*6.283,sz=.125+.035*hh(i+3.);if(hh(i+7.7)>am)return 0.;f-=(vec2(hh(i+1.),hh(i+2.))-.5)*.4;f=mat2(cos(a),-sin(a),sin(a),cos(a))*f;f.y*=.86;float r=length(f)/sz,gap=smoothstep(-.9,-.45,f.y/sz);return (-smoothstep(.42,.12,abs(r-.7))*gap-.45*smoothstep(1.05,.2,r)+.16*smoothstep(.3,.0,abs(r-1.2))*gap)*mix(.18,1.,pow(hh(i+5.5),1.7));}
float feet(vec2 p,float am){return (hoof(p*1.9,am)+hoof(p.yx*2.3+4.3,am*.8)+hoof(p*2.7+9.1,am*.8))*smoothstep(.25,.7,vn(p*.7));}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec2 gp=vWp.xz;float dc=distance(vWp,cameraPosition);vec4 rd=vec4(0.,0.,0.,.5);
#ifdef USE_MAP
rd=texture2D(map,vMapUv);
// The nearest earth is really uneven: the eye looks past the rim of a rut into it
if(uBump>.5&&dc<22.&&rd.r>.02){vec3 ev=cameraPosition-vWp;vec2 pv=ev.xz/max(ev.y,.45*dc);float ph=(rd.a-.5)*.16+(texture(uSurf,vec3(gp*.5,20.)).a-.5)*.035;pv*=ph*rd.r*smoothstep(22.,12.,dc);gp+=pv;rd=texture2D(map,vMapUv+pv/200.);}
#endif
Gd ge=tl(gp,10.,.42),gg=tl(gp,14.,.5),gl=tl(gp,13.,.7),gr;vec3 an=abs(vGn);gr=gt((an.x>an.z?vWp.zy:vWp.xy)*.21,11.,0.);gr.c=mix(gr.c,gt(gp*.24,11.,0.).c,smoothstep(.75,.95,an.y));
float gv=smoothstep(.55,.8,vn(gp*.09)*.6+vn(gp*.45)*.4)*(1.-rd.r);Gd ga=gt(gp*.5,21.,0.);ge.c=mix(ge.c,ga.c,gv);ge.n=mix(ge.n,ga.n,gv);
float edge=0.;if(rd.r>.004){Gd t=tl(gp,20.,.5),m=gt(gp*.45,23.,0.);float k=smoothstep(.12,.62,rd.r+(ge.c.a-.5)*.7+(vn(gp*5.3)-.5)*.3);t.c=mix(t.c,m.c,.35*smoothstep(.4,.7,vn(gp*.3)));t=Gd(mix(t.c,ga.c,.8*smoothstep(.62,.78,vn(gp*.21+9.)*.6+vn(gp*1.1)*.4)),t.n);ge.c=mix(ge.c,t.c,k);ge.n=mix(ge.n,t.n,k);edge=smoothstep(.02,.25,rd.r)*(1.-k);rd.r=mix(rd.r,k,.75);}
vec4 wg=vec4(max(0.,1.-vSp.x-vSp.y-vSp.z),vSp)+vec4(ge.c.a,gg.c.a,gr.c.a,gl.c.a)*.55;wg*=vec4(max(0.,1.-vSp.x-vSp.y-vSp.z),vSp);wg.yw*=1.-smoothstep(.2,.7,rd.r);wg.x+=rd.r;float gm=max(max(wg.x,wg.y),max(wg.z,wg.w));wg=pow(max(wg-gm*.45,0.),vec4(1.5));wg/=dot(wg,vec4(1.))+1e-5;
vec4 gc=ge.c*wg.x+gg.c*wg.y+gr.c*wg.z+gl.c*wg.w;tN=ge.n*wg.x+gg.n*wg.y+gr.n*wg.z*.6+gl.n*wg.w;tH=gc.a;float far=smoothstep(70.,300.,dc);
diffuseColor.rgb*=mix(gc.rgb*4.,vec3(1.),far*.55)*(.8+.22*vn(gp*.045)+.18*vn(gp*.31));
float rut=0.;tPud=0.;
if(rd.r>.004){float tl0=dot(gc.rgb,vec3(1.2,2.4,.4));float m1=vn(gp*.071+3.),m2=vn(gp*.33),m3=vn(gp*1.9);vec3 tx=mix(mix(vec3(tl0),gc.rgb*4.,.3),vec3(1.),.15),ea=mix(vec3(.323,.216,.112),vec3(.456,.323,.178),smoothstep(.3,.75,m1*.55+m2*.45));
ea=mix(ea,vec3(.451,.323,.188),smoothstep(.55,.8,m2*.6+m3*.4)*.6);ea=mix(ea,vec3(.287,.238,.178),smoothstep(.62,.78,vn(gp*.21+9.)*.6+vn(gp*1.1)*.4)*.75);ea*=.8;
// Trampled and dry grass along the edge, before the living grass begins
diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.184,.188,.063),vec3(.397,.323,.141),smoothstep(.3,.7,m3*.5+m2*.5))*.6*mix(gc.rgb*4.,vec3(1.),.2),edge*.7);
diffuseColor.rgb=mix(diffuseColor.rgb,ea*tx,rd.r*.88);
rut=smoothstep(.22,.62,rd.g+(gc.a-.5)*.5+(m3-.5)*.25);float hg0=(rd.a-.5)*2.,nw=1.-smoothstep(18.,40.,dc);tH+=hg0*.3*rd.r-rut*.22;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.216,.141,.078)*.85*tx,rut*.5*rd.r);diffuseColor.rgb*=1.+hg0*.24*rd.r;diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.58,.54),smoothstep(.45,.1,tH)*.45*rd.r);
if(nw>0.){float am=rd.r*.62*(1.-.7*rut),e=.012,h0=feet(gp,am);vec2 hg=vec2(feet(gp+vec2(e,0.),am)-h0,feet(gp+vec2(0.,e),am)-h0)/e*.0085*nw*rd.r;tN+=clamp(-hg,-.7,.7);tH+=h0*.2*nw;diffuseColor.rgb*=1.+h0*.09*nw;}
#ifdef USE_MAP
vec2 mu=vMapUv+(gp-vWp.xz)/200.;float q=1./200.*.22;tN+=clamp(vec2(texture2D(map,mu-vec2(q,0.)).a-texture2D(map,mu+vec2(q,0.)).a,texture2D(map,mu-vec2(0.,q)).a-texture2D(map,mu+vec2(0.,q)).a)*1.5,-.6,.6)*max(rd.r,.3)*(1.-smoothstep(60.,130.,dc));
#endif
}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.18,.155)*gt(gp*.6,21.,0.).c.rgb*4.,rd.b*.85);
float wt=uWet*rmOut0();if(wt>0.){float low=smoothstep(.5,.3,tH*.45+vn(gp*.23)*.2+vn(gp*.9)*.12+(rd.a-.42)*1.1*rd.r-rut*.1);tPud=low*smoothstep(.25,.9,wt)*smoothstep(.93,.985,vGn.y)*max(.35,rd.r);diffuseColor.rgb*=1.-.45*wt;diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.136,.082,.047),vec3(.067,.042,.027),max(rut,low))*mix(gc.rgb*4.,vec3(1.),.4),wt*rd.r*.7);diffuseColor.rgb*=mix(vec3(1.),vec3(.45,.42,.38),tPud);tN*=1.-tPud;}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(1.-wt*(.32+.3*(1.-tH)),.045,smoothstep(.35,.7,tPud));')
        .replace('#include <normal_fragment_maps>', `if(uBump>0.){vec3 wn=normalize(vGn);float k=uBump*(1.-smoothstep(40.,120.,dc))*1.05;wn=normalize(wn+vec3(tN.x,0.,tN.y)*k*(1.-.6*an.x)*(an.y*.5+.5));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}`)
        .replace('#include <lights_fragment_end>', 'irradiance*=mix(1.,smoothstep(-.35,.45,tH),.5*uBump);\n#include <lights_fragment_end>')
        .replace('void main() {', 'float rmOut0(){for(int i=0;i<4;i++){vec4 r=uRoom[i];if(vWp.x>r.x&&vWp.x<r.z&&vWp.z>r.y&&vWp.z<r.w)return 0.;}return 1.;}\nvoid main() {');
    };
    const plainMat = litMaterial({ vertexColors: true, roughness: 1 }, 'ground', compile);
    const rock = col(0x8d5a40), rock2 = col(0xb0805c), dry = col(0xa89670), green = col(0x747e52), pine = col(0x556446), road = col(0xa98f70), sand = col(0xbda785), wet = col(0x5f5a44), red = col(0xa9745a), straw = col(0xb9a570), lush = col(0x6a7b4a), alpine = col(0x858868), frost = col(0xdfe4e2), c = new THREE.Color();
    const tint = new THREE.Color(), add = new THREE.Color(), bio = new Float32Array(6), turf = new THREE.Color(), farMat = litMaterial({ vertexColors: true, roughness: 1 }, 'groundfar', (o) => { compile(o); o.uniforms['uEye'] = veg.uEye; o.uniforms['uView'] = this.uView; o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEye;uniform float uView;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y-=16.*(1.-smoothstep(uView-130.,uView-14.,distance(position.xz,uEye.xz)));'); });
    const color = (i: number, j: number, share: readonly [number, number, number]) => {
      const x = i * T.cell - WORLD.half, z = j * T.cell - WORLD.half, h = T.h[j * n + i]!, rd = T.road[j * n + i]!, rv = T.river[j * n + i]!;
      const south = smooth(780, 1000, z) * (1 - smooth(380, 660, x)), sl = T.slope(x, z), nn = noise2(x / 60, z / 60, 5), east = clamp((x - 40) / 380, 0, 1) * clamp((z + 380) / 280, 0, 1) * (1 - south), north = clamp((-z - 140) / 420, 0, 1);
      c.copy(dry).lerp(green, clamp(0.55 - east * 0.6 + (nn - 0.5) * 0.9, 0, 0.85)).lerp(pine, north * 0.7).lerp(red, east * (0.55 + nn * 0.3));
      if (south) c.lerp(green, south * 0.35); if (z < -840) c.lerp(pine, 0.35);
      const q = regionMix(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > 1440) { const m = Math.min(1, q.north + q.hollow + q.longgrass + q.riverlands + q.plains + q.redstone); tint.copy(dry).multiplyScalar(1 - m).add(add.copy(pine).multiplyScalar(q.north)).add(add.copy(alpine).multiplyScalar(q.hollow)).add(add.copy(straw).multiplyScalar(q.longgrass * 0.94 + q.plains)).add(add.copy(lush).multiplyScalar(q.riverlands)).add(add.copy(red).multiplyScalar(q.redstone)); c.lerp(tint, m * 0.86).lerp(green, (nn - 0.35) * 0.3 * (q.longgrass + q.north + q.riverlands)); if (q.hollow) c.lerp(frost, q.hollow * smooth(46, 78, h + (nn - 0.5) * 16) * (1 - smooth(0.55, 0.9, sl)) * 0.9); }
      if (rv < 60) c.lerp(green, 0.6 * (1 - rv / 60));
      if (rv < 17) c.lerp(h < -0.9 ? wet : sand, 0.85);
      // Where grass grows, the earth between the tufts has its colour: the plants sink into it at a distance instead of ending
      const gs = share[0]; if (gs > 0.02) c.lerp(tone(biomeAt(this.w, x, z, bio), 2.15 + nn * 1.05 + (noise2(x / 14, z / 14, 44) - 0.5) * 0.8, turf), gs * 0.6); c.lerp(add.setScalar(c.r * 0.3 + c.g * 0.59 + c.b * 0.11), 0.2);
      const p = this.w.poiAt(x, z); if (p) c.lerp(sand, 0.5 * smooth(p.r, p.r * 0.5, dist2(x, z, p.x, p.z)));
      if (sl > 0.5) c.lerp(Math.sin(h * 1.15 + nn * 3) > 0.1 ? rock2 : rock, smooth(0.5, 0.95, sl));
      if (rd < 6) c.lerp(road, smooth(6, 0.5, rd + (nn - 0.5) * 4) * 0.6);
      return c;
    };
    const make = (ci: number, cj: number) => function* (this: WorldView): Generator<undefined, Made> {
      const map = yield* this.roadTexture(ci * 200 - WORLD.half, cj * 200 - WORLD.half), mat = map ? litMaterial({ vertexColors: true, roughness: 1, map }, 'ground', compile) : plainMat;
      const pos: number[] = [], nor: number[] = [], cl: number[] = [], uv: number[] = [], sp: number[] = [], idx: number[] = [], s1 = seg + 1;
      yield; for (let j = 0; j <= seg; j++) { if (j % 4 === 3) yield; for (let i = 0; i <= seg; i++) {
        const gi = ci * seg + i, gj = cj * seg + j, x = gi * T.cell - WORLD.half, z = gj * T.cell - WORLD.half;
        pos.push(x, T.h[gj * n + gi]!, z);
        const hx = T.h[gj * n + Math.min(n - 1, gi + 1)]! - T.h[gj * n + Math.max(0, gi - 1)]!, hz = T.h[Math.min(n - 1, gj + 1) * n + gi]! - T.h[Math.max(0, gj - 1) * n + gi]!, l = Math.hypot(hx, 8, hz);
        nor.push(-hx / l, 8 / l, -hz / l);
        const sh = shareAt(this.w, x, z, T.road[gj * n + gi]!, T.river[gj * n + gi]!), k = color(gi, gj, sh); cl.push(k.r, k.g, k.b); uv.push(i / seg, j / seg); sp.push(...sh);
        if (i < seg && j < seg) { const a = j * s1 + i, b = a + 1, d = a + s1, e = d + 1; idx.push(a, d, b, b, d, e); }
      } }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('sp', new THREE.Float32BufferAttribute(sp, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
      return [m];
    };
    for (let cj = 0; cj < chunks; cj++) for (let ci = 0; ci < chunks; ci++) this.lazy.push({ x: (ci + 0.5) * 200 - WORLD.half, z: (cj + 0.5) * 200 - WORLD.half, r: 145, near: false, make: make(ci, cj).bind(this) });
    // The whole county and the hills around it, coarsely: what one sees past the finely modelled ground. It sinks away under it
    const F = 800, E = 4800; for (let tx = -E; tx < E; tx += F) for (let tz = -E; tz < E; tz += F) { const out = Math.max(Math.abs(tx + F / 2), Math.abs(tz + F / 2)) > WORLD.half, st = out ? 80 : 32, m = F / st; this.lazy.push({ x: tx + F / 2, z: tz + F / 2, r: 566, near: false, far: true, make: function* (this: WorldView): Generator<undefined, Made> {
      const pos: number[] = [], cl: number[] = [], sp: number[] = [], uv: number[] = [], idx: number[] = [], H = WORLD.half - 8;
      for (let j = 0; j <= m; j++) { if (j % 3 === 2) yield; for (let i = 0; i <= m; i++) { const x = tx + i * st, z = tz + j * st, ix = clamp(x, -H, H), iz = clamp(z, -H, H), gi = Math.round((ix + WORLD.half) / T.cell), gj = Math.round((iz + WORLD.half) / T.cell), o = Math.hypot(x - ix, z - iz), rv = T.riverAt(ix, iz); let y = T.height(ix, iz); if (rv < 40) for (const [dx, dz] of [[12, 0], [-12, 0], [0, 12], [0, -12]] as const) y = Math.min(y, T.height(clamp(ix + dx, -H, H), clamp(iz + dz, -H, H)) - 1); if (o) y += smooth(0, 900, o) * (30 + noise2(x / 420, z / 420, 77) * 150) + (noise2(x / 130, z / 130, 78) - 0.5) * Math.min(26, o * 0.08); const sh = shareAt(this.w, ix, iz), k = color(gi, gj, sh); pos.push(x, y - 0.6, z); cl.push(k.r, k.g, k.b); sp.push(...sh); uv.push(0, 0); if (i < m && j < m) { const a = j * (m + 1) + i, b = a + 1, d = a + m + 1; idx.push(a, d, b, b, d, d + 1); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setAttribute('sp', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); g.boundingSphere!.radius += 17; return [new THREE.Mesh(g, farMat)];
    }.bind(this) }); }
  }
  /** Worn ground, wheel tracks, ballast and relief of one square; see Roads. */
  private *roadTexture(x0: number, z0: number): Generator<undefined, THREE.Texture | undefined> {
    const S = this.q.bump > 0 && this.q.view > 500 ? 1024 : 512, px = yield* this.roads.map(x0, z0, 200, S); if (!px) return undefined;
    const t = new THREE.DataTexture(px, S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  /**
   * River and creeks: a strip in nine columns that knows its depth and its own direction, so the bed shows through near the
   * banks, the middle is dark, ripples run downstream and the surface takes the colour of the sky at a flat angle.
   */
  private readonly uWater = { value: 2 };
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
    // Drawn after everything solid: it bends what lies under it, takes the colour of its depth and mirrors the banks and the sky
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { ...lookAt(), uT: this.water, uDome: air.uDome, uDome0: air.uDome0, uDomeK: air.uDomeK, uSunG: air.uSunG, uAmb: air.uAmb, uWet: light.uWet, uRes: screen.uRes, uWq: this.uWater },
      vertexShader: 'attribute vec3 aWet;varying vec3 vWet,vW;void main(){vWet=aWet;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
      fragmentShader: `varying vec3 vWet,vW;uniform float uT,uWet,uDomeK;uniform int uWq;uniform vec2 uRes;uniform vec3 uSunG,uAmb;uniform sampler2D uDome,uDome0;
${NOISE}${SCREEN}${DOMEUV}
float wave(vec2 p){return vn(vec2(p.x*.42-uT*.55,p.y*.8))*.5+vn(vec2(p.x*1.15-uT*1.25+7.,p.y*1.9+uT*.12))*.32+vn(vec2(p.x*3.1-uT*1.9,p.y*4.3-uT*.4))*.18+vn(vec2(p.x*8.3-uT*2.6,p.y*9.1+uT*.7))*.05;}
vec2 drops(vec2 p){vec2 s=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(1.7+float(k)*.9)+float(k)*7.3,i=floor(q),r=vec2(hh(i),hh(i+9.1));float t=fract(uT*1.3+hh(i+4.7));vec2 d=fract(q)-.25-r*.5;float l=length(d),w=(l-t*.42)*26.;s+=d/max(l,1e-3)*sin(w)*exp(-w*w*.12)*(1.-t);}return s;}
void main(){vec2 wp=vWet.yz;vec3 V=normalize(cameraPosition-vW);float D=distance(cameraPosition,vW),fade=1./(1.+D*D*.0004),dp=vWet.x+(vn(wp*.35)-.5)*.22,e=.12,wv=wave(wp);if(dp<-.12)discard;
vec2 gr=vec2(wave(wp+vec2(e,0.))-wv,wave(wp+vec2(0.,e))-wv)/e*.22*mix(.25,1.,fade);if(uWet>.02)gr+=drops(vW.xz)*uWet*.28*fade;vec3 n=normalize(vec3(-gr.x,1.,-gr.y));
vec2 uv=gl_FragCoord.xy/uRes;float own=1./gl_FragCoord.w,sh=smoothstep(0.,.8,dp);vec2 bu=clamp(uv+n.xz*.07*sh/(1.+own*.12),vec2(.001),vec2(.999));if(uWq<1||texture(uPrevZ,bu).r<own)bu=uv;float th=clamp(texture(uPrevZ,bu).r-own,0.,30.);if(th<=0.)th=max(dp,0.);
vec3 lit=uSunG*max(uSunD.y,.05)*cloudShade(vW)+uAmb,T=exp(-th*vec3(1.15,.66,.72)),mud=vec3(.085,.075,.044)*lit*.3183,c=texture(uPrevC,bu).rgb*mix(vec3(1.),T,smoothstep(0.,.05,dp))+mud*(1.-exp(-th*.9));
float f=.02+.98*pow(1.-max(dot(n,V),0.),5.);vec3 R=reflect(-V,n);R.y=abs(R.y);vec2 du=domeUv(R);vec4 cl=mix(texture(uDome0,du),texture(uDome,du),uDomeK);vec3 sky=skyAt(normalize(vec3(R.x,max(R.y,.012),R.z)))*cl.a+cl.rgb;if(uWq>1){vec4 mr=mirror(vW+vec3(0.,.03,0.),R,uWq>2?260.:160.);sky=mix(sky,mr.rgb,mr.a);}
vec3 H=normalize(V+uSunD);float nh=max(dot(n,H),0.),a2=.0009,q=nh*nh*(a2-1.)+1.;sky+=uSunG*min(a2/(3.14159*q*q),400.)*.25*step(0.,uSunD.y)*cloudShade(vW);c=mix(c,sky,f);
float lace=vn(wp*vec2(2.2,3.1)-vec2(uT*.8,0.))*.6+vn(wp*vec2(7.,8.5)-vec2(uT*1.6,uT*.2))*.4,foam=smoothstep(.34,.03,dp)*smoothstep(.46,.72,lace)*.8+smoothstep(.70,.86,wv)*smoothstep(.45,.7,lace)*.35*fade;c=mix(c,vec3(.72,.72,.68)*lit*.3183,clamp(foam,0.,.85));
gl_FragColor=vec4(hazed(c,vW),1.);}` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = -2; this.after.add(o);
  }

  /* ── Zgrade i rekviziti ── */
  private structures() {
    const S = 64, by = new Map<string, Cell>(), at = (x: number, z: number) => { const i = Math.floor(x / S), j = Math.floor(z / S), k = i + ':' + j; let c = by.get(k); if (!c) { c = { x: (i + 0.5) * S, z: (j + 0.5) * S, b: [], p: [], f: [], bridges: [], level: 0, lamps: [], fires: [], chimneys: [], vanes: [] }; by.set(k, c); } return c; };
    for (const b of BUILDINGS) at(b.x, b.z).b.push(b);
    for (const p of this.w.props) if (p.k !== 'tree' && p.k !== 'pinetree') at(p.x, p.z).p.push(p);
    for (const f of FENCES) if (f[6]) { const g = new Geo(); this.fence(g, f[1], f[2], f[3], f[4], f[5], true); const m = new THREE.Mesh(g.build(), this.wood); m.castShadow = true; this.gates.set(f[6], m); this.group.add(m); } else at((f[1] + f[3]) / 2, (f[2] + f[4]) / 2).f.push(f);
    for (const b of BRIDGES) at((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2).bridges.push(b);
    this.cells = [...by.values()];
    const D = 192, tl = new Map<string, Tile>(), tile = (x: number, z: number) => { const i = Math.floor(x / D), j = Math.floor(z / D), k = i + ':' + j; let t = tl.get(k); if (!t) tl.set(k, (t = { x: (i + 0.5) * D, z: (j + 0.5) * D, b: [], p: [], f: [], bridges: [], stale: true })); return t; };
    for (const c of this.cells) { const t = tile(c.x, c.z); t.b.push(...c.b); t.p.push(...c.p.filter((p) => BIG.has(p.k))); t.f.push(...c.f.filter((f) => f[5])); t.bridges.push(...c.bridges); } this.tiles = [...tl.values()].filter((t) => t.b.length || t.p.length || t.f.length || t.bridges.length);
  }
  private sink: Pick<Cell, 'lamps' | 'fires' | 'chimneys' | 'vanes'> = { lamps: [], fires: [], chimneys: [], vanes: [] };
  private clearCell(c: Cell) {
    if (c.g) { this.group.remove(c.g); c.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry !== this.vaneGeo) m.geometry.dispose(); }); delete c.g; }
    for (const b of c.b) this.dropInterior(b.id);
    c.lamps = []; c.fires = []; c.chimneys = []; c.vanes = []; c.level = 0;
  }
  private lit = '';
  /** Where daylight comes into the room the player is in. */
  private windows(b: Building, y: number) {
    this.lit = b.id; const l = b.kind === 'mine' ? [] : holes(b).slice().sort((p, q) => q.w * (q.y1 - q.y0) - p.w * (p.y1 - p.y0)), a = doorYaw[b.door];
    light.uWin.value.forEach((v, i) => { const h = l[i]; if (!h) { v.set(0, 0, 0, 0); return; } const f = h.side === 'f' || h.side === 'b', s = h.side === 'f' || h.side === 'r' ? 1 : -1, lx = f ? h.c : (s * b.w) / 2, lz = f ? (s * b.d) / 2 : h.c, [x, z] = L(b, lx, lz), nx = f ? 0 : -s, nz = f ? -s : 0; v.set(x, y + (h.y0 + h.y1) / 2, z, h.w * (h.y1 - h.y0) * (h.door && h.side === 'f' && this.porch(b) ? 0.55 : 1)); light.uWinN.value[i]!.set(nx * Math.cos(a) + nz * Math.sin(a), 0, -nx * Math.sin(a) + nz * Math.cos(a)); });
  }
  private dropInterior(id: string) { for (const o of this.interiors.get(id) ?? []) { this.group.remove(o); (o as THREE.Mesh).geometry.dispose(); } this.interiors.delete(id); this.roomLamps.delete(id); }
  /** Every shutter and railing of one block, a house at a time so that no frame has to wait for a whole street. */
  private *buildCell(c: Cell): Generator<undefined, void> {
    this.clearCell(c);
    const group = new THREE.Group(), wood = new Geo(), plain = new Geo(), glass = new Geo(), panes = new Geo(), glassware = new Geo(), paper = new Geo(), here = () => { this.sink = c; this.into = group; this.paneGeo = panes; this.crGeo = glassware; this.lbGeo = paper; }; plain.mat = MAT.plain;
    for (const b of c.b) { here(); this.building(b, wood, glass); if (b.sign) group.add(this.sign(b)); yield; }
    let n = 0; for (const q of c.p) { if (n++ % 6 === 5) yield; here(); wood.mat = MAT.plank; plain.mat = MAT.plain; this.prop(q, wood, plain, glass); if (q.k === 'streetsign' || q.k === 'signpost') group.add(q.k === 'signpost' ? this.wayPost(q) : this.streetSign(q)); }
    here(); wood.mat = MAT.plank; for (const [, x0, z0, x1, z1, tall] of c.f) this.fence(wood, x0, z0, x1, z1, tall, false);
    for (const b of c.bridges) this.bridge(wood, b);
    wood.root.identity(); plain.root.identity(); yield;
    for (const [g, m] of [[wood, this.wood], [plain, this.plain], [glass, this.glass]] as const) if (!g.empty) { const o = new THREE.Mesh(g.build(), m); o.castShadow = m !== this.glass; o.receiveShadow = true; group.add(o); yield; }
    for (const g of [wood, plain]) if (g.pile) { group.add(g.pile.mesh()); yield; }
    if (!paper.empty) { const o = new THREE.Mesh(paper.build(), labelMat()); o.receiveShadow = true; group.add(o); }
    if (!glassware.empty) { const o = new THREE.Mesh(glassware.build(), crystal); o.renderOrder = 2; group.add(o); }
    if (!panes.empty) { const o = new THREE.Mesh(panes.build(), this.pane); o.renderOrder = 3; group.add(o); }
    const gm = this.grounding(c.b, c.p); if (gm) group.add(gm);
    c.g = group; c.level = 2; c.solid = true; this.group.add(group);
  }
  /** Silhouettes, colours and lit windows of 192 m of county. Kept for good: they are light, and a town must never appear out of nothing. */
  private *buildTile(t: Tile): Generator<undefined, void> {
    t.stale = false; const group = new THREE.Group(), wood = new Geo(), glass = new Geo(), sink = { lamps: [], fires: [], chimneys: [], vanes: [] }, here = () => { this.sink = sink; this.into = group; this.paneGeo = new Geo(); };
    wood.far = true; let n = 0; for (const b of t.b) { here(); this.shell(b, wood, glass); if (n++ % 4 === 3) yield; }
    for (const q of t.p) { if (n++ % 8 === 7) yield; here(); wood.mat = MAT.plank; this.prop(q, wood, wood, glass); }
    here(); wood.mat = MAT.plank; for (const [, x0, z0, x1, z1, tall] of t.f) this.fence(wood, x0, z0, x1, z1, tall, false); for (const b of t.bridges) this.bridge(wood, b); wood.root.identity(); yield;
    group.clear(); for (const [g, m] of [[wood, this.woodFar], [glass, this.glassFar]] as const) if (!g.empty) group.add(new THREE.Mesh(g.build(), m));
    if (t.g) { this.group.remove(t.g); t.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); } t.g = group; this.group.add(group);
  }
  private into!: THREE.Group;
  /** Linings, ceiling, lamps and furniture are made for houses the player is close to, well before the door. */
  private *interior(b: Building): Generator<undefined, void> {
    const g = new Geo(), gl = new Geo(), root = new THREE.Matrix4().makeRotationY(doorYaw[b.door]).setPosition(b.x, this.y(b.x, b.z), b.z), out: THREE.Object3D[] = [];
    const cr = this.crGeo = new Geo(), lb = this.lbGeo = new Geo(); for (const q of [g, gl, cr, lb]) q.root.copy(root); for (const f of furnOf(b)) { this.furn(g, gl, f, b); yield; } decor({ g, gl, cr, lb }, b, holes(b)); yield;
    this.roomLamps.set(b.id, room(b, g, gl).map((q) => new THREE.Vector3(...q).applyMatrix4(root))); yield;
    for (const [q, m] of [[g, this.wood], [gl, this.bulb], [lb, labelMat()], [cr, crystal]] as const) if (!q.empty) { const o = new THREE.Mesh(q.build(), m); o.receiveShadow = q !== cr; o.castShadow = q === g; if (q === cr) o.renderOrder = 2; this.group.add(o); out.push(o); yield; }
    if (g.pile) { const o = g.pile.mesh(); this.group.add(o); out.push(o); }
    this.interiors.set(b.id, out);
  }
  /** Distant version of a building. */
  private shell(b: Building, g: Geo, gl: Geo) {
    const y = this.y(b.x, b.z), root = new THREE.Matrix4().makeRotationY(doorYaw[b.door]).setPosition(b.x, y, b.z), { w, d, h } = b, trim = aged(b.trim, 0.4), hw = w / 2, hd = d / 2, c = aged(b.color), [roofM, roofC] = roofOf(b);
    g.root.copy(root); gl.root.copy(root);
    g.weather = { ground: y, eave: y + h }; g.use(MAT.stone).bx(0, -1.2, 0, w + 0.3, 1.22, d + 0.3, OLD.stone).use(this.wallMat(b)).bx(0, 0, 0, w + 0.28, h, d + 0.28, c).use(MAT.paint).bx(0, 0.1, hd + 0.15, Math.min(b.doorW, 3), 2.3, 0.1, trim);
    for (const x of [-hw * 0.6, hw * 0.6]) for (let f = 0; f < b.floors; f++) { g.box(x, 1.7 + f * 2.9, hd + 0.16, 1.26, 1.5, 0.08, trim); gl.box(x, 1.7 + f * 2.9, hd + 0.2, 1, 1.25, 0.03, glow(b, Math.round(x) + f * 7)); }
    for (const s of [-1, 1]) gl.box(s * (hw + 0.16), 1.7, 0, 0.05, 1.2, 1, glow(b, 40 + s));
    if (this.porch(b)) g.use(MAT.shingle).box(0, 2.86, hd + 1.15, w + 0.6, 0.12, 2.5, roofC, { rx: 0.13 }).use(MAT.paint).bx(-hw + 0.1, 0, hd + 2, 0.15, 2.72, 0.15, trim).bx(hw - 0.1, 0, hd + 2, 0.15, 2.72, 0.15, trim);
    this.roof(b, g, g, roofC, this.wallMat(b), roofM);
    if (b.kind === 'church') g.use(MAT.paint).bx(0, h, hd - 1.6, 2.8, 4.6, 2.8, c).cyl(0, h + 6.1, hd - 1.6, 0.05, 2.1, 2.8, 0x4a4f50, { ry: Math.PI / 4 }, 4); g.weather = undefined;
  }
  private porch(b: Building) { return !['mine', 'stable', 'church', 'shed', 'warehouse', 'barracks', 'sawmill', 'smithy', 'depot'].includes(b.kind); }
  private wallMat(b: Building) { return skinMat(b); }
  /** False front, gable or hipped roof; `r` takes the roof itself, `g` the walls that rise into it. */
  private roof(b: Building, g: Geo, r: Geo, roofC: number, wall: number, roofM: number = MAT.shingle) {
    const { w, d, h } = b, up = roofM === MAT.tin ? { v: 1 as const } : {}, trim = aged(b.trim, 0.4), hw = w / 2, hd = d / 2, c = aged(b.color), dark = new THREE.Color(c).multiplyScalar(0.8).getHex();
    r.use(MAT.shingle); g.use(wall);
    if (b.roof === 'front') {
      r.use(MAT.shingle).box(0, h + 0.13 + d * 0.026, -0.1, w + 0.3, 0.16, d + 0.3, roofC, { rx: -0.05 }); g.use(wall); for (const s of [-1, 1]) g.box(s * hw, h + d * 0.013 + 0.02, 0, 0.27, d * 0.05 + 0.1, d + 0.2, c, { rx: -0.026 });
      g.use(wall).bx(0, h, hd + 0.14, w + 0.5, 1.9, 0.22, c).bx(0, h + 1.85, hd + 0.16, w + 0.9, 0.18, 0.45, trim).bx(0, h - 0.12, hd + 0.18, w + 0.6, 0.14, 0.34, trim);
      const v = b.style ? Math.floor(hash2(b.x, b.z, 12) * 3) : w > 11 ? 0 : 3;
      if (v === 0) g.bx(0, h + 1.9, hd + 0.14, w * 0.4, 0.55, 0.2, c).bx(0, h + 2.42, hd + 0.16, w * 0.4 + 0.3, 0.14, 0.4, trim);
      else if (v === 1) g.gable(0, h + 2, hd + 0.14, w * 0.7, 0.9, 0.2, c).box(-w * 0.175, h + 2.48, hd + 0.16, w * 0.35 + 0.3, 0.12, 0.36, trim, { rz: Math.atan2(0.9, w * 0.35) }).box(w * 0.175, h + 2.48, hd + 0.16, w * 0.35 + 0.3, 0.12, 0.36, trim, { rz: -Math.atan2(0.9, w * 0.35) });
      else if (v === 2) for (const s of [-1, 0, 1]) g.bx(s * w * 0.42, h + 1.95, hd + 0.16, 0.5, 0.45, 0.4, trim);
    } else if (b.roof === 'hip') {
      const rh = Math.min(w, d) * 0.3; r.use(roofM).hip(0, h, 0, w + 1, rh, d + 1, roofC); r.use(MAT.paint).box(0, h + 0.02, 0, w + 1.04, 0.14, d + 1.04, trim);
    } else {
      const rh = w * 0.3, a = Math.atan2(rh, hw), sl = Math.hypot(rh, hw) + 0.55;
      g.use(wall).gable(0, h, hd - 0.14, w, rh, 0.28, c).gable(0, h, -hd + 0.14, w, rh, 0.28, dark); r.use(roofM);
      for (const s of [-1, 1]) r.box(s * (hw / 2 + 0.16), h + rh / 2 - 0.03, 0, sl, 0.14, d + 1, roofC, { rz: -s * a, ...up }); r.use(MAT.plank); for (let q = -hd + 0.4; q < hd; q += 0.9) for (const s of [-1, 1]) r.box(s * (hw + 0.24), h - 0.13, q, 0.62, 0.1, 0.07, OLD.oak, { rz: -s * a });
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
      two.forEach(([name], i) => { x.fillStyle = i ? '#2f4a45' : '#3a2a1e'; x.fillRect(0, i * 96, 512, 96); x.strokeStyle = '#e6d6b2'; x.lineWidth = 5; x.strokeRect(7, i * 96 + 7, 498, 82); x.fillStyle = '#f4e8c9'; x.textAlign = 'center'; x.textBaseline = 'middle'; let q = 58; do { x.font = `700 ${q}px "Old Standard TT", Georgia, serif`; q -= 3; } while (x.measureText(name).width > 460 && q > 20); x.fillText(name, 256, i * 96 + 51); });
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
    for (const c of touched) { if (c.level) this.clearCell(c); const x = (Math.floor(c.x / 192) + 0.5) * 192, z = (Math.floor(c.z / 192) + 0.5) * 192, t = this.tiles.find((o) => o.x === x && o.z === z), big = c.p.filter((p) => BIG.has(p.k)); if (t) { const at = (p: Prop) => Math.floor(p.x / S) === Math.floor(c.x / S) && Math.floor(p.z / S) === Math.floor(c.z / S); t.p = [...t.p.filter((p) => !at(p)), ...big]; t.stale = true; } else if (big.length) this.tiles.push({ x, z, b: [], p: big, f: [], bridges: [], stale: true }); }
  }
  /** The railway: sleepers and rails follow the levelled bed. */
  private rails() {
    for (let i = 0; i < RAIL.length - 1; i++) {
      const [ax, az] = RAIL[i]!, [bx, bz] = RAIL[i + 1]!, L = dist2(ax, az, bx, bz), n = Math.ceil(L / 60), yaw = Math.atan2(bx - ax, bz - az), P = (t: number): [number, number] => [ax + ((bx - ax) * t) / L, az + ((bz - az) * t) / L];
      for (let k = 0; k < n; k++) { const t0 = (k * L) / n, t1 = ((k + 1) * L) / n, [mx, mz] = P((t0 + t1) / 2); this.lazy.push({ x: mx, z: mz, r: 40, near: true, make: function* (this: WorldView): Generator<undefined, Made> {
        const g = new Geo(); for (let t = t0; t < t1; t += 0.85) { const [x, z] = P(t); g.box(x, this.y(x, z) + 0.09, z, 2.3, 0.16, 0.26, 0x4a3728, { ry: yaw, j: hash2(Math.round(t * 9), k, 3) * 0.05 }); }
        g.use(MAT.plain); for (let t = t0; t < t1 - 0.1; t += 6) { const e = Math.min(t1, t + 6), [x, z] = P(t), [x2, z2] = P(e), y = this.y(x, z), y2 = this.y(x2, z2), l = e - t; for (const s of [-0.72, 0.72]) g.box((x + x2) / 2 + Math.cos(yaw) * s, (y + y2) / 2 + 0.23, (z + z2) / 2 - Math.sin(yaw) * s, 0.09, 0.13, l + 0.05, 0x8a8f94, { ry: yaw, rx: -Math.atan2(y2 - y, l) }); }
        const m = new THREE.Mesh(g.build(), this.wood); m.receiveShadow = true; yield; return [m];
      }.bind(this) }); }
    }
  }
  private signMat(t: string, wall = false) { const k = t + wall; let m = this.signTex.get(k); if (!m) { const map = paintSign(t, Math.floor(hash2(t.length * 7 + t.charCodeAt(0), t.charCodeAt(t.length - 1) * 3 + t.charCodeAt(1), 5) * 9973), wall ? 768 : 1024, wall ? 322 : 192, wall); m = litMaterial(wall ? { map, roughness: 0.92, transparent: true, opacity: 0.72, depthWrite: false } : { map, roughness: 0.84 }, wall ? 'mapw' : 'map', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness-uWet*.4;diffuseColor.rgb*=1.-.25*uWet;'); }); this.signTex.set(k, m); } return m; }
  private sign(b: Building): THREE.Group {
    const o = new THREE.Group(), w = Math.min(b.w * 0.72, 7.5), h = (w / 1024) * 192, y = this.y(b.x, b.z), f = b.roof === 'front', [x, z] = L(b, 0, b.d / 2 + (f ? 0.37 : 0.42)), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.signMat(b.sign!));
    m.position.z = 0.035; const back = new Geo(); back.weather = { ground: -5, eave: h / 2 + 0.05 }; back.use(MAT.plank).box(0, 0, 0, w + 0.06, h + 0.06, 0.06, OLD.darkWood).box(0, h / 2 + 0.05, 0.02, w + 0.2, 0.05, 0.14, OLD.oak); for (const s of [-1, 1]) back.use(MAT.iron).box(s * w * 0.36, h / 2 + 0.2, 0, 0.03, 0.36, 0.03, OLD.rust);
    const q = new THREE.Mesh(back.build(), this.wood); q.castShadow = true; m.receiveShadow = q.receiveShadow = true; o.add(q, m); o.position.set(x, y + (f ? b.h + 0.95 : b.roof === 'hip' ? b.h - 0.55 : b.h + 0.55), z); o.rotation.y = doorYaw[b.door]; o.rotation.z = (hash2(b.x, b.z, 58) - 0.5) * 0.016; return o;
  }
  /** A small board on an iron arm, square to the street, so that a trade can be read by whoever walks along the front. It moves in the wind. */
  private shingle(b: Building) {
    const t = HANG[b.kind]; if (!t || !this.porch(b) || derelict(b)) return; const hv = (n: number) => hash2(Math.round(b.x * 3), Math.round(b.z * 3), n), s = hv(61) < 0.5 ? -1 : 1, W = 0.92, Hh = 0.385, x = s * Math.min(b.w / 2 - 0.55, (b.doorW ?? 1.2) / 2 + 0.95), key = 'hang' + t;
    let m = this.signTex.get(key); if (!m) { m = litMaterial({ map: paintSign(t, 31 + t.length * 97 + t.charCodeAt(0), 512, 214), roughness: 0.86 }, 'map'); this.signTex.set(key, m); }
    let q = this.hangGeo; if (!q) { const k = new Geo(); k.use(MAT.plank).box(0, -Hh / 2 - 0.16, 0, W + 0.07, Hh + 0.06, 0.035, OLD.darkWood).use(MAT.iron); for (const e of [-1, 1]) k.box(e * W * 0.36, -0.08, 0, 0.012, 0.18, 0.012, OLD.rust); q = this.hangGeo = k.build(); q.userData['shared'] = true; }
    const o = new THREE.Group(), h = new THREE.Group(), body = new THREE.Mesh(q, this.wood), [wx, wz] = L(b, x, b.d / 2 + 1.12); body.castShadow = true; o.add(body); for (const e of [0, 1]) { const p = new THREE.Mesh(this.hangFace ??= Object.assign(new THREE.PlaneGeometry(W, Hh), { userData: { shared: true } }), m); p.position.set(0, -Hh / 2 - 0.16, e ? -0.022 : 0.022); p.rotation.y = e * Math.PI; o.add(p); }
    h.position.set(wx, this.y(b.x, b.z) + 2.72, wz); h.rotation.y = doorYaw[b.door] + Math.PI / 2; o.userData['sw'] = 0.7 + hv(62); h.add(o); this.sink.vanes.push(o); this.into.add(h);
  }
  private hangGeo: THREE.BufferGeometry | undefined; private hangFace: THREE.PlaneGeometry | undefined;
  private building(b: Building, g: Geo, gl: Geo) {
    const y = this.y(b.x, b.z), root = new THREE.Matrix4().makeRotationY(doorYaw[b.door]).setPosition(b.x, y, b.z);
    g.root.copy(root); gl.root.copy(root); this.paneGeo.root.copy(root); this.crGeo.root.copy(root); this.lbGeo.root.copy(root);
    const { w, d, h } = b, trim = aged(b.trim, 0.4), hw = w / 2, hd = d / 2, c = aged(b.color), T = 0.28, [roofM, roofC] = roofOf(b), pn = this.paneGeo;
    const dark = new THREE.Color(c).multiplyScalar(0.8).getHex();
    const wall = this.wallMat(b);
    const old = derelict(b), many = this.porch(b); g.weather = { ground: y, eave: y + h };
    g.use(MAT.stone).bx(0, -1.2, 0, w + 0.3, 1.22, d + 0.3, OLD.stone).use(wall); // temelj
    if (b.enter) {
      const list = holes(b);
      g.weather = undefined; { const dirt = b.kind === 'stable' || b.kind === 'smithy' || b.kind === 'mine'; g.use(dirt ? MAT.earth : MAT.floor).bx(0, 0.02, 0, w, 0.12, d, dirt ? 0x7a6650 : styleOf(b).floor); g.use(wall); }; g.weather = { ground: y, eave: y + h };
      for (const q of ['f', 'b', 'l', 'r'] as const) wallSide(g, b, q, list, 0, h, T, 0, q === 'f' || (q === 'b' && b.back) ? c : dark);
      // Otvorena vratnica
      for (const z of b.back ? [hd, -hd] : [hd]) { const lw = Math.min(b.doorW * 0.5, 1.6), dw = b.doorW / 2; g.bx(-dw - 0.05, 0.14, z + 0.14 * Math.sign(z) + (lw / 2) * Math.sign(z), 0.08, 2.35, lw, trim); if (b.doorW > 3) g.bx(dw + 0.05, 0.14, z + 0.14 + lw / 2, 0.08, 2.35, lw, trim); }
    } else {
      g.bx(0, 0, 0, w + T, h, d + T, c);
      if (b.kind !== 'church') door(g, gl, b, hd + T / 2 + 0.05); else { g.use(MAT.plank); for (const e of [-1, 1]) { g.bx(e * 0.41, 0.1, hd + T / 2 + 0.05, 0.8, 2.6, 0.08, OLD.darkWood, { v: 1 }); for (const q of [0.5, 1.4, 2.3]) g.use(MAT.iron).box(e * 0.5, q, hd + T / 2 + 0.1, 0.56, 0.05, 0.02, OLD.rust).use(MAT.plank); } }
    }
    dress(g, b, T);
    // Okviri, kutovi, prozori
    g.use(MAT.paint);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.bx(sx * (hw + T / 2 + 0.02), 0, sz * (hd - 0.04), 0.06, h, 0.36, trim).bx(sx * (hw - 0.04), 0, sz * (hd + T / 2 + 0.02), 0.36, h, 0.06, trim);
    // Frames stand proud of the wall, muntins sit in the opening; an enterable house has real glass, a closed one dark panes
    const win = (x: number, wy: number, z: number, side: boolean, ww = 1, wh = 1.25, real = b.enter && wy < 3) => {
      const o = side ? Math.sign(x) : Math.sign(z), put = (n: number, a: number, y: number, dn: number, da: number, hh: number, color: number, q = g) => (side ? q.box(x + o * n, y, z + a, dn, hh, da, color) : q.box(x + a, y, z + o * n, da, hh, dn, color));
      for (const e of [-1, 1]) { put(0.16, e * (ww / 2 + 0.07), wy, 0.1, 0.14, wh + 0.28, trim); put(0.16, 0, wy + e * (wh / 2 + 0.07), 0.1 + (e < 0 ? 0.08 : 0), ww + 0.32, 0.14, trim); }
      put(0.02, 0, wy, 0.05, 0.05, wh, trim); put(0.02, 0, wy, 0.05, ww, 0.05, trim); put(0.03, 0, wy + wh * 0.25, 0.03, ww, 0.03, trim);
      if (real) put(0, 0, wy, 0.012, ww, wh, 0xffffff, pn); else { if (old) { put(0.145, 0, wy, 0.01, ww, wh, 0x14110e); boardUp(g, x, wy, side ? z : hd, side, Math.round(x * 7 + z * 3 + wy)); } else put(0.145, 0, wy, 0.01, ww, wh, glow(b, Math.round(x * 3 + z * 7 + wy)), gl); }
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
      const pd = 2.2, pz = hd + pd / 2, hv = (n: number) => hash2(Math.round(b.x * 3), Math.round(b.z * 3), n), pv = b.style === 'log' ? 2 : Math.floor(hv(31) * 4), rv = Math.floor(hv(32) * 4), gone = old ? 0.35 : 0;
      g.weather = { ground: y - 0.4, eave: y + 2.9 }; g.use(MAT.boards); for (let q = 0, i = 0; q < w + 0.2 - 0.1; i++) { const bw = Math.min(w + 0.2 - q, 0.9 + hash2(i, Math.round(b.x), 4) * 0.7); if (hash2(i, Math.round(b.z), 5) >= gone * 0.4) g.bx(-hw - 0.1 + q + bw / 2, (hash2(i, Math.round(b.z), 6) - 0.5) * 0.03, pz + (hash2(i, Math.round(b.x), 16) - 0.5) * 0.09, bw - 0.014, 0.1, pd + hash2(i, Math.round(b.z), 17) * 0.05, [OLD.oak, OLD.oak, 0x94785a, 0x7a5f45, 0x8f8272][Math.floor(hash2(i, Math.round(b.x), 18) * 5)]!, { v: 1, j: (hash2(i, Math.round(b.z), 7) - 0.5) * 0.09, rz: (hash2(i, Math.round(b.x), 19) - 0.5) * 0.016 }); q += bw; }
      g.bx(0, 0, hd + pd + 0.2, 1.8, 0.06, 0.5, OLD.oak).bx(0, -0.3, hd + pd + 0.02, w + 0.2, 0.3, 0.06, OLD.darkWood); g.use(roofM);
      g.box(0, 2.86, pz + 0.05, w + 0.6, 0.1, pd + 0.35, roofC, { rx: 0.13, ...(roofM === MAT.tin ? { v: 1 as const } : {}) }).use(MAT.plank); for (let x = -hw; x <= hw; x += 0.85) g.box(x, 2.76, pz + 0.05, 0.07, 0.1, pd + 0.2, OLD.oak, { rx: 0.13 }); g.use(MAT.paint).box(0, 2.62, hd + pd - 0.12, w + 0.3, 0.12, 0.1, trim);
      for (const x of [-hw + 0.1, hw - 0.1, ...(w > 10 ? [-w * 0.2, w * 0.2] : [])]) { const pz2 = hd + pd - 0.12;
        if (pv === 0) g.cyl(x, 1.4, pz2, 0.055, 0.07, 2.4, trim, {}, 10).bx(x, 0, pz2, 0.17, 0.5, 0.17, trim).bx(x, 2.3, pz2, 0.17, 0.34, 0.17, trim).cyl(x, 0.62, pz2, 0.1, 0.1, 0.07, trim, {}, 10).cyl(x, 2.12, pz2, 0.1, 0.1, 0.07, trim, {}, 10).cyl(x, 1.3, pz2, 0.085, 0.085, 0.12, trim, {}, 10); else if (pv === 2) g.use(MAT.bark).cyl(x, 1.33, pz2, 0.075, 0.1, 2.68, OLD.oak, { rz: (hash2(Math.round(x * 9), 3, 7) - 0.5) * 0.03 }, 8).use(MAT.paint); else g.bx(x, 0, pz2, 0.15, 2.68, 0.15, trim);
        if (pv !== 2) for (const s of [-1, 1]) if (Math.abs(x + s * 0.3) < hw) g.box(x + s * 0.21, 2.38, pz2, 0.07, pv === 3 ? 0.66 : 0.52, 0.07, trim, { rz: -s * (pv === 3 ? 0.62 : 0.8) }); if (pv === 3) g.box(x, 2.5, pz2, 0.5, 0.06, 0.05, trim); }
      for (const s of [-1, 1]) { const len = hw - 1.9, mid = s * (hw - len / 2), rz = hd + pd - 0.12; if (len > 1 && rv !== 3) { g.bx(mid, 0.86, rz, len, 0.07, 0.08, trim, old ? { rz: s * 0.05 } : {}).bx(mid, 0.2, rz, len, 0.05, 0.05, trim); if (rv === 0) for (let q = 0.25; q < len; q += 0.21) { if (hash2(Math.round(q * 20), s + 3, 8) > gone) g.bx(s * (hw - q), 0.24, rz, 0.035, 0.62, 0.035, trim); } else if (rv === 1) { const n = Math.max(1, Math.round(len / 1.1)), l = len / n, a = Math.atan2(0.6, l); for (let i = 0; i < n; i++) for (const e of [-1, 1]) g.box(mid - len / 2 + l * (i + 0.5), 0.55, rz, Math.hypot(l, 0.6), 0.045, 0.035, trim, { rz: e * a }); } else for (const yy of [0.42, 0.64]) g.box(mid, yy, rz, len, 0.09, 0.03, trim); } }
      g.weather = { ground: y, eave: y + h };
    }
    if (b.kind !== 'mine') { extras(g, gl, b, many); if (!derelict(b)) { dressing(g, b); yard(g, b); } this.shingle(b); const ad = adOf(b); if (ad) { const s = hash2(Math.round(b.x), Math.round(b.z), 57) < 0.5 ? -1 : 1, one = b.floors === 1, aw = Math.min(d * 0.42, 4.6), m = new THREE.Mesh(new THREE.PlaneGeometry(aw, aw * 0.42), this.signMat(ad, true)), zz = one ? d * 0.03 : -d * 0.12, [x, z] = L(b, s * (hw + T / 2 + 0.045), zz); m.position.set(x, y + (one ? Math.min(h - aw * 0.21 - 0.12, 2.62) : 4.35), z); m.rotation.y = doorYaw[b.door] + (s * Math.PI) / 2; m.receiveShadow = true; if (!one || !openings(b).some((o) => o.side === (s < 0 ? 'l' : 'r') && Math.abs(o.c - zz) < aw / 2 + o.w / 2)) this.into.add(m); } }
    // The roof is part of the house: it never lifts away, whoever is inside
    const r = g; this.detail(b, g, gl, r, y);
    this.roof(b, g, r, roofC, wall, roofM);
    g.weather = undefined; g.use(MAT.paint); if (b.kind === 'church') { g.bx(0, h, hd - 1.6, 2.8, 4.6, 2.8, c).bx(0, h + 4.6, hd - 1.6, 3.2, 0.2, 3.2, trim).cyl(0, h + 6.1, hd - 1.6, 0.05, 2.1, 2.8, 0x4a4f50, { ry: Math.PI / 4 }, 4).cyl(0, h + 3.4, hd - 0.15, 0.3, 0.55, 0.8, 0xb58a3a, {}, 10).box(0, h + 7.9, hd - 1.6, 0.1, 1.1, 0.1, trim).box(0, h + 8.05, hd - 1.6, 0.6, 0.1, 0.1, trim); for (const s of [-1, 1]) win(s * hw, 2.2, 1, true, 0.8, 2); }
    if (!['mine', 'church', 'stable', 'warehouse', 'shed', 'sawmill', 'workshop'].includes(b.kind) && hash2(b.x, b.z, 9) > 0.25) { const cx = hw * 0.55, cz = -hd * 0.5; r.use(b.kind === 'deco' ? MAT.stone : MAT.brick).bx(cx, h + 0.12, cz, 0.7, b.roof === 'front' ? 1.2 : 2.3, 0.7, b.kind === 'deco' ? 0x9a8e7e : 0xa4604a).bx(cx, h + (b.roof === 'front' ? 1.3 : 2.4), cz, 0.85, 0.16, 0.85, 0x5a3a2e); const [wx, wz] = L(b, cx, cz); this.sink.chimneys.push(new THREE.Vector3(wx, y + h + 2.2, wz)); }
  }
  /** What tells one house from the next: each trade and each farm has its own features. */
  private detail(b: Building, g: Geo, gl: Geo, r: Geo, y: number) {
    const { w, d, h } = b, trim = aged(b.trim, 0.4), hw = w / 2, hd = d / 2, rh = b.roof === 'gable' ? w * 0.3 : 0, fz = hd + 2.2, D = 0x553823, I = 0x3a3d40;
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
        if (b.floors === 2) { // The rooms upstairs open onto a gallery that stands on the porch posts
          const zz = fz - 0.12, P = [-hw + 0.1, -w * 0.2, w * 0.2, hw - 0.1]; g.use(MAT.boards).bx(0, 3.02, hd + 1.15, w + 0.4, 0.09, 2.35, 0x8a6c4c, { v: 1 }).use(MAT.paint).bx(0, 2.86, fz + 0.06, w + 0.44, 0.24, 0.05, trim);
          for (const x of P) { g.bx(x, 3.11, zz, 0.17, 0.96, 0.17, trim).cyl(x, 4.75, zz, 0.052, 0.068, 1.5, trim, {}, 12).bx(x, 5.44, zz, 0.17, 0.16, 0.17, trim).cyl(x, 4.12, zz, 0.09, 0.09, 0.06, trim, {}, 12); for (const s2 of [-1, 1]) if (Math.abs(x + s2 * 0.4) < hw) for (let i = 0; i < 4; i++) g.box(x + s2 * (0.12 + i * 0.1), 5.36 - i * 0.02 - (3 - i) ** 2 * 0.026, zz, 0.09, 0.14, 0.05, trim, { rz: -s2 * (0.95 - i * 0.2) }); }
          for (const [y0, th] of [[4, 0.07], [3.24, 0.05]] as const) { g.bx(0, y0, zz, w - 0.1, th, 0.09, trim); for (const e of [-1, 1]) g.bx(e * (hw - 0.1), y0, hd + 1.1, 0.09, th, 2.05, trim); }
          for (let x = -hw + 0.28; x < hw - 0.15; x += 0.155) if (P.every((p) => Math.abs(p - x) > 0.12)) g.cyl(x, 3.64, zz, 0.013, 0.02, 0.72, trim, {}, 6).cyl(x, 3.62, zz, 0.032, 0.032, 0.09, trim, {}, 7); for (const e of [-1, 1]) for (let z = 0.35; z < 2; z += 0.2) g.cyl(e * (hw - 0.1), 3.64, hd + z, 0.015, 0.02, 0.72, trim, {}, 6);
          g.use(roofOf(b)[0]).box(0, 5.72, hd + 1.2, w + 0.7, 0.07, 2.7, roofOf(b)[1], { rx: 0.13 }).use(MAT.plank); for (let x = -hw; x <= hw; x += 0.72) g.box(x, 5.63, hd + 1.2, 0.07, 0.11, 2.6, OLD.oak, { rx: 0.13 }); g.use(MAT.paint).box(0, 5.52, fz + 0.02, w + 0.4, 0.14, 0.08, trim);
          for (const x of [-wx, wx]) shutters(x, 4.6, 0x3f4f46); for (let x = -hw + 0.2; x <= hw - 0.1; x += 0.62) g.bx(x, h - 0.44, hd + 0.3, 0.1, 0.34, 0.24, trim).bx(x, h + 1.56, hd + 0.34, 0.1, 0.28, 0.22, trim);
          for (const x of [-w * 0.32, w * 0.32]) { g.use(MAT.iron).cyl(x, 5.3, fz - 0.5, 0.012, 0.012, 0.4, I, {}, 5).cyl(x, 5.12, fz - 0.5, 0.05, 0.1, 0.09, I, {}, 8); gl.cyl(x, 4.98, fz - 0.5, 0.07, 0.055, 0.2, 0xffffff, {}, 8); }
          for (const [t, x, ww] of [['SALOON', 0, 4.4], ['BEER', -w * 0.34, 1.9], ['WHISKEY', w * 0.34, 2.1]] as const) { const o = new THREE.Mesh(new THREE.PlaneGeometry(ww, ww * 0.1875), this.signMat(t)), [a, c2] = L(b, x, fz + 0.04); o.position.set(a, y + 3.6, c2); o.rotation.y = doorYaw[b.door]; o.castShadow = o.receiveShadow = true; this.into.add(o); g.use(MAT.plank).box(x, 3.6, fz + 0.0, ww + 0.05, ww * 0.1875 + 0.05, 0.05, OLD.darkWood); } g.use(MAT.paint);
        }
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
      case 'store': for (let i = 0; i < 12; i++) g.box(-hw + (i + 0.5) * (w / 12), 2.6, fz + 0.45, w / 12, 0.04, 0.95, i % 2 ? 0xe6dcc4 : 0x9a3b2c, { rx: 0.5 }); for (const s of [-1, 1]) { g.use(MAT.plank).bx(s * wx, 0.1, hd + 0.6, 1.7, 0.6, 0.6, 0x9a7446).use(MAT.plain); for (let i = 0; i < 34; i++) { const q = i % 12, r = Math.floor(i / 12); g.ell(s * wx - 0.68 + q * 0.122 + (r % 2) * 0.05, 0.735 + hash2(i, 3, 1) * 0.02, hd + 0.4 + r * 0.13, 0.055, 0.052, 0.055, s > 0 ? [0x8a3426, 0x7a2c22, 0x96502c][i % 3]! : [0xa8843c, 0x9a7a40, 0xb0904a][i % 3]!, { ry: i }, 9); } g.use(MAT.paint); } break;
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
        break;
      }
      case 'church': g.use(MAT.stone).bx(0, 0, hd + 0.5, 2.6, 0.14, 1, 0x9a9080); break;
    }
    void y;
  }
  private furn12(g: Geo, gl: Geo, f: Furn): boolean {
    const { x, z, w, d, h } = f, br = 0x6d5038, dk = 0x4a3222, b = 0.14, I = 0x3a3d40, long = w > d;
    switch (f.k) {
      case 'dummy': g.cyl(x, 0.5, z, 0.03, 0.03, 0.8, dk).cyl(x, 0.17, z, 0.2, 0.24, 0.06, dk).use(MAT.cloth).loft(x, 0.85, z, [[0, 0.17, 0.13], [0.2, 0.15, 0.11], [0.45, 0.2, 0.13], [0.62, 0.19, 0.11], [0.7, 0.06, 0.06]], z > 1 ? 0x4a3a40 : 0x44504a); break;
      case 'rail': g.bx(x, h - 0.08, z, w, 0.1, 0.14, dk); for (let i = 0; i < w; i += 0.4) g.bx(x - w / 2 + 0.1 + i, b, z, 0.06, h - 0.2, 0.06, br); break;
      case 'flagstand': g.cyl(x, 1.35, z, 0.025, 0.03, 2.4, 0xc7a04e, {}, 7).use(MAT.cloth).box(x + 0.22, 1.95, z, 0.45, 0.9, 0.05, 0x5c8d92, { rz: 0.06 }); break;
      case 'press': g.bx(x, b, z, w, 0.7, d, dk).use(MAT.plain).bx(x - w * 0.36, 0.8, z, 0.14, 1.3, 0.3, I).bx(x + w * 0.36, 0.8, z, 0.14, 1.3, 0.3, I).bx(x, 2, z, w * 0.86, 0.2, 0.36, I).cyl(x, 1.55, z, 0.07, 0.07, 0.8, 0x6d7176).box(x, 1.12, z, w * 0.5, 0.1, d * 0.5, 0x6d7176).box(x + 0.42, 1.7, z + 0.2, 0.7, 0.05, 0.05, 0xb0a070, { ry: 0.6 }).box(x, 0.9, z + 0.1, w * 0.56, 0.04, d * 0.7, 0xf0e6cc); break;
      case 'slate': g.bx(x, 0.9, z, w, 1.3, 0.08, dk).box(x, 1.55, z + 0.05, w * 0.94, 1.15, 0.03, 0x2a3a34).use(MAT.plain); for (let i = 0; i < 4; i++) g.box(x - w * 0.18 + (i % 2) * 0.3, 1.9 - i * 0.22, z + 0.075, w * (0.5 - (i % 3) * 0.1), 0.03, 0.01, 0xd8dcd0); break;
      case 'timetable': g.bx(x, 0.9, z, w, h - 0.9, 0.08, 0x2f3438).use(MAT.plain); for (let i = 0; i < 6; i++) g.box(x - w * 0.2, 2 - i * 0.18, z + 0.06, w * 0.45, 0.05, 0.01, 0xe6d6b2).box(x + w * 0.32, 2 - i * 0.18, z + 0.06, w * 0.18, 0.05, 0.01, 0xd8ab4c); break;
      case 'telegraph': g.bx(x, h - 0.07, z, w, 0.07, d, br).bx(x - w / 2 + 0.2, b, z, 0.3, h - 0.2, d * 0.9, dk).bx(x + w / 2 - 0.2, b, z, 0.3, h - 0.2, d * 0.9, dk).box(x - 0.2, h + 0.03, z, 0.5, 0.05, 0.26, 0x6a4226).box(x - 0.2, h + 0.09, z, 0.3, 0.03, 0.05, 0xc7a04e).cyl(x - 0.04, h + 0.13, z, 0.04, 0.04, 0.05, 0x1c1511).cyl(x + 0.6, h + 0.14, z, 0.16, 0.16, 0.24, 0xc7a04e, { rx: Math.PI / 2 }, 12).use(MAT.plain).box(x + 0.35, h + 0.01, z + 0.2, 0.7, 0.01, 0.05, 0xf4ecd8); break;
      case 'sawtable': g.bx(x, h - 0.1, z, w, 0.1, d, br); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.bx(x + a * (w / 2 - 0.12), b, z + c * (d / 2 - 0.2), 0.14, h - 0.24, 0.14, dk); g.use(MAT.plain).cyl(x, h + 0.05, z, 0.45, 0.45, 0.03, 0xa8acb0, { rz: Math.PI / 2 }, 18).use(MAT.plank).box(x + w * 0.2, h + 0.08, z + d * 0.12, 0.4, 0.14, d * 0.7, 0xc49a66); break;
      case 'logpile': for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) g.cyl(x - w * 0.36 + (i + r * 0.5) * w * 0.25, b + 0.28 + r * 0.48, z, 0.27, 0.29, d, 0x7a5a3c, { rx: Math.PI / 2, j: ((i + r) % 3) * 0.02 }, 9); break;
      case 'planks': for (let r = 0; r < Math.floor(h / 0.14); r++) for (let i = 0; i < 3; i++) g.bx(x + (i - 1) * w * 0.32, b + r * 0.14, z + ((r + i) % 2) * 0.08, w * 0.3, 0.1, d * 0.96, 0xc49a66, { j: ((i * 5 + r) % 4) * 0.02 - 0.03 }); break;
      default: return false;
    }
    return true;
  }
  private furn(g: Geo, gl: Geo, f: Furn, bd: Building) {
    g.use(MAT.plank);
    if (fit({ g, gl, cr: this.crGeo, lb: this.lbGeo }, f, bd)) return;
    if (this.furn12(g, gl, f)) return;
    const { w, d, h } = f, br = 0x6d5038, dk = 0x4a3222, b = 0.14, jit = (i: number) => hash2(i, Math.round(f.x * 10), 3); let { x, z } = f;
    switch (f.k) {
      case 'piano': { // An upright: the keys themselves are separate, because they move
        const a = f.rot ?? 0, S = Math.sin(a), C = Math.cos(a), W = 1.56, at = (l: number, y: number, k: number, sw: number, sh: number, sd: number, c: number, t: { rx?: number } = {}) => g.box(x + l * C + k * S, b + y, z - l * S + k * C, sw, sh, sd, c, { ry: a, ...t }), D = 0x40261a, E = 0x2a1710, T = 0x5c3822;
        at(0, 0.66, 0.27, W, 1.24, 0.34, D); at(0, 1.3, 0.24, W + 0.08, 0.05, 0.44, E); at(0, 0.06, 0.27, W + 0.05, 0.12, 0.38, E); at(0, 0.95, 0.09, W - 0.16, 0.5, 0.02, T); for (const s of [-1, 1]) at(s * 0.42, 0.95, 0.075, 0.5, 0.36, 0.02, D); at(0, 0.36, 0.09, W - 0.16, 0.42, 0.02, T);
        at(0, 0.655, -0.12, W, 0.07, 0.46, E); at(0, 0.79, 0.055, W - 0.18, 0.14, 0.03, E, { rx: 0.18 }); for (const s of [-1, 1]) { at(s * 0.71, 0.74, -0.12, 0.14, 0.12, 0.46, D); at(s * 0.7, 0.32, -0.27, 0.09, 0.62, 0.09, T); at(s * 0.7, 0.05, -0.12, 0.11, 0.1, 0.5, E); }
        g.use(MAT.plain); at(0, 0.698, -0.13, W - 0.28, 0.012, 0.24, 0x1c1410); at(0, 0.7, -0.255, W - 0.3, 0.05, 0.012, T); at(0, 1.05, 0.05, 0.62, 0.3, 0.02, E, { rx: 0.2 }); for (const s of [-1, 1]) { at(s * 0.13, 1.06, 0.03, 0.23, 0.27, 0.006, 0xece1c4, { rx: 0.2 }); at(s * 0.06, 0.09, 0.02, 0.05, 0.02, 0.13, 0xb08d45); const [px, pz] = [x + s * 0.62 * C - 0.02 * S, z - s * 0.62 * S - 0.02 * C]; g.cyl(px, b + 1.06, pz, 0.035, 0.02, 0.03, 0xb08d45, {}, 8).cyl(px, b + 1.13, pz, 0.014, 0.014, 0.12, 0xf0ead8, {}, 6); gl.ell(px, b + 1.215, pz, 0.012, 0.028, 0.012, 0xffffff); }
        g.use(MAT.plank); break;
      }
      case 'pianostool': case 'stool': { const y = b + (f.k === 'stool' ? 0.6 : 0.42); { const a = f.rot ?? 0, t = tuckOf(bd, f); x += Math.sin(a) * t; z += Math.cos(a) * t; } g.cyl(x, y, z, 0.18, 0.17, 0.05, f.k === 'stool' ? br : 0x5a1f22, {}, 14); if (f.k === 'stool') { for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, sx = Math.sin(a), cz = Math.cos(a); g.cyl(x + sx * 0.15, b + 0.29, z + cz * 0.15, 0.018, 0.022, 0.58, dk, { rx: -cz * 0.12, rz: sx * 0.12 }, 6); } g.cyl(x, b + 0.24, z, 0.17, 0.17, 0.025, dk, {}, 12); } else { g.cyl(x, b + 0.26, z, 0.03, 0.03, 0.3, dk, {}, 8); for (let i = 0; i < 3; i++) g.box(x + Math.sin(i * 2.1) * 0.1, b + 0.06, z + Math.cos(i * 2.1) * 0.1, 0.05, 0.06, 0.24, dk, { ry: i * 2.1 }); } break; }
      case 'cask': scan(g, 'wine_barrel_01', x, b, z, { s: [w, h - b, d], ry: x }); candle({ g, gl, cr: this.crGeo, lb: this.lbGeo }, x + 0.08, h + 0.003, z - 0.05, Math.round(x * 5)); break;
      case 'gclock': scan(g, 'vintage_grandfather_clock_01', x, b, z, { h, ry: x < 0 ? Math.PI / 2 : -Math.PI / 2 }); break;
      case 'column': { const t = ceiling(bd); g.use(MAT.plank).bx(x, b, z, 0.2, t - b, 0.2, 0x4a3022).bx(x, b, z, 0.28, 0.3, 0.28, 0x3a251a).bx(x, t - 0.5, z, 0.27, 0.1, 0.27, 0x3a251a); for (const e of [-1, 1]) g.box(x + e * 0.27, t - 0.42, z, 0.1, 0.72, 0.12, 0x4a3022, { rz: -e * 0.8 }); break; }
      case 'cell': g.bx(x, h - 0.1, z, w, 0.1, d, 0x3a3d40); for (let i = 0; i <= 10; i++) { const o = -w / 2 + (i * w) / 10; g.bx(x + o, b, z + d / 2, 0.05, h - 0.2, 0.05, 0x3a3d40).bx(x + w / 2, b, z + o, 0.05, h - 0.2, 0.05, 0x3a3d40); } g.bx(x - 0.4, 0.4, z - d / 2 + 0.4, 1.8, 0.1, 0.7, br); break;
      case 'trough': g.bx(x, b, z, w, h - 0.2, d, dk).bx(x, h - 0.12, z, w * 0.8, 0.04, d * 0.92, 0x4a7a80); break;
      case 'post': g.bx(x, b, z, w, h, d, dk); if (x > 0) g.bx(0, h - 0.25, z, Math.abs(x) * 2 + 0.6, 0.35, 0.4, dk); break;
      case 'lintel': { const t = ceiling(bd), S = styleOf(bd); g.use(S.high[0]).bx(x, h, z, w, t - h, d, S.high[1]).use(MAT.plank).bx(x, h - 0.04, z, w, 0.12, d + 0.07, S.beam); for (const e of [-1, 1]) g.bx(x + (e * w) / 2, b, z, 0.1, h - b, d + 0.07, S.beam); break; }
      case 'iwall': { const t = ceiling(bd) - b, S = styleOf(bd); g.use(S.high[0]).bx(x, b, z, w, t, d, S.high[1]).use(MAT.plank).bx(x, b, z, w + (w > d ? 0 : 0.05), 0.88, d + (w > d ? 0.05 : 0), S.low?.[1] ?? 0x8a6444, { v: 1 }).bx(x, b + 0.88, z, w + (w > d ? 0 : 0.09), 0.06, d + (w > d ? 0.09 : 0), S.beam); break; }
      case 'washstand': g.bx(x, b, z, w, h - 0.2, d, br).use(MAT.plain).cyl(x, h + 0.02, z, 0.2, 0.12, 0.13, 0xf0ead8, {}, 14).cyl(x, h + 0.07, z, 0.17, 0.17, 0.01, 0x7aa0a4, {}, 14).loft(x + w * 0.3, h - 0.04, z - 0.08, [[0, 0.05, 0.05], [0.09, 0.08, 0.08], [0.19, 0.04, 0.04], [0.24, 0.055, 0.055]], 0xf0ead8, undefined, 10).use(MAT.cloth).box(x - w * 0.38, h - 0.2, z + d / 2 + 0.02, 0.16, 0.42, 0.02, 0xe8dfc8).use(MAT.plain).box(x, 1.65, z - d / 2 + 0.04, 0.42, 0.56, 0.03, 0x6a4226).box(x, 1.65, z - d / 2 + 0.06, 0.34, 0.48, 0.02, 0xa9bcc0); break;
      case 'stairs': { const n = 13; for (let i = 0; i < n; i++) { const sz = z + d / 2 - (i + 0.5) * (d / n), sh = ((i + 1) / n) * 3.0; g.bx(x, b + sh - 0.24, sz, w, 0.24, d / n + 0.02, i % 2 ? br : 0x86603f); if (i % 2 === 0) g.bx(x - w / 2 + 0.05, b + sh, sz, 0.05, 0.85, 0.05, dk); } g.box(x - w / 2 + 0.05, b + 2.42, z, 0.08, 0.08, Math.hypot(d, 3), dk, { rx: Math.atan2(3, d) }).box(x - w / 2 + 0.03, b + 0.75, z - d * 0.2, 0.05, 1.5, d * 0.6, 0x7a5a3c); break; }
      case 'plant': g.use(MAT.plain).cyl(x, b + 0.2, z, 0.2, 0.15, 0.4, 0xa4603e, {}, 10); for (let i = 0; i < 9; i++) g.ell(x + Math.sin(i * 2.4) * 0.17, 0.75 + (i % 3) * 0.16, z + Math.cos(i * 2.4) * 0.17, 0.05, 0.26, 0.13, i % 2 ? 0x5f7d42 : 0x70904c, { rx: Math.cos(i * 2.4) * 0.6, rz: -Math.sin(i * 2.4) * 0.6 }, 6); break;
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
      case 'barrel': barrel(g, 0, 0, 0, 0.42, 1.08, [0x7a5c3e, 0x6a523a, 0x84683f][Math.floor(hash2(p.x, p.z, 3) * 3)]!); g.use(MAT.plank); break;
      case 'crate': if (crates(g, 0, 0, 0, 1, 0.94, 1, Math.round(p.x + p.z))) break; g.bx(0, 0, 0, 1, 0.95, 1, 0x9a7446).bx(0, 0.4, 0, 1.04, 0.14, 1.04, D); break;
      case 'cratestack': if (crates(g, -0.45, 0, 0, 0.95, 0.94, 1.3, 1) && crates(g, 0.5, 0, 0.1, 0.9, 0.94, 1.2, 2, 0.1) && crates(g, 0, 0.94, 0, 1.05, 0.9, 1.1, 3, 0.3)) break; g.bx(-0.45, 0, 0, 0.95, 0.95, 1.3, 0x9a7446).bx(0.5, 0, 0.1, 0.9, 0.95, 1.2, 0x8a6840, { ry: 0.1 }).bx(0, 0.95, 0, 1.1, 0.95, 1.1, 0xa07c4c, { ry: 0.3 }).bx(0, 1.35, 0, 1.14, 0.12, 1.14, D, { ry: 0.3 }); break;
      case 'well': r.use(MAT.stone).cyl(0, 0.4, 0, 1.1, 1.2, 0.85, 0x8b8276, {}, 10); g.bx(-1, 0, 0, 0.16, 2.3, 0.16, D).bx(1, 0, 0, 0.16, 2.3, 0.16, D).box(0, 1.8, 0, 2, 0.14, 0.14, W); for (const s of [-1, 1]) g.box(0, 2.45, s * 0.42, 2.6, 0.08, 1.1, 0x6b4a35, { rx: s * 0.6 }); r.cyl(0, 0.84, 0, 0.85, 0.85, 0.02, 0x1c2a2c, {}, 10); break;
      case 'watertower': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.bx(a * 1.3, 0, b * 1.3, 0.22, 5, 0.22, D, { rz: a * 0.03 }); g.box(0, 2.4, 1.3, 2.9, 0.12, 0.1, W, { rz: 0.7 }).box(0, 2.4, -1.3, 2.9, 0.12, 0.1, W, { rz: -0.7 }).bx(0, 5, 0, 3.4, 0.16, 3.4, W).cyl(0, 6.6, 0, 1.6, 1.7, 3, 0x9a7148, {}, 12).cyl(0, 5.8, 0, 1.73, 1.73, 0.1, I, {}, 12).cyl(0, 7.4, 0, 1.67, 1.67, 0.1, I, {}, 12).cyl(0, 8.7, 0, 0.1, 1.9, 1.2, 0x6b4a35, {}, 12); break;
      case 'wagon': g.bx(0, 0.75, 0, 1.4, 0.14, 2.9, W).bx(-0.7, 0.85, 0, 0.08, 0.5, 2.9, W).bx(0.7, 0.85, 0, 0.08, 0.5, 2.9, W).box(0, 0.55, 2.1, 0.09, 0.09, 1.8, D); for (const a of [-0.85, 0.85]) { spoke(a, 0.55, 0.95, 0.5); spoke(a, 0.62, -0.95, 0.6); } this.bonnet(r, 0xd8cbab); break;
      case 'cart': g.bx(0, 0.5, 0, 1, 0.55, 1.4, D).box(0, 1.02, 0, 0.85, 0.05, 1.25, 0x3a332c); for (const a of [-0.5, 0.5]) for (const b of [-0.45, 0.45]) wheel(a, 0.28, b, 0.28); for (let i = 0; i < 6; i++) r.ico((hash2(i, 1, 1) - 0.5) * 0.7, 1.08, (hash2(i, 2, 1) - 0.5) * 1, 0.24, 0.2, 0.24, i % 2 ? 0xb9774a : 0x6a5a50); break;
      case 'hay': r.use(MAT.straw).bx(0, 0, 0, 1.4, 0.55, 0.9, 0xc9a24a).bx(0.1, 0.55, 0, 1.1, 0.5, 0.85, 0xbd9642, { ry: 0.3 }); break;
      case 'lamp': g.bx(0, 0, 0, 0.13, 3, 0.13, D).box(0.25, 2.95, 0, 0.6, 0.08, 0.08, D).box(0.17, 2.78, 0, 0.05, 0.42, 0.05, D, { rz: 0.8 }).use(MAT.iron).cyl(0.5, 2.9, 0, 0.012, 0.012, 0.07, I, {}, 6).cyl(0.5, 2.83, 0, 0.05, 0.13, 0.08, I, {}, 10).cyl(0.5, 2.5, 0, 0.1, 0.11, 0.07, I, {}, 10); for (let i = 0; i < 4; i++) { const a = 0.785 + i * 1.5708; g.box(0.5 + Math.cos(a) * 0.1, 2.66, Math.sin(a) * 0.1, 0.012, 0.26, 0.012, I); } g.use(MAT.plank); gl.cyl(0.5, 2.66, 0, 0.075, 0.085, 0.25, 0xffffff, {}, 10); this.sink.lamps.push(new THREE.Vector3(0.5, 2.65, 0).applyMatrix4(m)); break;
      case 'board': g.bx(-0.7, 0, 0, 0.12, 2.2, 0.12, D).bx(0.7, 0, 0, 0.12, 2.2, 0.12, D).bx(0, 0.9, 0, 1.5, 1.1, 0.08, W).box(0, 2.15, 0.05, 1.9, 0.08, 0.5, 0x6b4a35, { rx: 0.2 }); for (const [a, b, c] of [[-0.45, 1.55, 0.05], [0, 1.35, -0.06], [0.42, 1.6, 0.03], [0.35, 1.15, 0.08], [-0.4, 1.12, -0.04]] as const) r.box(a, b, 0.06, 0.32, 0.4, 0.02, 0xe6d6b2, { rz: c }); break;
      case 'campfire': if (!scan(g, 'stone_fire_pit', 0, -0.02, 0, { s: [1.3, 0.3, 1.3] })) for (let i = 0; i < 8; i++) r.ico(Math.sin(i * 0.785) * 0.55, 0.08, Math.cos(i * 0.785) * 0.55, 0.17, 0.14, 0.17, 0x7a7268, { ry: i }); for (let i = 0; i < 3; i++) g.cyl(0, 0.16, 0, 0.06, 0.07, 0.85, D, { rz: 1.3, ry: i * 1.05 }, 6); this.sink.fires.push(new THREE.Vector3(p.x, y + 0.25, p.z)); break;
      case 'tent': this.tent(r, g, hash2(p.x, p.z, 8)); break;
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
      case 'bench': if (scan(g, 'painted_wooden_bench', 0, 0, 0, { s: [1.6, 0.92, 0.5], tint: 0xb08a6a })) break; g.bx(0, 0.42, 0, 1.6, 0.06, 0.42, W).box(0, 0.72, -0.2, 1.6, 0.14, 0.04, W, { rx: -0.12 }).box(0, 0.9, -0.23, 1.6, 0.1, 0.04, W, { rx: -0.12 }); for (const s of [-1, 1]) g.bx(s * 0.68, 0, 0.14, 0.07, 0.44, 0.07, D).bx(s * 0.68, 0, -0.17, 0.07, 0.95, 0.07, D, { rx: -0.06 }); break;
      case 'rainbarrel': if (scan(g, 'wine_barrel_01', 0, 0, 0, { s: [0.88, 1.12, 0.88] })) { r.cyl(0, 1.115, 0, 0.35, 0.35, 0.012, 0x31444a, {}, 18); break; } g.cyl(0, 0.3, 0, 0.44, 0.36, 0.6, W, {}, 14).cyl(0, 0.86, 0, 0.37, 0.44, 0.54, W, {}, 14).cyl(0, 0.3, 0, 0.445, 0.43, 0.05, I, {}, 14).cyl(0, 0.85, 0, 0.445, 0.445, 0.05, I, {}, 14); r.cyl(0, 1.1, 0, 0.33, 0.33, 0.02, 0x4a7a80, {}, 14); break;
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
  /** Canvas over the hoops of a wagon: tight on each hoop, slack between them, drawn in at both ends. */
  private bonnet(r: Geo, col: number) {
    const L = 1.62, at = (i: number, j: number, k: number): [number, number, number] => { const t = i / 20, z = (t * 2 - 1) * L, hoop = Math.abs(Math.sin(t * Math.PI * 4)), end = smooth(0.8, 1, Math.abs(t * 2 - 1)), a = (j / 14) * Math.PI, R = (0.79 - hoop * 0.045 * Math.sin(a) - end * 0.1) * k, up = 1.02 - end * 0.06; return [-Math.cos(a) * R * (1 + 0.04 * Math.sin(a * 2)), 1.12 + Math.sin(a) * R * up * 1.12 + (j === 0 || j === 14 ? -0.08 - hoop * 0.03 : 0), z + Math.sin(a) * Math.sign(z) * end * 0.16]; };
    r.use(MAT.cloth).sheet(20, 14, (i, j) => at(i, j, 1), col).sheet(20, 14, (i, j) => at(i, 14 - j, 0.985), 0x9a8d70); r.use(MAT.plank); for (let h = 0; h <= 4; h++) r.sheet(1, 12, (i, j) => { const a = (j / 12) * Math.PI, z = ((h / 4) * 2 - 1) * (L - 0.06) + (i ? 0.03 : -0.03); return [-Math.cos(a) * 0.75, 1.1 + Math.sin(a) * 0.8, z]; }, 0x6a4c33);
  }
  /** A wall tent on its poles: the ridge sags, the sides belly in, the flaps stand a little open and guy lines hold it. */
  private tent(r: Geo, g: Geo, h: number) {
    const W = 1.2, H = 1.78, D = 1.35, side = (s: number, k: number) => (i: number, j: number): [number, number, number] => { const t = j / 8, u = i / 10, z = (u * 2 - 1) * D, sag = Math.sin(u * Math.PI), y = (1 - t) * (H - sag * 0.07), b = Math.sin(t * Math.PI) * (0.05 + 0.05 * sag); return [s * (t * W - b) * k, y, z]; };
    const col = [0xc9bb97, 0xb9ab8a, 0xd2c6a6][Math.floor(h * 3)]!, flap = (s: number, back: boolean) => (i: number, j: number): [number, number, number] => { const t = i / 6, u = j / 5, x = s * u * t * W, open = back ? 0 : (1 - u) * t * (0.42 + h * 0.2); return [x + s * open * 0.45, (1 - t) * H, (back ? -D : D) + (back ? 0 : open * 0.55) + Math.sin(u * 9) * 0.012]; };
    r.use(MAT.cloth); for (const s of [-1, 1]) { const o = side(s, 1), n = side(s, 0.985); r.sheet(10, 8, (i, j) => o(s > 0 ? i : 10 - i, j), col).sheet(10, 8, (i, j) => n(s > 0 ? 10 - i : i, j), 0x8d8064); for (const back of [false, true]) { const f = flap(s, back); r.sheet(6, 5, f, col).sheet(6, 5, (i, j) => f(i, 5 - j), 0x94876b); } }
    r.bx(0, 0.005, -0.2, 2, 0.01, 2.1, 0x4a4032); g.use(MAT.bark).cyl(0, 0.95, D - 0.03, 0.03, 0.035, 1.95, 0x6f5237, {}, 6).cyl(0, 0.95, -D + 0.03, 0.03, 0.035, 1.95, 0x6f5237, {}, 6);
    for (const s of [-1, 1]) for (const z of [-D + 0.1, 0, D - 0.1]) g.box(s * 1.45, 0.3, z, 0.014, 0.78, 0.014, 0x9a8a66, { rz: s * 0.86 }).cyl(s * 1.76, 0.07, z, 0.018, 0.012, 0.2, 0x5a4430, { rz: -s * 0.4 }, 5); g.use(MAT.plank);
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
    const S = 160, N = Math.round((WORLD.half * 2) / 160), H = WORLD.half, kinds: PlantKind[] = ['pine', 'oak', 'cactus', 'rock', 'bush', 'dead'], up = new THREE.Vector3(0, 1, 0), bio = new Float32Array(6);
    const wood = { near: surfaceMaterial({}, 'treeNear'), far: surfaceMaterial({}, 'treeFar') };
    for (const k of kinds) {
      const bush = k === 'bush', geo = [plantGeo(k, false), plantGeo(k, true)] as const, mats = (['near', 'far'] as const).map((f, i) => { const lf = leafMaterial(bush ? 0.05 : 0.012, f === 'near' ? 'treeNear' : bush ? 'treeFar' : 'treeFar', bush); return geo[i]!.groups.length > 1 || bush ? [wood[f], lf] : wood[f]; }), by = new Map<number, Tree[]>();
      for (const p of this.trees) if (p.k === k) { const id = Math.floor((p.x + H) / S) * N + Math.floor((p.z + H) / S); const l = by.get(id); if (l) l.push(p); else by.set(id, [p]); }
      for (const [id, l] of by) this.lazy.push({ x: (Math.floor(id / N) + 0.5) * S - H, z: ((id % N) + 0.5) * S - H, r: 116, near: bush, tree: true, make: function* (this: WorldView): Generator<undefined, Made> {
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), im = geo.map((g, i) => new THREE.InstancedMesh(g, mats[i]!, l.length));
        for (let i = 0; i < l.length; i++) { if (i % 60 === 59) yield; const p = l[i]!, s = p.s * (k === 'pine' ? 1.25 : 1); m.compose(new THREE.Vector3(p.x, this.y(p.x, p.z) - 0.12, p.z), q.setFromAxisAngle(up, p.rot), new THREE.Vector3(s, s * (0.9 + (p.rot % 0.3)), s)); treeTint(this.w, p, bio, c); for (const o of im) { o.setMatrixAt(i, m); o.setColorAt(i, c); } }
        im.forEach((o, i) => { o.castShadow = i === 0; o.receiveShadow = true; o.computeBoundingSphere(); o.boundingSphere!.radius += 5; }); return im;
      }.bind(this) });
    }
  }
  setQuality(q: Quality) { this.q = q; this.cropNear = q.crop; this.uView.value = q.view; this.uWater.value = q.water; veg.uLod.value.set(q.tree[0], 9, q.tree[1], 26); veg.uLow.value = q.tree[1] * 0.72; veg.uStreet.value.set(q.street, 9); this.meadow.setLevel(q.grass); this.boost = 40; }
  private lampGlow() {
    this.glow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowTexture(), color: 0xffbe78, size: 2.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.glow.frustumCulled = false; this.group.add(this.glow);
  }
  /** Counts for the developer view and the performance notes. */
  stats() { return { cells: this.cells.filter((c) => c.level).length, detailed: this.cells.filter((c) => c.level === 2).length, tiles: this.tiles.filter((t) => t.g).length, ground: this.lazy.filter((l) => l.o).length, interiors: this.interiors.size, grass: this.meadow.count, building: !!this.job }; }
  /** True when everything near enough to be missed is standing. */
  settled = false; /** True when nothing at all is left to build. */ complete = false; /** Pieces still to be built, and what kind comes next: behind a loading picture. */ left = 0; doing = ''; hurry = false;
  /**
   * Builds the country ahead. The centre of interest runs in front of the player by as much as they cover in two and a half seconds, so at a gallop
   * the look-ahead grows by itself. Work is done nearest first in small steps inside a time budget; only what would leave a hole at one's feet is finished at once.
   */
  private stream(px: number, pz: number) {
    const Q = this.q, view = Q.view, t0 = performance.now(), ax = px + this.vel.x * 2.5, az = pz + this.vel.z * 2.5, fast = Math.hypot(this.vel.x, this.vel.z), dist = (x: number, z: number) => Math.min(dist2(x, z, px, pz), dist2(x, z, ax, az));
    let best = 1e9, whole = view, pick: (() => { of: object; run: Generator<undefined, unknown>; done: (v: unknown) => void }) | undefined, must = false, rush = false; const now = this.job?.of;
    // `now` is under construction: it is neither missing nor to be started a second time
    let left = 0; const want = (of: object, w: number, m: boolean, p: NonNullable<typeof pick>) => { left++; if (of === now) rush = m; else if (w < best) { best = w; must = m; pick = p; } };
    for (const c of this.lazy) {
      const d = dist2(c.x, c.z, px, pz), R = c.far ? Q.horizon + 900 : c.tree ? (c.near ? veg.uLow.value : Q.tree[1] + 30) : view * (c.near ? 0.6 : 1), vis = d < R + c.r;
      if (!c.o) { if (c.r === 145) whole = Math.min(whole, d - 142); const e = dist(c.x, c.z); if (e < R + c.r + 20) { want(c, c.far ? 260 + e * 0.35 : Math.max(0, e - c.r), !c.far && d < c.r + (c.tree ? 10 : 45), () => ({ of: c, run: c.make(), done: (v) => { c.o = v as Made; for (const o of c.o) this.group.add(o); } })); } continue; }
      if (!vis && !c.far && d > R + 420) { for (const o of c.o) { this.group.remove(o); const m = o as THREE.Mesh; if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else { m.geometry.dispose(); const t = (m.material as THREE.MeshStandardMaterial).map; if (t) { t.dispose(); (m.material as THREE.Material).dispose(); allMaterials.delete(m.material as THREE.Material); } } } delete c.o; continue; }
      if (c.tree) { c.o[0]!.visible = vis && d < Q.tree[0] + c.r + 10; c.o[1]!.visible = vis && d + c.r > Q.tree[0] - 10; } else if (c.far) c.o[0]!.visible = vis && d + c.r > this.uView.value - 135; else for (const o of c.o) o.visible = vis;
    }
    // Where the fine ground is not ready yet, the coarse one stays up instead of leaving a hole
    this.uView.value += Math.min(whole - this.uView.value, 4); let changed = false; const S = Q.street;
    for (const c of this.cells) {
      const d = dist2(c.x, c.z, px, pz); if (c.level) { const on = d < S + 56; c.g!.visible = on; if (!on) { if (d > S + 190) { this.clearCell(c); changed = true; } continue; }
        const solid = d + 48 < S - 10; if (solid !== c.solid) { c.solid = solid; c.g!.traverse((o) => { const m = o as THREE.Mesh; if (m.material === this.wood || m.material === this.woodNear) m.material = solid ? this.wood : this.woodNear; }); } continue; }
      const e = dist(c.x, c.z); if (e < S + 62 + fast * 2) want(c, Math.max(0, e - 45) * 0.4, d < 62, () => ({ of: c, run: this.buildCell(c), done: () => { this.relist(); } }));
    }
    // Woods that haze has taken altogether are not drawn
    for (const o of this.woods.group.children) { const b = (o as THREE.Mesh).geometry.boundingSphere!; o.visible = dist2(b.center.x, b.center.z, px, pz) < Q.horizon * 1.02 + b.radius; }
    for (const t of this.tiles) { const d = dist2(t.x, t.z, px, pz); if (t.g) t.g.visible = d < Q.horizon && d + 136 > S - 12; if (t.stale && d < Q.horizon) want(t, 190 + dist(t.x, t.z) * 0.3, false, () => ({ of: t, run: this.buildTile(t), done: () => undefined })); }
    for (const b of this.w.near(px, pz)) if (b.enter && !this.interiors.has(b.id)) { const d = dist2(b.x, b.z, px, pz), e = dist(b.x, b.z), w = 8 + Math.max(0, e - 20); if (Math.min(d, e) < 42 - fast * 1.6) want(b, w, d < 15, () => ({ of: b, run: this.interior(b), done: () => undefined })); }
    this.left = left; { const o = this.job?.of; if (o) this.doing = 'make' in o ? ((o as { tree?: boolean }).tree ? 'Planting trees and brush' : 'Shaping the ground') : 'level' in o ? 'Raising streets and buildings' : 'stale' in o ? 'Laying out the distance' : 'Furnishing the rooms'; }
    this.settled = !this.job && best > 420; this.complete = !this.job && best > 9e8;
    // A hole at one's feet is closed at once; everything else waits for its share of the frame
    const spare = this.hurry ? 60 : this.boost > 0 ? 45 : Math.max(Q.budget, Math.min(30, this.frame * 220)); if (this.boost > 0) this.boost--;
    const work = (all: boolean) => { const j = this.job!; for (;;) { const r = j.run.next(); if (r.done) { this.job = undefined; j.done(r.value); return; } if (!all && performance.now() - t0 > spare) return; } };
    if (this.job) work(rush); if (!this.job && pick && (must || performance.now() - t0 < spare)) { this.job = pick(); work(must); }
    if (changed) this.relist();
    if (this.interiors.size > 2) for (const id of this.interiors.keys()) { const b = buildingById(id); if (dist2(b.x, b.z, px, pz) > 60) this.dropInterior(id); }
  }
  private relist() {
    this.lamps = this.cells.flatMap((c) => c.lamps); this.fires = this.cells.flatMap((c) => c.fires); this.chimneys = this.cells.flatMap((c) => c.chimneys); this.vanes = this.cells.flatMap((c) => c.vanes);
    this.glow.geometry.dispose(); this.glow.geometry = new THREE.BufferGeometry().setFromPoints(this.lamps.length ? this.lamps : [new THREE.Vector3(0, -99, 0)]);
  }
  update(px: number, pz: number, view: number, night: number, inside: string | undefined, t: number, hour = 12) {
    this.water.value = t; const v = this.vel, dt = t - v.t; veg.uEye.value.set(px, this.y(px, pz), pz);
    if (dt > 0) { this.frame = dt; const jump = !(dist2(px, pz, v.px, v.pz) < 60); if (jump) { v.x = v.z = 0; this.boost = 40; } else { const k = Math.min(1, dt * 2.5); v.x += ((px - v.px) / dt - v.x) * k; v.z += ((pz - v.pz) / dt - v.z) * k; } v.px = px; v.pz = pz; v.t = t; }
    for (const c of this.chunks) c.o.visible = dist2(c.x, c.z, px, pz) < view * (c.near ? 0.7 : 1) + 45;
    this.stream(px, pz);
    for (const c of this.crops) { const d = dist2(c.x, c.z, px, pz); c.im.geometry = d < this.cropNear ? c.hi : c.lo; c.im.castShadow = c.tall && d < 45; }
    wind.value = t;
    // The rooms around the player, nearest first: this is what keeps sky and sun out of them
    const day = 1 - night, near = [...this.interiors.keys()].map((id) => { const b = buildingById(id); return { b, d: id === inside ? -1 : dist2(b.x, b.z, px, pz) }; }).sort((a, b) => a.d - b.d);
    for (let i = 0; i < 4; i++) { const q = near[i]?.b; if (!q) { setRoom(i); continue; } const y = this.y(q.x, q.z), barn = openRoof(q); setRoom(i, roomBox(q), y - 0.5, y + (barn ? q.h + q.w * 0.3 : q.h), q.kind === 'mine' ? 0.06 : barn ? 0.3 + day * 0.2 : 0.1, lerp(barn ? 0.2 : 0.34, barn ? 0.1 : 0.14, day)); if (!i && this.lit !== q.id) this.windows(q, y); }
    light.uFill.value.setRGB(1, lerp(0.8, 0.9, day), lerp(0.58, 0.78, day));
    this.pane.opacity = lerp(0.2, 0.55, night); this.pane.emissiveIntensity = night * 0.7; this.pane.color.setRGB(lerp(0.28, 0.1, night), lerp(0.34, 0.1, night), lerp(0.36, 0.1, night));
    this.vanes.forEach((v, i) => { const sw = v.userData['sw'] as number | undefined; if (sw) v.rotation.x = (Math.sin(t * 1.7 * sw + sw * 40) * 0.6 + Math.sin(t * 0.61 * sw + sw * 9) * 0.4) * 0.075 * (0.35 + this.gust(t, sw)); else v.rotation.z = -t * (0.8 + i * 0.13); });
    this.meadow.update(px, pz); this.uNight.value = night; this.uLate.value = hour > 12 ? lerp(1, 0.42, clamp((hour - 20) / 4, 0, 1)) : hour < 4.5 ? lerp(0.42, 0.1, clamp(hour / 2, 0, 1)) : lerp(0.1, 0.8, clamp((hour - 4.5) / 1.4, 0, 1));
    (this.glow.material as THREE.PointsMaterial).opacity = night * 0.6;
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
