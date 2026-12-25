/**
 * What Dates lists and where: a row for each event of a year, under the month it begins in, and one
 * under each further month it runs into. No words and no widths here; days are numbers within their
 * month, as the year's plan has them (`plan.ts`).
 */

import type { YearMonth } from './months';
import type { MonthPlan } from './plan';
import type { CalendarEventData } from '../config/types';
import { fullDaySpan, getCalendarDayDiff } from '../utils/dates';
import { entryOf } from '../utils/events';
import * as Zone from '../utils/zone';

/** One row: an event, as one month lists it. */
export interface DatesRow {
  /** Tells the row from every other of the year, and stays with it through a reload. */
  readonly key: string;
  readonly event: CalendarEventData;
  /** The event's first day, and how many it runs, both beyond the month and the year too. */
  readonly first: Date;
  readonly days: number;
  /** Whether it began in an earlier month, so that this row says since when it runs. */
  readonly since: boolean;
  /** The first of the month's days it is on. */
  readonly from: number;
  /** Whether it is on today, and this is today's month. */
  readonly today: boolean;
  /** Whether it was over before today began. */
  readonly over: boolean;
}

/** One month that has rows. */
export interface DatesMonth {
  readonly month: YearMonth;
  readonly rows: ReadonlyArray<DatesRow>;
}

/** A year as a list. */
export interface DatesList {
  readonly months: ReadonlyArray<DatesMonth>;
  /** Whether the year holds today, so that what is over folds away. */
  readonly current: boolean;
  /** How many events are over in a year that holds today. */
  readonly earlier: number;
}

const firstOf = ({ year, month }: YearMonth): Date => Zone.at(year, month, 1);

/** What tells an event from another after a reload, when every object is a new one. */
const identity = (event: CalendarEventData): string => {
  const { uid, recurrence_id, summary, start } = event._source ?? event;
  const entry = event._matchedConfig ? entryOf(event._matchedConfig) : undefined;
  const at = start.dateTime ?? start.date;
  return [event._entityId, entry?._ownerId, uid ?? summary, recurrence_id ?? at].join('\u0000');
};

/**
 * Lists a year.
 *
 * An event that days of the week break into several runs has one row a month, at its first run. What
 * began in an earlier month and still runs today stands under today's month alone: the months before
 * it hold only what is over.
 *
 * @param plan - The year, planned
 * @param now - The current moment
 * @returns Its months that have rows, in order
 */
export function listYear(plan: ReadonlyArray<MonthPlan>, now: Date): DatesList {
  const here = plan.findIndex(
    ({ month: { year, month } }) => year === Zone.year(now) && month === Zone.month(now),
  );
  const keysOf = (rows: ReadonlyArray<DatesRow>) => rows.map(({ key }) => key);

  const months = plan.map(({ month, runs, days }, at): DatesMonth => {
    const start = firstOf(month);
    const taken = new Map<string, number>();
    const row = (event: CalendarEventData, from: number): DatesRow => {
      const span = fullDaySpan(event.start, event.end);
      const first = span?.first ?? Zone.at(month.year, month.month, from);
      const count = span?.days ?? 1;
      const past = getCalendarDayDiff(first, now);
      const id = identity(event);
      // Two copies of one event, as two entries of a calendar draw it, are two rows.
      const nth = taken.get(id) ?? 0;
      taken.set(id, nth + 1);
      return {
        key: nth ? `${id}\u0000${nth}` : id,
        event,
        first,
        days: count,
        since: getCalendarDayDiff(first, start) > 0,
        from,
        today: at === here && past >= 0 && past < count,
        over: past >= count,
      };
    };

    const drawn = new Map<object, Set<unknown>>();
    const running = runs.flatMap(({ event, from }) => {
      const source = event._source ?? event;
      const by = event._matchedConfig && entryOf(event._matchedConfig);
      const entries = drawn.get(source) ?? new Set();
      if (entries.has(by)) return [];
      drawn.set(source, entries.add(by));
      return [row(event, from)];
    });
    const single = days.flatMap(({ once, repeats }, day) =>
      [...once, ...repeats].map((event) => row(event, day + 1)),
    );
    // What runs on from before leads the month; on a day of its own, the longer event comes first.
    const rows = [...running, ...single].sort(
      (a, b) => Number(b.since) - Number(a.since) || a.from - b.from,
    );
    return { month, rows };
  });

  if (here >= 0) {
    const still = new Set(keysOf(months[here].rows));
    for (const [at, { month, rows }] of months.slice(0, here).entries()) {
      months[at] = { month, rows: rows.filter(({ key, over }) => over || !still.has(key)) };
    }
  }
  const over = here < 0 ? [] : months.flatMap(({ rows }) => rows.filter((row) => row.over));
  return {
    months: months.filter(({ rows }) => rows.length > 0),
    current: here >= 0,
    earlier: new Set(keysOf(over)).size,
  };
}
