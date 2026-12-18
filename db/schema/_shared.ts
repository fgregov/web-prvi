import { sql } from "drizzle-orm";
import { customType, pgEnum, pgRole, timestamp, uuid } from "drizzle-orm/pg-core";
import { anonRole, authenticatedRole } from "drizzle-orm/supabase";

export { anonRole, authenticatedRole };

/**
 * Role used by server-side code (Server Actions, route handlers) through withUser().
 * It inherits `authenticated` (so read policies and auth.uid() apply) and is the only
 * role with INSERT/UPDATE/DELETE grants. Browsers holding the public anon key can
 * therefore read what RLS allows, but never write directly. Created in migration 0000.
 */
export const appServerRole = pgRole("app_server").existing();

export type GeoPoint = { lng: number; lat: number };

/** Parses a PostGIS EWKB (hex) point, as returned by postgres for geography columns. */
export function parseEwkbPoint(hex: string): GeoPoint {
  const buf = Buffer.from(hex, "hex");
  const littleEndian = buf.readUInt8(0) === 1;
  const type = littleEndian ? buf.readUInt32LE(1) : buf.readUInt32BE(1);
  const hasSrid = (type & 0x20000000) !== 0;
  const offset = hasSrid ? 9 : 5;
  const read = (o: number) => (littleEndian ? buf.readDoubleLE(o) : buf.readDoubleBE(o));
  return { lng: read(offset), lat: read(offset + 8) };
}

/** geography(Point, 4326), mapped to { lng, lat }. */
export const geographyPoint = customType<{ data: GeoPoint; driverData: string }>({
  dataType() {
    return "geography(Point,4326)";
  },
  toDriver(value) {
    return `SRID=4326;POINT(${value.lng} ${value.lat})`;
  },
  fromDriver(value) {
    return parseEwkbPoint(value);
  },
});

/** geography(LineString, 4326). Kept as raw driver value; read with ST_AsGeoJSON when needed. */
export const geographyLine = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geography(LineString,4326)";
  },
});

export const id = () => uuid().primaryKey().defaultRandom();

export const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
};

export const deletedAt = () => timestamp({ withTimezone: true });

/** auth.uid() as SQL, for policies. */
export const uid = sql`(select auth.uid())`;

export const userRole = pgEnum("user_role", ["user", "admin"]);
export const rideStatus = pgEnum("ride_status", ["scheduled", "started", "completed", "cancelled"]);
export const seriesStatus = pgEnum("series_status", ["active", "paused", "ended", "cancelled"]);
export const bookingStatus = pgEnum("booking_status", [
  "awaiting_guardian",
  "pending",
  "confirmed",
  "rejected",
  "expired",
  "cancelled_by_passenger",
  "cancelled_by_driver",
  "completed",
  "no_show",
]);
export const standingBookingStatus = pgEnum("standing_booking_status", [
  "awaiting_guardian",
  "pending",
  "confirmed",
  "rejected",
  "cancelled",
]);
export const reportTarget = pgEnum("report_target", ["user", "ride", "message"]);
export const reportReason = pgEnum("report_reason", [
  "inappropriate",
  "dangerous_driving",
  "fraud",
  "overcharging",
  "other",
]);
export const reportStatus = pgEnum("report_status", [
  "open",
  "dismissed",
  "warned",
  "suspended",
  "banned",
]);
export const notificationEvent = pgEnum("notification_event", [
  "booking_new",
  "booking_confirmed",
  "booking_rejected",
  "booking_cancelled",
  "message_new",
  "reminder",
  "saved_route_match",
  "review_request",
  "guardian_approval",
  "ride_started",
  "ride_completed",
]);
export const legalKind = pgEnum("legal_kind", ["terms", "privacy"]);
