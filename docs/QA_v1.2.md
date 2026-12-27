# QA report, version 1.2

Date: 27 December 2026. Environment: Linux, Node 22.24, Chromium from Playwright with software WebGL (SwiftShader), four processor cores. No real graphics card, phone, Firefox or Safari was available, and nobody has listened to the sound. The report for 1.1 is in [QA.md](QA.md).

## How to repeat

```bash
npm ci && npm run build
npm run test
npm run e2e                 # or one part: node e2e/smoke.mjs game | weapons | interface | edge | map | services | saves | sound | frontier
node e2e/soak.mjs 16        # sixteen minutes in a browser, after a build
```

Run at most three browser parts at once on four cores.

**Test** means the rules played without a browser through the same actions the interface calls. **Browser** means the production build in Chromium with real key and mouse events. **Screenshot** means a still picture looked at during development.

## Baseline and result

| | 1.1 (before) | 1.2 |
|---|---|---|
| Vitest | 104 of 104 | 162 of 162 |
| Browser checks | 8 parts, 96 checks, all passed | 9 parts, 110 checks, all passed |
| Long browser run | 12 min, 0 errors, 60 MB | 16 min, 0 errors, 54 MB throughout |
| Script size | 1009 kB (302 kB gzip) | 1250 kB (392 kB gzip) |
| Simulation step | 0.03–0.17 ms | 0.06–0.28 ms |
| Session start | 7–10 ms | 8 ms |
| Area | 1.6 × 1.6 km | 3.2 × 3.2 km |
| Buildings / open to enter | 51 | 279 / 96 |
| Streets with names | 0 | 48 |
| Named characters / residents | 40 / 47 | 82 / 184 |
| Main chapters / side stories / repeatable work | 9 / 7 / 1 | 19 / 25 / 8 |
| Shops / lodgings | 9 / 3 | 26 / 10 |

People present at midday, counted in the running simulation: Last Ember 56, Rivermark 33, Copper Bend 31, Slatewater 31, Juniper 26, Willow Crossing 23, Mercy 19.

**How the new story was tested.** All ten chapters were played to all four endings by a test that talks, examines and answers like a player, but is *placed* next to each goal instead of riding there. Encounters inside that test were cleared by the peaceful route; the three new encounters were fought separately with real shots. A separate test rides a loop through all seven towns. In the browser only the beginning of M10 was played. No person has played the story from start to finish.

## Performance

Draw calls and triangles at Low / Medium / High. Frame rate on a real graphics card was not measured.

| Place | 1.1 calls | 1.2 calls | 1.1 triangles | 1.2 triangles |
|---|---|---|---|---|
| Last Ember | 113 / 213 / 274 | 136 / 227 / 248 | 183k / 404k / 612k | 203k / 406k / 499k |
| Copper Bend | 75 / 109 / 114 | 69 / 129 / 133 | 198k / 315k / 355k | 127k / 275k / 320k |
| Gray Lantern Yards | 37 / 58 / 58 | 46 / 78 / 92 | 72k / 143k / 174k | 69k / 143k / 197k |
| Pineglass Ridge | 88 / 149 / 216 | 76 / 170 / 216 | 178k / 340k / 526k | 155k / 348k / 456k |
| Open country | 103 / 173 / 233 | 72 / 136 / 184 | 151k / 306k / 490k | 92k / 233k / 368k |
| Bellweather Farm | 88 / 165 / 180 | 76 / 138 / 147 | 273k / 616k / 1009k | 232k / 511k / 872k |

The larger towns cost about the same because blocks of buildings are built near the player and simplified or removed at a distance.

## Bugs found and fixed

| # | Reproduction | Cause | Verification |
|---|---|---|---|
| 1 | Walk to a room in a new inn; people never arrive | Room doorways narrower than one cell of the walking grid | Test reaches every bed, counter and work spot |
| 2 | Ride to Ambrose Farm for M11; the goal stays open at the roadside | The arrival circle did not include the farm's own road stop | Tests of three quests |
| 3 | Reach The People's Accord; its half fare was already granted in M14 | Same flag used twice | Test compares fares |
| 4 | Some objects of finished stories stood inside a warehouse or against a porch | Coordinates from before the final town layout | Test checks every one |
| 5 | The last answer in long conversations was cut off at 700 px height | Row height | Screenshot |
| 6 | "Stand up" was not shown while sitting | Prompt only looked at targets | Browser |

## Matrix F01–F62

