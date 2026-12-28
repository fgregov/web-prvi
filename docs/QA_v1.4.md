# QA report, version 1.4

Date: 28 December 2026. Environment: Linux, Node 22.24, Chromium from Playwright with software WebGL (SwiftShader), four processor cores. **No Windows computer, real graphics card, phone, Firefox or Safari was available, and nobody listened to the sound.** Where a result depends on one of them, this report says so.

## How to repeat

```bash
npm ci && npm run build
npm run test
npm run e2e                 # or one part: node e2e/smoke.mjs game | weapons | interface | edge | map | services | saves | sound | frontier
npm run e2e:people          # twenty conversations: voices, answers, faces
npm run e2e:immersive       # speech, piano, rooms, a save in a new region
node scripts/desktop.mjs prepare && npm run e2e:desktop
```

Run at most two browser parts at once on four cores.

**Test**: rules and geometry without a browser. **Browser**: the production build in Chromium with real keys and mouse. **Live**: the same game code in Chromium, placed and measured by a script. **Picture**: screenshots looked at one by one.

## Result

| | 1.3 | 1.4 |
|---|---|---|
| Vitest | 217 of 217 | 257 of 257 |
| Browser checks | 9 parts, all passed | 9 parts, all passed |
| Twenty conversations (Live) | none | 10 of 10 |
| Speech, piano and rooms (Live) | 25 of 25 | 25 of 25 |
| Desktop shell checks (Linux) | 20 of 20 | 20 of 20 |
| Recorded lines | 3763 of 3763 | 5085 of 5085, each with lip shapes |
| Whole game | 50 MB | 62 MB |

The waiting times of the browser checks were raised, because this version is slower to draw in software (see Performance).

## The thirteen checks of the request

| Check | Result | Evidence |
|---|---|---|
| Conversations with at least 20 people | Pass | Live: 20 people of Last Ember, one after the other; the list is printed |
| Variety of voices and dialogue | Pass | Among the 20: 13 voices, 10 of 11 characters, 3 ages, 20 different first sentences, 18 different answers to a greeting. Test: twenty neighbours give twenty different conversations |
| Lips and speech | Pass, by measurement | Test: every recording has a track; lips close on b, m, p, purse on o, spread on e. Live: 20 of 20 faces moved while the voice played. Whether it convinces a person was judged from still pictures only |
| Walking, running, stopping | Pass | Test: planted feet, slopes, steps, turning on the spot, 60 s of random walking. Browser: walks, stops when the key is released |
| Horse at all speeds | Pass | Test: order of the hooves in walk, trot, canter and gallop, one sound per hoof. Browser: called, mounted, ridden 1 km. Picture sequences |
| People seated at tables | Pass | Test: hips on the seat, one person per place. Picture |
| Piano | Pass | Test: half of all pressing fingers are within 5 mm of the height of the key that sounds, and within 8 mm sideways. Picture: the arms are no longer twisted |
| Glasses, cards, bottles | Pass | Test: the hand is within 10 cm (palm centre) of the glass while lifting, the thumb within 4 cm of the cards, the barkeeper stays behind the bar and serves. Picture |
| Camera outside and inside | Pass | Picture: three distances; 24 kinds of room from the inside without open sky. Browser: through the saloon door |
| World loading while riding fast | Pass | Live, 13.5 m/s, below |
| Stability on High | Pass in software | Live: three rounds through six places without an error |
| Memory and frame rate | **Partly** | Memory measured. **Frame rate on a real graphics card was not measured** |
| Regressions | Pass | All older tests, all nine browser parts, and saves of 1.0, 1.1 and 1.2 |

## Performance

1280 × 720, software renderer. Draw calls and triangles do not depend on the machine; times do. Both columns include shadows.

| Place at noon | Calls Low / Medium / High / Ultra | Triangles Low / Medium / High / Ultra |
|---|---|---|
| Last Ember | 339 / 584 / 618 / 802 | 0.67 / 1.35 / 1.84 / 2.98 M |
| Hollow Bell saloon, evening | 272 / 618 / 709 / 838 | 0.73 / 1.69 / 2.24 / 3.26 M |
| Copper Bend | 242 / 436 / 497 / 576 | 0.41 / 0.95 / 1.48 / 2.48 M |
| Rivermark | 151 / 297 / 368 / 455 | 0.30 / 0.78 / 1.24 / 2.16 M |
| Pine forest | 100 / 192 / 304 / 395 | 0.27 / 0.65 / 1.25 / 2.18 M |
| Open plains | 135 / 246 / 313 / 435 | 0.30 / 0.63 / 1.08 / 2.04 M |

