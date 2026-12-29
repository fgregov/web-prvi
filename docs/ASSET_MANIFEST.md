# Asset manifest, version 1.5

Everything the game shows or plays is in the project and in the packages. Nothing is fetched from another server at any time.

## Files in the game

| Asset | Size | Made with | Rights |
|---|---|---|---|
| `public/voice`: 5085 spoken lines in 72 packs, and `visemes.bin` with the lip shapes for each | 51.0 MB | Kokoro-82M v1.0, run offline (`tools/voice`). Lip shapes measured from the recordings by `tools/voice/visemes.py` | Model: Apache License 2.0. The voices are synthetic blends made for this game. No actor or other real person was recorded, imitated or cloned for it |
| `public/music`: six piano pieces with their note lists | 5.9 MB | Composed and played by `tools/music/compose.py` | Project. No existing tune, score or recording was used |
| `public/people`: eight bodies, eleven heads, six hats, hands, hair, with pictures of colour, relief and roughness (`cast.bin`, `body*`, `head*`, `hair*`, `relief*`, `hats`) | 21 MB with the horse | Pictures drawn with Higgsfield image models after the supplied cast sheets, turned into 3D scans with Trellis 2 on Higgsfield, then fitted to a clean face mesh, given UVs, bones, expressions and two levels of detail by `tools/scans` | Generated for this project from the owner's references. Face, eye, tooth and hand topology and part of the skin: MakeHuman assets, CC0 1.0 |
| `public/people/horse.*`: horse, saddle, bridle | in the line above | As above (`tools/scans/beast.py`, `beast2.py`) | As above |
| `public/people/animals.webp`: cattle and small animals | 0.5 MB | `tools/animals.py` from the supplied sheets 14 and 15 | Supplied by the project owner |
| `public/tex/s00–s23.webp`, `n00–n23.webp`: twenty-four tiling surfaces of 1024 px with normals and height | 11 MB | `tools/surfaces.py` from Poly Haven photographs; a few layers from `tools/materials.py` | Poly Haven: CC0 1.0. Others: project |
| `public/flora`: sixteen pictures of boughs, leaves, grass and flowers, with normals | 3.3 MB | `tools/flora` renders them from scanned Poly Haven plants | CC0 1.0 |
| `public/props`: forty-two scanned objects, one mesh file and a colour and a relief picture per material | 8.4 MB | `tools/props.py` from Poly Haven models, reduced and repacked | CC0 1.0 |
| `desktop/icon.*`, `desktop/sidebar.bmp` | 0.8 MB | `tools/icon/icon.py`; the setup picture is a screenshot of the game | Project |
| Buildings, trunks, other furniture, terrain, weapons, signs, map | none | Built in code at start-up (`src/render`) | Project |
| Footsteps, hooves, tools, weather, animals, card and glass sounds | none | Synthesised with Web Audio (`src/app/Audio.ts`) | Project |
| Text, names, story | in the script | Written for this project | Project |
| Zilla Slab, Alegreya Sans | in `dist/assets` | `@fontsource` packages | SIL Open Font License 1.1 |
| Three.js 0.188 | in the script | npm | MIT |
| Electron 45.8.2 with Chromium (Windows version only) | 330 MB installed | npm | MIT, BSD and others; full texts in `LICENSE.electron.txt` and `LICENSES.chromium.html` beside the program |

License texts ship in `public/licence.txt`. Each recorded line with speaker, text, length and file is listed in [voice-manifest.json](voice-manifest.json).

No art, map, font, icon, sound, music, voice or layout from a commercial game was used, and no character reproduces a real person.

## The four pictures supplied for 1.5

Two sheets of towns and rooms and two of the cast. They are references: mood, wear, density of things, faces and clothes were taken from them, and the picture generator saw them as references. None of them is shown in the game.

## The twenty supplied pictures

