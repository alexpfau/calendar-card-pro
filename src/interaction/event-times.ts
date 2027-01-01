/**
 * An event's start and end, as the popover edits them and as Home Assistant stores them.
 *
 * The popover shows and edits times in the card's zone (`utils/zone.ts`), as the card's rows do. An
 * all-day event is two calendar dates there, its end the last day it covers; Home Assistant
 * stores the day after instead. A timed event goes back in UTC: see `EventWrite` in
 * `calendar-writes.ts` for why.
 */

import {
  addDaysKeepingTime,
  getCalendarDayDiff,
  getLocalDateKey,
  startOfDay,
} from '../utils/dates';
import * as Zone from '../utils/zone';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/**
 * An event's span as the popover edits it.
 *
 * For an all-day event `start` and `end` are local midnights and `end` is the last day it
 * covers, so a one-day event has `end` equal to `start`. For a timed event they are the two
 * instants.
 */
export interface EventTimes {
  allDay: boolean;
  start: Date;
  end: Date;
}

/** A date as Home Assistant stores an all-day bound. */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The start of an ISO 8601 date-time, as Home Assistant stores a timed bound. */
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

//-----------------------------------------------------------------------------
// READING
//-----------------------------------------------------------------------------

/**
 * A local time built from its parts, so a time a clock change skips lands on the first one that
 * exists. `new Date(year, …)` reads a year from 0 to 99 as one in the 1900s, and a date field
 * passes through such years while one is typed, 0002, 0020 and 0202 on the way to 2027: read as
 * 1902, the field was given 1902 back under the cursor and the year typed was lost.
 *
 * @param year - The full year
 * @param month - The month, from 0
 * @param day - The day of the month
 * @param hours - The hour
 * @param minutes - The minute
 * @returns The local time
 */
function localTime(year: number, month: number, day: number, hours = 0, minutes = 0): Date {
  const at = Zone.at(year, month, day, hours, minutes);
  if (year < 100) Zone.setFullYear(at, year);
  return at;
}

/**
 * Local midnight of a `YYYY-MM-DD` date. Never `new Date('YYYY-MM-DD')`, which reads it as UTC
 * and lands on the previous day west of Greenwich.
 *
 * @param value - A date as Home Assistant stores an all-day bound
 * @returns Local midnight on that date, or undefined when it is not a date
 */
