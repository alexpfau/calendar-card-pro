/**
 * The case table Split's review list is checked against: the card's own
 * `processEvents` and `groupEventsByDay` beside the editor's mirror (`split-review.ts`), naming
 * the same events on the same first day. `tests/editor-split-review.test.ts` runs it under the unit
 * project's UTC, and `tests/editor-split-review.dst.test.ts` in the four zones that change their
 * clocks.
 *
 * The moment is pinned to Wednesday 2026-01-14 at 11:30 local time: January, where every zone the
 * suite runs in is off UTC, and a weekday, so today, the week's start and the weekend all differ.
 */

import { configure } from './v8-candidate';
import type * as Types from '../../src/config/types';
import { toRuntime } from '../../src/config/v8/runtime';
import * as ViewConfig from '../../src/config/view';
import { toNested } from '../../src/rendering/editor/profiles';
import { type SplitHow, splitEntry } from '../../src/rendering/editor/split';
import { entryKeeps, reviewWindow, shownOn } from '../../src/rendering/editor/split-review';
import { toStoredConfig } from '../../src/rendering/editor/value';
import * as EventUtils from '../../src/utils/events';
import { getFirstDayOfWeek, getLocalDateKey } from '../../src/utils/format';
import { isPhone } from '../../src/utils/media';
import { drawnIn } from '../../src/utils/search';
import { isSource, lastsADay } from '../../src/year/events';
import { type YearMonth, yearMonths } from '../../src/year/months';
import { planYear } from '../../src/year/plan';
import { buildConfig } from '../fixtures';

/** A configuration as the card draws it in a layout: Grid through the whole day, where it does. */
const asDrawn = (config: Types.Config, view: Types.EffectiveView): Types.Config =>
  view === 'grid'
    ? ViewConfig.wholeDay(ViewConfig.resolveEffectiveConfig(config, view), isPhone())
    : config;

/** The moment every case is judged at. */
export function reviewNow(): Date {
  return new Date(2026, 0, 14, 11, 30);
}

const CALENDAR = 'calendar.ben';

const at = (day: number, hour = 0, minute = 0): string =>
  new Date(2026, 0, day, hour, minute).toISOString();

const date = (day: number): string => getLocalDateKey(new Date(2026, 0, day));

const timed = (summary: string, from: string, to?: string): Types.CalendarEventData =>
  ({
    summary,
    start: { dateTime: from },
    ...(to === undefined ? {} : { end: { dateTime: to } }),
    _entityId: CALENDAR,
  }) as Types.CalendarEventData;

const allDay = (summary: string, from: number, to: number): Types.CalendarEventData => ({
  summary,
  start: { date: date(from) },
  end: { date: date(to) },
  _entityId: CALENDAR,
});

/** Ben's events around the pinned Wednesday, each named for what it tests. */
export function reviewEvents(): Types.CalendarEventData[] {
  return [
    timed('Past this morning', at(14, 8), at(14, 9)),
    timed('Under way now', at(14, 11), at(14, 12)),
    timed('Dentist', at(14, 16), at(14, 16, 45)),
    allDay('All day today', 14, 15),
    allDay('All day yesterday', 13, 14),
    timed('Monday meeting', at(12, 10), at(12, 11)),
    timed('Friday training', at(16, 17), at(16, 18, 30)),
    allDay('Soccer Tournament', 17, 18),
    timed('Sunday brunch', at(18, 9), at(18, 10)),
    allDay('Long weekend', 15, 19),
    timed('Weekend trip', at(16, 20), at(18, 10)),
    allDay('Holiday from Sunday', 11, 16),
    timed('Conference', at(12, 9), at(15, 12)),
    timed('Next Tuesday', at(20, 16), at(20, 17)),
    timed('Far away', at(26, 10), at(26, 11)),
    timed('Overnight', at(15, 23, 30), at(16, 0, 30)),
    timed('Reminder', at(15, 12), at(15, 12)),
    timed('No end', at(16, 8)),
    timed('Two whole days', at(19, 9), at(21, 9)),
    allDay('Weekend away', 17, 19),
    timed('Friday at midnight', at(16, 0), at(17, 0)),
    timed('Early hours', at(15, 3), at(15, 4)),
    timed('Night shift', at(15, 23), at(16, 8)),
  ];
}

