'use strict';
/** electron-builder makes the program folder; scripts/desktop.mjs prepares dist-desktop/app, calls it and then packs the installer and the zip. */
module.exports = {
  appId: 'com.dustandoath.ravenwash', productName: 'The Last Frontier', copyright: 'The Last Frontier, an original game', electronVersion: require('../package.json').devDependencies.electron,
  directories: { app: 'dist-desktop/app', output: 'dist-desktop/out', buildResources: 'desktop' }, files: ['**/*', '!node_modules'], asar: true, npmRebuild: false, publish: null, compression: 'normal',
  // Chromium ships 200 kB of text per language for menus the game does not use
  electronLanguages: ['en-US'], extraFiles: [{ from: 'dist-desktop/app/README.txt', to: 'README.txt' }],
  win: { icon: 'desktop/icon.ico', executableName: 'TheLastFrontier', requestedExecutionLevel: 'asInvoker', target: [{ target: 'dir', arch: ['x64'] }] },
};
