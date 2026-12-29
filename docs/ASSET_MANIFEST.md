# Asset manifest, version 1.6

Everything the game shows or plays is in the project and in the packages. Nothing is fetched from another server at any time.

## Files in the game

| Asset | Size | Made with | Rights |
|---|---|---|---|
| `public/voice`: 5085 spoken lines in 72 packs, and `visemes.bin` with the lip shapes for each | 51.0 MB | Kokoro-82M v1.0, run offline (`tools/voice`). Lip shapes measured from the recordings by `tools/voice/visemes.py` | Model: Apache License 2.0. The voices are synthetic blends made for this game. No actor or other real person was recorded, imitated or cloned for it |
| `public/music`: six piano pieces with their note lists | 5.9 MB | Composed and played by `tools/music/compose.py` | Project. No existing tune, score or recording was used |
| `public/people`: eight bodies, eighteen heads, six hats, hands, hair, with pictures of colour, relief and roughness (`cast.bin`, `body*`, `head*`, `hair*`, `relief*`, `hats`) | 32 MB with the horse | Pictures drawn with Higgsfield image models after the supplied cast sheets, turned into 3D scans with Trellis 2 on Higgsfield, then fitted to a clean face mesh, given UVs, bones, expressions and two levels of detail by `tools/scans` | Generated for this project from the owner's references. Face, eye, tooth and hand topology and part of the skin: MakeHuman assets, CC0 1.0 |
| `public/people/horse.*`: horse, saddle, bridle | in the line above | As above (`tools/scans/beast.py`, `beast2.py`) | As above |
| `public/people/animals.webp`: cattle and small animals | 0.5 MB | `tools/animals.py` from the supplied sheets 14 and 15 | Supplied by the project owner |
| `public/tex/s00–s23.webp`, `n00–n23.webp`: twenty-four tiling surfaces of 1024 px with normals and height | 11 MB | `tools/surfaces.py` from Poly Haven photographs; a few layers from `tools/materials.py` | Poly Haven: CC0 1.0. Others: project |
| `public/flora`: sixteen pictures of boughs, leaves, grass and flowers, with normals | 3.3 MB | `tools/flora` renders them from scanned Poly Haven plants | CC0 1.0 |
| `public/props`: forty-two scanned objects, one mesh file and a colour and a relief picture per material | 8.4 MB | `tools/props.py` from Poly Haven models, reduced and repacked | CC0 1.0 |
| `desktop/icon.*`, `desktop/sidebar.bmp` | 0.8 MB | drawn as vectors (`brand/icon.svg`); the setup picture is the opening portrait listed below | Project |
| Buildings, trunks, other furniture, terrain, weapons, signs, map | none | Built in code at start-up (`src/render`) | Project |
| Footsteps, hooves, tools, weather, animals, card and glass sounds | none | Synthesised with Web Audio (`src/app/Audio.ts`) | Project |
| `public/art`: logo, eight loading and title pictures, paper, opening film | 4.9 MB | Pictures and film made with Higgsfield (list below), then graded and cropped; the logo is drawn from the Old Standard letters with wear added by script | Generated for this project |
| `brand`: logo in seven versions and the icon | not in the game | SVG and PNG of the same drawing | Project |
| Text, names, story | in the script | Written for this project | Project |
| Old Standard TT, Alegreya Sans | in `dist/assets` | `@fontsource` packages | SIL Open Font License 1.1 |
| Three.js 0.188 | in the script | npm | MIT |
| Electron 45.8.2 with Chromium (Windows version only) | 330 MB installed | npm | MIT, BSD and others; full texts in `LICENSE.electron.txt` and `LICENSES.chromium.html` beside the program |

License texts ship in `public/licence.txt`. Each recorded line with speaker, text, length and file is listed in [voice-manifest.json](voice-manifest.json).

No art, map, font, icon, sound, music, voice or layout from a commercial game was used, and no character reproduces a real person.

## Made with Higgsfield for 1.6

Pictures and film appear only in the opening, the menus, on loading screens and in the installer, never inside the game world. The heads and the dress are 3D scans whose shape and surface are used on moving models. No name or likeness of a real person was asked for.

| Used for | Kind | Job |
|---|---|---|
| Loading: town | picture | `4b747f67-e9d1-44b6-88e7-7947e27010c6` |
| Loading: mountains | picture | `55fa634f-933d-4a11-8082-42df4a650590` |
| Loading: ranch | picture | `24dd9374-9a2f-4601-9301-f5233f789275` |
| Loading: canyon | picture | `2bab501b-4930-4c60-9bd5-53a2fddf7b01` |
| Loading: railway | picture | `c75fef63-d3c1-43c4-b9db-60f341445960` |
| Loading: river | picture | `2c8baba4-cd4d-4b1d-99fd-ab9eea6b9efb` |
| Loading: saloon | picture | `e64c4a15-0fff-4cf3-bbae-d354838371c3` |
| Title and installer | picture | `a2820d39-18b5-46a8-b2ed-fb48ecec9ba8` |
| First frame of the opening film | picture | `abc421c7-d291-4a9f-b5a7-9ac4fc0014a2` |
| Opening film | video | `78019bef-766b-41ab-80e1-12f27dd12c21` |
| Paper of loading pictures and cards | picture | `0cae16b1-4857-425c-b993-44c0b8fe3746` |
| A woman of the county (drawn for Miriam Bell, who kept her earlier face) | portrait, 3D head | `796e912f-06ea-485b-a2b9-154477eb26b3`, `840b5de8-8a01-4d56-8744-2734182a6bf3` |
| Nora Flint | portrait, 3D head | `de29bffc-5115-41fa-9598-73734a3d1a01`, `2ee05db1-44c8-425a-b053-d7ca9dbd28d9` |
| Amos Freeman | portrait, 3D head | `d2c1c85f-1c95-4002-82c4-c6ef0f9db59e`, `21e4cf3f-29be-49f8-b775-3c37bbb94d2b` |
| Silas Vane | portrait, 3D head | `ac785948-9264-4262-94f4-ad12ae0d4dfa`, `c4d48999-4390-4b89-aaeb-bcbb81a42800` |
| Dr. Thomas Vale | portrait, 3D head | `9fb13295-11b4-439c-98f8-077d7a7b96be`, `de1a4e4a-7b2b-4778-9b7c-fdd1818f4b62` |
| Clara Moss | portrait, 3D head | `188400cd-8057-40c6-bf38-14f37bca07c3`, `d0bd256d-5393-455b-917c-e3987e6528a9` |
| Abel Rusk | portrait, 3D head | `98223592-0604-4609-b0ba-7efcaf79d0d3`, `1dbf549b-e1c9-4305-bf69-3661050d04c6` |
| Dress of Miriam Bell and the saloon hostesses | clothed figure, 3D body | `cf530417-c447-4d3c-bd6e-93f6300c795a`, `a9b0c224-b1cc-479e-a813-a31d8887ea22` |

The people and the horse of 1.5 came from the same service; they are in the table above.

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
