# The Last Frontier

![The Last Frontier](brand/logo-dark-3000.png)

An original single-player open-world western that runs in the browser and as a Windows program. Elias Reed, a former courier, looks for his missing sister and finds a company that holds people in invented debt. The plot, places and characters are fictional. All text is in English.

Version 1.6, a new name and a new face. Up to 1.5 the game was called *Dust & Oath: Ravenwash County*, and in 1.0 *Prah i prisega: Dolina vranaca*. It is the same campaign with the same places and the same saves, now with a film-like opening and menu, a quiet interface, seven more scanned faces, and roads and streets built anew.

![The main street of Last Ember](docs/screenshots/v16-street.webp)

![The main menu](docs/screenshots/v16-menu.webp)

![Playing](docs/screenshots/v16-hud.webp)

![The same places in 1.5 and 1.6](docs/screenshots/v16-compare.webp)

*Pictures of the running game. In the last one 1.5 is on the left and 1.6 on the right, same place, hour and quality level. More in [docs/screenshots](docs/screenshots).*

## Run it

Node.js 22 or newer is required.

```bash
npm ci
npm run dev       # development server (F3 live numbers and people census, F4 streets, road graph and people)
npm run build     # type check and production build in dist/
npm run preview   # serve the build locally
npm run test      # rules, saves, map and sound (Vitest)
npm run e2e       # the build in Chromium with real input (needs Playwright)
npm run e2e:people      # twenty conversations in a running game
npm run e2e:immersive   # speech, piano, rooms and a save in the new country
```

`npm run build:windows` makes the Windows setup and the portable zip in `dist-desktop/release/`: see [docs/WINDOWS.md](docs/WINDOWS.md) for building, installing and moving saves. `npm run build:single` writes `dist-single/index.html`, the game in one file; voices, music and models stay in folders beside it.

## What is in the game

- One continuous 6400 × 6400 m county without loading screens: seven towns with 48 named streets, inns on the road, farms, ranches and camps, 62 places on the map and 43 landmarks to find.
- Recorded English speech for all fixed lines, 296 minutes of it, with lip shapes to match. Elias says the answers you choose. Subtitles are always available.
- Saloons with a pianist, card tables, a barkeeper and guests who come and go. 136 buildings can be entered, all with real ceilings.
- The original nine-chapter story with six pieces of evidence and four endings. After it, the Frontier Accord: ten more chapters, seven regional records and four further endings of its own.
- 31 side stories and 11 kinds of repeatable work.
- 613 named people with homes, work and daily routines, played by eighteen scanned heads; the main characters have a face of their own. Each has one of eleven characters, remembers how you treated them, and can be greeted, asked, complimented or antagonized. 32 shops and 16 places to sleep.
- Stagecoaches between all seven towns, and one small boat.
- Three horses with walk, trot, canter and gallop, and timed mounting from either side.
- Rooms with real beds in every town, hot meals, food to carry, and light hunger and rest.
- Seven weapons, a gunsmith with side-by-side comparison, cover, dodging and surrender.
- An interactive county map with services, opening hours, waypoints and road distances.
- Autosave, three manual slots, export and import. Saves from every earlier version are converted on loading.

How to play: [docs/PLAYER_GUIDE.md](docs/PLAYER_GUIDE.md).

## Controls

| Action | Key |
|---|---|
| Move | WASD or arrow keys |
| Camera | mouse (locked pointer or drag) |
| Run, gallop | Shift |
| Dodge | Space |
| Interact | E |
| Mount or dismount, call horse | F, H |
| Aim, fire | right button or Q, left button |
| Reload, draw or holster | R, K |
| Weapons 1–3, trail ration, tonic, bandage | 1–3, 4, 5, Z |
| Inventory, map, journal | I or Tab, M or the minimap, J |
| Surrender to the law | G, when offered |
| Pause | Esc |

Every key except Esc and Tab can be changed under Controls.

**Phones:** touch controls exist and were checked only by emulating touch in Chromium, never on a real device. A computer is the main platform.

## Saves

In the browser, saves live only in that browser (IndexedDB, with LocalStorage as a fallback). Clearing browser data deletes them. For a copy, open **Pause → Load Game → Export**. **Import Save** checks the content before writing and asks before overwriting. The Windows version keeps its own files; carry a save over with Export and Import. Conversion from older versions is described in [docs/MIGRATION.md](docs/MIGRATION.md).

## Hosting

The result is the static folder `dist/`. There is no server part, account or key, and all paths are relative. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). The existing `.github/workflows/main.yml` belongs to another (.NET) project and does not publish this game.

## Known limits

- A browser with WebGL 2 is required. Only Chromium was checked automatically; Firefox and Safari were not.
- Frame rate was not measured on a real graphics card. Use Low quality on slower computers.
- The Windows files were built on Linux and are not signed. They have not been run on a real Windows computer: see [docs/QA_v1.6.md](docs/QA_v1.6.md).
- The voices are synthetic. A speech recogniser understood most of a sample; no person has judged them by ear.
- The look is much closer to the reference pictures than the first versions, but it is not photographic and not the level of a large studio. [docs/GRAPHICS_v1.5.md](docs/GRAPHICS_v1.5.md) lists what this engine cannot do.
- High, Ultra and Cinematic need a separate graphics card with plenty of memory; the numbers are in [docs/QA_v1.6.md](docs/QA_v1.6.md).
- The pianist's hands follow the notes only approximately.
- There are no children in the game world, by choice: weapons and pursuits can happen in any street.
- Trains do not run; the railway and the depot are scenery and a coach stop.
- Not included: gamepad support, PWA installation, a caravan escort job.

More: [CHANGELOG.md](CHANGELOG.md) · [docs/QA_v1.6.md](docs/QA_v1.6.md) ([1.5](docs/QA_v1.5.md), [1.4](docs/QA_v1.4.md), [1.3](docs/QA_v1.3.md), [1.2](docs/QA_v1.2.md), [1.1](docs/QA.md)) · [docs/WINDOWS.md](docs/WINDOWS.md) · [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) · [docs/GRAPHICS_v1.5.md](docs/GRAPHICS_v1.5.md) · [docs/ART_BIBLE.md](docs/ART_BIBLE.md) · [docs/ASSET_MANIFEST.md](docs/ASSET_MANIFEST.md)
