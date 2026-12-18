import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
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
  geographyLine,
  geographyPoint,
  id,
  rideStatus,
  seriesStatus,
  timestamps,
  uid,
} from "./_shared";
import { stops } from "./places";
import { profiles } from "./profiles";
import { vehicles } from "./vehicles";

export type RidePreferences = {
  smoking?: boolean;
  pets?: boolean;
  luggage?: "none" | "small" | "large";
  music?: boolean;
  chat?: "quiet" | "some" | "chatty";
};

/** Template waypoint of a series; materialised into ride_points for every occurrence. */
export type SeriesWaypoint = {
  name: string;
  lng: number;
  lat: number;
  stopId?: string;
  /** Minutes after departure. */
  etaOffsetMin: number;
};

const notBlockedWithDriver = (driverId: AnyPgColumn) =>
  sql`not (select public.is_blocked_between(${uid}, ${driverId}))`;

/** A recurring ride (e.g. Mon–Fri 7:15 Dražice → Rijeka). departure_time is Europe/Zagreb local time. */
export const rideSeries = pgTable(
  "ride_series",
  {
    id: id(),
    driverId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    vehicleId: uuid()
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    originName: text().notNull(),
    originLocation: geographyPoint().notNull(),
    originStopId: uuid().references(() => stops.id, { onDelete: "set null" }),
    destinationName: text().notNull(),
    destinationLocation: geographyPoint().notNull(),
    destinationStopId: uuid().references(() => stops.id, { onDelete: "set null" }),
    waypoints: jsonb().$type<SeriesWaypoint[]>().notNull().default([]),
    weekdays: smallint().array().notNull(),
    departureTime: time().notNull(),
    durationMin: integer().notNull(),
    startDate: date().notNull(),
    endDate: date(),
    seats: integer().notNull(),
    pricePerSeatCents: integer().notNull(),
    autoAccept: boolean().notNull().default(false),
    preferences: jsonb().$type<RidePreferences>().notNull().default({}),
    note: text(),
    status: seriesStatus().notNull().default("active"),
    returnSeriesId: uuid().references((): AnyPgColumn => rideSeries.id, { onDelete: "set null" }),
    distanceM: integer().notNull(),
    routeGeometry: geographyLine(),
    ...timestamps,
  },
  (t) => [
    index("ride_series_driver_idx").on(t.driverId),
    index("ride_series_origin_gist").using("gist", t.originLocation),
    index("ride_series_destination_gist").using("gist", t.destinationLocation),
    index("ride_series_route_gist").using("gist", t.routeGeometry),
    check("ride_series_seats_range", sql`${t.seats} between 1 and 6`),
    check("ride_series_price_nonneg", sql`${t.pricePerSeatCents} >= 0`),
    check(
      "ride_series_weekdays",
      sql`cardinality(${t.weekdays}) between 1 and 7 and ${t.weekdays} <@ array[1,2,3,4,5,6,7]::smallint[]`,
    ),
    check("ride_series_dates", sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`),
    check("ride_series_note_length", sql`char_length(${t.note}) <= 300`),
    check("ride_series_waypoints_max", sql`jsonb_array_length(${t.waypoints}) <= 3`),
    check("ride_series_distance_pos", sql`${t.distanceM} > 0`),
    check("ride_series_duration_pos", sql`${t.durationMin} > 0`),
    pgPolicy("ride_series_select", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.driverId} = ${uid} or ${notBlockedWithDriver(t.driverId)}`,
    }),
    pgPolicy("ride_series_write_driver", {
      for: "all",
      to: appServerRole,
      using: sql`${t.driverId} = ${uid}`,
      withCheck: sql`${t.driverId} = ${uid}`,
    }),
  ],
);

/**
 * A single occurrence (one-off ride, or one date of a series). Seat counts are changed
 * only by booking functions; the guard_ride_seats trigger rejects direct changes.
 */
