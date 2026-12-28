import { INNS } from '../content/inns';
import { ITEMS, SHOPS, SLOT_LIMIT, WEAPONS } from '../content/items';
import { LEGACY_TEXT } from '../content/legacy';
import { MAIN_ORDER, QUESTS } from '../content/quests';
import { EXPANSION_ORDER } from '../content/frontier';
import { hashStr } from '../core/rng';
import { APP_VERSION, EXPANSION_START, SCHEMA_VERSION, WELLBEING_START, type GameSave, type GameState } from '../state';
import { desktop, type DesktopBridge } from '../core/platform';
import { POIS, WORLD } from '../world/worldDefinition';

export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'] as const;
export type SlotId = (typeof SLOTS)[number];
/** `slot:v1`, `slot:v2` and `slot:v3` keep the untouched pre-migration record of a slot. */
export type SaveKey = SlotId | `${SlotId}:v1` | `${SlotId}:v2` | `${SlotId}:v3`;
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
  const { schemaVersion: _a, appVersion: _b, slotId: _c, createdAt: _d, updatedAt: _e, checksum: _f, ...st } = structuredClone(s); st.people ??= {}; // unknown before 1.4; added here so that a loaded file still matches its checksum
  return st;
}

type Rec = Record<string, unknown>;
const fail = (m: string): never => { throw new SaveError(m); };
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const rec = (v: unknown, p: string): Rec => (isRec(v) ? v : fail(`Invalid section in the save: ${p}.`));
const num = (o: Rec, k: string, lo: number, hi: number, int = false) => { const v = o[k]; if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) fail(`Invalid value: ${k}.`); };
const str = (o: Rec, k: string, max = 80) => { const v = o[k]; if (typeof v !== 'string' || v.length > max) fail(`Invalid text: ${k}.`); };
const bool = (o: Rec, k: string) => { if (typeof o[k] !== 'boolean') fail(`Invalid flag: ${k}.`); };
const one = (o: Rec, k: string, vals: readonly unknown[]) => { if (!vals.includes(o[k])) fail(`Unknown value: ${k}.`); };
const arr = (v: unknown, k: string, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : fail(`Invalid list: ${k}.`));
const strs = (v: unknown, k: string, max: number, known?: readonly string[]) => { const a = arr(v, k, max); if (a.some((x) => typeof x !== 'string' || x.length > 120 || (known && !known.includes(x)))) fail(`Unknown entry: ${k}.`); if (new Set(a).size !== a.length) fail(`Duplicate entry: ${k}.`); };
const vec = (v: unknown, k: string) => { const o = rec(v, k); for (const a of ['x', 'z']) num(o, a, -WORLD.half, WORLD.half); num(o, 'y', -50, 300); };
const map = (v: unknown, k: string, max: number, f: (x: unknown, key: string) => void) => { const o = rec(v, k), e = Object.entries(o); if (e.length > max) fail(`Oversized record: ${k}.`); for (const [key, x] of e) { if (key === '__proto__' || key.length > 80) fail(`Invalid key: ${k}.`); f(x, key); } };

