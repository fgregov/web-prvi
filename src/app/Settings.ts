export type Action = 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'dodge' | 'interact' | 'mount' | 'call' | 'aim' | 'reload' | 'slot1' | 'slot2' | 'slot3' | 'inventory' | 'map' | 'journal' | 'holster' | 'bandage' | 'meal' | 'tonic' | 'surrender';
export const ACTIONS: { id: Action; label: string; key: string }[] = [
  { id: 'forward', label: 'Forward', key: 'KeyW' }, { id: 'back', label: 'Back', key: 'KeyS' }, { id: 'left', label: 'Left', key: 'KeyA' }, { id: 'right', label: 'Right', key: 'KeyD' },
  { id: 'sprint', label: 'Run / gallop', key: 'ShiftLeft' }, { id: 'dodge', label: 'Dodge', key: 'Space' }, { id: 'interact', label: 'Interact', key: 'KeyE' },
  { id: 'mount', label: 'Mount / Dismount', key: 'KeyF' }, { id: 'call', label: 'Call Horse', key: 'KeyH' }, { id: 'aim', label: 'Aim', key: 'KeyQ' }, { id: 'reload', label: 'Reload', key: 'KeyR' },
  { id: 'holster', label: 'Draw / holster weapon', key: 'KeyK' }, { id: 'slot1', label: 'Weapon 1', key: 'Digit1' }, { id: 'slot2', label: 'Weapon 2', key: 'Digit2' }, { id: 'slot3', label: 'Weapon 3', key: 'Digit3' },
  { id: 'bandage', label: 'Use bandage', key: 'KeyZ' }, { id: 'meal', label: 'Eat trail ration', key: 'Digit4' }, { id: 'tonic', label: 'Drink tonic', key: 'Digit5' }, { id: 'surrender', label: 'Surrender', key: 'KeyG' },
  { id: 'inventory', label: 'Inventory (also Tab)', key: 'KeyI' }, { id: 'map', label: 'World Map', key: 'KeyM' }, { id: 'journal', label: 'Journal', key: 'KeyJ' },
];
export const LEVELS = ['low', 'medium', 'high', 'ultra', 'cinematic'] as const;
export type Level = (typeof LEVELS)[number];
/** Single parts of the picture that can be set apart from the overall quality. `preset` follows it. */
export const TUNES = { texture: 'Textures', shadow: 'Shadows', vegetation: 'Vegetation', distance: 'Draw distance', reflection: 'Reflections', volumetric: 'Clouds, haze and light shafts', character: 'Characters', occlusion: 'Ambient occlusion and bounced light', water: 'Water' } as const;
/** Heights the picture can be rendered at. */
export const LINES = [0, 2160, 1440, 1080, 900, 720] as const;
export type Tune = keyof typeof TUNES;
export interface Graphics { parts: Partial<Record<Tune, Level>>; aa: 'preset' | 'off' | 'fxaa' | 'msaa' | 'taa'; /** Render resolution against that of the screen. */ scale: number; motionBlur: 'preset' | 'on' | 'off'; depthOfField: 'preset' | 'on' | 'off' }
export const plainGraphics = (): Graphics => ({ parts: {}, aa: 'preset', scale: 1, motionBlur: 'preset', depthOfField: 'preset' });
export interface Settings {
  quality: Level; graphics: Graphics; master: number; effects: number; horse: number; ambient: number; dialogue: number; /** Remarks of passers-by, and the piano. */ ambientVoice: number; music: number; mute: boolean;
  reducedMotion: boolean; /** Metres between the lens and the shoulder it follows. */ camDist: number; /** Vertical field of view in degrees, on foot. */ fov: number; shake: number; barks: boolean;
  sens: number; invertY: boolean; aimToggle: boolean; pointerLock: boolean; captions: boolean; /** Text of what is said. Lines without a recording are always shown. */ subtitles: boolean; subBack: boolean; subSize: 'm' | 'l' | 'xl'; autoAdvance: boolean; textSize: 'm' | 'l' | 'xl';
  /** Interface (1.6). `objective`: always in view, or only for a while after something has changed. */
  hudScale: number; hudOpacity: number; miniSize: number; miniRotate: boolean; showClock: boolean; showMoney: boolean; ammoDynamic: boolean; objective: 'auto' | 'always';
  /** Lines the picture is rendered at; 0 is what the screen has. */ lines: number; intro: boolean;
  reduceFx: boolean; tutorial: boolean; keys: Record<Action, string>;
}
const KEY = 'prah-i-prisega:postavke';
export const defaultKeys = () => Object.fromEntries(ACTIONS.map((a) => [a.id, a.key])) as Record<Action, string>;
export function defaults(): Settings {
  const mm = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
  return { quality: mm('(pointer: coarse)') ? 'low' : 'medium', graphics: plainGraphics(), master: 0.8, effects: 0.8, horse: 0.8, ambient: 0.6, dialogue: 0.9, ambientVoice: 0.7, music: 0.7, subtitles: true, subBack: true, subSize: 'm', autoAdvance: false, reducedMotion: mm('(prefers-reduced-motion: reduce)'), camDist: 2.7, fov: 55, hudScale: 1, hudOpacity: 1, miniSize: 1, miniRotate: true, showClock: true, showMoney: true, ammoDynamic: true, objective: 'auto', lines: 0, intro: true, shake: 1, barks: true, mute: false, sens: 1, invertY: false, aimToggle: false, pointerLock: true, captions: true, textSize: 'm', reduceFx: mm('(prefers-reduced-motion: reduce)'), tutorial: true, keys: defaultKeys() };
}
/** Neispravna ili djelomična vrijednost iz pohrane nikad ne ruši igru. */
export function sanitize(raw: unknown): Settings {
  const d = defaults();
  if (typeof raw !== 'object' || raw === null) return d;
  const r = raw as Record<string, unknown>;
  const n = (k: 'master' | 'effects' | 'horse' | 'ambient' | 'dialogue' | 'ambientVoice' | 'music' | 'shake' | 'sens' | 'camDist' | 'fov' | 'hudScale' | 'hudOpacity' | 'miniSize', lo: number, hi: number) => { const v = r[k]; if (typeof v === 'number' && Number.isFinite(v)) d[k] = Math.min(hi, Math.max(lo, v)); };
  n('master', 0, 1); n('effects', 0, 1); n('horse', 0, 1); n('ambient', 0, 1); n('dialogue', 0, 1); n('ambientVoice', 0, 1); n('music', 0, 1); n('shake', 0, 1); n('sens', 0.2, 3);
  // Up to 1.5 the distance of the camera was one of three words
  if (r['camera'] === 'close') d.camDist = 2.2; else if (r['camera'] === 'far') d.camDist = 3.2;
  n('camDist', 2.2, 3.2); n('fov', 50, 65); n('hudScale', 0.75, 1.4); n('hudOpacity', 0.3, 1); n('miniSize', 0.8, 1.25);
  if ((LINES as readonly unknown[]).includes(r['lines'])) d.lines = r['lines'] as number; if (r['objective'] === 'always' || r['objective'] === 'auto') d.objective = r['objective'];
  for (const k of ['mute', 'invertY', 'aimToggle', 'pointerLock', 'captions', 'reduceFx', 'tutorial', 'reducedMotion', 'barks', 'subtitles', 'subBack', 'autoAdvance', 'miniRotate', 'showClock', 'showMoney', 'ammoDynamic', 'intro'] as const) if (typeof r[k] === 'boolean') d[k] = r[k];
  const level = (v: unknown): v is Level => (LEVELS as readonly unknown[]).includes(v); if (level(r['quality'])) d.quality = r['quality'];
  if (typeof r['graphics'] === 'object' && r['graphics']) {
    const g = r['graphics'] as Record<string, unknown>, p = (typeof g['parts'] === 'object' && g['parts'] ? g['parts'] : {}) as Record<string, unknown>, o = d.graphics;
    for (const k of Object.keys(TUNES) as Tune[]) { const v = p[k]; if (level(v)) o.parts[k] = v; }
    const a = g['aa']; if (a === 'off' || a === 'fxaa' || a === 'msaa' || a === 'taa') o.aa = a;
    const q = g['scale']; if (typeof q === 'number' && Number.isFinite(q)) o.scale = Math.min(1.5, Math.max(0.5, q));
    for (const k of ['motionBlur', 'depthOfField'] as const) { const v = g[k]; if (v === 'on' || v === 'off') o[k] = v; }
  }
  if (r['textSize'] === 'm' || r['textSize'] === 'l' || r['textSize'] === 'xl') d.textSize = r['textSize'];
  if (r['subSize'] === 'm' || r['subSize'] === 'l' || r['subSize'] === 'xl') d.subSize = r['subSize'];
  if (typeof r['keys'] === 'object' && r['keys']) for (const a of ACTIONS) { const v = (r['keys'] as Record<string, unknown>)[a.id]; if (typeof v === 'string' && v.length < 24) d.keys[a.id] = v; }
  return d;
}
export function loadSettings(): Settings { try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return defaults(); } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privatni način rada: postavke vrijede do zatvaranja */ } }
/** Dodjela tipke; ako je zauzeta, dvije radnje zamijene tipke. */
export function rebind(s: Settings, a: Action, code: string) { const o = ACTIONS.find((x) => x.id !== a && s.keys[x.id] === code); if (o) s.keys[o.id] = s.keys[a]; s.keys[a] = code; }
const NAMES: Record<string, string> = { ShiftLeft: 'Shift', ShiftRight: 'R. Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\' };
export const keyName = (c: string) => NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
