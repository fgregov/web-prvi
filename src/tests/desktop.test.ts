import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { newGameState } from '../state';
import { DesktopRepo, SaveManager, serialize } from '../systems/SaveSystem';

/* The file work of the Windows version, run here on real files. The Electron shell itself is checked by e2e/desktop.mjs. */
const files = createRequire(import.meta.url)('../../desktop/files.cjs') as { resolveAsset(r: string, u: string, o: string): string | undefined; readSave(d: string, k: string): string | null; writeSave(d: string, k: string, t: string): boolean; deleteSave(d: string, k: string): boolean; appendLog(f: string, l: string): void };
const dirs: string[] = [], temp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dust žćš ')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const O = 'dustoath://game', R = path.resolve('/games/Dust & Oath/web');

describe('files of the Windows version', () => {
  it('serves its own files and nothing else', () => {
    expect(files.resolveAsset(R, O + '/index.html', O)).toBe(path.join(R, 'index.html')); expect(files.resolveAsset(R, O + '/', O)).toBe(path.join(R, 'index.html')); expect(files.resolveAsset(R, O + '/voice/p1.bin?x=1', O)).toBe(path.join(R, 'voice', 'p1.bin'));
    for (const u of [O + '/..%2f..%2fsecret', O + '/%2e%2e%5csecret', O + '/C:%5cWindows', O + '/a%00b', 'dustoath://other/index.html', 'https://example.com/', 'file:///etc/passwd', O + '/%', 'nonsense']) { const f = files.resolveAsset(R, u, O); expect(f === undefined || f.startsWith(R + path.sep), u).toBe(true); }
  });
  it('keeps saves through the ordinary save manager, with a copy of the one before', async () => {
    const d = temp(), repo = new DesktopRepo({ getSave: async (k) => files.readSave(d, k), putSave: async (k, t) => files.writeSave(d, k, t), deleteSave: async (k) => files.deleteSave(d, k) }), m = new SaveManager(repo);
    expect(await m.load('slot1')).toBeUndefined(); const s = newGameState(3); s.player.moneyCents = 111; await m.save('slot1', s); s.player.moneyCents = 222; await m.save('slot1', s); expect((await m.load('slot1'))!.player.moneyCents).toBe(222);
    fs.writeFileSync(path.join(d, 'slot1.json'), '{"half": '); expect((await m.load('slot1'))!.player.moneyCents).toBe(111); expect(fs.existsSync(path.join(d, 'slot1.json.unreadable'))).toBe(true);
    s.player.moneyCents = 333; await m.save('slot1', s); expect((await m.load('slot1'))!.player.moneyCents).toBe(333); expect(fs.readdirSync(d).filter((f) => f.endsWith('.tmp'))).toEqual([]); await m.del('slot1'); expect(await m.load('slot1')).toBeUndefined();
  });
  it('refuses names, paths and contents that are not saves', () => {
    const d = temp(), ok = JSON.stringify(serialize(newGameState(1), 'slot1'));
    for (const k of ['../slot1', 'slot9', 'slot1.json', 'slot1:v', '', 'auto/../x', 'C:\\x']) { expect(() => files.writeSave(d, k, ok), k).toThrow(); expect(() => files.readSave(d, k), k).toThrow(); expect(() => files.deleteSave(d, k), k).toThrow(); }
    for (const t of ['', '[]', '{}', 'null', '{"schemaVersion":4}', 'x'.repeat(2_000_001)]) expect(() => files.writeSave(d, 'slot1', t)).toThrow(); expect(fs.readdirSync(d)).toEqual([]);
  });
  it('writes a log that stays small', () => { const f = path.join(temp(), 'logs', 'game.log'); for (let i = 0; i < 700; i++) files.appendLog(f, 'x'.repeat(1000) + '\nsecond'); expect(fs.statSync(f).size).toBeLessThan(300000); expect(fs.readFileSync(f, 'utf8').split('\n')[0]).toContain(' | second'); });
});
