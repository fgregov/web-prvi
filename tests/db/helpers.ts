import { randomInt, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import { withUser } from "@/db/rls";
import { ridePoints, rides, vehiclePlates, vehicles } from "@/db/schema";
import { dbErrorKey } from "@/lib/db-errors";

export { withUser };

/** Owner connection (bypasses RLS) for arranging test data. */
export const owner = () => getDb();

export async function createUser(
  opts: { firstName?: string; minor?: boolean } = {},
): Promise<{ id: string; phone: string }> {
  const id = randomUUID();
  const phone = `3859${String(randomInt(0, 99_999_999)).padStart(8, "0")}`;
  await owner().execute(
    sql`insert into auth.users (id, phone, phone_confirmed_at) values (${id}, ${phone}, now())`,
  );
  await owner().execute(sql`
    update public.profiles set first_name = ${opts.firstName ?? "Test"}, last_name = 'T.', is_minor = ${opts.minor ?? false}
    where id = ${id}`);
  return { id, phone };
}

export async function createVehicle(ownerId: string, plate = "RI 000-XX"): Promise<string> {
  const [v] = await owner()
    .insert(vehicles)
    .values({ ownerId, make: "Škoda", model: "Fabia", color: "zelena", seats: 4 })
    .returning({ id: vehicles.id });
  await owner().insert(vehiclePlates).values({ vehicleId: v!.id, plate });
  return v!.id;
}

export async function createRide(
  driverId: string,
  opts: {
    seats?: number;
    autoAccept?: boolean;
    departureInMinutes?: number;
    pricePerSeatCents?: number;
    plate?: string;
  } = {},
): Promise<string> {
  const vehicleId = await createVehicle(driverId, opts.plate);
  const seats = opts.seats ?? 3;
  const departureAt = new Date(Date.now() + (opts.departureInMinutes ?? 24 * 60) * 60_000);
  const [ride] = await owner()
    .insert(rides)
    .values({
      driverId,
      vehicleId,
      departureAt,
      arrivalAt: new Date(departureAt.getTime() + 30 * 60_000),
      originName: "Dražice – crkva",
      originLocation: { lng: 14.4921, lat: 45.3849 },
      destinationName: "Rijeka – Delta",
      destinationLocation: { lng: 14.4475, lat: 45.3268 },
      distanceM: 11_000,
      seatsTotal: seats,
      seatsAvailable: seats,
      pricePerSeatCents: opts.pricePerSeatCents ?? 40,
      autoAccept: opts.autoAccept ?? true,
    })
    .returning({ id: rides.id });
  await owner()
    .insert(ridePoints)
    .values([
      {
        rideId: ride!.id,
        idx: 0,
        name: "Dražice – crkva",
        location: { lng: 14.4921, lat: 45.3849 },
        cumDistanceM: 0,
      },
      {
        rideId: ride!.id,
        idx: 1,
        name: "Rijeka – Delta",
        location: { lng: 14.4475, lat: 45.3268 },
        etaOffsetMin: 30,
        cumDistanceM: 11_000,
      },
    ]);
  return ride!.id;
}

/** Books through public.create_booking() as the given user (as the app does). */
export function book(
  userId: string,
  rideId: string,
  opts: { seats?: number; priceCents?: number; passengerId?: string } = {},
) {
  const seats = opts.seats ?? 1;
  return withUser({ id: userId }, async (tx) => {
    const rows = await tx.execute<{ id: string; status: string }>(sql`
      select id, status from public.create_booking(
        ${rideId}::uuid, ${seats}, 0::smallint, 1::smallint, ${opts.priceCents ?? 40 * seats}, ${opts.passengerId ?? null}::uuid)`);
    return rows[0]!;
  });
}

/**
 * Runs as the browser would through Supabase's API with the user's JWT:
 * role `authenticated`, which has read grants only.
 */
export function asBrowser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const claims = JSON.stringify({ sub: userId, role: "authenticated" });
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('request.jwt.claims', ${claims}, true)`);
    await tx.execute(sql`set local role authenticated`);
    return fn(tx);
  });
}

/** Postgres error code (SQLSTATE) of a failed query, walking Drizzle's cause chain. */
export function pgCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let i = 0; current && i < 5; i++) {
    if (
      typeof current === "object" &&
      current !== null &&
      "code" in current &&
      typeof current.code === "string"
    ) {
      return current.code;
    }
    current = current instanceof Error ? current.cause : undefined;
  }
  return undefined;
}

export async function rejection(
  promise: Promise<unknown>,
): Promise<{ key?: string; code?: string }> {
  try {
    await promise;
  } catch (error) {
    return { key: dbErrorKey(error), code: pgCode(error) };
  }
  throw new Error("Expected the operation to fail, but it succeeded.");
}