export const rides = pgTable(
  "rides",
  {
    id: id(),
    seriesId: uuid().references(() => rideSeries.id, { onDelete: "set null" }),
    occurrenceDate: date(),
    isModified: boolean().notNull().default(false),
    driverId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    vehicleId: uuid()
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    departureAt: timestamp({ withTimezone: true }).notNull(),
    arrivalAt: timestamp({ withTimezone: true }).notNull(),
    originName: text().notNull(),
    originLocation: geographyPoint().notNull(),
    destinationName: text().notNull(),
    destinationLocation: geographyPoint().notNull(),
    routeGeometry: geographyLine(),
    distanceM: integer().notNull(),
    seatsTotal: integer().notNull(),
    seatsAvailable: integer().notNull(),
    pricePerSeatCents: integer().notNull(),
    autoAccept: boolean().notNull().default(false),
    preferences: jsonb().$type<RidePreferences>().notNull().default({}),
    note: text(),
    status: rideStatus().notNull().default("scheduled"),
    returnRideId: uuid().references((): AnyPgColumn => rides.id, { onDelete: "set null" }),
    startedAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    cancelledReason: text(),
    ...timestamps,
  },
  (t) => [
    index("rides_departure_status_idx").on(t.departureAt, t.status),
    index("rides_driver_departure_idx").on(t.driverId, t.departureAt),
    index("rides_origin_gist").using("gist", t.originLocation),
    index("rides_destination_gist").using("gist", t.destinationLocation),
    index("rides_route_gist").using("gist", t.routeGeometry),
    uniqueIndex("rides_series_occurrence_uq").on(t.seriesId, t.occurrenceDate),
    check("rides_seats_total_range", sql`${t.seatsTotal} between 1 and 6`),
    check("rides_seats_available_range", sql`${t.seatsAvailable} between 0 and ${t.seatsTotal}`),
    check("rides_price_nonneg", sql`${t.pricePerSeatCents} >= 0`),
    check("rides_arrival_after_departure", sql`${t.arrivalAt} > ${t.departureAt}`),
    check("rides_note_length", sql`char_length(${t.note}) <= 300`),
    check("rides_distance_pos", sql`${t.distanceM} > 0`),
    pgPolicy("rides_select", {
      for: "select",
      to: authenticatedRole,
      using: sql`${t.driverId} = ${uid} or ${notBlockedWithDriver(t.driverId)}`,
    }),
    pgPolicy("rides_write_driver", {
      for: "all",
      to: appServerRole,
      using: sql`${t.driverId} = ${uid}`,
      withCheck: sql`${t.driverId} = ${uid}`,
    }),
  ],
);

/**
 * All points of a ride in order: idx 0 = origin, last idx = destination, waypoints between.
 * Lets the search find "origin or waypoint within 3 km of A and a later point within 3 km of B"
 * with one GiST-indexed query. cum_distance_m supports proportional prices for partial trips.
 */
export const ridePoints = pgTable(
  "ride_points",
  {
    id: id(),
    rideId: uuid()
      .notNull()
      .references(() => rides.id, { onDelete: "cascade" }),
    idx: smallint().notNull(),
    name: text().notNull(),
    location: geographyPoint().notNull(),
    stopId: uuid().references(() => stops.id, { onDelete: "set null" }),
    etaOffsetMin: integer().notNull().default(0),
    cumDistanceM: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("ride_points_ride_idx_uq").on(t.rideId, t.idx),
    index("ride_points_location_gist").using("gist", t.location),
    check("ride_points_idx_range", sql`${t.idx} between 0 and 4`),
    check("ride_points_nonneg", sql`${t.etaOffsetMin} >= 0 and ${t.cumDistanceM} >= 0`),
    pgPolicy("ride_points_select", {
      for: "select",
      to: authenticatedRole,
      using: sql`exists (select 1 from public.rides r where r.id = ${t.rideId})`,
    }),
    pgPolicy("ride_points_write_driver", {
      for: "all",
      to: appServerRole,
      using: sql`exists (select 1 from public.rides r where r.id = ${t.rideId} and r.driver_id = ${uid})`,
      withCheck: sql`exists (select 1 from public.rides r where r.id = ${t.rideId} and r.driver_id = ${uid})`,
    }),
  ],
);
