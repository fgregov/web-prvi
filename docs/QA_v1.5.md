# QA report, version 1.5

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

| | 1.4 | 1.5 |
|---|---|---|
| Vitest | 257 of 257 | 263 of 263 |
| Browser checks | 9 parts, all passed | 9 parts, all passed |
| Twenty conversations (live) | 10 of 10 | 11 of 11 checks, twenty people |
| Speech, piano and rooms (live) | 25 of 25 | 25 of 25 |
| Desktop shell checks (Linux) | 20 of 20 | 20 of 20 |
| Whole game | 62 MB | 98 MB |

New tests of 1.5: scanned meshes have bones only from the level of detail they are drawn with, every scanned object that the game asks for is in the file, horse and rider on the scanned horse, settings of single graphics parts survive a save.

## Performance

Counted at 960 × 540 with a clear sky at noon. Draw calls and triangles do not depend on the machine and include the shadow maps.

| Place | Calls Low / Medium / High / Ultra / Cinematic | Million triangles, same order | Seconds for one picture in software, same order |
|---|---|---|---|
| Last Ember | 290 / 423 / 515 / 628 / 776 | 0.97 / 1.71 / 2.54 / 3.98 / 4.93 | 0.45 / 0.61 / 1.10 / 1.41 / 2.19 |
| Hollow Bell saloon, evening | 262 / 466 / 551 / 687 / 778 | 1.10 / 2.58 / 3.55 / 4.97 / 5.48 | 0.34 / 0.86 / 1.29 / 2.57 / 2.31 |
| Copper Bend | 203 / 464 / 493 / 541 / 661 | 0.63 / 2.06 / 2.83 / 4.15 / 5.20 | 0.22 / 0.48 / 0.69 / 1.18 / 1.63 |
| Rivermark | 158 / 247 / 308 / 398 / 438 | 0.37 / 0.92 / 1.51 / 2.75 / 2.87 | 0.13 / 0.28 / 0.61 / 1.03 / 1.09 |
| Pine forest | 108 / 198 / 309 / 396 / 462 | 0.46 / 1.07 / 1.86 / 3.03 / 3.17 | 0.17 / 0.60 / 1.58 / 3.25 / 2.97 |
| Open plains | 142 / 282 / 342 / 467 / 536 | 0.37 / 1.09 / 1.55 / 2.83 / 3.07 | 0.13 / 0.34 / 0.57 / 1.08 / 1.14 |

In the main street High draws 515 calls instead of 618 in 1.4, and 2.54 instead of 1.84 million triangles.

**Frame rate on a real graphics card was not measured.** The software renderer needs seconds for a picture on High, which says nothing about a graphics card. The script's own work for one picture, without drawing, was 1.6 to 11.8 ms.

### Memory

| | Low | Medium | High | Ultra | Cinematic |
|---|---|---|---|---|---|
| Graphics memory, pictures and meshes, computed from what the game sends | 249 MB | 501 MB | 922 MB | 1.8 GB | 1.8 GB |
| Script memory after three rounds through six places, after clean-up | 217 MB | 211 MB | 254 MB | 547 MB | 615 MB after two rounds |

The screen buffers come on top: at 1920 × 1080 their size grows with the resolution and was not measured. The numbers did not grow from round to round. On Ultra and Cinematic the page still held copies of pictures that had not been drawn during the measurement.

### Riding at a full gallop

Scripted, 13.5 m/s, 41 seconds into Last Ember and 41 seconds through the northern forest, without drawing:

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Nearest ground that was still missing | 120 m | 181 m | 254 m | 382 m |
| Nearest block of houses without detail | 84 m | 159 m | 196 m | 273 m |
| Pictures with a hole in the ground within 25 m | 0 | 0 | 0 | 0 |
| Script work, half of the pictures below | 1.2 ms | 1.6 ms | 1.7 ms | 1.8 ms |
| Script work, 99 of 100 pictures below | 10.7 ms | 9.2 ms | 10.9 ms | 10.3 ms |
| Longest picture on the way | 39 ms | 40 ms | 61 ms | 25 ms |

So a few short hitches on the way into a town remain. The first picture after a jump to another place takes longer, 145 to 324 ms on High and Ultra, because the grass is laid out at once.

## Before and after

![1.4 on the left, 1.5 on the right](screenshots/v15-compare.webp)

Same place, hour, camera and level (High, 1280 × 720). The 1.4 pictures were taken from the 1.4 commit on the same day.

## The points of the request