/** Schema 1 (version 1.0) -> 2 (version 1.1): adds wellbeing, loadout and lodging, and translates stored decision texts. */
function v1to2(r: Rec): Rec {
  // The old record must be intact and valid by its own rules before anything is derived from it.
  if (checksum(r as unknown as GameSave) !== r['checksum']) fail('The integrity check failed. The file is damaged or has been altered.');
  validateCore(r);
  const n = structuredClone(r), p = n['player'] as Rec;
  const tr = (t: string) => LEGACY_TEXT[t] ?? t;
  Object.assign(p, WELLBEING_START, { loadout: (p['weapons'] as string[]).slice(0, 3) });
  const act = p['activeWeaponId'] as string, lo = p['loadout'] as string[];
  if (!lo.includes(act)) lo[lo.length - 1] = act;
  n['stays'] = {};
  for (const q of Object.values(n['quests'] as Record<string, { choiceIds: string[] }>)) q.choiceIds = q.choiceIds.map(tr);
  for (const d of n['decisions'] as { t: string; text: string }[]) { d.t = d.t.replace(/^Dan /, 'Day '); d.text = tr(d.text); }
  n['schemaVersion'] = 2;
  n['checksum'] = checksum(n as unknown as GameSave);
  return n;
}
/** Schema 2 (version 1.1) -> 3 (version 1.2): adds the regional story with neutral defaults. Nothing old is reinterpreted. */
function v2to3(r: Rec): Rec {
  if (checksum(r as unknown as GameSave) !== r['checksum']) fail('The integrity check failed. The file is damaged or has been altered.');
  validateCore(r); validateV2(r);
  const n = structuredClone(r);
  n['expansion'] = EXPANSION_START(); n['met'] = []; n['topics'] = [];
  n['schemaVersion'] = 3;
  n['checksum'] = checksum(n as unknown as GameSave);
  return n;
}
/**
 * Schema 3 (version 1.2) -> 4 (version 1.3): the map is larger and holds new places, stories and lodges. Every old value keeps
 * its meaning and its coordinates; the new number only stops an older game from opening a save that names places it lacks.
 */
