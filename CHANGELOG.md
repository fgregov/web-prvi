# Changelog

## 1.6.0: The Last Frontier

A new name and a new face for the same game. *Dust & Oath: Ravenwash County* is now **The Last Frontier**. Missions, dialogue, places, coordinates, controls, prices and the save schema (4) are unchanged; saves from 1.0 to 1.5 load, and an installed 1.5 is updated in place. [docs/QA_v1.6.md](docs/QA_v1.6.md) holds the tests, measurements and limits.

### Changed: name and look
- The new name on the window, menus, loading pictures, credits, installer, shortcuts and program (`TheLastFrontier.exe`), with a drawn logo in seven versions (`brand/`) and a new icon.
- One set of colours and letters for the whole interface: charcoal, dark leather, old gold and ivory, with Old Standard for titles.
- Inner names on which saves and settings depend stay as they were. [docs/MIGRATION.md](docs/MIGRATION.md) lists them.

### Added: opening, menu and loading
- An opening in three steps: wind and birds on black, a short film, the title with the year 1895. Any key skips it, and Settings can turn it off.
- A main menu in front of seven places of the real game world that change on their own: street, rider, saloon, mountains, ranch, station and campfire.
- Loading pictures with a thin gold line that shows the work actually done. The game begins when the ground, houses and people nearby are ready.

### Changed: in play
- Round minimap at the top left that turns with the view, with the clock below it. Money at the top right, ammunition below it. The middle of the picture stays free.
- The goal shows for a while after it changes and then steps back; it can stay in view all the time.
- Settings in five pages: Graphics, Interface, Sound, Dialogue and Controls. New: size and opacity of the interface, size and turning of the minimap, clock, money, ammunition, goal, field of view (50 to 65 degrees), camera distance in metres (2.2 to 3.2) and lines the picture is rendered at.
- The camera keeps within 3.2 m of the shoulder.

### Added: people
- Seven new scanned heads: Sheriff Nora Flint, Amos Freeman, Silas Vane, Dr. Vale (bald on top, as he was drawn), Clara Moss, Abel Rusk, and one for the women of the county. Eighteen heads in all. Miriam Bell keeps her face, and it is now hers alone, like that of Elias.
- A new dress for Miriam Bell and the saloon hostesses: dark red, closed to a standing collar, with braid, buttons and a belt. The old one had a torn neckline.
- Dust of the road on boots, hems and shoulders. A leather bandolier with cartridges. Collars that close around the neck.

### Changed: roads and ground
- Roads were built anew. They no longer look like two rails: the width varies, wheel tracks wander, cross and fade, grass comes in from the edges and stands between the tracks, and gravel and dust lie where they would.
- Six kinds of road by use, from the wide avenue to country roads, trails and footpaths.
- Wet weather darkens the ground, fills ruts and hollows and shows hoofprints in the mud.

### Added: streets
- Hanging signs for each trade that swing in the wind. Porch boards of different width, length, colour and height at the edge.
- Beside the houses: sacks, crates, barrels, hay bales, cart wheels, chopping blocks and buckets by the trade of the house. Grass and weeds at the foot of walls.
- Covered wagons and tents made anew. Street lamps with a glass and an iron cage. Flames, smoke and sparks of fires.

### Fixed
- Hands of some people in the distance were tied to the wrong bones after the people were packed again. Found by a test while working on 1.6; it never reached a release.
- Eyes had no iris. Since 1.5 the shader enlarged the eye around the wrong point of its picture, so only the white was seen. Everybody now has a coloured iris and pupil that follow what the person looks at.
- Dark patches on coats and shirts. The dye of a neighbouring garment was taken across the edge of the picture; now the neighbours on the body decide.
- A scrap of skin colour stood out from the collar of women's blouses.
- The chin of the person in the body scan was left in front of the collar of coats and of the barman, so collars looked torn.
- In conversations on High and above the face of the other person was a little out of focus: the distance was measured to the feet.
- Subtitles in a conversation overlapped the first answer.
- The glass of a street lamp showed the blue of the sky by day.
- A pipe hung in the air beside rain barrels.

## 1.5.0: Graphics overhaul

Pictures only. Missions, dialogue, places, coordinates, controls, prices and the save schema (4) are unchanged; saves from 1.0 to 1.4 load. The game still runs on three.js over WebGL 2. [docs/GRAPHICS_v1.5.md](docs/GRAPHICS_v1.5.md) says what looked dated and why, what this engine can and cannot do, and what a change of engine would cost.

