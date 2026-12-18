import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgPolicy,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  authenticatedRole,
  bookingStatus,
  id,
  standingBookingStatus,
  timestamps,
  uid,
} from "./_shared";
import { profiles } from "./profiles";
import { rides, rideSeries } from "./rides";

/**
 * "Every time" booking of a series, confirmed once by the driver. Occurrence bookings
 * reference it through bookings.standing_booking_id.
 * No write policies: created and changed only by SECURITY DEFINER booking functions.
 */
export const standingBookings = pgTable(
  "standing_bookings",
  {
    id: id(),
    seriesId: uuid()
      .notNull()
      .references(() => rideSeries.id, { onDelete: "cascade" }),
    passengerId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    bookedById: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    seats: integer().notNull(),
    pickupPointIdx: smallint().notNull(),
    dropoffPointIdx: smallint().notNull(),
    status: standingBookingStatus().notNull().default("pending"),
    ...timestamps,
  },
  (t) => [
    index("standing_bookings_series_idx").on(t.seriesId),
    index("standing_bookings_passenger_idx").on(t.passengerId),
    uniqueIndex("standing_bookings_active_uq")
      .on(t.seriesId, t.passengerId)
      .where(sql`${t.status} in ('awaiting_guardian', 'pending', 'confirmed')`),
    check("standing_bookings_seats_range", sql`${t.seats} between 1 and 6`),
    check("standing_bookings_points_order", sql`${t.pickupPointIdx} < ${t.dropoffPointIdx}`),
    pgPolicy("standing_bookings_select_party", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.passengerId} = ${uid} or ${t.bookedById} = ${uid}
        or (select public.is_guardian_of(${t.passengerId}))
        or exists (select 1 from public.ride_series s where s.id = ${t.seriesId} and s.driver_id = ${uid})`,
    }),
  ],
);

/**
 * A seat reservation on one ride. Seats are taken from rides.seats_available already while
 * pending (see DECISIONS.md), inside public.create_booking() with SELECT … FOR UPDATE.
 * No write policies: all changes go through SECURITY DEFINER functions.
 */
export const bookings = pgTable(
  "bookings",
  {
    id: id(),
    rideId: uuid()
      .notNull()
      .references(() => rides.id, { onDelete: "cascade" }),
    passengerId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    bookedById: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    seats: integer().notNull(),
    pickupPointIdx: smallint().notNull(),
    dropoffPointIdx: smallint().notNull(),
    priceCents: integer().notNull(),
    status: bookingStatus().notNull(),
    standingBookingId: uuid().references(() => standingBookings.id, { onDelete: "set null" }),
    expiresAt: timestamp({ withTimezone: true }),
    guardianApprovedAt: timestamp({ withTimezone: true }),
    notPickedUpReportedAt: timestamp({ withTimezone: true }),
    cancelledReason: text(),
    cancelledLate: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index("bookings_ride_status_idx").on(t.rideId, t.status),
    index("bookings_passenger_status_idx").on(t.passengerId, t.status),
    index("bookings_expires_idx")
      .on(t.expiresAt)
      .where(sql`${t.status} = 'pending'`),
    uniqueIndex("bookings_active_uq")
      .on(t.rideId, t.passengerId)
      .where(sql`${t.status} in ('awaiting_guardian', 'pending', 'confirmed')`),
    check("bookings_seats_range", sql`${t.seats} between 1 and 6`),
    check("bookings_points_order", sql`${t.pickupPointIdx} < ${t.dropoffPointIdx}`),
    check("bookings_price_nonneg", sql`${t.priceCents} >= 0`),
    check("bookings_cancelled_reason_length", sql`char_length(${t.cancelledReason}) <= 300`),
    pgPolicy("bookings_select_party", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.passengerId} = ${uid} or ${t.bookedById} = ${uid}
        or (select public.is_guardian_of(${t.passengerId}))
        or (select public.is_ride_driver(${t.rideId}))`,
    }),
  ],
);
