import type { Relation } from './content/persona';
import type { Vec3 } from './core/math';

export type EntityId = string;
export type QuestId = string;
export type ItemId = string;
export type RepScale = 'community' | 'law' | 'company';
export type EvidenceId = 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E6';
export type RecordId = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7';
export type ExpansionEndingId = 'fairer' | 'accord' | 'costly' | 'long_road';
export type EndingId = 'zora' | 'zakon' | 'bez_mira' | 'vlastiti_put';
export type HorseType = 'cinder' | 'dustrunner' | 'ironhoof';
export type WeatherKind = 'clear' | 'dusty' | 'overcast' | 'rain';
export type HorseMode = 'idle' | 'follow' | 'stabled';

export interface CampaignFlags {
  evidenceIds: EvidenceId[];
  safeGroup: boolean;
  protectedWitness: boolean;
  lawSupport: boolean;
  confrontationOutcome: 'none' | 'arrest' | 'exposed' | 'revenge';
  partner: 'none' | 'law' | 'public' | 'community';
  finalEvidenceRecipient: 'none' | 'law' | 'public' | 'community';
  campaignCompleted: boolean;
  endingId: EndingId | '';
}
/** Decisions of the Frontier Accord (schema 3). Kept apart from the original campaign, which it never alters. */
export interface ExpansionState {
  evidenceIds: RecordId[];
  inquiry: '' | 'public' | 'quiet'; trade: '' | 'collective' | 'compromise' | 'corroborate'; witness: '' | 'anonymous' | 'public';
  station: '' | 'open' | 'audit'; sharing: '' | 'all' | 'withheld'; review: '' | 'sheriff' | 'civic'; escort: '' | 'law' | 'community' | 'route';
  outcome: '' | 'formalInquiry' | 'publicExposure' | 'negotiatedAccord' | 'incompleteAccountability';
  support: '' | 'markets' | 'records' | 'roads'; archive: '' | 'towns' | 'mercy';
  alliance: boolean; completed: boolean; endingId: ExpansionEndingId | '';
}
export const EXPANSION_START = (): ExpansionState => ({ evidenceIds: [], inquiry: '', trade: '', witness: '', station: '', sharing: '', review: '', escort: '', outcome: '', support: '', archive: '', alliance: false, completed: false, endingId: '' });
export interface PlayerState {
  position: Vec3; lastSafePosition: Vec3; yaw: number; hp: number; stamina: number; moneyCents: number;
  mounted: boolean; activeWeaponId: string; weaponDrawn: boolean;
  inventory: { itemId: ItemId; quantity: number }[];
  weapons: string[];
  weaponStates: Record<string, { currentAmmo: number }>;
  reserveAmmo: number; discoveredPoIs: string[]; coat: string; hat: string; tonicCd: number;
  /** Wellbeing, 0–100, 100 is good (schema 2). */
  nourishment: number; rest: number;
  /** Absolute virtual minute until which the last good meal keeps helping stamina regeneration. */
  mealBonusUntil: number;
  /** Owned weapons on the three quick keys. */
  loadout: string[];
}
export interface QuestProgress {
  id: QuestId; instanceId: string; status: 'locked' | 'available' | 'active' | 'completed';
  stageId: string; objectiveProgress: Record<string, number>; rewardClaimed: boolean; choiceIds: string[];
}
export interface WorldState {
  seed: number; timeMinutes: number; dayIndex: number; weather: WeatherKind; weatherLeft: number;
  flags: Record<string, boolean>; rng: number; playSeconds: number;
}
export interface HorseState { type: HorseType; hp: number; stamina: number; bond: number; x: number; z: number; yaw: number; mode: HorseMode }
export interface HorsesState { active: HorseType; owned: HorseState[] }
export interface LawState {
  wantedLevel: number; bountyCents: number; detection: 'none' | 'seen' | 'search'; pursuitTimer: number;
  lastCrime: { x: number; z: number }; spawnCd: number;
}
export interface EncounterState { status: 'active' | 'cleared'; out: string[]; looted: string[] }
export interface ShopStock { day: number; stock: Record<ItemId, number> }
export interface MiniState { stakeCents: number; seed: number; hand: number[]; foe: number[]; swapped: boolean; phase: 'choose' | 'done'; result: '' | 'win' | 'lose' | 'draw' }
/** A paid room. `until` is an absolute virtual minute (day * 1440 + minutes). */
export interface Stay { room: string; until: number; paidCents: number }
export interface DecisionLog { t: string; text: string }

export interface GameState {
  player: PlayerState; world: WorldState; quests: Record<string, QuestProgress>; trackedQuest: string;
  campaign: CampaignFlags; horses: HorsesState; reputation: Record<RepScale, number>; law: LawState;
  encounters: Record<string, EncounterState>; shops: Record<string, ShopStock>; mini: MiniState | null;
  completedRewardKeys: string[]; decisions: DecisionLog[]; escort: Record<string, 'wait' | 'follow' | 'safe'>;
  waypoint: { x: number; z: number } | null; cooldowns: Record<string, number>; discoveries: string[];
  /** Current paid rooms by inn ID (schema 2). */
  stays: Record<string, Stay>;
  expansion: ExpansionState;
  /** People who have introduced themselves, and town topics already asked about (schema 3). */
  met: string[]; topics: string[];
  /** What people remember of Elias (1.4). Older saves start without it. */
  people: Record<string, Relation>;
}
export interface GameSave extends GameState {
  schemaVersion: number; appVersion: string; slotId: string; createdAt: string; updatedAt: string; checksum: string;
}
export const SCHEMA_VERSION = 4;
export const APP_VERSION = '1.3.0';

export const WELLBEING_START = { nourishment: 85, rest: 85, mealBonusUntil: 0 };

export function newGameState(seed: number): GameState {
  const start = { x: -150, y: 0, z: 158 };
  return {
    player: {
      position: { ...start }, lastSafePosition: { ...start }, yaw: 2.5, hp: 100, stamina: 100, moneyCents: 2500,
      mounted: false, activeWeaponId: 'ember_six', weaponDrawn: false,
      inventory: [{ itemId: 'bandage', quantity: 2 }, { itemId: 'meal', quantity: 1 }],
      weapons: ['ember_six'], weaponStates: { ember_six: { currentAmmo: 6 } }, reserveAmmo: 12, discoveredPoIs: [], coat: 'default', hat: 'default', tonicCd: 0,
      ...WELLBEING_START, loadout: ['ember_six'],
    },
    world: { seed, timeMinutes: 480, dayIndex: 1, weather: 'clear', weatherLeft: 240, flags: {}, rng: seed >>> 0, playSeconds: 0 },
    quests: {}, trackedQuest: 'm01',
    campaign: { evidenceIds: [], safeGroup: false, protectedWitness: false, lawSupport: false, confrontationOutcome: 'none', partner: 'none', finalEvidenceRecipient: 'none', campaignCompleted: false, endingId: '' },
    horses: { active: 'cinder', owned: [{ type: 'cinder', hp: 100, stamina: 100, bond: 20, x: -146, z: 160, yaw: 2.4, mode: 'idle' }] },
    reputation: { community: 0, law: 0, company: 0 },
    law: { wantedLevel: 0, bountyCents: 0, detection: 'none', pursuitTimer: 0, lastCrime: { x: 0, z: 0 }, spawnCd: 0 },
    encounters: {}, shops: {}, mini: null, completedRewardKeys: [], decisions: [], escort: {}, waypoint: null, cooldowns: {}, discoveries: [], stays: {}, expansion: EXPANSION_START(), met: [], topics: [], people: {},
  };
}