function v3to4(r: Rec): Rec {
  if (checksum(r as unknown as GameSave) !== r['checksum']) fail('The integrity check failed. The file is damaged or has been altered.');
  validateCore(r); validateV2(r);
  const n = structuredClone(r); n['schemaVersion'] = 4; n['checksum'] = checksum(n as unknown as GameSave);
  return n;
}
/** Brings an older record up to the current schema. Never modifies its argument. */
export function migrateSave(raw: unknown): Rec {
  let r = rec(raw, 'root');
  const v = r['schemaVersion'];
  if (typeof v !== 'number' || !Number.isInteger(v)) fail('The file has no version marker.');
  if ((v as number) > SCHEMA_VERSION) fail(`This save is from a newer version (schema ${v}). Please update the game.`);
  if ((v as number) < 1) fail('Unsupported old version.');
  if (v === 1) r = v1to2(r);
  if (r['schemaVersion'] === 2) r = v2to3(r);
  if (r['schemaVersion'] === 3) r = v3to4(r);
  return r;
}
export function validateSave(raw: unknown): GameSave {
  const r = migrateSave(raw);
  validateCore(r); validateV2(r);
  const x = rec(r['expansion'], 'expansion');
  strs(x['evidenceIds'], 'expansion evidence', 7, ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']);
  one(x, 'inquiry', ['', 'public', 'quiet']); one(x, 'trade', ['', 'collective', 'compromise', 'corroborate']); one(x, 'witness', ['', 'anonymous', 'public']); one(x, 'station', ['', 'open', 'audit']); one(x, 'sharing', ['', 'all', 'withheld']); one(x, 'review', ['', 'sheriff', 'civic']); one(x, 'escort', ['', 'law', 'community', 'route']);
  one(x, 'outcome', ['', 'formalInquiry', 'publicExposure', 'negotiatedAccord', 'incompleteAccountability']); one(x, 'support', ['', 'markets', 'records', 'roads']); one(x, 'archive', ['', 'towns', 'mercy']); one(x, 'endingId', ['', 'fairer', 'accord', 'costly', 'long_road']);
  bool(x, 'alliance'); bool(x, 'completed'); if (x['completed'] !== (x['endingId'] !== '')) fail('Invalid expansion record.');
  strs(r['met'], 'met', 600); strs(r['topics'], 'topics', 100);
  // Added in 1.4 without a new schema: a save that has never heard of it stays valid and simply has no memories yet
  if (r['people'] !== undefined) map(r['people'], 'people', 900, (x, k) => { if (k.length > 60) fail('Invalid value: people.'); const o = rec(x, k); num(o, 'r', -100, 100, true); num(o, 'day', -1, 1e6, true); num(o, 'n', 0, 1e5, true); num(o, 'ill', 0, 1e5, true); });
  const s = r as unknown as GameSave;
  if (checksum(s) !== s.checksum) fail('The integrity check failed. The file is damaged or has been altered.');
  return structuredClone(s);
}
/** Rules added with schema 2. */
function validateV2(r: Rec): void {
  const p = r['player'] as Rec, weapons = p['weapons'] as string[];
  num(p, 'nourishment', 0, 100); num(p, 'rest', 0, 100); num(p, 'mealBonusUntil', 0, 2e9);
  strs(p['loadout'], 'loadout', 3, weapons);
  if (!(p['loadout'] as string[]).includes(p['activeWeaponId'] as string)) fail('Invalid value: loadout.');
  map(r['stays'], 'stays', 20, (x, k) => { const d = INNS[k]; if (!d) fail('Unknown inn.'); const o = rec(x, k); one(o, 'room', d!.rooms.map((q) => q.id)); num(o, 'until', 0, 2e9); num(o, 'paidCents', 0, 1e5, true); });
}
/** Rules shared by every schema version. */
function validateCore(r: Rec): void {
  for (const k of ['appVersion', 'slotId', 'createdAt', 'updatedAt', 'checksum']) str(r, k);
  const p = rec(r['player'], 'player');
  vec(p['position'], 'position'); vec(p['lastSafePosition'], 'lastSafePosition');
  num(p, 'yaw', -100, 100); num(p, 'hp', 0, 100); num(p, 'stamina', 0, 100); num(p, 'moneyCents', 0, 1e8, true); num(p, 'reserveAmmo', 0, 120, true); num(p, 'tonicCd', 0, 60);
  bool(p, 'mounted'); bool(p, 'weaponDrawn'); one(p, 'coat', ['default', 'teal', 'dark']); one(p, 'hat', ['default', 'light']);
  const W = Object.keys(WEAPONS);
  strs(p['weapons'], 'weapons', 8, W); one(p, 'activeWeaponId', p['weapons'] as string[]);
  map(p['weaponStates'], 'weaponStates', 8, (x, k) => { if (!WEAPONS[k]) fail('Unknown weapon.'); num(rec(x, k), 'currentAmmo', 0, WEAPONS[k]!.cap, true); });
  for (const w of p['weapons'] as string[]) rec((p['weaponStates'] as Rec)[w], 'weaponStates');
  for (const x of arr(p['inventory'], 'inventory', SLOT_LIMIT)) { const i = rec(x, 'inventory'), d = ITEMS[String(i['itemId'])]; if (!d) fail('Unknown item in the inventory.'); num(i, 'quantity', 1, d!.stack, true); }
  strs(p['discoveredPoIs'], 'discoveredPoIs', 200, POIS.map((q) => q.id));
  const w = rec(r['world'], 'world');
  num(w, 'seed', 0, 2 ** 32, true); num(w, 'timeMinutes', 0, 1440); num(w, 'dayIndex', 0, 1e6, true); num(w, 'weatherLeft', -1e4, 1e4); num(w, 'rng', 0, 2 ** 32, true); num(w, 'playSeconds', 0, 1e9);
  one(w, 'weather', ['clear', 'dusty', 'overcast', 'rain']);
  map(w['flags'], 'flags', 500, (x) => { if (typeof x !== 'boolean') fail('Invalid world flag.'); });
  map(r['quests'], 'quests', 80, (x, k) => {
    const q = rec(x, k), d = QUESTS[k];
    if (!d) fail('Unknown quest: ' + k);
    one(q, 'id', [k]); str(q, 'instanceId'); one(q, 'status', ['locked', 'available', 'active', 'completed']); str(q, 'stageId'); bool(q, 'rewardClaimed');
    if (q['status'] === 'active' && !d!.stages.some((s) => s.id === q['stageId'])) fail('Unknown quest stage: ' + k);
    map(q['objectiveProgress'], 'objectiveProgress', 20, (n) => { if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 99) fail('Invalid progress.'); });
    for (const c of arr(q['choiceIds'], 'choiceIds', 40)) if (typeof c !== 'string' || c.length > 200) fail('Invalid choice.');
  });
  str(r, 'trackedQuest');
  const c = rec(r['campaign'], 'campaign');
  strs(c['evidenceIds'], 'evidenceIds', 6, ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']);
  for (const k of ['safeGroup', 'protectedWitness', 'lawSupport', 'campaignCompleted']) bool(c, k);
  one(c, 'confrontationOutcome', ['none', 'arrest', 'exposed', 'revenge']); one(c, 'partner', ['none', 'law', 'public', 'community']); one(c, 'finalEvidenceRecipient', ['none', 'law', 'public', 'community']); one(c, 'endingId', ['', 'zora', 'zakon', 'bez_mira', 'vlastiti_put']);
  const h = rec(r['horses'], 'horses'), owned = arr(h['owned'], 'owned', 3).map((x) => rec(x, 'horse'));
  for (const o of owned) { one(o, 'type', ['cinder', 'dustrunner', 'ironhoof']); num(o, 'hp', 0, 100); num(o, 'stamina', 0, 135); num(o, 'bond', 0, 100); num(o, 'x', -WORLD.half, WORLD.half); num(o, 'z', -WORLD.half, WORLD.half); num(o, 'yaw', -100, 100); one(o, 'mode', ['idle', 'follow', 'stabled']); }
  if (new Set(owned.map((o) => o['type'])).size !== owned.length || !owned.some((o) => o['type'] === h['active'])) fail('Invalid horse record.');
  const rp = rec(r['reputation'], 'reputation'); for (const k of ['community', 'law', 'company']) num(rp, k, -100, 100);
  const l = rec(r['law'], 'law'); num(l, 'wantedLevel', 0, 3, true); num(l, 'bountyCents', 0, 1e8, true); one(l, 'detection', ['none', 'seen', 'search']); num(l, 'pursuitTimer', 0, 1e4); num(l, 'spawnCd', -1e6, 1e4);
  const lc = rec(l['lastCrime'], 'lastCrime'); num(lc, 'x', -WORLD.half, WORLD.half); num(lc, 'z', -WORLD.half, WORLD.half);
  map(r['encounters'], 'encounters', 4000, (x, k) => { const e = rec(x, k); one(e, 'status', ['active', 'cleared']); strs(e['out'], 'out', 20); strs(e['looted'], 'looted', 4000); });
  map(r['shops'], 'shops', 40, (x, k) => { if (!SHOPS[k]) fail('Unknown shop.'); const o = rec(x, k); num(o, 'day', 0, 1e6, true); map(o['stock'], 'stock', 30, (n) => { if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 999) fail('Invalid stock.'); }); });
  if (r['mini'] !== null) { const m = rec(r['mini'], 'mini'); num(m, 'stakeCents', 0, 200, true); num(m, 'seed', 0, 2 ** 32, true); bool(m, 'swapped'); one(m, 'phase', ['choose', 'done']); one(m, 'result', ['', 'win', 'lose', 'draw']); for (const k of ['hand', 'foe']) { const a = arr(m[k], k, 3); if (a.length !== 3 || a.some((n) => typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 9)) fail('Invalid cards.'); } }
  strs(r['completedRewardKeys'], 'completedRewardKeys', 5000); strs(r['discoveries'], 'discoveries', 300);
  for (const x of arr(r['decisions'], 'decisions', 500)) { const o = rec(x, 'decision'); str(o, 't', 40); str(o, 'text', 300); }
  map(r['escort'], 'escort', 20, (x) => { if (!['wait', 'follow', 'safe'].includes(x as string)) fail('Invalid escort.'); });
  if (r['waypoint'] !== null) { const o = rec(r['waypoint'], 'waypoint'); num(o, 'x', -WORLD.half, WORLD.half); num(o, 'z', -WORLD.half, WORLD.half); }
  map(r['cooldowns'], 'cooldowns', 2000, (x) => { if (typeof x !== 'number' || !Number.isFinite(x)) fail('Invalid cooldown.'); });
}
export function parseSave(text: string): GameSave {
  if (text.length > 1_000_000) fail('The file is too large (1 MB at most).');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { fail('The file is not valid JSON.'); }
  return validateSave(raw);
}
export interface SaveSummary { slot: SlotId; place: string; progress: string; money: string; time: string; day: number; ok: boolean; error?: string; updatedAt: string }

