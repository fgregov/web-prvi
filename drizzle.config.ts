import "./db/load-env";
import { defineConfig } from "drizzle-kit";

// Migrations live in supabase/migrations so that both `supabase db reset` (local/CI)
// and `supabase db push` (production) apply exactly the files drizzle-kit generates.
export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema/index.ts",
  out: "./supabase/migrations",
  migrations: { prefix: "supabase" },
  entities: { roles: { provider: "supabase" } },
  schemaFilter: ["public"],
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  },
  casing: "snake_case",
  strict: true,
  verbose: true,
});
