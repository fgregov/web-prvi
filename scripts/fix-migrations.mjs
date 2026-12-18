// drizzle-kit quotes custom PostGIS types ("geography(Point,4326)"), which Postgres reads as
// a quoted identifier. Unquote them in generated migrations. Idempotent.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "supabase/migrations";
for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
  const path = join(dir, file);
  const before = readFileSync(path, "utf8");
  const after = before.replace(/"(geography\((?:Point|LineString),4326\))"/g, "$1");
  if (after !== before) {
    writeFileSync(path, after);
    console.log(`fixed PostGIS types in ${file}`);
  }
}
