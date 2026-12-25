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

/** Each week's names on a line: "name: line, first+span". */
const names = (drawn: ReturnType<typeof weeks>) =>
  drawn.map((week) =>
    [...week.names].map(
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
    expect(drawn[4].tints.map(({ lane }) => lane)).toEqual([0, 0]);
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
    expect(week.tints.map(({ event, lane }) => [event.summary, lane])).toEqual([
      ['Project week', 0],
      ['Exams', 1],
      ['Winter break', 0],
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
      { capacity: 4, todos: Array(7).fill(0), dateFree: Array(7).fill(true) },
    );
    expect(rises).toEqual([{ on: 'line', line: 2, column: 0, span: 5 }]);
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
    expect([...week.dateNames].map(([column, event]) => [column, event.summary])).toEqual([
      [0, 'Project week'],
    ]);
    const first = allDay(SCHOOL, 'Holiday', '2026-12-01', '2026-12-02');
    const busy = Array.from({ length: 6 }, (_, hour) =>
      timed(ANNA, 'Call', '2026-12-01', 8 + hour),
    );
    const last = weeks([first, ...busy])[5];
    expect([...last.names, ...last.dateNames]).toEqual([]);
  });

  it('counts in its days’ first "+N more" where it stands nowhere', () => {
    const count = (raw: RawEvent[], extra = {}) =>
      weeks(raw, extra)[4].layout.days.map((day) => day.hidden.length);
    const busy = full(23, 27, 6);
    const secondary = { secondary_calendar: 'hebrew' };
    expect(count(busy, secondary)).toEqual([3, 3, 3, 3, 3, 0, 0]);
    expect(count([BREAKS[0], ...busy], secondary)).toEqual([4, 3, 3, 3, 3, 0, 0]);
    // Beside a date it is drawn, and counted nowhere.
    expect(count([BREAKS[0], ...busy])).toEqual([3, 3, 3, 3, 3, 0, 0]);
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

  it('leaves a day’s to-dos the lines they need', () => {
    const week = weeks([BREAKS[0]])[4];
    const place = (todos: number[]) =>
      MonthTints.tintNames(
        week.tints,
        { ...week.layout, placements: [] },
        {
          capacity: 4,
          todos,
          dateFree: Array(7).fill(true),
        },
      )[0];
    expect(place([4, 4, 3, 3, 4, 0, 0])).toEqual({ on: 'line', line: 3, column: 2, span: 2 });
    expect(place([4, 4, 4, 4, 5, 0, 0])).toEqual({ on: 'date', column: 0 });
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
    expect(washes.map((wash) => wash.classList.contains('continues-after'))).toEqual([
      false,
      true,
      false,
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
    expect(month.querySelectorAll('.month-tint.second')).toHaveLength(0);
    expect(name.style.gridRow).toBe('1');
    expect(month.querySelector(`[aria-owns~="${name.id}"]`)).not.toBeNull();
  });

  it('lifts the second of two lines on one day, and thins both', async () => {
    const { month } = await mount([BREAKS[0], allDay(SCHOOL, 'Exam', '2026-11-25', '2026-11-26')]);
    const washes = [...month.querySelectorAll<HTMLElement>('.month-tint')];
    expect(washes.map((wash) => wash.classList.contains('second'))).toEqual([false, true]);
    expect(washes.every((wash) => wash.classList.contains('shares-foot'))).toBe(true);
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
    const rules = declarations(cardStyles.cssText).filter(
      ({ property, value }) =>
        ['isolation', 'z-index'].includes(property) && ['isolate', '-1'].includes(value),
    );
    const month = rules.filter(({ selectors }) =>
      selectors.some((each) => /month-(week|tint|container)/.test(each)),
    );
    expect(month.map(({ selectors }) => selectors.join())).toEqual([
      '.month-container[data-tints] .month-week',
      '.month-tint',
    ]);
  });
});

describe('the line at a week’s foot', () => {
  const rule = (selector: string, property: string) =>
    declarations(cardStyles.cssText).filter(
      (each) => each.selectors.includes(selector) && each.property === property,
    );

  it('is a border, which forced colors keep where they drop the wash', () => {
    expect(rule('.month-tint::after', 'border-block-end').map(({ value }) => value)).toEqual([
      '3px solid var(--calendar-card-month-tint-line)',
    ]);
    expect(rule('.month-tint', 'pointer-events').map(({ value }) => value)).toEqual(['none']);
  });

  it('has room of its own in what a week’s lines and its floor are measured from', () => {
    expect(
      rule(
        ".month-container[data-tints] > .month-probe[data-probe='date']",
        'padding-block-end',
      ).map(({ value }) => value),
      // The date line's own 3px, and 5 for the line.
    ).toEqual(['8px']);
  });
});