| ID | Status | Evidence and limits |
|---|---|---|
| F01 | Pass | Same code base; IDs, coordinates and storage names unchanged; the older tests still pass |
| F02 | Pass | Build and browser checks without console errors |
| F03 | Pass | Tests: seven saves exported from the 1.0 and 1.1 code; browser: one of each imported |
| F04 | Pass | Test: a save in the middle of each of the 58 buildings of Last Ember lands on open ground in town |
| F05 | Pass | Tests of streets and junctions; screenshots |
| F06 | Pass | Test: every service and object in town is reached on foot from the road; people counted per town |
| F07 | Pass | Browser and tests |
| F08 | Pass | Test: every bed, counter, work spot and quest object inside is reachable. Browser: saloon, hotel, gunsmith and stage office. The other interiors were not entered in a browser |
| F09 | Pass | Screenshots |
| F10 | Pass | Screenshots of each town, not of each building |
| F11 | Pass | Test: riding from the old area into the new one |
| F12 | Pass | Test: ridden there; services tested |
| F13 | Pass | Test; browser: arrived by coach |
| F14 | Pass | Test, screenshot |
| F15 | Pass | Test, screenshot |
| F16 | Pass | Test: one connected graph |
| F17 | Pass | Test: loop out by Copper Bend and back by Slatewater |
| F18 | Pass | Browser |
| F19 | Pass | Test and screenshot |
| F20 | Pass | Browser: zoomed to street names, drawn from the same data as the streets |
| F21 | Pass | Tests |
| F22 | Pass | Browser with mouse, keyboard and emulated touch; no real phone |
| F23 | Pass | Tests |
| F24 | Pass | 266 against 87, unique IDs and names |
| F25 | Pass | Test |
| F26 | Pass | Test for the older farms; the new farms were counted and seen in stills only |
| F27 | Pass | Test: every one of the residents has at least four working options and no dead end; browser |
| F28 | Pass | Tests; browser: Miriam and Ada |
| F29 | Pass | Test and browser |
| F30 | Pass | Tests |
| F31 | Pass | Test and browser: sitting and standing, reading a timetable; test: every door, signpost and board answers. Doors of private houses do not open |
| F32 | Pass | Test over a simulated day |
| F33 | Pass | Test: Thomas Grove in two towns, never twice at once |
| F34 | Pass | Tests; the story test waits for people who are away |
| F35 | Pass | Tests for overlap and blocked people; not watched live for long |
| F36 | Pass | Screenshots and stride measurements, not video |
| F37 | Pass | Test: called, ridden and dismounted in each town |
| F38 | Pass | Test: Ward Gunsmith; browser: Calloway |
| F39 | Pass | Test: slept in nine lodgings, charged once, clock moved once |
| F40 | Pass | Test: each town has its own sounds; browser: number of loops constant. Not judged by ear |
| F41 | Pass | Test: M01–M09 to all four original endings. New conversations are optional |
| F42 | Pass | Test and browser |
| F43 | Pass | Test (placed at the goals); browser: start of M10 |
| F44 | Pass | Test (placed); the M13 encounter was also fought |
| F45 | Pass | Test (placed); an unnamed witness stays unnamed |
| F46 | Pass | Test (placed). M17 has no walking escort: the wagon waits at each stop, so it cannot be lost |
| F47 | Pass | Test (placed); the closing screen was seen as a screenshot |
| F48 | Pass | Test: four endings, each with at least three changes; original ending untouched |
| F49 | Pass | Test: saved and reloaded after every goal, each reward once |
| F50 | Pass | Test (placed): all 18 new side stories |
| F51 | Pass | Test: seven jobs done twice, abandoned once |
| F52 | Pass | Tests and browser reloads |
| F53 | Pass | Test and browser for the coach; test for the boat and the refusal rules |
| F54 | Pass | Measured above; services do not depend on quality |
| F55 | Pass | Measured in software rendering only, see Performance |
| F56 | Pass | Tests |
| F57 | Pass | Tests and browser |
| F58 | Pass | Test scans all text for Croatian; screens read by eye |
| F59 | Pass | Test: every reference, marker, shop, room and stop resolves |
| F60 | Pass | Browser: 16 minutes of automatic walking, riding, key presses and opening screens through Last Ember, Copper Bend, the northern woods and the Juniper highlands; 0 errors, 54 MB throughout. Random input, not a person playing, and no mission was completed in it |
| F61 | Pass | Tests on finished campaigns; browser on a finished 1.1 save |
| F62 | Pass | See ASSET_MANIFEST.md |

## Not run

- A complete playthrough by a person, or of M11 to M19 in a browser.
- Frame rate and memory on a real graphics card.
- Touch on a real device, Firefox, Safari, screen readers.
- Judging sound by ear; judging animation from moving pictures.
- A public deployment.

## Known limits

- Not every house can be entered: 96 of 279 buildings can. The others answer a knock.
- Upper floors are not enterable. Trains do not run.
- Hands, cloth and faces are simple; there are no recorded voices and no cutscenes with camera cuts.
- There are no children in the world, by choice.