/** One configuration the review is checked under. */
export interface ReviewCase {
  readonly name: string;
  readonly view: Types.EffectiveView;
  readonly config: Types.Config;
  readonly hass: Types.Hass;
}

const STARTS: ReadonlyArray<string | undefined> = [
  undefined,
  'today+1',
  'start_of_week',
  'today-2',
  'monday',
  '2026-01-16',
  '2026-01-13T08:00:00',
];

const WEEKS = {
  'card Monday': { card: 'monday', ha: undefined },
  'card Sunday': { card: 'sunday', ha: undefined },
  'Home Assistant Sunday': { card: 'system', ha: 'sunday' },
} as const;

const DAYS = {
  'every day': { filter: undefined, country: undefined },
  weekdays: { filter: 'weekdays', country: undefined },
  weekends: { filter: 'weekends', country: undefined },
  'weekends, Friday and Saturday': { filter: 'weekends', country: 'IL' },
} as const;

/**
 * Home Assistant as the review and the card read it: its locale's first weekday and its country.
 *
 * @param firstWeekday - Its profile's first weekday, else the language decides
 * @param country - Its country, which says which days are the weekend
 * @returns The fake
 */
function hassFor(firstWeekday: string | undefined, country: string | undefined): Types.Hass {
  return {
    config: country === undefined ? {} : { country },
    locale: {
      language: 'en',
      ...(firstWeekday === undefined ? {} : { first_weekday: firstWeekday }),
    },
  } as unknown as Types.Hass;
}

/**
 * Every case: three layouts; no start date, `today+1`, `start_of_week`, `today-2`, `monday`, a
 * fixed date and an ISO date-time; the card's Monday and Sunday weeks and Home Assistant's own
 * Sunday; past events shown and hidden; every day, weekdays, weekends and a Friday and Saturday
 * weekend; splitting across days off and on; an expiry time or none. Then the hours an entry's
 * timed events start in, in each layout, split and whole. Then a card whose `list:`
 * and `time_grid:` blocks give different `days_to_show`, reviewed with each displayed.
 *
 * @returns The cases
 */
