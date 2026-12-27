import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAIN_ORDER, QUESTS } from '../content/quests';

const root = path.resolve(__dirname, '..');
const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'tests' ? [] : files(path.join(d, e.name))) : /\.(ts|css)$/.test(e.name) ? [path.join(d, e.name)] : []));
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const WORDS = /['"`>][^'"`<\n]*\b(nije|nema|nemaš|možeš|tvoj|igra|igru|spremi|učitaj|karta|konj|konja|novac|soba|dan|sati|zdravlje|kupi|prodaj|zatvori|postavke|razgovaraj|pritisni|tipka|tipkom|odredište|ovdje|samo|kako|što|ili|već|uzbuna|pucanj|pad|vrata|zvižduk|netko|pogreška|poziva|korak|slot \d zauzet|nastavi|početak|kraj|rzanje)\b[^'"`<\n]*['"`<]/i;

describe('English localization', () => {
  it('no Croatian text is left in code outside the legacy save table', () => {
    const bad: string[] = [];
    for (const f of files(root)) { if (f.endsWith('legacy.ts')) continue; strip(fs.readFileSync(f, 'utf8')).split('\n').forEach((l, i) => { const m = l.match(/[čćšžđ„]/i) ?? l.match(WORDS); if (m && !/prah-i-prisega|\^Dan /.test(l)) bad.push(`${path.basename(f)}:${i + 1} ${m[0].slice(0, 80)}`); }); }
    expect(bad).toEqual([]);
    const html = fs.readFileSync(path.join(root, '../index.html'), 'utf8'); expect(html).toContain('<html lang="en">'); expect(html).toContain('Dust &amp; Oath: Ravenwash County'); expect(html).not.toMatch(/[čćšžđ]/i);
  });
  it('campaign chapters keep their IDs and carry the approved titles', () => {
    expect(MAIN_ORDER.map((id) => [id, QUESTS[id]!.title])).toEqual([['m01', 'The Letter Beneath the Bell'], ['m02', 'Ledgers of Ash'], ['m03', 'People Without Numbers'], ['m04', 'Horses Across the River'], ['m05', 'The Silver Seal'], ['m06', 'A Voice Behind the Door'], ['m07', 'Lanterns Before Dawn'], ['m08', 'A Debt of Blood, a Debt of Truth'], ['m09', "The Valley's Oath"]]);
  });
});
