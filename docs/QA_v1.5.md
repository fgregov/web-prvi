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