export function reviewCases(): ReviewCase[] {
  const cases: ReviewCase[] = [];
  for (const view of ['list', 'column', 'grid'] as const) {
    for (const start of STARTS) {
      for (const [weekName, week] of Object.entries(WEEKS)) {
        for (const past of [false, true]) {
          for (const [daysName, days] of Object.entries(DAYS)) {
            for (const split of [false, true]) {
              for (const expires of [undefined, '10:00']) {
                cases.push({
                  name: [
                    view,
                    start ?? 'today',
                    weekName,
                    past ? 'past shown' : 'past hidden',
                    daysName,
                    split ? 'split' : 'whole',
                    expires ?? 'midnight',
                  ].join(' · '),
                  view,
                  hass: hassFor(week.ha, days.country),
                  config: buildConfig({
                    view,
                    entities: [
                      {
                        entity: CALENDAR,
                        ...(days.filter === undefined ? {} : { days_of_week: days.filter }),
                        ...(expires === undefined ? {} : { allday_expires_at: expires }),
                      },
                    ],
                    days_to_show: 7,
                    ...(start === undefined ? {} : { start_date: start }),
                    first_day_of_week: week.card,
                    show_past_events: past,
                    split_multiday_events: split,
                    // Grid shows past events by its own default, which the top level does not
                    // reach, so its block says it too.
                    ...(view === 'grid' ? { time_grid: { show_past_events: past } } : {}),
                  } as Partial<Types.Config>),
                });
              }
            }
          }
        }
      }
    }
  }
  for (const start of [undefined, 'today+1'] as const) {
    for (const [hours, band] of [
      ['Grid 07:00 to 22:00', {}],
      ['Grid 09:00 to 18:00', { start_time: '09:00', end_time: '18:00' }],
      ['Grid 00:00 to 24:00', { start_time: '00:00', end_time: '24:00' }],
      ['Grid 07:00 to 22:00 alone', { scroll: 'off' }],
      ['Grid 09:00 to 18:00 alone', { start_time: '09:00', end_time: '18:00', scroll: 'off' }],
    ] as const) {
      for (const banners of [true, false]) {
        for (const past of [false, true]) {
          cases.push({
            name: `grid · ${start ?? 'today'} · ${hours} · banners ${banners} · past ${past}`,
            view: 'grid',
            hass: hassFor(undefined, undefined),
            config: buildConfig({
              view: 'grid',
              entities: [{ entity: CALENDAR }],
              days_to_show: 7,
              ...(start === undefined ? {} : { start_date: start }),
              multiday_banners: banners,
              show_past_events: past,
              time_grid: { ...band, show_past_events: past },
            } as Partial<Types.Config>),
          });
        }
      }
    }
  }
  for (const view of ['list', 'column', 'grid'] as const) {
    for (const [hours, window] of [
      ['starting from 12:00', { starts_after: '12:00' }],
      ['starting before 12:00', { starts_before: '12:00' }],
      ['starting 22:00 to 06:00', { starts_after: '22:00', starts_before: '06:00' }],
    ] as const) {
      for (const split of [false, true]) {
        cases.push({
          name: `${view} · today · ${hours} · ${split ? 'split' : 'whole'}`,
          view,
          hass: hassFor(undefined, undefined),
          config: buildConfig({
            view,
            entities: [{ entity: CALENDAR, ...window }],
            days_to_show: 7,
            show_past_events: true,
            split_multiday_events: split,
            ...(view === 'grid' ? { time_grid: { show_past_events: true } } : {}),
          } as Partial<Types.Config>),
        });
      }
    }
  }
  // Month draws every timed day as a line, whatever hours Grid shows: here Grid's are narrowed, so
  // the early, late and overnight events fall outside them.
  for (const start of [undefined, 'today+1', 'start_of_week', '2026-01-13T08:00:00'] as const) {
    for (const banners of [true, false]) {
      for (const past of [false, true]) {
        cases.push({
          name: `month · ${start ?? 'today'} · Grid 09:00 to 18:00 · banners ${banners} · past ${past}`,
          view: 'month',
          hass: hassFor(undefined, undefined),
          config: buildConfig({
            view: 'month',
            entities: [{ entity: CALENDAR }],
            days_to_show: 7,
            ...(start === undefined ? {} : { start_date: start }),
            multiday_banners: banners,
            time_grid: { start_time: '09:00', end_time: '18:00' },
            month: { show_past_events: past },
          } as Partial<Types.Config>),
        });
      }
    }
  }
  // Month's days are its weeks': those of a month, of another one, or a count from the start's week.
  for (const start of [undefined, 'today+30', 'today-9'] as const) {
    for (const month of [{}, { start: 'week', weeks: 1 }, { start: 'week', weeks: 3 }] as const) {
      cases.push({
        name: `month · ${start ?? 'today'} · ${'weeks' in month ? `${month.weeks} weeks` : 'a month'}`,
        view: 'month',
        hass: hassFor(undefined, undefined),
        config: buildConfig({
          view: 'month',
          entities: [{ entity: CALENDAR }],
          ...(start === undefined ? {} : { start_date: start }),
          month,
        } as Partial<Types.Config>),
      });
    }
  }
  // Year draws what lasts a day or longer, of the calendars and profiles it names, over its months.
  for (const first of [undefined, 'january', 2] as const) {
    for (const sources of [undefined, [CALENDAR], ['calendar.anna']] as const) {
      for (const filter of [undefined, 'weekends'] as const) {
        cases.push({
          name: `year · from ${first ?? 'this month'} · ${sources ?? 'every calendar'} · ${filter ?? 'every day'}`,
          view: 'year',
          hass: hassFor(undefined, undefined),
          config: buildConfig({
            view: 'year',
            entities: [{ entity: CALENDAR, ...(filter && { days_of_week: filter }) }],
            year: { ...(first && { start_month: first }), ...(sources && { sources }) },
          } as unknown as Partial<Types.Config>),
        });
      }
    }
  }
  for (const view of ['list', 'grid'] as const) {
    for (const start of [undefined, 'start_of_week'] as const) {
      cases.push({
        name: `${view} · ${start ?? 'today'} · blocks give List 3 days and Grid 9`,
        view,
        hass: hassFor(undefined, undefined),
        config: buildConfig({
          view,
          entities: [{ entity: CALENDAR }],
          days_to_show: 5,
          ...(start === undefined ? {} : { start_date: start }),
          list: { days_to_show: 3 },
          time_grid: { days_to_show: 9 },
        } as Partial<Types.Config>),
      });
    }
  }
  return cases;
}

