import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { anonRole, appServerRole, authenticatedRole, id, legalKind, timestamps } from "./_shared";
import { profiles } from "./profiles";

/**
 * Append-only log of admin actions. RLS enabled without policies: only privileged
 * server code (withAdmin) writes it; UPDATE/DELETE are rejected by a trigger.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: id(),
    adminId: uuid().references(() => profiles.id, { onDelete: "set null" }),
    action: text().notNull(),
    targetType: text().notNull(),
    targetId: text(),
    details: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    index("admin_audit_log_created_idx").on(t.createdAt),
    index("admin_audit_log_admin_idx").on(t.adminId),
  ],
).enableRLS();

/**
 * Business rules that must not be hard-coded (cost per km, limits, deadlines), because
 * the legal framework for cost sharing in Croatia is not yet confirmed.
 * Readable by server code; written only through admin actions.
 */
export const appSettings = pgTable(
  "app_settings",
  {
    key: text().primaryKey(),
    value: jsonb().notNull(),
    updatedBy: uuid().references(() => profiles.id, { onDelete: "set null" }),
    ...timestamps,
  },
  () => [
    pgPolicy("app_settings_select_server", { for: "select", to: appServerRole, using: sql`true` }),
  ],
);

/** Versions of the terms of use and privacy policy; profiles store the accepted version. */
export const legalDocuments = pgTable(
  "legal_documents",
  {
    id: id(),
    kind: legalKind().notNull(),
    version: text().notNull(),
    publishedAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("legal_documents_kind_version_uq").on(t.kind, t.version),
    pgPolicy("legal_documents_select_all", {
      for: "select",
      to: [anonRole, authenticatedRole],
      using: sql`true`,
    }),
  ],
);

/** Fixed-window counters for public.consume_rate_limit(). Not accessible to clients. */
export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    key: text().notNull(),
    windowStart: timestamp({ withTimezone: true }).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.windowStart] }),
    index("rate_limit_buckets_window_idx").on(t.windowStart),
  ],
).enableRLS();
