'use strict';
/** The whole bridge between the game and Windows: saves by name, the window, closing and the log. No paths, no commands. */
const { contextBridge, ipcRenderer } = require('electron');
const call = (name) => (...a) => ipcRenderer.invoke(name, ...a), version = (process.argv.find((a) => a.startsWith('--dust-version=')) ?? '').split('=')[1] ?? '';
contextBridge.exposeInMainWorld('dustOath', Object.freeze({
  version,
  getSave: (key) => call('save:get')(String(key)), putSave: (key, text) => call('save:put')(String(key), String(text)), deleteSave: (key) => call('save:del')(String(key)),
  fullscreen: (on) => call('window:fullscreen')(typeof on === 'boolean' ? on : undefined), onFullscreen: (f) => { ipcRenderer.removeAllListeners('window:changed'); ipcRenderer.on('window:changed', (_e, on) => f(!!on)); },
  prefs: (v) => call('app:prefs')(v && typeof v === 'object' ? { vsync: v.vsync !== false } : undefined),
  openSaveFolder: () => call('app:folder')(), quit: () => call('app:quit')(), onClosing: (f) => { ipcRenderer.once('app:closing', () => { void Promise.resolve().then(f).catch(() => undefined).then(() => call('app:closed')()); }); }, log: (t) => call('log:write')(String(t)),
}));
