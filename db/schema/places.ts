import { sql } from "drizzle-orm";
import { boolean, index, pgPolicy, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { anonRole, authenticatedRole, geographyPoint, id, timestamps } from "./_shared";

/** Settlements (naselja). Users belong to one; precise home addresses are never stored. */
export const places = pgTable(
  "places",
  {
    id: id(),
    name: text().notNull(),
    municipality: text().notNull(),
    location: geographyPoint().notNull(),
    ...timestamps,
  },
  (t) => [
    index("places_location_gist").using("gist", t.location),
    pgPolicy("places_select_all", {
      for: "select",
      to: [anonRole, authenticatedRole],
      using: sql`true`,
    }),
  ],
);

/** Frequent stops of a place (e.g. "Parkiralište kod crkve"). Edited by admins only. */
export const stops = pgTable(
  "stops",
  {
    id: id(),
    placeId: uuid()
      .notNull()
      .references(() => places.id, { onDelete: "restrict" }),
    name: text().notNull(),
    description: text(),
    location: geographyPoint().notNull(),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    index("stops_location_gist").using("gist", t.location),
    index("stops_place_idx").on(t.placeId),
    pgPolicy("stops_select_active", {
      for: "select",
      to: [anonRole, authenticatedRole],
      using: sql`${t.isActive} or (select public.is_admin())`,
    }),
  ],
);
