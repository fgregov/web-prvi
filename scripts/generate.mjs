// `pnpm db:generate --name=foo`: drizzle-kit generate (arguments forwarded), then fix PostGIS types.
import { execFileSync } from "node:child_process";

execFileSync("pnpm", ["exec", "drizzle-kit", "generate", ...process.argv.slice(2)], {
  stdio: "inherit",
});
execFileSync("node", ["scripts/fix-migrations.mjs"], { stdio: "inherit" });
