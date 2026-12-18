import { APP_TIME_ZONE } from "@/lib/domain/time";

/**
 * Croatian (hr-HR) display formats. Every date/time is shown in Europe/Zagreb,
 * whatever the server's or browser's time zone. Implemented with Intl (no `new Date()`
 * inside), so it is safe in prerendered Server Components.
 */

const WEEKDAYS_SHORT = ["ned", "pon", "uto", "sri", "čet", "pet", "sub"];
const WEEKDAYS_LONG = [
  "nedjelja",
  "ponedjeljak",
  "utorak",
  "srijeda",
  "četvrtak",
  "petak",
  "subota",
];
const MONTHS_SHORT = [
  "sij",
  "velj",
  "ožu",
  "tra",
  "svi",
  "lip",
  "srp",
  "kol",
  "ruj",
  "lis",
  "stu",
  "pro",
];
const MONTHS_GENITIVE = [
  "siječnja",
  "veljače",
  "ožujka",
  "travnja",
  "svibnja",
  "lipnja",
  "srpnja",
  "kolovoza",
  "rujna",
  "listopada",
  "studenoga",
  "prosinca",
];

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
};

/** Calendar fields of an instant in Europe/Zagreb (weekday: 0 = Sunday). */
function zonedParts(date: Date): ZonedParts {
  const parts: Record<string, number> = {};
  for (const p of partsFormatter.formatToParts(date)) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  const year = parts.year!;
  const month = parts.month!;
  const day = parts.day!;
  return {
    year,
    month,
    day,
    hour: parts.hour!,
    minute: parts.minute!,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  };
}

/** Whole calendar days from `from` to `to`, counted in Europe/Zagreb. */
function calendarDaysBetween(from: Date, to: Date): number {
  const a = zonedParts(from);
  const b = zonedParts(to);
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000,
  );
}

const priceFormatter = new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" });
const decimalFormatter = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 1 });

/** 250 → "2,50 €" (with a non-breaking space before the euro sign). */
export function formatPrice(cents: number): string {
  return priceFormatter.format(cents / 100);
}

/** Like formatPrice, but 0 → "Besplatno". */
export function formatPriceOrFree(cents: number): string {
  return cents === 0 ? "Besplatno" : formatPrice(cents);
}

/** 800 → "800 m", 8400 → "8,4 km", 13161 → "13 km". */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  return `${km < 10 ? decimalFormatter.format(Math.round(km * 10) / 10) : Math.round(km)} km`;
}

/** 24-hour time without a leading zero on the hour: "7:15", "16:00". */
export function formatTime(date: Date): string {
  const { hour, minute } = zonedParts(date);
  return `${hour}:${String(minute).padStart(2, "0")}`;
}

/** "pet, 18. pro." */
export function formatDayShort(date: Date): string {
  const { weekday, day, month } = zonedParts(date);
  return `${WEEKDAYS_SHORT[weekday]}, ${day}. ${MONTHS_SHORT[month - 1]}.`;
}

/** "petak, 18. prosinca 2026." */
export function formatDayLong(date: Date): string {
  const { weekday, day, month, year } = zonedParts(date);
  return `${WEEKDAYS_LONG[weekday]}, ${day}. ${MONTHS_GENITIVE[month - 1]} ${year}.`;
}

/** "danas", "sutra", "jučer" or the short day ("pet, 18. pro."). */
export function formatRelativeDay(date: Date, now: Date): string {
  const diff = calendarDaysBetween(now, date);
  if (diff === 0) return "danas";
  if (diff === 1) return "sutra";
  if (diff === -1) return "jučer";
  return formatDayShort(date);
}

/** "sutra u 7:15", "pet, 18. pro. u 7:15". */
export function formatRelativeDayTime(date: Date, now: Date): string {
  return `${formatRelativeDay(date, now)} u ${formatTime(date)}`;
}

/** Croatian plural forms: 1 mjesto, 2 mjesta, 5 mjesta / 1 vožnja, 2 vožnje, 5 vožnji. */
export function pluralHr(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** "1 slobodno mjesto", "2 slobodna mjesta", "5 slobodnih mjesta". */
export function formatFreeSeats(count: number): string {
  if (count === 0) return "Nema slobodnih mjesta";
  return `${count} ${pluralHr(count, "slobodno mjesto", "slobodna mjesta", "slobodnih mjesta")}`;
}
