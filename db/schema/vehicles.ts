import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgPolicy, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { appServerRole, authenticatedRole, deletedAt, id, timestamps, uid } from "./_shared";
import { profiles } from "./profiles";

export const vehicles = pgTable(
  "vehicles",
  {
    id: id(),
    ownerId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    make: text().notNull(),
    model: text().notNull(),
    color: text().notNull(),
    seats: integer().notNull(),
    isActive: boolean().notNull().default(true),
    deletedAt: deletedAt(),
    ...timestamps,
  },
  (t) => [
    index("vehicles_owner_idx").on(t.ownerId),
    check("vehicles_seats_range", sql`${t.seats} between 1 and 6`),
    pgPolicy("vehicles_select_all", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.deletedAt} is null or ${t.ownerId} = ${uid}`,
    }),
    pgPolicy("vehicles_write_owner", {
      for: "all",
      to: appServerRole,
      using: sql`${t.ownerId} = ${uid}`,
      withCheck: sql`${t.ownerId} = ${uid}`,
    }),
  ],
);

/**
 * Registration plates are kept apart from vehicles because RLS works per row, not per
 * column. Only the owner reads this table; confirmed passengers get the plate through
 * public.get_booking_contact().
 */
export const vehiclePlates = pgTable(
  "vehicle_plates",
  {
    vehicleId: uuid()
      .primaryKey()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    plate: text().notNull(),
    ...timestamps,
  },
  (t) => [
    check("vehicle_plates_length", sql`char_length(${t.plate}) between 2 and 15`),
    pgPolicy("vehicle_plates_select_owner", {
      for: "select",
      to: authenticatedRole,
      using: sql`exists (select 1 from public.vehicles v where v.id = ${t.vehicleId} and v.owner_id = ${uid})`,
    }),
    pgPolicy("vehicle_plates_write_owner", {
      for: "all",
      to: appServerRole,
      using: sql`exists (select 1 from public.vehicles v where v.id = ${t.vehicleId} and v.owner_id = ${uid})`,
      withCheck: sql`exists (select 1 from public.vehicles v where v.id = ${t.vehicleId} and v.owner_id = ${uid})`,
    }),
  ],
);