The script's own work for one picture, without drawing: 1.3 to 5 ms on Low to High. On the software renderer Low draws about a quarter slower than 1.3 in the main street. The other levels were not compared with 1.3 in time; Medium has about 1.5 times as many triangles there (1.35 instead of 0.88 M) and 1.5 times as many draw calls. A real graphics card does this work differently, so neither the old nor the new speed can be read from it. If a computer ran 1.3 on Medium with little to spare, start 1.4 on Low.

**Memory.** Script memory after a forced clean-up on High: 384 MB after the first round through six places, 264 MB after the second, 262 MB after the third, so nothing piles up. Before a clean-up the browser lets it grow to about 1 GB. Graphics memory added up from every texture and buffer the game creates in Last Ember: 153 MB on Low, 229 MB on Medium, 374 MB on High, plus the screen buffers.

**Riding.** 13.5 m/s for 41 seconds in a straight line. "Missing" is the nearest spot whose detail was not there yet.

| | Nearest missing ground | Nearest plain house block | Pictures with a hole within 25 m | Script time, median / 95 % |
|---|---|---|---|---|
| High, into Last Ember | 254 m | 182 m | 0 of 2489 | 1.5 / 5.0 ms |
| High, northern forest | 259 m | 196 m | 0 of 2489 | 1.5 / 3.4 ms |
| Ultra, into Last Ember | 382 m | 245 m | 0 of 2489 | 1.8 / 5.8 ms |
| Ultra, northern forest | 372 m | 274 m | 0 of 2489 | 2.8 / 8.5 ms |

## Bugs found and fixed

| # | What happened | Cause | Checked by |
|---|---|---|---|
| 1 | The pianist's arms were twisted | Hands were placed without regard to elbows and wrists | Test, Picture |
| 2 | Seated people held nothing; glasses and cards floated | Things were drawn at fixed spots of the table | Test, Picture |
| 3 | Country and houses appeared in front of a rider on High | Everything was built when it was reached, in one piece | Live, table above |
| 4 | Development build: a block of the town was rebuilt for ever while the player stood still, up to 5 ms per picture | A finished job was started again by a choice made just before it finished | Live: no rebuild in three seconds of standing |
| 5 | Development build: saves of 1.0 to 1.2 failed their checksum | The new block was added before the check | Tests with twelve real saves |
| 6 | The first sentence of a new game could be silent | The list of recordings was loaded after the start | Live |
| 7 | Pebbles in the grass had 120 triangles each | The far boulder was used for them | Medium has 0.24 M triangles less |
| 8 | Wide open mouths showed the inside of the head; bare heads were flat on top; neckerchiefs cut through blouses | The hollow behind the lips was too narrow; heads measured under a hat end there; one ring for all necks | Picture |

## Not done or not tested

- Frame rate, graphics memory and heat on real hardware; any run on Windows; Firefox, Safari, phones.
- Listening. Volume, direction, walls and room sound were checked by numbers.
- A long session by a person. The long runs were scripted.
- Photographed 4K materials, scanned characters, motion capture, recorded actors: none were supplied. What the game does without them is described in [ART_BIBLE.md](ART_BIBLE.md).
- True refraction in glass, reflections of the street in windows and puddles, cloth other than coats and skirts.

## Windows files

Built on Linux with electron-builder from the commit that this report belongs to.

| File | Bytes | SHA-256 |
|---|---|---|
| DustAndOath-Setup-v1.4-x64.exe | 168,431,775 | f84e372d2ddc9b3e498f6ef0270d905a7026d12f56949036e07421ab8410c0f2 |
| DustAndOath-Portable-v1.4-x64.zip | 204,586,413 | ca091aa6bf6824983e2c44c5298fa9d18810bd66d4dcb990f08976455a961d66 |

- The setup installed silently under Wine 9 into a folder (372 MB), and all 19 files that both packages share are identical byte for byte. The uninstaller removed the folder.
- The game itself does not start under Wine here, so **no part of the Windows program was played**. The same shell passed its 20 checks with the Linux build of Electron.
- The files are not signed; Windows may show a notice about an unknown publisher.
