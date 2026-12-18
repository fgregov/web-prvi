import { describe, expect, it } from "vitest";
import { estimateCumulativeMeters, estimateRouteMeters, haversineMeters } from "@/lib/domain/geo";
import {
  isAllowedPrice,
  partialPricePerSeatCents,
  suggestedPricePerSeatCents,
  tripCostCents,
} from "@/lib/domain/pricing";
import { parseEwkbPoint } from "@/db/schema/_shared";
import { dbErrorKey, userMessageForDbError } from "@/lib/db-errors";

const settings = { costPerKmCents: 15, roundingCents: 10 };

describe("pricing", () => {
  it("computes trip cost from distance and the configured cost per km", () => {
    expect(tripCostCents(20_000, settings)).toBe(300);
  });

  it("splits the cost among passengers and the driver, rounded to 0,10 €", () => {
    // 20 km × 0,15 € = 3,00 €; 3 seats + driver = 4 → 0,75 € → 0,80 €
    expect(suggestedPricePerSeatCents(20_000, 3, settings)).toBe(80);
    // 60 km × 0,15 € = 9,00 €; 1 seat + driver → 4,50 €
    expect(suggestedPricePerSeatCents(60_000, 1, settings)).toBe(450);
  });

  it("allows lowering the price to free but never above the suggestion", () => {
    expect(isAllowedPrice(0, 80)).toBe(true);
    expect(isAllowedPrice(80, 80)).toBe(true);
    expect(isAllowedPrice(90, 80)).toBe(false);
    expect(isAllowedPrice(-10, 80)).toBe(false);
    expect(isAllowedPrice(50.5, 80)).toBe(false);
  });

  it("charges partial trips proportionally, capped at the full price", () => {
    expect(partialPricePerSeatCents(80, 10_000, 20_000, settings)).toBe(40);
    expect(partialPricePerSeatCents(80, 5_000, 20_000, settings)).toBe(20);
    expect(partialPricePerSeatCents(80, 25_000, 20_000, settings)).toBe(80);
    expect(partialPricePerSeatCents(0, 10_000, 20_000, settings)).toBe(0);
  });
});

describe("geo", () => {
  const drazice = { lng: 14.4921, lat: 45.3849 };
  const delta = { lng: 14.4475, lat: 45.3268 };

  it("computes great-circle distances", () => {
    expect(haversineMeters(drazice, drazice)).toBe(0);
    expect(haversineMeters(drazice, delta)).toBeGreaterThan(7000);
    expect(haversineMeters(drazice, delta)).toBeLessThan(8000);
  });

  it("estimates road distance with the 1,3 factor and cumulative distances", () => {
    const straight = haversineMeters(drazice, delta);
    expect(estimateRouteMeters([drazice, delta])).toBe(Math.round(straight * 1.3));
    const cum = estimateCumulativeMeters([drazice, delta, drazice]);
    expect(cum[0]).toBe(0);
    expect(cum[2]).toBeGreaterThan(cum[1]!);
  });

  it("parses PostGIS EWKB points", () => {
    // PostGIS output for SRID=4326;POINT(14.4921 45.3849)
    const point = parseEwkbPoint("0101000020e610000024b9fc87f4fb2c407e1d386744b14640");
    expect(point.lng).toBeCloseTo(14.4921, 10);
    expect(point.lat).toBeCloseTo(45.3849, 10);
  });
});

describe("database error messages", () => {
  it("maps known keys through Drizzle's cause chain", () => {
    const driverError = new Error("no_seats");
    const wrapped = new Error("Failed query: select …", { cause: driverError });
    expect(dbErrorKey(wrapped)).toBe("no_seats");
    expect(userMessageForDbError(wrapped)).toBe("Nema dovoljno slobodnih mjesta.");
  });

  it("falls back to a generic message", () => {
    expect(userMessageForDbError(new Error("connection refused"))).toBe(
      "Nešto je pošlo po zlu. Pokušaj ponovno.",
    );
  });
});