### Added: people and horses
- Eleven heads and eight clothed bodies from 3D scans instead of modelled ellipses, with photographed skin, stubble, wrinkles and cloth. Eyes with a wet cornea, lashes, teeth and a tongue. Hair in strands. Light passes through ears and nostrils.
- Hands with five jointed fingers. Skirts, coat tails and hair follow the movement.
- The same lip shapes, blinks and moods as in 1.4, moved to the new faces.
- A scanned horse with saddle and bridle on the gaits of 1.4, in several coats, with mane, tail and ears that move.

### Added: light and air
- The picture is worked out in 16-bit colour. The eye adapts to dark rooms and bright streets, and highlights roll off instead of clipping.
- A physical sky with drifting volumetric clouds that shade the land, a moon with phases, stars, haze and ranges of mountains on the horizon.
- Up to three nested shadow maps, so shadows are sharp at one's feet and still there 200 m away.
- Occlusion in corners, one bounce of light between surfaces, shafts of light and dust in the air, halos of lamps.
- Reflections of the scene on water, puddles, glass and polished wood. Water with refraction, foam and depth colour.
- Temporal smoothing of edges, with FXAA and MSAA as alternatives. Depth of field in conversations. Motion blur, off except on Cinematic.
- Daylight comes in through the windows of the room one stands in.

### Added: world
- Twenty-four surfaces of 1024 px, most of them photographed, with measured relief.
- Roads with wheel ruts, hoofprints, gravel at the edges and puddles that stay after rain.
- Boughs, leaves, grass, shrubs and flowers photographed from scanned plants; trunks grown limb by limb.
- Forty-two scanned objects: tables, chairs, barrels, crates, clocks, frames, lanterns, tools, baskets. Goods for the trade stand in front of the shops.
- The Hollow Bell saloon has a second floor with a gallery, painted signs, columns inside, a bull's head, a tall clock, a cash register, casks and a stove.

### Added: settings
- A fifth level, Cinematic.
- Advanced graphics: textures, shadows, vegetation, draw distance, reflections, volumetrics, characters, occlusion, water, anti-aliasing, render scale, motion blur and depth of field can each be set apart from the level.

### Changed
- The camera stands closer behind the shoulder, outside and inside.
- Lamps are the light of a room in the evening; nights and rooms have more contrast.
- The game needs 98 MB instead of 62 MB, and more graphics memory than 1.4 on every level. Numbers are in [docs/QA_v1.5.md](docs/QA_v1.5.md).

### Fixed
- The hands of people in the distance were tied to the wrong bones. Found while testing 1.5; it never reached a release.
- Guests sat in the air beside their chair when their way ended a little short of it. This was already so in 1.4.
- After a lost graphics context, a driver restart for example, the whole picture comes back: people, objects, sky and light.

## 1.4.0: Human Realism & World Immersion

An upgrade in place. Coordinates, collision, missions, IDs, controls and the save schema (4) are unchanged; saves from 1.0 to 1.3 load.

### Added: people
- A face that speaks. Every close model has a jaw, lips, eyelids, brows and eyes of its own. Lip shapes come from a track made for each recording, so the mouth closes on b, m and p and purses on o. Eyes look at whoever speaks, blink and wander.
- Eleven characters (friendly, talkative, shy, distrustful, measured, uninterested, rude, nervous, aggressive, confident, worried), with age, temper and wish for company. Everybody keeps theirs between sessions.
- Seven small buttons in a conversation: Greet, Small talk, Ask for directions, Ask for information, Compliment, Antagonize and Farewell, and Apologize when there is a reason. People remember insults, apologies and how often you came; some turn you down. The questions of the story stand above the buttons as before.
- 1,322 more recorded lines (5,085 in all, 296 minutes, 19 voice profiles). Two people with the same profile differ in pitch and colour.
- Voices and sounds come from where they are made, are dulled by walls and get the sound of a small room indoors.

### Added: movement
- Walking, jogging, running and sprinting grow out of one another. A planted foot stays where it is, turning on the spot takes steps, feet find slopes and stairs.
- Horses move from the hooves up: walk, trot, canter and gallop each in their own order, with reins, stirrups and a rider who follows. Mounting and dismounting have weight.
- The hand goes out to a door you knock on, and down to a herb or a body.
- Camera distance Close, Standard or Far in Settings.

### Added: saloon
- Guests hold the glass they drink from: they reach for it, lift it, sip, put it down, order another and have it poured. The level of the drink stays level.
- Card players hold a fan of real cards, choose one, lay it down and take the trick.
- The pianist sits at the right height with both hands on the keys, and presses the keys of the notes you hear.
- The barkeeper wipes the bar, polishes glasses, fetches a bottle, pours, draws beer from a keg and serves.