| Point | Result | Evidence |
|---|---|---|
| Graphics engine analysed, flaws named | Done | [GRAPHICS_v1.5.md](GRAPHICS_v1.5.md), sections 1 and 3 |
| Change of engine | Proposal only, nothing migrated | Section 4 of the same file |
| Faces of people | Done for all, from eleven scanned heads | Pictures; close-ups of nine named people |
| Bodies and clothes of 1895 | Done, eight clothed bodies dyed per person | Pictures |
| Cloth, hair, coat tails | Springs on skirts, coat tails and hair | Test and picture sequences. No collision of cloth with cloth |
| Hands holding objects, sitting, piano, cards | Kept from 1.4 on the new bodies | Tests of 1.4 pass |
| Horse | Scanned, with the gaits of 1.4 | Tests of the order of hooves and of planted hooves pass |
| Sky, clouds, moon, stars, dusk | Done | Pictures by day, at sunset and at night |
| Ground, roads, ruts, puddles | Done | Pictures in dry weather and in rain |
| Plants | Done | Pictures |
| Towns | Partly | The main saloon was rebuilt; other houses got new materials, scanned goods and light on the plan of 1.4 |
| Saloon as the reference room | Done | Pictures by day and in the evening |
| Water | Done | Picture. Foam and splashes are simple |
| Particles | Partly | Dust, smoke of chimneys and fires, rain and river mist exist. No leaves in the wind, no splashes of mud, and the locomotive stands still without smoke |
| Presets and separate controls | Done | Test, browser check, table below |
| Higgsfield | Used for people and the horse as 3D scans, not as pasted photographs | [ASSET_MANIFEST.md](ASSET_MANIFEST.md) |
| Vertical slice | Last Ember: Elias, more than five different people, horse, street, saloon with interior, plants, day and night | Pictures. The methods were then used everywhere, because the whole county is built by the same code |

## Bugs found and fixed while testing

| # | What happened | Cause |
|---|---|---|
| 1 | Hands of distant people were pulled out into long sticks | The packed file had three bone weights per point where the game reads four |
| 2 | People who walked left a pale trail and were half transparent | Smoothing over time knew the movement of the camera and of Elias only. It now follows fourteen moving people, horses and carts, and drops old pixels that belong to another distance |
| 3 | Some guests of the saloon sat in the air beside their chair. Also in 1.4 | The way to the chair ended up to 1.2 m short and the person sat down there |
| 4 | Hair stuck out above the brim of felt hats | The crown is narrower than the scanned skull |
| 5 | Hair indoors shone white | The sun's gloss on hair ignored walls and shadow |
| 6 | Ears and lips glowed red against the light | Light through skin was too strong |
| 7 | Eyes were a bright, flat blue | The picture of the iris was used without shade |
| 8 | Lone crumbs of cloud hung in the sky | Clouds began at the faintest cover |
| 9 | Low was up to 1.6 times slower than in 1.4 in the software renderer | Distant people and scanned objects had no lighter mesh |
| 10 | After a lost and restored graphics context (a driver restart) people, objects, light of the sky and clouds stayed black | Released pictures were sent again without data, and maps that are drawn once were not drawn again |

The waiting times of the browser checks were raised from 12 to 40 seconds, because this version is slower to draw in software. One check looked for the setting "Ambient" and found the new "Ambient occlusion"; it now looks at what is visible.

## Not done or not tested

- Frame rate, graphics memory and heat on real hardware; any run on Windows; Firefox, Safari, phones.
- A long session by a person. The long runs were scripted.
- Motion capture. All movement is computed.
- Unique sculpted faces for all 613 people: eleven heads are varied by build, skin, hair, beard and clothes.
- Anything that this engine cannot do: see section 3 of [GRAPHICS_v1.5.md](GRAPHICS_v1.5.md).

## What would bring the most next

| Needed | Why |
|---|---|
| Ten to twenty more scanned heads and four to six more bodies, children of the frontier excepted | Residents share faces and coats |
| Motion capture of walking, sitting, drinking, talking (about 40 clips) | Computed movement is even, not personal |
| Scanned cow, dog, deer, chicken | They are still modelled shapes |
| Scanned doors, windows, balusters, wagons, stagecoach, locomotive | House parts and vehicles are built in code |
| A test on a Windows computer with a graphics card of 6 GB or more | No real frame rate exists yet |

## Windows files

Built on Linux, unsigned, **not run on Windows**. The desktop shell with this build was checked on Linux.

| File | Size | SHA-256 |
|---|---|---|
| `DustAndOath-Setup-v1.5-x64.exe` | 196 MB | `0ab2c0cd2bf15d5416f14c1786914dff09d1a8382d123d36a3c2ddf7e3ae8323` |
| `DustAndOath-Portable-v1.5-x64.zip` | 233 MB | `058f912a59e141e9ea08fba4eb224ba178b1f19eb42a36de0ef3ff385e58aac1` |
