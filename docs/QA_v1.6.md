# QA report, version 1.6: The Last Frontier

Date: 29 December 2026. Environment: Linux, Node 22.24, Chromium from Playwright with software WebGL (SwiftShader), four processor cores, 16 GB. **No Windows computer, real graphics card, phone, Firefox or Safari was available.** Where a result depends on one of them, this report says so.

## How to repeat

```bash
npm ci && npm run build
npm run test
npm run e2e                 # or one part: node e2e/smoke.mjs game | weapons | interface | edge | map | services | saves | sound | frontier
npm run e2e:people          # twenty conversations: voices, answers, faces
npm run e2e:immersive       # speech, piano, rooms, a save in a new region
node scripts/desktop.mjs prepare && npm run e2e:desktop
```

Run at most two browser parts at once on four cores, and nothing heavy beside them: the waiting times are real seconds.

## Result

| | 1.5 | 1.6 |
|---|---|---|
| Vitest | 263 of 263 | 263 of 263 |
| Browser checks | 9 parts, all passed | 9 parts, all passed |
| Twenty conversations (live) | 10 of 10 | 10 of 10 |
| Speech, piano and rooms (live) | 24 of 24 | 24 of 24 |
| Desktop shell checks (Linux) | 20 of 20 | 21 of 21 |
| Whole game | 98 MB | 114 MB |

The last corrections (faces, collars, focus in conversations) came after the first full run. After them the unit tests, the browser parts *game* and *interface*, the two live checks and the desktop check were repeated; the other seven browser parts were not.

Four browser checks were changed. Three read the new display too early: the ammunition before the first number was written, and the money while it still counts to its new sum. One looked for a slider named "Dialogue", which is called "Voices" on its page. What they demand is the same.

## Screen sizes looked at

| Size | What |
|---|---|
| 1920 × 1080 | Opening, title, menu, loading, play, settings, map, journal, inventory, shop, conversation, pause |
| 1366 × 768 | Menu, settings, play, layout check |
| 1024 × 640 | Layout check |
| 2560 × 1080 | Menu |
| 844 × 390, touch | Menu, play |

A 4K screen was not tried.

## Performance

Counted at 960 × 540 with a clear sky at noon (the saloon in the evening). Draw calls and triangles do not depend on the machine and include the shadow maps. The far shadow map is drawn on every third picture, so each number is the mean of six pictures in a row. 1.5 was measured again in the same way on the same day; the report of 1.5 counted single pictures, so its numbers differ. Order in every cell: Low / Medium / High / Ultra / Cinematic.

| Place | Calls 1.5 | Calls 1.6 | Million triangles 1.5 | Million triangles 1.6 |
|---|---|---|---|---|
| Last Ember | 291 / 483 / 521 / 562 / 688 | 326 / 507 / 533 / 587 / 723 | 1.16 / 2.36 / 2.91 / 4.17 / 5.09 | 1.14 / 2.50 / 3.34 / 4.90 / 5.91 |
| Saloon, evening | 262 / 531 / 609 / 728 / 772 | 273 / 551 / 621 / 696 / 760 | 1.25 / 3.34 / 4.02 / 5.43 / 5.86 | 1.23 / 3.37 / 4.52 / 6.14 / 6.54 |
| Copper Bend | 203 / 367 / 417 / 486 / 595 | 215 / 384 / 437 / 484 / 579 | 0.77 / 1.80 / 2.47 / 3.85 / 4.89 | 0.74 / 1.95 / 2.91 / 4.58 / 5.56 |
| Rivermark | 158 / 280 / 333 / 422 / 458 | 161 / 286 / 337 / 401 / 410 | 0.40 / 1.18 / 1.67 / 2.93 / 3.01 | 0.40 / 1.32 / 2.04 / 3.55 / 3.61 |
| Pine forest | 108 / 207 / 317 / 414 / 482 | 109 / 209 / 320 / 401 / 431 | 0.46 / 1.16 / 1.99 / 3.20 / 3.31 | 0.47 / 1.38 / 2.37 / 3.83 / 3.95 |
| Open plains | 142 / 253 / 318 / 455 / 516 | 145 / 255 / 319 / 428 / 486 | 0.37 / 0.90 / 1.40 / 2.74 / 2.96 | 0.41 / 1.11 / 1.75 / 3.36 / 3.58 |

