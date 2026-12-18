import { describe, expect, it } from "vitest";
import { nextOccurrences, occurrencesBetween } from "@/lib/domain/recurrence";
import { addDaysIso, isoWeekday, zonedInstant } from "@/lib/domain/time";

const weekdays715 = { weekdays: [1, 2, 3, 4, 5], departureTime: "07:15", startDate: "2027-03-01" };

describe("occurrencesBetween", () => {
  it("returns only the selected weekdays", () => {
    const occ = occurrencesBetween(weekdays715, "2027-03-01", "2027-03-14");
    expect(occ).toHaveLength(10);
    expect(occ.every((o) => isoWeekday(o.occurrenceDate) <= 5)).toBe(true);
  });

  it("keeps 7:15 local time across the switch to summer time (last Sunday of March)", () => {
    const occ = occurrencesBetween(weekdays715, "2027-03-26", "2027-03-29");
    // Fri 26 March: CET (UTC+1); Mon 29 March: CEST (UTC+2).
    expect(occ.map((o) => [o.occurrenceDate, o.departureAt.toISOString()])).toEqual([
      ["2027-03-26", "2027-03-26T06:15:00.000Z"],
      ["2027-03-29", "2027-03-29T05:15:00.000Z"],
    ]);
  });

  it("keeps 7:15 local time across the switch to winter time (last Sunday of October)", () => {
    const occ = occurrencesBetween(weekdays715, "2027-10-29", "2027-11-01");
    expect(occ.map((o) => o.departureAt.toISOString())).toEqual([
      "2027-10-29T05:15:00.000Z",
      "2027-11-01T06:15:00.000Z",
    ]);
  });

  it("handles a Sunday ride on the day of the change itself", () => {
    const sunday = { weekdays: [7], departureTime: "09:00", startDate: "2027-01-01" };
    expect(
      occurrencesBetween(sunday, "2027-03-28", "2027-03-28")[0]!.departureAt.toISOString(),
    ).toBe("2027-03-28T07:00:00.000Z");
    expect(
      occurrencesBetween(sunday, "2027-10-31", "2027-10-31")[0]!.departureAt.toISOString(),
    ).toBe("2027-10-31T08:00:00.000Z");
  });

  it("moves a time inside the spring-forward gap one hour later", () => {
    const night = { weekdays: [7], departureTime: "02:30", startDate: "2027-01-01" };
    // 02:30 does not exist on 28 March 2027; the ride departs at 03:30 CEST = 01:30 UTC.
    expect(
      occurrencesBetween(night, "2027-03-28", "2027-03-28")[0]!.departureAt.toISOString(),
    ).toBe("2027-03-28T01:30:00.000Z");
  });

  it("respects the start and end dates", () => {
    const rule = { ...weekdays715, startDate: "2027-03-03", endDate: "2027-03-05" };
    expect(
      occurrencesBetween(rule, "2027-03-01", "2027-03-31").map((o) => o.occurrenceDate),
    ).toEqual(["2027-03-03", "2027-03-04", "2027-03-05"]);
  });

  it("materialises 14 days ahead across a year boundary", () => {
    const occ = occurrencesBetween(
      { ...weekdays715, startDate: "2026-12-01" },
      "2026-12-28",
      addDaysIso("2026-12-28", 13),
    );
    expect(occ[0]!.occurrenceDate).toBe("2026-12-28");
    expect(occ.at(-1)!.occurrenceDate).toBe("2027-01-08");
    expect(occ).toHaveLength(10);
  });
});

describe("nextOccurrences", () => {
  it("skips today's ride once it has departed", () => {
    const after = zonedInstant("2027-03-01", "08:00"); // Monday, after 7:15
    const next = nextOccurrences(weekdays715, after, 2);
    expect(next.map((o) => o.occurrenceDate)).toEqual(["2027-03-02", "2027-03-03"]);
  });

  it("includes today's ride if it has not departed yet", () => {
    const after = zonedInstant("2027-03-01", "07:00");
    expect(nextOccurrences(weekdays715, after, 1)[0]!.occurrenceDate).toBe("2027-03-01");
  });

  it("returns nothing after the end date", () => {
    const rule = { ...weekdays715, endDate: "2027-03-02" };
    expect(nextOccurrences(rule, zonedInstant("2027-03-03", "00:00"), 5)).toEqual([]);
  });
});
