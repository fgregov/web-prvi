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
| Browser checks | 9 parts, all passed | @@E2E@@ |
| Twenty conversations (live) | 11 of 11 | @@PEOPLE@@ |
| Speech, piano and rooms (live) | 25 of 25 | @@IMM@@ |
| Desktop shell checks (Linux) | 20 of 20 | @@DESK@@ |
| Whole game | 98 MB | @@SIZE@@ |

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

@@PERF@@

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
| Faces | Better | Seven new heads, eyes with irises. Residents without a name still share ten heads |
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
| 6 | Lamp glass was blue by day, a pipe hung beside rain barrels | Reflection of the sky; a leftover part |

## Not done or not tested

- Frame rate, graphics memory and heat on real hardware; any run on Windows; Firefox, Safari, phones; a 4K screen.
- A long session by a person. The long runs were scripted.
- Boardwalks with steps of different height: the floor of the simulation is flat there, and changing it would change the rules of the game. Only the edge and the boards vary.
- A studio logo in the opening, and control by gamepad.
- Unique faces for all residents: eighteen heads and eight bodies are varied by build, skin, hair and clothes.
- Deer and cattle are still simple shapes. Clouds look blocky at some angles. Some hats sit a little high, some shirt collars have ragged edges.

## Changed files

@@FILES@@

## Windows files

Built on Linux, unsigned, **not run on Windows**. The desktop shell with this build was checked on Linux.

| File | Size | SHA-256 |
|---|---|---|
@@WIN@@
