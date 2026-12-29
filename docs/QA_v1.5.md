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
| Vitest | 257 of 257 | @VT |
| Browser checks | 9 parts, all passed | @E2E |
| Twenty conversations (live) | 10 of 10 | @PPL |
| Speech, piano and rooms (live) | 25 of 25 | @IMM |
| Desktop shell checks (Linux) | 20 of 20 | @DSK |
| Whole game | 62 MB | 98 MB |

New tests of 1.5: scanned meshes have bones only from the level of detail they are drawn with, every scanned object that the game asks for is in the file, horse and rider on the scanned horse, settings of single graphics parts survive a save.

## Performance

Counted at 640 × 360 with the clock at noon. Draw calls and triangles do not depend on the machine and include the shadow maps.

| Place | Calls Low / Medium / High / Ultra / Cinematic | Million triangles Low / Medium / High / Ultra / Cinematic |
|---|---|---|
| Last Ember | 290 / 383 / 447 / 507 / 619 | 1.16 / 1.90 / 2.54 / 3.86 / 4.76 |
| Hollow Bell saloon, evening | 265 / 462 / 548 / 616 / 656 | 1.28 / 2.86 / 3.61 / 4.93 / 5.26 |
| Copper Bend | 203 / 464 / 490 / 517 / 611 | 0.77 / 2.41 / 2.97 / 4.26 / 5.23 |
| Rivermark | 158 / 248 / 306 / 376 / 378 | 0.40 / 0.98 / 1.51 / 2.76 / 2.79 |
| Pine forest | 108 / 200 / 310 / 386 / 405 | 0.46 / 1.07 / 1.86 / 3.03 / 3.10 |
| Open plains | 142 / 282 / 341 / 443 / 474 | 0.37 / 1.08 / 1.53 / 2.80 / 3.02 |

In the main street High draws 447 calls instead of 618 in 1.4, and 2.54 instead of 1.84 million triangles.

**Frame rate on a real graphics card was not measured.** The software renderer needs seconds for a picture on High, which says nothing about a graphics card. The script's own work for one picture, without drawing, was 1.5 to 10.5 ms, measured while other checks ran on the same processor.

@MEM

@RIDE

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

@WIN
