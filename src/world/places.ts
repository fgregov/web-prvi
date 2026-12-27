import { INNS } from '../content/inns';
import { SHOPS } from '../content/items';
import { NPCS } from '../content/npcs';
import { dist2 } from '../core/math';
import { BUILDINGS, doorPoint, type BKind } from './layout';
import { POIS } from './worldDefinition';

export type PlaceCat = 'hotel' | 'inn' | 'saloon' | 'store' | 'gunsmith' | 'doctor' | 'stable' | 'sheriff' | 'farm' | 'ranch' | 'post' | 'food' | 'law' | 'transport' | 'commerce' | 'community' | 'discovery';
export const CATS: Record<PlaceCat, { label: string; color: string }> = {
  hotel: { label: 'Hotel', color: '#7a3f6d' }, inn: { label: 'Inn', color: '#94572f' }, saloon: { label: 'Saloon', color: '#a3402f' }, store: { label: 'General store', color: '#2f6e78' },
  gunsmith: { label: 'Gunsmith', color: '#454b52' }, doctor: { label: 'Doctor', color: '#b0413c' }, stable: { label: 'Stable', color: '#7d5a2c' }, sheriff: { label: 'Sheriff', color: '#8d6b12' },
  farm: { label: 'Farm', color: '#56722d' }, ranch: { label: 'Ranch', color: '#6a5a24' }, post: { label: 'Post and telegraph', color: '#3d5a8c' },
  food: { label: 'Food', color: '#a3622a' }, law: { label: 'Courts and records', color: '#5d5a2c' }, transport: { label: 'Stage and rail', color: '#27566b' }, commerce: { label: 'Trades and commerce', color: '#6b4a2f' }, community: { label: 'Community', color: '#4f6d52' }, discovery: { label: 'Discoveries', color: '#5b4a78' },
};
/** One marker on the map. (x, z) is always a point a player can walk to. */
export interface Place { id: string; poi: string; cat: PlaceCat; name: string; x: number; z: number; services: string[]; note: string; hours?: [number, number]; shops: string[] }

const KIND: Partial<Record<BKind, PlaceCat>> = { hotel: 'hotel', inn: 'inn', salon: 'saloon', store: 'store', gunsmith: 'gunsmith', doctor: 'doctor', sheriff: 'sheriff', post: 'post', telegraph: 'post', tavern: 'saloon', cafe: 'food', bakery: 'food', court: 'law', press: 'commerce', tailor: 'commerce', barber: 'commerce', smithy: 'commerce', workshop: 'commerce', sawmill: 'commerce', warehouse: 'commerce', hall: 'community', school: 'community', depot: 'transport' };
/** Offices are either public records or a company desk. */
const OFFICE: Record<string, PlaceCat> = { le_records: 'law', sj_records: 'law', rm_ship: 'transport' };
export const STABLES = new Set(['stable', 'wc_barn', 'rm_stable', 'jr_stable', 'sj_stage']);
const COACH = new Set(['cb_board', 'wc_inn', 'ms_inn', 'rm_post', 'jr_post']);
const BASE: Partial<Record<PlaceCat, string[]>> = {  doctor: ['Medical care'], sheriff: ['Pay fines and bounties', 'Bounty notices'], post: ['Mail and deliveries'], stable: ['Buy and change horses', 'Horse care'], transport: ['Stagecoach'], community: ['Meetings'], law: ['Public records'] };
const NEAR_STAND: Record<string, string> = { stand_bw: 'bellweather', stand_sw: 'sweetwater' };
const keeperAt = (id: string) => { const n = NPCS.find((q) => q.id === SHOPS[id]!.keeper); return n?.work; };

/** Built from the same buildings, shops, inns and settlements the world is made of, so nothing can be listed that is not there. */
export const PLACES: Place[] = [
  ...BUILDINGS.filter((b) => b.enter).flatMap((b): Place[] => {
    const cat = STABLES.has(b.id) ? 'stable' : OFFICE[b.id] ?? KIND[b.kind]; if (!cat || !b.name) return [];
    const [x, z] = doorPoint(b.id), inn = Object.values(INNS).find((i) => i.building === b.id);
    const shops = Object.keys(SHOPS).filter((s) => { if (SHOPS[s]!.building) return SHOPS[s]!.building === b.id; const w = keeperAt(s); return !!w && Math.abs(w[0] - b.x) < b.w / 2 + 1 && Math.abs(w[1] - b.z) < b.d / 2 + 1; }), main = shops.map((s) => SHOPS[s]!).find((s) => s.id !== 'bar');
    const services = [...(BASE[cat] ?? []), ...(b.id === 'saloon' ? ['Cards'] : []), ...(inn ? ['Rooms from $' + Math.min(...inn.rooms.map((r) => r.priceCents)) / 100, 'Hot meals'] : []), ...(main?.weapons ? ['Weapons'] : []), ...(main && 'ammo' in main.sells ? ['Ammunition'] : []), ...(main && cat === 'store' ? ['Provisions', ...(main.buysGoods ? ['Buys goods'] : [])] : []), ...(main?.kind === 'food' ? ['Food'] : []), ...(COACH.has(b.id) ? ['Stagecoach'] : [])];
    return [{ id: b.id, poi: b.poi, cat, name: b.name, x, z, services, note: '', shops, ...(main && main.close - main.open < 24 ? { hours: [main.open, main.close] as [number, number] } : {}) }];
  }),
  ...POIS.filter((p) => p.kind === 'farm').map((p): Place => {
    const ranch = /ranch/i.test(p.name + p.desc), stand = Object.values(SHOPS).find((s) => s.keeper.startsWith('folk_') && NEAR_STAND[s.id] === p.id);
    return { id: 'farm_' + p.id, poi: p.id, cat: ranch ? 'ranch' : 'farm', name: p.name, x: p.safe[0], z: p.safe[1], services: stand ? ['Farm stand: food', 'Produce hauling'] : [], note: p.desc, shops: stand ? [stand.id] : [], ...(stand ? { hours: [stand.open, stand.close] as [number, number] } : {}) };
  }),
];
export const placeById = (id: string) => PLACES.find((p) => p.id === id);
export const nearestPlace = (x: number, z: number, f: (p: Place) => boolean = () => true) => PLACES.filter(f).sort((a, b) => dist2(a.x, a.z, x, z) - dist2(b.x, b.z, x, z))[0];