/** Each event the card shows, by title, and the first day it lands on. */
export type FirstDays = ReadonlyMap<string, string>;

/**
 * What the card itself draws for the case: its `processEvents` and `groupEventsByDay`, each
 * event's first day. The clock must be pinned to `reviewNow()` by the caller.
 *
 * @param each - The case
 * @param events - The calendar's events
 * @returns Each event's first day
 */
export function cardFirstDays(each: ReviewCase, events: Types.CalendarEventData[]): FirstDays {
  // The card reads the YAML the editor saves: a line for the whole card reaches a layout over the
  // layout's own default there.
  const { merged: config } = configure(toRuntime(toNested(toStoredConfig(each.config))));
  if (each.view === 'year') return yearFirstDays(each, config, events);
  // As the layout draws them: Grid leaves out a day outside the hours it shows.
  const days = drawnIn(
    EventUtils.groupEventsByDay(
      EventUtils.processEvents(events, config),
      each.view === 'month' ? monthPage(config, each.hass) : config,
      false,
      'en',
      each.view,
      each.hass,
    ),
    asDrawn(config, each.view),
    each.view,
  );
  const first = new Map<string, string>();
  for (const bucket of days) {
    for (const row of bucket.events) {
      if (row._isEmptyDay) continue;
      const key = getLocalDateKey(new Date(bucket.timestamp));
      const title = row._source?.summary ?? row.summary ?? '';
      if (!first.has(title) || first.get(title)! > key) first.set(title, key);
    }
  }
  return first;
}

/**
 * The configuration with the days Month's home page draws, as `MonthController` finds them.
 *
 * @param config - Merged configuration
 * @param hass - Home Assistant
 * @returns The configuration, its start and its count those of the page
 */
function monthPage(config: Types.Config, hass: Types.Hass): Types.Config {
  const month = ViewConfig.resolveEffectiveConfig(config, 'month');
  const weekday = getFirstDayOfWeek(month.first_day_of_week, hass.locale);
  const { start } = EventUtils.getTimeWindow(month.days_to_show, month.start_date, weekday);
  const home = ViewConfig.monthHomeDay(
    start,
    ViewConfig.monthOpensToday(month.start_date),
    new Date(),
  );
  const days = {
    start_date: getLocalDateKey(ViewConfig.monthPageRowsStart(home, config, weekday)),
    days_to_show: ViewConfig.monthPageDays(config),
  };
  return { ...config, ...days, month: { ...config.month, ...days } } as Types.Config;
}

/**
 * What Year draws for the case, as `YearEvents` keeps the events and `planYear` lays them out.
 *
 * @param each - The case
 * @param config - Merged configuration
 * @param events - The calendar's events
 * @returns Each event's first day
 */
function yearFirstDays(
  each: ReviewCase,
  config: Types.Config,
  events: Types.CalendarEventData[],
): FirstDays {
  const { start_month: startMonth, sources } = (
    each.config as unknown as { year: { start_month?: unknown; sources?: string[] } }
  ).year;
  const drawn = EventUtils.processEvents(events, config).filter(
    (event) => lastsADay(event) && isSource(event._matchedConfig ?? event._entityId ?? '', sources),
  );
  const first = new Map<string, string>();
  const named = (event: Types.CalendarEventData, { year, month }: YearMonth, day: number): void => {
    const title = event._source?.summary ?? event.summary ?? '';
    const key = getLocalDateKey(new Date(year, month, day));
    if (!first.has(title) || first.get(title)! > key) first.set(title, key);
  };
  const months = yearMonths(startMonth, new Date());
  for (const { month, days, runs } of planYear(months, drawn, {
    config,
    language: 'en',
    hass: each.hass,
  })) {
    days.forEach((day, at) =>
      [...day.once, ...day.repeats].forEach((event) => named(event, month, at + 1)),
    );
    for (const { event, from } of runs) named(event, month, from);
  }
  return first;
}

