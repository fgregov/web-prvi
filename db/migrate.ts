/**
 * Applies supabase/migrations to DATABASE_URL. On a plain PostgreSQL server (no Supabase
 * auth schema) it first applies db/supabase-shim.sql. Used for local development without
 * Docker and by the database tests; with the Supabase CLI, `supabase db reset` does this.
 */
import "./load-env";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export async function runMigrations(url: string): Promise<void> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [auth] = await sql<{ exists: boolean }[]>`
      select exists (select 1 from information_schema.tables where table_schema = 'auth' and table_name = 'users')`;
    if (!auth?.exists) {
      await sql.unsafe(readFileSync(new URL("./supabase-shim.sql", import.meta.url), "utf8"));
      const [current] = await sql<{ db: string }[]>`select current_database() as db`;
      await sql.unsafe(
        `alter database "${current!.db}" set search_path = "$user", public, extensions`,
      );
    }
    await sql.end();
    // Reconnect so that the search_path set above applies.
    const migrator = postgres(url, { max: 1, onnotice: () => {} });
    await migrate(drizzle(migrator), {
      migrationsFolder: "supabase/migrations",
      migrationsSchema: "drizzle",
    });
    await migrator.end();
  } finally {
    await sql.end({ timeout: 1 }).catch(() => {});
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  runMigrations(url)
    .then(() => console.log("Migrations applied."))
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
}
