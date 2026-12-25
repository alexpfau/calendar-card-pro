/**
 * Days a calendar tints (`day_tint`, backlog item 781) in Month's two forms.
 *
 * An all-day event of such a calendar shades the days it covers instead of taking a line in them,
 * with a line at each week's foot and its name in room its days leave. Asserted from the layout
 * (`monthWeeks`, `tintNames`) and on a mounted card, since the card resolves the option, groups the
 * days and picks the form. Zones that move a day are in `day-tints.dst.test.ts`.
 *
 * Wednesday, November 18, 2026, 10:00 UTC, Mondays first: the six weeks run from Monday,
 * October 26 to Sunday, December 6. Names are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import * as MonthRender from '../src/rendering/month';
import { cardStyles } from '../src/rendering/styles';
import * as EventUtils from '../src/utils/events';
import * as MonthTints from '../src/utils/month-tints';
import '../src/calendar-card-pro';

const NOW = new Date('2026-11-18T10:00:00Z');
const ANNA = 'calendar.anna';
const SCHOOL = 'calendar.school';

interface RawEvent {
  calendar: string;
  summary: string;
  uid?: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
}

const allDay = (calendar: string, summary: string, from: string, until: string): RawEvent => ({
  calendar,
  summary,
  start: { date: from },
  end: { date: until },
});

const timed = (calendar: string, summary: string, date: string, hour: number): RawEvent => ({
  calendar,
  summary,
  start: { dateTime: `${date}T${String(hour).padStart(2, '0')}:00:00Z` },
  end: { dateTime: `${date}T${String(hour + 1).padStart(2, '0')}:00:00Z` },
});

/** Two breaks that touch, Monday to Friday and Saturday on, over the turn of the month. */
const BREAKS = [
  allDay(SCHOOL, 'Project week', '2026-11-23', '2026-11-28'),
  allDay(SCHOOL, 'Winter break', '2026-11-28', '2026-12-04'),
];

const TINTED = [ANNA, { entity: SCHOOL, day_tint: true }];

function weeks(raw: RawEvent[], { entities = TINTED, ...overrides }: Partial<Types.Config> = {}) {
  const start = ViewConfig.monthRowsStart(new Date(2026, 10, 1), 1);
  const config = ViewConfig.resolveEffectiveConfig(
    buildConfig({ view: 'month', first_day_of_week: 'monday', entities, ...overrides }),
    'month',
  );
  const events = EventUtils.processEvents(
    raw.map(({ calendar, ...event }) => ({ ...event, _entityId: calendar })),
    config,
  );
  const page = { ...config, start_date: '2026-10-26', days_to_show: ViewConfig.MONTH_DAYS };
  const days = EventUtils.groupEventsByDay(events, page, false, 'en', 'month');
  return MonthRender.monthWeeks(days, start, 4, undefined, 6, undefined, config);
}

/** Each week's ranges: "name: first+span", with an arrow where one goes on. */
const ranges = (drawn: ReturnType<typeof weeks>) =>
  drawn.map(({ tints }) =>
    tints.map(
      ({ event, placement: p }) =>
        `${p.continuesBefore ? '<' : ''}${event.summary}: ${p.columnIndex}+${p.span}${p.continuesAfter ? '>' : ''}`,
    ),
  );

/** Where each of a week's ranges stands on its days: "days: place of how many". */
const places = ({ tints }: { tints: ReadonlyArray<MonthTints.MonthTint> }) =>
  tints.map(({ event, stretches }) => [
    event.summary,
    ...stretches.map(({ from, to, place, count }) => `${from}-${to}: ${place} of ${count}`),
  ]);

