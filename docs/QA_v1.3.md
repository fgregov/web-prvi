# QA report, version 1.3

Date: 27 December 2026. Environment: Linux, Node 22.24, Chromium from Playwright with software WebGL (SwiftShader), four processor cores. **No Windows computer, real graphics card, phone, Firefox or Safari was available, and nobody has listened to the sound.** Reports for older versions: [1.2](QA_v1.2.md), [1.1](QA.md).

## How to repeat

```bash
npm ci && npm run build
npm run test
npm run e2e                 # or one part: node e2e/smoke.mjs game | weapons | interface | edge | map | services | saves | sound | frontier
npm run e2e:immersive       # speech, piano, rooms, a save in a new region
node scripts/desktop.mjs prepare && npm run e2e:desktop    # the desktop shell
node e2e/soak.mjs 16        # sixteen minutes in a browser
```

Run at most three browser parts at once on four cores.

**Test**: the rules played without a browser through the same actions the interface calls. **Browser**: the production build in Chromium with real keys and mouse. **Live**: the same game code in Chromium, placed and measured by a script, with real audio decoding. **Screenshot**: a still picture that was looked at. **Desktop**: the packaged application folder in Electron 45 on Linux. **Wine**: the Windows files in Wine 9 on Linux, which is not Windows.

## Baseline and result

| | 1.2 (before) | 1.3 |
|---|---|---|
| Vitest | 162 of 162 | 217 of 217 |
| Browser checks | 9 parts, all passed | 9 parts, 119 checks, all passed |
| Live checks of speech, piano and rooms | none | 25 of 25 |
| Desktop shell checks | none | 20 of 20 on Linux |
| Long browser run | 16 min, 0 errors | 16 min, 0 errors |
| Script size | 1250 kB (392 kB gzip) | 1399 kB (445 kB gzip) |
| Whole game | 1.4 MB | 50 MB, of which 42 MB speech |
| Simulation step, average | 0.06–0.28 ms | 0.04–0.29 ms |
| Area | 3.2 × 3.2 km | 6.4 × 6.4 km |
| Places / landmarks / roads added | 25 / 15 | 62 / 43 / 23 |
| Buildings / open to enter | 279 / 96 | 323 / 136 |
| People | 266 | 613 |
| Main chapters / side stories / repeatable work | 19 / 25 / 8 | 19 / 31 / 11 |
| Shops / lodgings | 26 / 10 | 32 / 16 |
| Recorded lines | 0 | 3763 of 3763 |

## Population

Distinct people counted in the running simulation in clear weather. Nobody is counted twice, and hidden people are not counted. High and Medium have the same residents.

| Place | Outdoors 10:30 | Indoors 10:30 | Outdoors 15:00 | Outdoors 10:30, Low quality |
|---|---|---|---|---|
| Last Ember | 64 | 26 | 63 | 56 |
| Copper Bend | 58 | 10 | 57 | 50 |
| Rivermark Landing | 58 | 13 | 56 | 50 |
| Slatewater Junction | 53 | 16 | 55 | 44 |
| Willow Crossing | 55 | 3 | 54 | 49 |
| Juniper Reach (smaller) | 40 | 7 | not measured | not measured |
| Mercy Station (smaller) | 29 | 8 | not measured | not measured |

In the evening the saloons hold 21 (Last Ember), 16 (Copper Bend), 17 (Rivermark) and 18 people (Slatewater). Numbers vary by a few people with the moment and the state of the game. The F3 overlay in development shows the live census.

## Performance

1280 × 720, software renderer, four cores. Draw calls and triangles do not depend on the machine; times do. **Frame rate on real hardware was not measured**, so the target of 45–60 FPS is neither confirmed nor refuted.

| Place | Calls Low / Medium / High | Triangles Low / Medium / High |
|---|---|---|
| Last Ember | 162 / 384 / 422 | 256k / 878k / 1057k |
| Copper Bend | 240 / 374 / 408 | 335k / 617k / 820k |
| Rivermark | 213 / 329 / 362 | 293k / 587k / 695k |
| Slatewater | 201 / 328 / 369 | 318k / 588k / 814k |
| Willow Crossing | 87 / 302 / 333 | 151k / 572k / 704k |
| North Timberlands | 58 / 101 / 123 | 168k / 337k / 462k |
| River marsh | 61 / 103 / 137 | 145k / 231k / 335k |

