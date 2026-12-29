# Art direction and reference matrix

Written for 1.4. For 1.5 the direction, palette and engine limits are in [GRAPHICS_v1.5.md](GRAPHICS_v1.5.md); where the two differ, that file is right. The table of quality levels below is up to date.

## The Last Frontier (1.6)

The interface has one set of colours: Obsidian `#101010`, Charcoal `#191817`, Weathered Brown `#493A2D`, Dark Leather `#624833`, Antique Gold `#B99A62`, Faded Gold `#D1B581`, Vintage Ivory `#E9DFC8`, Parchment `#D8C6A4`, Muted Crimson `#84352D`, Dust Grey `#918A7C`. Titles are set in Old Standard, running text in Alegreya Sans. Lines are thin and worn; nothing glows, there are no glass panels and no bright buttons. Roads take their colours from Dry Earth, Dust, Damp Soil, Mud and Dead Grass, never from one flat brown. Sources of the logo and icon are in `brand/`.

## Direction

A dry American frontier around 1895. Hand-built, weathered, sun-bleached. Colours are earth, dust, faded paint and dark timber; strong hues are kept for small things such as a door, a scarf or a lamp. Light is warm and low at the ends of the day, plain and hard at noon, and at night comes from lamps with a visible source. The picture keeps its contrast without crushed blacks, and shade stays readable.

| Rule | How it is done |
|---|---|
| Scale | 1 unit is 1 metre. People 1.6–1.85 m, doors 2.2 m, ceilings 2.8–4.4 m |
| Materials | One physically based material with twenty surface layers. Colour comes from the vertex, grain, roughness and relief from the layer |
| People | Rigged 3D meshes with 31 bones (19 in the distance), a separate head with jaw, lips, lids and eyes, clothing and faces from the supplied sheets, varied by build, skin, hair, hat, coat and colour |
| Rooms | Every enterable building has a real ceiling with beams, inner walls, its own lamps and its own share of daylight. Nothing is cut away while the player is inside |
| Weather and time | Sky, fog, water, lamps, wet ground and shadows follow one clock |
| Text in the world | Drawn signs with invented names only |

## From reference to game

"Close" means the element is recognisable side by side. "Partly" means the idea is there with visibly less detail. "Not done" is listed openly.

| Reference | In the game | Result |
|---|---|---|
| 01 Protagonist | Black hat, brown leather vest, dark shirt with rolled sleeves, worn trousers, gun belt on a rigged model with his own face | Close. Coarser hands and hair than the picture |
| 02–05 Lawman, shopkeeper, ranch hand, smith | Five body models reused for 613 people with other faces, builds and clothes | Close for the roles shown; residents share garment cuts |
| 06 Settlement | Two-storey false fronts, porches, painted boards, ruts, barrels, lamps, signs | Partly. Fewer small props and simpler carpentry |
| 07 Saloon | Beamed ceiling, wheel lamps, bar with shelves of bottles, upright piano, card tables | Close in layout and light; bottles and woodwork are simple |
| 08 Sheriff's office | Plaster over wainscot, barred cells, desk, lantern | Partly |
| 09 General store | Filled shelves on three walls, counter, hanging lamp | Partly. Goods are simple shapes |
| 10 Ranch homestead | Barns, pens, windmill, crops, animals | Partly |
| 11 Mountain river | Conifers, boulders, a river with a visible bed near the bank, snow in High Hollow | Partly. Mountains are far lower than in the picture |
| 12 Canyon road | Red strata, natural arch, sage, sandy road | Partly |
| 13 Railway outpost | Depot, water tank, telegraph line, standing engine and cars | Partly. Trains do not run |
| 14 Horse, 15 cattle | Coat and tack on moving 3D models | Close from the side; the front and top views are reconstructed |
| 16–20 Materials | Used directly as surface layers | Close |

The game is a stylised 3D scene that runs in a browser. It has moved towards realism in 1.4 but is not photographic, and the supplied pictures are more detailed than any view in it.

## Country (1.4)

Six kinds of country share the map by weight, so none has a hard border: grassland, dry plains, pine forest, river country, red desert, foothills. Greens stay below half saturation and between straw and olive. Ground cover has three rings: modelled blades at one's feet, painted tufts beyond, painted earth in the distance, each fading into the next. Grass thins towards roads, yards and rock, bends in the wind and is pressed flat where somebody walks.

## Buildings (1.4)

Every building keeps its place, size, door and collision. Its front is made of parts chosen by trade, wealth and a seed: lap boards, board and batten, brick, plaster, stone or logs; frames, sills, shutters, brackets, cornices, gutters, a foundation. Dirt gathers low, rain runs under sills, paint is thin where the sun stands. Rooms are furnished by trade, and their walls carry what the trade needs.

## Quality levels

| | Low | Medium | High | Ultra | Cinematic |
|---|---|---|---|---|---|
| Detailed country and houses up to | 280 m | 420 m | 640 m | 900 m | 1100 m |
| Horizon | 1300 m | 2100 m | 3000 m | 3800 m | 4400 m |
| Painted grass up to | 22 m | 46 m | 76 m | 112 m | 112 m |
| Modelled blades up to | none | 8 m | 14 m | 21 m | 21 m |
| Trees: full model / picture of a tree from | 36 / 120 m | 75 / 210 m | 115 / 320 m | 180 / 480 m | 240 / 620 m |
| Trim of houses up to | 64 m | 105 m | 150 m | 220 m | 300 m |
| People and horses with fingers and faces up to | 7 m | 20 m | 30 m | 48 m | 70 m |
| Surface tiles | 256 px | 512 px | 1024 px | 1024 px | 1024 px |
| Pictures of skin and cloth | 512 px | 1024 px | 1024 px | 2048 px | 2048 px |
| Relief, reflected sky | no | yes | yes | yes | yes |
| Shadow maps | none | 2 of 1024 | 3 of 2048 | 3 of 4096 | 3 of 4096, softer |
| Occlusion / bounced light | no / no | simple / no | yes / yes | fine / yes | fine / yes |
| Shafts of light, steps | none | none | 12 | 22 | 40 |
| Reflections in the picture, steps | none | none | 14 | 26 | 40 |
| Water | plain | refraction | and mirror, 160 m | and mirror, 260 m | and mirror, 260 m |
| Clouds: picture, steps | 384, 18 | 768, 28 | 1024, 40 | 1536, 60 | 2048, 84 |
| Edges | FXAA | temporal | temporal | temporal | temporal |
| Depth of field / motion blur | no / no | no / no | yes / no | yes / no | yes / yes |

Riding fast moves the building of new country further ahead. The numbers are in `QUALITY` in `src/render/WorldView.ts`.
