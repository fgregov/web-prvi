import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getConnection } from "@/db/client";
import { places } from "@/db/schema";
import { owner } from "./helpers";

afterAll(async () => {
  await getConnection().client.end();
});

describe("schema", () => {
  it("round-trips geography points through Drizzle", async () => {
    const [row] = await owner()
      .insert(places)
      .values({
        name: "Testno mjesto",
        municipality: "Test",
        location: { lng: 14.4921, lat: 45.3849 },
      })
      .returning({ id: places.id });
    const [read] = await owner()
      .select({ location: places.location })
      .from(places)
      .where(eq(places.id, row!.id));
    expect(read!.location.lng).toBeCloseTo(14.4921, 10);
    expect(read!.location.lat).toBeCloseTo(45.3849, 10);
    await owner().delete(places).where(eq(places.id, row!.id));
  });

  it("has row level security enabled on every public table", async () => {
    const rows = await owner().execute<{ tablename: string }>(
      sql`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`,
    );
    expect(rows.map((r) => r.tablename)).toEqual([]);
  });

  it("has GiST indexes on every geography column", async () => {
    const rows = await owner().execute<{ col: string }>(sql`
      select c.table_name || '.' || c.column_name as col
      from information_schema.columns c
      where c.table_schema = 'public' and c.udt_name = 'geography'
        and c.table_name in (select tablename from pg_tables where schemaname = 'public')
        and not exists (
          select 1 from pg_indexes i
          where i.schemaname = 'public' and i.tablename = c.table_name
            and i.indexdef ilike '%using gist%' and i.indexdef ilike '%' || c.column_name || '%'
        )`);
    expect(rows.map((r) => r.col)).toEqual([]);
  });

  it("ships the default business settings", async () => {
    const rows = await owner().execute<{ key: string; value: unknown }>(
      sql`select key, value from public.app_settings where key in ('cost_per_km_cents', 'max_route_km', 'max_rides_per_driver_per_day')`,
    );
    expect(Object.fromEntries(rows.map((r) => [r.key, r.value]))).toEqual({
      cost_per_km_cents: 15,
      max_route_km: 60,
      max_rides_per_driver_per_day: 10,
    });
  });
});
