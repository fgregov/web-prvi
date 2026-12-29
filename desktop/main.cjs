'use strict';
/**
 * The Last Frontier for Windows. The same web build runs in an Electron window: this file only opens the window,
 * serves the bundled files and keeps the saves. It never opens a network connection.
 */
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const files = require('./files.cjs');

const SCHEME = 'dustoath', ORIGIN = `${SCHEME}://game`, HOME = `${ORIGIN}/index.html`, WEB = path.join(__dirname, 'web');
// The folder of the first versions, from before the game got its new name: an update or a new installation finds the same saves and settings
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'Dust and Oath'));
const DATA = app.getPath('userData'), SAVES = path.join(DATA, 'saves'), LOG = path.join(DATA, 'logs', 'game.log'), STATE = path.join(DATA, 'window.json');
const log = (kind, text) => files.appendLog(LOG, `${new Date().toISOString()} ${kind}: ${text}`);

app.commandLine.appendSwitch('force_high_performance_gpu');
// The opening film is accompanied by wind before the first key is pressed
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
/** V-Sync belongs to the graphics process and can only be chosen before it starts. */
const PREFS = path.join(DATA, 'display.json');
function prefs(change) { let p = { vsync: true }; try { p = { vsync: JSON.parse(fs.readFileSync(PREFS, 'utf8')).vsync !== false }; } catch { /* first start */ } if (change) { p = { vsync: change.vsync !== false }; try { files.writeAtomic(PREFS, JSON.stringify(p)); } catch (e) { log('prefs', String(e)); } } return p; }
if (!prefs().vsync) for (const k of ['disable-gpu-vsync', 'disable-frame-rate-limit']) app.commandLine.appendSwitch(k);
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win = null, closing = false;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob:; media-src 'self' blob:; worker-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-src 'none'";

