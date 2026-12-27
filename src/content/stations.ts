import { OUTPOSTS } from '../world/outlands';
import { hash2 } from '../core/rng';
import { BUILDINGS, FIELDS, buildingById, furnOf, L, PENS, doorYaw, type Building } from '../world/layout';
import { LOTS } from '../world/lots';
import { STREETS } from '../world/streets';
import { POIS } from '../world/worldDefinition';
import type { World } from '../world/World';

/** Visible activities; the renderer has a pose and the audio system a sound for the noisy ones. */
export type Act = 'stand' | 'counter' | 'sit' | 'drink' | 'hoe' | 'feed' | 'chop' | 'sweep' | 'carry' | 'hammer' | 'wash' | 'write' | 'cook' | 'brush' | 'rest' | 'pick' | 'milk' | 'lean' | 'patrol' | 'chat' | 'piano' | 'cards' | 'bar' | 'serve';
export interface Station {
  id: string; poi: string; tag: string; act: Act; x: number; z: number; yaw: number;
  /** Further points worked through in turn (rows, hauling, patrols). */
  pts?: [number, number][]; dwell?: number; carry?: boolean; indoor?: boolean;
}
const S = 0, N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;
type O = Partial<Pick<Station, 'pts' | 'dwell' | 'carry' | 'indoor'>>;
/** Seats of the fixed cast in the Hollow Bell. Nobody else is ever sent there. */
const KEPT = [[6.7, -1.6], [3.7, 3.2], [3.7, -1.6], [-5.2, 0.4], [-5.2, 3.2]] as const;
export interface CardTable { id: string; building: string; x: number; z: number; seats: { station: string; x: number; z: number; yaw: number }[] }
export const CARD_TABLES: CardTable[] = [];
export interface Piano { building: string; poi: string; station: string; /** Middle of the keyboard. */ x: number; z: number; /** Direction the player faces. */ yaw: number }
export const PIANOS: Piano[] = [];
/** Saloons: the piano, the card tables, the stools at the bar, and places to sit, talk and serve. */
function saloonStations(b: Building) {
  const f = furnOf(b), y0 = doorYaw[b.door], add = (tag: string, act: Act, x: number, z: number, yaw: number, o: O = {}) => { const [X, Z] = L(b, x, z); st(b.poi, tag, act, X, Z, yaw + y0, { indoor: true, ...o }); return list[list.length - 1]!.id; }, kept = (x: number, z: number) => b.id === 'saloon' && KEPT.some(([a, c]) => Math.abs(a - x) < 0.1 && Math.abs(c - z) < 0.1);
  const tables = f.filter((q) => q.k === 'cardtable' || q.k === 'table').map((q): CardTable => { const [x, z] = L(b, q.x, q.z); return { id: `${b.id}:${q.x}:${q.z}`, building: b.id, x, z, seats: [] }; }), isCard = f.filter((q) => q.k === 'cardtable' || q.k === 'table').map((q) => q.k === 'cardtable');
  for (const q of f) {
    const [x, z] = L(b, q.x, q.z), yaw = (q.rot ?? 0) + y0;
    if (q.k === 'pianostool') { const p = f.find((k) => k.k === 'piano')!, id = add('piano', 'piano', q.x, q.z, q.rot ?? 0), [px, pz] = L(b, p.x - Math.sin(q.rot ?? 0) * 0.3, p.z - Math.cos(q.rot ?? 0) * 0.3); PIANOS.push({ building: b.id, poi: b.poi, station: id, x: px, z: pz, yaw }); }
    else if (q.k === 'stool') add('bar', 'bar', q.x, q.z, q.rot ?? 0);
    else if (q.k === 'chair') {
      const i = tables.findIndex((t) => Math.hypot(t.x - x, t.z - z) < 1.6), card = isCard[i];
      const id = kept(q.x, q.z) ? `kept:${b.id}:${q.x}:${q.z}` : add(card ? 'cards' : 'saloon', card ? 'cards' : 'drink', q.x, q.z, q.rot ?? 0); if (card) tables[i]!.seats.push({ station: id, x, z, yaw });
    }
  }
  CARD_TABLES.push(...tables.filter((_t, i) => isCard[i]));
  // Two people standing with a glass, and somebody who carries plates between the counter and the tables
  const big = b.kind === 'salon', [cx, cz] = big ? [1.6, 0.4] : [0.6, 1.2]; add('saloon', 'chat', cx, cz, E); add('saloon', 'chat', cx + 1.2, cz + 0.2, W);
  const pts = (big ? [[0.2, -2.6], [2.4, 1.6], [-3.4, 1.8], [-3, 4.2]] : [[2.1, -1.2], [0.6, 3.4], [-1.4, 1.6]]).map(([x, z]) => L(b, x!, z!)); add('serve', 'serve', big ? 0.2 : 2.1, big ? -2.6 : -1.2, N, { pts, dwell: 5, carry: true });
}
const list: Station[] = [], count = new Map<string, number>();
const st = (poi: string, tag: string, act: Act, x: number, z: number, yaw = 0, o: O = {}) => { const k = poi + ':' + tag, n = (count.get(k) ?? 0) + 1; count.set(k, n); list.push({ id: `${k}:${n}`, poi, tag, act, x, z, yaw, ...o }); };
const inb = (b: string, poi: string, tag: string, act: Act, lx: number, lz: number, yaw: number, o: O = {}) => { const [x, z] = L(b, lx, lz); st(poi, tag, act, x, z, yaw, { indoor: true, ...o }); };