| Place | Seconds for one picture in software, 1.5 | 1.6 |
|---|---|---|
| Last Ember | 0.22 / 0.51 / 0.70 / 1.08 / 1.43 | 0.26 / 0.59 / 0.72 / 1.17 / 1.44 |
| Saloon, evening | 0.20 / 0.60 / 0.83 / 1.29 / 1.51 | 0.21 / 0.65 / 0.87 / 1.42 / 1.60 |
| Copper Bend | 0.14 / 0.41 / 0.56 / 0.83 / 1.22 | 0.16 / 0.43 / 0.61 / 0.89 / 1.28 |
| Rivermark | 0.08 / 0.30 / 0.43 / 0.80 / 0.95 | 0.10 / 0.31 / 0.52 / 0.84 / 0.94 |
| Pine forest | 0.10 / 0.56 / 1.06 / 2.00 / 2.22 | 0.12 / 0.58 / 1.29 / 2.09 / 2.26 |
| Open plains | 0.07 / 0.34 / 0.54 / 0.94 / 1.10 | 0.08 / 0.37 / 0.59 / 0.93 / 1.09 |

In the main street High draws 533 calls instead of 521, and 3.34 instead of 2.91 million triangles: the goods beside the houses, weeds, new signs and lamps. In software a picture takes up to a quarter longer than in 1.5, on High in the main street 3 percent longer.

**Frame rate on a real graphics card was not measured, so the goal of 60 pictures a second is not proven.** The software renderer needs 0.5 to 1.3 seconds for a picture on High, which says nothing about a graphics card. The script's own work for one picture, without drawing, was 1 to 9 ms.

### Memory

| | Low | Medium | High | Ultra | Cinematic |
|---|---|---|---|---|---|
| Graphics memory, pictures and meshes, computed from what the game sends | 269 MB | 558 MB | 1.0 GB | 2.1 GB | 2.1 GB |
| Script memory after three rounds through six places, after clean-up | 256 MB | 260 MB | 410 MB | 700 MB | 672 MB |

The screen buffers come on top and were not measured. Ultra and Cinematic need a graphics card with 4 GB or more. The numbers did not grow from round to round; on High and above they rise and fall by about 100 MB.

### Riding at a full gallop

Scripted, 13.5 m/s, 41 seconds into Last Ember and 41 seconds through the northern forest, without drawing:

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Nearest ground that was still missing | 120 m | 181 m | 254 m | 372 m |
| Nearest block of houses without detail | 84 m | 123 m | 182 m | 245 m |
| Pictures with a hole in the ground within 25 m | 0 | 0 | 0 | 0 |
| Script work, half of the pictures below | 0.8 ms | 0.8 ms | 1.0 ms | 1.1 ms |
| Script work, 99 of 100 pictures below | 7.7 ms | 7.9 ms | 10.3 ms | 10.8 ms |
| Longest picture on the way | 26 ms | 35 ms | 28 ms | 28 ms |

So a few short hitches on the way into a town remain. The first picture after a jump to another place takes longer, 98 to 228 ms on High and Ultra, because the grass is laid out at once.

## Before and after

![1.5 on the left, 1.6 on the right](screenshots/v16-compare.webp)

Same place, hour, camera and level (High, 1280 × 720). Every picture in `docs/screenshots` is a photograph of the running game.

## Acceptance list of the request