/** What a mirror is handed: the window, and the configuration and layout it was built for. */
export interface MirrorInputs {
  readonly config: Types.Config;
  readonly view: Types.EffectiveView;
  readonly entry: string | Types.EntityConfig;
  readonly hass: Types.Hass;
  readonly now: Date;
}

/**
 * What the editor's review names for the case: each event's first day through `shownOn`.
 *
 * @param each - The case
 * @param events - The calendar's events
 * @param plant - A defect planted at the mirror's inputs, to prove the comparison sees it
 * @returns Each event's first day
 */
export function mirrorFirstDays(
  each: ReviewCase,
  events: Types.CalendarEventData[],
  plant: (inputs: MirrorInputs) => MirrorInputs = (inputs) => inputs,
  now: Date = reviewNow(),
): FirstDays {
  const inputs = plant({
    config: each.config,
    view: each.view,
    entry: each.config.entities[0],
    hass: each.hass,
    now,
  });
  const window = reviewWindow(inputs.config, inputs.view, inputs.hass, inputs.now);
  const first = new Map<string, string>();
  for (const event of events) {
    const day = shownOn(event, inputs.entry, window, each.view, inputs.hass, inputs.now);
    if (day !== null) first.set(event.summary ?? '', getLocalDateKey(day));
  }
  return first;
}

/**
 * Where two answers differ, as readable lines.
 *
 * @param card - The card's
 * @param mirror - The mirror's
 * @returns One line per event they disagree on; none where they agree
 */
export function disagreements(card: FirstDays, mirror: FirstDays): string[] {
  const titles = new Set([...card.keys(), ...mirror.keys()]);
  return [...titles]
    .filter((title) => card.get(title) !== mirror.get(title))
    .map(
      (title) =>
        `${title}: card ${card.get(title) ?? 'none'}, review ${mirror.get(title) ?? 'none'}`,
    );
}

/**
 * Defects planted at the mirror's inputs, each a way it could drift from the card: the start
 * fixed to today, no weekday filter, no past rule, a fixed first weekday, the layout's block
 * ignored, no start hours, and a different moment.
 */
export const PLANTED: Readonly<Record<string, (inputs: MirrorInputs) => MirrorInputs>> = {
  'start fixed to today': (inputs) => ({
    ...inputs,
    config: { ...inputs.config, start_date: undefined },
  }),
  'no weekday filter': (inputs) => ({
    ...inputs,
    entry: { ...(inputs.entry as Types.EntityConfig), days_of_week: undefined },
  }),
  'no past rule': (inputs) => ({ ...inputs, config: { ...inputs.config, show_past_events: true } }),
  'first weekday fixed to Monday': (inputs) => ({
    ...inputs,
    config: { ...inputs.config, first_day_of_week: 'monday' },
  }),
  "the layout's block ignored": (inputs) => ({
    ...inputs,
    view: inputs.view === 'grid' ? 'list' : 'grid',
  }),
  'no start hours': (inputs) => ({
    ...inputs,
    entry: {
      ...(inputs.entry as Types.EntityConfig),
      starts_after: undefined,
      starts_before: undefined,
    },
  }),
  'no expiry time': (inputs) => ({
    ...inputs,
    entry: { ...(inputs.entry as Types.EntityConfig), allday_expires_at: undefined },
  }),
  'the hours Grid draws ignored': (inputs) => ({
    ...inputs,
    config: { ...inputs.config, time_grid: { start_time: '00:00', end_time: '24:00' } },
  }),
  'no splitting across days': (inputs) => ({
    ...inputs,
    config: { ...inputs.config, split_multiday_events: false },
  }),
};

/**
 * Ben's events with two pairs that share a start, the event a split by "training" gives its first
 * part listed after the other: Choir beside Friday training, and Training run beside Reminder. A
 * split that drew one part's events ahead of the other's would swap each pair.
 *
 * @returns The events
 */
export function tiedEvents(): Types.CalendarEventData[] {
  return [
    timed('Choir', at(16, 17), at(16, 18)),
    ...reviewEvents(),
    timed('Training run', at(15, 12), at(15, 13)),
  ];
}

/** The card-wide limits the split is judged under: List's event limit and Skip First Events. */
export const BUDGETS: ReadonlyArray<Partial<Types.Config>> = [
  { compact_events_to_show: 2 },
  { compact_events_to_show: 5 },
  { skip_first_events: 2 },
  { skip_first_events: 5 },
];

