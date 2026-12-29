# The Last Frontier for Windows

The Windows version is the browser game in its own window. Code, story, map and save format are the same; there is no second version to maintain.

## The new name

Up to version 1.5 the game was called *Dust & Oath: Ravenwash County*. The setup of 1.6 finds an installation of 1.5, updates it in its folder and replaces the old shortcuts and program file. Saves and settings stay where they were, in `%APPDATA%\Dust and Oath`: that folder keeps its name on purpose, so that nothing has to be moved.

## Install

1. Run `TheLastFrontier-Setup-v1.6-x64.exe`.
2. Choose a folder. The suggestion is `%LOCALAPPDATA%\Programs\The Last Frontier`, which needs no administrator rights.
3. Choose the shortcuts: Start Menu (on) and desktop (off).

The setup installs the game for your account only. It adds no services, drivers, start-up entries or other programs, and downloads nothing.

**Portable version:** unpack `TheLastFrontier-Portable-v1.6-x64.zip` and run `TheLastFrontier.exe` in the folder. All files in the folder are needed; the `.exe` does not run alone. Saves still go to your Windows profile, not to the folder, so a USB stick does not carry them. Use Export for that.

## This build is not signed

There is no code-signing certificate, so Windows may show a notice about an unknown publisher. Check that your file is the one that was built before you decide: compare its SHA-256 sum with `SHA256SUMS.txt`.

```powershell
Get-FileHash .\TheLastFrontier-Setup-v1.6-x64.exe -Algorithm SHA256
```

Leave your antivirus program on. If it objects, do not run the file and report it.

## Requirements

| | |
|---|---|
| System | Windows 10 or 11, 64-bit x64. The setup refuses older and 32-bit systems. There is no ARM64 build |
| Graphics | A card or chip with Direct3D 11 and a current driver |
| Disk | about 442 MB installed; the setup is 204 MB, the portable zip 243 MB |
| Memory | 8 GB recommended |

These are the needs of the parts used and sizes measured on the build machine. **No Windows computer was available**, so no Windows version, graphics card or frame rate has been tested, and support for every Windows computer is not promised. Start with quality Medium and go to Low if the picture is slow.

## Playing

- No internet connection is needed or used. The program refuses every address outside its own files.
- F11 or Alt+Enter switches between full screen and a window; the same switch is in Settings. The window remembers its size and place.
- The game pauses when its window loses focus.
- Only one copy runs at a time; starting it again brings the open window forward.
- Closing the window saves the game first, unless you are in a fight or a chase, when saving is not possible.

## Saves

Files in `%APPDATA%\Dust and Oath\saves`: `auto.json`, `slot1.json`, `slot2.json`, `slot3.json`, each with the save before it as `.bak`. **Load Game → Open the Saves Folder** shows them. Settings are kept in the same `Dust and Oath` folder.

**From the browser to Windows:** the two do not share storage. In the browser open **Load Game → Export** and download the file. In the Windows version open **Load Game → Import Save** and choose it. The way back works the same.

**Update:** run the new setup. It replaces the program and leaves the saves.

**Uninstall:** Windows Settings → Apps, or *Uninstall The Last Frontier* in the program folder. Saves stay. A separate choice, off by default and with its own question, deletes them.

## If something goes wrong

A log is written to `%APPDATA%\Dust and Oath\logs\game.log`. It stays on the computer. If the picture cannot be started, the game shows a message with the reason instead of a black window; the usual cure is a newer graphics driver.

## Building it

Node.js 22 on Windows or Linux:

```bash
npm ci
npm run desktop:dev               # the build in an Electron window
npm run build:windows             # setup, zip and SHA256SUMS.txt in dist-desktop/release
npm run build:windows:installer
npm run build:windows:portable
npm run e2e:desktop               # checks the shell with Electron on this machine
```

The first build downloads Electron and NSIS. To sign the files with your own certificate, sign `TheLastFrontier.exe` and the finished setup with `signtool` in your release process.

| File | Purpose |
|---|---|
| `desktop/main.cjs` | Window, local file protocol, security rules, save files, log |
| `desktop/files.cjs` | Path checks, atomic writes, backups |
| `desktop/preload.cjs` | The ten functions the page may call |
| `desktop/installer.nsi` | Setup and uninstaller |
| `src/core/platform.ts` | The one place where the game asks whether it runs on the desktop |

**Security:** the page runs sandboxed and isolated, without Node. It can read and write saves only by slot name, never by path. Messages are accepted only from the game page. Navigation, new windows, permissions and all network addresses are refused, and a content policy allows only bundled scripts.
