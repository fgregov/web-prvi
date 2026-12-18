/**
 * Prepares the database for tests/db.
 * - TEST_DATABASE_URL points at the test database.
 * - With TEST_DATABASE_RECREATE=true (local runs) it is dropped and recreated first.
 * - If the schema is missing it is migrated (applying db/supabase-shim.sql on plain
 *   PostgreSQL). In CI the Supabase CLI has already applied the migrations.
 */
import postgres from "postgres";
import "../../db/load-env";
import { runMigrations } from "../../db/migrate";

export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set (see .env.example). Database tests need PostgreSQL with PostGIS.",
    );
  }

  if (process.env.TEST_DATABASE_RECREATE === "true") {
    const target = new URL(url);
    const name = target.pathname.slice(1);
    if (!/^[a-z0-9_]+_test$/.test(name)) {
      throw new Error(`Refusing to recreate "${name}": the test database name must end in _test.`);
    }
    const maintenance = new URL(url);
    maintenance.pathname = "/postgres";
    const admin = postgres(maintenance.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`drop database if exists "${name}" with (force)`);
    await admin.unsafe(`create database "${name}"`);
    await admin.end();
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  const [row] = await sql<{ migrated: boolean }[]>`
    select exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'profiles') as migrated`;
  await sql.end();
  if (!row?.migrated) await runMigrations(url);
}