/** Each week's names on a line: "name: line, first+span". */
const names = (drawn: ReturnType<typeof weeks>) =>
  drawn.map((week) =>
    [...week.names.keys()].map(
      ({ item, line }) =>
        `${item.event.summary}: ${line}, ${item.placement.columnIndex}+${item.placement.span}`,
    ),
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a week’s tinted ranges', () => {
  it('shades the days of each all-day event, two that touch apart, across weeks and months', () => {
    const drawn = weeks(BREAKS);
    expect(ranges(drawn)).toEqual([
      [],
      [],
      [],
      [],
      ['Project week: 0+5', 'Winter break: 5+2>'],
      ['<Winter break: 0+4'],
    ]);
    expect(drawn[4].tints.map(({ stretches }) => stretches.map(({ place }) => place))).toEqual([
      [0],
      [0],
    ]);
  });

  it('gives a tinted event no line of its days, and a timed or an untinted one the line it had', () => {
    const raw = [
      ...BREAKS,
      allDay(ANNA, 'Trip', '2026-11-24', '2026-11-26'),
      timed(SCHOOL, 'Concert', '2026-11-24', 18),
    ];
    const [week] = weeks(raw).slice(4);
    const drawn = week.layout.placements.filter((placement) => !week.names.has(placement));
    expect(drawn.map(({ item }) => item.event.summary)).toEqual(['Trip', 'Concert']);
    expect(week.tints.map(({ event }) => event.summary)).toEqual(['Project week', 'Winter break']);
  });

  it('stacks the lines of ranges sharing a day', () => {
    const [week] = weeks([...BREAKS, allDay(SCHOOL, 'Exams', '2026-11-25', '2026-11-26')]).slice(4);
    expect(places(week)).toEqual([
      ['Project week', '0-1: 0 of 1', '2-2: 0 of 2', '3-4: 0 of 1'],
      ['Exams', '2-2: 1 of 2'],
      ['Winter break', '5-6: 0 of 1'],
    ]);
  });

  it('moves a range up as those before it end, so no day of it is left without a place', () => {
    const [week] = weeks([
      allDay(SCHOOL, 'One', '2026-11-23', '2026-11-27'),
      allDay(SCHOOL, 'Two', '2026-11-24', '2026-11-27'),
      allDay(SCHOOL, 'Three', '2026-11-25', '2026-11-27'),
      allDay(SCHOOL, 'Last', '2026-11-26', '2026-11-30'),
    ]).slice(4);
    expect(places(week)).toEqual([
      ['One', '0-0: 0 of 1', '1-1: 0 of 2', '2-2: 0 of 3', '3-3: 0 of 4'],
      ['Two', '1-1: 1 of 2', '2-2: 1 of 3', '3-3: 1 of 4'],
      ['Three', '2-2: 2 of 3', '3-3: 2 of 4'],
      ['Last', '3-3: 3 of 4', '4-6: 0 of 1'],
    ]);
  });

  it('leaves the layout as it was where no calendar tints, whatever the others hold', () => {
    const plain = weeks(BREAKS, { entities: [ANNA, SCHOOL] });
    expect(ranges(plain).flat()).toEqual([]);
    expect(plain[4].layout.placements.map(({ item }) => item.event.summary)).toEqual([
      'Project week',
      'Winter break',
    ]);
    // Only `true` tints: a word where a switch is expected is no switch.
    expect(
      ranges(
        weeks(BREAKS, { entities: [ANNA, { entity: SCHOOL, day_tint: 'yes' as never }] }),
      ).flat(),
    ).toEqual([]);
  });
});

/** A week with nothing but events in it, at the card's own text size. */
const ROOM: MonthTints.TintRoom = {
  capacity: 4,
  todos: Array.from({ length: 7 }, () => new Set<number>()),
  linesOf: () => 1,
  dateLines: 1,
  dateFree: Array(7).fill(true),
};

