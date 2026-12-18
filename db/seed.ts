/**
 * Local development data: 5 places around Rijeka, 10 stops, 8 test users, 4 vehicles,
 * 3 recurring series + 2 one-off rides (15 ride occurrences), a few bookings and messages.
 *
 * Run on an empty, migrated database: `pnpm db:seed`.
 * Test users sign in with +385 91 000 000X and code 123456 (supabase/config.jsonc test_otp).
 *
 * Coordinates are approximate (settlement centres / landmarks) and should be checked in
 * the admin panel before any real use.
 */
import "./load-env";
import { createClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { addDaysIso, zonedInstant, zonedIsoDate } from "@/lib/domain/time";
import { estimateCumulativeMeters, type LngLat } from "@/lib/domain/geo";
import { partialPricePerSeatCents, suggestedPricePerSeatCents } from "@/lib/domain/pricing";
import { nextOccurrences } from "@/lib/domain/recurrence";
import { getConnection } from "./client";
import { withUser } from "./rls";
import {
  conversations,
  legalDocuments,
  messages,
  places,
  profiles,
  ridePoints,
  rides,
  rideSeries,
  stops,
  vehiclePlates,
  vehicles,
  type SeriesWaypoint,
} from "./schema";

const PRICING = { costPerKmCents: 15, roundingCents: 10 };
const LEGAL_VERSION = "2026-12-18";

type SeedUser = {
  key: string;
  phone: string;
  firstName: string;
  lastName: string;
  place: PlaceKey;
  bio: string;
  admin?: boolean;
};

type PlaceKey = "drazice" | "jelenje" | "kastav" | "viskovo" | "rijeka";

const placeData: Record<PlaceKey, { name: string; municipality: string; at: LngLat }> = {
  drazice: { name: "Dražice", municipality: "Jelenje", at: { lng: 14.4925, lat: 45.3845 } },
  jelenje: { name: "Jelenje", municipality: "Jelenje", at: { lng: 14.5205, lat: 45.3712 } },
  kastav: { name: "Kastav", municipality: "Kastav", at: { lng: 14.3486, lat: 45.3725 } },
  viskovo: { name: "Viškovo", municipality: "Viškovo", at: { lng: 14.3853, lat: 45.3772 } },
  rijeka: { name: "Rijeka", municipality: "Grad Rijeka", at: { lng: 14.4422, lat: 45.3271 } },
};

const stopData: { key: string; place: PlaceKey; name: string; description: string; at: LngLat }[] =
  [
    {
      key: "drazice-crkva",
      place: "drazice",
      name: "Dražice – crkva",
      description: "Parkiralište kod crkve",
      at: { lng: 14.4921, lat: 45.3849 },
    },
    {
      key: "drazice-cesta",
      place: "drazice",
      name: "Dražice – glavna cesta",
      description: "Autobusno stajalište na glavnoj cesti",
      at: { lng: 14.4898, lat: 45.3826 },
    },
    {
      key: "jelenje-opcina",
      place: "jelenje",
      name: "Jelenje – općina",
      description: "Parkiralište kod zgrade općine",
      at: { lng: 14.5201, lat: 45.3709 },
    },
    {
      key: "kastav-centar",
      place: "kastav",
      name: "Kastav – centar",
      description: "Parkiralište ispod starog grada",
      at: { lng: 14.3492, lat: 45.3731 },
    },
    {
      key: "viskovo-centar",
      place: "viskovo",
      name: "Viškovo – centar",
      description: "Kod zgrade općine",
      at: { lng: 14.3849, lat: 45.3768 },
    },
    {
      key: "viskovo-marinici",
      place: "viskovo",
      name: "Viškovo – Marinići",
      description: "Autobusno stajalište",
      at: { lng: 14.3958, lat: 45.3699 },
    },
    {
      key: "rijeka-delta",
      place: "rijeka",
      name: "Rijeka – Delta",
      description: "Autobusni kolodvor Delta",
      at: { lng: 14.4475, lat: 45.3268 },
    },
    {
      key: "rijeka-zabica",
      place: "rijeka",
      name: "Rijeka – Žabica",
      description: "Glavni autobusni kolodvor",
      at: { lng: 14.4383, lat: 45.3265 },
    },
    {
      key: "rijeka-kbc-susak",
      place: "rijeka",
      name: "Rijeka – KBC Sušak",
      description: "Ulaz u bolnicu",
      at: { lng: 14.4566, lat: 45.3307 },
    },
    {
      key: "rijeka-kampus",
      place: "rijeka",
      name: "Rijeka – Kampus Trsat",
      description: "Sveučilišni kampus",
      at: { lng: 14.4655, lat: 45.3387 },
    },
  ];

const users: SeedUser[] = [
  {
    key: "ana",
    phone: "385910000001",
    firstName: "Ana",
    lastName: "H.",
    place: "rijeka",
    bio: "Administratorica.",
    admin: true,
  },
  {
    key: "marko",
    phone: "385910000002",
    firstName: "Marko",
    lastName: "J.",
    place: "drazice",
    bio: "Svaki radni dan vozim u Rijeku na posao.",
  },
  {
    key: "petra",
    phone: "385910000003",
    firstName: "Petra",
    lastName: "K.",
    place: "viskovo",
    bio: "Radim na kampusu, vozim ponedjeljkom, srijedom i petkom.",
  },
  {
    key: "ivan",
    phone: "385910000004",
    firstName: "Ivan",
    lastName: "B.",
    place: "kastav",
    bio: "Subotom idem na Sušak.",
  },
  {
    key: "luka",
    phone: "385910000005",
    firstName: "Luka",
    lastName: "M.",
    place: "jelenje",
    bio: "Povremeno vozim u grad.",
  },
  {
    key: "josip",
    phone: "385910000006",
    firstName: "Josip",
    lastName: "N.",
    place: "drazice",
    bio: "Umirovljenik, idem liječniku i u trgovinu.",
  },
  {
    key: "maja",
    phone: "385910000007",
    firstName: "Maja",
    lastName: "K.",
    place: "viskovo",
    bio: "Studentica na Trsatu.",
  },
  {
    key: "nikola",
    phone: "385910000008",
    firstName: "Nikola",
    lastName: "V.",
    place: "drazice",
    bio: "Radim u centru Rijeke.",
  },
];

/** Deterministic ids for seed users, so tests and docs can refer to them. */
export const seedUserId = (index: number) =>
  `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;

async function createAuthUsers(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const { db } = getConnection();

  if (url && secret) {
    // Real (local) Supabase: create users through the Admin API so that GoTrue can sign them in.
    const admin = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    for (const [i, u] of users.entries()) {
      const id = seedUserId(i + 1);
      const { error } = await admin.auth.admin.createUser({
        id,
        phone: u.phone,
        phone_confirm: true,
      });
      if (error) throw new Error(`createUser ${u.phone}: ${error.message}`);
      ids.set(u.key, id);
    }
  } else {
    // Plain PostgreSQL with db/supabase-shim.sql (no GoTrue): insert directly.
    for (const [i, u] of users.entries()) {
      const id = seedUserId(i + 1);
      await db.execute(
        sql`insert into auth.users (id, phone, phone_confirmed_at) values (${id}, ${u.phone}, now())`,
      );
      ids.set(u.key, id);
    }
  }
  return ids;
}

type RouteStop = { name: string; at: LngLat; stopId?: string; etaOffsetMin: number };

async function main() {
  const { db, client } = getConnection();

  const existing = await db.select({ id: places.id }).from(places).limit(1);
  if (existing.length > 0) {
    console.error(
      "The database already has data. Reset it first (supabase db reset, or recreate it and run pnpm db:migrate).",
    );
    process.exit(1);
  }

  const now = new Date();
  await db.insert(legalDocuments).values([
    { kind: "terms", version: LEGAL_VERSION, publishedAt: now },
    { kind: "privacy", version: LEGAL_VERSION, publishedAt: now },
  ]);

  const placeIds = new Map<PlaceKey, string>();
  for (const [key, p] of Object.entries(placeData) as [PlaceKey, (typeof placeData)[PlaceKey]][]) {
    const [row] = await db
      .insert(places)
      .values({ name: p.name, municipality: p.municipality, location: p.at })
      .returning({ id: places.id });
    placeIds.set(key, row!.id);
  }

  const stopById = new Map<string, { id: string; name: string; at: LngLat }>();
  for (const s of stopData) {
    const [row] = await db
      .insert(stops)
      .values({
        placeId: placeIds.get(s.place)!,
        name: s.name,
        description: s.description,
        location: s.at,
      })
      .returning({ id: stops.id });
    stopById.set(s.key, { id: row!.id, name: s.name, at: s.at });
  }

  const userIds = await createAuthUsers();
  for (const u of users) {
    await db.execute(sql`
      update public.profiles set
        first_name = ${u.firstName}, last_name = ${u.lastName}, bio = ${u.bio},
        home_place_id = ${placeIds.get(u.place)!}, role = ${u.admin ? "admin" : "user"},
        phone_verified = true, terms_version = ${LEGAL_VERSION}, terms_accepted_at = now(),
        privacy_version = ${LEGAL_VERSION}, adult_confirmed_at = now()
      where id = ${userIds.get(u.key)!}`);
  }
  const uid = (key: string) => userIds.get(key)!;

  const vehicleSpecs = [
    {
      owner: "marko",
      make: "Škoda",
      model: "Octavia",
      color: "plava",
      seats: 4,
      plate: "RI 123-AB",
    },
    {
      owner: "petra",
      make: "Volkswagen",
      model: "Golf",
      color: "siva",
      seats: 3,
      plate: "RI 456-CD",
    },
    {
      owner: "ivan",
      make: "Renault",
      model: "Clio",
      color: "crvena",
      seats: 3,
      plate: "RI 789-EF",
    },
    {
      owner: "luka",
      make: "Dacia",
      model: "Duster",
      color: "bijela",
      seats: 4,
      plate: "RI 321-GH",
    },
  ];
  const vehicleOf = new Map<string, { id: string; seats: number }>();
  for (const v of vehicleSpecs) {
    const [row] = await db
      .insert(vehicles)
      .values({
        ownerId: uid(v.owner),
        make: v.make,
        model: v.model,
        color: v.color,
        seats: v.seats,
      })
      .returning({ id: vehicles.id });
    await db.insert(vehiclePlates).values({ vehicleId: row!.id, plate: v.plate });
    vehicleOf.set(v.owner, { id: row!.id, seats: v.seats });
  }

  const stopPoint = (key: string, etaOffsetMin: number): RouteStop => {
    const s = stopById.get(key)!;
    return { name: s.name, at: s.at, stopId: s.id, etaOffsetMin };
  };

  async function insertRide(opts: {
    driver: string;
    route: RouteStop[];
    departureAt: Date;
    seats: number;
    autoAccept: boolean;
    seriesId?: string;
    occurrenceDate?: string;
    note?: string;
  }): Promise<string> {
    const cumulative = estimateCumulativeMeters(opts.route.map((p) => p.at));
    const distanceM = cumulative[cumulative.length - 1]!;
    const first = opts.route[0]!;
    const last = opts.route[opts.route.length - 1]!;
    const [ride] = await db
      .insert(rides)
      .values({
        seriesId: opts.seriesId ?? null,
        occurrenceDate: opts.occurrenceDate ?? null,
        driverId: uid(opts.driver),
        vehicleId: vehicleOf.get(opts.driver)!.id,
        departureAt: opts.departureAt,
        arrivalAt: new Date(opts.departureAt.getTime() + last.etaOffsetMin * 60_000),
        originName: first.name,
        originLocation: first.at,
        destinationName: last.name,
        destinationLocation: last.at,
        distanceM,
        seatsTotal: opts.seats,
        seatsAvailable: opts.seats,
        pricePerSeatCents: suggestedPricePerSeatCents(distanceM, opts.seats, PRICING),
        autoAccept: opts.autoAccept,
        preferences: { smoking: false, pets: false, luggage: "small", music: true, chat: "some" },
        note: opts.note ?? null,
      })
      .returning({ id: rides.id });
    await db.insert(ridePoints).values(
      opts.route.map((p, idx) => ({
        rideId: ride!.id,
        idx,
        name: p.name,
        location: p.at,
        stopId: p.stopId ?? null,
        etaOffsetMin: p.etaOffsetMin,
        cumDistanceM: cumulative[idx]!,
      })),
    );
    return ride!.id;
  }

  async function insertSeries(opts: {
    driver: string;
    route: RouteStop[];
    weekdays: number[];
    departureTime: string;
    seats: number;
    autoAccept: boolean;
    occurrences: number;
    note?: string;
  }): Promise<{ seriesId: string; rideIds: string[] }> {
    const first = opts.route[0]!;
    const last = opts.route[opts.route.length - 1]!;
    const waypoints: SeriesWaypoint[] = opts.route.slice(1, -1).map((p) => ({
      name: p.name,
      lng: p.at.lng,
      lat: p.at.lat,
      stopId: p.stopId,
      etaOffsetMin: p.etaOffsetMin,
    }));
    const cumulative = estimateCumulativeMeters(opts.route.map((p) => p.at));
    const distanceM = cumulative[cumulative.length - 1]!;
    const startDate = zonedIsoDate(now);
    const [series] = await db
      .insert(rideSeries)
      .values({
        driverId: uid(opts.driver),
        vehicleId: vehicleOf.get(opts.driver)!.id,
        originName: first.name,
        originLocation: first.at,
        originStopId: first.stopId ?? null,
        destinationName: last.name,
        destinationLocation: last.at,
        destinationStopId: last.stopId ?? null,
        waypoints,
        weekdays: opts.weekdays,
        departureTime: opts.departureTime,
        durationMin: last.etaOffsetMin,
        startDate,
        seats: opts.seats,
        pricePerSeatCents: suggestedPricePerSeatCents(distanceM, opts.seats, PRICING),
        autoAccept: opts.autoAccept,
        preferences: { smoking: false, pets: false, luggage: "small", music: true, chat: "some" },
        note: opts.note ?? null,
        distanceM,
      })
      .returning({ id: rideSeries.id });

    // Occurrences start tomorrow so that every seeded ride is still bookable.
    const rule = { weekdays: opts.weekdays, departureTime: opts.departureTime, startDate };
    const after = zonedInstant(addDaysIso(startDate, 1), "00:00");
    const rideIds: string[] = [];
    for (const occ of nextOccurrences(rule, after, opts.occurrences)) {
      rideIds.push(
        await insertRide({
          driver: opts.driver,
          route: opts.route,
          departureAt: occ.departureAt,
          seats: opts.seats,
          autoAccept: opts.autoAccept,
          seriesId: series!.id,
          occurrenceDate: occ.occurrenceDate,
          note: opts.note,
        }),
      );
    }
    return { seriesId: series!.id, rideIds };
  }

  // 1) Marko: Dražice → Rijeka, Mon–Fri 7:15 (5 occurrences) and back at 16:00 (5).
  const morning = await insertSeries({
    driver: "marko",
    route: [
      stopPoint("drazice-crkva", 0),
      stopPoint("rijeka-zabica", 25),
      stopPoint("rijeka-delta", 30),
    ],
    weekdays: [1, 2, 3, 4, 5],
    departureTime: "07:15",
    seats: 3,
    autoAccept: true,
    occurrences: 5,
    note: "Polazim točno u 7:15, čekam najviše 2 minute.",
  });
  const evening = await insertSeries({
    driver: "marko",
    route: [stopPoint("rijeka-delta", 0), stopPoint("drazice-crkva", 30)],
    weekdays: [1, 2, 3, 4, 5],
    departureTime: "16:00",
    seats: 3,
    autoAccept: true,
    occurrences: 5,
  });
  await db.execute(
    sql`update public.ride_series set return_series_id = ${evening.seriesId} where id = ${morning.seriesId}`,
  );

  // 2) Petra: Viškovo → Kampus Trsat, Mon/Wed/Fri 7:30, manual acceptance (3 occurrences).
  const petra = await insertSeries({
    driver: "petra",
    route: [
      stopPoint("viskovo-centar", 0),
      stopPoint("viskovo-marinici", 5),
      stopPoint("rijeka-delta", 20),
      stopPoint("rijeka-kampus", 30),
    ],
    weekdays: [1, 3, 5],
    departureTime: "07:30",
    seats: 2,
    autoAccept: false,
    occurrences: 3,
  });

  // 3) Two one-off rides.
  const tomorrow = addDaysIso(zonedIsoDate(now), 1);
  const lukaRide = await insertRide({
    driver: "luka",
    route: [
      stopPoint("jelenje-opcina", 0),
      stopPoint("drazice-cesta", 8),
      stopPoint("rijeka-zabica", 30),
    ],
    departureAt: zonedInstant(tomorrow, "08:00"),
    seats: 3,
    autoAccept: false,
    note: "Mogu ponijeti i veću torbu.",
  });
  await insertRide({
    driver: "ivan",
    route: [stopPoint("kastav-centar", 0), stopPoint("rijeka-kbc-susak", 25)],
    departureAt: zonedInstant(addDaysIso(tomorrow, 2), "09:00"),
    seats: 2,
    autoAccept: true,
  });

  // Bookings go through public.create_booking() as the passenger, like the app will.
  const book = (
    passenger: string,
    rideId: string,
    pickup: number,
    dropoff: number,
    priceCents: number,
  ) =>
    withUser({ id: uid(passenger) }, (tx) =>
      tx.execute(
        sql`select id from public.create_booking(${rideId}::uuid, 1, ${pickup}::smallint, ${dropoff}::smallint, ${priceCents})`,
      ),
    );
  const priceOf = async (rideId: string) =>
    (
      await db
        .select({ p: rides.pricePerSeatCents })
        .from(rides)
        .where(sql`${rides.id} = ${rideId}`)
    )[0]!.p;

  const firstMorning = morning.rideIds[0]!;
  await book("josip", firstMorning, 0, 2, await priceOf(firstMorning)); // auto-accept → confirmed
  // Nikola rides only to Žabica (point 1): proportional price.
  const [morningRide] = await db
    .select({ distanceM: rides.distanceM })
    .from(rides)
    .where(sql`${rides.id} = ${firstMorning}`);
  const [toZabica] = await db
    .select({ m: ridePoints.cumDistanceM })
    .from(ridePoints)
    .where(sql`${ridePoints.rideId} = ${firstMorning} and ${ridePoints.idx} = 1`);
  await book(
    "nikola",
    firstMorning,
    0,
    1,
    partialPricePerSeatCents(
      await priceOf(firstMorning),
      toZabica!.m,
      morningRide!.distanceM,
      PRICING,
    ),
  );
  await book("maja", petra.rideIds[0]!, 0, 3, await priceOf(petra.rideIds[0]!)); // manual → pending
  await book("josip", lukaRide, 1, 2, await priceOf(lukaRide)); // manual → pending

  const [conv] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      sql`${conversations.rideId} = ${firstMorning} and ${conversations.passengerId} = ${uid("josip")}`,
    );
  await db.insert(messages).values([
    { conversationId: conv!.id, senderId: uid("josip"), body: "Dobar dan! Čekam kod crkve." },
    {
      conversationId: conv!.id,
      senderId: uid("marko"),
      body: "Može, vidimo se u 7:15.",
      readAt: now,
    },
  ]);

  const rideCount = (await db.select({ c: sql<number>`count(*)::int` }).from(rides))[0]!.c;
  const profileCount = (await db.select({ c: sql<number>`count(*)::int` }).from(profiles))[0]!.c;
  console.log(
    `Seed done: ${profileCount} users, ${rideCount} rides. Sign in with +385 91 000 0001…0008, code 123456.`,
  );
  await client.end();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
