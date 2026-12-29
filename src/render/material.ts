import * as THREE from 'three';
import { SCREEN, lookAt } from './post';

/** Surface layers of the shared texture array, in the order written by tools/materials.py. */
export const MAT = { plank: 0, shingle: 1, stone: 2, paint: 3, plain: 4, cloth: 5, brick: 6, straw: 7, leather: 8, iron: 9, earth: 10, sandstone: 11, bark: 12, leaves: 13, grass: 14, paper: 15, plaster: 16, tin: 17, boards: 18, floor: 19 } as const;
const LAYERS = 20;
//                 plank shng  stone paint plain cloth brick straw leath iron  earth sands bark  leaf  grass paper
const ROUGH = [0.86, 0.95, 0.93, 0.78, 0.82, 0.98, 0.92, 1.0, 0.62, 0.55, 1.0, 0.95, 1.0, 0.88, 1.0, 0.9, 0.96, 0.62, 0.95, 0.74], METAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0, 0, 0.45, 0, 0], BUMP = [1, 1.1, 1.1, 0.95, 0.6, 0.7, 1, 0.9, 0.8, 0.7, 0.9, 1.1, 1.2, 0.8, 0.7, 0.6, 1, 0.9, 1.1, 1];
const ROOMS = 4;
/** One set of uniforms for every lit material, so that people, furniture and walls in a room always share its light. */
export const light = {
  /** World-space boxes of the rooms in view: x0, z0, x1, z1 and floor, ceiling, daylight reaching the room, warm lamp light. */
  uRoom: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4(9e8, 9e8, -9e8, -9e8)) }, uRoomY: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4()) },
  /** What is left of the sun under a roof: 1 with shadow maps (the roof itself blocks it), 0 without them. */
  uSunIn: { value: 1 }, uFill: { value: new THREE.Color(0xffd6ae) }, /** Windows and doorways of the nearest room: middle and area, the way they face inward, and the light of day outside them. */ uWin: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uWinN: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, uDay: { value: new THREE.Color() }, uBump: { value: 1 }, uWet: { value: 0 }, uSurf: { value: null as THREE.DataArrayTexture | null }, /** Normals of the same surfaces. */ uRel: { value: null as THREE.DataArrayTexture | null },
};
export const setRoom = (i: number, box?: [number, number, number, number], y0 = 0, y1 = 0, day = 0, lamp = 0) => { const r = light.uRoom.value[i]!; if (!box) { r.set(9e8, 9e8, -9e8, -9e8); return; } r.set(...box); light.uRoomY.value[i]!.set(y0, y1, day, lamp); };
export const NOISE = `float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`;
const arr = (a: number[]) => `float[${LAYERS}](${a.map((v) => v.toFixed(3)).join(',')})`;
export type Shader = THREE.WebGLProgramParametersWithUniforms;
/** The one sun (or moon), with its shadow taken from the finest of the nested maps that covers the place, and the shade of the clouds. */
const SUNLIT = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{getDirectionalLightInfo(directionalLights[0],directLight);float sv=rmSun;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
if(sv>0.&&dot(geometryNormal,directLight.direction)>-.4)sv*=csm();
#endif
if(uCloud.w>0.)sv*=cloudShade(vWp);directLight.color*=sv;RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}
#endif`;
const cascade = (i: number) => `#if NUM_DIR_LIGHT_SHADOWS > ${i}
c=vDirectionalShadowCoord[${i}].xyz;m=max(abs(c.x-.5),abs(c.y-.5));if(m<.49-.03*n&&c.z<1.){DirectionalLightShadow s=directionalLightShadows[${i}];c.z+=s.shadowBias;float r=s.shadowRadius/s.shadowMapSize.x,v=0.;for(int k=0;k<uTaps;k++){float q=sqrt((float(k)+.5)/float(uTaps)),a=float(k)*2.3999632+n*6.2831853;v+=texture(directionalShadowMap[${i}],vec3(c.xy+vec2(cos(a),sin(a))*q*r,c.z));}v/=float(uTaps);return ${i === 2 ? 'mix(v,1.,smoothstep(.4,.49,m))' : 'v'};}
#endif`;
const CSM = `#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float csm(){float n=dith(),m;vec3 c;
${cascade(0)}
${cascade(1)}
${cascade(2)}
return 1.;}
#endif`;
const dirLoop = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
/** Adds the room light model to a standard or Lambert material: sky light stays outdoors, corners darken, lamps fill. */
export function roomLit(s: Shader) {
  Object.assign(s.uniforms, { uRoom: light.uRoom, uRoomY: light.uRoomY, uSunIn: light.uSunIn, uFill: light.uFill, uWet: light.uWet, uWin: light.uWin, uWinN: light.uWinN, uDay: light.uDay }, lookAt());
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>
vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
vWp=(modelMatrix*wq).xyz;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp;uniform vec4 uRoom[${ROOMS}],uRoomY[${ROOMS}];uniform float uSunIn,uWet;uniform vec3 uFill,uDay,uWinN[8];uniform vec4 uWin[8];
${NOISE}
${SCREEN}`).replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${CSM}`).replace('#include <fog_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb=hazed(gl_FragColor.rgb,vWp);\n#endif').replace('#include <lights_fragment_begin>', `float rmSun=1.,rmSky=1.,rmFill=0.;vec3 rmDay=vec3(0.);
for(int i=0;i<${ROOMS};i++){vec4 r=uRoom[i],q=uRoomY[i];if(vWp.x>r.x&&vWp.x<r.z&&vWp.z>r.y&&vWp.z<r.w&&vWp.y>q.x&&vWp.y<q.y){
float e=min(min(vWp.x-r.x,r.z-vWp.x),min(vWp.z-r.y,r.w-vWp.z)),ao=mix(.62,1.,smoothstep(0.,1.1,e))*mix(.7,1.,smoothstep(0.,.8,q.y-vWp.y))*mix(.8,1.,smoothstep(0.,.5,vWp.y-q.x));
rmSun=uSunIn;rmSky=q.z*ao;rmFill=q.w*ao;if(i==0){vec3 wn=inverseTransformDirection(normal,viewMatrix);for(int k=0;k<8;k++){float A=uWin[k].w;if(A<=0.)break;vec3 d=uWin[k].xyz-vWp;float r2=dot(d,d),r=inversesqrt(r2+1e-4);rmDay+=uDay*(A*max(0.,-dot(d,uWinN[k])*r)*max(0.,dot(wn,d)*r*.9+.1)/(r2+A*.32));}}}}
` + THREE.ShaderChunk.lights_fragment_begin.replace(dirLoop, SUNLIT))
    .replace('#include <lights_fragment_end>', `vec4 sgi=screenGi(vWp);irradiance=(irradiance*rmSky+uFill*rmFill+rmDay)*sgi.a+sgi.rgb;
#ifdef STANDARD
radiance=(radiance*rmSky+uFill*rmFill*.32+rmDay*.22)*mix(1.,sgi.a*sgi.a,.8);
if(uSsr>0&&material.roughness<.46){vec3 rw=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix),jt=vec3(dith(),fract(dith()*7.3),fract(dith()*13.7))-.5;vec4 mr=mirror(vWp+inverseTransformDirection(geometryNormal,viewMatrix)*.02,normalize(rw+jt*material.roughness*material.roughness*.9),40.);radiance=mix(radiance,mr.rgb,mr.a*smoothstep(.46,.26,material.roughness));}
#endif
#include <lights_fragment_end>`);
}
/** Shared by everything that grows: where the player is, the wind, the trodden ground and the ranges of the levels of detail. */
export const veg = {
  uEye: { value: new THREE.Vector3() }, /** Direction (x, z), strength 0…1 and how far the gusts have travelled. */ uWind: { value: new THREE.Vector4(0.8, 0.6, 0.35, 0) }, uPress: { value: null as THREE.DataTexture | null },
  /** Trees: near model to simple model at x (± y), simple model to picture at z (± w). Bushes shrink to nothing at uLow. */ uLod: { value: new THREE.Vector4(80, 9, 230, 26) }, uLow: { value: 150 },
  /** Buildings: every detail up to x (± y), plain shapes beyond. */ uStreet: { value: new THREE.Vector2(105, 9) },
};
export const DITHER = 'dith()';
/** Which side of a change between two levels of detail a material draws. Both sides share one dither pattern, so one appears exactly where the other goes. */
export type Fade = 'treeNear' | 'treeFar' | 'streetNear' | 'streetFar';
export function fading(s: Shader, f: Fade | undefined) {
  if (!f) return; const tree = f.startsWith('tree'); s.uniforms['uEye'] = veg.uEye; s.uniforms['uLod'] = veg.uLod; s.uniforms['uStreet'] = veg.uStreet;
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${s.vertexShader.includes('uniform vec3 uEye;') ? '' : 'uniform vec3 uEye;'}uniform vec4 uLod;varying float vFd;`).replace('#include <project_vertex>', tree ? `
#ifdef USE_INSTANCING
vFd=distance(instanceMatrix[3].xz,uEye.xz);if(${f === 'treeNear' ? 'vFd>uLod.x+uLod.y' : 'vFd<uLod.x-uLod.y||vFd>uLod.z+uLod.w'})transformed=vec3(0.);
#endif
#include <project_vertex>` : '#include <project_vertex>\nvFd=distance((modelMatrix*vec4(transformed,1.)).xz,uEye.xz);');
  const cut = f === 'treeNear' ? 'if(dn<smoothstep(uLod.x-uLod.y,uLod.x+uLod.y,vFd))discard;' : f === 'treeFar' ? 'if(dn>=smoothstep(uLod.x-uLod.y,uLod.x+uLod.y,vFd)||dn<smoothstep(uLod.z-uLod.w,uLod.z+uLod.w,vFd))discard;' : f === 'streetNear' ? 'if(dn<smoothstep(uStreet.x-uStreet.y,uStreet.x+uStreet.y,vFd))discard;' : 'if(dn>=smoothstep(uStreet.x-uStreet.y,uStreet.x+uStreet.y,vFd))discard;';
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uLod;uniform vec2 uStreet;varying float vFd;').replace('#include <map_fragment>', `{float dn=${DITHER};${cut}}\n#include <map_fragment>`);
}
const materials = new Set<THREE.Material>();
export const allMaterials = materials;
/** Vertex-coloured physically based material that takes albedo detail, roughness and relief from its surface layer. */
export function surfaceMaterial(p: THREE.MeshStandardMaterialParameters = {}, fade?: Fade): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...p });
  m.onBeforeCompile = (s) => {
    fading(s, fade); roomLit(s); s.uniforms['uSurf'] = light.uSurf; s.uniforms['uRel'] = light.uRel; s.uniforms['uBump'] = light.uBump;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mt;attribute vec2 we;varying float vMt;varying vec2 vSu,vWe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt=mt;vSu=uv;vWe=we;');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
uniform mediump sampler2DArray uSurf;uniform mediump sampler2DArray uRel;uniform float uBump;varying float vMt;varying vec2 vSu,vWe;float sAo=1.;const float RG[${LAYERS}]=${arr(ROUGH)},MT[${LAYERS}]=${arr(METAL)},BP[${LAYERS}]=${arr(BUMP)};`)
      .replace('#include <color_fragment>', `#include <color_fragment>
int li=int(vMt+.5);vec4 sf=texture(uSurf,vec3(vSu,float(li)));diffuseColor.rgb*=sf.rgb*4.;diffuseColor.rgb*=.9+.2*vn(vWp.xz*.6+vWp.y*.8);
if(vWe.x>0.&&uBump>0.){float hg=vWe.x-1.,ev=vWe.y-1.,al=vWp.x+vWp.z,up=normalize(cross(dFdx(vWp),dFdy(vWp))).y,n1=vn(vec2(al*1.3,vWp.y*.5)),n2=vn(vec2(al*9.,vWp.y*.5)),n3=vn(vec2(al*.35,vWp.y*.35)),lu=dot(sf.rgb,vec3(1.33));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.08,1.02,.92),.3*n3);
diffuseColor.rgb*=1.-.36*smoothstep(.58,.95,n2)*smoothstep(2.4,0.,ev)*(1.-abs(up))-.14*smoothstep(.7,1.,vn(vec2(al*3.,vWp.y*.3)));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.225,.13)*lu,smoothstep(1.05,0.,hg+(n1-.5)*.8)*.6*(1.-abs(up)*.6));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.31,.2)*(.7+.3*lu),max(0.,up)*(.16+.3*n1)*(1.-uWet));}
else if(vWe.x>0.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.225,.13)*dot(sf.rgb,vec3(1.33)),smoothstep(1.05,0.,vWe.x-1.)*.5); // Low: only the dust along the foot of the wall
if(uWet>0.)diffuseColor.rgb*=1.-.3*uWet*rmOut();`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*RG[li]*(1.16-.3*sf.a)-uWet*rmOut()*(.3+.25*(1.-sf.a)),.1,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*MT[li]*smoothstep(.16,.3,sf.b);')
      .replace('#include <normal_fragment_maps>', `if(uBump>0.){vec2 rn=texture(uRel,vec3(vSu,float(li))).rg*2.-1.;float bk=uBump*BP[li];sAo=mix(1.,smoothstep(-.15,.5,sf.a),.55*bk);
vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 t0=dFdx(vSu),t1=dFdy(vSu);vec3 p1=cross(q1,normal),p0=cross(normal,q0),Tt=p1*t0.x+p0*t1.x,Bt=p1*t0.y+p0*t1.y;float dm=max(dot(Tt,Tt),dot(Bt,Bt));if(dm>0.)normal=normalize(normal+(Tt*rn.x-Bt*rn.y)*inversesqrt(dm)*bk*1.15);}`)
      .replace('#include <lights_fragment_end>', 'irradiance*=sAo;\n#ifdef STANDARD\nradiance*=sAo*sAo;\n#endif\n#include <lights_fragment_end>')
      .replace('void main() {', 'float rmOut(){for(int i=0;i<' + ROOMS + ';i++){vec4 r=uRoom[i];if(vWp.x>r.x&&vWp.x<r.z&&vWp.z>r.y&&vWp.z<r.w)return 0.;}return 1.;}\nvoid main() {');
  };
  m.customProgramCacheKey = () => 'surface' + (fade ?? ''); m.addEventListener('dispose', () => materials.delete(m));
  materials.add(m); return m;
}
export const wind = { value: 0 };
/** A plain material in the same light: signs, terrain, grass, painted people. */
export function litMaterial(p: THREE.MeshStandardMaterialParameters, key: string, extra?: (s: Shader) => void): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...p }); m.onBeforeCompile = (s) => { roomLit(s); extra?.(s); }; m.customProgramCacheKey = () => key; materials.add(m); return m;
}
/** Decodes the two baked sheets (4 x 5 tiles) into texture arrays: colour with height in alpha, and normals. One tile at a time, so that memory stays low. */
export async function loadSurfaces(size: 256 | 512 | 1024): Promise<void> {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high';
  const [im, re] = await Promise.all([loadImage('tex/surfaces.webp'), loadImage('tex/relief.webp')]), T = im.width / 4, n = size * size, col = new Uint8Array(n * LAYERS * 4), rel = new Uint8Array(n * LAYERS * 2);
  for (let l = 0; l < LAYERS; l++) {
    const sx = (l % 4) * T, sy = Math.floor(l / 4) * T, o = l * n; x.drawImage(im, sx, sy, T, T, 0, 0, size, size); col.set(x.getImageData(0, 0, size, size).data, o * 4); x.drawImage(re, sx, sy, T, T, 0, 0, size, size); const d = x.getImageData(0, 0, size, size).data;
    for (let i = 0; i < n; i++) { rel[(o + i) * 2] = d[i * 4]!; rel[(o + i) * 2 + 1] = d[i * 4 + 1]!; col[(o + i) * 4 + 3] = d[i * 4 + 2]!; } if (l % 5 === 4) await new Promise((f) => setTimeout(f));
  }
  im.close(); re.close();
  const make = (data: Uint8Array<ArrayBuffer>, two: boolean) => { const t = new THREE.DataArrayTexture(data, size, size, LAYERS); if (two) { t.format = THREE.RGFormat; t.unpackAlignment = 1; } else t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.onUpdate = () => { (t.image as { data: Uint8Array | null }).data = null; }; t.needsUpdate = true; return t; };
  light.uSurf.value?.dispose(); light.uRel.value?.dispose(); light.uSurf.value = make(col, false); light.uRel.value = make(rel, true);
}
/** Every file the game needs is local: resolved against the page, never against another host. */
export const fileUrl = (p: string) => new URL(p, document.baseURI).href;
/** Bytes of a bundled file. The one-file build carries what it cannot start without inside the page itself. */
export async function fileBytes(p: string): Promise<ArrayBuffer> {
  const own = document.querySelector(`script[data-file="${p}"]`)?.textContent; if (own) return Uint8Array.from(atob(own), (c) => c.charCodeAt(0)).buffer;
  const r = await fetch(fileUrl(p)); if (!r.ok) throw new Error(`Missing game file: ${p}`); return r.arrayBuffer();
}
export async function loadImage(p: string): Promise<ImageBitmap> { const r = await fetch(fileUrl(p)); if (!r.ok) throw new Error(`Missing game file: ${p}`); return createImageBitmap(await r.blob()); }
