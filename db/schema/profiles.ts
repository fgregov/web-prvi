import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  numeric,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import {
  appServerRole,
  authenticatedRole,
  deletedAt,
  id,
  timestamps,
  uid,
  userRole,
} from "./_shared";
import { places } from "./places";

/**
 * One row per auth user (id = auth.users.id), created by a trigger on auth.users.
 * The phone number is NOT copied here: it stays in auth.users and is only revealed
 * through public.get_booking_contact(). Other users read public columns through the
 * public_profiles view; this table is readable only by its owner (and admins).
 * Counters, rating, role and blocks are protected by the protect_profile_columns trigger.
 */
export const profiles = pgTable(
  "profiles",
  {
    id: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    firstName: text(),
    lastName: text(),
    avatarUrl: text(),
    bio: text(),
    homePlaceId: uuid().references(() => places.id, { onDelete: "set null" }),
    phoneVerified: boolean().notNull().default(false),
    isDriver: boolean().notNull().default(false),
    isMinor: boolean().notNull().default(false),
    role: userRole().notNull().default("user"),
    ratingAvg: numeric({ precision: 3, scale: 2 }),
    ratingCount: integer().notNull().default(0),
    ridesAsDriver: integer().notNull().default(0),
    ridesAsPassenger: integer().notNull().default(0),
    noShowCount: integer().notNull().default(0),
    lateCancelCount: integer().notNull().default(0),
    bookingBlockedUntil: timestamp({ withTimezone: true }),
    termsVersion: text(),
    termsAcceptedAt: timestamp({ withTimezone: true }),
    privacyVersion: text(),
    adultConfirmedAt: timestamp({ withTimezone: true }),
    blockedUntil: timestamp({ withTimezone: true }),
    deletionRequestedAt: timestamp({ withTimezone: true }),
    deletedAt: deletedAt(),
    ...timestamps,
  },
  (t) => [
    check("profiles_bio_length", sql`char_length(${t.bio}) <= 300`),
    check("profiles_first_name_length", sql`char_length(${t.firstName}) between 1 and 50`),
    check("profiles_last_name_length", sql`char_length(${t.lastName}) between 1 and 50`),
    check("profiles_rating_range", sql`${t.ratingAvg} is null or ${t.ratingAvg} between 1 and 5`),
    pgPolicy("profiles_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.id} = ${uid} or (select public.is_admin())`,
    }),
    pgPolicy("profiles_update_own", {
      for: "update",
      to: appServerRole,
      using: sql`${t.id} = ${uid}`,
      withCheck: sql`${t.id} = ${uid}`,
    }),
  ],
);

/** A guardian supervises a minor (15–17) who travels as a passenger. */
export const familyMembers = pgTable(
  "family_members",
  {
    id: id(),
    guardianId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    memberProfileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    relationship: text().notNull(),
    requiresApproval: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("family_members_pair_uq").on(t.guardianId, t.memberProfileId),
    check("family_members_not_self", sql`${t.guardianId} <> ${t.memberProfileId}`),
    pgPolicy("family_members_select_party", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.guardianId} = ${uid} or ${t.memberProfileId} = ${uid}`,
    }),
    pgPolicy("family_members_write_guardian", {
      for: "all",
      to: appServerRole,
      using: sql`${t.guardianId} = ${uid}`,
      withCheck: sql`${t.guardianId} = ${uid}`,
    }),
  ],
);
