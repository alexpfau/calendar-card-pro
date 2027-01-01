/**
 * The month view's DOM, drawn by the card itself from a fake Home Assistant.
 *
 * Mounted rather than rendered piece by piece, because what a month draws depends on what
 * the card hands its renderer: the six weeks of the page (`_month.monthRowsStart`), the configuration
 * resolved for month, and the line capacity it measures (`_month.syncMonthCapacity`). Each property a
 * month cell is meant to have is asserted by value, and one representative month is pinned as a
 * snapshot, read before it was committed. Zones that move the arithmetic are covered in
 * `month-dom.dst.test.ts`.
 *
 * Monday, November 16 to Sunday 22, 2026, is the fourth row of November's six when Mondays come
 * first: October 26 to December 6.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { pickHeadingDay } from './helpers/heading-date-picker';
import { atUsualSize } from './helpers/text-em';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import type * as Types from '../src/config/types';
import * as MonthRender from '../src/rendering/month';
import { buildEventPresentation } from '../src/rendering/presentation';
import { cardStyles } from '../src/rendering/styles';

/** Wednesday, November 18, 2026; the unit project runs on UTC. */
const NOW = new Date('2026-11-18T10:00:00Z');

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
  updateEvents(force?: boolean): Promise<void>;
  requestUpdate(): void;
}

/** A timed event, in UTC, which is the zone this project runs in. */
function timed(summary: string, date: string, from: string, to: string, toDate = date) {
  return {
    summary,
    start: { dateTime: `${date}T${from}:00Z` },
    end: { dateTime: `${toDate}T${to}:00Z` },
  };
}

/** An all-day event, its end date exclusive as Home Assistant sends it. */
function allDay(summary: string, from: string, until: string) {
  return { summary, start: { date: from }, end: { date: until } };
}

const EVENTS = [
  // Friday to Tuesday: across the break between the fourth and fifth rows.
  allDay('Trip', '2026-11-20', '2026-11-25'),
  // One day: a pill.
  allDay('Holiday', '2026-11-26', '2026-11-27'),
  timed('Dentist', '2026-11-12', '14:00', '15:00'),
  // Overnight: a line on each night's day, the later one reading "until".
  timed('Late show', '2026-11-13', '22:30', '01:30', '2026-11-14'),
  // Five on one day, for "+N more".
  timed('Standup', '2026-11-10', '08:00', '08:15'),
  timed('Review', '2026-11-10', '10:00', '11:00'),
  timed('Lunch', '2026-11-10', '12:00', '13:00'),
  timed('Planning', '2026-11-10', '14:00', '15:00'),
  timed('Gym', '2026-11-10', '18:00', '19:00'),
];