/** The two splits: by type, and by a word one event of each tied pair carries. */
const BUDGET_SPLITS: ReadonlyArray<SplitHow> = [
  { kind: 'type' },
  { kind: 'words', terms: ['training'], field: 'title' },
];

/** Which part the review puts an event in: the first that keeps it (`reviewParts`). */
export type Assign = (
  event: Types.CalendarEventData,
  pair: readonly [Types.EntityConfig, Types.EntityConfig],
  card: Types.Config,
) => number;

const firstKeeping: Assign = (event, pair, card) => (entryKeeps(event, pair[0], card) ? 0 : 1);

/**
 * Where a split card, under a card-wide limit, draws other events than the entry did, or draws
 * an event in another part than the review's rule puts it in: one line per difference. The rows
 * are the card's own, in the order it draws them, before and after the split.
 *
 * The review applies no card-wide limit, so this checks what it rests on rather
 * than its lines: the limits keep the same events after a split, and each lands in the part
 * `entryKeeps` names first, the rule `reviewParts` assigns by.
 *
 * @param each - The case, without a limit of its own
 * @param events - The calendar's events
 * @param assign - The review's assignment, or a planted one
 * @returns The differences, and how many rows were compared and how many the limits cut
 */
export function budgetDisagreements(
  each: ReviewCase,
  events: Types.CalendarEventData[],
  assign: Assign = firstKeeping,
): { lines: string[]; rows: number; cut: number } {
  const lines: string[] = [];
  let rows = 0;
  let cut = 0;
  const draw = (config: Types.Config): Array<{ key: string; title: string; part: number }> =>
    drawnIn(
      EventUtils.groupEventsByDay(
        EventUtils.processEvents(events, config),
        config,
        false,
        'en',
        each.view,
        each.hass,
      ),
      asDrawn(config, each.view),
      each.view,
    ).flatMap((bucket) =>
      bucket.events
        .filter((row) => !row._isEmptyDay)
        .map((row) => {
          const title = row._source?.summary ?? row.summary ?? '';
          return {
            key: `${getLocalDateKey(new Date(bucket.timestamp))} · ${title}`,
            title,
            part: config.entities.findIndex((entry) => entry === row._matchedConfig),
          };
        }),
    );
  const whole = draw(each.config).length;
  for (const budget of BUDGETS) {
    const card = buildConfig({ ...each.config, ...budget });
    const before = draw(card);
    rows += before.length;
    if (before.length < whole) cut++;
    for (const how of BUDGET_SPLITS) {
      const pair = splitEntry(card.entities[0] as Types.EntityConfig, how);
      const after = draw(buildConfig({ ...card, entities: [...pair] }));
      const said = `${JSON.stringify(budget)} · ${how.kind}`;
      if (after.map((row) => row.key).join('\n') !== before.map((row) => row.key).join('\n')) {
        lines.push(`${said}: card draws ${after.map((row) => row.key).join(', ')}`);
      }
      for (const row of after) {
        const event = events.find((one) => one.summary === row.title)!;
        const named = assign(event, pair, card);
        if (named !== row.part)
          lines.push(`${said}: ${row.key} in part ${row.part}, review ${named}`);
      }
    }
  }
  return { lines, rows, cut };
}

/**
 * Every local day of 2026 that is not 24 hours long in the zone the suite runs in: none under
 * UTC, two in each zone that changes its clocks.
 *
 * @returns The days, at local midnight or the day's first moment
 */
export function transitionDays(): Date[] {
  const days: Date[] = [];
  for (let day = 0; day < 365; day++) {
    const start = new Date(2026, 0, 1 + day);
    if (new Date(2026, 0, 2 + day).getTime() - start.getTime() !== 86_400_000) days.push(start);
  }
  return days;
}

/** One configuration and moment around a change of clocks, and the events it is judged on. */
export interface TransitionReview {
  readonly name: string;
  readonly now: Date;
  readonly each: ReviewCase;
  readonly events: Types.CalendarEventData[];
}

