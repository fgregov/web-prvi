# Changelog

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
