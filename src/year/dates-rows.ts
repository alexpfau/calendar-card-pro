/**
 * What Dates lists and where: a row for each event of a year, under the month it begins in, and one
 * under each further month it runs into. No words and no widths here; days are numbers within their
 * month, as the year's plan has them (`plan.ts`).
 */

import type { YearMonth } from './months';
import type { MonthPlan } from './plan';
import type { CalendarEventData, MergedCalendar } from '../config/types';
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
  /** The day it opens: today where it is on, else the next it is on this month, else its first. */
  readonly opens: number;
  /** Whether it is on today, and this is today's month. */
  readonly today: boolean;
  /** Whether it was over before today began: no day the card draws it on is left. */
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

/** An event over several days, with every run of it in the year. */
interface Long {
  /** Its copy that stands for the most calendars. */
  event: CalendarEventData;
  /** The copies it is drawn from, each with its calendar's entry. */
  readonly copies: Array<readonly [object, unknown]>;
  /** Its runs, the month of each by its place in the year. */
  readonly runs: Array<{ readonly at: number; readonly from: number; readonly to: number }>;
}

/** What a run is drawn from: its own copy, or that of each calendar a duplicate stands for. */
function copiesOf(event: CalendarEventData): Array<readonly [object, unknown]> {
  const drawn: ReadonlyArray<Pick<MergedCalendar, 'copy' | 'config'>> = event._mergedFrom ?? [
    { config: event._matchedConfig },
  ];
  return drawn.map(({ copy = event, config }) => [copy._source ?? copy, config && entryOf(config)]);
}

/**
 * Gathers each event's runs. Days of the week break an event into several, and where two calendars
 * share it, they may leave another one of them to draw it from day to day: it is one event still.
 */
function gather(plan: ReadonlyArray<MonthPlan>): Long[] {
  const all = new Set<Long>();
  const known = new Map<object, Map<unknown, Long>>();
  plan.forEach(({ runs }, at) => {
    for (const { event, from, to } of runs) {
      const copies = copiesOf(event);
      const found = new Set(copies.flatMap(([copy, entry]) => known.get(copy)?.get(entry) ?? []));
      const [long = { event, copies: [], runs: [] }, ...others] = found;
      for (const other of others) {
        long.runs.push(...other.runs);
        copies.push(...other.copies);
        all.delete(other);
      }
      for (const { event: one } of [...others, { event }]) {
        if ((one._mergedFrom?.length ?? 1) > (long.event._mergedFrom?.length ?? 1))
          long.event = one;
      }
      long.runs.push({ at, from, to });
      long.copies.push(...copies);
      for (const [copy, entry] of copies) {
        if (!known.has(copy)) known.set(copy, new Map());
        known.get(copy)!.set(entry, long);
      }
      all.add(long);
    }
  });
  return [...all];
}

/**
 * Lists a year.
 *
 * An event that days of the week break into several runs has one row a month, at its first run. What
 * began in an earlier month and is still to come has no row before today's month: the months before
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
  const date = Zone.date(now);
  const last = plan[plan.length - 1].month;
  const end = Zone.at(last.year, last.month + 1, 1);
  const taken = new Map<string, number>();
  // Two copies of one event, as two entries of a calendar draw it, are two rows.
  const keyOf = (event: CalendarEventData): string => {
    const id = identity(event);
    const nth = taken.get(id) ?? 0;
    taken.set(id, nth + 1);
    return nth ? `${id}\u0000${nth}` : id;
  };
  const rows = plan.map((): DatesRow[] => []);

  for (const { event, runs } of gather(plan)) {
    const span = fullDaySpan(event.start, event.end)!;
    const key = keyOf(event);
    const past = getCalendarDayDiff(span.first, now);
    const left = runs.filter(({ at, to }) => at > here || (at === here && to >= date));
    const beyond = getCalendarDayDiff(span.first, end) < span.days;
    const over = past >= span.days || (here >= 0 && left.length === 0 && !beyond);
    const months = new Set(runs.map(({ at }) => at));
    for (const at of months) {
      if (at < here && left.length > 0) continue;
      const own = runs.filter((run) => run.at === at);
      const next = left.filter((run) => run.at === at).map(({ from }) => Math.max(from, date));
      const from = Math.min(...own.map((run) => run.from));
      rows[at].push({
        key,
        event,
        ...span,
        since: getCalendarDayDiff(span.first, firstOf(plan[at].month)) > 0,
        from,
        opens: at === here && next.length > 0 ? Math.min(...next) : from,
        today: at === here && own.some((run) => run.from <= date && date <= run.to),
        over,
      });
    }
  }

  plan.forEach(({ month, days }, at) => {
    // What runs on from before leads the month, and on one day the longer event comes first.
    rows[at].sort(
      (a, b) => Number(b.since) - Number(a.since) || a.from - b.from || b.days - a.days,
    );
    days.forEach(({ once, repeats }, index) => {
      const from = index + 1;
      const first = Zone.at(month.year, month.month, from);
      const past = getCalendarDayDiff(first, now);
      for (const event of [...once, ...repeats]) {
        rows[at].push({
          key: keyOf(event),
          event,
          first,
          days: 1,
          since: false,
          from,
          opens: from,
          today: past === 0,
          over: past > 0,
        });
      }
    });
    rows[at].sort((a, b) => Number(b.since) - Number(a.since) || a.from - b.from);
  });

  const over = here < 0 ? [] : rows.flat().filter((row) => row.over);
  return {
    months: plan.flatMap(({ month }, at) =>
      rows[at].length > 0 ? [{ month, rows: rows[at] }] : [],
    ),
    current: here >= 0,
    earlier: new Set(over.map(({ key }) => key)).size,
  };
}
