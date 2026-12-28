/**
 * What Dates lists and where: a row for each event of a year, under the month it begins in, and one
 * under each further month it runs into. No words and no widths here; days are numbers within their
 * month, as the year's plan has them (`plan.ts`).
 */

import type { YearMonth } from './months';
import type { MonthPlan } from './plan';
import type {
  CalendarEventData,
  Config,
  Hass,
  MergedCalendar,
  MergedLocation,
} from '../config/types';
import { addDays, fullDaySpan, getCalendarDayDiff } from '../utils/dates';
import { dayPassesWeekFilter, entryOf, resolveDaysOfWeek } from '../utils/events';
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
  /** Whether it repeats, and stands under its month's line for that (`DatesMonth.often`). */
  readonly often?: boolean;
}

/** One month that has rows, or something that comes round in it. */
export interface DatesMonth {
  readonly month: YearMonth;
  readonly rows: ReadonlyArray<DatesRow>;
  /**
   * What repeats, a row for each date, which one line at the month's end says. They are the last of
   * its rows too once somebody unfolds them.
   */
  readonly often: ReadonlyArray<DatesRow>;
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

/** How the card reads its events, as its grouping has it. */
export interface RowsAsk {
  readonly config: Config;
  readonly hass?: Pick<Hass, 'config' | 'locale'> | null;
  /** The months whose repeats are unfolded (`monthKey`). */
  readonly unfolded?: ReadonlySet<string>;
}

/** What tells a month from every other. */
export const monthKey = ({ year, month }: Pick<YearMonth, 'year' | 'month'>): string =>
  `${year}-${month + 1}`;

/** An event over several days, with every run of it in the year. */
interface Long {
  /** The event as each run draws it, for the calendars that draw it on those days. */
  readonly drawn: CalendarEventData[];
  /** Its runs, the month of each by its place in the year. */
  readonly runs: Array<{ readonly at: number; readonly from: number; readonly to: number }>;
}

/** The calendars a run stands for, each with its own copy. */
const calendarsOf = (event: CalendarEventData): ReadonlyArray<MergedCalendar> =>
  event._mergedFrom ?? [
    { entityId: event._entityId ?? '', config: event._matchedConfig, copy: event },
  ];

/** What tells one copy from another: the event itself, and the entry that draws it. */
const copyOf = (event: CalendarEventData, { copy = event, config }: MergedCalendar) =>
  [copy._source ?? copy, config && entryOf(config)] as const;

/**
 * Gathers each event's runs. Days of the week break an event into several, and where calendars
 * share it, they may leave others of them to draw it from day to day: it is one event still.
 */
function gather(plan: ReadonlyArray<MonthPlan>): Long[] {
  const all = new Set<Long>();
  const known = new Map<object, Map<unknown, Long>>();
  plan.forEach(({ runs }, at) => {
    for (const { event, from, to } of runs) {
      const found = new Set(
        calendarsOf(event).flatMap((each) => {
          const [copy, entry] = copyOf(event, each);
          return known.get(copy)?.get(entry) ?? [];
        }),
      );
      const [long = { drawn: [], runs: [] }, ...others] = found;
      for (const other of others) {
        long.runs.push(...other.runs);
        long.drawn.push(...other.drawn);
        all.delete(other);
      }
      long.runs.push({ at, from, to });
      long.drawn.push(event);
      for (const one of [...others.flatMap(({ drawn }) => drawn), event]) {
        for (const each of calendarsOf(one)) {
          const [copy, entry] = copyOf(one, each);
          if (!known.has(copy)) known.set(copy, new Map());
          known.get(copy)!.set(entry, long);
        }
      }
      all.add(long);
    }
  });
  return [...all];
}

/**
 * One event for all its runs: every calendar that shares it and every place it is at, in the card's
 * order, drawn as the first of them has it. The card's grouping does the same for one day.
 */
function join(drawn: ReadonlyArray<CalendarEventData>, config: Config): CalendarEventData {
  const listed = config.entities.map((entry) => (typeof entry === 'string' ? entry : entry.entity));
  const known = new Map<string, MergedCalendar>();
  for (const each of drawn.flatMap(calendarsOf)) {
    if (!known.has(each.entityId)) known.set(each.entityId, each);
  }
  if (known.size < 2) return drawn[0];
  const calendars = [...known.values()].sort(
    (a, b) => listed.indexOf(a.entityId) - listed.indexOf(b.entityId),
  );
  const firsts = drawn.filter(({ _entityId }) => _entityId === calendars[0].entityId);
  const whole = firsts.find(({ _mergedFrom }) => _mergedFrom?.length === known.size);
  if (whole) return whole;

  const event = { ...(firsts[0] ?? drawn[0]), _mergedFrom: calendars };
  if (config.filter_duplicates !== 'merge_locations') return event;
  const places = new Map<string, MergedLocation>();
  for (const one of drawn) {
    const { location = '' } = one._source ?? one;
    const own = { entityId: one._entityId ?? '', config: one._matchedConfig, location };
    for (const part of one._mergedLocations ?? [own]) {
      const text = part.location.trim();
      const key = `${part.entityId}\n${text}`;
      if (text && !places.has(key)) places.set(key, part);
    }
  }
  const at = ({ entityId, config: entry }: MergedLocation) => {
    const place = entry ? config.entities.indexOf(entryOf(entry)) : -1;
    return place < 0 ? listed.indexOf(entityId) : place;
  };
  return { ...event, _mergedLocations: [...places.values()].sort((a, b) => at(a) - at(b)) };
}

/**
 * Lists a year.
 *
 * An event that days of the week break into several runs has one row a month, at its first run. What
 * began in an earlier month and is still to come has no row before today's month: the months before
 * it hold only what is over.
 *
 * What repeats, by the Planner's own measure of it, has no row of its own, or a year of bins would
 * push the next break off the screen. In a year that holds nothing else each of its dates has one.
 *
 * @param plan - The year, planned
 * @param now - The current moment
 * @param ask - How the card reads its events
 * @returns Its months that have rows, in order
 */
export function listYear(
  plan: ReadonlyArray<MonthPlan>,
  now: Date,
  { config, hass, unfolded }: RowsAsk,
): DatesList {
  const onlyRepeats = plan.every(
    ({ runs, days }) => runs.length === 0 && days.every(({ once }) => once.length === 0),
  );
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
  const often = plan.map((): DatesRow[] => []);

  /** Whether an event is drawn on a day of its own that the year no longer shows. */
  const goesOn = (event: CalendarEventData, first: Date, days: number): boolean => {
    const shown = getCalendarDayDiff(first, end);
    const filters = calendarsOf(event).map((each) => resolveDaysOfWeek(each.config));
    // Within a week every filter has had its day.
    return Array.from({ length: Math.min(7, Math.max(0, days - shown)) }, (_, at) =>
      addDays(end, at),
    ).some((day) => filters.some((filter) => !filter || dayPassesWeekFilter(day, filter, hass)));
  };

  for (const { drawn, runs } of gather(plan)) {
    const event = join(drawn, config);
    const span = fullDaySpan(event.start, event.end)!;
    const key = keyOf(event);
    const past = getCalendarDayDiff(span.first, now);
    const left = runs.filter(({ at, to }) => at > here || (at === here && to >= date));
    const over =
      past >= span.days ||
      (here >= 0 && left.length === 0 && !goesOn(event, span.first, span.days));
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
      // What happens once is read before what comes round, as the Planner ranks them.
      for (const [event, comesRound] of [
        ...once.map((each) => [each, false] as const),
        ...repeats.map((each) => [each, true] as const),
      ]) {
        const row = {
          key: keyOf(event),
          event,
          first,
          days: 1,
          since: false,
          from,
          opens: from,
          today: past === 0,
          over: past > 0,
        };
        if (comesRound && !onlyRepeats) often[at].push({ ...row, often: true });
        else rows[at].push(row);
      }
    });
    rows[at].sort((a, b) => Number(b.since) - Number(a.since) || a.from - b.from);
    if (unfolded?.has(monthKey(month))) rows[at].push(...often[at]);
  });

  // Unfolded repeats are among the rows as well, and counted once.
  const over = here < 0 ? [] : [...rows, ...often].flat().filter((row) => row.over);
  return {
    months: plan.flatMap(({ month }, at) =>
      rows[at].length > 0 || often[at].length > 0
        ? [{ month, rows: rows[at], often: often[at] }]
        : [],
    ),
    current: here >= 0,
    earlier: new Set(over.map(({ key }) => key)).size,
  };
}
