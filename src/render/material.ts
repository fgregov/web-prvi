import * as THREE from 'three';

/** Surface layers of the shared texture array, in the order written by tools/materials.py. */
export const MAT = { plank: 0, shingle: 1, stone: 2, paint: 3, plain: 4, cloth: 5, brick: 6, straw: 7, leather: 8, iron: 9, earth: 10, sandstone: 11, bark: 12, leaves: 13, grass: 14, paper: 15 } as const;
const LAYERS = 16;
//                 plank shng  stone paint plain cloth brick straw leath iron  earth sands bark  leaf  grass paper
const ROUGH = [0.86, 0.95, 0.93, 0.78, 0.82, 0.98, 0.92, 1.0, 0.62, 0.55, 1.0, 0.95, 1.0, 0.88, 1.0, 0.9], METAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0], BUMP = [1, 1.5, 1.6, 0.7, 0.15, 0.5, 1.2, 0.9, 0.55, 0.4, 0.9, 1.6, 1.6, 0.8, 0.7, 0.1];
const ROOMS = 4;
/** One set of uniforms for every lit material, so that people, furniture and walls in a room always share its light. */
export const light = {
  /** World-space boxes of the rooms in view: x0, z0, x1, z1 and floor, ceiling, daylight reaching the room, warm lamp light. */
  uRoom: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4(9e8, 9e8, -9e8, -9e8)) }, uRoomY: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4()) },
  /** What is left of the sun under a roof: 1 with shadow maps (the roof itself blocks it), 0 without them. */
  uSunIn: { value: 1 }, uFill: { value: new THREE.Color(0xffd6ae) }, uBump: { value: 1 }, uWet: { value: 0 }, uSurf: { value: null as THREE.DataArrayTexture | null },
};
export const setRoom = (i: number, box?: [number, number, number, number], y0 = 0, y1 = 0, day = 0, lamp = 0) => { const r = light.uRoom.value[i]!; if (!box) { r.set(9e8, 9e8, -9e8, -9e8); return; } r.set(...box); light.uRoomY.value[i]!.set(y0, y1, day, lamp); };
export const NOISE = `float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`;
const arr = (a: number[]) => `float[${LAYERS}](${a.map((v) => v.toFixed(3)).join(',')})`;
export type Shader = THREE.WebGLProgramParametersWithUniforms;
/** Adds the room light model to a standard or Lambert material: sky light stays outdoors, corners darken, lamps fill. */
export function roomLit(s: Shader) {
  Object.assign(s.uniforms, { uRoom: light.uRoom, uRoomY: light.uRoomY, uSunIn: light.uSunIn, uFill: light.uFill, uWet: light.uWet });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>
vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
vWp=(modelMatrix*wq).xyz;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp;uniform vec4 uRoom[${ROOMS}],uRoomY[${ROOMS}];uniform float uSunIn,uWet;uniform vec3 uFill;
${NOISE}`).replace('#include <lights_fragment_begin>', `float rmSun=1.,rmSky=1.,rmFill=0.;
for(int i=0;i<${ROOMS};i++){vec4 r=uRoom[i],q=uRoomY[i];if(vWp.x>r.x&&vWp.x<r.z&&vWp.z>r.y&&vWp.z<r.w&&vWp.y>q.x&&vWp.y<q.y){
float e=min(min(vWp.x-r.x,r.z-vWp.x),min(vWp.z-r.y,r.w-vWp.z)),ao=mix(.62,1.,smoothstep(0.,1.1,e))*mix(.7,1.,smoothstep(0.,.8,q.y-vWp.y))*mix(.8,1.,smoothstep(0.,.5,vWp.y-q.x));
rmSun=uSunIn;rmSky=q.z*ao;rmFill=q.w*ao;}}
` + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );directLight.color*=rmSun;'))
    .replace('#include <lights_fragment_end>', `irradiance=irradiance*rmSky+uFill*rmFill;
#ifdef STANDARD
radiance*=rmSky;
#endif
#include <lights_fragment_end>`);
}
const materials = new Set<THREE.Material>();
export const allMaterials = materials;
/** Vertex-coloured physically based material that takes albedo detail, roughness and relief from its surface layer. */
export function surfaceMaterial(p: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...p });
  m.onBeforeCompile = (s) => {
    roomLit(s); s.uniforms['uSurf'] = light.uSurf; s.uniforms['uBump'] = light.uBump;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mt;varying float vMt;varying vec2 vSu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt=mt;vSu=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
uniform mediump sampler2DArray uSurf;uniform float uBump;varying float vMt;varying vec2 vSu;const float RG[${LAYERS}]=${arr(ROUGH)},MT[${LAYERS}]=${arr(METAL)},BP[${LAYERS}]=${arr(BUMP)};`)
      .replace('#include <color_fragment>', `#include <color_fragment>
int li=int(vMt+.5);vec4 sf=texture(uSurf,vec3(vSu,float(li)));diffuseColor.rgb*=sf.rgb*4.;diffuseColor.rgb*=.9+.2*vn(vWp.xz*.6+vWp.y*.8);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*RG[li]*(1.12-.3*sf.a)-uWet*rmOut()*.35,.12,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*MT[li];')
      .replace('#include <normal_fragment_maps>', `if(uBump>0.){vec2 dx=dFdx(vSu),dy=dFdy(vSu);float fw=max(dot(dx,dx),dot(dy,dy));float bk=uBump*BP[li]*(1.-smoothstep(4e-6,6e-5,fw));if(bk>.01){
float h0=sf.a,hx=texture(uSurf,vec3(vSu+dx,float(li))).a-h0,hy=texture(uSurf,vec3(vSu+dy,float(li))).a-h0;vec3 sp=-vViewPosition,px=dFdx(sp),py=dFdy(sp),R1=cross(py,normal),R2=cross(normal,px);float dt=dot(px,R1);
normal=normalize(abs(dt)*normal-sign(dt)*(hx*R1+hy*R2)*bk*.035);}}`)
      .replace('void main() {', 'float rmOut(){for(int i=0;i<' + ROOMS + ';i++){vec4 r=uRoom[i];if(vWp.x>r.x&&vWp.x<r.z&&vWp.z>r.y&&vWp.z<r.w)return 0.;}return 1.;}\nvoid main() {');
  };
  m.customProgramCacheKey = () => 'surface'; m.addEventListener('dispose', () => materials.delete(m));
  materials.add(m); return m;
}
export const wind = { value: 0 };
/** A plain material in the same light: signs, terrain, grass, painted people. */
export function litMaterial(p: THREE.MeshStandardMaterialParameters, key: string, extra?: (s: Shader) => void): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...p }); m.onBeforeCompile = (s) => { roomLit(s); extra?.(s); }; m.customProgramCacheKey = () => key; materials.add(m); return m;
}
/** Decodes the baked strip into a texture array. The alpha channel holds relief, taken from brightness. */
export async function loadSurfaces(size: 256 | 512): Promise<void> {
  const im = await loadImage('tex/surfaces.webp'), c = document.createElement('canvas'); c.width = size; c.height = size * LAYERS;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0, size, size * LAYERS);
  const data = new Uint8Array(size * size * LAYERS * 4); data.set(x.getImageData(0, 0, size, size * LAYERS).data);
  for (let i = 0; i < data.length; i += 4) data[i + 3] = Math.min(255, (data[i]! * 0.3 + data[i + 1]! * 0.59 + data[i + 2]! * 0.11) * 1.1);
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  light.uSurf.value?.dispose(); light.uSurf.value = t;
}
/** Every file the game needs is local: resolved against the page, never against another host. */
export const fileUrl = (p: string) => new URL(p, document.baseURI).href;
/** Bytes of a bundled file. The one-file build carries what it cannot start without inside the page itself. */
export async function fileBytes(p: string): Promise<ArrayBuffer> {
  const own = document.querySelector(`script[data-file="${p}"]`)?.textContent; if (own) return Uint8Array.from(atob(own), (c) => c.charCodeAt(0)).buffer;
  const r = await fetch(fileUrl(p)); if (!r.ok) throw new Error(`Missing game file: ${p}`); return r.arrayBuffer();
}
export async function loadImage(p: string): Promise<ImageBitmap> { const r = await fetch(fileUrl(p)); if (!r.ok) throw new Error(`Missing game file: ${p}`); return createImageBitmap(await r.blob()); }
