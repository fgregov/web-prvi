import * as THREE from 'three';
import { scan } from './scans';
import { hash2 } from '../core/rng';
import { Geo, MAT } from './geo';
import { litMaterial } from './material';

/** Everything that stands on a bar: glass, what is in it, and the paper on the outside. Glass and liquid go into one transparent mesh. */
export interface Ware { g: Geo; gl: Geo; cr: Geo; lb: Geo }
type P = readonly (readonly [r: number, y: number])[];
const lathes = new Map<string, THREE.BufferGeometry>();
const turned = (k: string, p: P, seg: number) => { const id = k + seg; let g = lathes.get(id); if (!g) { g = new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(Math.max(0.0002, r), y)), seg).toNonIndexed(); if (seg === 4) g.computeVertexNormals(); lathes.set(id, g); } return g; };

/** Colours seen through the bottle, the drink in it, and how full a fresh one is. */
export interface Bottle { id: string; name: string; glass: number; drink: number; /** Dark glass hides more of what is inside. */ dark?: true; square?: true; p: P; body: [r: number, y0: number, y1: number]; label: number; h: number; top: 'cork' | 'wax' | 'swing' | 'stopper' }
const RIM = (r: number, y: number): P => [[r, y], [r + 0.0028, y + 0.002], [r + 0.003, y + 0.012], [r - 0.001, y + 0.014]];
export const BOTTLES: readonly Bottle[] = [
  { id: 'rye', name: 'Old Calloway Straight Rye', glass: 0xd8e0d4, drink: 0xa8541a, p: [[0, 0.004], [0.032, 0], [0.0385, 0.006], [0.039, 0.162], [0.036, 0.186], [0.022, 0.212], [0.0145, 0.226], [0.0135, 0.272], ...RIM(0.0135, 0.274)], body: [0.0355, 0.008, 0.166], label: 0, h: 0.288, top: 'cork' },
  { id: 'bourbon', name: 'Hollow Bell Private Stock', glass: 0xe2dccb, drink: 0x8a3f12, square: true, p: [[0, 0.004], [0.046, 0], [0.051, 0.005], [0.051, 0.15], [0.046, 0.166], [0.018, 0.19], [0.0145, 0.2], [0.0145, 0.236], ...RIM(0.0145, 0.238)], body: [0.046, 0.008, 0.154], label: 1, h: 0.252, top: 'stopper' },
  { id: 'lager', name: 'Slatewater Lager Beer', glass: 0x5a2f12, drink: 0xb06a1c, dark: true, p: [[0, 0.004], [0.028, 0], [0.0335, 0.006], [0.034, 0.128], [0.031, 0.152], [0.018, 0.184], [0.0135, 0.206], [0.0125, 0.234], ...RIM(0.013, 0.236)], body: [0.031, 0.008, 0.146], label: 2, h: 0.25, top: 'swing' },
  { id: 'port', name: 'Vale & Son Port Wine', glass: 0x23361f, drink: 0x4a0d14, dark: true, p: [[0, 0.018], [0.018, 0.012], [0.032, 0], [0.0375, 0.006], [0.038, 0.176], [0.036, 0.198], [0.024, 0.214], [0.015, 0.224], [0.0145, 0.286], ...RIM(0.0145, 0.288)], body: [0.0345, 0.012, 0.182], label: 3, h: 0.302, top: 'wax' },
  { id: 'claret', name: 'Domaine Arlenne', glass: 0x3a4522, drink: 0x5a0f18, dark: true, p: [[0, 0.02], [0.018, 0.014], [0.034, 0], [0.041, 0.007], [0.041, 0.138], [0.037, 0.168], [0.026, 0.206], [0.0165, 0.238], [0.0145, 0.286], ...RIM(0.0145, 0.288)], body: [0.0375, 0.012, 0.148], label: 4, h: 0.302, top: 'wax' },
  { id: 'cognac', name: 'St. Oren Cognac', glass: 0xcfd6c4, drink: 0x9a4410, p: [[0, 0.004], [0.036, 0], [0.05, 0.008], [0.056, 0.05], [0.053, 0.092], [0.038, 0.128], [0.019, 0.152], [0.0145, 0.168], [0.014, 0.212], ...RIM(0.0142, 0.214)], body: [0.05, 0.01, 0.112], label: 5, h: 0.228, top: 'cork' },
  { id: 'brandy', name: 'Larkspur Plum Brandy', glass: 0xe6e8de, drink: 0x7a2a10, p: [[0, 0.004], [0.04, 0], [0.053, 0.006], [0.056, 0.022], [0.05, 0.034], [0.045, 0.1], [0.033, 0.128], [0.017, 0.146], [0.014, 0.156], [0.0165, 0.164], [0.014, 0.172], [0.014, 0.204], ...RIM(0.0155, 0.206)], body: [0.043, 0.01, 0.108], label: 6, h: 0.22, top: 'stopper' },
  { id: 'bitters', name: "Magpie's Stomach Bitters", glass: 0x6a4a1c, drink: 0x3a1a0a, dark: true, square: true, p: [[0, 0.004], [0.036, 0], [0.04, 0.005], [0.04, 0.12], [0.034, 0.132], [0.0145, 0.146], [0.012, 0.154], [0.012, 0.182], ...RIM(0.0122, 0.184)], body: [0.036, 0.008, 0.122], label: 7, h: 0.198, top: 'cork' },
];
const SQ = Math.SQRT1_2;
/** `fill` 0…1 of the body; `seg` is lower on shelves than on the bar right in front of somebody. */
export function bottle(w: Ware, b: Bottle, x: number, y: number, z: number, o: { fill?: number; seg?: number; ry?: number; open?: boolean } = {}) {
  const seg = b.square ? 4 : o.seg ?? 12, ry = (o.ry ?? 0) + (b.square ? Math.PI / 4 : 0), fill = o.fill ?? 0.9, [r, y0, y1] = b.body, top = y0 + (y1 - y0) * fill;
  if (fill > 0.02) w.cr.use(MAT.plain).raw(turned(b.id + 'd' + fill.toFixed(2), [[0, y0], [r, y0], [r, top], [0, top]], seg), x, y, z, b.drink, { ry });
  w.cr.use(b.dark ? MAT.iron : MAT.paint).raw(turned(b.id, b.p, seg), x, y, z, b.glass, { ry });
  if (o.open) return; const t = y + b.h; w.g.use(MAT.plain);
  if (b.top === 'cork') w.g.cyl(x, t + 0.004, z, 0.0105, 0.0095, 0.022, 0xa9835a, {}, 7); else if (b.top === 'wax') w.g.cyl(x, t - 0.016, z, 0.0155, 0.0165, 0.044, b.id === 'port' ? 0x6a1a18 : 0x2f3a2a, {}, 9);
  else if (b.top === 'swing') { w.g.cyl(x, t + 0.004, z, 0.0095, 0.0125, 0.014, 0xe6dfcc, {}, 8).use(MAT.iron); for (const s of [-1, 1]) w.g.box(x + Math.cos(ry) * s * 0.0165, t - 0.018, z - Math.sin(ry) * s * 0.0165, 0.0018, 0.05, 0.0018, 0x6a625a, { ry }); } else { w.cr.use(MAT.paint).raw(turned('stop', [[0, 0], [0.0105, 0], [0.0115, 0.004], [0.007, 0.008], [0.0165, 0.02], [0.018, 0.029], [0.0125, 0.042], [0, 0.046]], 8), x, t - 0.002, z, 0xe8ece4, { ry }); }
  label(w.lb, b, x, y, z, ry);
}
/** Paper wraps the front of a round bottle; on a square one it lies flat on one side. */
function label(lb: Geo, b: Bottle, x: number, y: number, z: number, ry: number) {
  const [r, y0, y1] = b.body, h = Math.min(0.076, (y1 - y0) * 0.62), k = `lab${b.label}`; lb.keepUv = true; let g = lathes.get(k);
  if (!g) { const n = b.square ? 1 : 5, a = b.square ? 0 : 1.05, pos: number[] = [], uv: number[] = [], nor: number[] = [], cx = (b.label % 4) / 4, cy = 1 - (Math.floor(b.label / 4) + 1) / 2, P = (u: number, v: number) => { const t = (u * 2 - 1) * a; if (b.square) { pos.push((u * 2 - 1) * r * SQ * 0.86, y0 + 0.022 + v * h, (r + 0.0052) * SQ + 0.0006); nor.push(0, 0, 1); } else { const yy = y0 + 0.022 + v * h, i = b.p.findIndex((q, j) => j > 2 && q[1] >= yy), A = b.p[i - 1]!, B = b.p[i]!, R = A[0] + ((B[0] - A[0]) * (yy - A[1])) / (B[1] - A[1]) + 0.0007; pos.push(Math.sin(t) * R, y0 + 0.022 + v * h, Math.cos(t) * R); nor.push(Math.sin(t), 0, Math.cos(t)); } uv.push(cx + (0.012 + u * 0.226), cy + (0.02 + v * 0.46)); };
    for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n; P(p, 0); P(q, 0); P(q, 1); P(p, 0); P(q, 1); P(p, 1); } g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); lathes.set(k, g); }
  lb.raw(g, x, y, z, 0xffffff, { ry: b.square ? ry - Math.PI / 4 : ry });
}

