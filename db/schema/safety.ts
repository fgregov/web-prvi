import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  appServerRole,
  authenticatedRole,
  id,
  reportReason,
  reportStatus,
  reportTarget,
  timestamps,
  uid,
} from "./_shared";
import { profiles } from "./profiles";
import { rides } from "./rides";

export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: uuid().references(() => profiles.id, { onDelete: "set null" }),
    targetType: reportTarget().notNull(),
    targetId: uuid().notNull(),
    reason: reportReason().notNull(),
    details: text(),
    status: reportStatus().notNull().default("open"),
    resolvedBy: uuid().references(() => profiles.id, { onDelete: "set null" }),
    resolution: text(),
    resolvedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("reports_status_created_idx").on(t.status, t.createdAt),
    index("reports_target_idx").on(t.targetType, t.targetId),
    check("reports_details_length", sql`char_length(${t.details}) <= 1000`),
    pgPolicy("reports_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.reporterId} = ${uid}`,
    }),
    pgPolicy("reports_insert_own", {
      for: "insert",
      to: appServerRole,
      withCheck: sql`${t.reporterId} = ${uid} and ${t.status} = 'open'`,
    }),
  ],
);

export const blocks = pgTable(
  "blocks",
  {
    id: id(),
    blockerId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    blockedId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("blocks_pair_uq").on(t.blockerId, t.blockedId),
    index("blocks_blocked_idx").on(t.blockedId),
    check("blocks_not_self", sql`${t.blockerId} <> ${t.blockedId}`),
    pgPolicy("blocks_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.blockerId} = ${uid}`,
    }),
    pgPolicy("blocks_insert_own", {
      for: "insert",
      to: appServerRole,
      withCheck: sql`${t.blockerId} = ${uid}`,
    }),
    pgPolicy("blocks_delete_own", {
      for: "delete",
      to: appServerRole,
      using: sql`${t.blockerId} = ${uid}`,
    }),
  ],
);

/**
 * Public tracking link. Only the SHA-256 hash of the token is stored; the token itself
 * (32 random bytes, base64url) exists only in the URL given to the passenger.
 */
export const shareLinks = pgTable(
  "share_links",
  {
    id: id(),
    rideId: uuid()
      .notNull()
      .references(() => rides.id, { onDelete: "cascade" }),
    passengerId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    tokenHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("share_links_token_hash_uq").on(t.tokenHash),
    index("share_links_ride_idx").on(t.rideId),
    pgPolicy("share_links_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.passengerId} = ${uid}`,
    }),
    pgPolicy("share_links_write_own", {
      for: "all",
      to: appServerRole,
      using: sql`${t.passengerId} = ${uid}`,
      withCheck: sql`${t.passengerId} = ${uid}`,
    }),
  ],
);