export function parseDate(value: string): Date | undefined {
  const match = DATE_ONLY.exec(value);
  if (!match) return undefined;
  const date = localTime(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * An event's span from what Home Assistant stores.
 *
 * @param dtstart - Stored start: a date, or a date-time with its offset
 * @param dtend - Stored end, of the same kind
 * @returns The span as the popover edits it, or undefined when either bound cannot be read
 */
export function timesFromEntry(dtstart: string, dtend: string): EventTimes | undefined {
  const allDay = DATE_ONLY.test(dtstart);
  if (allDay) {
    const start = parseDate(dtstart);
    const after = parseDate(dtend);
    if (!start) return undefined;
    const last = after ? addDaysKeepingTime(after, -1) : start;
    return { allDay, start, end: last < start ? start : last };
  }

  if (!DATE_TIME.test(dtstart)) return undefined;
  const start = Zone.parse(dtstart);
  const end = Zone.parse(dtend);
  if (Number.isNaN(start.getTime())) return undefined;
  return { allDay, start, end: Number.isNaN(end.getTime()) ? new Date(start) : end };
}

/** Whether two spans are the same, all day or not included. */
export function sameTimes(a: EventTimes, b: EventTimes): boolean {
  return (
    a.allDay === b.allDay &&
    a.start.getTime() === b.start.getTime() &&
    a.end.getTime() === b.end.getTime()
  );
}

//-----------------------------------------------------------------------------
// WRITING
//-----------------------------------------------------------------------------

/**
 * `HH:mm` for a date's local time of day, as a time input takes it.
 *
 * @param date - A date
 * @returns The local time
 */
export function timeValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Zone.hours(date))}:${pad(Zone.minutes(date))}`;
}

/**
 * `YYYY-MM-DD` for a date's local day, as Home Assistant stores an all-day bound.
 *
 * @param date - A date
 * @returns The local day
 */
export function dateValue(date: Date): string {
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return `${pad(Zone.year(date), 4)}-${pad(Zone.month(date) + 1)}-${pad(Zone.date(date))}`;
}

/**
 * The span as Home Assistant's write commands take it: two dates for an all-day event, the
 * end the day after the last day, or two UTC date-times, to the second.
 *
 * @param times - The span as the popover edits it
 * @returns `dtstart` and `dtend`
 */
export function writeTimes(times: EventTimes): { dtstart: string; dtend: string } {
  if (times.allDay) {
    return {
      dtstart: getLocalDateKey(times.start),
      dtend: getLocalDateKey(addDaysKeepingTime(times.end, 1)),
    };
  }
  const utc = (date: Date) => `${date.toISOString().slice(0, 19)}Z`;
  return { dtstart: utc(times.start), dtend: utc(times.end) };
}

//-----------------------------------------------------------------------------
// EDITING
//-----------------------------------------------------------------------------

/**
 * A date with its local calendar day replaced, keeping its time of day.
 *
 * @param date - The date to change
 * @param value - The new day, `YYYY-MM-DD`
 * @returns The changed copy, or undefined when the value is not a date
 */
export function withDate(date: Date, value: string): Date | undefined {
  const day = parseDate(value);
  if (!day) return undefined;
  return localTime(
    Zone.year(day),
    Zone.month(day),
    Zone.date(day),
    Zone.hours(date),
    Zone.minutes(date),
  );
}

/**
 * A date with its local time of day replaced, keeping its day.
 *
 * Built from the parts, so a time a clock change skips lands on the first one that exists.
 *
 * @param date - The date to change
 * @param value - The new time, `HH:mm`
 * @returns The changed copy, or undefined when the value is not a time
 */
export function withTime(date: Date, value: string): Date | undefined {
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return undefined;
  return localTime(Zone.year(date), Zone.month(date), Zone.date(date), hours, minutes);
}

/** The second time a clock change has a local time read, or undefined where it comes once. */
function secondReading(date: Date): Date | undefined {
  const turned = Zone.offset(addDaysKeepingTime(date, 1)) - Zone.offset(date);
  const again = new Date(date.getTime() + turned * 60_000);
  return turned > 0 && timeValue(again) === timeValue(date) ? again : undefined;
}

/**
 * An event's end at another time of day. It keeps its day, but for one that would then come before a
 * start on that same day: from 22:00, 01:00 is the next day's. In the hour that comes twice, a start
 * in the first can end in the second.
 *
 * @param times - The span
 * @param value - The end's new time, `HH:mm`
 * @returns The end, or undefined when the value is not a time
 */
export function endAt(times: EventTimes, value: string): Date | undefined {
  const end = withTime(times.end, value);
  if (!end || end > times.start || dateValue(end) !== dateValue(times.start)) return end;
  const again = secondReading(end);
  if (again && again > times.start) return again;
  if (+end === +times.start) return end;
  return withTime(addDaysKeepingTime(times.end, 1), value);
}

/**
 * The span with a new start, keeping its length, as calendars do: moving a meeting moves its
 * end with it. An all-day event keeps its number of days.
 *
 * @param times - The span
 * @param start - The new start
 * @param edit - A date edit keeps the wall-clock span; a time edit keeps the elapsed span
 * @returns The moved span
 */
export function moveStart(times: EventTimes, start: Date, edit?: 'date'): EventTimes {
  if (times.allDay) {
    return {
      allDay: true,
      start,
      end: addDaysKeepingTime(start, getCalendarDayDiff(times.start, times.end)),
    };
  }
  const elapsed = times.end.getTime() - times.start.getTime();
  let end = new Date(start.getTime() + elapsed);
  if (edit === 'date' && elapsed !== 0 && getCalendarDayDiff(times.start, start) !== 0) {
    const wallDuration = elapsed + (Zone.offset(times.start) - Zone.offset(times.end)) * 60_000;
    const wallEnd = new Date(start);
    Zone.setHours(
      wallEnd,
      Zone.hours(start),
      Zone.minutes(start),
      Zone.seconds(start),
      Zone.milliseconds(start) + wallDuration,
    );
    // A skipped hour can reverse the bounds, and a repeated hour can give a valid original
    // span a nonpositive wall duration. Keep elapsed time when the wall span cannot be moved.
    if (elapsed < 0 || wallEnd > start) end = wallEnd;
  }
  return { allDay: false, start, end };
}

/**
 * The span switched to or from all day.
 *
 * To all day, it covers the days its times touched; an end at midnight belongs to the day
 * before. From all day, it starts on its first day at `hour` and lasts an hour, or for an
 * event over several days ends at that hour plus one on its last day, so no day is dropped.
 *
 * @param times - The span
 * @param allDay - Whether it is to be all day
 * @param hour - The hour a timed event starts at, when switching from all day
 * @returns The switched span
 */
export function setAllDay(times: EventTimes, allDay: boolean, hour: number): EventTimes {
  if (allDay === times.allDay) return times;
  if (allDay) {
    const startDay = startOfDay(times.start);
    const endAtDayStart = times.end > times.start && +times.end === +startOfDay(times.end);
    const endDay = startOfDay(endAtDayStart ? new Date(times.end.getTime() - 1) : times.end);
    return { allDay: true, start: startDay, end: endDay < startDay ? startDay : endDay };
  }
  const start = Zone.at(
    Zone.year(times.start),
    Zone.month(times.start),
    Zone.date(times.start),
    hour,
  );
  if (getLocalDateKey(times.end) > getLocalDateKey(times.start)) {
    const end = Zone.at(
      Zone.year(times.end),
      Zone.month(times.end),
      Zone.date(times.end),
      hour + 1,
    );
    return { allDay: false, start, end };
  }
  return { allDay: false, start, end: new Date(start.getTime() + 3600000) };
}

/**
 * An all-day span given back the times it had before it was switched to all day.
 *
 * On the days it had then, they come back as they were, a span past midnight included. Moved
 * since, it keeps them on its new first day; with its last day moved as well, the end moves by
 * as many days again. Should that leave the end at or before the start, it keeps its length.
 *
 * @param times - The all-day span
 * @param before - The timed span it was switched from
 * @returns The timed span
 */
export function restoreTimes(times: EventTimes, before: EventTimes): EventTimes {
  const was = setAllDay(before, true, 0);
  const moved = getCalendarDayDiff(was.start, times.start);
  const endMoved = getCalendarDayDiff(was.end, times.end);
  const start = moved === 0 ? before.start : addDaysKeepingTime(before.start, moved);
  const end = endMoved === 0 ? before.end : addDaysKeepingTime(before.end, endMoved);
  return {
    allDay: false,
    start,
    end:
      end > start ? end : new Date(start.getTime() + before.end.getTime() - before.start.getTime()),
  };
}

/**
 * Whether Home Assistant would accept the span: a timed event must end after it starts, and an
 * all-day event may not end before its first day.
 *
 * @param times - The span
 * @returns Whether it is valid
 */
export function validTimes(times: EventTimes): boolean {
  if (Number.isNaN(times.start.getTime()) || Number.isNaN(times.end.getTime())) return false;
  return times.allDay ? times.end >= times.start : times.end > times.start;
}
