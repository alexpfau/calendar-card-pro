/**
 * Day arithmetic on the local calendar: a day's midnight, steps of whole days, the days between
 * two dates, the `YYYY-MM-DD` key, and the full-day rule. The card's one copy of each.
 *
 * Imports nothing at runtime but `zone.ts`, which imports nothing itself, so the editor and
 * `config/view.ts` can use it without the translation tables and Day.js locales `format.ts` brings
 * with it (`check:bundle`). Every local field is read and built through `zone.ts`, so "local" here
 * is the card's zone: the browser's own unless Home Assistant's profile asks for the server's.
 *
 * Every date here is read and built from local fields, never by adding milliseconds. A day with
 * a clock change is 23 or 25 hours long, and where the clocks go forward at midnight it has no
 * 00:00 at all: its first moment is 01:00, and that is the "midnight" these helpers return for
 * it. The `*.dst.test.ts` files hold them to that in four zones.
 */

import * as Zone from './zone';
import type * as Types from '../config/types';

//-----------------------------------------------------------------------------
// DAYS
//-----------------------------------------------------------------------------

/**
 * Local midnight of the day a moment falls on, or the day's first moment where it has no
 * midnight.
 *
 * @param date - Any moment
 * @returns A new Date at the start of that day
 */
export function startOfDay(date: Date): Date {
  return Zone.at(Zone.year(date), Zone.month(date), Zone.date(date));
}

/**
 * The day a number of calendar days away, at local midnight, from local fields, so a day either
 * side of a daylight-saving change still lands on the right date.
 *
 * Always midnight, whatever time `date` holds. To keep the time of day, use
 * `addDaysKeepingTime`; the two differ wherever a day has no midnight.
 *
 * @param date - Starting day
 * @param days - Days to move, negative for earlier
 * @returns Midnight of the day reached, or its first moment where that day has no midnight
 */
export function addDays(date: Date, days: number): Date {
  return Zone.at(Zone.year(date), Zone.month(date), Zone.date(date) + days);
}

/**
 * The same wall-clock time a number of calendar days away, as calendar days rather than 24-hour
 * spans, so a day with a clock change counts once.
 *
 * Unlike `addDays` it keeps the time of day, which a timed event needs. From a day whose first
 * moment is 01:00 it keeps 01:00, so it is not a way to step from one midnight to the next.
 *
 * @param date - A date
 * @param days - Days to add, negative to go back
 * @returns The shifted copy
 */
export function addDaysKeepingTime(date: Date, days: number): Date {
  const next = new Date(date);
  Zone.setDate(next, Zone.date(next) + days);
  return next;
}

/**
 * Count whole calendar days from one date to another.
 *
 * Both arguments are reduced to their local calendar date and differenced in UTC, for the
 * reason given on `format.ts` › `getISOWeekNumber`: subtracting two locally built dates in
 * absolute milliseconds loses an hour across a spring-forward, so a plain `Math.floor` returns
 * one day short for any window that spans one. Unlike the two week-number functions this was
 * wrong in both hemispheres, since every zone that observes DST springs forward regardless of
 * which month it picks — only the month of the affected window differs.
 *
 * Reducing to the calendar date also preserves the truncation callers rely on when `end`
 * carries a time of day: 09:30 on the fifth day is still five days.
 *
 * @param start - Start date, compared by its local calendar date
 * @param end - End date, compared by its local calendar date
 * @returns Whole days from `start` to `end`, negative when `end` precedes `start`
 */
export function getCalendarDayDiff(start: Date, end: Date): number {
  const startDay = Date.UTC(Zone.year(start), Zone.month(start), Zone.date(start));
  const endDay = Date.UTC(Zone.year(end), Zone.month(end), Zone.date(end));

  return Math.round((endDay - startDay) / 86400000);
}

//-----------------------------------------------------------------------------
// DATE KEYS
//-----------------------------------------------------------------------------

/**
 * A day's local date, as `YYYY-MM-DD`: the key the card groups days by, and the form a date
 * input and Home Assistant's all-day bounds take.
 *
 * @param date - Any moment on the day
 * @returns The date key
 */
export function getLocalDateKey(date: Date): string {
  return `${Zone.year(date)}-${String(Zone.month(date) + 1).padStart(2, '0')}-${String(Zone.date(date)).padStart(2, '0')}`;
}

/**
 * Local midnight of a `YYYY-MM-DD` date, as Home Assistant stores an all-day bound.
 *
 * Never `new Date('YYYY-MM-DD')`, which reads the date as UTC and lands on the day before west
 * of Greenwich.
 *
 * @param dateString - ISO format date string (YYYY-MM-DD)
 * @returns Date object at local midnight on the specified date
 */
export function parseAllDayDate(dateString: string): Date {
  const [year, month, day] = dateString.split('-').map(Number);

  return Zone.at(year, month - 1, day);
}

//-----------------------------------------------------------------------------
// FULL DAYS
//-----------------------------------------------------------------------------

