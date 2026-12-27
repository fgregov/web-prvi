# Art direction and reference matrix, version 1.3

## Direction

A dry American frontier around 1895. Hand-built, weathered, sun-bleached. Colours are earth, dust, faded paint and dark timber; strong hues are kept for small things such as a door, a scarf or a lamp. Light is warm and low at the ends of the day, plain and hard at noon, and at night comes from lamps with a visible source. The picture keeps its contrast without crushed blacks, and shade stays readable.

| Rule | How it is done |
|---|---|
| Scale | 1 unit is 1 metre. People 1.6–1.85 m, doors 2.2 m, ceilings 2.8–4.4 m |
| Materials | One physically based material with sixteen surface layers. Colour comes from the vertex, grain, roughness and relief from the layer |
| People | Rigged 3D meshes with 19 bones, clothing and faces from the supplied sheets, varied by build, skin, hair, hat, coat and colour |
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

The game is a stylised 3D scene that runs in a browser. It is not photographic, and the supplied pictures are more detailed than any view in it.

## Quality levels

| | Low | Medium | High |
|---|---|---|---|
| Shadows | none | 1024 px, lamps in the nearest rooms lit | 2048 px |
| Resolution scale | 0.85 | up to 1.25 | up to 2 |
| View distance | 300 m | 480 m | 700 m |
| Full detail on people up to | 16 m | 32 m | 36 m |
| Street and room detail up to | 85 m | 125 m | 165 m |
| Trees in full detail up to | 70 m | 130 m | 190 m |
| Grass tufts around the player | 0 | 5,200 | 11,000 |
| Surface relief and reflections of the sky | off | on | on, stronger |
| Residents of a town who are present | 88 % | all | all |
| Draw calls and triangles, Last Ember at noon | 162, 0.26 M | 384, 0.88 M | 422, 1.06 M |

Services, story characters and quests are the same at every level.
