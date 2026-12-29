// Packs dist/ into one HTML file (script, styles and fonts inside), with the voices, music, models and textures in folders beside it. It needs a web server, like dist/ itself.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
const A = 'dist/assets/', files = readdirSync(A);
let css = readFileSync(A + files.find((f) => f.endsWith('.css')), 'utf8'), js = readFileSync(A + files.find((f) => f.endsWith('.js')), 'utf8'), html = readFileSync('dist/index.html', 'utf8');
css = css.replace(/url\(([^)]+\.woff2)\)(\s*format\([^)]*\))?/g, (_, u, f = '') => `url(data:font/woff2;base64,${readFileSync(A + u.replace(/["']/g, '').split('/').pop()).toString('base64')})${f}`);
js = js.replace(/<\/script/gi, '<\\/script');
html = html.replace(/<script type="module"[^>]*><\/script>\s*/, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
html = html.replace('</title>', '</title>\n<meta name="claude:search" content="Dust & Oath: Ravenwash County is an original single-player open-world 3D western game. A courier rides a large fictional frontier county, looks for a missing sister and gathers evidence against a company that keeps people in debt. Voiced dialogue, towns full of people, saloons with piano and card tables, horses, gunfights, shops, lodging and hunting. Played with keyboard and mouse; the interface is in English.">');
if (/(?:src|href)="\.?\/?assets/.test(html)) throw new Error('Ostala je vanjska referenca.');
mkdirSync('dist-single', { recursive: true }); writeFileSync('dist-single/index.html', html);
for (const d of ['voice', 'music', 'people', 'tex', 'flora', 'props', 'licence.txt']) if (existsSync('dist/' + d)) cpSync('dist/' + d, 'dist-single/' + d, { recursive: true });
// Models as text too, for hosts that do not hand out binary files
for (const f of ['people/cast.bin', 'people/horse.bin', 'props/props.bin']) writeFileSync('dist-single/' + f + '.txt', readFileSync('dist/' + f).toString('base64'));
console.log('dist-single/index.html', (html.length / 1024).toFixed(0) + ' kB');
