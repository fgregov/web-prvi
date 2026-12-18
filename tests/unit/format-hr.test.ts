import { describe, expect, it } from "vitest";
import {
  formatDayLong,
  formatDayShort,
  formatDistance,
  formatFreeSeats,
  formatPrice,
  formatPriceOrFree,
  formatRelativeDay,
  formatRelativeDayTime,
  formatTime,
  pluralHr,
} from "@/lib/format/hr";

const NBSP = "\u00a0";
// Friday 18 December 2026, 07:15 in Zagreb (CET, UTC+1)
const friMorning = new Date("2026-12-18T06:15:00Z");

describe("formatPrice", () => {
  it("uses a decimal comma and the euro sign", () => {
    expect(formatPrice(250)).toBe(`2,50${NBSP}€`);
    expect(formatPrice(40)).toBe(`0,40${NBSP}€`);
    expect(formatPrice(1250)).toBe(`12,50${NBSP}€`);
  });
  it("shows free rides as Besplatno", () => {
    expect(formatPriceOrFree(0)).toBe("Besplatno");
    expect(formatPriceOrFree(100)).toBe(`1,00${NBSP}€`);
  });
});

describe("formatDistance", () => {
  it("uses metres below 1 km, one decimal below 10 km, whole km above", () => {
    expect(formatDistance(800)).toBe("800 m");
    expect(formatDistance(8400)).toBe("8,4 km");
    expect(formatDistance(13161)).toBe("13 km");
  });
});

describe("dates and times (Europe/Zagreb)", () => {
  it("formats 24-hour time without a leading zero", () => {
    expect(formatTime(friMorning)).toBe("7:15");
    expect(formatTime(new Date("2026-12-18T15:00:00Z"))).toBe("16:00");
  });

  it("formats the short day as 'pet, 18. pro.'", () => {
    expect(formatDayShort(friMorning)).toBe("pet, 18. pro.");
  });

  it("formats the long day", () => {
    expect(formatDayLong(friMorning)).toBe("petak, 18. prosinca 2026.");
  });

  it("uses the Zagreb calendar day, not UTC", () => {
    // 23:30 UTC on 18 Dec is already 00:30 on 19 Dec in Zagreb.
    expect(formatDayShort(new Date("2026-12-18T23:30:00Z"))).toBe("sub, 19. pro.");
  });

  it("says danas / sutra / jučer relative to now", () => {
    const now = new Date("2026-12-18T10:00:00Z");
    expect(formatRelativeDay(friMorning, now)).toBe("danas");
    expect(formatRelativeDayTime(new Date("2026-12-19T06:15:00Z"), now)).toBe("sutra u 7:15");
    expect(formatRelativeDay(new Date("2026-12-17T06:15:00Z"), now)).toBe("jučer");
    expect(formatRelativeDayTime(new Date("2026-12-21T06:15:00Z"), now)).toBe(
      "pon, 21. pro. u 7:15",
    );
  });

  it("treats just after midnight in Zagreb as the next day", () => {
    const lateEvening = new Date("2026-12-18T22:30:00Z"); // 23:30 in Zagreb
    expect(formatRelativeDay(new Date("2026-12-18T23:30:00Z"), lateEvening)).toBe("sutra");
  });
});

describe("plural forms", () => {
  it("follows Croatian rules", () => {
    const seats = (n: number) => pluralHr(n, "mjesto", "mjesta", "mjesta");
    const rides = (n: number) => pluralHr(n, "vožnja", "vožnje", "vožnji");
    expect([1, 2, 5, 11, 21, 22, 25].map(rides)).toEqual([
      "vožnja",
      "vožnje",
      "vožnji",
      "vožnji",
      "vožnja",
      "vožnje",
      "vožnji",
    ]);
    expect(seats(1)).toBe("mjesto");
    expect(formatFreeSeats(0)).toBe("Nema slobodnih mjesta");
    expect(formatFreeSeats(1)).toBe("1 slobodno mjesto");
    expect(formatFreeSeats(3)).toBe("3 slobodna mjesta");
    expect(formatFreeSeats(5)).toBe("5 slobodnih mjesta");
  });
});