The original files are not in the repository (61 MB). The first sixteen characters of their SHA-256 identify them. Since 1.5 the people and the horse no longer use them; surfaces 16–20 were replaced by photographs. A picture is never shown in place of a model: people and animals are rigged 3D meshes that move, and environments are built geometry.

| File | Size | SHA-256 | Used for |
|---|---|---|---|
| 01_Main_Protagonist.png | 2.3 MB | `3d4937383d6f1ef7` | Elias: silhouette, clothing and face projected on the rigged 3D model |
| 02_County_Lawman.png | 2.6 MB | `31b6b7e860f6c2d5` | Law and older townsmen: model shape and texture |
| 03_General_Store_Proprietor.png | 2.5 MB | `d39756f0bcae1a57` | Shopkeepers and townswomen: model shape and texture |
| 04_Ranch_Hand.png | 2.4 MB | `fc63502c417cbcea` | Ranch hands and farmers: model shape and texture |
| 05_Blacksmith.png | 2.6 MB | `03667f6618ad9ee0` | Smiths and workers: model shape and texture |
| 06_Frontier_Settlement.png | 3.3 MB | `d8f215e92f313e4e` | Direction only: false fronts, porches, painted boards, wagon ruts |
| 07_Saloon_Interior.png | 2.8 MB | `1f594a901b89bf85` | Direction only: beams, wheel lamps, long bar, upright piano, warm light |
| 08_Sheriff_Office_Interior.png | 2.9 MB | `3d9a98ae004bd923` | Direction only: plaster over wainscot, cells, notice wall |
| 09_General_Store_Interior.png | 2.9 MB | `4f3336ac5ff59f29` | Direction only: filled shelves, counter, hanging lamp |
| 10_Ranch_Homestead.png | 3.6 MB | `7eeacf8c1d272be2` | Direction only: barns, pens, windmill, fenced yard |
| 11_Mountain_Forest_River.png | 3.4 MB | `2976e5c394b8c7e5` | Direction only: conifers, boulders, river edge |
| 12_Arid_Canyon_Rural_Road.png | 3.6 MB | `f486fac505d346ac` | Direction only: red strata, sage, sandy road |
| 13_Railway_Outpost.png | 3.2 MB | `25bc77679311cb36` | Direction only: depot, water tank, telegraph line |
| 14_Riding_Horse.png | 2.5 MB | `b8868334fc42dc06` | Horses: coat, face and tack projected on the 3D model |
| 15_Ranch_Cattle.png | 2.7 MB | `e37a7e72f03a55c5` | Cattle: coat pattern projected on the 3D model |
| 16_Weathered_Timber.png | 3.3 MB | `74d5c795c3f8ced4` | Surface layer: boards, siding, shingles, floors |
| 17_Cracked_Saddle_Leather.png | 3.7 MB | `ac35b84a94e6671d` | Surface layer: saddles, belts, boots, book covers |
| 18_Dusty_Compacted_Earth.png | 4.0 MB | `9659c889b42458bc` | Surface layer: roads, yards, bare ground |
| 19_Weathered_Sandstone.png | 3.5 MB | `a9fc898a5151caf3` | Surface layer: rock, masonry, canyon walls |
| 20_Oxidized_Wrought_Iron.png | 2.9 MB | `575a4d7e1606ef71` | Surface layer: stoves, tools, hardware, weapons |

How each picture shows up in the game, and where it does not, is described in [ART_BIBLE.md](ART_BIBLE.md).

## Voice coverage

| Group | Lines | Recorded |
|---|---|---|
| Main story and Elias's answers in it | 388 | 388 |
| Named people, side stories, jobs, Elias's other answers | 938 | 938 |
| Residents, greetings, remarks in passing, opponents | 3759 | 3759 |

296 minutes in 19 voice profiles; 665 lines are Elias. Texts that contain a number or a name that is only known while playing are cut into sentences: the fixed sentences are spoken, the changing part is shown as a subtitle only. Notices, books and menus are not read aloud.
