import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  jsonb,
  pgPolicy,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  appServerRole,
  authenticatedRole,
  geographyPoint,
  id,
  notificationEvent,
  timestamps,
  uid,
} from "./_shared";
import { profiles } from "./profiles";

const ownRow = (userId: AnyPgColumn) => sql`${userId} = ${uid}`;

/** "Stalna ruta": a saved search that notifies the user about new matching rides. */
export const savedRoutes = pgTable(
  "saved_routes",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    originName: text().notNull(),
    originLocation: geographyPoint().notNull(),
    destinationName: text().notNull(),
    destinationLocation: geographyPoint().notNull(),
    radiusKm: smallint().notNull().default(3),
    weekdays: smallint().array().notNull(),
    timeFrom: time().notNull(),
    timeTo: time().notNull(),
    ...timestamps,
  },
  (t) => [
    index("saved_routes_user_idx").on(t.userId),
    index("saved_routes_origin_gist").using("gist", t.originLocation),
    index("saved_routes_destination_gist").using("gist", t.destinationLocation),
    check("saved_routes_radius_range", sql`${t.radiusKm} between 1 and 10`),
    check(
      "saved_routes_weekdays",
      sql`cardinality(${t.weekdays}) between 1 and 7 and ${t.weekdays} <@ array[1,2,3,4,5,6,7]::smallint[]`,
    ),
    pgPolicy("saved_routes_select_own", {
      for: "select",
      to: authenticatedRole,
      using: ownRow(t.userId),
    }),
    pgPolicy("saved_routes_write_own", {
      for: "all",
      to: appServerRole,
      using: ownRow(t.userId),
      withCheck: ownRow(t.userId),
    }),
  ],
);

/** In-app notification + delivery bookkeeping. Inserted by server-side system code. */
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    type: notificationEvent().notNull(),
    payload: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    dedupeKey: text(),
    readAt: timestamp({ withTimezone: true }),
    deliverAfter: timestamp({ withTimezone: true }).notNull().defaultNow(),
    dispatchedAt: timestamp({ withTimezone: true }),
    sentChannels: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    ...timestamps,
  },
  (t) => [
    index("notifications_user_read_idx").on(t.userId, t.readAt),
    index("notifications_dispatch_idx")
      .on(t.deliverAfter)
      .where(sql`${t.dispatchedAt} is null`),
    uniqueIndex("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
    pgPolicy("notifications_select_own", {
      for: "select",
      to: authenticatedRole,
      using: ownRow(t.userId),
    }),
    pgPolicy("notifications_update_own", {
      for: "update",
      to: appServerRole,
      using: ownRow(t.userId),
      withCheck: ownRow(t.userId),
    }),
  ],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    endpoint: text().notNull(),
    keys: jsonb().$type<{ p256dh: string; auth: string }>().notNull(),
    userAgent: text(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint_uq").on(t.endpoint),
    index("push_subscriptions_user_idx").on(t.userId),
    pgPolicy("push_subscriptions_select_own", {
      for: "select",
      to: authenticatedRole,
      using: ownRow(t.userId),
    }),
    pgPolicy("push_subscriptions_write_own", {
      for: "all",
      to: appServerRole,
      using: ownRow(t.userId),
      withCheck: ownRow(t.userId),
    }),
  ],
);

export const notificationSettings = pgTable(
  "notification_settings",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    eventType: notificationEvent().notNull(),
    push: boolean().notNull().default(true),
    email: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("notification_settings_user_event_uq").on(t.userId, t.eventType),
    pgPolicy("notification_settings_select_own", {
      for: "select",
      to: authenticatedRole,
      using: ownRow(t.userId),
    }),
    pgPolicy("notification_settings_write_own", {
      for: "all",
      to: appServerRole,
      using: ownRow(t.userId),
      withCheck: ownRow(t.userId),
    }),
  ],
);