/** Sučelje koje bi buduća sinkronizacija mogla zamijeniti; sada je isključivo lokalno. */
export interface SaveRepository { readonly kind: string; get(slot: SaveKey): Promise<unknown>; put(slot: SaveKey, s: GameSave): Promise<void>; del(slot: SaveKey): Promise<void> }

const DB = 'prah-i-prisega', STORE = 'saves';
class IdbRepo implements SaveRepository {
  readonly kind = 'IndexedDB';
  constructor(private db: IDBDatabase) {}
  private tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((res, rej) => { const t = this.db.transaction(STORE, mode), q = f(t.objectStore(STORE)); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error ?? new Error('IndexedDB')); t.onabort = () => rej(t.error ?? new Error('IndexedDB interrupted')); });
  }
  get(k: SaveKey) { return this.tx('readonly', (s) => s.get(k)); }
  async put(k: SaveKey, v: GameSave) { await this.tx('readwrite', (s) => s.put(v, k)); }
  async del(k: SaveKey) { await this.tx('readwrite', (s) => s.delete(k)); }
}
class LsRepo implements SaveRepository {
  readonly kind = 'localStorage';
  constructor(private ls: Storage) {}
  async get(k: SaveKey) { const t = this.ls.getItem(`${DB}:${k}`); return t === null ? undefined : (JSON.parse(t) as unknown); }
  async put(k: SaveKey, v: GameSave) { this.ls.setItem(`${DB}:${k}`, JSON.stringify(v)); }
  async del(k: SaveKey) { this.ls.removeItem(`${DB}:${k}`); }
}
export class MemRepo implements SaveRepository {
  readonly kind = 'memory';
  private m = new Map<SaveKey, GameSave>();
  async get(k: SaveKey) { return this.m.get(k); }
  async put(k: SaveKey, v: GameSave) { this.m.set(k, structuredClone(v)); }
  async del(k: SaveKey) { this.m.delete(k); }
}
/** Windows version: one checked file per slot in the user's own data folder, written by the desktop shell. */
export class DesktopRepo implements SaveRepository {
  readonly kind = 'files';
  constructor(private d: Pick<DesktopBridge, 'getSave' | 'putSave' | 'deleteSave'>) {}
  async get(k: SaveKey) { const t = await this.d.getSave(k); return t === null ? undefined : (JSON.parse(t) as unknown); }
  async put(k: SaveKey, v: GameSave) { await this.d.putSave(k, JSON.stringify(v)); }
  async del(k: SaveKey) { await this.d.deleteSave(k); }
}
export async function openRepository(): Promise<SaveRepository> {
  const d = desktop(); if (d) return new DesktopRepo(d);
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
      // First write over an older record: keep the original beside it.
      if (isRec(prev) && [1, 2, 3].includes(prev['schemaVersion'] as number)) await this.repo.put(`${slot}:v${prev['schemaVersion'] as 1 | 2 | 3}`, prev as unknown as GameSave);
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
      catch (e) { return { slot, place: '', progress: '', money: '', time: '', day: 0, ok: false, updatedAt: '', error: e instanceof Error ? e.message : 'Unreadable.' }; }
    }));
  }
}
export function summarize(slot: SlotId, s: GameSave): SaveSummary {
  const p = s.player.position, poi = POIS.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 20);
  const part = s.campaign.campaignCompleted ? EXPANSION_ORDER : MAIN_ORDER, n = part.filter((q) => s.quests[q]?.status === 'completed').length, cur = part.find((q) => s.quests[q]?.status === 'active');
  const progress = s.expansion.completed ? 'Frontier Accord complete' : s.campaign.campaignCompleted ? (s.quests['m10']?.status === 'active' || n ? `Accord ${n}/10 · ${QUESTS[cur ?? '']?.title ?? 'Free roam'}` : 'Campaign complete') : `${n}/9 · ${QUESTS[cur ?? '']?.title ?? ''}`;
  const m = Math.floor(s.world.timeMinutes);
  return { slot, ok: true, place: poi?.name ?? 'Wilderness', progress, money: '$' + (s.player.moneyCents / 100).toFixed(2), day: s.world.dayIndex, time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, updatedAt: s.updatedAt };
}
