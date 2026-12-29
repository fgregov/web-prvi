# Save migration

Saves are converted step by step: schema 1 (version 1.0) → 2 (1.1) → 3 (1.2) → 4 (1.3 to 1.6).

# From Dust & Oath 1.5 to The Last Frontier 1.6

The save schema is still 4: a save from 1.3, 1.4 or 1.5 loads without any change. The new name is only on what a player sees. These inner names stay as they were, because changing them would lose saves or settings: the folder `%APPDATA%\Dust and Oath`, the file names of the saves, the address `dustoath://game` of the Windows version, the browser's storage key for settings and the registry keys of the installer. New settings (field of view, minimap, clock, subtitles in the new style, size of the interface and others) start at their defaults, and an old camera choice of Close, Standard or Far becomes a distance in metres.

# Schema 3 (1.2) to schema 4 (1.3)

1. The checksum and all fields are checked by the 1.2 rules. A damaged file is refused and stays as it is.
2. No field is added, removed or changed. The old map keeps its coordinates and the new regions lie outside it, so every position, place, quest, shop and lodging in an old save means the same as before.
3. The number rises because a 1.3 save may name new places, stories and lodges. Version 1.2 therefore refuses such a save with a clear message instead of misreading it.
4. New side stories and places start untouched. If a building or an object now stands where you were, you start on the nearest open ground.
5. The original record is kept under `<slot>:v3` when the slot is first rewritten.

**Settings** (sound, voices, subtitles, graphics, keys) are stored apart from the saves. Values that 1.2 did not have, such as music, subtitles and automatic advance, start at their defaults.

**Checked with** five saves exported from the 1.2 code (`src/tests/fixtures/v3`): a fresh game, the town stage of chapter one, a mounted save, a finished campaign and an active M10.

## Browser and Windows version

Both use the same schema and the same checks, but not the same storage: the browser keeps saves in IndexedDB of the page, the Windows version as files in `%APPDATA%\Dust and Oath\saves`. A browser save does not appear in the Windows version by itself. Open **Load Game → Export** in the browser, then **Load Game → Import Save** in the Windows version. The other direction works the same way.

In the Windows version each write goes to a second file that then replaces the first, and the save before it is kept as `.bak`. An unreadable file is set aside as `.unreadable` and the `.bak` is used.

# Schema 2 (1.1) to schema 3 (1.2)

1. The checksum and all fields are checked by the 1.1 rules. A damaged file is refused and stays as it is.
2. Three things are added: an empty record of the Frontier Accord, an empty list of people you introduced yourself to, and an empty list of town topics.
3. M10 is offered only if the original campaign was finished. The original ending, evidence and rewards are not touched.
4. If a building now stands where you were, you start on the nearest open ground in the same place.
5. The original record is kept under `<slot>:v2` when the slot is first rewritten.

**Checked with** three saves exported from the 1.1 code (`src/tests/fixtures/v2`): a fresh game, the saloon stage and a finished campaign. The finished one was also imported in the browser and continued into M10. A position in the middle of every building of Last Ember was tested too.

# Schema 1 (1.0) to schema 2 (1.1)

Saves keep their storage names (`prah-i-prisega`), so an existing browser save is found without any action.

**When loading or importing a schema 1 save**
1. The checksum and every field are checked by the 1.0 rules. A damaged file is refused and nothing is written.
2. A copy is converted; the input is not changed. The slot itself stays in the old format until the game is saved there; at that moment the original record is kept beside the new one under `<slot>:v1`.
3. New fields get their starting values once: nourishment 85, rest 85, no meal bonus, no rented rooms, and the first three owned weapons as quick slots, with the one in hand always included.
4. Stored decision texts are translated from Croatian. A text that is not in the table stays as it was.
5. A new checksum is written. Loading the converted save again changes nothing.

**Unchanged:** money, inventory, weapons and ammunition, horses and bond, quests, objectives, choices, evidence, reputation, law status, discoveries, reward keys, position and time.

**Newer saves:** a schema above 4 is refused with a message. A newer save cannot be opened in an older version.

**Checked with:** four saves exported from the 1.0 code before the upgrade (`src/tests/fixtures/v1`): a fresh game, the saloon stage of chapter one, a mounted save in chapter two and a finished campaign. The saloon save also went through the browser import screen.

**Not checked:** saves made by players over long sessions, and conversion in Firefox or Safari.

# Version 1.4 (still schema 4)

The schema number does not change, so 1.3 and 1.4 saves are equally valid here. One optional block is new: `people`, what each person remembers of Elias (opinion, day of the last talk, talks that day, insults not made good). A save without it loads with no memories; its checksum is checked before the block is added. The settings gained `camera` and the quality value `ultra`; unknown values fall back to the defaults.
