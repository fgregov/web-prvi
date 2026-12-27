import { ITEMS, SHOPS, SLOT_LIMIT, WEAPONS } from '../content/items';
import { QUESTS } from '../content/quests';
import { hashStr } from '../core/rng';
import { APP_VERSION, SCHEMA_VERSION, type GameSave, type GameState } from '../state';
import { POIS, WORLD } from '../world/worldDefinition';

export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'] as const;
export type SlotId = (typeof SLOTS)[number];
export class SaveError extends Error {}

const canon = (v: unknown): string => {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon((v as Record<string, unknown>)[k])).join(',') + '}';
  return JSON.stringify(v) ?? 'null';
};
export const checksum = (s: Omit<GameSave, 'checksum'>) => hashStr(canon({ ...s, checksum: undefined, slotId: undefined })).toString(16);

export function serialize(state: GameState, slotId: string, createdAt?: string, now = new Date().toISOString()): GameSave {
  const base = { ...structuredClone(state), schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, slotId, createdAt: createdAt ?? now, updatedAt: now };
  return { ...base, checksum: checksum(base) };
}
export function toState(s: GameSave): GameState {
  const { schemaVersion: _a, appVersion: _b, slotId: _c, createdAt: _d, updatedAt: _e, checksum: _f, ...st } = structuredClone(s);
  return st;
}

type Rec = Record<string, unknown>;
const fail = (m: string): never => { throw new SaveError(m); };
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const rec = (v: unknown, p: string): Rec => (isRec(v) ? v : fail(`Neispravan dio spremljene igre: ${p}.`));
const num = (o: Rec, k: string, lo: number, hi: number, int = false) => { const v = o[k]; if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) fail(`Neispravna vrijednost: ${k}.`); };
const str = (o: Rec, k: string, max = 80) => { const v = o[k]; if (typeof v !== 'string' || v.length > max) fail(`Neispravan tekst: ${k}.`); };
const bool = (o: Rec, k: string) => { if (typeof o[k] !== 'boolean') fail(`Neispravna zastavica: ${k}.`); };
const one = (o: Rec, k: string, vals: readonly unknown[]) => { if (!vals.includes(o[k])) fail(`Nepoznata vrijednost: ${k}.`); };
const arr = (v: unknown, k: string, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : fail(`Neispravan popis: ${k}.`));
const strs = (v: unknown, k: string, max: number, known?: readonly string[]) => { const a = arr(v, k, max); if (a.some((x) => typeof x !== 'string' || x.length > 120 || (known && !known.includes(x)))) fail(`Nepoznat element: ${k}.`); if (new Set(a).size !== a.length) fail(`Dvostruki element: ${k}.`); };
const vec = (v: unknown, k: string) => { const o = rec(v, k); for (const a of ['x', 'z']) num(o, a, -WORLD.half, WORLD.half); num(o, 'y', -50, 300); };
const map = (v: unknown, k: string, max: number, f: (x: unknown, key: string) => void) => { const o = rec(v, k), e = Object.entries(o); if (e.length > max) fail(`Prevelik zapis: ${k}.`); for (const [key, x] of e) { if (key === '__proto__' || key.length > 80) fail(`Neispravan ključ: ${k}.`); f(x, key); } };

