import { boolean, integer, numeric, pgView, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Public profile columns, without deleted users and without users blocked in either
 * direction. Defined in SQL (migration 0002) as a definer-rights view so that other
 * users never need SELECT on profiles; rating_avg is hidden until 3 ratings exist.
 */
export const publicProfiles = pgView("public_profiles", {
  id: uuid().notNull(),
  firstName: text(),
  lastName: text(),
  avatarUrl: text(),
  bio: text(),
  homePlaceId: uuid(),
  phoneVerified: boolean().notNull(),
  isDriver: boolean().notNull(),
  ratingAvg: numeric({ precision: 3, scale: 2 }),
  ratingCount: integer().notNull(),
  ridesAsDriver: integer().notNull(),
  ridesAsPassenger: integer().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
}).existing();