// Last Ember
saloonStations(buildingById('saloon'));
for (const [x, z, yaw] of [[3.6, 0, S], [3.6, 2.4, N], [3.6, 5.8, N], [2.3, 4.6, E]] as const) inb('hotel', 'last_ember', 'lobby', 'sit', x, z, yaw);
inb('store', 'last_ember', 'shopping', 'stand', -3.6, 0.6, W); inb('store', 'last_ember', 'shopping', 'stand', 3.4, 1.2, E); inb('store', 'last_ember', 'shopping', 'chat', -1.4, 0.2, N);
inb('post', 'last_ember', 'shopping', 'stand', 1.4, 0.6, N); inb('gunsmith', 'last_ember', 'shopping', 'stand', -2, 1, W);
for (const x of [-20.6, -6.4, 25, 37.5, 7.5]) st('last_ember', 'bench', 'sit', x, 32.9, S);
st('last_ember', 'bench', 'sit', -30.5, 47.1, N);
st('last_ember', 'haul', 'carry', 6.6, 34.4, N, { pts: [[6.6, 34.4], [36.6, 44.2], [16.8, 34.2]], dwell: 5, carry: true });
st('last_ember', 'haul', 'carry', -58.6, 47.2, W, { pts: [[-58.6, 47.2], [-43, 45], [-56, 45.6]], dwell: 5, carry: true });
st('last_ember', 'haul', 'carry', -40.6, 34.6, N, { pts: [[-40.6, 34.6], [-27, 46.4], [-4, 34.8]], dwell: 6, carry: true });
st('last_ember', 'sweep', 'sweep', -13, 32.6, S, { pts: [[-15, 32.6], [-11, 32.6]], dwell: 9 });
st('last_ember', 'sweep', 'sweep', 30, 32.6, S, { pts: [[28, 32.6], [33, 32.6]], dwell: 9 });
st('last_ember', 'sweep', 'sweep', -13, 46.8, N, { pts: [[-15, 46.8], [-11, 46.8]], dwell: 9 });
st('last_ember', 'repair', 'hammer', 50, 32.4, N); st('last_ember', 'repair', 'hammer', 58.8, 45.4, S); st('last_ember', 'repair', 'hammer', -56.9, 45.5, S);
st('last_ember', 'chop', 'chop', -24, 62.2, N); st('last_ember', 'wash', 'wash', 18.6, 58.4, S); st('last_ember', 'water', 'wash', 21.4, 45.8, S);
for (const [x, z, a, b] of [[2, 36.6, 3.4, 36.9], [-34, 44, -32.6, 44.2], [46, 41, 47.4, 41.3]] as const) { st('last_ember', 'chat', 'chat', x, z, E); st('last_ember', 'chat', 'chat', a, b, W); }
st('last_ember', 'patrol', 'patrol', -40, 38, E, { pts: [[-60, 41], [-20, 37], [20, 43], [66, 40], [24, 37], [-18, 43]], dwell: 6 });
for (const [x, z] of [[-24.5, 33.6], [9, 34], [35, 34], [-9.5, 46.4]] as const) st('last_ember', 'lean', 'lean', x, z, z < 40 ? S : N);
st('last_ember', 'feed', 'feed', -65, 35.8, N); st('last_ember', 'feed', 'brush', -58.4, 40, W);