export type Cup = 'tumbler' | 'mug' | 'wine' | 'shot';
/** Outer wall, inner wall and what the hand needs to know about a glass. `rest` is how high the glass is held above its foot. */
export const CUPS: Record<Cup, { out: P; in: [r0: number, r1: number, y0: number, y1: number]; h: number; r: number; rest: number; tint: number }> = {
  tumbler: { out: [[0, 0.002], [0.029, 0], [0.032, 0.004], [0.0375, 0.088], [0.0365, 0.09], [0.034, 0.088], [0.0295, 0.014], [0, 0.011]], in: [0.0292, 0.0338, 0.012, 0.086], h: 0.09, r: 0.035, rest: 0.045, tint: 0xe2e8e2 },
  shot: { out: [[0, 0.002], [0.02, 0], [0.022, 0.004], [0.0265, 0.058], [0.0255, 0.06], [0.0238, 0.058], [0.0185, 0.017], [0, 0.015]], in: [0.0182, 0.0236, 0.016, 0.056], h: 0.06, r: 0.024, rest: 0.032, tint: 0xe2e8e2 },
  mug: { out: [[0, 0.003], [0.04, 0], [0.0435, 0.006], [0.042, 0.02], [0.0405, 0.124], [0.0425, 0.13], [0.04, 0.132], [0.0365, 0.126], [0.0365, 0.016], [0, 0.013]], in: [0.0362, 0.0362, 0.014, 0.124], h: 0.132, r: 0.042, rest: 0.066, tint: 0xdde4de },
  wine: { out: [[0, 0.003], [0.031, 0], [0.032, 0.002], [0.007, 0.008], [0.0042, 0.02], [0.004, 0.07], [0.009, 0.078], [0.029, 0.1], [0.034, 0.124], [0.031, 0.158], [0.03, 0.158], [0.0325, 0.124], [0.0275, 0.102], [0, 0.082]], in: [0.018, 0.031, 0.09, 0.15], h: 0.158, r: 0.012, rest: 0.066, tint: 0xe8ece6 },
};
export function cup(w: Pick<Ware, 'cr' | 'g'>, k: Cup, x: number, y: number, z: number, drink: number, fill: number, seg = 12, ry = 0) {
  const c = CUPS[k], [r0, r1, y0, y1] = c.in; if (fill > 0.02) { const t = y0 + (y1 - y0) * fill, r = r0 + (r1 - r0) * fill; w.cr.use(MAT.plain).raw(turned(`${k}d${fill.toFixed(2)}`, [[0, y0], [r0, y0], [r, t], [0, t]], seg), x, y, z, drink, { ry }); if (k === 'mug') w.cr.use(MAT.cloth).raw(turned(`foam${fill.toFixed(2)}`, [[r, t], [r, t + 0.012], [r * 0.6, t + 0.017], [0, t + 0.018]], seg), x, y, z, 0xefe6cf, { ry }); }
  w.cr.use(MAT.paint).raw(turned(k, c.out, seg), x, y, z, c.tint, { ry });
  if (k === 'mug') { const g = lathes.get('handle') ?? new THREE.TorusGeometry(0.034, 0.0062, 6, 12, Math.PI).rotateZ(-Math.PI / 2).toNonIndexed(); lathes.set('handle', g); w.cr.raw(g, x + Math.cos(ry) * 0.038, y + 0.068, z - Math.sin(ry) * 0.038, c.tint, { ry }); }
}
/** Lamp with a brass font, a tall glass chimney and a wick; the flame itself is drawn with the other lights. */
export function oilLamp(w: Ware, x: number, y: number, z: number) {
  w.g.use(MAT.iron).cyl(x, y + 0.012, z, 0.05, 0.062, 0.024, 0xa07a3a, {}, 14).cyl(x, y + 0.045, z, 0.016, 0.03, 0.045, 0xa07a3a, {}, 12).ell(x, y + 0.1, z, 0.058, 0.044, 0.058, 0xa8823e, {}, 14).cyl(x, y + 0.152, z, 0.03, 0.022, 0.024, 0x8a6a32, {}, 12).box(x + 0.034, y + 0.15, z, 0.034, 0.005, 0.005, 0x8a6a32);
  w.gl.ell(x, y + 0.2, z, 0.01, 0.026, 0.006, 0xffffff, {}, 8); w.cr.use(MAT.paint).raw(turned('chimney', [[0.026, 0], [0.028, 0.01], [0.037, 0.035], [0.034, 0.065], [0.0225, 0.1], [0.021, 0.18], [0.0225, 0.186]], 14), x, y + 0.162, z, 0xf0ead8);
}
/** A candle in a saucer or in the neck of an empty bottle, burnt down by a different amount every time. */
export function candle(w: Ware, x: number, y: number, z: number, seed: number) {
  const h = 0.05 + hash2(seed, 1, 9) * 0.1, wax = 0xe8ddc0; let b = y;
  if (hash2(seed, 2, 9) < 0.4) { bottle(w, BOTTLES[hash2(seed, 3, 9) < 0.5 ? 4 : 2]!, x, y, z, { fill: 0, open: true, ry: seed }); b = y + (hash2(seed, 3, 9) < 0.5 ? 0.3 : 0.248); w.g.use(MAT.plain); for (let i = 0; i < 5; i++) w.g.ell(x + Math.sin(i * 1.3) * 0.0165, b - 0.02 - hash2(seed, i, 4) * 0.04, z + Math.cos(i * 1.3) * 0.0165, 0.004, 0.02 + hash2(i, seed, 5) * 0.02, 0.004, wax, {}, 5); }
  else { w.g.use(MAT.iron).cyl(x, y + 0.006, z, 0.055, 0.045, 0.012, 0x7a6a4a, {}, 14).cyl(x, y + 0.022, z, 0.015, 0.017, 0.03, 0x7a6a4a, {}, 10).box(x + 0.062, y + 0.014, z, 0.026, 0.006, 0.012, 0x7a6a4a); b = y + 0.03; }
  w.g.use(MAT.plain).cyl(x, b + h / 2, z, 0.0105, 0.0115, h, wax, {}, 9).cyl(x, b + h + 0.004, z, 0.0009, 0.0009, 0.01, 0x1c1511, {}, 4); w.gl.ell(x, b + h + 0.02, z, 0.0055, 0.015, 0.0055, 0xffffff, {}, 7);
}
/** A coopered barrel: bulging staves, six hoops, a head sunk into the rim. `lie` puts it on its side along x. */
export function barrel(g: Geo, x: number, y: number, z: number, r: number, h: number, wood: number, lie = false, seg = 16) {
  if (h > 0.45 && scan(g, 'wine_barrel_01', x, y, z, { s: [r * 2, h, r * 2], ry: lie ? 0 : hash2(Math.round(x * 9), Math.round(z * 9), 4) * 6.28, ...(lie ? { rz: Math.PI / 2 } : {}) })) return;
  const R = r * 0.82, t = lie ? { rz: Math.PI / 2 } : {}, at = (k: number, o = 0): [number, number, number] => (lie ? [x - k, y, z + o] : [x, y + k, z + o]), tone = (X: number, Y: number, Z: number) => { const a = Math.round((Math.atan2(lie ? Y - y : X - x, Z - z) / (Math.PI * 2)) * seg), c = new THREE.Color(wood); c.multiplyScalar(0.84 + hash2(a, Math.round(r * 90 + h * 30), 6) * 0.3); return c.getHex(); };
  g.use(MAT.bark).loft(x, y, z, [[0, R, R], [h * 0.18, r * 0.93, r * 0.93], [h * 0.36, r * 0.995, r * 0.995], [h * 0.5, r, r], [h * 0.64, r * 0.995, r * 0.995], [h * 0.82, r * 0.93, r * 0.93], [h, R, R]], g.root.elements[0] === 1 && g.root.elements[12] === 0 ? tone : wood, t, seg);
  g.use(MAT.iron); for (const [k, q] of [[0.035, 0.838], [0.13, 0.905], [0.3, 0.985], [0.7, 0.985], [0.87, 0.905], [0.965, 0.838]] as const) g.cyl(...at(h * k), r * (q + (k < 0.5 ? 0.014 : -0.004)) + 0.004, r * (q - (k < 0.5 ? 0.004 : -0.014)) + 0.004, h * 0.045, 0x57504a, t, seg);
  g.use(MAT.plank).cyl(...at(h + 0.001), R * 0.9, R * 0.9, 0.004, 0x4a3826, t, seg);
}
/** Neat stacks of clay chips. `n` per pile. */
export function chips(g: Geo, x: number, y: number, z: number, piles: readonly number[]) { g.use(MAT.plain); piles.forEach((n, i) => { const c = [0xb8a888, 0x8d3a30, 0x3a4f5a][i % 3]!; for (let k = 0; k < n; k++) g.cyl(x + (i - (piles.length - 1) / 2) * 0.044 + Math.sin(k * 2.3 + i) * 0.0014, y + 0.0017 + k * 0.0034, z + Math.cos(k * 1.7 + i) * 0.0014, 0.0195, 0.0195, 0.0031, c, { j: (k % 2) * 0.03 }, 14); }); }

