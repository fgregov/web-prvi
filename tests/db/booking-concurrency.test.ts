import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getConnection } from "@/db/client";
import { book, createRide, createUser, owner } from "./helpers";
import { dbErrorKey } from "@/lib/db-errors";

afterAll(async () => {
  await getConnection().client.end();
});

async function seatsAvailable(rideId: string): Promise<number> {
  const [row] = await owner().execute<{ seats_available: number }>(
    sql`select seats_available from public.rides where id = ${rideId}`,
  );
  return row!.seats_available;
}

describe("concurrent bookings", () => {
  it("of the last free seat: exactly one succeeds", async () => {
    const driver = await createUser();
    const rideId = await createRide(driver.id, { seats: 1 });
    const passengers = await Promise.all([createUser(), createUser()]);

    const results = await Promise.allSettled(passengers.map((p) => book(p.id, rideId)));

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(dbErrorKey(rejected[0]!.reason)).toBe("no_seats");
    expect(await seatsAvailable(rideId)).toBe(0);
  });

  it("never exceed capacity under load (8 passengers, 3 seats)", async () => {
    const driver = await createUser();
    const rideId = await createRide(driver.id, { seats: 3 });
    const passengers = await Promise.all(Array.from({ length: 8 }, () => createUser()));

    const results = await Promise.allSettled(passengers.map((p) => book(p.id, rideId)));

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    const [{ booked }] = (await owner().execute<{ booked: number }>(
      sql`select coalesce(sum(seats), 0)::int as booked from public.bookings where ride_id = ${rideId}`,
    )) as unknown as [{ booked: number }];
    expect(booked).toBe(3);
    expect(await seatsAvailable(rideId)).toBe(0);
  });

  it("a request for more seats than are free fails without taking any", async () => {
    const driver = await createUser();
    const rideId = await createRide(driver.id, { seats: 2 });
    const passenger = await createUser();
    await expect(book(passenger.id, rideId, { seats: 3, priceCents: 120 })).rejects.toSatisfy(
      (error: unknown) => dbErrorKey(error) === "no_seats",
    );
    expect(await seatsAvailable(rideId)).toBe(2);
  });

  it("the same passenger cannot book the same ride twice", async () => {
    const driver = await createUser();
    const rideId = await createRide(driver.id, { seats: 3 });
    const passenger = await createUser();
    await book(passenger.id, rideId);
    await expect(book(passenger.id, rideId)).rejects.toSatisfy(
      (error: unknown) => dbErrorKey(error) === "already_booked",
    );
    expect(await seatsAvailable(rideId)).toBe(2);
  });

  it("closes 15 minutes before departure", async () => {
    const driver = await createUser();
    const rideId = await createRide(driver.id, { departureInMinutes: 10 });
    const passenger = await createUser();
    await expect(book(passenger.id, rideId)).rejects.toSatisfy(
      (error: unknown) => dbErrorKey(error) === "booking_closed",
    );
  });
});