// Copper Bend
st('copper_bend', 'haul', 'carry', 384, -427.8, W, { pts: [[385.6, -428.4], [411, -436.4], [383, -416]], dwell: 5, carry: true });
st('copper_bend', 'haul', 'carry', 419, -425.4, E, { pts: [[418.6, -424.8], [398, -431.6]], dwell: 6, carry: true });
st('copper_bend', 'dig', 'hammer', 418.8, -443, E); st('copper_bend', 'dig', 'hammer', 429.6, -441, N); st('copper_bend', 'dig', 'hammer', 430, -434.6, E); st('copper_bend', 'dig', 'chop', 414, -409.8, S);
st('copper_bend', 'bench', 'sit', 380.6, -366.4, E); st('copper_bend', 'bench', 'sit', 400.4, -388, W);
st('copper_bend', 'chat', 'chat', 391, -372, E); st('copper_bend', 'chat', 'chat', 392.4, -371.7, W); st('copper_bend', 'chat', 'chat', 392, -400, E); st('copper_bend', 'chat', 'chat', 393.4, -400.3, W);
st('copper_bend', 'sweep', 'sweep', 382, -374, E, { pts: [[382, -375.6], [382, -370.5]], dwell: 9 }); st('copper_bend', 'wash', 'wash', 416.6, -396, E);
inb('cb_store', 'copper_bend', 'shopping', 'stand', -3.4, 0.8, N); inb('cb_store', 'copper_bend', 'shopping', 'stand', 3, 1, S);
st('copper_bend', 'patrol', 'patrol', 390, -380, S, { pts: [[390, -352], [391, -400], [389, -448]], dwell: 7 });
for (const [x, z] of [[381.8, -388], [399.8, -404]] as const) st('copper_bend', 'lean', 'lean', x, z, x < 390 ? E : W);

// Mercy Station
st('mercy_station', 'hoe', 'hoe', -498, 366, W, { pts: [[-498, 366], [-498, 370], [-502, 370]], dwell: 11 }); st('mercy_station', 'water', 'wash', -473, 371, W);
st('mercy_station', 'bench', 'sit', -470, 356.4, S); st('mercy_station', 'bench', 'sit', -455.6, 356.4, S); st('mercy_station', 'chop', 'chop', -472.2, 391.6, W); st('mercy_station', 'feed', 'feed', -504, 379.8, N);
inb('ms_hall', 'mercy_station', 'meal', 'sit', -1.5, 0.4, W); inb('ms_hall', 'mercy_station', 'meal', 'sit', 3.7, -2, W); inb('ms_hall', 'mercy_station', 'meal', 'sit', 3.7, 0.6, W);

// Willow Crossing
st('willow_crossing', 'feed', 'feed', -466, -307.4, S); st('willow_crossing', 'feed', 'feed', -500, -340.4, W); st('willow_crossing', 'hoe', 'hoe', -583, -370, N, { pts: [[-587, -371], [-583, -367], [-579, -363]], dwell: 10 });
st('willow_crossing', 'haul', 'carry', -472, -343, N, { pts: [[-472, -342.6], [-498, -339.6], [-464, -344.6]], dwell: 6, carry: true }); st('willow_crossing', 'chop', 'chop', -497, -352.6, W); st('willow_crossing', 'bench', 'sit', -489, -348.4, S); st('willow_crossing', 'repair', 'hammer', -465, -319.2, S);

// Bellweather Farm
st('bellweather', 'stall', 'counter', 295.3, -209, W);
for (const [x, z] of [[314, -204], [319, -202], [324, -199]] as const) st('bellweather', 'hoe', 'hoe', x, z, N, { pts: [[x, z], [x, z + 5], [x, z + 10]], dwell: 11 });
st('bellweather', 'pick', 'pick', 306, -177, E, { pts: [[306, -177], [313, -176], [320, -174]], dwell: 10 }); st('bellweather', 'pick', 'pick', 336, -199, E, { pts: [[336, -199], [342, -195], [348, -191]], dwell: 10 });
st('bellweather', 'feed', 'feed', 309, -211, N); st('bellweather', 'feed', 'feed', 334, -175, E); st('bellweather', 'haul', 'carry', 322, -214, N, { pts: [[329, -209.4], [329, -222], [320.4, -210.6]], dwell: 6, carry: true });
st('bellweather', 'bench', 'sit', 302, -220.4, S); st('bellweather', 'water', 'wash', 304.6, -214.6, W); st('bellweather', 'shed', 'lean', 324.5, -223, S, { indoor: true }); st('bellweather', 'shed', 'sit', 331, -221.6, S, { indoor: true });

