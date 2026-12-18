import { TZDate } from "@date-fns/tz";

/** All local times in the app (series departure times, quiet hours) are in this zone. */
export const APP_TIME_ZONE = "Europe/Zagreb";

/** A calendar date without time, "YYYY-MM-DD". */
export type IsoDate = string;

export function parseIsoDate(value: IsoDate): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid date: ${value}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Parses "HH:mm" or "HH:mm:ss". */
export function parseLocalTime(value: string): { hours: number; minutes: number } {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) throw new Error(`Invalid time: ${value}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) throw new Error(`Invalid time: ${value}`);
  return { hours, minutes };
}

/**
 * The instant at which the given local date and time occur in Europe/Zagreb.
 * A time inside the spring-forward gap moves forward by one hour (02:30 → 03:30);
 * a time in the autumn overlap resolves to the later (standard-time) instant.
 */
export function zonedInstant(date: IsoDate, time: string, timeZone = APP_TIME_ZONE): Date {
  const { year, month, day } = parseIsoDate(date);
  const { hours, minutes } = parseLocalTime(time);
  return new Date(new TZDate(year, month - 1, day, hours, minutes, 0, timeZone).getTime());
}

/** Calendar date of an instant in Europe/Zagreb. */
export function zonedIsoDate(instant: Date, timeZone = APP_TIME_ZONE): IsoDate {
  const z = new TZDate(instant.getTime(), timeZone);
  return formatIsoDate(z.getFullYear(), z.getMonth() + 1, z.getDate());
}

export function formatIsoDate(year: number, month: number, day: number): IsoDate {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Adds days to a calendar date (no time zone involved). */
export function addDaysIso(date: IsoDate, days: number): IsoDate {
  const { year, month, day } = parseIsoDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return formatIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** ISO weekday of a calendar date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: IsoDate): number {
  const { year, month, day } = parseIsoDate(date);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}