const MAKERS: readonly [string, string, string, string, string, string][] = [['OLD', 'CALLOWAY', 'Straight Rye', '#e2d3a8', '#2c1c12', '#8a2f22'], ['HOLLOW BELL', 'PRIVATE STOCK', 'Bourbon Whiskey', '#1f1a16', '#d6b46a', '#a5813c'], ['SLATEWATER', 'LAGER', 'Bottled at the Falls', '#d8cba0', '#23402f', '#a5552a'], ['VALE & SON', 'PORT', 'Full & Sweet', '#6d1f22', '#ecdcb4', '#d0a860'], ['DOMAINE', 'ARLENNE', 'Red Table Wine', '#ece2c6', '#3a1a1c', '#7a2a2c'], ['ST. OREN', 'COGNAC', 'Aged in Oak', '#d9c48c', '#3a2412', '#5a3a18'], ['LARKSPUR', 'BRANDY', 'Mountain Plum', '#e8dcc0', '#3a2a4a', '#6a3a5a'], ["MAGPIE'S", 'BITTERS', 'For the Stomach', '#c9b98a', '#1c1a18', '#2a4a4a']];
/** Eight paper labels of makers that never existed, printed in two inks and rubbed by years of hands. */
function labels(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d')!; x.textAlign = 'center'; x.textBaseline = 'middle';
  MAKERS.forEach(([a, b, s, bg, ink, two], i) => {
    const X = (i % 4) * 256, Y = Math.floor(i / 4) * 256, cx = X + 128; x.fillStyle = bg; x.fillRect(X, Y, 256, 256); x.strokeStyle = two; x.lineWidth = 5; x.strokeRect(X + 14, Y + 14, 228, 228); x.lineWidth = 1.5; x.strokeRect(X + 22, Y + 22, 212, 212);
    const T = (t: string, y: number, size: number, col: string, it = false) => { x.fillStyle = col; let q = size; do x.font = `${it ? 'italic ' : ''}700 ${q}px "Old Standard TT", Georgia, serif`; while (x.measureText(t).width > 192 && --q > 10); x.fillText(t, cx, y); };
    T(a, Y + 62, 34, ink); T(b, Y + 106, 44, two); T(s, Y + 206, 24, ink, true); x.strokeStyle = ink; x.lineWidth = 2; x.beginPath(); x.moveTo(X + 40, Y + 184); x.lineTo(X + 216, Y + 184); x.stroke();
    x.fillStyle = two; const y = Y + 154; if (i === 1) { x.beginPath(); x.moveTo(cx - 22, y + 18); x.quadraticCurveTo(cx - 14, y + 8, cx - 13, y - 6); x.quadraticCurveTo(cx, y - 28, cx + 13, y - 6); x.quadraticCurveTo(cx + 14, y + 8, cx + 22, y + 18); x.fill(); } else for (const s1 of [-1, 1]) for (let k = 0; k < 5; k++) { x.save(); x.translate(cx + s1 * (8 + k * 13), y + k * k * 0.9 - 8); x.rotate(s1 * (0.5 + (i % 3) * 0.35)); x.beginPath(); x.ellipse(0, 0, 10, 3.6 + (i % 2) * 1.6, 0, 0, 7); x.fill(); x.restore(); }
    for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(${k % 3 ? '92,66,34' : '240,230,205'},${hash2(i, k, 1) * 0.16})`; x.fillRect(X + hash2(i, k, 2) * 250, Y + hash2(i, k, 3) * 250, 2 + hash2(i, k, 4) * 26, 1 + hash2(i, k, 5) * 7); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let paper: THREE.MeshStandardMaterial | undefined;
export const labelMat = () => (paper ??= litMaterial({ map: labels(), roughness: 0.82 }, 'map'));
/**
 * Glass and drinks. The surface number tells them apart: `plain` is liquid, `cloth` is foam, `iron` is dark glass, `paint` clear glass.
 * Clear glass is nearly invisible face on and turns into a mirror at its edges; what lies behind is bent by sampling the
 * surroundings along the refracted ray, which costs one lookup instead of a second picture of the whole room.
 */
export const crystal = litMaterial({ vertexColors: true, roughness: 0.06, transparent: true, depthWrite: false, side: THREE.FrontSide }, 'crystal', (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mt;varying float vMt;').replace('#include <begin_vertex>', `#include <begin_vertex>
vMt=mt;
#ifdef USE_INSTANCING
// The surface of a drink stays level however the glass is held
if((mt==4.||mt==5.)&&position.y>.5){mat3 im=mat3(instanceMatrix);vec3 ax=im[1];float hl=length(ax);ax/=hl;transformed.y+=clamp(-(im*vec3(position.x,0.,position.z)).y/max(.3,ax.y),-hl*.96,.05)/hl;}
#endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMt;').replace('#include <roughnessmap_fragment>', 'int gk=int(vMt+.5);float roughnessFactor=gk==5?.9:gk==4?.12:roughness;')
    .replace('#include <opaque_fragment>', `vec3 gv=normalize(vViewPosition);float gf=pow(1.-clamp(dot(normal,gv),0.,1.),2.6);vec3 back=vec3(0.);
#if defined(USE_ENVMAP)&&defined(ENVMAP_TYPE_CUBE_UV)
vec3 rd=inverseTransformDirection(refract(-gv,normal,1./1.48),viewMatrix);back=textureLod(envMap,envMapRotation*rd,.12*ENVMAP_MAX_LOD).rgb*envMapIntensity*(rmSky*.5+.02)+uFill*rmFill*.16;
#endif
if(gk==5)diffuseColor.a=1.;
else if(gk==4){diffuseColor.a=.86;outgoingLight=outgoingLight*.55+diffuseColor.rgb*(back*1.6+uFill*rmFill*.3);}
else if(gk==9){diffuseColor.a=mix(.78,.97,gf);outgoingLight=outgoingLight*.8+diffuseColor.rgb*back*.8;}
else{diffuseColor.a=mix(.1,.72,gf);outgoingLight=(outgoingLight*.75+diffuseColor.rgb*back*.5);diffuseColor.a=clamp(diffuseColor.a+dot(reflectedLight.directSpecular+reflectedLight.indirectSpecular,vec3(.33))*.8,0.,1.);}
#include <opaque_fragment>`);
});
