import type { Foe } from '../content/encounters';
import type { Look, NpcDef } from '../content/npcs';
import type { Act } from '../content/stations';
import type { Path } from '../world/nav';

export type AiState = 'idle' | 'wander' | 'travel' | 'alert' | 'flee' | 'combat' | 'search' | 'cover' | 'surrender' | 'defeated' | 'escort' | 'safe' | 'follow' | 'graze';
export interface Actor {
  id: string; kind: 'human' | 'horse' | 'deer' | 'rabbit' | 'cow' | 'hen' | 'sheep'; name: string; faction: 'civil' | 'law' | 'company' | 'outlaw' | 'animal';
  def?: NpcDef; foe?: Foe; look?: Look; enc?: string; node?: string; dyn?: string;
  x: number; z: number; yaw: number; px: number; pz: number; pyaw: number;
  hp: number; maxHp: number; st: AiState; hostile: boolean; hidden: boolean;
  path: Path; pi: number; speed: number; moving: number; t: number; acc: number; think: number;
  shootCd: number; aimT: number; seeT: number; lostT: number; seen: [number, number]; coverCd: number; hurtT: number;
  stuckT: number; tries: number; downT: number; home: [number, number, number]; looted: boolean; poi: string; range: number; dmg: number; moveT: number;
  /** Daily life (1.1). */
  folk?: boolean; act?: Act; carry?: boolean; station?: string; goal?: 'station' | 'stroll' | 'home'; block?: number; leg?: number; legT?: number; /** Movement of the moment at a card table: which gesture, and how far it is, 0…1. */ beat?: { k: 'deal' | 'play' | 'show' | 'take'; t: number }; face?: number | undefined; barkT?: number;
  pen?: number; ride?: 'horse' | 'cart'; /** Until when somebody who refused to talk keeps looking away. */ snub?: number;
}
export interface Intent { mx: number; mz: number; sprint: boolean; aim: boolean; aimYaw: number; walk?: boolean }
export const NO_INTENT: Intent = { mx: 0, mz: 0, sprint: false, aim: false, aimYaw: 0 };
export type ToastKind = 'info' | 'money' | 'rep' | 'quest' | 'warn';
export interface SimEvents {
  toast: { text: string; kind: ToastKind };
  ui: { kind: 'shop' | 'stable' | 'cards' | 'lodging' | 'meals'; arg: string };
  dialogue: { open: boolean };
  /** Last words of the other person, spoken while Elias turns to go. */
  parting: { id: string; name: string; text: string };
  shot: { from: [number, number, number]; to: [number, number, number]; hit: 'none' | 'wall' | 'actor'; by: string; long: boolean };
  hit: { id: string };
  sfx: { id: string; x?: number; z?: number };
  downed: Record<string, never>;
  ending: { id: string };
  fade: { text: string };
  safe: { reason: string };
  quest: { id: string };
  bark: { id: string; name: string; text: string };
  hurt: { amount: number };
}