/**
 * Cases around each change of clocks: just before the night it happens, just after, and at noon
 * of the changed day; events crossing that night, on its hours, and all-day and timed events
 * spanning it; three layouts, past events shown and hidden, split across days or not, and a
 * window opening on the day or the day before.
 *
 * @returns The cases
 */
export function transitionReviews(): TransitionReview[] {
  const reviews: TransitionReview[] = [];
  for (const changed of transitionDays()) {
    const [y, m, d] = [changed.getFullYear(), changed.getMonth(), changed.getDate()];
    const local = (offset: number, hour: number, minute = 0): string =>
      new Date(y, m, d + offset, hour, minute).toISOString();
    const key = (offset: number): string => getLocalDateKey(new Date(y, m, d + offset));
    const events: Types.CalendarEventData[] = [
      timed('Across the night', local(-1, 22), local(0, 9)),
      timed('Half past midnight', local(0, 0, 30), local(0, 1, 30)),
      timed('Through the change', local(0, 1, 30), local(0, 3, 30)),
      timed('Three in the morning', local(0, 3), local(0, 4)),
      timed('Two whole days', local(-1, 12), local(1, 12)),
      timed('Next morning', local(1, 8), local(1, 9)),
      timed('After the change', local(0, 23), local(1, 8)),
      {
        summary: 'Three days',
        start: { date: key(-1) },
        end: { date: key(2) },
        _entityId: CALENDAR,
      },
      {
        summary: 'The day itself',
        start: { date: key(0) },
        end: { date: key(1) },
        _entityId: CALENDAR,
      },
    ];
    for (const now of [
      new Date(y, m, d - 1, 23, 30),
      new Date(y, m, d, 0, 15),
      new Date(y, m, d, 12),
      new Date(y, m, d + 1, 0, 15),
    ]) {
      for (const view of ['list', 'column', 'grid'] as const) {
        for (const past of [false, true]) {
          for (const split of [false, true]) {
            for (const start of [undefined, 'today-1'] as const) {
              reviews.push({
                name: `${key(0)} at ${now.toString()} · ${view} · past ${past} · split ${split} · ${start ?? 'today'}`,
                now,
                events,
                each: {
                  name: '',
                  view,
                  hass: hassFor(undefined, undefined),
                  config: buildConfig({
                    view,
                    entities: [{ entity: CALENDAR }],
                    days_to_show: 4,
                    ...(start === undefined ? {} : { start_date: start }),
                    show_past_events: past,
                    split_multiday_events: split,
                    time_grid: { start_time: '00:00', end_time: '24:00', show_past_events: past },
                  } as Partial<Types.Config>),
                },
              });
            }
          }
        }
      }
    }
  }
  return reviews;
}

/** The event `firstMomentReviews` judges. */
export const FIRST_MOMENT = 'From the first moment';

/**
 * An event from the first moment of each changed day to half past midnight the next, in Grid with
 * banners on and past events hidden, judged a quarter past midnight on the next day. It is a full
 * day on the wall clock, so Grid draws it as a banner, and a banner keeps it on its first day
 * after that day's row has passed. Where the clocks go forward at midnight the day has no 00:00
 * and its first moment reads 01:00; the review once read that as later than 00:30, drew no
 * banner and named the next day. Of the zones the suite runs in, only the Azores has such a day.
 *
 * @returns One review per changed day, and the day the event starts on
 */
export function firstMomentReviews(): Array<TransitionReview & { readonly first: string }> {
  return transitionDays().map((changed) => {
    const [y, m, d] = [changed.getFullYear(), changed.getMonth(), changed.getDate()];
    return {
      name: getLocalDateKey(changed),
      first: getLocalDateKey(changed),
      now: new Date(y, m, d + 1, 0, 15),
      events: [
        timed(
          FIRST_MOMENT,
          new Date(y, m, d).toISOString(),
          new Date(y, m, d + 1, 0, 30).toISOString(),
        ),
      ],
      each: {
        name: '',
        view: 'grid',
        hass: hassFor(undefined, undefined),
        config: buildConfig({
          view: 'grid',
          entities: [{ entity: CALENDAR }],
          days_to_show: 4,
          start_date: 'today-1',
          show_past_events: false,
          multiday_banners: true,
          time_grid: { start_time: '00:00', end_time: '24:00', show_past_events: false },
        } as Partial<Types.Config>),
      },
    };
  });
}