The processor's share of one picture was 11–29 ms here, including the software driver. A simulation step averaged up to 0.29 ms and stayed under 1.5 ms in 99 of 100 cases. Start-up took 3.2 s. The page used 491 MB of script memory after visiting all seven places, clearly more than 1.2.

## Bugs found and fixed

| # | Reproduction | Cause | Verification |
|---|---|---|---|
| 1 | Look up in any building: sky | Roofs were hidden and rooms had no ceiling | Six rooms, four directions, noon and night: screenshots |
| 2 | Watch a card table: rounds almost never finish | Players got up when their schedule changed | Test plays whole rounds |
| 3 | Nobody at the piano: the picture stops with an error | Hands were drawn for an empty stool | Live |
| 4 | Low quality in Slatewater: 37 people outdoors | Low left out more than a fifth of the residents | Test asks for at least 40 in five towns |
| 5 | Brown stripes across tree trunks | Bark texture was turned | Screenshot |
| 6 | Close the Windows version right after changing a setting | Browser storage is written with a delay; it is now flushed before the window goes | Desktop |

Two failed browser checks were faults of the checks: they expected the other person's words at once, but Elias now speaks first.

## Matrix I01–I65

| ID | Result | Evidence |
|---|---|---|
| I01 | Pass | Same repository, story, IDs and storage name; pictures of 1.2 and 1.3 from the same eight spots in [screenshots](screenshots) |
| I02 | Pass | Build and Browser |
| I03 | Pass | Test with five saves made by 1.2, four by 1.1, and those by 1.0; Browser opens a 1.0 and a 1.1 save. Money, quests, ending, horse, items and place compared |
| I04 | Pass | People, animals and five surfaces come from the supplied files; [ASSET_MANIFEST.md](ASSET_MANIFEST.md) lists hashes |
| I05 | Pass | Screenshots from front, side and back, face, hands, walking. Hands and hair are simpler than in the picture |
| I06 | Pass | Test for unique people; Screenshot. Residents share five body models |
| I07 | Pass | Screenshots of five towns |
| I08 | Pass | Test that plants stay out of walls, roads and water; Screenshots. Mountains are low |
| I09 | Pass | Screenshots looking up in four directions; sky only through open doors and windows |
| I10 | Pass | Hotel, shop, house, lodge and sheriff's office, as above |
| I11 | Pass | Screenshots along walls and ceilings; the camera stops at the inner shell. Not every one of the 136 rooms was looked at |
| I12 | Pass | Browser walks through the saloon door; Test reaches every open building from the street |
| I13 | Pass | Screenshots at 19, 20 and 22 h |
| I14 | Pass | Test: walking gathers speed over a step or two, running is faster; own movements for walk, run, trot, canter, gallop; picture sequences |
| I15 | Pass | Test: the player stops within a stride and turns the body instead of sliding backwards; steps follow the distance covered. Judged from picture sequences, not by a person playing |
| I16 | Pass | Feet placed on ground, porches and stairs; Test of 60 s of random walking without falling through |
| I17 | Pass | Same test; legs follow the real speed |
| I18 | Pass | Browser sits on a bench and gets up; Live has one person per place |
| I19 | Pass | Tests of mounting from both sides, interruption, dismounting beside a wall; Browser |
| I20 | Pass | Test: one sound per foot contact; Browser: steps sound only while walking |
| I21 | Pass | Live: Miriam's recording plays, the subtitle has the same words. Her voice profile is her own |
| I22 | Pass | Live: Elias says the chosen answer, then the right branch follows |
| I23 | Pass | All 388 lines of the main story are recorded; every line was generated from the game's own text. A sample of 135 recordings from all voices was transcribed by a small offline speech recogniser: 82 % of the words were right, with most errors in names. No person has listened |
| I24 | Pass | Live and Test: the sound ends, effects happen once |
| I25 | Pass | Live: voice files cut off; text stays, conversation goes on |
| I26 | Pass | Live: settings survive a reload |
| I27 | Pass | Live: heard in the evening, from the instrument |
| I28 | Pass | Live: volume 0.72 inside, 0.11 outside and dull, nothing at 100 m |
| I29 | Pass | Test and Live: music only while somebody sits and plays. **Hands follow the notes approximately, not finger by finger** |
| I30 | Pass | Live: piano and surroundings drop to 38 % during speech and return. Whether that is comfortable was not judged by ear |
| I31 | Pass | Test and Live: seated people, real cards, whole rounds, no stakes |
| I32 | Pass | Screenshot; Browser orders a meal at the counter of the inn, Live opens the bar conversation |
| I33 | Pass | Test and Live: 78 places taken by 78 people |
| I34 | Pass | Live: entered six times; one recording, no double person |
| I35 | Pass | 64 outdoors; table above |
| I36 | Pass | Four towns with 53 to 58; Juniper Reach 40, Mercy Station 29, reported as smaller places |
| I37 | Pass | Screenshots of several streets; Test finds work, talk, seats and walks in progress |
| I38 | Pass | Test follows residents through a day; one of them drives to another town and never exists twice |
| I39 | Not Run | Measured only with a software renderer; see Performance. No real graphics card |
| I40 | Pass | 6.4 × 6.4 km; six regions with 37 places |
| I41 | Pass | Test: a rider with real physics makes 43 stops at 34 places in three loops across the old border |
| I42 | Pass | The same rides discover the places; Test accepts, puts down, finishes and pays the six new stories and three new jobs once each |
| I43 | Pass | Tests and Browser of the map |
| I44 | Pass | Test of routes by road; Browser: the map fires no weapon |
| I45 | Pass | The loops return by other roads |
| I46 | Pass | Live: saved at Cold Spring, page reloaded, same place, money and discoveries |
| I47 | Pass | Tests play the first campaign and the Frontier Accord to all endings; Browser opens a finished campaign |
| I48 | Pass | Browser parts services and weapons; Tests |
| I49 | Pass | Live: six reloads and pauses leave one loop, one of everybody and no doubled sound |
| I50 | Pass | Numbers above; residents and services are present at every level |
| I51 | Pass | [ASSET_MANIFEST.md](ASSET_MANIFEST.md), `licence.txt` |
| I52 | Pass | Setup and portable folder built on Linux; see below |
| I53 | Pass | Names, sizes and sums below |
| I54 | Not Run | No Windows. Wine: installs, also into a folder with letters such as ž, for the current user |
| I55 | Not Run on Windows | Desktop: the shell refuses every network address and the game starts |
| I56 | Not Run on Windows | Desktop: a voice line and a piano piece are read from the package and decoded |
| I57 | Not Run on Windows | Same game files as the browser version |
| I58 | Not Run on Windows | Desktop: closing saves, the next start offers Continue |
| I59 | Pass | Desktop: a finished 1.2 save is imported with money, ending and quests; export and import share one format |
| I60 | Not Run on Windows | Wine: a second setup over the first replaces the files, keeps the save and leaves one entry, version 1.3.0 |
| I61 | Not Run on Windows | Desktop: full screen on and off answers. In Wine 9 no window opens with this Electron version, not even for an empty test program |
| I62 | Not Run on Windows | The portable zip has the same files as the setup; save location is documented |
| I63 | Pass in Wine | Uninstalling keeps saves and foreign files; deleting saves is a separate choice, off by default |
| I64 | Pass | Desktop: isolation, sandbox, ten functions, no paths, no network, no foreign pages. Self-reviewed; no outside audit |
| I65 | Pass | 16 minutes of walking, riding, screens and pauses in the production build at Low quality, driven by a script: no error, 116 MB of script memory at every reading (the browser reports it in coarse steps), no growing page. It stayed around Last Ember. Nobody has played for a long session by hand |

## Windows files

Built on Linux with Electron 45.8.2 from the web build of this version. The web files inside the package are identical to `dist/`.

| File | Bytes | SHA-256 |
|---|---|---|
| `DustAndOath-Setup-v1.3-x64.exe` | 155,383,099 | `ea8d1c546d8e13026d92e820fe58992697680bd7dbf5f4647a3eee130a378326` |
| `DustAndOath-Portable-v1.3-x64.zip` | 191,481,737 | `348a7526f44b7e4427bbdf895d2d4d9f260e6ba59ca67f11eac0adba08b04fd1` |

The files are not in the repository; `npm run build:windows` makes them again, with other sums because of time stamps. Installed size is about 360 MB. In Wine, setup, setup over an older copy, another folder and uninstall worked, and the installed files matched the portable ones.

Not signed. To finish the check on Windows: install on a clean Windows 10 or 11 computer, unplug the network, play and talk in the saloon, close, start again, install a second time over it, and uninstall.
