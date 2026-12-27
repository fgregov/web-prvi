import type { Sim } from '../systems/Sim';
import type { Look } from './npcs';

export interface Foe { id: string; name: string; x: number; z: number; hp: number; dmg: number; range: number; look: Look; parley?: string; yaw?: number }
export interface EncounterDef { id: string; name: string; x: number; z: number; sight: number; if: (g: Sim) => boolean; foes: Foe[]; law?: 'company' | 'outlaw'; onClear?: (g: Sim) => void }
const thug = (c: number, hat = 0x2a2622, sk = 0xc98f68): Look => ({ skin: sk, coat: c, pants: 0x2e2a26, hat, hair: 0x2a1c12, beard: true });

/** Fiksne, unaprijed definirane skupine. Nagrade ne ovise o broju udaraca. */
export const ENCOUNTERS: Record<string, EncounterDef> = Object.fromEntries(([
  { id: 'm02_guard', name: 'Skladišni nadzornici', x: 358, z: -440, sight: 15, law: 'company', if: (g: Sim) => g.stage('m02', 's2') && g.flag('m02_b') && !g.has('E1'),
    foes: [{ id: 'm02_g1', name: 'Nadzornik skladišta', x: 361, z: -446, hp: 60, dmg: 6, range: 22, look: thug(0x4d5558), parley: 'guard_shed', yaw: 1.5 }] },
  { id: 'm05_smugglers', name: 'Krijumčari', x: 520, z: 312, sight: 34, law: 'outlaw', if: (g: Sim) => g.active('m05') && !g.flag('jonah_distract') && !g.has('E3'),
    foes: [{ id: 'sm1', name: 'Krijumčar', x: 514, z: 306, hp: 60, dmg: 7, range: 24, look: thug(0x7a4a3a) }, { id: 'sm2', name: 'Krijumčar', x: 527, z: 311, hp: 60, dmg: 7, range: 24, look: thug(0x5a5a3a, 0x6a5238, 0xe0b08c) }, { id: 'sm3', name: 'Vođa krijumčara', x: 509, z: 313, hp: 80, dmg: 8, range: 28, look: thug(0x3a3a4a, 0x1a1816, 0x8a5a3c) }] },
  { id: 'm07_law', name: 'Stražari lojalni Rusku', x: 612, z: -84, sight: 38, law: 'company', if: (g: Sim) => (g.stage('m07', 's3') || g.stage('m07', 's4')) && g.s.campaign.lawSupport,
    foes: [{ id: 'gl1', name: 'Stražar', x: 622, z: -84, hp: 50, dmg: 6, range: 24, look: thug(0x3f4548) }, { id: 'gl2', name: 'Stražar', x: 604, z: -76, hp: 50, dmg: 6, range: 24, look: thug(0x3f4548, 0x1a1816, 0xe0b08c) }] },
  { id: 'm07_night', name: 'Stražari Gray Lanterna', x: 612, z: -84, sight: 32, law: 'company', if: (g: Sim) => (g.stage('m07', 's3') || g.stage('m07', 's4')) && !g.s.campaign.lawSupport,
    foes: [{ id: 'gn1', name: 'Stražar', x: 634, z: -92, hp: 55, dmg: 6, range: 24, look: thug(0x3f4548) }, { id: 'gn2', name: 'Stražar', x: 598, z: -70, hp: 55, dmg: 6, range: 24, look: thug(0x3f4548, 0x1a1816, 0x8a5a3c) }, { id: 'gn3', name: 'Stražar', x: 622, z: -66, hp: 60, dmg: 7, range: 26, look: thug(0x33383a, 0x1a1816, 0xe0b08c) }] },
  { id: 'm08_fight', name: 'Vane i Rusk', x: 630, z: -84, sight: 60, law: 'company', if: (g: Sim) => g.stage('m08', 's2') && g.flag('silas_fight'), onClear: (g: Sim) => g.resolveConfrontation('revenge'),
    foes: [{ id: 'f_silas', name: 'Silas Vane', x: 630, z: -84, hp: 110, dmg: 9, range: 28, look: { skin: 0xf0c8a4, coat: 0x25252c, pants: 0x1c1c20, hat: 0x151518, hair: 0x8a8a88, beard: true } }, { id: 'f_abel', name: 'Abel Rusk', x: 634, z: -88, hp: 90, dmg: 8, range: 26, look: thug(0x3a3430) }, { id: 'f_g', name: 'Tjelohranitelj', x: 638, z: -82, hp: 60, dmg: 6, range: 24, look: thug(0x3f4548) }] },
  { id: 'bounty_crane', name: 'Craneov kamp', x: 474, z: 344, sight: 30, law: 'outlaw', if: (g: Sim) => g.stage('b1', 's1'),
    foes: [{ id: 'crane', name: 'Dusty Crane', x: 474, z: 344, hp: 90, dmg: 8, range: 26, look: thug(0x8a6a3a, 0x9a7a4a, 0xe0b08c), parley: 'crane' }, { id: 'crane2', name: 'Craneov ortak', x: 480, z: 348, hp: 50, dmg: 6, range: 22, look: thug(0x5a4a3a) }] },
  { id: 'bounty_mabel', name: 'Mabelin kamp', x: 118, z: -612, sight: 26, law: 'outlaw', if: (g: Sim) => g.stage('b2', 's1'),
    foes: [{ id: 'mabel', name: 'Mabel Quick', x: 118, z: -612, hp: 80, dmg: 7, range: 28, look: { skin: 0xe0b08c, coat: 0x6a3a5a, pants: 0x2e2430, hat: 0x3a2430, hair: 0xb05a2a }, parley: 'mabel' }] },
] as EncounterDef[]).map((e) => [e.id, e]));
