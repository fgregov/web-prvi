import { addDaysIso, type IsoDate, isoWeekday, zonedInstant, zonedIsoDate } from "./time";

export type RecurrenceRule = {
  /** ISO weekdays, 1 = Monday … 7 = Sunday. */
  weekdays: readonly number[];
  /** Local departure time in Europe/Zagreb, "HH:mm" or "HH:mm:ss". */
  departureTime: string;
  startDate: IsoDate;
  endDate?: IsoDate | null;
};

export type Occurrence = {
  occurrenceDate: IsoDate;
  departureAt: Date;
};

/** Upper bound on scanned days, so a rule with no matching days cannot loop forever. */
const MAX_SCAN_DAYS = 800;

function* walk(rule: RecurrenceRule, fromDate: IsoDate): Generator<Occurrence> {
  const weekdays = new Set(rule.weekdays);
  let date = fromDate < rule.startDate ? rule.startDate : fromDate;
  for (let i = 0; i < MAX_SCAN_DAYS; i++, date = addDaysIso(date, 1)) {
    if (rule.endDate && date > rule.endDate) return;
    if (weekdays.has(isoWeekday(date))) {
      yield { occurrenceDate: date, departureAt: zonedInstant(date, rule.departureTime) };
    }
  }
}

/**
 * Occurrences whose local date lies in [fromDate, toDate] (inclusive), e.g. the next
 * 14 days materialised by the nightly job. The local departure time is kept across
 * daylight-saving changes, so the UTC instant shifts by an hour.
 */
export function occurrencesBetween(
  rule: RecurrenceRule,
  fromDate: IsoDate,
  toDate: IsoDate,
): Occurrence[] {
  const result: Occurrence[] = [];
  for (const occurrence of walk(rule, fromDate)) {
    if (occurrence.occurrenceDate > toDate) break;
    result.push(occurrence);
  }
  return result;
}

/** The next `count` occurrences departing strictly after `after`. */
export function nextOccurrences(rule: RecurrenceRule, after: Date, count: number): Occurrence[] {
  const result: Occurrence[] = [];
  if (count <= 0) return result;
  for (const occurrence of walk(rule, zonedIsoDate(after))) {
    if (occurrence.departureAt.getTime() <= after.getTime()) continue;
    result.push(occurrence);
    if (result.length >= count) break;
  }
  return result;
}