// Sweetwater Orchard
st('sweetwater', 'stall', 'counter', -52.8, 299, W);
for (const [x, z] of [[-26, 300], [-10, 308], [-18, 324]] as const) st('sweetwater', 'pick', 'pick', x, z, E, { pts: [[x, z], [x + 2.4, z + 4], [x - 0.4, z + 8]], dwell: 11 });
st('sweetwater', 'haul', 'carry', -16, 290, N, { pts: [[-16, 302], [-14, 280], [-8.4, 286.4]], dwell: 6, carry: true }); st('sweetwater', 'feed', 'feed', -28, 288.6, S); st('sweetwater', 'hoe', 'hoe', 12, 302, S, { pts: [[12, 302], [12, 307], [16, 311]], dwell: 11 });
st('sweetwater', 'bench', 'sit', -39, 283.4, S); st('sweetwater', 'wash', 'wash', -46, 284.4, N); st('sweetwater', 'shed', 'lean', -16, 279, S, { indoor: true }); st('sweetwater', 'shed', 'sit', -10, 280, S, { indoor: true });

// Tanner Ranch
st('tanner', 'feed', 'feed', 12, -161.8, S); st('tanner', 'feed', 'feed', -14, -169.8, S); st('tanner', 'milk', 'milk', 2, -166, E); st('tanner', 'repair', 'hammer', 10.6, -184.7, N); st('tanner', 'repair', 'hammer', 4, -180, S);
st('tanner', 'haul', 'carry', -10, -184, N, { pts: [[-8.6, -186], [-13.6, -170.6], [0, -190]], dwell: 6, carry: true }); st('tanner', 'hoe', 'hoe', -30, -148, S, { pts: [[-30, -149], [-26, -145], [-21, -142]], dwell: 11 });
st('tanner', 'chop', 'chop', -36, -188.2, N); st('tanner', 'bench', 'sit', -29, -187.4, S); st('tanner', 'shed', 'lean', -4, -192, S, { indoor: true }); st('tanner', 'shed', 'sit', 3, -191, S, { indoor: true });

// Halfway Inn
inb('inn', 'halfway', 'table', 'sit', -4.4, 0.6, S); inb('inn', 'halfway', 'table', 'drink', -5.8, 1.8, E); inb('inn', 'halfway', 'table', 'sit', -3, 1.8, W); inb('inn', 'halfway', 'cook', 'cook', 6.6, -3.4, N);
st('halfway', 'bench', 'sit', 245, -23.2, S); st('halfway', 'bench', 'sit', 255, -23.2, S); st('halfway', 'chop', 'chop', 260.5, -31.2, N); st('halfway', 'feed', 'feed', 236, -18.2, N); st('halfway', 'haul', 'carry', 262, -20, E, { pts: [[262, -20.4], [242, -23.6]], dwell: 6, carry: true });

export const STATIONS: Station[] = list;
export const STATION: Record<string, Station> = Object.fromEntries(list.map((s) => [s.id, s]));
/** Stations by settlement and activity. */
const byTag = new Map<string, Station[]>();
export const stationsFor = (poi: string, tag: string): readonly Station[] => byTag.get(poi + ':' + tag) ?? [];
const HOMESTEADS = new Set([...OUTPOSTS.map((o) => o.id), 'redfern', 'drycreek', 'ambrose', 'larkspur', 'ellery', 'cutbank', 'calder', 'highmeadow', 'threepines']);
let ready = false;
/**
 * Work, rest and meeting places of the 1.2 towns are read from the finished world: every counter, chair, workbench,
 * bench, market stand, field and woodpile that exists becomes a place where exactly one person can be busy.
 */
