// Spaja dist/ u jednu HTML datoteku (skripta, stil i fontovi kao data URI) za okruženja koja primaju samo jedan dokument.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
const A = 'dist/assets/', files = readdirSync(A);
let css = readFileSync(A + files.find((f) => f.endsWith('.css')), 'utf8'), js = readFileSync(A + files.find((f) => f.endsWith('.js')), 'utf8'), html = readFileSync('dist/index.html', 'utf8');
css = css.replace(/url\(([^)]+\.woff2)\)(\s*format\([^)]*\))?/g, (_, u, f = '') => `url(data:font/woff2;base64,${readFileSync(A + u.replace(/["']/g, '').split('/').pop()).toString('base64')})${f}`);
js = js.replace(/<\/script/gi, '<\\/script');
html = html.replace(/<script type="module"[^>]*><\/script>\s*/, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
html = html.replace('</title>', '</title>\n<meta name="claude:search" content="Prah i prisega: Dolina vranaca je izvorna 3D pustolovina otvorenog svijeta za jednog igrača. Kurir jaše izmišljenom zapadnom dolinom, traži nestalu sestru i skuplja dokaze protiv kompanije koja ljude drži u dugu. Sadrži devet glavnih misija, četiri završetka, konje, okršaje, trgovinu, lov, kartašku igru i lokalna spremanja. Sučelje je na hrvatskom.">');
if (/(?:src|href)="\.?\/?assets/.test(html)) throw new Error('Ostala je vanjska referenca.');
mkdirSync('dist-single', { recursive: true }); writeFileSync('dist-single/index.html', html);
console.log('dist-single/index.html', (html.length / 1024).toFixed(0) + ' kB');