/** Migracije starijih shema; trenutačno postoji samo verzija 1. */
export function migrateSave(raw: unknown): Rec {
  const r = rec(raw, 'korijen'), v = r['schemaVersion'];
  if (typeof v !== 'number' || !Number.isInteger(v)) fail('Datoteka nema oznaku verzije.');
  if ((v as number) > SCHEMA_VERSION) fail(`Spremljena igra je iz novije verzije (shema ${v}). Ažuriraj igru.`);
  if ((v as number) < 1) fail('Nepodržana stara verzija.');
  return r;
}
export function validateSave(raw: unknown): GameSave {
  const r = migrateSave(raw);
  for (const k of ['appVersion', 'slotId', 'createdAt', 'updatedAt', 'checksum']) str(r, k);
  const p = rec(r['player'], 'player');
  vec(p['position'], 'position'); vec(p['lastSafePosition'], 'lastSafePosition');
  num(p, 'yaw', -100, 100); num(p, 'hp', 0, 100); num(p, 'stamina', 0, 100); num(p, 'moneyCents', 0, 1e8, true); num(p, 'reserveAmmo', 0, 120, true); num(p, 'tonicCd', 0, 60);
  bool(p, 'mounted'); bool(p, 'weaponDrawn'); one(p, 'coat', ['default', 'teal', 'dark']); one(p, 'hat', ['default', 'light']);
  const W = Object.keys(WEAPONS);
  strs(p['weapons'], 'weapons', 8, W); one(p, 'activeWeaponId', p['weapons'] as string[]);
  map(p['weaponStates'], 'weaponStates', 8, (x, k) => { if (!WEAPONS[k]) fail('Nepoznato oružje.'); num(rec(x, k), 'currentAmmo', 0, WEAPONS[k]!.cap, true); });
  for (const w of p['weapons'] as string[]) rec((p['weaponStates'] as Rec)[w], 'weaponStates');
  for (const x of arr(p['inventory'], 'inventory', SLOT_LIMIT)) { const i = rec(x, 'inventory'), d = ITEMS[String(i['itemId'])]; if (!d) fail('Nepoznat predmet u inventaru.'); num(i, 'quantity', 1, d!.stack, true); }
  strs(p['discoveredPoIs'], 'discoveredPoIs', 20, POIS.map((q) => q.id));
  const w = rec(r['world'], 'world');
  num(w, 'seed', 0, 2 ** 32, true); num(w, 'timeMinutes', 0, 1440); num(w, 'dayIndex', 0, 1e6, true); num(w, 'weatherLeft', -1e4, 1e4); num(w, 'rng', 0, 2 ** 32, true); num(w, 'playSeconds', 0, 1e9);
  one(w, 'weather', ['clear', 'dusty', 'overcast', 'rain']);
  map(w['flags'], 'flags', 300, (x) => { if (typeof x !== 'boolean') fail('Neispravna zastavica svijeta.'); });
  map(r['quests'], 'quests', 60, (x, k) => {
    const q = rec(x, k), d = QUESTS[k];
    if (!d) fail('Nepoznata misija: ' + k);
    one(q, 'id', [k]); str(q, 'instanceId'); one(q, 'status', ['locked', 'available', 'active', 'completed']); str(q, 'stageId'); bool(q, 'rewardClaimed');
    if (q['status'] === 'active' && !d!.stages.some((s) => s.id === q['stageId'])) fail('Nepoznata etapa misije: ' + k);
    map(q['objectiveProgress'], 'objectiveProgress', 20, (n) => { if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 99) fail('Neispravan napredak.'); });
    for (const c of arr(q['choiceIds'], 'choiceIds', 40)) if (typeof c !== 'string' || c.length > 200) fail('Neispravan izbor.');
  });
  str(r, 'trackedQuest');
  const c = rec(r['campaign'], 'campaign');
  strs(c['evidenceIds'], 'evidenceIds', 6, ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']);
  for (const k of ['safeGroup', 'protectedWitness', 'lawSupport', 'campaignCompleted']) bool(c, k);
  one(c, 'confrontationOutcome', ['none', 'arrest', 'exposed', 'revenge']); one(c, 'partner', ['none', 'law', 'public', 'community']); one(c, 'finalEvidenceRecipient', ['none', 'law', 'public', 'community']); one(c, 'endingId', ['', 'zora', 'zakon', 'bez_mira', 'vlastiti_put']);
  const h = rec(r['horses'], 'horses'), owned = arr(h['owned'], 'owned', 3).map((x) => rec(x, 'konj'));
  for (const o of owned) { one(o, 'type', ['cinder', 'dustrunner', 'ironhoof']); num(o, 'hp', 0, 100); num(o, 'stamina', 0, 135); num(o, 'bond', 0, 100); num(o, 'x', -800, 800); num(o, 'z', -800, 800); num(o, 'yaw', -100, 100); one(o, 'mode', ['idle', 'follow', 'stabled']); }
  if (new Set(owned.map((o) => o['type'])).size !== owned.length || !owned.some((o) => o['type'] === h['active'])) fail('Neispravan zapis konja.');
  const rp = rec(r['reputation'], 'reputation'); for (const k of ['community', 'law', 'company']) num(rp, k, -100, 100);
  const l = rec(r['law'], 'law'); num(l, 'wantedLevel', 0, 3, true); num(l, 'bountyCents', 0, 1e8, true); one(l, 'detection', ['none', 'seen', 'search']); num(l, 'pursuitTimer', 0, 1e4); num(l, 'spawnCd', -1e6, 1e4);
  const lc = rec(l['lastCrime'], 'lastCrime'); num(lc, 'x', -800, 800); num(lc, 'z', -800, 800);
  map(r['encounters'], 'encounters', 4000, (x, k) => { const e = rec(x, k); one(e, 'status', ['active', 'cleared']); strs(e['out'], 'out', 20); strs(e['looted'], 'looted', 4000); });
  map(r['shops'], 'shops', 20, (x, k) => { if (!SHOPS[k]) fail('Nepoznata trgovina.'); const o = rec(x, k); num(o, 'day', 0, 1e6, true); map(o['stock'], 'stock', 30, (n) => { if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 999) fail('Neispravna zaliha.'); }); });
  if (r['mini'] !== null) { const m = rec(r['mini'], 'mini'); num(m, 'stakeCents', 0, 200, true); num(m, 'seed', 0, 2 ** 32, true); bool(m, 'swapped'); one(m, 'phase', ['choose', 'done']); one(m, 'result', ['', 'win', 'lose', 'draw']); for (const k of ['hand', 'foe']) { const a = arr(m[k], k, 3); if (a.length !== 3 || a.some((n) => typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 9)) fail('Neispravne karte.'); } }
  strs(r['completedRewardKeys'], 'completedRewardKeys', 5000); strs(r['discoveries'], 'discoveries', 100);
  for (const x of arr(r['decisions'], 'decisions', 500)) { const o = rec(x, 'odluka'); str(o, 't', 40); str(o, 'text', 300); }
  map(r['escort'], 'escort', 20, (x) => { if (!['wait', 'follow', 'safe'].includes(x as string)) fail('Neispravna pratnja.'); });
  if (r['waypoint'] !== null) { const o = rec(r['waypoint'], 'waypoint'); num(o, 'x', -800, 800); num(o, 'z', -800, 800); }
  map(r['cooldowns'], 'cooldowns', 2000, (x) => { if (typeof x !== 'number' || !Number.isFinite(x)) fail('Neispravno hlađenje.'); });
  const s = r as unknown as GameSave;
  if (checksum(s) !== s.checksum) fail('Provjera cjelovitosti nije uspjela. Datoteka je oštećena ili mijenjana.');
  return structuredClone(s);
}
export function parseSave(text: string): GameSave {
  if (text.length > 1_000_000) fail('Datoteka je prevelika (najviše 1 MB).');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { fail('Datoteka nije ispravan JSON.'); }
  return validateSave(raw);
}
export interface SaveSummary { slot: SlotId; place: string; progress: string; money: string; time: string; day: number; ok: boolean; error?: string; updatedAt: string }

