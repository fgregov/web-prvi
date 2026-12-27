# Save migration

Saves are converted step by step: schema 1 (version 1.0) → 2 (1.1) → 3 (1.2).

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

**Newer saves:** a schema above 3 is refused with a message. A newer save cannot be opened in an older version.

**Checked with:** four saves exported from the 1.0 code before the upgrade (`src/tests/fixtures/v1`): a fresh game, the saloon stage of chapter one, a mounted save in chapter two and a finished campaign. The saloon save also went through the browser import screen.

**Not checked:** saves made by players over long sessions, and conversion in Firefox or Safari.