describe('where a range’s name stands', () => {
  const full = (from: number, to: number, count: number) =>
    Array.from({ length: to - from + 1 }, (_, day) =>
      Array.from({ length: count }, (__, hour) =>
        timed(ANNA, `Call ${hour}`, `2026-11-${from + day}`, 8 + hour),
      ),
    ).flat();

  it('takes the last line of the days its week leaves free', () => {
    expect(names(weeks(BREAKS))[4]).toEqual(['Project week: 3, 0+5', 'Winter break: 3, 5+2']);
  });

  it('rises to a line with two free days beside each other before it takes a single one', () => {
    // Monday, Wednesday and Friday full to the last line, Tuesday and Thursday one short of it.
    const raw = [23, 25, 27].flatMap((day) => full(day, day, 4));
    expect(names(weeks([BREAKS[0], ...raw]))[4]).toEqual(['Project week: 3, 1+1']);
    const less = [...full(23, 24, 3), ...full(25, 27, 4)];
    expect(names(weeks([BREAKS[0], ...less]))[4]).toEqual(['Project week: 3, 0+2']);
    // The last line has one free day, the line above two.
    const rises = MonthTints.tintNames(
      weeks([BREAKS[0]])[4].tints,
      {
        placements: [0, 1, 3, 4].map((column) => ({
          item: {
            kind: 'line' as const,
            event: {} as Types.CalendarEventData,
            placement: {
              columnIndex: column,
              span: 1,
              continuesBefore: false,
              continuesAfter: false,
            },
          },
          line: 3,
          lines: 1,
          visible: true,
        })),
        days: Array.from({ length: 7 }, () => ({ hidden: [], more: false })),
      },
      { ...ROOM, capacity: 4 },
    );
    expect(rises).toEqual([{ on: 'line', line: 2, lines: 1, column: 0, span: 5 }]);
  });

  it('lets the shortest range choose first, so a holiday in a break keeps its day’s foot', () => {
    const holiday = allDay(SCHOOL, 'Holiday', '2026-11-25', '2026-11-26');
    expect(names(weeks([BREAKS[0], holiday]))[4].sort()).toEqual([
      'Holiday: 3, 2+1',
      'Project week: 3, 0+2',
    ]);
  });

  it('stands beside a date where its days are full, and never on the 1st’s month', () => {
    const [week] = weeks([BREAKS[0], ...full(23, 27, 4)]).slice(4);
    expect(names([week])).toEqual([[]]);
    expect([...week.dateNames].map(([column, { event }]) => [column, event.summary])).toEqual([
      [0, 'Project week'],
    ]);
    const first = allDay(SCHOOL, 'Holiday', '2026-12-01', '2026-12-02');
    const busy = Array.from({ length: 6 }, (_, hour) =>
      timed(ANNA, 'Call', '2026-12-01', 8 + hour),
    );
    const last = weeks([first, ...busy])[5];
    expect([...last.names, ...last.dateNames]).toEqual([]);
  });

  it('counts in its days’ first "+N more" where it stands nowhere, apart from what is hidden', () => {
    const unnamed = (raw: RawEvent[], extra = {}) =>
      [...weeks(raw, extra)[4].unnamed].map(([column, events]) => [
        column,
        events.map(({ summary }) => summary),
      ]);
    const busy = full(24, 27, 6);
    const secondary = { secondary_calendar: 'hebrew' };
    // Monday is full to the last line and hides nothing, so Tuesday's "+N more" is the first.
    const exact = [...full(23, 23, 4), ...busy];
    expect(unnamed(exact, secondary)).toEqual([]);
    expect(unnamed([BREAKS[0], ...exact], secondary)).toEqual([[1, ['Project week']]]);
    const hidden = weeks([BREAKS[0], ...exact], secondary)[4].layout.days.map(
      (day) => day.hidden.length,
    );
    expect(hidden).toEqual([0, 3, 3, 3, 3, 0, 0]);
    // Beside a date it is drawn, and counted nowhere.
    expect(unnamed([BREAKS[0], ...exact])).toEqual([]);
  });

  it('is drawn for a search that rings its event, on a line or beside a date', () => {
    const rung = (raw: RawEvent[]) => {
      const config = ViewConfig.resolveEffectiveConfig(
        buildConfig({ view: 'month', first_day_of_week: 'monday', entities: TINTED }),
        'month',
      );
      const events = EventUtils.processEvents(
        raw.map(({ calendar, ...event }) => ({ ...event, _entityId: calendar })),
        config,
      );
      const page = { ...config, start_date: '2026-10-26', days_to_show: ViewConfig.MONTH_DAYS };
      const days = EventUtils.groupEventsByDay(events, page, false, 'en', 'month');
      for (const event of days.flatMap((day) => day.events)) {
        if (event.summary === 'Project week') event._searchRing = true;
      }
      const start = ViewConfig.monthRowsStart(new Date(2026, 10, 1), 1);
      return MonthRender.monthDrawsRing(days, start, 4, undefined, 6, undefined, config);
    };
    expect(rung([BREAKS[1]])).toBe(false);
    expect(rung([BREAKS[0]])).toBe(true);
    expect(rung([BREAKS[0], ...full(23, 27, 4)])).toBe(true);
  });

  it('leaves a day’s to-dos the lines they hold, and takes what is left', () => {
    const { tints, layout } = weeks([BREAKS[0]])[4];
    const place = (held: number[][]) =>
      MonthTints.tintNames(
        tints,
        { ...layout, placements: [] },
        { ...ROOM, todos: [...held, [], []].map((tracks) => new Set(tracks)) },
      )[0];
    const all = [0, 1, 2, 3];
    // One to-do two lines high holds both, wherever the count would leave a line.
    expect(place([all, all, [2, 3], all, all])).toEqual({
      on: 'line',
      line: 1,
      lines: 1,
      column: 2,
      span: 1,
    });
    expect(place([all, all, all, all, all])).toEqual({ on: 'date', column: 0 });
  });

  it('takes as many lines beside each other as its text is tall, or none', () => {
    const { tints, layout } = weeks([BREAKS[0]])[4];
    const place = (held: number[], tall: number, dateLines = 1) =>
      MonthTints.tintNames(
        tints,
        { ...layout, placements: [] },
        {
          ...ROOM,
          linesOf: () => tall,
          dateLines,
          todos: Array.from({ length: 7 }, () => new Set(held)),
        },
      )[0];
    expect(place([], 3)).toEqual({ on: 'line', line: 1, lines: 3, column: 0, span: 5 });
    expect(place([3], 3)).toEqual({ on: 'line', line: 0, lines: 3, column: 0, span: 5 });
    // Two free lines apart are no room for two, nor is a date's row one line high.
    expect(place([1, 3], 2)).toBeNull();
    expect(place([1, 3], 2, 2)).toEqual({ on: 'date', column: 0 });
    expect(place([0, 1, 2, 3], 1, 0)).toBeNull();
    // A second range in the same days finds what the first left of them.
    const pair = weeks([BREAKS[0], allDay(SCHOOL, 'Exams', '2026-11-23', '2026-11-28')])[4];
    const places = MonthTints.tintNames(
      pair.tints,
      { ...pair.layout, placements: [] },
      { ...ROOM, capacity: 3, linesOf: (tint) => (tint === pair.tints[0] ? 2 : 1) },
    );
    expect(places.map((each) => each?.on === 'line' && each.line)).toEqual([1, 0]);
    // Of five lines asked of four, none.
    expect(place([], 5)).toBeNull();
  });
});

