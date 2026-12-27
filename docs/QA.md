# QA report, version 1.1

Date: 27 December 2026. Environment: Linux, Node 22.24, Chromium from Playwright 1.63 with software WebGL (SwiftShader), four processor cores. No real graphics card, phone, Firefox or Safari was available, and nobody has listened to the sound.

## How to repeat

```bash
npm ci && npm run build
npm run test
npm run e2e                 # or one part: node e2e/smoke.mjs game | weapons | interface | edge | map | services | saves | sound
node e2e/soak.mjs 12        # twelve minutes in a browser, after a build
```

The browser checks need the `playwright` package with Chromium. It is not a project dependency; if installed globally, use `NODE_PATH=$(npm root -g) npm run e2e`. Run at most three parts at once on four cores, because software rendering is slow enough to cause false timeouts.

**Test** below means the rules played without a browser: an automatic player walks, rides, shoots and talks through the same actions the interface calls. **Browser** means the production build in Chromium with real key and mouse events.

## Baseline and upgrade

| | 1.0 (before) | 1.1 |
|---|---|---|
| Vitest | 51 of 51 | 104 of 104 |
| Browser checks | 4 parts, all passed | 8 parts, 96 checks, all passed |
| Long browser run | 10 min, 0 errors, 35 MB | 12 min, 0 errors, 60 MB throughout |
| Script size | 867 kB (251 kB gzip) | 1009 kB (302 kB gzip) |
| Simulation step | 0.01–0.05 ms | 0.03–0.17 ms |
| Session start | 8 ms | 7–10 ms |
| People in Last Ember at midday | about 10 story characters | at least 24 |

**The whole campaign was not played in a browser.** All four routes M01–M09 pass as tests; in the browser the start of the game up to the envelope stage was played.

## Performance

Draw calls and triangles at Low / Medium / High. Frame rate on a real graphics card was not measured.

| Place | 1.0 calls | 1.1 calls | 1.0 triangles | 1.1 triangles |
|---|---|---|---|---|
| Last Ember | 193 / 384 / 433 | 113 / 213 / 274 | 117k / 251k / 383k | 183k / 404k / 612k |
| Copper Bend | 132 / 193 / 198 | 75 / 109 / 114 | 175k / 273k / 303k | 198k / 315k / 355k |
| Gray Lantern Yards | 79 / 110 / 110 | 37 / 58 / 58 | 62k / 120k / 137k | 72k / 143k / 174k |
| Pineglass Ridge | 116 / 243 / 302 | 88 / 149 / 216 | 154k / 292k / 430k | 178k / 340k / 526k |
| Open country | 108 / 228 / 289 | 103 / 173 / 233 | 101k / 215k / 378k | 151k / 306k / 490k |
| Bellweather Farm (new) | | 88 / 165 / 180 | | 273k / 616k / 1009k |

Draw calls fell because people and buildings are merged into fewer meshes. Triangles rose with the new models. High at Bellweather Farm is the heaviest view.

## Bugs

| # | Reproduction | Cause | Change | Verification |
|---|---|---|---|---|
| 1 | Open a long dialog in a window 540 px high; the lower buttons are out of reach (1.0) | The overlay grid row grew with its content, so `max-height: 100%` had no limit | Fixed grid row on the overlay | Browser at 960×540 and 1024×640 |
| 2 | Look at the minimap; north is marked "S" (1.0, from Croatian) | Letter drawn on canvas, missed by translation | "N" | Screenshot |
| 3 | Turn captions on and trigger an alarm; Croatian text appears | Caption table was outside the language test | Translated, test word list extended | Test |
| 4 | Sit guests in the saloon and look at a chair by the wall; a guest stands on the seat | Residents whose pose was "stand" were not matched to the chair they used | Chair check includes that pose | Screenshot of the same scene |
| 5 | The inventory named the wrong quick key for a weapon | It used the order of ownership, not the quick slots | Reads the quick slots | Browser |
| 6 | High quality in Last Ember drew 1.36 million triangles | A whole cornfield 300 m away was drawn and shadowed at full detail | Fields split into 11 m tiles, simple plants at distance | 612k after the change |
| 7 | On a narrow portrait screen HUD parts overlapped | Layout made for landscape | Separate portrait layout | Screenshots at 390×844, with and without touch controls |

Bugs 3 to 7 were found and fixed during development of 1.1. During testing, six parallel browser parts overloaded the machine and produced false timeouts; the checks passed when run three at a time.

## Matrix U01–U57