### Added: country and buildings
- Six kinds of country (grassland, dry plains, pine forest, river country, red desert, foothills) that change into one another. Modelled blades at one's feet, painted tufts, flowers and stones beyond. Grass bends in the wind and under feet and hooves, and stands up again.
- Trees with bark and leaves lit from behind, and pictures of the same trees out to the horizon.
- Buildings of timber, brick, plaster, stone and logs with real boards, frames, sills, shutters, gutters and foundations, each house with its own mixture of them. Rain darkens and wets them, dust gathers low, windows are lit at night.
- Rooms furnished by trade, such as a forge, a courtroom, stalls, a barber's chair, an oven, a counting desk, a gun rack and beds, with things on the walls and in the corners.
- Twenty surface layers, each with its own relief and roughness.
- An Ultra quality level.

### Changed
- The country is built ahead of the rider, further the faster you go, in slices that fit in a frame.
- The game needs 62 MB instead of 50 MB, mostly speech.

### Fixed
- The arms of the woman at the piano were twisted.
- Blocks of a town were rebuilt again and again while the player stood still, which cost up to 5 ms of every frame. Found while testing 1.4; it never reached a release.
- The first sentence of a new game could stay silent because the list of recordings was loaded too late.
- Ground, woods and houses appeared out of nothing in front of a galloping rider on High.
- Seated people sat beside or in their chairs, and card players held nothing.
- Untouched saves from 1.0 to 1.2 failed their own checksum after conversion in a development build. Also found by the tests before release.

- Bare heads were flat or ridged on top, brown patches lay around eyes and lips, an open mouth showed the inside of the head, and neckerchiefs cut through blouses.

### Test results
Details and how to repeat them: [docs/QA_v1.4.md](docs/QA_v1.4.md). Everything ran on Linux with a software renderer.

- 257 of 257 automatic tests, among them twelve real saves of versions 1.0 to 1.2.
- All nine browser parts passed on the production build: story and ride, weapons, interface, edges, map, services, saves, sound, frontier.
- Twenty conversations with twenty residents: 13 voices, 10 characters, 20 different first sentences, 18 different answers; every line was recorded and every face moved while it was heard.
- Riding at 13.5 m/s for 41 seconds, into a town and into a forest: on High the ground was always complete to at least 254 m and houses to 182 m; on Ultra to 372 m and 245 m. No hole within 25 m in any picture.
- Memory settled at 262 MB after three rounds through six places on High. Graphics memory adds up to 153 MB on Low, 229 MB on Medium and 374 MB on High.
- On the software renderer Low is about a quarter slower than 1.3 in the main street. The higher levels draw more than before and were not compared in time. A real graphics card was not available.

### Remaining limitations
- **Not measured: frame rate, video memory and temperature on a real graphics card, and any run on a real Windows computer.** This version was built and tested on Linux with a software renderer.
- **Nobody has listened to it.** Voices, room sound and volume were checked by measurement and by a speech recogniser, not by ear.
- Models and movement are made in code from the five supplied character sheets. They are not photographic. A higher level needs outside assets: scanned or sculpted character models with facial rigs, a motion-capture library for people and horses, and photographed 4K material sets. None were supplied, and none could be bought or downloaded under the terms of this project.
- Voices are synthetic. Acted speech with shouting, laughter or crying needs recordings with real actors.
- Surfaces are 1024 px per tile instead of 2K or 4K, to keep the download within 62 MB.
- Glass shows a reflection and a slightly shifted view, not true refraction. Reflections come from the sky, not from the street.
- The pianist's hands follow the notes; single fingers only hit the keys approximately (half of them within 5 mm).
- Residents share five body models. Clothes move at coats and skirts only.
- Exact quantities of residents, story, places and rules are those of 1.3.

## 1.3.0: The Immersive Frontier

An upgrade in place. Existing IDs, coordinates, controls and saves are kept; the county grew around the old map again.

### Added
- Recorded English speech for every fixed line in the game: 3,763 clips, 247 minutes, 19 voice profiles. Elias says the answer you pick. Subtitles, speaker names, separate volume, skip and automatic advance are in Settings.
- Closed interiors: every building you can enter has a ceiling with beams, inner walls, lamps and its own daylight.
- Living saloons: a pianist who plays six original pieces, card tables where residents play whole rounds of a small trick game without stakes, a barkeeper who serves, guests who sit, eat, talk and leave. You can sit down, order, listen and watch.
- The county is 6400 × 6400 m instead of 3200 × 3200 m: six regions, 37 places, 28 landmarks and 23 roads more.
- 613 named people instead of 266. By day, 53 to 64 of them are outdoors in each of the five larger towns.
- 9 more quests, camps where you can rest, and an exploration journal.
- A Windows version with setup and portable folder. See [docs/WINDOWS.md](docs/WINDOWS.md).

