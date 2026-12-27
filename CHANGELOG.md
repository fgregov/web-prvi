# Changelog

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