/** Sučelje koje bi buduća sinkronizacija mogla zamijeniti; sada je isključivo lokalno. */
export interface SaveRepository { readonly kind: string; get(slot: SlotId): Promise<unknown>; put(slot: SlotId, s: GameSave): Promise<void>; del(slot: SlotId): Promise<void> }

const DB = 'prah-i-prisega', STORE = 'saves';
class IdbRepo implements SaveRepository {
  readonly kind = 'IndexedDB';
  constructor(private db: IDBDatabase) {}
  private tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((res, rej) => { const t = this.db.transaction(STORE, mode), q = f(t.objectStore(STORE)); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error ?? new Error('IndexedDB')); t.onabort = () => rej(t.error ?? new Error('IndexedDB prekinut')); });
  }
  get(k: SlotId) { return this.tx('readonly', (s) => s.get(k)); }
  async put(k: SlotId, v: GameSave) { await this.tx('readwrite', (s) => s.put(v, k)); }
  async del(k: SlotId) { await this.tx('readwrite', (s) => s.delete(k)); }
}
class LsRepo implements SaveRepository {
  readonly kind = 'localStorage';
  constructor(private ls: Storage) {}
  async get(k: SlotId) { const t = this.ls.getItem(`${DB}:${k}`); return t === null ? undefined : (JSON.parse(t) as unknown); }
  async put(k: SlotId, v: GameSave) { this.ls.setItem(`${DB}:${k}`, JSON.stringify(v)); }
  async del(k: SlotId) { this.ls.removeItem(`${DB}:${k}`); }
}
export class MemRepo implements SaveRepository {
  readonly kind = 'memorija';
  private m = new Map<SlotId, GameSave>();
  async get(k: SlotId) { return this.m.get(k); }
  async put(k: SlotId, v: GameSave) { this.m.set(k, structuredClone(v)); }
  async del(k: SlotId) { this.m.delete(k); }
}
export async function openRepository(): Promise<SaveRepository> {
  try {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const q = indexedDB.open(DB, 1), to = setTimeout(() => rej(new Error('timeout')), 3000);
      q.onupgradeneeded = () => q.result.createObjectStore(STORE);
      q.onsuccess = () => { clearTimeout(to); res(q.result); };
      q.onerror = () => { clearTimeout(to); rej(q.error ?? new Error('IndexedDB')); };
    });
    return new IdbRepo(db);
  } catch { /* fallback ispod */ }
  try { localStorage.setItem(DB + ':t', '1'); localStorage.removeItem(DB + ':t'); return new LsRepo(localStorage); } catch { return new MemRepo(); }
}