//-----------------------------------------------------------------------------
// ON THE CARD
//-----------------------------------------------------------------------------

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
  updateEvents(force?: boolean): Promise<void>;
}

/** Answers the resize observer the card starts, with any width a test reports. */
class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];
  constructor(readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    RecordingResizeObserver.instances.push(this);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function hass(raw: RawEvent[]): Types.Hass {
  const state = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { friendly_name: name },
  });
  return {
    states: { [ANNA]: state(ANNA, 'Anna'), [SCHOOL]: state(SCHOOL, 'School') },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    connection: {
      // A Home Assistant before 2026.5 refuses the subscription, and the card asks over REST.
      subscribeMessage: vi.fn((_callback: unknown, message: { type: string }) =>
        message.type === 'calendar/event/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => {}),
      ),
      subscribeEvents: vi.fn().mockResolvedValue(() => {}),
    },
    callWS: vi.fn().mockResolvedValue({}),
    localize: (key: string) => key,
    formatEntityState: (_stateObj: unknown, value?: string) => String(value ?? ''),
    callApi: vi.fn((_method: string, path: string) =>
      Promise.resolve(
        raw
          .filter(({ calendar }) => path.includes(calendar))
          .map(({ calendar: _, ...event }) => ({
            ...event,
          })),
      ),
    ),
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

/** A month card, wide, or narrow at a phone's width. */
async function mount(raw: RawEvent[], config: Record<string, unknown> = {}, width?: number) {
  RecordingResizeObserver.instances = [];
  vi.stubGlobal('ResizeObserver', RecordingResizeObserver);
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({
    view: 'month',
    entities: TINTED,
    first_day_of_week: 'monday',
    time_24h: true,
    ...config,
  });
  card.hass = hass(raw);
  document.body.appendChild(card);
  await card.updateEvents(true);
  await card.updateComplete;
  if (width !== undefined) {
    for (const { callback } of RecordingResizeObserver.instances) {
      callback([{ contentRect: { width } }]);
    }
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
  const month = card.shadowRoot!.querySelector<HTMLElement>('.month-container')!;
  expect(month.classList.contains('month-narrow')).toBe(width !== undefined);
  return { card, month };
}

const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** What a name says after its calendar's, which only assistive technology hears. */
const title = (element: Element | null) => text(element).replace(/^\u2068School\u2069, /, '');

describe('the wide month', () => {
  it('draws a wash and a line for the eye, and the name as an event a day owns', async () => {
    const { month } = await mount(BREAKS);
    expect(month.hasAttribute('data-tints')).toBe(true);
    const washes = [...month.querySelectorAll<HTMLElement>('.month-tint')];
    expect(washes.map((wash) => wash.style.gridColumn)).toEqual([
      '1 / span 5',
      '6 / span 2',
      '1 / span 4',
    ]);
    expect(washes.every((wash) => wash.getAttribute('aria-hidden') === 'true')).toBe(true);
    // Its line stops short of its first and last day's edges, and runs over the rules between.
    const foot = [...month.querySelectorAll<HTMLElement>('.month-day.tint-first')].map((day) =>
      day.style.getPropertyValue('--calendar-card-month-foot-first-ends'),
    );
    expect(foot.slice(0, 5)).toEqual(['3px 0px', '-1px 0px', '-1px 0px', '-1px 0px', '-1px 3px']);
    expect(foot.slice(5)).toEqual([
      '3px 0px',
      '-1px 0px',
      '0px 0px',
      '-1px 0px',
      '-1px 0px',
      '-1px 3px',
    ]);
    const drawn = [...month.querySelectorAll<HTMLElement>('.month-tint-name')];
    expect(drawn.map(title)).toEqual(['Project week', 'Winter break', 'Winter break']);
    for (const name of drawn) {
      expect(name.classList.contains('at-foot')).toBe(true);
      const owner = month.querySelector(`.month-day[aria-owns~="${name.id}"]`)!;
      expect(name.id.startsWith('month-item-')).toBe(true);
      expect(owner, name.id).not.toBeNull();
    }
    // The day's own name counts its tint, as a bar.
    expect(month.querySelectorAll('.month-day')[28].getAttribute('aria-label')).toContain(
      '1 event',
    );
  });

  it('opens the event from its name, and keeps a private one’s title to itself', async () => {
    const shown: string[] = [];
    const record = (event: Event) => shown.push((event as CustomEvent).detail.dialogTag);
    document.addEventListener('show-dialog', record);
    const { month } = await mount(BREAKS);
    month.querySelector<HTMLElement>('.month-tint-name')!.click();
    await vi.advanceTimersByTimeAsync(500);
    document.removeEventListener('show-dialog', record);
    expect(shown).toEqual([EVENT_POPOVER_TAG]);

    const secret = await mount(BREAKS, {
      entities: [ANNA, { entity: SCHOOL, day_tint: true, private: true }],
    });
    expect(secret.month.querySelectorAll('.month-tint')).toHaveLength(3);
    expect(secret.card.shadowRoot!.innerHTML).not.toContain('Project week');
  });

  it('draws the name beside the date with an id of its own', async () => {
    const busy = Array.from({ length: 6 }, (_, hour) =>
      timed(ANNA, 'Call', '2026-11-25', 8 + hour),
    );
    const { month } = await mount([allDay(SCHOOL, 'Exam', '2026-11-25', '2026-11-26'), ...busy]);
    const name = month.querySelector<HTMLElement>('.month-tint-beside')!;
    expect(title(name)).toBe('Exam');
    expect(name.id).toBe('month-item-2026-11-25-tint');
    expect(month.querySelectorAll('.tint-second')).toHaveLength(0);
    expect(name.style.gridRow).toBe('1');
    expect(month.querySelector(`[aria-owns~="${name.id}"]`)).not.toBeNull();
  });

  it('lifts the second of two lines on one day, thins the week’s and darkens the two', async () => {
    const { month } = await mount([BREAKS[0], allDay(SCHOOL, 'Exam', '2026-11-25', '2026-11-26')]);
    const days = [...month.querySelectorAll<HTMLElement>('.month-day.tint-first')];
    expect(days.map((day) => day.classList.contains('tint-second'))).toEqual([
      false,
      false,
      true,
      false,
      false,
    ]);
    expect(days.every((day) => day.classList.contains('tint-thin'))).toBe(true);
    const share = (day: HTMLElement, line: string) =>
      day.style.getPropertyValue(`--calendar-card-month-foot-${line}-share`);
    expect(days.map((day) => share(day, 'first'))).toEqual(Array(5).fill('30%'));
    expect(share(days[2], 'second')).toBe('30%');
    // Both names take the text's color there; one alone keeps its calendar's.
    const over = [...month.querySelectorAll('.month-tint-name')].map((name) =>
      name.classList.contains('over-tints'),
    );
    expect(over).toEqual([true, true]);
    const alone = await mount([BREAKS[0]]);
    expect(alone.month.querySelectorAll('.over-tints')).toHaveLength(0);
    expect(share(alone.month.querySelector('.tint-first')!, 'first')).toBe('');
  });

  it('shades the rest of a range after days it had no wash or line on', async () => {
    const { month } = await mount([
      allDay(SCHOOL, 'One', '2026-11-23', '2026-11-27'),
      allDay(SCHOOL, 'Two', '2026-11-24', '2026-11-27'),
      allDay(SCHOOL, 'Three', '2026-11-25', '2026-11-27'),
      allDay(SCHOOL, 'Last', '2026-11-26', '2026-11-30'),
    ]);
    // Friday to Sunday, at full strength, and not on Thursday, which holds three already.
    expect(
      [...month.querySelectorAll<HTMLElement>('.month-tint')].map((wash) => wash.style.gridColumn),
    ).toEqual(['1 / span 4', '2 / span 3', '3 / span 2', '5 / span 3']);
    const days = [...month.querySelectorAll<HTMLElement>('.month-day')].slice(28, 35);
    expect(days.map((day) => day.classList.contains('tint-first'))).toEqual(Array(7).fill(true));
    // The line begins on Friday without a gap: Thursday is one of its days.
    const ends = days.map((day) =>
      day.style.getPropertyValue('--calendar-card-month-foot-first-ends'),
    );
    expect(ends.slice(3)).toEqual(['-1px 3px', '-1px 0px', '-1px 0px', '-1px 3px']);
  });

  it('washes a day three times at most, and names what is past that', async () => {
    const four = ['Exam', 'Trip', 'Fair', 'Play'].map((name) =>
      allDay(SCHOOL, name, '2026-11-25', '2026-11-26'),
    );
    const { month } = await mount(four, {
      entities: [ANNA, { entity: SCHOOL, day_tint: true, accent_color: 'rgb(0, 0, 255)' }],
    });
    // The third is fainter, which is what the contrast below is measured with.
    const strength = [...month.querySelectorAll<HTMLElement>('.month-tint')].map(
      (wash) => /[\d.]+\)$/.exec(wash.style.backgroundColor)?.[0],
    );
    expect(strength).toEqual(['0.13)', '0.13)', '0.06)']);
    expect([...month.querySelectorAll('.month-tint-name')].map(title).sort()).toEqual([
      'Exam',
      'Fair',
      'Play',
      'Trip',
    ]);
  });

  it('tints nothing for a calendar filtered out, and a duplicate as the calendar it is drawn for', async () => {
    const filtered = await mount(BREAKS, {
      entities: [ANNA, { entity: SCHOOL, day_tint: true, blocklist: 'week' }],
    });
    expect([...filtered.month.querySelectorAll('.month-tint-name')].map(title)).toEqual([
      'Winter break',
      'Winter break',
    ]);
    const twice = [BREAKS[0], { ...BREAKS[0], calendar: ANNA }];
    const first = await mount(twice, { filter_duplicates: true });
    expect(first.month.querySelectorAll('.month-tint')).toHaveLength(0);
    const second = await mount(twice, {
      filter_duplicates: true,
      entities: [{ entity: SCHOOL, day_tint: true }, ANNA],
    });
    expect(second.month.querySelectorAll('.month-tint')).toHaveLength(1);
    expect(second.month.querySelectorAll('.month-bar')).toHaveLength(0);
  });
});

describe('how many lines the date’s row is high', () => {
  /** A month's probes at heights in layout pixels, drawn at a scale an ancestor applies. */
  const month = (date: number, title: number, scale = 1, tinting = true) => {
    const root = document.createElement('div');
    root.innerHTML = `<div ${tinting ? 'data-tints' : ''}>${['date', 'title', 'time']
      .map((name) => `<div class="month-probe" data-probe="${name}"></div>`)
      .join('')}</div>`;
    [date, title, title - 2].forEach((height, index) => {
      const probe = root.querySelectorAll<HTMLElement>('.month-probe')[index];
      Object.defineProperty(probe, 'offsetHeight', { value: height });
      probe.getBoundingClientRect = () => ({ height: height * scale }) as DOMRect;
    });
    return root;
  };

  it('is the probe less the lines’ room, in lines of the card’s text, at any scale', () => {
    // At the default sizes 27px of a date's row holds one line of 16.4; 30px text needs 38.
    expect(MonthRender.measureMonthDateLines(month(32, 16.4))).toBe(1);
    expect(MonthRender.measureMonthDateLines(month(32, 38))).toBe(0);
    expect(MonthRender.measureMonthDateLines(month(42, 17, 0.5))).toBe(2);
    expect(MonthRender.measureMonthDateLines(month(38, 17, 0.5))).toBe(1);
  });

  it('is asked of a month that tints alone', () => {
    expect(MonthRender.measureMonthDateLines(month(32, 16.4, 1, false))).toBeNull();
  });
});

describe('a low month', () => {
  it('never draws a range as a bar on its last line, and counts it there', async () => {
    // Nine events in text too tall for the line the grid keeps, on a Monday whose corner holds the
    // week's number: nothing of them stands there, and the holiday must not in their place.
    const busy = Array.from({ length: 9 }, (_, hour) =>
      timed(ANNA, `Call ${hour}`, '2026-11-16', 7 + hour),
    );
    const { card } = await mount([allDay(SCHOOL, 'Holiday', '2026-11-16', '2026-11-17'), ...busy], {
      entities: [
        { entity: ANNA, text_scale: 2.5 },
        { entity: SCHOOL, day_tint: true },
      ],
      show_week_numbers: 'iso',
    });
    (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = 1;
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await card.updateComplete;
    const month = card.shadowRoot!.querySelector('.month-container')!;
    expect(month.querySelectorAll('.month-bar, .month-tint-name, .month-tint-beside')).toHaveLength(
      0,
    );
    const more = month.querySelector('#month-item-2026-11-16-more')!;
    expect(text(more)).toBe('+10');
  });
});

describe('the narrow month', () => {
  it('draws the ranges behind its days, no segment for them, and their events in the Day List', async () => {
    const raw = [
      allDay(SCHOOL, 'Project week', '2026-11-16', '2026-11-21'),
      timed(ANNA, 'Swim', '2026-11-18', 12),
    ];
    const { card, month } = await mount(raw, {}, 375);
    const washes = [...month.querySelectorAll<HTMLElement>('.month-tint')];
    expect(washes.map((wash) => wash.style.gridColumn)).toEqual(['1 / span 5']);
    expect(month.querySelectorAll('.month-tint-name')).toHaveLength(0);
    const marks = [...month.querySelectorAll('.month-narrow-marks')].map(
      (each) => each.childElementCount,
    );
    expect(marks.reduce((sum, count) => sum + count, 0)).toBe(1);
    // Two entries, of which a list the card has not measured yet draws none.
    expect(text(card.shadowRoot!.querySelector('.month-day-list'))).toContain('+2 more');
  });

  it('breaks a range where the calendars holding it change, as the wide month does', async () => {
    const both = (['calendar.school', ANNA] as const).map((calendar) => ({
      ...allDay(calendar, 'Fair', '2026-11-19', '2026-11-25'),
      uid: 'fair',
    }));
    const config = {
      filter_duplicates: true,
      duplicate_accent_color: 'rgb(255, 0, 255)',
      entities: [
        { entity: SCHOOL, day_tint: true, accent_color: 'rgb(0, 0, 255)' },
        { entity: ANNA, days_of_week: 'weekends' },
      ],
    };
    const drawn = async (width?: number) => {
      const { month } = await mount(both, config, width);
      return [...month.querySelectorAll<HTMLElement>('.month-tint')].map((wash) => [
        wash.style.gridColumn,
        /(\d+), (\d+), (\d+)/.exec(wash.style.backgroundColor)?.[0],
      ]);
    };
    const wide = await drawn();
    expect(wide.map(([column]) => column).sort()).toEqual([
      '1 / span 2',
      '4 / span 2',
      '6 / span 2',
    ]);
    expect(new Set(wide.map(([, color]) => color)).size).toBe(2);
    expect((await drawn(375)).sort()).toEqual(wide.sort());
  });

  it('starts a column further in beside week numbers', async () => {
    const { month } = await mount(BREAKS, { show_week_numbers: 'iso' }, 375);
    expect(month.querySelector<HTMLElement>('.month-tint')!.style.gridColumn).toBe('2 / span 5');
  });
});

describe('a card whose calendars tint nothing', () => {
  it.each([undefined, 375])('draws none of it, at %s px', async (width) => {
    const { month } = await mount(BREAKS, { entities: [ANNA, SCHOOL] }, width);
    expect(month.hasAttribute('data-tints')).toBe(false);
    expect(month.querySelectorAll('[class*="month-tint"]')).toHaveLength(0);
  });

  it('takes no rule of a tinted month', () => {
    // What makes a week or a cell a stacking context is behind the attribute or on the wash.
    const month = declarations(cardStyles.cssText).filter(
      ({ property, selectors }) =>
        ['isolation', 'z-index', 'position'].includes(property) &&
        selectors.some((each) => /month-(week|day)$/.test(each)),
    );
    expect(new Set(month.map(({ selectors }) => selectors.join()))).toEqual(
      new Set([
        '.month-container[data-tints] .month-week',
        '.month-container[data-tints] .month-day',
      ]),
    );
  });
});

describe('what a tinted day paints, and over what', () => {
  const rule = (selector: string, property: string, supports = false) =>
    declarations(cardStyles.cssText)
      .filter(
        (each) =>
          each.selectors.includes(selector) &&
          each.property === property &&
          each.at.length > 0 === supports,
      )
      .map(({ value }) => value);

  it('puts the line over the day’s own color, and the wash and the day under all they hold', () => {
    // The day's color is its cell's background, an opaque one too. The cell is a stacking context,
    // so its line at -1 paints over that and under its number, its capsule and its outline.
    expect(rule('.month-tint', 'z-index')).toEqual(['-2']);
    expect(rule('.month-container[data-tints] .month-day', 'z-index')).toEqual(['-1']);
    expect(rule('.month-day.tint-first::after', 'z-index')).toEqual(['-1']);
    expect(rule('.month-day.tint-second::before', 'z-index')).toEqual(['-1']);
    expect(rule('.month-tint', 'pointer-events')).toEqual(['none']);
  });

  it('draws the line as a border, which forced colors keep where they drop the wash', () => {
    expect(rule('.month-day.tint-first::after', 'border-block-end')).toEqual([
      '3px solid var(--calendar-card-month-foot-line)',
    ]);
  });

  it('gives the line room of its own in what a week’s lines and its floor are measured from', () => {
    // The date line's own 3px, and 5 for the line.
    expect(
      rule(".month-container[data-tints] > .month-probe[data-probe='date']", 'padding-block-end'),
    ).toEqual(['8px']);
  });

  /** Relative luminance and contrast, as WCAG 2 defines them. */
  type Rgb = readonly number[];
  const luminance = (color: Rgb) => {
    const [r, g, b] = color.map((value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: Rgb, b: Rgb) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };
  const mix = (top: Rgb, under: Rgb, share: number) =>
    top.map((value, index) => value * share + under[index] * (1 - share));
  const hex = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));

  it('keeps 4.5:1 for a name and 3:1 for a line, whatever the colors, three washes deep', () => {
    // The shares the stylesheet and the renderer write.
    const shareOf = (values: string[], source: string) =>
      Number(new RegExp(`${source}\\)? (\\d+)%`).exec(values[0])![1]) / 100;
    const name = shareOf(rule('.event.month-tint-name', '--calendar-card-accent-ink'), 'source');
    const own = shareOf(
      rule('.event.month-tint-name .own-color', '--calendar-card-title-ink'),
      'source',
    );
    expect(own).toBe(name);
    const line =
      Number(
        /share, (\d+)%/.exec(
          rule('.month-day.tint-first::after', '--calendar-card-month-foot-line')[0],
        )![1],
      ) / 100;
    expect(
      rule(
        '.event.over-tints:is(.month-tint-name, .month-tint-beside)',
        '--calendar-card-accent-ink',
      ),
    ).toEqual(['var(--primary-text-color)']);

    const colors = [
      '#ffffff',
      '#000000',
      '#ffff00',
      '#ffeb3b',
      '#00ffff',
      '#fff9c4',
      '#101010',
      '#0000ff',
      '#ff0000',
      '#00ff00',
      '#9e9e9e',
      '#0d47a1',
    ].map(hex);
    const themes = [
      { text: hex('#141414'), card: hex('#ffffff') },
      { text: hex('#e1e1e1'), card: hex('#1c1c1c') },
    ];
    let least = { name: Infinity, line: Infinity };
    const read = (ink: Rgb, stroke: Rgb, ground: Rgb) => {
      least = {
        name: Math.min(least.name, contrast(ink, ground)),
        line: Math.min(least.line, contrast(stroke, ground)),
      };
    };
    for (const { text: ink, card } of themes) {
      const weekend = (ground: Rgb) => [ground, mix(ink, ground, 0.04)];
      for (const first of colors) {
        const one = mix(first, card, 0.13);
        for (const ground of weekend(one)) {
          read(mix(first, ink, name), mix(first, ink, line), ground);
        }
        for (const second of colors) {
          const two = mix(second, one, 0.13);
          for (const third of colors) {
            // The renderer lays the third at 6%. A name there is the text's color, and either
            // line three tenths its calendar's.
            for (const ground of [...weekend(two), ...weekend(mix(third, two, 0.06))]) {
              read(ink, mix(first, ink, 0.3), ground);
              read(ink, mix(second, ink, 0.3), ground);
            }
          }
        }
      }
    }
    expect(least.name).toBeGreaterThanOrEqual(4.5);
    expect(least.line).toBeGreaterThanOrEqual(3);
  });
});
