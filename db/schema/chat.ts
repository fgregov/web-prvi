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
import { appServerRole, authenticatedRole, deletedAt, id, timestamps, uid } from "./_shared";
import { profiles } from "./profiles";
import { rides } from "./rides";

/** One conversation per (ride, passenger), opened together with the booking. */
export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    rideId: uuid()
      .notNull()
      .references(() => rides.id, { onDelete: "cascade" }),
    driverId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    passengerId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    lockedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("conversations_ride_passenger_uq").on(t.rideId, t.passengerId),
    index("conversations_driver_idx").on(t.driverId),
    index("conversations_passenger_idx").on(t.passengerId),
    pgPolicy("conversations_select_participant", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.driverId} = ${uid} or ${t.passengerId} = ${uid} or (select public.is_guardian_of(${t.passengerId}))`,
    }),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: uuid().references(() => profiles.id, { onDelete: "set null" }),
    body: text().notNull(),
    quickReplyKey: text(),
    readAt: timestamp({ withTimezone: true }),
    deletedAt: deletedAt(),
    ...timestamps,
  },
  (t) => [
    index("messages_conversation_created_idx").on(t.conversationId, t.createdAt),
    check("messages_body_length", sql`char_length(${t.body}) between 1 and 1000`),
    pgPolicy("messages_select_participant", {
      for: "select",
      to: authenticatedRole,
      using: sql`(select public.is_conversation_participant(${t.conversationId}))`,
    }),
    pgPolicy("messages_insert_participant", {
      for: "insert",
      to: appServerRole,
      withCheck: sql`${t.senderId} = ${uid} and (select public.can_send_message(${t.conversationId}))`,
    }),
    // Only read_at may change, and only by the recipient (enforced by guard_message_update trigger).
    pgPolicy("messages_update_recipient", {
      for: "update",
      to: appServerRole,
      using: sql`(select public.is_conversation_participant(${t.conversationId})) and ${t.senderId} is distinct from ${uid}`,
      withCheck: sql`(select public.is_conversation_participant(${t.conversationId})) and ${t.senderId} is distinct from ${uid}`,
    }),
  ],
);