/** Jedan pisac: zapisi idu kroz red pa se dva spremanja ne mogu utrkivati. */
export class SaveManager {
  private q: Promise<unknown> = Promise.resolve();
  constructor(readonly repo: SaveRepository) {}
  save(slot: SlotId, state: GameState): Promise<GameSave> {
    const snap = structuredClone(state);
    const run = async () => {
      const prev = await this.repo.get(slot).catch(() => undefined);
      const created = isRec(prev) && typeof prev['createdAt'] === 'string' ? prev['createdAt'] : undefined;
      const s = validateSave(serialize(snap, slot, created));
      await this.repo.put(slot, s);
      return s;
    };
    const r = this.q.then(run, run);
    this.q = r.catch(() => undefined);
    return r;
  }
  async load(slot: SlotId): Promise<GameSave | undefined> { const v = await this.repo.get(slot); return v === undefined ? undefined : validateSave(v); }
  del(slot: SlotId) { return this.repo.del(slot); }
  async summaries(): Promise<(SaveSummary | undefined)[]> {
    return Promise.all(SLOTS.map(async (slot) => {
      try { const s = await this.load(slot); return s ? summarize(slot, s) : undefined; }
      catch (e) { return { slot, place: '', progress: '', money: '', time: '', day: 0, ok: false, updatedAt: '', error: e instanceof Error ? e.message : 'Nečitljivo.' }; }
    }));
  }
}
export function summarize(slot: SlotId, s: GameSave): SaveSummary {
  const p = s.player.position, poi = POIS.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 20);
  const main = Object.values(QUESTS).filter((q) => q.main), n = main.filter((q) => s.quests[q.id]?.status === 'completed').length, cur = main.find((q) => s.quests[q.id]?.status === 'active');
  const m = Math.floor(s.world.timeMinutes);
  return { slot, ok: true, place: poi?.name ?? 'Divljina', progress: s.campaign.campaignCompleted ? 'Kampanja dovršena' : `${n}/9 · ${cur?.title ?? ''}`, money: '$' + (s.player.moneyCents / 100).toFixed(2), day: s.world.dayIndex, time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, updatedAt: s.updatedAt };
}