### Changed
- People, horses and cattle are rebuilt as 3D models from the reference sheets supplied for this version. Surfaces use the supplied timber, leather, earth, sandstone and iron.
- Walking has weight: people speed up, slow down, turn with their body, place their feet and adapt to slopes and stairs. Mounting, sitting and using things have their own movements.
- Trees, grass, rocks and the river are redrawn. Quality levels now change model detail, textures, lights, relief, view distance, grass and resolution.
- Save schema 4. Saves from 1.0, 1.1 and 1.2 are converted, and the original is kept.
- The game needs 50 MB instead of 1.3 MB, nearly all of it speech.

### Fixed
- The sky was visible from inside buildings, because roofs were hidden and most rooms had no ceiling.
- Card players used to get up in the middle of a round.

## 1.2.0: The Frontier Expansion

An upgrade in place. Every existing ID, coordinate, control and storage key is unchanged; the county grew around the old map.

### Added
- The county is 3200 × 3200 m instead of 1600 × 1600 m. Three new towns (Rivermark Landing, Juniper Reach, Slatewater Junction) and nine new farms. Last Ember, Copper Bend, Willow Crossing and Mercy Station are now places with named streets and houses. 279 buildings, 96 of them open to enter.
- The Frontier Accord, chapters M10 to M19, after the original campaign: seven regional records, a hearing, and four endings that stand beside the original one.
- 18 side stories, 7 more kinds of repeatable work, and the option to put a side job down.
- 266 people: 82 named characters (42 of them new, with a personal history) and 184 residents. Everyone answers questions about the town, directions, work, news and worries.
- Rooms, meals, doctors, shops and a second gunsmith in the new towns. Prices differ slightly by town.
- Stagecoaches between seven towns and a boat across the ford.
- Knocking on doors, sitting on benches and chairs, reading signposts and notice boards, fifteen landmarks.
- Things in the world that appear because of finished stories.
- Conversations that look back on the first campaign, and a Story So Far page in the journal.
- Street names on corner posts and on the map, lettered signposts on county roads, more map filters, and each settlement's own working sounds.
- F4 in development shows streets, the road graph, place limits and people.

### Changed
- Save schema 3. Saves from 1.0 and 1.1 are converted, and the original is kept.
- The map shows less when zoomed out and street names when zoomed in.
- After being knocked out, you wake at the nearest clinic.

### Fixed during development
- The doorways of inn rooms were too narrow for the walking grid, so guests and cooks could not reach some rooms.
- Riding to a farm's roadside did not count as arriving there.
- The People's Accord ending promised a fare that had already been granted earlier; it now brings its own.

## 1.1.0: The Living Frontier

An upgrade in place. Quest IDs, world coordinates, controls, storage keys and the simulation/renderer split are unchanged.

### Added
- English throughout: interface, story, quests, errors, captions and documentation.
- Halfway Inn, Bellweather Farm, Sweetwater Orchard and Tanner Ranch; the Marigold Hotel and Calloway Gunsmith in Last Ember.
- 47 residents with 128 work, rest and social spots, travelers on foot, on horseback and with carts, penned cattle, sheep and hens, and passing remarks shown as captions.
- Nourishment and rest, rooms with real beds, meals to eat or carry, a free bowl for travelers without money, and paid produce hauling.
- Four new weapons, a gunsmith screen that compares each weapon with the one in hand, and three quick slots.
- A new county map: drag, wheel, buttons, keyboard and pinch; compass, scale bar, legend with filters, details and opening hours per service, waypoints on reachable ground, and distance by road.
- The minimap is a button.
- Settings for horse and dialogue volume, camera shake, reduced motion and passing remarks.

### Changed
- People, horses, animals, buildings, interiors and crops have new models with procedural textures. Clothing is layered, faces have features, tools are held in the hand.
- Animation blends between walking, running, working, sitting, drinking, carrying, riding, being hit and falling. Feet and hooves follow the distance covered.
- Horses accelerate, brake and turn according to gait. Mounting and dismounting take about a second and choose the free side.
- The camera follows with time-based damping and sweeps for walls.
- Sound is a registry of synthesised events: a mouth whistle, whinnies and snorts, hooves and footsteps by surface, tools, doors, meals, and beds of sound for town, saloon, farm, forest, river, wind and rain.
- Low, Medium and High also change crowd density and the distance of detailed people and crops.

### Fixed
- Long dialogs could grow past the bottom of the window, which put buttons out of reach.
- The minimap marked north with "S".
- Three sound captions had stayed in Croatian.
- A saloon guest could stand on a chair seat.
- Waking up could place the player outside the hotel wall (found and fixed during development of 1.1).

### Saves
- Schema 2. Version 1.0 saves are converted when loaded, and the original record is kept when the slot is first saved over.

## 1.0.0
- First complete version: nine main chapters, four endings, side jobs, law and pursuit, trade, three horses, three weapons.