/**
 * The days an event takes up, when it is a full day or longer: its first day, and how many days
 * it runs, at least two. Null for anything shorter. The day counter counts these days.
 *
 * A day is a local calendar date the event takes up time on. The end instant itself takes up
 * none, so a timed event ending at 0:00 does not count the date that midnight opens: its last
 * day is the date of the moment before its end. That holds where a midnight is missing or
 * repeats as well. Where the clocks go forward at midnight, an end at the new day's first
 * moment, 01:00, still leaves the day before as the last; where they go back at midnight, an
 * end at the second 00:00 has taken up an hour of the new date, which counts. These are the
 * days `splitMultiDayEvent` draws a row for, one for one.
 *
 * An all-day event qualifies from two dates. A timed event qualifies once it is a full day long
 * on the wall clock: it ends on a later date, at or after its start's time of day on the next
 * date. So a night from 22:00 to 06:00 is one night rather than "Day 2 of 2". Read off the
 * clock rather than measured in hours, so a change of clocks moves nothing: noon to noon over a
 * 23-hour spring day is a full day, and 00:45 to the second 00:30 of a night whose hour repeats
 * is not, though it lasts 24 hours and 45 minutes. Stepping the start on by a day and comparing
 * instants gets both of those wrong, because the stepped time lands on one of the repeated
 * readings, or is pushed past a reading that does not exist.
 *
 * @param start - Event start, as Home Assistant sent it
 * @param end - Event end, as Home Assistant sent it
 * @returns The event's first day and its number of days, or null for an event shorter than that
 */
export function fullDaySpan(
  start: Types.CalendarEventData['start'] | undefined,
  end: Types.CalendarEventData['end'] | undefined,
): { first: Date; days: number } | null {
  let first: Date;
  let last: Date;

  if (start?.date && end?.date) {
    first = parseAllDayDate(start.date);
    last = parseAllDayDate(end.date);
    Zone.setDate(last, Zone.date(last) - 1);
  } else if (start?.dateTime && end?.dateTime) {
    first = Zone.parse(start.dateTime);
    const endInstant = Zone.parse(end.dateTime);
    if (!reachesFullDay(first, endInstant)) return null;
    last = new Date(endInstant.getTime() - 1);
  } else {
    return null;
  }

  const days = getCalendarDayDiff(first, last) + 1;

  return days >= 2 ? { first, days } : null;
}

/**
 * Whether an event runs for more than a week, as school holidays do.
 *
 * Read off the wall clock from its start to its end, as {@link reachesFullDay} is, not counted in the
 * dates it touches: from noon to noon a week on is exactly a week, over eight dates, and so is an
 * all-day event of seven.
 *
 * @param start - Event start, as Home Assistant sent it
 * @param end - Event end, as Home Assistant sent it
 * @returns True once the end is past the start's time of day a week on
 */
export function runsLong(
  start: Types.CalendarEventData['start'],
  end: Types.CalendarEventData['end'],
): boolean {
  const at = ({ dateTime, date }: typeof start) =>
    dateTime ? Zone.parse(dateTime) : parseAllDayDate(date ?? '');
  const [from, to] = [at(start), at(end)];
  const datesLater = getCalendarDayDiff(from, to);
  return datesLater > 7 || (datesLater === 7 && wallClock(to) > wallClock(from));
}

/**
 * Whether a timed interval is a full day or longer on the wall clock: it ends on a later date,
 * at or after its start's time of day there. The card's one answer to that question, for the
 * day counter and banners (`fullDaySpan`) and for a duration (`format.ts` › `durationParts`).
 *
 * @param from - Start
 * @param to - End
 * @returns True from a full day on; false for anything shorter, or an unreadable date
 */
export function reachesFullDay(from: Date, to: Date): boolean {
  const datesLater = getCalendarDayDiff(from, to);
  // Written positively: an unparseable date compares false both ways, and must not pass.
  return datesLater >= 2 || (datesLater === 1 && wallClock(to) >= wallClock(from));
}

/**
 * A wall-clock reading as the full-day rule reads it: `timeOfDay`, except that a date's first
 * moment reads 0:00. Where the clocks go forward at midnight that moment reads 1:00, and an
 * event from it to the next midnight is still that whole date, as midnight to midnight is.
 *
 * @param date - An instant
 * @returns Its local time of day, in milliseconds
 */
export function wallClock(date: Date): number {
  return date.getTime() === startOfDay(date).getTime() ? 0 : timeOfDay(date);
}

/**
 * A wall-clock reading, as milliseconds since its date's 00:00 on the clock: 00:30 is half an
 * hour whichever of two 00:30s it is, and 03:00 is three hours on a day whose 02:00 is missing.
 *
 * @param date - An instant
 * @returns Its local time of day, in milliseconds
 */
function timeOfDay(date: Date): number {
  return (
    ((Zone.hours(date) * 60 + Zone.minutes(date)) * 60 + Zone.seconds(date)) * 1000 +
    Zone.milliseconds(date)
  );
}

/**
 * Noon on the day after a moment's: a moment of that day whatever the clocks do in the night.
 *
 * @param now - The moment
 * @returns It
 */
export const nextNoon = (now: Date): Date =>
  Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) + 1, 12);
