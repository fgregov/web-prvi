import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getConnection } from "@/db/client";
import { asBrowser, book, createRide, createUser, owner, rejection, withUser } from "./helpers";

type Ids = {
  driver: string;
  passenger: string;
  stranger: string;
  rideId: string;
  bookingId: string;
  conversationId: string;
};

let ids: Ids;
let driverPhone: string;

beforeAll(async () => {
  const driver = await createUser({ firstName: "Vozač" });
  const passenger = await createUser({ firstName: "Putnik" });
  const stranger = await createUser({ firstName: "Stranac" });
  driverPhone = driver.phone;
  const rideId = await createRide(driver.id, { autoAccept: true, plate: "RI 777-TT" });
  const booking = await book(passenger.id, rideId);
  const [conv] = await owner().execute<{ id: string }>(
    sql`select id from public.conversations where ride_id = ${rideId} and passenger_id = ${passenger.id}`,
  );
  await owner().execute(sql`
    insert into public.messages (conversation_id, sender_id, body)
    values (${conv!.id}, ${passenger.id}, 'Čekam kod crkve.')`);
  ids = {
    driver: driver.id,
    passenger: passenger.id,
    stranger: stranger.id,
    rideId,
    bookingId: booking.id,
    conversationId: conv!.id,
  };
});

afterAll(async () => {
  await getConnection().client.end();
});

describe("messages", () => {
  it("are visible to the conversation participants", async () => {
    for (const user of [ids.driver, ids.passenger]) {
      const rows = await withUser({ id: user }, (tx) =>
        tx.execute(
          sql`select body from public.messages where conversation_id = ${ids.conversationId}`,
        ),
      );
      expect(rows).toHaveLength(1);
    }
  });

  it("are not visible to anyone else, on the server or in the browser", async () => {
    const viaServer = await withUser({ id: ids.stranger }, (tx) =>
      tx.execute(sql`select * from public.messages`),
    );
    const viaBrowser = await asBrowser(ids.stranger, (tx) =>
      tx.execute(sql`select * from public.messages`),
    );
    const conversations = await asBrowser(ids.stranger, (tx) =>
      tx.execute(sql`select * from public.conversations`),
    );
    expect(viaServer).toHaveLength(0);
    expect(viaBrowser).toHaveLength(0);
    expect(conversations).toHaveLength(0);
  });

  it("cannot be sent into someone else's conversation", async () => {
    const result = await rejection(
      withUser({ id: ids.stranger }, (tx) =>
        tx.execute(
          sql`insert into public.messages (conversation_id, sender_id, body) values (${ids.conversationId}, ${ids.stranger}, 'Bok')`,
        ),
      ),
    );
    expect(result.code).toBe("42501");
  });

  it("cannot be written directly from the browser, even by a participant", async () => {
    const result = await rejection(
      asBrowser(ids.passenger, (tx) =>
        tx.execute(
          sql`insert into public.messages (conversation_id, sender_id, body) values (${ids.conversationId}, ${ids.passenger}, 'Bok')`,
        ),
      ),
    );
    expect(result.code).toBe("42501");
  });

  it("cannot be sent once the conversation is locked", async () => {
    await owner().execute(
      sql`update public.conversations set locked_at = now() where id = ${ids.conversationId}`,
    );
    try {
      const result = await rejection(
        withUser({ id: ids.passenger }, (tx) =>
          tx.execute(
            sql`insert into public.messages (conversation_id, sender_id, body) values (${ids.conversationId}, ${ids.passenger}, 'Bok')`,
          ),
        ),
      );
      expect(result.code).toBe("42501");
    } finally {
      await owner().execute(
        sql`update public.conversations set locked_at = null where id = ${ids.conversationId}`,
      );
    }
  });
});

describe("phone numbers", () => {
  it("are not readable from auth.users or profiles by other users", async () => {
    const authUsers = await rejection(
      asBrowser(ids.passenger, (tx) => tx.execute(sql`select phone from auth.users`)),
    );
    expect(authUsers.code).toBe("42501");

    const profiles = await withUser({ id: ids.passenger }, (tx) =>
      tx.execute(sql`select * from public.profiles`),
    );
    expect(profiles.map((p) => p.id)).toEqual([ids.passenger]);
    expect(Object.keys(profiles[0]!)).not.toContain("phone");
  });

  it("are revealed by get_booking_contact only for a confirmed booking", async () => {
    const forPassenger = await withUser({ id: ids.passenger }, (tx) =>
      tx.execute<{ driver_phone: string; vehicle_plate: string }>(
        sql`select * from public.get_booking_contact(${ids.bookingId})`,
      ),
    );
    expect(forPassenger).toHaveLength(1);
    expect(forPassenger[0]!.driver_phone).toBe(driverPhone);
    expect(forPassenger[0]!.vehicle_plate).toBe("RI 777-TT");

    const forStranger = await withUser({ id: ids.stranger }, (tx) =>
      tx.execute(sql`select * from public.get_booking_contact(${ids.bookingId})`),
    );
    expect(forStranger).toHaveLength(0);
  });

  it("are not revealed while the booking is pending", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const rideId = await createRide(driver.id, { autoAccept: false });
    const booking = await book(passenger.id, rideId);
    expect(booking.status).toBe("pending");
    const rows = await withUser({ id: passenger.id }, (tx) =>
      tx.execute(sql`select * from public.get_booking_contact(${booking.id})`),
    );
    expect(rows).toHaveLength(0);
  });

  it("get_booking_contact cannot be called from the browser", async () => {
    const result = await rejection(
      asBrowser(ids.passenger, (tx) =>
        tx.execute(sql`select * from public.get_booking_contact(${ids.bookingId})`),
      ),
    );
    expect(result.code).toBe("42501");
  });
});

