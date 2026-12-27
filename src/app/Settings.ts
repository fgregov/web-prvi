export type Action = 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'dodge' | 'interact' | 'mount' | 'call' | 'aim' | 'reload' | 'slot1' | 'slot2' | 'slot3' | 'inventory' | 'map' | 'journal' | 'holster' | 'bandage' | 'meal' | 'tonic' | 'surrender';
export const ACTIONS: { id: Action; label: string; key: string }[] = [
  { id: 'forward', label: 'Naprijed', key: 'KeyW' }, { id: 'back', label: 'Natrag', key: 'KeyS' }, { id: 'left', label: 'Lijevo', key: 'KeyA' }, { id: 'right', label: 'Desno', key: 'KeyD' },
  { id: 'sprint', label: 'Trk / galop', key: 'ShiftLeft' }, { id: 'dodge', label: 'Izbjegavanje', key: 'Space' }, { id: 'interact', label: 'Interakcija', key: 'KeyE' },
  { id: 'mount', label: 'Uzjaši / sjaši', key: 'KeyF' }, { id: 'call', label: 'Pozovi konja', key: 'KeyH' }, { id: 'aim', label: 'Nišanjenje', key: 'KeyQ' }, { id: 'reload', label: 'Punjenje', key: 'KeyR' },
  { id: 'holster', label: 'Izvuci / spremi oružje', key: 'KeyK' }, { id: 'slot1', label: 'Oružje 1', key: 'Digit1' }, { id: 'slot2', label: 'Oružje 2', key: 'Digit2' }, { id: 'slot3', label: 'Oružje 3', key: 'Digit3' },
  { id: 'bandage', label: 'Upotrijebi zavoj', key: 'KeyZ' }, { id: 'meal', label: 'Pojedi obrok', key: 'Digit4' }, { id: 'tonic', label: 'Popij tonik', key: 'Digit5' }, { id: 'surrender', label: 'Predaj se', key: 'KeyG' },
  { id: 'inventory', label: 'Inventar (i Tab)', key: 'KeyI' }, { id: 'map', label: 'Karta', key: 'KeyM' }, { id: 'journal', label: 'Dnevnik', key: 'KeyJ' },
];
export interface Settings {
  quality: 'low' | 'medium' | 'high'; master: number; effects: number; ambient: number; mute: boolean;
  sens: number; invertY: boolean; aimToggle: boolean; pointerLock: boolean; captions: boolean; textSize: 'm' | 'l' | 'xl';
  reduceFx: boolean; tutorial: boolean; keys: Record<Action, string>;
}
const KEY = 'prah-i-prisega:postavke';
export const defaultKeys = () => Object.fromEntries(ACTIONS.map((a) => [a.id, a.key])) as Record<Action, string>;
export function defaults(): Settings {
  const mm = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
  return { quality: mm('(pointer: coarse)') ? 'low' : 'medium', master: 0.8, effects: 0.8, ambient: 0.6, mute: false, sens: 1, invertY: false, aimToggle: false, pointerLock: true, captions: true, textSize: 'm', reduceFx: mm('(prefers-reduced-motion: reduce)'), tutorial: true, keys: defaultKeys() };
}
/** Neispravna ili djelomična vrijednost iz pohrane nikad ne ruši igru. */
export function sanitize(raw: unknown): Settings {
  const d = defaults();
  if (typeof raw !== 'object' || raw === null) return d;
  const r = raw as Record<string, unknown>;
  const n = (k: 'master' | 'effects' | 'ambient' | 'sens', lo: number, hi: number) => { const v = r[k]; if (typeof v === 'number' && Number.isFinite(v)) d[k] = Math.min(hi, Math.max(lo, v)); };
  n('master', 0, 1); n('effects', 0, 1); n('ambient', 0, 1); n('sens', 0.2, 3);
  for (const k of ['mute', 'invertY', 'aimToggle', 'pointerLock', 'captions', 'reduceFx', 'tutorial'] as const) if (typeof r[k] === 'boolean') d[k] = r[k];
  if (r['quality'] === 'low' || r['quality'] === 'medium' || r['quality'] === 'high') d.quality = r['quality'];
  if (r['textSize'] === 'm' || r['textSize'] === 'l' || r['textSize'] === 'xl') d.textSize = r['textSize'];
  if (typeof r['keys'] === 'object' && r['keys']) for (const a of ACTIONS) { const v = (r['keys'] as Record<string, unknown>)[a.id]; if (typeof v === 'string' && v.length < 24) d.keys[a.id] = v; }
  return d;
}
export function loadSettings(): Settings { try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return defaults(); } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privatni način rada: postavke vrijede do zatvaranja */ } }
/** Dodjela tipke; ako je zauzeta, dvije radnje zamijene tipke. */
export function rebind(s: Settings, a: Action, code: string) { const o = ACTIONS.find((x) => x.id !== a && s.keys[x.id] === code); if (o) s.keys[o.id] = s.keys[a]; s.keys[a] = code; }
const NAMES: Record<string, string> = { ShiftLeft: 'Shift', ShiftRight: 'D. Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Space: 'Razmaknica', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\' };
export const keyName = (c: string) => NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