| Point | Result | Evidence |
|---|---|---|
| The name is The Last Frontier | Yes | Window, menus, loading, credits, installer, program. Inner names that hold saves together stay, see [MIGRATION.md](MIGRATION.md) |
| Logo | Yes | `brand/`, seven versions, icon |
| Opening | Yes | Black, film, title; any key skips it. There is no studio logo, because none was supplied |
| Main menu | Yes | Seven living places of the game world. *Exit Game* exists only in the Windows version, a browser page cannot close itself |
| Loading screens | Yes | The line follows real work; the game starts when the ground, houses and people nearby are ready |
| Round minimap at the top left | Yes | Picture, browser check |
| Clock below the minimap | Yes | Picture |
| Money at the top right | Yes | Picture |
| Ammunition below the money | Yes | Picture. Shown while a weapon is drawn, or always by a setting |
| Faces | Better | Seven new heads, eyes with irises. Eight people have a face that nobody shares; everybody else shares ten |
| Clothes | Better | Cleaner dyes, collars, dust, a new dress. Cloth does not collide with cloth |
| Anatomy | Kept from 1.5 | Hands with five fingers and bones; no new motion capture |
| Streets | Better | Signs, porches, goods, weeds, lamps, wagons. The plan of the town and its collisions are unchanged on purpose |
| Roads no longer look like rails | Yes | Before and after |
| Natural passage from road to grass | Yes | Before and after |
| Materials and light | Better | Before and after |
| Steady camera | Yes | 2.2 to 3.2 m, field of view 50 to 65 degrees, tests of the walls |
| Working graphics settings | Yes | Browser check, table below |
| Saves kept | Yes | Tests load saves of 1.0 to 1.5 |
| Gameplay kept | Yes | Missions, prices, people and coordinates have not changed; all tests of 1.5 pass |
| Performance tested | In software only | Tables above. **60 pictures a second were not proven** |

## What the picture is really made with

Three.js 0.188 over WebGL 2. In use: physically based materials with photographed colour, normals and roughness; high dynamic range with automatic exposure and film curve; one bounce of light and ambient occlusion from what the screen shows, daylight through windows; shadow maps of the sun; smoothing over time; fog with light shafts; clouds by ray marching; blended materials on the ground with height, wetness and puddles; instanced grass and trees with levels of detail; skinned people with morph targets, light through skin and hair cards; textures compressed to BC7 and BC5.

Not in use, because this engine does not have them: ray tracing, Nanite, Lumen, MetaHuman, DLSS or FSR 2 and later, strand hair, simulated cloth.

## Bugs found and fixed while testing

| # | What happened | Cause |
|---|---|---|
| 1 | Nobody had an iris; only the white of the eye was seen. Also in 1.5 | The shader enlarged the eye around a point mirrored from top to bottom |
| 2 | Hands of distant people were pulled out | Some meshes were packed with three bone weights instead of four |
| 3 | Black and coloured patches on coats, shirts and collars. Also in 1.5 | The dye of a neighbour on the picture was taken instead of the neighbour on the body |
| 4 | Torn neckline and loose ring on Miriam's dress. Also in 1.5 | Thin lace did not survive the 3D scan; the dress was made anew |
| 5 | Subtitles lay over the first answer | A rule for the loading line also applied to conversations |
| 6 | Collars of coats and of the barman looked torn, with a pale piece hanging in front of the neck. Also in 1.5 | The chin of the person in the body scan had been left in the model |
| 7 | The face of the other person was a little out of focus on High and above. Also in 1.5 | Focus was measured to the feet instead of the depth of the face |
| 8 | Dr. Vale had a smooth lid on his forehead | The hair tool read its picture upside down and did not see that he is bald |
| 9 | Lamp glass was blue by day, a pipe hung beside rain barrels | Reflection of the sky; a leftover part |

## Not done or not tested

- Frame rate, graphics memory and heat on real hardware; any run on Windows; Firefox, Safari, phones; a 4K screen.
- A long session by a person. The long runs were scripted.
- Boardwalks with steps of different height: the floor of the simulation is flat there, and changing it would change the rules of the game. Only the edge and the boards vary.
- A studio logo in the opening, and control by gamepad.
- Unique faces for all residents: eighteen heads and eight bodies are varied by build, skin, hair and clothes.
- Deer and cattle are still simple shapes. Clouds look blocky at some angles. Some hats sit a little high, some shirt collars have ragged edges.

## Changed files

Against 1.5 (95 new, 65 changed, 0 removed).

**New**