describe("registration plates", () => {
  it("are readable by the vehicle owner only", async () => {
    const own = await withUser({ id: ids.driver }, (tx) =>
      tx.execute(sql`select plate from public.vehicle_plates`),
    );
    expect(own.map((r) => r.plate)).toContain("RI 777-TT");

    for (const user of [ids.passenger, ids.stranger]) {
      const rows = await asBrowser(user, (tx) =>
        tx.execute(sql`select plate from public.vehicle_plates`),
      );
      expect(rows).toHaveLength(0);
    }
  });

  it("are not part of the vehicles table that everyone can read", async () => {
    const rows = await asBrowser(ids.stranger, (tx) =>
      tx.execute(sql`select * from public.vehicles limit 1`),
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(Object.keys(rows[0]!)).not.toContain("plate");
  });
});

describe("profiles", () => {
  it("expose only public columns to other users through public_profiles", async () => {
    const rows = await asBrowser(ids.stranger, (tx) =>
      tx.execute(sql`select * from public.public_profiles where id = ${ids.driver}`),
    );
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]!)).not.toEqual(expect.arrayContaining(["role"]));
    expect(Object.keys(rows[0]!)).not.toContain("no_show_count");
  });

  it("cannot be promoted to admin by their owner", async () => {
    const result = await rejection(
      withUser({ id: ids.stranger }, (tx) =>
        tx.execute(sql`update public.profiles set role = 'admin' where id = ${ids.stranger}`),
      ),
    );
    expect(result.code).toBe("42501");
  });

  it("can update their own public fields", async () => {
    await withUser({ id: ids.stranger }, (tx) =>
      tx.execute(sql`update public.profiles set bio = 'Novi opis' where id = ${ids.stranger}`),
    );
    const [row] = await owner().execute<{ bio: string }>(
      sql`select bio from public.profiles where id = ${ids.stranger}`,
    );
    expect(row!.bio).toBe("Novi opis");
  });

  it("of blocked users disappear from public_profiles and rides, in both directions", async () => {
    await owner().execute(
      sql`insert into public.blocks (blocker_id, blocked_id) values (${ids.driver}, ${ids.stranger})`,
    );
    try {
      for (const [viewer, other] of [
        [ids.stranger, ids.driver],
        [ids.driver, ids.stranger],
      ] as const) {
        const rows = await asBrowser(viewer, (tx) =>
          tx.execute(sql`select id from public.public_profiles where id = ${other}`),
        );
        expect(rows).toHaveLength(0);
      }
      const rides = await asBrowser(ids.stranger, (tx) =>
        tx.execute(sql`select id from public.rides where id = ${ids.rideId}`),
      );
      expect(rides).toHaveLength(0);
    } finally {
      await owner().execute(sql`delete from public.blocks where blocker_id = ${ids.driver}`);
    }
  });
});

describe("bookings", () => {
  it("cannot be made for your own ride", async () => {
    const result = await rejection(book(ids.driver, ids.rideId));
    expect(result.key).toBe("own_ride");
  });

  it("cannot be inserted directly, bypassing create_booking", async () => {
    const result = await rejection(
      withUser({ id: ids.stranger }, (tx) =>
        tx.execute(sql`
          insert into public.bookings (ride_id, passenger_id, booked_by_id, seats, pickup_point_idx, dropoff_point_idx, price_cents, status)
          values (${ids.rideId}, ${ids.stranger}, ${ids.stranger}, 1, 0, 1, 40, 'confirmed')`),
      ),
    );
    expect(result.code).toBe("42501");
  });

  it("are visible to the passenger and the driver, not to others", async () => {
    const forDriver = await asBrowser(ids.driver, (tx) =>
      tx.execute(sql`select id from public.bookings where ride_id = ${ids.rideId}`),
    );
    const forStranger = await asBrowser(ids.stranger, (tx) =>
      tx.execute(sql`select id from public.bookings`),
    );
    expect(forDriver).toHaveLength(1);
    expect(forStranger).toHaveLength(0);
  });

  it("enforce the price cap in the database", async () => {
    const passenger = await createUser();
    const result = await rejection(book(passenger.id, ids.rideId, { priceCents: 41 }));
    expect(result.key).toBe("invalid_price");
  });

  it("free seats cannot be changed directly by the driver", async () => {
    const result = await rejection(
      withUser({ id: ids.driver }, (tx) =>
        tx.execute(sql`update public.rides set seats_available = 3 where id = ${ids.rideId}`),
      ),
    );
    expect(result.code).toBe("42501");
  });
});

describe("admin data", () => {
  it("app settings and the audit log are not readable from the browser", async () => {
    for (const table of ["app_settings", "admin_audit_log", "rate_limit_buckets"]) {
      const result = await rejection(
        asBrowser(ids.passenger, (tx) => tx.execute(sql.raw(`select * from public.${table}`))),
      );
      expect(result.code).toBe("42501");
    }
  });
});