| ID | Status | Evidence and limits |
|---|---|---|
| U01 | Pass | Browser: the game starts with the same title flow, story start and stage names; storage names unchanged |
| U02 | Pass | `npm run build` finishes without errors |
| U03 | Pass | Tests: four saves exported from the 1.0 code; browser: one of them imported |
| U04 | Pass | Test: converted twice, second pass changes nothing |
| U05 | Pass | Test scans all text for Croatian letters and words; screens and error messages also read by eye. Not every error was triggered in the browser |
| U06 | Pass | Tests: all four routes from M01 to M09 with unchanged quest IDs |
| U07 | Pass | Screenshots of every settlement and most wild places reviewed |
| U08 | Pass | Tests: every enterable building is reached from the street, every room has a reachable bed; browser: walking into the saloon. Upper floors are not enterable |
| U09 | Pass | Tests: strides match distance covered. Movement on slopes was seen only in still pictures |
| U10 | Pass | Code sweeps for walls; checked in still pictures indoors and beside walls, not in continuous play by a person |
| U11 | Pass | Screenshots of walking, sitting, drinking, hoeing, carrying, standing |
| U12 | Pass | Test: people do not stand inside one another; one person per spot. There is no visible waiting line, people choose another spot |
| U13 | Pass | Test and browser: whistle, answer, arrival, or a reason for refusal |
| U14 | Pass | Test: one transition, each cue once, only one rider; browser: mounted with F |
| U15 | Pass | Test: dismounting beside a wall never lands inside it |
| U16 | Pass | Test: gait follows speed; hoof sounds are triggered by leg phase |
| U17 | Pass | Test: every surface makes its own single sound event; browser: wooden bridge gives wood hoofbeats. Not judged by ear |
| U18 | Pass | Test: riding for 60 s in eight directions stays on valid ground; turning tightens at low speed |
| U19 | Pass | Tests: mounted 1.0 save and a save during mounting restore one rider and one horse |
| U20 | Pass | Test and browser: six ambient beds before and after repeated loading |
| U21 | Pass | Browser: settings persist, mute stops new sounds; test: category gains |
| U22 | Pass | Browser, mouse and emulated touch |
| U23 | Pass | Browser: M, Esc and Close |
| U24 | Pass | Test: the whole county fits at every tested size; screenshot reviewed |
| U25 | Pass | Browser: wheel, drag and emulated pinch |
| U26 | Pass | Browser: hotel details and waypoint; test: every service has a marker |
| U27 | Pass | Test: map and world coordinates agree for every place, zoom and size |
| U28 | Pass | Browser: distance shown in the HUD; test: cleared on arrival |
| U29 | Pass | Browser: opened with a drawn weapon, no shot, no round used, no alarm |
| U30 | Pass | Test: at least 24 people in Last Ember at midday, farms at their targets. Cost is listed under Performance |
| U31 | Pass | Test: a resident followed for a day uses several jobs and places |
| U32 | Pass | Screenshots of fields, orchard and ranch with workers and animals |
| U33 | Pass | Test |
| U34 | Pass | Test: a resident trapped in a wall gets out or is set down at the goal |
| U35 | Pass | Test: a story character away from the usual place keeps the marker and conversation |
| U36 | Pass | Test: night empties the street and morning fills it; sleep moves the clock once |
| U37 | Pass | Browser and test |
| U38 | Pass | Test: no money, danger, occupied room; money unchanged |
| U39 | Pass | Test; browser: slept from 22:00 to 07:00 in a rented bed |
| U40 | Pass | Test: one charge, one time step, saved stay restored. The browser was not killed in the middle of sleeping; sleep is a single synchronous step |
| U41 | Pass | Browser and test |
| U42 | Pass | Test |
| U43 | Pass | Test |
| U44 | Pass | Test: only played time counts, steps are capped; browser: pause and lost focus stop the clock. The page was not left in the background for minutes |
| U45 | Pass | Test: slower recovery and nothing blocked; status in the HUD and on the condition page |
| U46 | Pass | Browser and test |
| U47 | Pass | Browser: equipped at the counter and shown in the HUD |
| U48 | Pass | Test |
| U49 | Pass | Test |
| U50 | Pass | Test |
| U51 | Pass | Test with 1.0 saves: weapons, rounds and the weapon in hand kept |
| U52 | Pass | Test: repeated events pay once |
| U53 | Pass | Measured, see Performance; story characters appear in all presets |
| U54 | Pass | Browser: repeated loads do not duplicate interface, audio beds or people |
| U55 | Pass | Browser: 12 minutes of automatic walking, riding, talking and opening screens in Last Ember, Tanner Ranch and the northern woods; 0 console errors, memory steady at 60 MB, 109–112 page elements. Only layout and page-header changes were made afterwards. A person did not play |
| U56 | Pass | Browser: static server on the sub-path `/igra/`, no external requests. Not deployed publicly |
| U57 | Pass | See ASSET_MANIFEST.md; everything outside the listed packages is generated by project code |

Invariants (whole nonnegative money, one rider per horse, no duplicate reward, weapon, person, room or spot, values within limits, no map input reaching combat, food and rest tied to played time) are covered by the tests above.

## Not run

- Frame rate and memory on a real graphics card.
- Touch controls on a real device; only emulated touch.
- Firefox, Safari and screen readers.
- Judging the sound by ear.
- A complete campaign by a person or in a browser.
- A public deployment.

## Known limits

- Movement and animation quality was judged from still pictures and measured strides, not from video or play by a person.
- Characters are stylized low-poly. Hands and cloth are not simulated.
- Pointer lock does not work inside a sandboxed iframe without permission. The game says so and switches to dragging.
- Without persistent storage, saves disappear when the page closes. The game warns and offers export.
