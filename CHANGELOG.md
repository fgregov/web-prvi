# Changelog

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