/** Pockets between two walls that nobody can walk into. */
const CLOSED = [[-55.7, -21.9], [-58.2, -21.6]] as const;
export function prepareStations(w: World): void {
  if (ready) return; ready = true;
  const from = list.length;
  for (const b of LOTS) if (b.enter && b.kind === 'tavern') { saloonStations(b); indoorStations(b); } else if (b.enter && b.kind !== 'stable') indoorStations(b);
  const free = (x: number, z: number) => w.walkable(x, z, 0.36) && !w.buildingAt(x, z);
  for (const poi of POIS) {
    const id = poi.id, farm = HOMESTEADS.has(id), old = !farm && ['last_ember', 'copper_bend', 'willow_crossing', 'mercy_station'].includes(id);
    if (!farm && !old && !['rivermark', 'juniper', 'slatewater'].includes(id)) continue;
    const used = list.filter((s) => s.poi === id), taken = (x: number, z: number) => used.some((s) => Math.abs(s.x - x) < 1 && Math.abs(s.z - z) < 1);
    for (const p of w.props) {
      if (Math.hypot(p.x - poi.x, p.z - poi.z) > poi.r + 8 || taken(p.x, p.z)) continue;
      const near = (r: number, tag: string, act: Act, o: O = {}) => { for (let k = 0; k < 8; k++) { const a = p.rot + k * 0.785, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (free(x, z)) { st(id, tag, act, x, z, a + Math.PI, o); return; } } };
      if (p.k === 'bench') st(id, 'bench', 'sit', p.x, p.z, p.rot);
      else if (p.k === 'stand') st(id, 'stall', 'counter', p.x - Math.sin(p.rot) * 1.5, p.z - Math.cos(p.rot) * 1.5, p.rot + Math.PI);
      else if (p.k === 'firewood') near(1.7, 'chop', 'chop');
      else if (p.k === 'well') near(1.7, 'water', 'wash');
      else if (p.k === 'laundry') near(1.5, 'wash', 'wash');
      else if (p.k === 'garden') near(1.9, 'hoe', 'hoe');
      else if (p.k === 'coop' || p.k === 'trough' || p.k === 'hay') near(1.8, 'feed', 'feed');
      else if (p.k === 'crane' || p.k === 'logpile') near(2.4, 'repair', 'hammer');
      else if (p.k === 'notice' || p.k === 'board') near(1.5, 'read', 'stand');
    }
    // Goods are carried between working buildings; porches are swept; walls are mended
    const open = BUILDINGS.filter((b) => b.poi === id && !b.home), at = (b: Building, x: number, z: number): [number, number] => L(b, x, z);
    if (!old || id !== 'last_ember') for (let i = 0; i + 1 < open.length && !farm; i += 3) { const a = open[i]!, c = open[(i + 4) % open.length]!, p1 = at(a, 1.8, a.d / 2 + 3.4), p2 = at(c, -1.8, c.d / 2 + 3.4); if (a !== c && free(...p1) && free(...p2)) st(id, 'haul', 'carry', p1[0], p1[1], doorYaw[a.door], { pts: [p1, p2], dwell: 6, carry: true }); }
    BUILDINGS.filter((b) => b.poi === id && b.district).forEach((b, i) => {
      const [x, z] = at(b, -b.w * 0.3, b.d / 2 + 2.9), y = doorYaw[b.door];
      if (i % 4 === 1 && free(x, z)) { const q = at(b, b.w * 0.2, b.d / 2 + 2.9); st(id, 'sweep', 'sweep', x, z, y, free(...q) ? { pts: [[x, z], q], dwell: 9 } : {}); }
      else if (i % 4 === 2) { const q = at(b, b.w * 0.3, -b.d / 2 - 0.9); if (free(...q)) st(id, 'repair', 'hammer', q[0], q[1], y); }
      else if (i % 4 === 3 && free(x, z)) st(id, 'lean', 'lean', x, z, y);
    });
    // Pairs of people talking at the roadside, and one patrol that follows the streets
    const mine = STREETS.filter((s) => s.id.startsWith(id + '.'));
    mine.forEach((s, i) => { const k = Math.floor((s.pts.length - 1) / 2), [ax, az] = s.pts[k]!, [bx, bz] = s.pts[k + 1]!, l = Math.hypot(bx - ax, bz - az), t = 0.35 + hash2(i, Math.round(ax), 5) * 0.3, nx = -(bz - az) / l, nz = (bx - ax) / l, x = ax + (bx - ax) * t + nx * 4.6, z = az + (bz - az) * t + nz * 4.6; if (free(x, z) && free(x + 1.3, z + 0.3) && !taken(x, z)) { st(id, 'chat', 'chat', x, z, E); st(id, 'chat', 'chat', x + 1.3, z + 0.3, W); } });
    const beat = mine.slice(0, 3).flatMap((s) => s.pts.map(([x, z]): [number, number] => w.freeNear(x + 2, z + 2, 0.5, 5) ?? [x, z]));
    if (!old && beat.length > 1) st(id, 'patrol', 'patrol', beat[0]![0], beat[0]![1], 0, { pts: beat.slice(0, 8), dwell: 6 });
    if (!farm) {
      // Shop windows, porch posts, larger groups of talkers, and walks up one side of a street and down the other
      BUILDINGS.filter((b) => b.poi === id).forEach((b, i) => { const y = doorYaw[b.door]; for (const s of [-1, 1]) { const [x, z] = at(b, s * b.w * 0.27, b.d / 2 + 1.05); if (!b.home && free(x, z) && !taken(x, z)) st(id, i % 3 === (s + 1) / 2 ? 'lean' : 'window', i % 3 === (s + 1) / 2 ? 'lean' : 'stand', x, z, i % 3 === (s + 1) / 2 ? y : y + Math.PI); } });
      mine.forEach((s, i) => {
        for (let k = 0; k + 1 < s.pts.length; k++) {
          const [ax, az] = s.pts[k]!, [bx, bz] = s.pts[k + 1]!, l = Math.hypot(bx - ax, bz - az); if (l < 14) continue; const ux = (bx - ax) / l, uz = (bz - az) / l;
          for (const side of [-1, 1]) {
            const t = 0.18 + hash2(i * 7 + k, side, 9) * 0.6, x = ax + ux * l * t - uz * side * 4.4, z = az + uz * l * t + ux * side * 4.4, ring = [[0, 0], [1.25, 0.35], [0.45, 1.3]].map(([p, q]) => [x + p!, z + q!] as const);
            if (ring.every(([p, q]) => free(p, q)) && !taken(x, z)) { const cx = x + 0.57, cz = z + 0.55; for (const [p, q] of ring) st(id, 'chat', 'chat', p, q, Math.atan2(cx - p, cz - q)); }
          }
        }
        const line = s.pts.flatMap(([x, z], k): [number, number][] => { const q = s.pts[k + 1]; if (!q) return [[x, z]]; const l = Math.hypot(q[0] - x, q[1] - z), m = Math.max(1, Math.round(l / 26)); return Array.from({ length: m }, (_v, j) => [x + ((q[0] - x) * j) / m, z + ((q[1] - z) * j) / m]); });
        if (line.length < 2) return; const dir = (k: number) => { const [ax, az] = line[Math.max(0, k - 1)]!, [bx, bz] = line[Math.min(line.length - 1, k + 1)]!, l = Math.hypot(bx - ax, bz - az) || 1; return [-(bz - az) / l, (bx - ax) / l] as const; };
        const loop = [...line.keys()].map((k) => { const [nx, nz] = dir(k); return [line[k]![0] + nx * 3.4, line[k]![1] + nz * 3.4] as [number, number]; }).concat([...line.keys()].reverse().map((k) => { const [nx, nz] = dir(k); return [line[k]![0] - nx * 3.4, line[k]![1] - nz * 3.4]; }))
          .map(([x, z]) => w.freeNear(x, z, 0.5, 3)).filter((q): q is [number, number] => !!q && !w.buildingAt(...q) && Math.max(Math.abs(q[0] - poi.x), Math.abs(q[1] - poi.z)) < poi.r);
        if (loop.length < 3) return; const walkers = Math.min(6, Math.max(2, Math.round(loop.length / 2)));
        for (let j = 0; j < walkers; j++) { const o = Math.floor((j * loop.length) / walkers), p = [...loop.slice(o), ...loop.slice(0, o)], q = j % 2 ? p : [p[0]!, ...p.slice(1).reverse()]; st(id, 'walk', 'stand', q[0]![0], q[0]![1], 0, { pts: q, dwell: 0.4 + (j % 3) * 1.6 }); }
      });
    }
    if (farm) {
      for (const f of FIELDS) if (f.poi === id) for (const k of [0.3, 0.7]) { const x = f.x0 + (f.x1 - f.x0) * k, z = f.z0 + 3; st(id, 'hoe', 'hoe', x, z, S, { pts: [[x, z], [x, z + 5], [x, z + 10]], dwell: 11 }); }
      for (const p of PENS) if (p.poi === id) st(id, 'feed', 'feed', (p.x0 + p.x1) / 2, p.z0 + 2.2, S);
      const barn = BUILDINGS.find((b) => b.id === id + '_barn'); if (barn) { const [x, z] = L(barn, 2.6, 2); st(id, 'shed', 'lean', x, z, S, { indoor: true }); }
    }
  }
  // Anything a wall, fence or slope makes unusable is moved a step or dropped
  for (let i = list.length - 1; i >= from; i--) {
    const s = list[i]!; if (s.act === 'sit' || s.act === 'drink') continue;
    if (!w.walkable(s.x, s.z, 0.3)) { const q = w.freeNear(s.x, s.z, 0.36, 2.2); if (q && (w.buildingAt(...q)?.id === w.buildingAt(s.x, s.z)?.id)) { s.x = q[0]; s.z = q[1]; } else { list.splice(i, 1); continue; } }
    if (CLOSED.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 0.6)) { list.splice(i, 1); continue; }
    if (s.pts) { s.pts = s.pts.filter(([x, z]) => w.walkable(x, z, 0.3)); if (!s.pts.length) delete s.pts; }
  }
  for (const s of list) { STATION[s.id] = s; const k = s.poi + ':' + s.tag, l = byTag.get(k); if (l) l.push(s); else byTag.set(k, [s]); }
}
/** Tag of the working place that belongs to one building. */
export const jobTag = (building: string) => 'job_' + building;
function indoorStations(b: Building) {
  const f = furnOf(b), y0 = doorYaw[b.door], add = (tag: string, act: Act, x: number, z: number, yaw: number) => { const [X, Z] = L(b, x, z); st(b.poi, tag, act, X, Z, yaw + y0, { indoor: true }); }, job = jobTag(b.id), tavern = b.kind === 'tavern', guests = ['hotel', 'depot', 'barber'].includes(b.kind) ? 'lobby' : b.kind === 'home' ? 'family' : 'table';
  for (const q of f) {
    if (q.k === 'chair') { if (!tavern) add(guests, 'sit', q.x, q.z, q.rot ?? 0); }
    else if (q.k === 'counter') { add(job, 'counter', q.x, q.z - q.d / 2 - 0.5, S); if (!tavern) add('shopping', 'stand', q.x - 1, q.z + q.d / 2 + 0.75, N); }
    else if (q.k === 'desk') add(job, 'write', q.x, q.z - q.d / 2 - 0.45, S);
    else if (q.k === 'workbench') { if (q.w > q.d) add(job, 'hammer', q.x, q.z + q.d / 2 + 0.55, N); else add(job, 'hammer', q.x - Math.sign(q.x) * (q.w / 2 + 0.55), q.z, q.x > 0 ? E : W); }
    else if (q.k === 'anvil') add(job, 'hammer', q.x, q.z + 0.85, N);
    else if (q.k === 'press') add(job, 'write', q.x, q.z + q.d / 2 + 0.55, N);
    else if (q.k === 'sawtable') add(job, 'chop', q.x + q.w / 2 + 0.55, q.z, W);
    else if (q.k === 'stove' && ['cafe', 'inn', 'tavern', 'home'].includes(b.kind)) add(b.kind === 'home' ? 'family' : 'cook', 'cook', q.x - Math.sign(q.x) * 0.2, q.z + q.d / 2 + (b.kind === 'tavern' ? 0.85 : 0.55), N);
    else if (q.k === 'oven') add(job, 'cook', q.x, q.z + q.d / 2 + 0.6, N);
    else if (q.k === 'pew') for (const s of [-1, 1]) add(b.kind === 'depot' ? 'lobby' : 'meeting', 'sit', q.x + s * q.w * 0.25, q.z, N);
    else if (q.k === 'longtable') for (const s of [-1, 1]) add('meeting', 'stand', q.x + Math.sign(q.x) * 1.2, q.z + s * 1.2, q.x > 0 ? W : E);
  }
}