function hass(): Types.Hass {
  return {
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { friendly_name: 'Anna' },
      },
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    connection: {
      // The card subscribes to every calendar it shows; a Home Assistant before 2026.5 refuses,
      // and the card falls back to asking over REST, which is what this test answers.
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
    callApi: vi.fn((_method: string, path: string) => {
      const query = new URLSearchParams(path.split('?')[1]);
      const from = Date.parse(query.get('start')!);
      const to = Date.parse(query.get('end')!);
      const at = (point: { date?: string; dateTime?: string }) =>
        Date.parse(point.dateTime ?? `${point.date}T00:00:00Z`);
      return Promise.resolve(
        EVENTS.filter((event) => at(event.start) < to && at(event.end) > from).map((event) => ({
          ...event,
        })),
      );
    }),
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

const BASE = {
  view: 'month',
  entities: ['calendar.anna'],
  first_day_of_week: 'monday',
  time_24h: true,
};

async function mount(config: Record<string, unknown> = {}, home = hass()): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({ ...BASE, ...config });
  card.hass = home;
  document.body.appendChild(card);
  await card.updateEvents(true);
  await card.updateComplete;
  return card;
}

/** The card's month, or a failure naming what it drew instead. */
function month(card: CardUnderTest): HTMLElement {
  const container = card.shadowRoot!.querySelector<HTMLElement>('.month-container');
  expect(container, card.shadowRoot!.innerHTML.slice(0, 400)).not.toBeNull();
  return container!;
}

/** Text with whitespace collapsed. */
const text = (element: Element | null | undefined): string =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Each day's date as drawn, in order. */
const dates = (card: CardUnderTest): string[] =>
  [...month(card).querySelectorAll('.month-week > .month-date')].map((date) => text(date));

/** A day's cell, by its row and column. */
function cell(card: CardUnderTest, row: number, column: number): HTMLElement {
  const week = month(card).querySelectorAll('.month-week')[row];
  return week.querySelectorAll<HTMLElement>('.month-day')[column];
}

/** A day's date, which follows its cell on the row's first line. */
function dateOf(cellElement: HTMLElement): HTMLElement {
  const date = cellElement.nextElementSibling as HTMLElement;
  expect(date.classList.contains('month-date')).toBe(true);
  expect(date.style.gridColumn).toBe(cellElement.style.gridColumn);
  return date;
}

/** A row's lines in one day column, by its CSS grid column. */
function linesIn(week: Element, gridColumn: string): HTMLElement[] {
  return [...week.querySelectorAll<HTMLElement>('.month-line')].filter(
    (line) => line.style.gridColumn === gridColumn,
  );
}

/** The boxes a month is laid out in, in layout pixels, before any scale. */
interface Layout {
  /** The scale an ancestor draws the card at, by a transform or a zoom. */
  readonly scale?: number;
  /** The scale across and down, where a transform sets them apart; each defaults to `scale`. */
  readonly scaleX?: number;
  readonly scaleY?: number;
  /** The first week's height, its rule included. */
  readonly week?: number;
  /**
   * The month's height, to the fraction, where it is not the weekday names and six such weeks: as
   * tall as a card leaves it, or as its floor.
   */
  readonly height?: number;
  /** The rule along the week's top. */
  readonly rule?: number;
  /** A border under the month, which the wide form draws none of; a theme may add one. */
  readonly closing?: number;
  /** The date line, and a line's title and time, each as its probe stands for it. */
  readonly date?: number;
  readonly title?: number;
  readonly time?: number;
}

/** The used heights `layOut` gives boxes, to the fraction, as a browser computes them. */
const usedHeights = new WeakMap<Element, number>();
const computedStyle = window.getComputedStyle;

/**
 * Answers `getComputedStyle` for a box `layOut` gave a used height with that height, its border
 * box, and every other style as declared. Restored after each test.
 */
function answerUsedHeights(): void {
  if (vi.isMockFunction(window.getComputedStyle)) return;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const declared = computedStyle.call(window, element, pseudo);
    const height = pseudo ? undefined : usedHeights.get(element);
    if (height === undefined) return declared;
    return new Proxy(declared, {
      get: (target, key) => {
        if (key === 'height') return `${height}px`;
        if (key === 'boxSizing') return 'border-box';
        const value = Reflect.get(target, key) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
}

/**
 * Lays a mounted month out as a browser would at a scale an ancestor applies: every box
 * `getBoundingClientRect` reports is scaled, and the layout sizes are not, as a browser reports
 * them, `offsetHeight` and `clientHeight` rounded to whole pixels and the used height
 * `getComputedStyle` gives to the fraction. The single probe the card measured from before the
 * probes were split is answered too, its width the line pitch and its height the date line, so a
 * measurement that mixes a layout height with scaled boxes reads differently at another scale.
 * The month is 700px wide, its weekday names take the 40px above the first week, and it draws no
 * closing rule unless the layout names one.
 */
function layOut(card: CardUnderTest, layout: Layout = {}): void {
  const { scale = 1, week = 64, rule = 1, closing = 0, date = 22, title = 20, time = 16 } = layout;
  const { scaleX = scale, scaleY = scale } = layout;
  const box = (top: number, height: number, width = 0) =>
    ({
      top: top * scaleY,
      bottom: (top + height) * scaleY,
      height: height * scaleY,
      width: width * scaleX,
    }) as DOMRect;
  const container = month(card);
  const height = layout.height ?? 40 + 6 * week + closing;
  container.getBoundingClientRect = () => box(0, height, 700);
  usedHeights.set(container, height);
  answerUsedHeights();
  for (const [name, value] of [
    ['offsetWidth', 700],
    ['offsetHeight', Math.round(height)],
    ['clientHeight', Math.round(height) - closing],
  ] as const) {
    Object.defineProperty(container, name, { configurable: true, value });
  }
  const row = month(card).querySelector<HTMLElement>('.month-week')!;
  // The week starts 40px down the month, its first cell under its rule.
  row.getBoundingClientRect = () => box(40, week);
  row.querySelector<HTMLElement>('.month-day')!.getBoundingClientRect = () =>
    box(40 + rule, week - rule);
  Object.defineProperty(row, 'clientHeight', {
    configurable: true,
    value: Math.round(week - rule),
  });
  Object.defineProperty(row, 'offsetHeight', { configurable: true, value: Math.round(week) });
  for (const probe of month(card).querySelectorAll<HTMLElement>('.month-probe')) {
    const kind = probe.getAttribute('data-probe');
    const height = kind === 'title' ? title : kind === 'time' ? time : date;
    probe.getBoundingClientRect = () => box(0, height, kind === null ? title : 0);
  }
}

/** Sets the capacity the card would measure, and draws again. */
async function withCapacity(card: CardUnderTest, capacity: number): Promise<void> {
  (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = capacity;
  card.requestUpdate();
  await card.updateComplete;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  if (vi.isMockFunction(window.getComputedStyle)) vi.mocked(window.getComputedStyle).mockRestore();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const pickedOf = (card: CardUnderTest) =>
  month(card).querySelector(".month-day[aria-selected='true'] + .month-date > .day");

describe('the month grid', () => {
  it('leaves a named date’s number as drawn when its day is picked', async () => {
    const card = await mount({ show_month: true, toolbar: { show: true, navigation: true } });
    const grid = month(card);
    const digit = () => grid.querySelector('.month-date-month + .day')!;
    const drawn = () => {
      const day = digit();
      return [day.className, day.getAttribute('style'), day.querySelector('.day-n')?.outerHTML];
    };
    pickHeadingDay(card, '2026-11-02');
    await vi.waitFor(() => expect(text(pickedOf(card))).toBe('2'));
    const rest = drawn();
    pickHeadingDay(card, '2026-11-01');
    await vi.waitFor(() => expect(text(pickedOf(card))).toBe('1'));
    expect(pickedOf(card)).toBe(digit());
    // The tile over it is the selection, keyed as every surface keys the day.
    expect(digit().querySelector('.day-tile')?.getAttribute('data-day')).toBe('2026-11-01');
    expect(drawn()).toEqual(rest);
  });

  it('does not recycle the picked date’s node for a different date on a replacement page', async () => {
    const card = await mount({ toolbar: { show: true, navigation: true } });
    const picked = () => pickedOf(card);
    pickHeadingDay(card, '2026-12-10');
    await vi.waitFor(() => expect(text(picked())).toBe('10'));
    const departing = picked()!;
    const numbers = () => [...month(card).querySelectorAll('.month-day + .month-date > .day')];
    const slot = numbers().indexOf(departing);

    pickHeadingDay(card, '2027-01-11');
    await vi.waitFor(() => expect(text(picked())).toBe('11'));
    expect(text(numbers()[slot])).toBe('7');
    expect(text(departing)).toBe('10');
    expect(numbers()[slot]).not.toBe(departing);
  });

  it('draws six week rows of seven days under the weekday names, Mondays first', async () => {
    const card = await mount();
    const container = month(card);

    expect(card.shadowRoot!.querySelector('ha-card')!.classList.contains('month-view')).toBe(true);
    expect(container.querySelectorAll('.month-week')).toHaveLength(6);
    expect(container.querySelectorAll('.month-day')).toHaveLength(42);
    for (const week of container.querySelectorAll('.month-week')) {
      expect(week.querySelectorAll('.month-day')).toHaveLength(7);
    }
    expect([...container.querySelectorAll('.month-weekday')].map((day) => text(day))).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    const drawn = dates(card);
    expect([drawn[0], drawn[6], drawn[7], drawn[41]]).toEqual(['26', 'Nov 1', '2', '6']);
    // The list renderer it replaced draws none of this.
    expect(card.shadowRoot!.querySelector('.day-table')).toBeNull();
  });

  it('starts the rows on Sunday where the week does', async () => {
    const card = await mount({ first_day_of_week: 'sunday' });
    expect([...month(card).querySelectorAll('.month-weekday')].map((day) => text(day))).toEqual([
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
    ]);
    // November 1, 2026 is a Sunday, so it opens the first row, and six rows run to December 12.
    const drawn = dates(card);
    expect([drawn[0], drawn[29], drawn[30], drawn[41]]).toEqual(['Nov 1', '30', 'Dec 1', '12']);
  });

  it('names the month on each month’s first day, in the card’s language', async () => {
    const card = await mount();
    expect(dates(card).filter((date) => /\D/.test(date))).toEqual(['Nov 1', 'Dec 1']);

    const german = await mount({ language: 'de' });
    expect(dates(german).filter((date) => /\D/.test(date))).toEqual(['1. Nov.', '1. Dez.']);
    // The number is its own element, so today's tile can sit behind it alone.
    const first = dateOf(cell(german, 5, 1));
    expect(text(first.querySelector('.day'))).toBe('1');
    expect(text(first.querySelector('.month-date-month'))).toBe('. Dez.');
  });

  it.each([
    { language: 'en', dashboard: 'he', dir: 'ltr' },
    { language: 'he', dashboard: 'en', dir: 'rtl' },
    { language: 'en', dashboard: 'en', dir: null },
  ])(
    'keeps a $language first-of-month date in reading order on a $dashboard dashboard',
    async ({ language, dashboard, dir }) => {
      const card = await mount(
        { language },
        {
          ...hass(),
          language: dashboard,
          translationMetadata: { translations: { en: { isRTL: false }, he: { isRTL: true } } },
        },
      );
      const first = dateOf(cell(card, 5, 1));
      expect(first.querySelector('.month-date-month')).not.toBeNull();
      expect(first.getAttribute('dir')).toBe(dir);
      expect(first.style.justifyContent).toBe(dir ? 'flex-start' : '');
      expect(dateOf(cell(card, 5, 2)).getAttribute('dir')).toBeNull();
    },
  );

  it('dims the days of the months either side of the one the header names', async () => {
    const card = await mount();
    const other = [...month(card).querySelectorAll<HTMLElement>('.month-day.other-month')].map(
      (day) => text(dateOf(day)),
    );
    expect(other).toEqual(['26', '27', '28', '29', '30', '31', 'Dec 1', '2', '3', '4', '5', '6']);
  });

  it('marks today, as the today tile and as the current date', async () => {
    const card = await mount();
    const current = month(card).querySelectorAll('[aria-current="date"]');
    expect(current).toHaveLength(1);
    expect(current[0]).toBe(cell(card, 3, 2));
    expect(current[0].classList.contains('today')).toBe(true);
    expect(text(dateOf(current[0] as HTMLElement).querySelector('.day.today-tile'))).toBe('18');
    expect(month(card).querySelectorAll('.today-tile')).toHaveLength(1);
    // Every day before it is past.
    expect(month(card).querySelectorAll('.month-day.past-day')).toHaveLength(23);
  });

  it('lets each day’s empty space stand for its day, and each event cover it', async () => {
    const card = await mount();
    const slot = (element: Element) =>
      (element as Element & { calendarCardDaySlot?: unknown }).calendarCardDaySlot;
    expect(slot(cell(card, 3, 2))).toEqual({
      kind: 'day',
      timestamp: new Date('2026-11-18T00:00:00Z').getTime(),
    });
    for (const event of month(card).querySelectorAll('.month-bar, .month-line')) {
      expect(slot(event)).toEqual({ kind: 'covered' });
    }
  });
});

describe('events in the cells', () => {
  it('draws a multi-day event as one bar per row, its title repeated where it carries on', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', accent_color: '#3b82f6' }] });
    const bars = [...month(card).querySelectorAll<HTMLElement>('.month-bar')].filter(
      (bar) => text(bar.querySelector('.grid-banner-title')) === 'Trip',
    );
    expect(
      bars.map((bar) => ({
        row: [...month(card).querySelectorAll('.month-week')].indexOf(bar.parentElement!),
        column: bar.style.gridColumn,
        line: bar.style.gridRow,
        before: bar.classList.contains('continues-before'),
        after: bar.classList.contains('continues-after'),
      })),
    ).toEqual([
      { row: 3, column: '5 / span 3', line: '2', before: false, after: true },
      { row: 4, column: '1 / span 2', line: '2', before: true, after: false },
    ]);
    // Grid's banner, filled with its calendar's color and written in its ink, where a line
    // keeps the card's background at the shipped event_background_opacity: 0.
    for (const bar of bars) {
      expect(bar.classList.contains('grid-banner')).toBe(true);
      expect(bar.classList.contains('event')).toBe(true);
      expect(bar.style.backgroundColor).not.toBe('');
      expect(bar.style.getPropertyValue('--calendar-card-color-event')).toBe(
        'var(--calendar-card-accent-ink)',
      );
    }
    const line = month(card).querySelector<HTMLElement>('.month-line')!;
    expect(line.style.backgroundColor).toBe('');
    expect(line.style.getPropertyValue('--calendar-card-color-event')).toBe('');
  });

  it('draws a one-day all-day event as a pill one day long', async () => {
    const card = await mount();
    const pill = [...month(card).querySelectorAll<HTMLElement>('.month-bar')].find(
      (bar) => text(bar) === 'Holiday',
    )!;
    expect(pill.style.gridColumn).toBe('4 / span 1');
    expect(pill.classList.contains('continues-before')).toBe(false);
    expect(pill.classList.contains('continues-after')).toBe(false);
  });

  it('leads a bar’s title with its calendar’s label, as a line’s (backlog item 486)', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', label: '🧳' }] });
    const pill = [...month(card).querySelectorAll<HTMLElement>('.month-bar')].find((bar) =>
      text(bar).endsWith('Holiday'),
    )!;
    const title = pill.querySelector('.grid-banner-title')!;
    expect(title.previousElementSibling?.classList.contains('grid-banner-label')).toBe(true);
    expect(text(pill)).toBe('\u2068Anna\u2069, 🧳 Holiday');
    const [line] = linesIn(month(card).querySelectorAll('.month-week')[2], '4');
    expect(text(line.querySelector('.month-line-label'))).toBe('🧳');
  });

  it('draws a timed event as a line: accent bar, title and start time', async () => {
    const card = await mount();
    const [line] = linesIn(month(card).querySelectorAll('.month-week')[2], '4');
    expect(line.querySelector('.event-accent-bar')).not.toBeNull();
    expect(text(line.querySelector('.month-line-title'))).toBe('Dentist');
    expect(text(line.querySelector('.month-line-time'))).toBe('14:00');
    expect(line.style.gridRow).toBe('2');
    expect(line.classList.contains('past-event')).toBe(true);
  });

  it('marks a past line on a tinted day, and one whose time takes the card’s own color (RV3 20)', async () => {
    const lateShow = (card: CardUnderTest) =>
      [
        ...month(card)
          .querySelectorAll('.month-week')[2]
          .querySelectorAll<HTMLElement>('.month-line'),
      ]
        .filter((line) => text(line.querySelector('.month-line-title')) === 'Late show')
        .map((line) => [line.style.gridColumn, line.classList.contains('on-tint')]);
    // Friday's line is on a plain day, Saturday's on the weekend's default tint.
    const card = await mount();
    expect(lateShow(card)).toEqual([
      ['5', false],
      ['6', true],
    ]);
    // A line still to come is not marked, so the class means only what it changes.
    expect(month(card).querySelectorAll('.month-line.on-tint:not(.past-event)')).toHaveLength(0);
    expect(month(card).querySelectorAll('.month-line.own-time-color')).toHaveLength(0);
    // No weekend tint, no mark.
    card.remove();
    const plain = await mount({ month: { weekend_background_color: 'transparent' } });
    expect(lateShow(plain)).toEqual([
      ['5', false],
      ['6', false],
    ]);
    plain.remove();
    // A time in the card's own color fades as its title does: marked on each past line alone.
    const colored = await mount({ time_color: '#ff0000' });
    const marked = [...month(colored).querySelectorAll('.month-line.own-time-color')];
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.every((line) => line.classList.contains('past-event'))).toBe(true);
    expect(
      month(colored).querySelectorAll('.month-line.past-event:not(.own-time-color)'),
    ).toHaveLength(0);
  });

  it('gives an overnight event a line on each day, the later one reading until its end', async () => {
    const card = await mount();
    const week = month(card).querySelectorAll('.month-week')[2];
    const parts = [...week.querySelectorAll<HTMLElement>('.month-line')]
      .filter((line) => text(line.querySelector('.month-line-title')) === 'Late show')
      .map((line) => [line.style.gridColumn, text(line.querySelector('.month-line-time'))]);
    expect(parts).toEqual([
      ['5', '22:30'],
      ['6', 'until 1:30'],
    ]);
  });

  it.each([
    ['es', 'hasta las 1:30'],
    ['fr', "jusqu'à 1:30"],
    ['ca', 'fins a les 1:30'],
    ['ro', 'până la 1:30'],
    ['de', 'bis 1:30'],
  ])(
    'writes the later day’s end as a time reads, not as a date does, in %s',
    async (language, until) => {
      // "Until" before a date and before a time differ in these: "hasta el viernes" but "hasta las
      // 1:30". German, whose two are one word, is the control.
      const card = await mount({ language });
      const week = month(card).querySelectorAll('.month-week')[2];
      const later = [...week.querySelectorAll<HTMLElement>('.month-line')]
        .filter((line) => text(line.querySelector('.month-line-title')) === 'Late show')
        .map((line) =>
          text(line.querySelector('.month-line-time')).replace(/[\u2066-\u2069]/g, ''),
        );
      expect(later[1]).toBe(until);
    },
  );

  it('shows a day whole while it fits, and "+N more" in its last line once it does not', async () => {
    const card = await mount();
    const week = () => month(card).querySelectorAll('.month-week')[2];
    const titles = () =>
      linesIn(week(), '2').map((line) => text(line.querySelector('.month-line-title')));

    // Five on four lines: three and "+2 more".
    expect(titles()).toEqual(['Standup', 'Review', 'Lunch']);
    let more = week().querySelectorAll<HTMLButtonElement>('.month-more');
    expect([...more].map((button) => text(button))).toEqual(['+2 more']);
    expect(more[0].style.gridColumn).toBe('2');
    expect(more[0].style.gridRow).toBe('5');
    expect(more[0].getAttribute('aria-label')).toBe(
      '+2 more, Tuesday, November 10, 2 of them ended',
    );
    expect(more[0].type).toBe('button');

    // A short grid's day ends in its next item, and "+N" at that line's end.
    await withCapacity(card, 2);
    expect(titles()).toEqual(['Standup', 'Review']);
    more = week().querySelectorAll<HTMLButtonElement>('.month-more');
    expect([...more].map((button) => text(button))).toEqual(['+3']);
    expect(more[0].getAttribute('aria-label')).toBe(
      '+3 more, Tuesday, November 10, 3 of them ended',
    );
    const last = more[0].parentElement!;
    expect([last.className, last.style.gridColumn, last.style.gridRow]).toEqual([
      'month-last',
      '2 / span 1',
      '3',
    ]);
    expect(text(last.querySelector('.month-line-title'))).toBe('Review');

    await withCapacity(card, 5);
    expect(titles()).toEqual(['Standup', 'Review', 'Lunch', 'Planning', 'Gym']);
    expect(week().querySelectorAll('.month-more')).toHaveLength(0);
  });

  it('shows as many lines under a finger as under a mouse, "+N more" in one line', async () => {
    const lines = async (coarse: boolean) => {
      document.body.replaceChildren();
      const media = vi
        .spyOn(window, 'matchMedia')
        .mockImplementation(
          (query: string) =>
            ({ matches: coarse && query.includes('pointer: coarse') }) as MediaQueryList,
        );
      try {
        const card = await mount();
        const week = month(card).querySelectorAll('.month-week')[2];
        const more = week.querySelector<HTMLButtonElement>('.month-more')!;
        return [
          linesIn(week, '2').length,
          text(more),
          more.style.gridRow,
          // Nothing in the card's own styles sizes anything for a coarse pointer but its menus'
          // rows, 44px under a finger (DESIGN A37). The others hide a scrollbar and have a finger
          // scroll Grid's days sideways.
          [...cardStyles.cssText.matchAll(/pointer: coarse\)\s*\{([^{]*)\{/g)].map((rule) =>
            rule[1].replace(/\s+/g, ' ').trim(),
          ),
        ];
      } finally {
        media.mockRestore();
      }
    };
    expect(await lines(true)).toEqual(await lines(false));
    expect(await lines(true)).toEqual([
      3,
      '+2 more',
      '5',
      [
        '.content-container::-webkit-scrollbar',
        '.custom-menu-row, .layout-menu-row',
        'ha-card.days-slide .content-container',
      ],
    ]);
  });

  it('keeps a press on "+N more" from reaching the card', async () => {
    const card = await mount();
    const more = month(card).querySelector<HTMLButtonElement>('.month-more')!;
    const reached = vi.fn();
    card.shadowRoot!.querySelector('ha-card')!.addEventListener('pointerdown', reached);
    card.shadowRoot!.querySelector('ha-card')!.addEventListener('click', reached);
    more.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    more.click();
    expect(reached).not.toHaveBeenCalled();
  });

  it('lays each row out for as many lines as it measures under a date', async () => {
    const card = await mount();
    // A week 64px tall under a 1px rule, a 22px date line and a line pitch of 20px.
    layOut(card);

    card.requestUpdate();
    await card.updateComplete;
    await card.updateComplete;

    // (63 - 22) / 20 is two lines.
    const week = month(card).querySelectorAll<HTMLElement>('.month-week')[2];
    expect(week.style.gridTemplateRows).toBe('auto repeat(2, auto) minmax(0, 1fr)');
    expect([...week.querySelectorAll('.month-more')].map((button) => text(button))).toEqual(['+3']);
  });
});

describe('the capacity the card measures', () => {
  it('reads the same lines whatever scale an ancestor draws the card at', async () => {
    const card = await mount();
    const at = (scale: number) => {
      layOut(card, { scale });
      return MonthRender.measureMonthCapacity(card.shadowRoot!);
    };
    // (63 - 22) / 20 is two lines, at full size, at half and at four fifths: every box scales
    // alike, so the scale cancels.
    expect([at(1), at(0.5), at(0.8)]).toEqual([2, 2, 2]);
  });

  it('takes the line pitch from the time where it is set taller than the title', async () => {
    const card = await mount();
    layOut(card, { time: 24 });
    // (63 - 22) / 24 is one line, where the title's 20px would have held two.
    expect(MonthRender.measureMonthCapacity(card.shadowRoot!)).toBe(1);
  });

  it('leaves the week’s rule out of the room under the date', async () => {
    const card = await mount();
    // 62.5px tall with its rule, 61.5px under it: half a pixel short of a second line.
    layOut(card, { week: 62.5 });
    expect(MonthRender.measureMonthCapacity(card.shadowRoot!)).toBe(1);
  });

  it('reads nothing from a month that is not laid out', async () => {
    const card = await mount();
    // happy-dom's own boxes are empty, as a hidden card's are.
    expect(MonthRender.measureMonthCapacity(card.shadowRoot!)).toBeNull();
  });

  it('measures three hidden boxes, each one class and no children, in a wide month only', async () => {
    const card = await mount();
    const probes = [...card.shadowRoot!.querySelectorAll('.month-probe')];
    expect(
      probes.map((probe) => [
        probe.localName,
        probe.getAttribute('class'),
        probe.getAttribute('data-probe'),
        probe.getAttribute('aria-hidden'),
        probe.childNodes.length,
        probe.parentElement === month(card),
      ]),
    ).toEqual([
      ['div', 'month-probe', 'date', 'true', 0, true],
      ['div', 'month-probe', 'title', 'true', 0, true],
      ['div', 'month-probe', 'time', 'true', 0, true],
    ]);
  });

  it('marks the date probe to leave the month out where no 1st draws it', async () => {
    /** Whether a 1st draws its month, and each probe's kind, mark and children. */
    const drawn = async (config: Record<string, unknown>) => {
      document.body.replaceChildren();
      const card = await mount(config);
      return [
        month(card).querySelector('.month-date-month') !== null,
        ...[...month(card).querySelectorAll('.month-probe')].map((probe) => [
          probe.getAttribute('data-probe'),
          probe.getAttribute('data-month'),
          probe.childNodes.length,
        ]),
      ];
    };
    const unmarked = [
      ['date', null, 0],
      ['title', null, 0],
      ['time', null, 0],
    ];
    const marked = [['date', 'none', 0], ...unmarked.slice(1)];
    // The month's own show_month decides, as it decides whether a 1st draws its month.
    expect(await drawn({})).toEqual([true, ...unmarked]);
    expect(await drawn({ show_month: false })).toEqual([false, ...marked]);
    expect(await drawn({ month: { show_month: false } })).toEqual([false, ...marked]);
    expect(await drawn({ show_month: false, month: { show_month: true } })).toEqual([
      true,
      ...unmarked,
    ]);
  });
});

describe('the line pitch and the date line the card measures', () => {
  /** A rule's declarations, by property, for one exact selector. */
  const rule = (selector: string): Record<string, string> =>
    Object.fromEntries(
      declarations(cardStyles.cssText)
        .filter((d) => d.at.length === 0 && d.selectors.length === 1 && d.selectors[0] === selector)
        .map((d) => [d.property, atUsualSize(d.value)]),
    );

  it('are a line’s title and time and the date, each in the font it is set in', () => {
    const probe = (name: string) => rule(`.month-probe[data-probe='${name}']`);
    // Hidden, taking no room and no press, each as tall as what it stands for.
    expect(rule('.month-probe')).toEqual({
      position: 'absolute',
      top: '0',
      'inset-inline-start': '0',
      visibility: 'hidden',
      'pointer-events': 'none',
    });
    // A line: its 1.2em line box, 0.25px of padding and 0.75px of margin above and below, as
    // tall as the taller of its title and its time, each in its own font. A bar takes the same.
    expect(probe('title')).toEqual({
      height: 'calc(1.2em + 2px)',
      'font-size': 'var(--calendar-card-font-size-event)',
    });
    expect(probe('time')).toEqual({
      height: 'calc(1.2em + 2px)',
      'font-size': 'var(--calendar-card-font-size-time)',
    });
    expect(rule('.month-line')).toMatchObject({
      'line-height': '1.2',
      'padding-block': '0.25px',
      margin: '0.75px 3px',
    });
    expect(rule('.month-line-title')['font-size']).toBe('var(--calendar-card-font-size-event)');
    expect(rule('.month-line-time')['font-size']).toBe('var(--calendar-card-font-size-time)');
    // A bar takes the same, over the 1px Grid's banner pads, and its title's line box is 1.2em.
    expect(rule('.month-bar')).toEqual({ margin: '0.75px 3px', 'padding-block': '0.25px' });
    expect(rule('.grid-banner').padding).toBe('1px 6px');
    expect(rule('.grid-banner-title')).toMatchObject({
      'font-size': 'var(--calendar-card-font-size-event)',
      'line-height': '1.2',
    });
    // The date: the tile's 1.2em with 5px above and 3px below, in the day's size dates are set
    // in. The line sets no size of its own; an empty strut in the day's size makes it 1.2em tall,
    // and the number and the 1st's month each take their own option, the month's line box 1em
    // tall in its size, which a large month makes the taller of the two.
    expect(rule('.month-date')).toMatchObject({
      display: 'flex',
      'align-items': 'center',
      padding: '5px 11.5px 3px',
      'line-height': '1',
    });
    expect(rule('.month-date')).not.toHaveProperty('font-size');
    expect(rule('.month-date')).not.toHaveProperty('height');
    expect(rule('.month-date::before')).toEqual({
      content: "''",
      height: '1.2em',
      'font-size': 'var(--calendar-card-font-size-day)',
    });
    expect(rule('.month-date > .day')['font-size']).toBe('var(--calendar-card-font-size-day)');
    expect(rule('.month-date-month')['font-size']).toBe('var(--calendar-card-font-size-month)');
    // Its probe is laid out as a 1st's date line is, the same padding above and below and two
    // struts centered across it: the day's, and one as tall as the month's line box. Every week
    // is counted as holding the month, so one capacity holds for all six. Each strut sets its
    // own size, as the parts it stands for do, so a keyword or a percentage resolves against what
    // theirs does, and the probe sets none.
    expect(probe('date')).toEqual({
      display: 'flex',
      'align-items': 'center',
      'padding-block': '5px 3px',
    });
    expect(rule(".month-probe[data-probe='date']::before")).toEqual(rule('.month-date::before'));
    expect(rule(".month-probe[data-probe='date']::after")).toEqual({
      content: "''",
      height: '1em',
      'font-size': 'var(--calendar-card-font-size-month)',
    });
    // Where no 1st draws its month, show_month off, the probe drops that strut, so the month's
    // size costs the weeks nothing.
    expect(rule(".month-probe[data-probe='date'][data-month='none']::after")).toEqual({
      content: 'none',
    });
  });
});

describe('an event set larger by text_scale', () => {
  /** The lines drawn in the second row's Tuesday, the 10th, as `title gridRow`. */
  const tuesday = (card: CardUnderTest) =>
    linesIn(month(card).querySelectorAll('.month-week')[2], '2').map(
      (line) => `${text(line.querySelector('.month-line-title'))} ${line.style.gridRow}`,
    );
  const moreOnTuesday = (card: CardUnderTest) =>
    [...month(card).querySelectorAll('.month-week')[2].querySelectorAll('.month-more')].map(
      (button) => text(button),
    );

  it('takes as many lines as its scale before the card has measured one, never fewer', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', text_scale: 2 }] });
    // Four lines: Standup takes two, Review's two would leave none for "+N more".
    expect(tuesday(card)).toEqual(['Standup 2 / span 2']);
    expect(moreOnTuesday(card)).toEqual(['+4 more']);
  });

  it('leaves "+N" by itself in a line of its own where a short grid has room for none', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', text_scale: 2 }] });
    await withCapacity(card, 1);
    expect(tuesday(card)).toEqual([]);
    expect(moreOnTuesday(card)[0]).toBe('+5');
    const more = month(card).querySelectorAll('.month-week')[2].querySelector('.month-more')!;
    expect(more.getAttribute('style')).toMatch(/grid-column: ?2; ?grid-row: ?2/);
    expect(more.getAttribute('aria-label')).toBe('+5 more, Tuesday, November 10, 5 of them ended');
  });

  it('takes the lines its scale measures, from probes set in that scale’s sizes', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', text_scale: 2 }] });
    const probes = [...month(card).querySelectorAll<HTMLElement>('.month-probe[data-scale]')];
    expect(probes.map((probe) => [probe.dataset.probe, probe.dataset.scale])).toEqual([
      ['scaled-title', '2'],
      ['scaled-time', '2'],
    ]);
    expect(
      probes.every((probe) => probe.style.getPropertyValue('--calendar-card-font-size-event')),
    ).toBe(true);

    // A week of six 20px lines under a 22px date line, and a line at twice the size 50px tall:
    // three lines.
    layOut(card, { week: 143 });
    const [scaledTitle, scaledTime] = probes;
    scaledTitle.getBoundingClientRect = () =>
      ({ top: 0, bottom: 50, height: 50, width: 0 }) as DOMRect;
    scaledTime.getBoundingClientRect = () =>
      ({ top: 0, bottom: 30, height: 30, width: 0 }) as DOMRect;
    expect(MonthRender.measureMonthScaleLines(card.shadowRoot!)).toEqual(new Map([[2, 3]]));

    card.requestUpdate();
    await card.updateComplete;
    await card.updateComplete;
    expect(tuesday(card)).toEqual(['Standup 2 / span 3']);
    expect(moreOnTuesday(card)).toEqual(['+4 more']);
  });

  it('keeps one line for text set smaller, and draws no probe for it', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', text_scale: 0.5 }] });
    expect(month(card).querySelectorAll('.month-probe[data-scale]')).toHaveLength(0);
    expect(tuesday(card)).toEqual(['Standup 2', 'Review 3', 'Lunch 4']);
  });
});

describe('the sizes a month’s text is set in', () => {
  /** A custom property as an element's own style writes it, or undefined. */
  const own = (element: Element, property: string): string | undefined =>
    new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`)
      .exec(element.getAttribute('style') ?? '')?.[1]
      .trim();
  const sizes = (element: Element) =>
    [
      '--calendar-card-font-size-event',
      '--calendar-card-font-size-time',
      '--calendar-card-font-size-day',
      '--calendar-card-font-size-month',
    ].map((property) => own(element, property));

  it('sets its days’ lines in the cell sizes, and its dates and everything else in the card’s', async () => {
    const card = await mount();
    // The card writes the list's 14px and 12px, which a day's list and the panel read, the
    // month's 16px day number and the 16px month on a 1st.
    expect(sizes(card.shadowRoot!.querySelector('ha-card')!)).toEqual([
      '14px',
      '12px',
      '16px',
      '16px',
    ]);
    // The wide month writes its cells' 12px and 10px over them, for the lines, the bars and "+N
    // more" inside it, and leaves the dates' sizes to the card.
    expect(sizes(month(card))).toEqual(['12px', '10px', undefined, undefined]);
    card.remove();
  });

  it('takes the cell sizes and the date sizes from the month block', async () => {
    const card = await mount({
      day_font_size: '30px',
      month: {
        cell_event_font_size: '1rem',
        cell_time_font_size: '0.75rem',
        day_font_size: '18px',
        month_font_size: '0.8em',
      },
    });
    expect(sizes(card.shadowRoot!.querySelector('ha-card')!)).toEqual([
      '14px',
      '12px',
      '18px',
      '0.8em',
    ]);
    expect(sizes(month(card))).toEqual(['1rem', '0.75rem', undefined, undefined]);
    card.remove();
  });
});

describe('the rows’ height', () => {
  /** A rule's declarations, by property, for one exact selector, spaces inside brackets closed. */
  const rule = (selector: string): Record<string, string> =>
    Object.fromEntries(
      declarations(cardStyles.cssText)
        .filter((d) => d.at.length === 0 && d.selectors.length === 1 && d.selectors[0] === selector)
        .map((d) => [d.property, d.value.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')]),
    );

  /** The floors the card wrote on the month, a week's and the whole month's. */
  const floors = (card: CardUnderTest) =>
    [MonthRender.MONTH_FLOOR_PROPERTIES.week, MonthRender.MONTH_FLOOR_PROPERTIES.month].map(
      (property) => month(card).style.getPropertyValue(property),
    );

  it('shares the content area among six weeks, each at least its floor, none sized by events', () => {
    // The content area takes what the header leaves of the card, whatever height and max_height
    // say, and scrolls only below the floors. Only a narrow month whose list grows under a cap
    // writes the property, for a card of no height of its own (month-sizing.test.ts).
    expect(rule('.calendar-card-pro.month-view .content-container')).toEqual({
      display: 'flex',
      flex: 'var(--calendar-card-month-content-flex, 1 1 0)',
      'flex-direction': 'column',
      'min-height': '0',
      height: 'auto',
      'max-height': 'none',
    });
    // Never a bare 1fr, and never a basis from the content: either would let a week's lines size
    // the week the capacity is read from. Until the card has measured, the floors are reckoned in
    // em: a 1.2em date line and 8px, a 1.2em line and 2px, the 1px rule over each week, and
    // under the names a 1.2em line and their 7px. Six weeks, unless `month → start: week` asks
    // for fewer and the page writes how many (`MONTH_ROWS_PROPERTY`).
    expect(rule('.month-container')).toMatchObject({
      display: 'grid',
      flex: '1 1 0',
      'min-height':
        'var(--calendar-card-month-min, calc(var(--calendar-card-month-rows, 6) * (2.4em + 11px) + 1.2em + 7px))',
      'grid-template-rows':
        'auto repeat(var(--calendar-card-month-rows, 6), minmax(var(--calendar-card-month-week-min, calc(2.4em + 11px)), 1fr))',
    });
    // The wide month's last week ends at the card's edge with no rule of its own.
    expect(rule('.month-container')['border-block-end']).toBeUndefined();
    // The narrow form's weeks are as tall as their days, and a rule sets them off from the
    // day's list.
    expect(rule('.month-container.month-narrow')).toMatchObject({
      flex: 'none',
      'min-height': '0',
      'grid-template-rows': 'auto repeat(var(--calendar-card-month-rows, 6), auto)',
      'border-block-end': '1px solid var(--calendar-card-month-rule)',
    });
  });

  it('rules its weeks and days at 75% of the theme divider, and under the names more strongly', () => {
    // The card's rule in every layout, and its stronger one under a header (Grid's under its
    // date row), so a theme's divider still sets both.
    expect(rule('.month-container')).toMatchObject({
      '--calendar-card-month-rule':
        'color-mix(in srgb, var(--divider-color, rgba(127, 127, 127, 0.25)) 75%, transparent)',
      '--calendar-card-month-header-rule':
        'color-mix(in srgb, var(--primary-text-color) 18%, transparent)',
    });
    expect(rule('.month-week')['border-block-start']).toBe(
      '1px solid var(--calendar-card-month-rule)',
    );
    expect(rule('.month-weekdays + .month-pane > .month-sheet > .month-week:first-child')).toEqual({
      'border-block-start-color': 'var(--calendar-card-month-header-rule)',
    });
    // Without color-mix() both are the theme's divider as it is, never an invalid mix that
    // would draw each rule in the text color.
    const fallback = Object.fromEntries(
      declarations(cardStyles.cssText)
        .filter(
          (d) =>
            d.at.join(' ') === '@supports not (color: color-mix(in srgb, red, blue))' &&
            d.selectors.length === 1 &&
            d.selectors[0] === '.month-container',
        )
        .map((d) => [d.property, d.value]),
    );
    expect(fallback).toEqual({
      '--calendar-card-month-rule': 'var(--divider-color, rgba(127, 127, 127, 0.25))',
      '--calendar-card-month-header-rule': 'var(--divider-color, rgba(127, 127, 127, 0.25))',
    });
  });

  it('takes nothing from height or max_height', async () => {
    const card = await mount({ height: '600px', max_height: '300px' });
    const style = month(card).style;
    expect([
      style.height,
      style.minHeight,
      style.maxHeight,
      style.getPropertyValue('--calendar-card-month-row-height'),
    ]).toEqual(['', '', '', '']);
    // The card is the month's own default height instead (month-sizing.test.ts).
    expect(card.shadowRoot!.querySelector<HTMLElement>('ha-card')!.style.height).toBe('632px');
  });

  it('floors a week at its date and one line, and the month at six, at any scale', async () => {
    const card = await mount();
    // happy-dom lays nothing out, as a hidden card is not: nothing is written.
    expect(floors(card)).toEqual(['', '']);

    const at = async (layout: Layout) => {
      layOut(card, layout);
      card.requestUpdate();
      await card.updateComplete;
      return floors(card);
    };
    // A 22px date line, a 20px line and the 1px rule make a 43px week; the 40px of weekday names
    // and six such weeks a 298px month. Every box scales alike, so the scale cancels.
    expect(await at({ scale: 1 })).toEqual(['43px', '298px']);
    expect(await at({ scale: 0.5 })).toEqual(['43px', '298px']);
    expect(await at({ scale: 0.8 })).toEqual(['43px', '298px']);
    // A transform that scales one way alone: the heights are read against the month's height.
    expect(await at({ scaleX: 1, scaleY: 0.75 })).toEqual(['43px', '298px']);
    expect(await at({ scaleX: 0.75, scaleY: 1 })).toEqual(['43px', '298px']);
    expect(await at({ scaleX: 1, scaleY: 1.5 })).toEqual(['43px', '298px']);
    // A time set taller than the title is the line, as the capacity takes it.
    expect(await at({ time: 24 })).toEqual(['47px', '322px']);
    // A border a theme draws under the month is counted in the month's floor.
    expect(await at({ closing: 1 })).toEqual(['43px', '299px']);
  });

  it('reads the same floors whatever fraction of a pixel the month is tall', async () => {
    const card = await mount();
    const at = async (height: number) => {
      layOut(card, { scale: 0.75, height });
      card.requestUpdate();
      await card.updateComplete;
      return floors(card);
    };
    // A card that leaves the month 303.6px, which offsetHeight rounds to 304px: the month is that
    // tall or as tall as its floor, whichever is taller. Read against 304px the scale was 0.749,
    // which wrote a 44px week and a taller month; read against that height it was 0.75 again and
    // wrote 43px and 298px, which let the month back to 303.6px, and so on for good.
    let height = 303.6;
    const passes: string[][] = [];
    for (let pass = 0; pass < 4; pass += 1) {
      passes.push(await at(height));
      height = Math.max(303.6, Number.parseFloat(passes[pass][1]));
    }
    expect(passes).toEqual(Array.from({ length: 4 }, () => ['43px', '298px']));
    // Either side of a half pixel and a whole one, the same.
    for (const fraction of [303.4, 303.5, 303.6, 304, 306, 310.7]) {
      expect(await at(fraction)).toEqual(['43px', '298px']);
    }
  });

  it('writes the floors only when they change', async () => {
    const card = await mount();
    layOut(card);
    card.requestUpdate();
    await card.updateComplete;
    const write = vi.spyOn(month(card).style, 'setProperty');
    card.requestUpdate();
    await card.updateComplete;
    // The render writes the tints again, as styleMap does; the card leaves the floors alone.
    const names: ReadonlyArray<string> = Object.values(MonthRender.MONTH_FLOOR_PROPERTIES);
    const floorWrites = write.mock.calls.filter(([property]) => names.includes(property));
    expect(floorWrites).toEqual([]);
    expect(floors(card)).toEqual(['43px', '298px']);
  });
});

describe('a week number beside a 1st (backlog item 1099)', () => {
  it('ends before an unseen copy of the date, as it does of no other day', async () => {
    const numbers = async (config: Record<string, unknown> = {}) => {
      // November 2027 begins on a Monday.
      vi.setSystemTime(new Date('2027-11-10T10:00:00Z'));
      const card = await mount({
        entities: ['calendar.anna'],
        show_week_numbers: 'iso',
        first_day_of_week: 'monday',
        ...config,
      });
      const drawn = [...month(card).querySelectorAll<HTMLElement>('.month-week-number')];
      document.body.replaceChildren();
      return drawn;
    };
    const [first, ...others] = await numbers();
    expect(first.className).toBe('month-week-number beside-first');
    expect(first.querySelector('.week-number-text')!.textContent).toBe('44');
    expect(first.querySelector('.week-number-room-month')!.textContent).toBe('Nov ');
    expect(others.every((each) => each.className === 'month-week-number')).toBe(true);
    // The name a 1st goes without leaves nothing to make room for.
    const [bare] = await numbers({ month: { show_month: false } });
    expect(bare.className).toBe('month-week-number');
  });
});

describe('a representative month', () => {
  /** The month's markup as the snapshot holds it. */
  const markupOf = (card: CardUnderTest) =>
    month(card)
      .outerHTML.replace(/<!--\?lit\$[0-9]+\$-->/g, '')
      .replace(/<!---->/g, '')
      .replace(/>\s+</g, '>\n<')
      .trim();
  const SHOWN = {
    entities: [{ entity: 'calendar.anna', accent_color: '#3b82f6' }],
    show_week_numbers: 'iso',
  };
  const NOTHING = { event_tap_action: { action: 'none' }, day_tap_action: { action: 'none' } };

  it('matches its snapshot', async () => {
    // Events and days that open nothing, as the snapshot was taken; the default adds only what the
    // next case names.
    const card = await mount({ ...SHOWN, ...NOTHING });
    expect(markupOf(card)).toMatchSnapshot();
  });

  it('adds only what makes each line a button and each day open, as both do by default', async () => {
    const plain = markupOf(await mount({ ...SHOWN, ...NOTHING }));
    document.body.replaceChildren();
    const card = await mount(SHOWN);
    const lines = [...month(card).querySelectorAll<HTMLElement>('.month-line')];

    // A day's press opens the day rather than a dialog, which its cell no longer announces.
    expect(month(card).hasAttribute('data-opens')).toBe(true);
    expect(plain).toContain(' aria-haspopup="dialog"');
    expect(markupOf(card)).not.toContain('aria-haspopup');
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.getAttribute('role')).toBe('button');
      expect(line.getAttribute('tabindex')).toBe('-1');
      expect(line.classList.contains('event-interactive')).toBe(true);
      expect(line.getAttribute('aria-describedby')).toMatch(/^calendar-card-day-\d{4}-\d\d-\d\d$/);
    }
    // The style attribute is written as `prop:value;` on a first render and `prop: value; `
    // after an update, and a property an update clears stays as `prop:null;` in happy-dom, where
    // a browser drops it. Both are the DOM's spelling, not the card's.
    const strip = (markup: string) =>
      markup
        .replace(/ (?:role="button"|tabindex="-1"|aria-describedby="[^"]*")/g, '')
        .replace(/ id="calendar-card-day-[^"]*"/g, '')
        .replace(/ (?:data-opens="[^"]*"|aria-haspopup="dialog")/g, '')
        .replace(/ event-interactive /g, ' ')
        .replace(/ style="([^"]*)"/g, (_all, css: string) => {
          const declarations = css
            .split(';')
            .map((declaration) => declaration.trim().replace(/:\s+/, ':'))
            .filter((declaration) => declaration !== '' && !declaration.endsWith(':null'));
          return ` style="${declarations.join(';')}"`;
        });
    expect(strip(markupOf(card))).toBe(strip(plain));
  });
});

/**
 * A title running against the dashboard, an English one on a Hebrew dashboard, is cut at its own
 * end: a line or bar cuts its title to one line, and from the dashboard's direction it cut the
 * title's start, "…rterly report" (backlog item 592). Measured in Chromium; happy-dom lays
 * nothing out, so this reads the direction each title is given and the rule that aligns it.
 */
describe('a title running against the dashboard', () => {
  /** The card on a dashboard Home Assistant draws in `language`, as its metadata says it runs. */
  async function mountOn(
    language: 'he' | 'en',
    config: Record<string, unknown> = {},
  ): Promise<CardUnderTest> {
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({ ...BASE, ...config });
    card.hass = {
      ...hass(),
      language,
      locale: { language, first_weekday: 'monday', time_format: '24' },
      translationMetadata: {
        translations: { en: { nativeName: 'English' }, he: { nativeName: 'עברית', isRTL: true } },
      },
    } as unknown as Types.Hass;
    document.body.appendChild(card);
    await card.updateEvents(true);
    await card.updateComplete;
    return card;
  }

  const directions = (card: CardUnderTest) => ({
    lines: [...month(card).querySelectorAll('.month-line-title')].map((title) =>
      title.getAttribute('dir'),
    ),
    bars: Object.fromEntries(
      [...month(card).querySelectorAll('.month-bar')].map((bar) => [
        text(bar.querySelector('.grid-banner-title')),
        bar.querySelector('.grid-banner-title')!.getAttribute('dir'),
      ]),
    ),
  });

  it('gives a line’s and a bar’s title its own direction on a dashboard running the other way', async () => {
    const { lines, bars } = directions(await mountOn('he'));

    expect(lines.length).toBeGreaterThan(0);
    expect(new Set(lines)).toEqual(new Set(['ltr']));
    expect(bars.Holiday).toBe('ltr');
    // A bar carrying on past its row keeps the marks saying so on the row's ends, and with them
    // the dashboard's direction.
    expect(bars.Trip).toBeNull();
  });

  it('leaves every title on a dashboard running its way as it was', async () => {
    const { lines, bars } = directions(await mountOn('en'));

    expect(lines.length).toBeGreaterThan(0);
    expect(new Set(lines)).toEqual(new Set([null]));
    expect(Object.values(bars)).toEqual(Object.values(bars).map(() => null));
  });

  it('keeps bar and line labels at the row start, outside an English title on a Hebrew dashboard', async () => {
    const card = await mountOn('he', {
      entities: [{ entity: 'calendar.anna', label: '🧳' }],
      month: { show_time: true },
    });
    const bars = [...month(card).querySelectorAll<HTMLElement>('.month-bar')];
    for (const [summary, segments] of [
      ['Holiday', 1],
      ['Trip', 2],
    ] as const) {
      const wrappers = bars
        .map((bar) => bar.querySelector('.grid-banner-title')!)
        .filter((title) => text(title).endsWith(summary));
      expect(wrappers).toHaveLength(segments);
      for (const wrapper of wrappers) {
        expect(wrapper.getAttribute('dir')).toBeNull();
        const label = wrapper.parentElement?.querySelector('.month-bar-start-label');
        const title = wrapper.firstElementChild!;
        expect(label?.compareDocumentPosition(wrapper)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(text(label)).toBe('🧳');
        expect(text(title)).toBe(summary);
        expect(title.getAttribute('dir')).toBe('ltr');
      }
    }

    const [line] = linesIn(month(card).querySelectorAll('.month-week')[2], '4');
    expect(text(line.querySelector('.month-line-label'))).toBe('🧳');
    expect(text(line.querySelector('.month-line-time'))).toBe('14:00');
    expect(line.querySelector('.month-line-title')?.getAttribute('dir')).toBe('ltr');
  });

  it('reads the dashboard’s direction once for an event, its title’s and its mark’s alike', () => {
    // Each line and bar builds its event's presentation, which reads the direction for the language
    // mark; the title's direction comes from that reading rather than a second one per title.
    let reads = 0;
    const hass = {
      language: 'he',
      get translationMetadata() {
        reads += 1;
        return { translations: { he: { nativeName: 'עברית', isRTL: true } } };
      },
    } as unknown as Types.Hass;
    const presentation = buildEventPresentation(
      timed('Quarterly report', '2026-11-18', '09:00', '10:00') as Types.CalendarEventData,
      buildConfig({ view: 'month' }),
      'en',
      hass,
    );

    expect(presentation.titleDir).toBe('ltr');
    expect(presentation.contentParts.languageMark).toBe('\u200e');
    expect(reads).toBe(1);
  });

  it('keeps such a title on the dashboard’s side of its line, which is the title’s end', () => {
    // Matched against a title in each state rather than by selector text, so what is pinned is
    // which titles the rule reaches: one the card names a direction for, and never one that reads
    // its own (`dir="auto"`), which would otherwise be pushed to the end of its line.
    const title = (dir?: string) => {
      const span = document.createElement('span');
      span.className = 'month-line-title';
      if (dir) span.setAttribute('dir', dir);
      return span;
    };
    const ending = declarations(cardStyles.cssText)
      .filter(({ property, value }) => property === 'text-align' && value === 'end')
      .flatMap(({ selectors }) => selectors);
    const reaches = (dir?: string) => ending.filter((selector) => title(dir).matches(selector));

    expect(reaches('ltr')).toHaveLength(1);
    expect(reaches('rtl')).toEqual(reaches('ltr'));
    expect(reaches('auto')).toEqual([]);
    expect(reaches()).toEqual([]);
  });
});
