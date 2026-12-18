/**
 * Privileged database client (connects as the table owner, so it bypasses RLS).
 * Do not import outside db/ and features/admin/server/ (enforced by ESLint):
 * user-facing code goes through withUser() in db/rls.ts.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { requireEnv } from "@/lib/env";
import * as schema from "./schema";

function create(url: string) {
  // prepare: false — required by Supabase's transaction pooler (Supavisor).
  const client = postgres(url, { prepare: false, max: 10, onnotice: () => {} });
  return { client, db: drizzle(client, { schema, casing: "snake_case" }) };
}

type Connection = ReturnType<typeof create>;
const globalForDb = globalThis as unknown as { __usputDb?: Connection };

/** Lazily connects on first use, reusing one pool across hot reloads in development. */
export function getConnection(): Connection {
  globalForDb.__usputDb ??= create(requireEnv("DATABASE_URL"));
  return globalForDb.__usputDb;
}

export function getDb() {
  return getConnection().db;
}

export type Db = Connection["db"];
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
