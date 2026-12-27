# Dust & Oath: Ravenwash County

An original single-player open-world western that runs in the browser. Elias Reed, a former courier, looks for his missing sister and finds a company that holds people in invented debt. The plot, places and characters are fictional. All text is in English.

Version 1.1, "The Living Frontier". It is an upgrade of version 1.0 (*Prah i prisega: Dolina vranaca*): same world, same campaign, same saves.

## Run it

Node.js 22 or newer is required.

```bash
npm ci
npm run dev       # development server (F3 shows live numbers)
npm run build     # type check and production build in dist/
npm run preview   # serve the build locally
npm run test      # rules, saves, map and sound (Vitest)
npm run e2e       # the build in Chromium with real input (needs Playwright)
```

`npm run build:single` also writes `dist-single/index.html`, the whole game in one file.

## What is in the game

- One continuous 1600 × 1600 m world without loading screens: four settlements, a roadside inn, three farms and ranches besides Willow Crossing, and five wild places.
- A nine-chapter main story, six pieces of evidence, four endings, side stories, bounties and a repeatable mail route. The world stays open afterwards.
- Townsfolk, farmhands and travelers with daily routines, plus livestock.
- Three horses with walk, trot, canter and gallop, and timed mounting from either side.
- Hotel, inn and saloon rooms with real beds, hot meals, food to carry, and light hunger and rest.
- Seven weapons, a gunsmith with side-by-side comparison, cover, dodging and surrender.
- An interactive county map with services, opening hours, waypoints and road distances.
- Autosave, three manual slots, export and import. Version 1.0 saves are converted on loading.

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

Saves live only in this browser (IndexedDB, with LocalStorage as a fallback). Clearing browser data deletes them. For a copy, open **Pause → Load Game → Export**. **Import Save** checks the content before writing and asks before overwriting. Conversion from 1.0 is described in [docs/MIGRATION.md](docs/MIGRATION.md).

## Hosting

The result is the static folder `dist/`. There is no server part, account or key, and all paths are relative. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). The existing `.github/workflows/main.yml` belongs to another (.NET) project and does not publish this game.

## Known limits

- A browser with WebGL 2 is required. Only Chromium was checked automatically; Firefox and Safari were not.
- Frame rate was not measured on a real graphics card. Use Low quality on slower computers.
- The look is stylized low-poly with procedural textures, not photorealistic. A building's roof is hidden while you are inside.
- There is no recorded speech and no music score. All sound is synthesised in the browser and has not been judged by ear.
- Not included: gamepad support, PWA installation, a caravan escort job.

More: [CHANGELOG.md](CHANGELOG.md) · [docs/QA.md](docs/QA.md) · [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) · [docs/ASSETS.md](docs/ASSETS.md)