- `brand`: icon-1024.png, icon-small.svg, icon.svg, logo-dark-3000.png, logo-dark.svg, logo-light-3000.png, logo-light.svg, logo-minimal-1500.png, logo-minimal.svg, logo-mono-3000.png, logo-mono.svg, logo-primary-3000.png, logo-primary.svg, logo-transparent-3000.png, logo-transparent.svg
- `docs`: QA_v1.5.md, QA_v1.6.md
- `docs/screenshots`: v15-compare.webp, v15-forest.webp, v15-hero.webp, v15-night.webp, v15-people.webp, v15-plains.webp, v15-rider.webp, v15-river.webp, v15-saloon-front.webp, v15-saloon.webp, v15-sky.webp, v15-street.webp, v15-sunset.webp, v16-compare.webp, v16-hud.webp, v16-loading.webp, v16-menu.webp, v16-night.webp, v16-people.webp, v16-rider.webp, v16-road.webp, v16-saloon.webp, v16-street.webp, v16-talk.webp, v16-title.webp
- `public/art`: canyon.webp, hero.webp, icon.svg, intro.webm, logo.webp, mountain.webp, paper.webp, railroad.webp, ranch.webp, river.webp, saloon.webp, town.webp
- `public/people`: hair11.webp, hair12.webp, hair13.webp, hair14.webp, hair15.webp, hair16.webp, hair17.webp, hairn11.webp, hairn12.webp, hairn13.webp, hairn14.webp, hairn15.webp, hairn16.webp, hairn17.webp, head11.webp, head12.webp, head13.webp, head14.webp, head15.webp, head16.webp, head17.webp
- `src/app`: scenes.ts
- `src/render`: roads.ts
- `src/ui`: Loading.ts, MiniMap.ts, Opening.ts
- `tools`: lite.mjs
- `tools/scans`: bake.py, beast.py, beast2.py, body.py, cards.py, com.py, export.py, hair.py, hats.py, head.py, mh.py, regions.py, tmpl.py, wrap.py

**Changed**

- `(root)`: CHANGELOG.md, README.md, index.html, package-lock.json, package.json
- `desktop`: README.txt, builder.cjs, files.cjs, icon.ico, icon.png, installer.nsi, main.cjs, preload.cjs, sidebar.bmp
- `docs`: ART_BIBLE.md, ASSET_MANIFEST.md, DEPLOYMENT.md, GRAPHICS_v1.5.md, MIGRATION.md, PLAYER_GUIDE.md, WINDOWS.md
- `e2e`: desktop.mjs, immersive.mjs, people.mjs, smoke.mjs, soak.mjs
- `public`: licence.txt
- `public/people`: body5.webp, body6.webp, cast.bin, cast.json, relief6.webp, zones.png
- `public/props`: props.bin
- `scripts`: desktop.mjs, single-file.mjs
- `src/app`: App.ts, Audio.ts, Settings.ts, debug.ts
- `src/content`: npcs.ts
- `src/core`: platform.ts
- `src`: main.ts, state.ts
- `src/render`: Effects.ts, Renderer.ts, WorldView.ts, air.ts, dressing.ts, facade.ts, flora.ts, geo.ts, material.ts, people.ts, photos.ts, post.ts, props.ts, scans.ts, vegetation.ts
- `src/tests`: l10n.test.ts
- `src/ui`: Hud.ts, Screens.ts, dom.ts, map.ts, styles.css

## Windows files

Built on Linux, unsigned, **not run on Windows**. The desktop shell with this build was checked on Linux.

| File | Size | SHA-256 |
|---|---|---|
| TheLastFrontier-Setup-v1.6-x64.exe | 204,457,582 | 588fb17f6e4dbca938733e76e7e6f1a7665490e87e9983084eec5dccfd789aac |
| TheLastFrontier-Portable-v1.6-x64.zip | 242,799,234 | bd60590c14434be0b062ac52d44a6245aa1dd1aadfa607a14cada5d4d330a913 |

Under Wine 9 the setup installed silently, its files are identical to those of the portable version, and the uninstaller removed the folder and the shortcut. The game itself was not started there.
