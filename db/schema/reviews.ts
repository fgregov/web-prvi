import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgPolicy,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authenticatedRole, id, timestamps, uid } from "./_shared";
import { profiles } from "./profiles";
import { rides } from "./rides";

/**
 * Unique per (ride, author, subject): a driver rates each passenger separately.
 * Published only when both sides have rated or the 7-day window ends.
 * No write policies: written by a SECURITY DEFINER function (phase 6).
 */
export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    rideId: uuid()
      .notNull()
      .references(() => rides.id, { onDelete: "cascade" }),
    authorId: uuid().references(() => profiles.id, { onDelete: "set null" }),
    subjectId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    rating: smallint().notNull(),
    comment: text(),
    publishedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("reviews_ride_author_subject_uq").on(t.rideId, t.authorId, t.subjectId),
    index("reviews_subject_published_idx").on(t.subjectId, t.publishedAt),
    check("reviews_rating_range", sql`${t.rating} between 1 and 5`),
    check("reviews_not_self", sql`${t.authorId} is distinct from ${t.subjectId}`),
    check("reviews_comment_length", sql`char_length(${t.comment}) <= 500`),
    pgPolicy("reviews_select", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.authorId} = ${uid} or ${t.publishedAt} is not null`,
    }),
  ],
);