async function serve(request) {
  const file = files.resolveAsset(WEB, request.url, ORIGIN); if (!file || request.method !== 'GET') return new Response('Not found', { status: 404 });
  try { const body = await fs.promises.readFile(file); return new Response(body, { headers: { 'content-type': files.mime(file), 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' } }); }
  catch { log('missing', path.relative(WEB, file)); return new Response('Not found', { status: 404 }); }
}

function readState() {
  let s = {}; try { s = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { /* first start */ }
  const n = (v, a, b, d) => (Number.isFinite(v) && v >= a && v <= b ? Math.round(v) : d), out = { width: n(s.width, 960, 8000, 1440), height: n(s.height, 600, 5000, 860), maximized: s.maximized !== false, fullscreen: s.fullscreen === true };
  const x = n(s.x, -20000, 20000, undefined), y = n(s.y, -20000, 20000, undefined);
  // A remembered position counts only while that monitor is still connected
  if (x !== undefined && y !== undefined && screen.getAllDisplays().some(({ workArea: w }) => x >= w.x - 50 && y >= w.y - 50 && x < w.x + w.width - 100 && y < w.y + w.height - 100)) Object.assign(out, { x, y });
  return out;
}
const keepState = () => { if (!win || win.isDestroyed()) return; try { files.writeAtomic(STATE, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized(), fullscreen: win.isFullScreen() })); } catch (e) { log('window', String(e)); } };

function failure(title, text) {
  log('failure', title + ': ' + text);
  const k = dialog.showMessageBoxSync({ type: 'error', title: 'The Last Frontier', message: title, detail: `${text}\n\nYour saved games were not changed. A log was written to:\n${LOG}`, buttons: ['Try Again', 'Show Log', 'Quit'], defaultId: 0, cancelId: 2, noLink: true });
  if (k === 1) shell.showItemInFolder(LOG); if (k === 0 && win && !win.isDestroyed()) { void win.loadURL(HOME); return; } closing = true; app.quit();
}

/** Settings live in the page's storage, which is written to disk with a delay: ask for it now and give it a moment. */
let left = false;
function leave() {
  if (left || !win || win.isDestroyed()) return; left = true;
  win.hide(); win.webContents.session.flushStorageData(); setTimeout(() => { if (win && !win.isDestroyed()) win.destroy(); }, 250);
}

function open() {
  const s = readState();
  win = new BrowserWindow({
    ...s, minWidth: 960, minHeight: 600, show: false, backgroundColor: '#101010', title: 'The Last Frontier', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false, sandbox: true, webSecurity: true, webviewTag: false, spellcheck: false, navigateOnDragDrop: false, devTools: !app.isPackaged, additionalArguments: [`--dust-version=${app.getVersion()}`] },
  });
  // Shown with its first picture; if that takes long, the window opens anyway instead of leaving the player with nothing
  let shown = false; const show = () => { if (shown || !win || win.isDestroyed()) return; shown = true; if (s.maximized && !s.fullscreen) win.maximize(); win.show(); win.focus(); };
  win.once('ready-to-show', show); setTimeout(show, 4000);
  const c = win.webContents;
  c.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const e of ['will-navigate', 'will-redirect']) c.on(e, (ev, url) => { if (url !== HOME) { ev.preventDefault(); log('blocked', url.slice(0, 200)); } });
  c.on('will-attach-webview', (ev) => ev.preventDefault());
  c.on('did-fail-load', (_e, code, text, url, main) => { if (main && code !== -3) failure('The game files could not be opened', `${text} (${code}). Reinstalling the game usually repairs this.`); });
  c.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') failure('The game stopped unexpectedly', `Reason: ${d.reason}. Loading the last autosave continues where the game last saved.`); });
  c.on('did-finish-load', () => log('window', 'game page loaded'));
  c.on('unresponsive', () => log('window', 'unresponsive'));
  c.on('console-message', (e) => { if (e.level === 'error') log('game', String(e.message).slice(0, 600)); });
  c.on('before-input-event', (ev, k) => { if (k.type === 'keyDown' && !k.isAutoRepeat && (k.code === 'F11' || (k.alt && k.code === 'Enter'))) { ev.preventDefault(); win.setFullScreen(!win.isFullScreen()); } });
  for (const e of ['enter-full-screen', 'leave-full-screen']) win.on(e, () => { c.send('window:changed', win.isFullScreen()); keepState(); });
  for (const e of ['resized', 'moved', 'maximize', 'unmaximize']) win.on(e, keepState);
  // The game gets a moment to finish its autosave before the window goes away
  win.on('close', (ev) => { keepState(); if (closing) return; ev.preventDefault(); closing = true; c.send('app:closing'); setTimeout(leave, 4000).unref(); });
  win.on('closed', () => { win = null; });
  void win.loadURL(HOME);
}

/** Every message must come from the game page itself, in the main frame. */
const trusted = (e) => !!win && e.sender === win.webContents && !!e.senderFrame && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url.startsWith(ORIGIN + '/');
const handle = (name, f) => ipcMain.handle(name, (e, ...a) => { if (!trusted(e)) throw new Error('Refused.'); return f(...a); });
handle('save:get', (k) => files.readSave(SAVES, k));
handle('save:put', (k, text) => files.writeSave(SAVES, k, text));
handle('save:del', (k) => files.deleteSave(SAVES, k));
handle('window:fullscreen', (on) => { if (typeof on === 'boolean') win.setFullScreen(on); return win.isFullScreen(); });
handle('app:prefs', (v) => prefs(v && typeof v === 'object' ? { vsync: v.vsync } : undefined));
handle('app:folder', () => { fs.mkdirSync(SAVES, { recursive: true }); void shell.openPath(SAVES); });
handle('app:quit', () => { win.close(); });
handle('app:closed', () => { closing = true; leave(); });
handle('log:write', (t) => { if (typeof t === 'string') log('game', t.slice(0, 2000)); });

process.on('uncaughtException', (e) => { log('main', e.stack || String(e)); if (app.isReady()) failure('The game could not continue', e.message); else app.exit(1); });
app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') log('process', `${d.type} ${d.reason} ${d.exitCode}`); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null); app.setAppUserModelId('com.dustandoath.ravenwash');
    const ses = session.defaultSession; ses.protocol.handle(SCHEME, serve);
    const allowed = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write']);
    ses.setPermissionRequestHandler((_w, p, cb) => cb(allowed.has(p))); ses.setPermissionCheckHandler((_w, p) => allowed.has(p));
    // Nothing the game does needs the network, so nothing gets it
    ses.webRequest.onBeforeRequest((d, cb) => { const ok = /^(dustoath:\/\/game\/|blob:|data:|devtools:)/.test(d.url); if (!ok) log('blocked', d.url.slice(0, 200)); cb({ cancel: !ok }); });
    ses.on('will-download', (ev, item) => { if (!item.getURL().startsWith('blob:' + ORIGIN) || !/^(the-last-frontier|dust-and-oath)-[a-z0-9-]+\.json$/.test(item.getFilename())) { ev.preventDefault(); return; } item.setSaveDialogOptions({ title: 'Export Save', defaultPath: path.join(app.getPath('documents'), item.getFilename()), filters: [{ name: 'The Last Frontier save', extensions: ['json'] }] }); });
    log('start', `${app.getVersion()} on ${process.platform} ${process.getSystemVersion()} ${process.arch}, Electron ${process.versions.electron}`);
    void app.getGPUInfo('basic').then((g) => log('graphics', JSON.stringify((g.gpuDevice ?? []).map((d) => ({ vendor: d.vendorId, device: d.deviceId, active: d.active }))))).catch(() => undefined);
    open();
  });
}
