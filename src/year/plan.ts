/**
 * What a year draws where, month by month, before any width is known: events over several days as
 * runs of days, what happens once, and what repeats. Days are numbers from here on.
 *
 * The events go through the card's own grouping, as Month's do, so duplicates, `days_of_week`, the
 * words drawn and a day's order are the card's in Year too.
 */

import type { YearMonth } from './months';
import type { CalendarEventData, Config, EntityConfig, Hass } from '../config/types';
import { fullDaySpan, getLocalDateKey } from '../utils/dates';
import { entryOf, groupEventsByDay } from '../utils/events';
import { resolveBannerRuns } from '../utils/grid';
import { compareBars } from '../utils/month-layout';
import { type TintStretch, isTint, weekTints } from '../utils/month-tints';
import * as Zone from '../utils/zone';

/** An event over several days, as far as one month shows it without a break. */
export interface YearRun {
  /** The event, with its own start and end. */
  readonly event: CalendarEventData;
  /** Its first and last day in the month. */
  readonly from: number;
  readonly to: number;
  /** Whether it goes on before or after those. */
  readonly before: boolean;
  readonly after: boolean;
}

/** One day's events of a single day, in the card's order. */
export interface YearDay {
  readonly once: ReadonlyArray<CalendarEventData>;
  readonly repeats: ReadonlyArray<CalendarEventData>;
}

/** Days that a calendar shades (`day_tint`), as far as one month shows them without a break. */
export interface YearTint extends YearRun {
  /** Its days in the month, cut where the place it has among those sharing them changes. */
  readonly stretches: ReadonlyArray<TintStretch>;
  /** Whether another one shades some of its days too. */
  readonly shared: boolean;
}

/** One month of the year. */
export interface MonthPlan {
  readonly month: YearMonth;
  /** By first day, the longer first. */
  readonly runs: ReadonlyArray<YearRun>;
  /** What shades days in place of taking a row, by first day. */
  readonly tints: ReadonlyArray<YearTint>;
  /** One for each day, the 1st first. */
  readonly days: ReadonlyArray<YearDay>;
}

/**
 * Everything a month draws.
 *
 * @param plan - The month
 * @returns Its events, one of several days once
 */
export const eventsOf = ({ runs, tints, days }: MonthPlan): CalendarEventData[] => [
  ...[...runs, ...tints].map(({ event }) => event),
  ...days.flatMap(({ once, repeats }) => [...once, ...repeats]),
];

/** How the card reads its events. */
export interface PlanAsk {
  /** The configuration as it applies to Year. */
  readonly config: Config;
  readonly language: string;
  readonly hass?: Pick<Hass, 'config' | 'locale'> | null;
  /** Whether a calendar's `day_tint` shades days here; where it doesn't, its events are as any other. */
  readonly shades?: boolean;
}

/**
 * The first moment of each day of a month.
 *
 * @param month - The month
 * @returns Its days
 */
const daysOf = ({ year, month, days }: YearMonth): Date[] =>
  Array.from({ length: days }, (_, at) => Zone.at(year, month, at + 1));

/** The card's rules for a list as a whole, which a year has none of, and its days. */
const grouping = (config: Config, start: Date, days: number): Config => ({
  ...config,
  start_date: getLocalDateKey(start),
  days_to_show: days,
  event_order: 'earliest_first',
  skip_first_events: undefined,
  show_past_events: true,
  show_empty_days: false,
  show_empty_today: false,
  lanes: false,
  month: undefined,
});

/**
 * Plans a year.
 *
 * @param months - Its months, one after another (`yearMonths`)
 * @param events - What it draws (`YearEvents.drawn`)
 * @param ask - How the card reads them
 * @returns Its months, planned
 */
export function planYear(
  months: ReadonlyArray<YearMonth>,
  events: ReadonlyArray<CalendarEventData>,
  { config, language, hass, shades = false }: PlanAsk,
): MonthPlan[] {
  const starts = months.map(daysOf);
  const total = months.reduce((sum, { days }) => sum + days, 0);
  const grouped = groupEventsByDay(
    [...events],
    grouping(config, starts[0][0], total),
    true,
    language,
    'month',
    hass,
  );
  const byDay = new Map(
    grouped.map((day) => [
      getLocalDateKey(new Date(day.timestamp)),
      day.events.filter((event) => !event._isEmptyDay),
    ]),
  );
  const held = starts.map((days) => days.map((day) => byDay.get(getLocalDateKey(day)) ?? []));
  const drawn = held.map((days, at) =>
    resolveBannerRuns(
      shades ? days.map((each) => each.filter((event) => !isTint(event))) : days,
      starts[at],
    ),
  );
  const isRun = ({ start, end }: CalendarEventData) => fullDaySpan(start, end) !== null;

  // What comes round more often than there are months steps back, by its entry and title as drawn.
  const titles = new Map<EntityConfig | string, Map<string, number>>();
  const titlesOf = (event: CalendarEventData) => {
    const entry = event._matchedConfig ? entryOf(event._matchedConfig) : (event._entityId ?? '');
    if (!titles.has(entry)) titles.set(entry, new Map());
    return titles.get(entry)!;
  };
  const singles = drawn.map((bars) => bars.filter(({ event }) => !isRun(event)));
  for (const { event } of singles.flat()) {
    const title = event.summary ?? '';
    const counts = titlesOf(event);
    counts.set(title, (counts.get(title) ?? 0) + 1);
  }
  const repeats = (event: CalendarEventData) =>
    titlesOf(event).get(event.summary ?? '')! > months.length;

  const runOf = ({ event, placement }: ReturnType<typeof resolveBannerRuns>[number]): YearRun => ({
    event,
    from: placement.columnIndex + 1,
    to: placement.columnIndex + placement.span,
    before: placement.continuesBefore,
    after: placement.continuesAfter,
  });

  return months.map((month, at) => {
    const days = starts[at].map(() => ({
      once: [] as CalendarEventData[],
      repeats: [] as CalendarEventData[],
    }));
    for (const { event, placement } of singles[at]) {
      days[placement.columnIndex][repeats(event) ? 'repeats' : 'once'].push(event);
    }
    return {
      month,
      days,
      runs: drawn[at]
        .filter(({ event }) => isRun(event))
        .sort(compareBars)
        .map(runOf),
      tints: (shades ? weekTints(held[at], starts[at], compareBars) : []).map(
        ({ stretches, shared, ...run }) => ({
          ...runOf(run),
          stretches: stretches.map((each) => ({ ...each, from: each.from + 1, to: each.to + 1 })),
          shared,
        }),
      ),
    };
  });
}
