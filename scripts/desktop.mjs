/**
 * Windows version. Usage:
 *   node scripts/desktop.mjs dev        web build in an Electron window on this machine
 *   node scripts/desktop.mjs prepare    only the application folder dist-desktop/app
 *   node scripts/desktop.mjs installer  TheLastFrontier-Setup-v…-x64.exe
 *   node scripts/desktop.mjs portable   TheLastFrontier-Portable-v…-x64.zip (the complete program folder)
 *   node scripts/desktop.mjs all        both, with SHA-256 sums
 * The Windows files can be built on Windows or Linux; Wine is not needed.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), require = createRequire(import.meta.url), pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), v = pkg.version.replace(/\.0$/, '');
const what = process.argv[2] ?? 'all', out = path.join(root, 'dist-desktop'), app = path.join(out, 'app'), web = path.join(root, 'dist');
if (!fs.existsSync(path.join(web, 'index.html'))) { console.error('Run "npm run build" first.'); process.exit(1); }

fs.rmSync(app, { recursive: true, force: true }); fs.mkdirSync(app, { recursive: true });
for (const f of ['main.cjs', 'files.cjs', 'preload.cjs']) fs.copyFileSync(path.join(root, 'desktop', f), path.join(app, f));
fs.cpSync(web, path.join(app, 'web'), { recursive: true });
fs.copyFileSync(path.join(root, 'desktop', 'README.txt'), path.join(app, 'README.txt'));
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: pkg.name, productName: 'The Last Frontier', version: pkg.version, description: 'The Last Frontier, an original western game', author: 'The Last Frontier', main: 'main.cjs', private: true }, null, 2));
const maps = fs.readdirSync(path.join(app, 'web', 'assets')).filter((f) => f.endsWith('.map')); if (maps.length) throw new Error('Source maps do not belong in the package.');

if (what === 'prepare') process.exit(0);
if (what === 'dev') { const r = spawnSync(require('electron'), [app, ...process.argv.slice(3)], { stdio: 'inherit' }); process.exit(r.status ?? 0); }

const { build, Platform, Arch } = require('electron-builder'), config = require('../desktop/builder.cjs'), { archive } = require('app-builder-lib/out/targets/archive');
const work = path.join(out, 'out'), rel = path.join(out, 'release'), made = []; fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(rel, { recursive: true });
await build({ targets: Platform.WINDOWS.createTarget(['dir'], Arch.x64), projectDir: root, config, publish: 'never' });
if (require('@electron/asar').listPackage(path.join(work, 'win-unpacked/resources/app.asar')).some((f) => /node_modules/.test(f))) throw new Error('Development packages do not belong in the program.');
const dir = path.join(work, `TheLastFrontier-v${v}`); fs.renameSync(path.join(work, 'win-unpacked'), dir);
const list = fs.readdirSync(dir, { recursive: true, withFileTypes: true }), rels = (f) => list.filter(f).map((e) => path.relative(dir, path.join(e.parentPath, e.name))).sort(), files = rels((e) => e.isFile()), dirs = rels((e) => e.isDirectory());
if (files.some((f) => /\.(map|ts|log)$|\.env/.test(f))) throw new Error('Development files do not belong in the package.');

if (what !== 'portable') {
  const n = `TheLastFrontier-Setup-v${v}-x64.exe`, win = (f) => f.replaceAll('/', '\\'), by = (d) => files.filter((f) => path.dirname(f) === d), inc = path.join(work, 'files.nsh'), size = Math.ceil(files.reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0) / 1024);
  fs.writeFileSync(inc, ['!macro installFiles', ...['.', ...dirs].flatMap((d) => (by(d).length ? [`  SetOutPath "$INSTDIR${d === '.' ? '' : '\\' + win(d)}"`, ...by(d).map((f) => `  File "${path.join(dir, f)}"`)] : [])), '!macroend', '!macro removeFiles', ...files.map((f) => `  Delete "$INSTDIR\\${win(f)}"`), ...dirs.reverse().map((d) => `  RMDir "$INSTDIR\\${win(d)}"`), '!macroend', ''].join('\n'));
  const { path: nsis, env } = await require('app-builder-lib/out/toolsets/windows').getMakeNsisPath('0.0.0');
  fs.rmSync(path.join(rel, n), { force: true });
  execFileSync(nsis, ['-V2', '-WX', '-INPUTCHARSET', 'UTF8', `-DVERSION=${pkg.version}`, `-DSOURCE=${dir}`, `-DOUTPUT=${path.join(rel, n)}`, `-DSIZE_KB=${size}`, `-DFILES=${inc}`, `-DDESKTOP=${path.join(root, 'desktop')}`, path.join(root, 'desktop', 'installer.nsi')], { stdio: 'inherit', env: { ...process.env, ...env } }); made.push(n);
}
if (what !== 'installer') {
  // Chromium needs the files beside the program, so the portable version is a folder, honestly packed as one
  const n = `TheLastFrontier-Portable-v${v}-x64.zip`; fs.rmSync(path.join(rel, n), { force: true }); await archive('zip', path.join(rel, n), dir, {}); made.push(n);
}
const sum = made.map((n) => { const b = fs.readFileSync(path.join(rel, n)); if (n.endsWith('.exe') && b.toString('latin1', 0, 2) !== 'MZ') throw new Error(n + ' is not a Windows program.'); console.log(n, b.length, 'bytes'); return `${createHash('sha256').update(b).digest('hex')}  ${n}`; });
fs.writeFileSync(path.join(rel, 'SHA256SUMS.txt'), sum.join('\n') + '\n'); console.log(sum.join('\n'));
