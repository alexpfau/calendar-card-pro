/**
 * Grid goes on to the next day (`time_grid → next_day_at`, backlog item 1029), on a real card.
 *
 * Under every zone with a clock change, since the step is a time on the wall clock: measured from
 * midnight in elapsed minutes it comes an hour early or late on the two days the clocks change,
 * which the unit project, on UTC, can't see. No zone is needed for one failure alone but Azores, whose
 * spring day has no 00:00.
 *
 * What holds beside the step itself: the days after it are the days after midnight, so midnight moves
 * nothing but today's mark; what they show was loaded before it; and no other layout, no page someone
 * turned to and no day someone opened goes along.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pickView } from './helpers/pick-view';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Activation from '../src/rendering/activation';
import { loadPageAnew } from '../src/rendering/idle-return-controller';
import { OVERLAY_TAG } from '../src/rendering/overlay';
import { getLocalDateKey } from '../src/utils/dates';
import * as EventUtils from '../src/utils/events';
import { noteDialog } from '../src/utils/open-dialogs';
import '../src/calendar-card-pro';

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('../src/utils/logger', () => ({
  warn,
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  readonly config: Types.Config;
  hass?: unknown;
  _newEventDate(): Date;
  handleAction(action: Types.ActionConfig): void;
  requestUpdate(): void;
  readonly _nextDay: { readonly _timer?: unknown };
  readonly _idleReturn: { readonly _listens: boolean };
  _columnCount: number;
  readonly _tellsDialogs: boolean;
  readonly _pages: {
    turnPage(by: -1 | 1): void;
    turnHome(): void;
    dayForOneDay(): Date;
    homePageRange(): { start: Date };
  };
  readonly _day: { openDay(day: Date): void; leaveDay(): void };
  readonly updateComplete: Promise<boolean>;
}

type Raw = Record<string, unknown>;

/** Monday, December 14, 2026, and days from it. */
const MONDAY = 14;
const at = (day: number, hours: number, minutes = 0, seconds = 0) =>
  new Date(2026, 11, day, hours, minutes, seconds);
const keys = (first: number, count: number) =>
  Array.from({ length: count }, (_, n) => getLocalDateKey(at(first + n, 12)));

/** Days of 2026 during which the local UTC offset changes. */
const CHANGES = Array.from({ length: 365 }, (_, n) => new Date(2026, 0, 1 + n, 12)).filter(
  (day) =>
    new Date(2026, day.getMonth(), day.getDate()).getTimezoneOffset() !==
    new Date(2026, day.getMonth(), day.getDate() + 1).getTimezoneOffset(),
);

/** One event at noon on every day, answered for the window asked. */
const callApi = vi.fn(async (_method: string, path: string) => {
  const query = new URLSearchParams(path.split('?')[1]);
  const to = new Date(query.get('end')!);
  const events: Types.CalendarEventData[] = [];
  const day = new Date(query.get('start')!);
  for (day.setHours(12, 0, 0, 0); day < to; day.setDate(day.getDate() + 1)) {
    events.push({
      summary: `Day ${getLocalDateKey(day)}`,
      start: { dateTime: day.toISOString() },
      end: { dateTime: new Date(day.getTime() + 3_600_000).toISOString() },
    });
  }
  return events;
});

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
}

const config = (time_grid: Raw, rest: Raw = {}): Raw => ({
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  view: 'time_grid',
  days_to_show: 2,
  toolbar: { show: true, view_switcher: true },
  views: ['time_grid'],
  refresh_interval: 6000,
  time_grid,
  ...rest,
});

async function mount(time_grid: Raw, rest: Raw = {}): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(config(time_grid, rest));
  card.hass = {
    states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} } },
    locale: { language: 'en', time_format: '24', first_weekday: 'monday' },
    connection: { subscribeMessage: () => Promise.reject({ code: 'unknown_command' }) },
    callApi,
    localize: (key: string) => key,
  };
  document.body.appendChild(card);
  await settle(card);
  return card;
}

/** Runs the clock to a moment, through its last minutes alone: a now line draws every minute of it. */
async function runTo(card: CardUnderTest, moment: Date): Promise<void> {
  const last = moment.getTime() - 3 * 60_000;
  if (Date.now() < last) {
    vi.setSystemTime(last);
    card.requestUpdate();
    await settle(card);
  }
  await vi.advanceTimersByTimeAsync(moment.getTime() - Date.now());
  await settle(card);
}

const headers = (card: CardUnderTest) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>('.grid-day-header'),
];
/** The days Grid draws. */
const days = (card: CardUnderTest) =>
  headers(card).map((header) =>
    getLocalDateKey(new Date((Activation.daySlotOn(header) as { timestamp: number }).timestamp)),
  );
/** The day marked as today, where it is on screen. */
const marked = (card: CardUnderTest) =>
  days(card).filter((_, n) => headers(card)[n].classList.contains('today'));
/** The events drawn, by the day in their titles. */
const events = (card: CardUnderTest) =>
  [...new Set((card.shadowRoot!.textContent ?? '').match(/Day \d{4}-\d{2}-\d{2}/g) ?? [])].map(
    (title) => title.slice(4),
  );

const HOURS_END = { next_day_at: 'end_time' };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(at(MONDAY, 21, 58));
  vi.stubGlobal('localStorage', memoryStorage());
  EventUtils.clearPageStore();
  loadPageAnew();
  callApi.mockClear();
  warn.mockClear();
  document.body.innerHTML = '';
  // happy-dom's own never end, and a card on the move is somebody's.
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({
    playState: 'finished',
    finished: Promise.resolve(),
    cancel: () => {},
  } as unknown as Animation);
});

afterEach(() => {
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Grid, as its hours end', () => {
  // These tests only mean something if the runner is not on UTC.
  it('runs under a zone whose clocks change', () => {
    expect(at(1, 12).getTimezoneOffset()).not.toBe(new Date(2026, 5, 1, 12).getTimezoneOffset());
    expect(CHANGES).toHaveLength(2);
  });

  it('starts with the next day, loaded before, and leaves midnight nothing but the mark', async () => {
    const card = await mount(HOURS_END);
    expect(days(card)).toEqual(keys(MONDAY, 2));
    const asked = callApi.mock.calls.length;

    await runTo(card, at(MONDAY, 21, 59));
    expect(days(card)).toEqual(keys(MONDAY, 2));
    await runTo(card, at(MONDAY, 22));
    expect(days(card)).toEqual(keys(MONDAY + 1, 2));
    expect(events(card)).toEqual(keys(MONDAY + 1, 2));
    expect(marked(card)).toEqual([]);
    expect(callApi).toHaveBeenCalledTimes(asked);

    await runTo(card, at(MONDAY, 23, 59));
    await runTo(card, at(MONDAY + 1, 0, 1));
    expect(days(card)).toEqual(keys(MONDAY + 1, 2));
    expect(events(card)).toEqual(keys(MONDAY + 1, 2));
    expect(marked(card)).toEqual(keys(MONDAY + 1, 1));

    // And again the evening after.
    await runTo(card, at(MONDAY + 1, 22));
    expect(days(card)).toEqual(keys(MONDAY + 2, 2));
    expect(events(card)).toEqual(keys(MONDAY + 2, 2));
  });

  it('does nothing of it without the option, and loads what it did', async () => {
    const card = await mount({});
    await runTo(card, at(MONDAY, 22, 30));
    expect(days(card)).toEqual(keys(MONDAY, 2));
    const query = new URLSearchParams(String(callApi.mock.calls[0][1]).split('?')[1]);
    expect(query.get('end')).toBe(at(MONDAY + 2, 0).toISOString());
  });

  it('shows it at once where the card is made or the page wakes later', async () => {
    vi.setSystemTime(at(MONDAY, 22, 30));
    expect(days(await mount(HOURS_END))).toEqual(keys(MONDAY + 1, 2));

    vi.setSystemTime(at(MONDAY, 20));
    document.body.innerHTML = '';
    const card = await mount(HOURS_END);
    vi.setSystemTime(at(MONDAY, 22, 40));
    document.dispatchEvent(new Event('visibilitychange'));
    // Two draws, and no moment for a paint between them.
    await card.updateComplete;
    await card.updateComplete;
    expect(days(card)).toEqual(keys(MONDAY + 1, 2));
  });

  it('holds no timer once it left the page', async () => {
    const card = await mount(HOURS_END);
    expect(card._nextDay._timer).toBeDefined();
    card.remove();
    await settle(card);
    expect(card._nextDay._timer).toBeUndefined();
  });
});

describe('the time of it', () => {
  it.each([
    ['a time before the last hour', { next_day_at: '18:30' }, at(MONDAY, 18, 30)],
    ['a time after it', { next_day_at: '23:15' }, at(MONDAY, 23, 15)],
    ['hours of its own', { ...HOURS_END, end_time: '20:15' }, at(MONDAY, 20, 15)],
    ['hours that can’t be read', { ...HOURS_END, end_time: '9pm' }, at(MONDAY, 22)],
    ['a mode’s own', { mode: 'day', day: HOURS_END, next_day_at: '18:00' }, at(MONDAY, 22)],
  ])('is %s', async (_name, time_grid, moment) => {
    vi.setSystemTime(moment.getTime() - 60_000);
    const card = await mount(time_grid);
    const count = days(card).length;
    expect(days(card)).toEqual(keys(MONDAY, count));
    await runTo(card, moment);
    expect(days(card)).toEqual(keys(MONDAY + 1, count));
    expect(warn.mock.calls.filter(([line]) => String(line).includes('next_day_at'))).toEqual([]);
  });

  it.each([
    ['midnight', { next_day_at: 'midnight' }, false],
    ['24:00', { next_day_at: '24:00' }, false],
    ['hours until 24:00', { ...HOURS_END, end_time: '24:00' }, false],
    ['a time at the first hour', { next_day_at: '07:00' }, true],
    ['a time without quotes', { next_day_at: 1260 }, true],
    ['no time', { next_day_at: 'evening' }, true],
  ])('is midnight for %s', async (_name, time_grid, says) => {
    const card = await mount(time_grid as Raw);
    await runTo(card, at(MONDAY, 23, 59));
    expect(days(card)).toEqual(keys(MONDAY, 2));
    await runTo(card, at(MONDAY + 1, 0, 2));
    expect(days(card)).toEqual(keys(MONDAY + 1, 2));
    expect(warn.mock.calls.some(([line]) => String(line).includes('next_day_at'))).toBe(says);
  });

  // Whatever the clocks do that night: the first moment they show the time, as long after the change as
  // the time is into the hour they skip, and no way back where they show it twice.
  it.each(
    CHANGES.flatMap((day) =>
      ['00:30', '01:30', '02:30', '03:30', '22:00'].map(
        (time) => [getLocalDateKey(day), time, day] as const,
      ),
    ),
  )('on %s is %s by the clock', async (_day, time, change) => {
    const [hours, minutes] = time.split(':').map(Number);
    const midnight = new Date(2026, change.getMonth(), change.getDate());
    const clock = (moment: Date) => moment.getHours() * 60 + moment.getMinutes();
    let moment = midnight;
    while (clock(moment) < hours * 60 + minutes) moment = new Date(moment.getTime() + 60_000);
    const skipped = clock(moment) - (hours * 60 + minutes);
    if (skipped > 0) moment = new Date(moment.getTime() + (60 - skipped) * 60_000);

    vi.setSystemTime(midnight.getTime() - 60_000);
    const card = await mount({ start_time: '00:00', end_time: '24:00', next_day_at: time });
    const day = (n: number) =>
      getLocalDateKey(new Date(2026, change.getMonth(), change.getDate() + n, 12));
    await runTo(card, new Date(moment.getTime() - 60_000));
    expect(days(card)).toEqual([day(0), day(1)]);
    await runTo(card, moment);
    expect(days(card)).toEqual([day(1), day(2)]);
    await runTo(card, new Date(moment.getTime() + 75 * 60_000));
    expect(days(card)).toEqual([day(1), day(2)]);
  });
});

describe('the days it goes on from', () => {
  it.each([
    ['one day', { days_to_show: 1 }, MONDAY, keys(MONDAY, 1), keys(MONDAY + 1, 1)],
    ['a week from today', { days_to_show: 7 }, MONDAY, keys(MONDAY, 7), keys(MONDAY + 1, 7)],
    ['tomorrow', { start_date: 'today+1' }, MONDAY, keys(MONDAY + 1, 2), keys(MONDAY + 2, 2)],
    ['a fixed date', { start_date: '2026-12-14' }, MONDAY, keys(MONDAY, 2), keys(MONDAY, 2)],
    [
      'the start of the week',
      { start_date: 'start_of_week', days_to_show: 7 },
      MONDAY,
      keys(MONDAY, 7),
      keys(MONDAY, 7),
    ],
    [
      'the start of the week, on its last day',
      { start_date: 'start_of_week', days_to_show: 7 },
      MONDAY + 6,
      keys(MONDAY, 7),
      keys(MONDAY + 7, 7),
    ],
    [
      'a working week, whose window holds until Monday',
      { start_date: 'start_of_week', days_to_show: 5 },
      MONDAY + 4,
      keys(MONDAY, 5),
      keys(MONDAY, 5),
    ],
    [
      'the page URL without a date',
      { start_date: 'url' },
      MONDAY,
      keys(MONDAY, 2),
      keys(MONDAY + 1, 2),
    ],
  ])('are those of %s', async (_name, rest, day, before, after) => {
    vi.setSystemTime(at(day, 21, 58));
    const card = await mount(HOURS_END, rest);
    expect(days(card)).toEqual(before);
    const asked = callApi.mock.calls.length;
    await runTo(card, at(day, 22));
    expect(days(card)).toEqual(after);
    expect(events(card)).toEqual(after);
    expect(callApi).toHaveBeenCalledTimes(asked);
    await runTo(card, at(day, 23, 59));
    await runTo(card, at(day + 1, 0, 1));
    expect(days(card)).toEqual(after);
    expect(events(card)).toEqual(after);
  });

  // A card too narrow for its days draws those from today on, whose home the toolbar names; without one,
  // they are cut from the days on hand.
  it.each([
    ['with the date navigation', { show: true }, 'today'],
    ['without it', { show: false }, 'today'],
    ['with a week', { show: true }, 'start_of_week'],
    ['with a week, without it', { show: false }, 'start_of_week'],
    ['with a working week', { show: true }, 'start_of_week', 5],
  ] as const)(
    'are the ones from tomorrow on where some don’t fit, %s',
    async (_name, toolbar, start_date, days_to_show: number = 7) => {
      const card = await mount(HOURS_END, { toolbar, start_date, days_to_show });
      card._columnCount = 1;
      card.requestUpdate();
      await settle(card);
      expect(days(card)).toEqual(keys(MONDAY, 1));
      await runTo(card, at(MONDAY, 22));
      expect(days(card)).toEqual(keys(MONDAY + 1, 1));
      expect(card._pages.dayForOneDay()).toEqual(at(MONDAY + 1, 0));
    },
  );

  it('are only those there are events for, until a later load has the rest', async () => {
    vi.setSystemTime(at(MONDAY, 22, 30));
    const card = await mount({});
    expect(days(card)).toEqual(keys(MONDAY, 2));
    let answer = () => {};
    callApi.mockImplementationOnce(async (method, path) => {
      await new Promise<void>((resolve) => (answer = resolve));
      return callApi(method, path);
    });
    card.setConfig(config(HOURS_END));
    await settle(card);
    expect(days(card)).toEqual(keys(MONDAY + 1, 1));
    answer();
    await settle(card);
    expect(days(card)).toEqual(keys(MONDAY + 1, 2));
  });

  it('are kept under one name, though a week reaches further on its last day', async () => {
    const card = await mount(HOURS_END, { start_date: 'start_of_week', days_to_show: 7 });
    const [saturday, sunday] = [5, 6].map((n) =>
      ViewConfig.loadConfig(card.config, 1, true, at(MONDAY + n, 12)),
    );
    expect([saturday.days_to_show, sunday.days_to_show]).toEqual([7, 14]);
    expect(ViewConfig.loadIdentity(sunday)).toEqual(ViewConfig.loadIdentity(saturday));
  });

  it('are those the page URL names, which stay', async () => {
    window.history.replaceState(null, '', '/?date=2026-12-14');
    const card = await mount(HOURS_END, { start_date: 'url' });
    await runTo(card, at(MONDAY, 22, 30));
    expect(days(card)).toEqual(keys(MONDAY, 2));
  });
});

describe('what stays on today', () => {
  it('leads the arrows and home where they lead after midnight', async () => {
    const card = await mount(HOURS_END);
    const walk = async () => {
      const seen: string[][] = [];
      for (const step of [() => card._pages.turnPage(-1), () => card._pages.turnHome()]) {
        step();
        await settle(card);
        seen.push(days(card));
      }
      card._pages.turnPage(1);
      await settle(card);
      seen.push(days(card));
      card._pages.turnHome();
      await settle(card);
      return seen;
    };
    await runTo(card, at(MONDAY, 22, 30));
    const evening = await walk();
    expect(evening).toEqual([keys(MONDAY - 1, 2), keys(MONDAY + 1, 2), keys(MONDAY + 3, 2)]);
    await runTo(card, at(MONDAY + 1, 0, 10));
    expect(await walk()).toEqual(evening);
  });

  it('leaves a page someone turned to where it is', async () => {
    const card = await mount(HOURS_END);
    card._pages.turnPage(-1);
    await settle(card);
    await runTo(card, at(MONDAY, 22, 30));
    expect(days(card)).toEqual(keys(MONDAY - 2, 2));
  });

  // The way back brings the day last shown into view, so a day the new days leave out turns the page to
  // it, as it does after midnight.
  it.each([
    ['at 22:00', HOURS_END, at(MONDAY, 21, 58)],
    ['at midnight without the option', {}, at(MONDAY, 23, 58)],
  ])(
    'leaves an opened day, and leads back to the days that hold it, %s',
    async (_n, grid, before) => {
      for (const [opened, back] of [
        [MONDAY, MONDAY - 1],
        [MONDAY + 1, MONDAY + 1],
      ]) {
        vi.setSystemTime(before);
        document.body.innerHTML = '';
        const card = await mount(grid);
        card._day.openDay(at(opened, 0));
        await settle(card);
        await runTo(card, new Date(before.getTime() + 3 * 60_000));
        expect(card.shadowRoot!.textContent).toContain(`December ${opened}`);
        card._day.leaveDay();
        await settle(card);
        expect(days(card)).toEqual(keys(back, 2));
      }
    },
  );

  it('leaves the other layouts, and has gone on again back in Grid', async () => {
    vi.setSystemTime(at(MONDAY, 10));
    const card = await mount(
      { next_day_at: '11:00' },
      { views: ['agenda', 'time_grid', 'month'], agenda: { card_height: 'auto' } },
    );
    await runTo(card, at(MONDAY, 11, 30));
    expect(days(card)).toEqual(keys(MONDAY + 1, 2));
    await pickView(card, 'list');
    await settle(card);
    expect(card._pages.homePageRange().start).toEqual(at(MONDAY, 0));
    expect(events(card)).toEqual(keys(MONDAY, 2));
    await pickView(card, 'month');
    await settle(card);
    expect(events(card)).toContain(keys(MONDAY, 1)[0]);
    await pickView(card, 'grid');
    await settle(card);
    expect(days(card)).toEqual(keys(MONDAY + 1, 2));
  });

  it('offers a new event tomorrow at 9:00', async () => {
    const card = await mount(HOURS_END);
    await runTo(card, at(MONDAY, 22, 30));
    expect(card._newEventDate()).toEqual(at(MONDAY + 1, 9));
  });
});

/** Somebody at the card at the moment of the step, which waits for them. */
describe('Grid in use as its hours end', () => {
  const press = (target: EventTarget, type = 'pointerdown') =>
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, composed: true, pointerType: 'mouse' }),
    );
  const today = keys(MONDAY, 2);
  const tomorrow = keys(MONDAY + 1, 2);

  it('waits until nobody has touched it for a minute', async () => {
    const card = await mount(HOURS_END);
    await runTo(card, at(MONDAY, 21, 59, 30));
    press(card);
    press(card, 'pointerup');
    await runTo(card, at(MONDAY, 22));
    expect(days(card)).toEqual(today);
    await vi.advanceTimersByTimeAsync(10_000);
    press(card);
    press(card, 'pointerup');
    await vi.advanceTimersByTimeAsync(59_000);
    await settle(card);
    expect(days(card)).toEqual(today);
    await vi.advanceTimersByTimeAsync(1_000);
    await settle(card);
    expect(days(card)).toEqual(tomorrow);
    // And once it has, no press takes it back.
    press(card);
    await settle(card);
    expect(days(card)).toEqual(tomorrow);
  });

  it('waits while a press holds, and leaves home and the arrows on today', async () => {
    const card = await mount(HOURS_END);
    await runTo(card, at(MONDAY, 21, 59));
    press(card);
    await runTo(card, at(MONDAY, 22, 10));
    expect(days(card)).toEqual(today);
    expect(card._pages.homePageRange().start).toEqual(at(MONDAY, 0));
    press(card, 'pointerup');
    await vi.advanceTimersByTimeAsync(60_000);
    await settle(card);
    expect(days(card)).toEqual(tomorrow);
  });

  it('waits under an open window, at most until midnight', async () => {
    const card = await mount(HOURS_END);
    let open = true;
    const element = document.createElement('div');
    document.body.append(element);
    const forget = noteDialog({
      element,
      opener: card,
      isOpen: () => open,
      close: () => false,
      holdsInput: () => false,
    });
    await runTo(card, at(MONDAY, 22, 30));
    expect(days(card)).toEqual(today);
    open = false;
    await vi.advanceTimersByTimeAsync(60_000);
    await settle(card);
    expect(days(card)).toEqual(tomorrow);

    open = true;
    await runTo(card, at(MONDAY + 1, 12));
    await runTo(card, at(MONDAY + 1, 23, 59));
    expect(days(card)).toEqual(tomorrow);
    await runTo(card, at(MONDAY + 2, 0, 1));
    expect(days(card)).toEqual(keys(MONDAY + 2, 2));
    forget();
  });

  it('waits for nobody who is at another card, or presses another part of the page', async () => {
    const card = await mount(HOURS_END);
    const beside = document.createElement('button');
    document.body.append(beside);
    await runTo(card, at(MONDAY, 21, 59, 50));
    press(beside);
    await runTo(card, at(MONDAY, 22));
    expect(days(card)).toEqual(tomorrow);
  });

  it('has gone on where another layout was on screen, whoever pressed for Grid', async () => {
    const card = await mount(HOURS_END, { views: ['agenda', 'time_grid'] });
    await pickView(card, 'list');
    await runTo(card, at(MONDAY, 22, 5));
    press(card);
    await pickView(card, 'grid');
    await settle(card);
    expect(days(card)).toEqual(tomorrow);
  });

  it('shows its author at once what he set', async () => {
    vi.setSystemTime(at(MONDAY, 21, 30));
    const card = await mount(HOURS_END, {});
    (card as unknown as { preview: boolean }).preview = true;
    await settle(card);
    press(card);
    card.setConfig(config({ next_day_at: '21:00' }));
    await settle(card);
    expect(days(card)).toEqual(tomorrow);
  });

  it('waits in a mode a viewer picked, which alone goes on', async () => {
    const card = await mount({ day: HOURS_END });
    card.shadowRoot!.querySelector<HTMLElement>('.mode-menu [data-mode="day"]')!.click();
    await settle(card);
    expect(days(card)).toEqual(keys(MONDAY, 1));
    await runTo(card, at(MONDAY, 21, 59, 30));
    press(card);
    press(card, 'pointerup');
    await runTo(card, at(MONDAY, 22));
    expect(days(card)).toEqual(keys(MONDAY, 1));
    await vi.advanceTimersByTimeAsync(30_000);
    await settle(card);
    expect(days(card)).toEqual(keys(MONDAY + 1, 1));
  });

  describe('at full size', () => {
    const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

    beforeEach(() => {
      // As in `overlay.test.ts`: happy-dom's throws while focus is in another shadow tree, where a
      // browser answers null, and nothing is measured here.
      Object.defineProperty(ShadowRoot.prototype, 'activeElement', {
        ...activeElement,
        get(this: ShadowRoot) {
          try {
            return activeElement.get!.call(this);
          } catch {
            return null;
          }
        },
      });
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe(): void {}
          unobserve(): void {}
          disconnect(): void {}
        },
      );
    });

    afterEach(() => Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement));

    /** The card in the window the dashboard's card opens, with that window. */
    async function openFull(time_grid: Raw, overlay: Raw = {}): Promise<CardUnderTest> {
      const card = await mount(time_grid, {
        toolbar: { show: true, view_switcher: true, overlay: true },
        overlay: { view: 'time_grid', days_to_show: 2, ...overlay },
        tap_action: { action: 'overlay' },
      });
      const dialog = document.createElement(OVERLAY_TAG) as HTMLElement & {
        hass?: unknown;
        showDialog(params: unknown): void;
        readonly updateComplete: Promise<unknown>;
      };
      const shows = (event: Event) => {
        dialog.hass = card.hass;
        dialog.showDialog((event as CustomEvent<{ dialogParams: unknown }>).detail.dialogParams);
        document.body.append(dialog);
      };
      window.addEventListener('show-dialog', shows, { once: true });
      card.handleAction(card.config.tap_action);
      await settle(card);
      await dialog.updateComplete;
      const full = dialog.shadowRoot!.querySelector<CardUnderTest>('.frame > *')!;
      await settle(full);
      return full;
    }

    it.each<[string, Raw, Raw]>([
      ['the card’s own line', HOURS_END, {}],
      ['a line for full size alone', {}, { time_grid: HOURS_END }],
    ])('waits while a press holds, by %s', async (_, time_grid, overlay) => {
      const full = await openFull(time_grid, overlay);
      expect(days(full)).toEqual(today);
      await runTo(full, at(MONDAY, 21, 59, 53));
      const [column] = headers(full);
      press(column);
      await runTo(full, at(MONDAY, 22, 5));
      expect(days(full)).toEqual(today);
      press(column, 'pointerup');
      await vi.advanceTimersByTimeAsync(59_000);
      await settle(full);
      expect(days(full)).toEqual(today);
      await vi.advanceTimersByTimeAsync(1_000);
      await settle(full);
      expect(days(full)).toEqual(tomorrow);
    });

    it.each([
      ['turn of the wheel', () => new Event('wheel', { bubbles: true, composed: true })],
      ['key', () => new KeyboardEvent('keydown', { key: 'Shift', bubbles: true, composed: true })],
    ])('waits a minute after a %s, and from being opened', async (_, input) => {
      vi.setSystemTime(at(MONDAY, 21, 59, 20));
      const full = await openFull(HOURS_END);
      await runTo(full, at(MONDAY, 22));
      expect(days(full)).toEqual(today);
      headers(full)[0].dispatchEvent(input());
      await vi.advanceTimersByTimeAsync(59_000);
      await settle(full);
      expect(days(full)).toEqual(today);
      await vi.advanceTimersByTimeAsync(1_000);
      await settle(full);
      expect(days(full)).toEqual(tomorrow);
    });

    it('waits a minute from being opened again, however long ago it was closed', async () => {
      const first = await openFull(HOURS_END);
      (first.getRootNode() as ShadowRoot).host.remove();
      await runTo(first, at(MONDAY, 21, 59, 50));
      const full = await openFull(HOURS_END);
      await runTo(full, at(MONDAY, 22, 0, 45));
      expect(days(full)).toEqual(today);
      await runTo(full, at(MONDAY, 22, 1));
      expect(days(full)).toEqual(tomorrow);
    });

    it('leaves a page somebody turned to, whatever the card returns to by itself', async () => {
      const full = await openFull(HOURS_END, {
        idle_return: { minutes: 1, to: ['today'], devices: 'all' },
      });
      full._pages.turnPage(1);
      await settle(full);
      const turned = days(full);
      await runTo(full, at(MONDAY, 22, 30));
      expect(days(full)).toEqual(turned);
      full._pages.turnHome();
      await settle(full);
      expect(days(full)).toEqual(tomorrow);
    });

    it('listens for nothing without the option', async () => {
      const heard = async (time_grid: Raw) => (await openFull(time_grid))._idleReturn._listens;
      expect(await heard({})).toBe(false);
      expect(await heard(HOURS_END)).toBe(true);
    });
  });

  describe('in the mode menu', () => {
    const row = (card: CardUnderTest) =>
      card.shadowRoot!.querySelector<HTMLElement>('.mode-menu [data-mode="day"]')!;
    const TODAY = { name: 'Today', first: MONDAY };
    const TOMORROW = { name: '15 Tue', first: MONDAY + 1 };

    it.each<[string, Raw, typeof TODAY]>([
      ['Day ends first', { day: HOURS_END }, TOMORROW],
      ['Day stays until midnight', { ...HOURS_END, day: { next_day_at: 'midnight' } }, TODAY],
      ['Day ends later', { next_day_at: '21:00', day: { next_day_at: '23:00' } }, TODAY],
      ['Day’s hours end earlier', { ...HOURS_END, day: { end_time: '20:00' } }, TOMORROW],
      ['both have ended', HOURS_END, TOMORROW],
      ['neither ends', {}, TODAY],
    ])('names the day a press on Day opens where %s', async (_, time_grid, { name, first }) => {
      vi.setSystemTime(at(MONDAY, 22, 30));
      const card = await mount(time_grid);
      expect(row(card).textContent).toContain(`Day · ${name}`);
      const shown = days(card);
      card.requestUpdate();
      await settle(card);
      // Naming it moves nothing on screen.
      expect(days(card)).toEqual(shown);
      row(card).click();
      await settle(card);
      expect(days(card)).toEqual(keys(first, 1));
    });

    it.each<[string, Raw, typeof TODAY]>([
      ['Day ends first', { day: HOURS_END }, { name: '21 Mon', first: MONDAY + 7 }],
      [
        'Day stays until midnight',
        { ...HOURS_END, day: { next_day_at: 'midnight' } },
        // Monday to Friday, whose last day it is until then.
        { name: '18 Fri', first: MONDAY + 4 },
      ],
    ])('names it on a week’s last evening too, where %s', async (_, time_grid, { name, first }) => {
      vi.setSystemTime(at(MONDAY + 6, 22, 30));
      const card = await mount(time_grid, {
        start_date: 'start_of_week',
        days_to_show: 5,
        toolbar: { show: true, view_switcher: true, navigation: true },
      });
      expect(row(card).textContent).toContain(`Day · ${name}`);
      row(card).click();
      await settle(card);
      expect(days(card)).toEqual(keys(first, 1));
    });

    it('names tomorrow for a Day last seen before its hours ended, and the day turned to', async () => {
      const card = await mount({ day: HOURS_END });
      row(card).click();
      await settle(card);
      card.shadowRoot!.querySelector<HTMLElement>('.mode-menu [data-mode="days"]')!.click();
      await settle(card);
      await runTo(card, at(MONDAY, 22, 30));
      press(card);
      press(card, 'pointerup');
      card.requestUpdate();
      await settle(card);
      expect(row(card).textContent).toContain('Day · 15 Tue');
      card._pages.turnPage(1);
      await settle(card);
      expect(row(card).textContent).toContain('Day · 16 Wed');
      card._pages.turnHome();
      await settle(card);
      row(card).click();
      await settle(card);
      expect(days(card)).toEqual(keys(MONDAY + 1, 1));
    });

    it('names it anew as the menu opens, where nothing has drawn the card since', async () => {
      const card = await mount({ show_now_line: false, day: HOURS_END });
      const button = card.shadowRoot!.querySelector<HTMLElement>('.mode-button')!;
      const draws = vi.spyOn(card, 'requestUpdate');
      button.click();
      expect(draws).not.toHaveBeenCalled();
      card.shadowRoot!.querySelector<HTMLDialogElement>('.mode-menu')!.close();
      await vi.advanceTimersByTimeAsync(32 * 60_000);
      expect(row(card).textContent).toContain('Day · Today');
      button.click();
      await settle(card);
      expect(row(card).textContent).toContain('Day · 15 Tue');
      row(card).click();
      await settle(card);
      expect(days(card)).toEqual(keys(MONDAY + 1, 1));
    });

    it('names today while a step both share waits for somebody', async () => {
      const card = await mount(HOURS_END);
      await runTo(card, at(MONDAY, 21, 59, 50));
      press(card);
      await runTo(card, at(MONDAY, 22, 1));
      expect(row(card).textContent).toContain('Day · Today');
      row(card).click();
      await settle(card);
      expect(days(card)).toEqual(keys(MONDAY, 1));
    });
  });

  it('listens for a touch, and has its windows tell it of themselves, only with the option', async () => {
    const listen = vi.spyOn(window, 'addEventListener');
    const heard = () => listen.mock.calls.some(([type]) => type === 'touchstart');
    expect((await mount({}))._tellsDialogs).toBe(false);
    expect(heard()).toBe(false);
    expect((await mount(HOURS_END))._tellsDialogs).toBe(true);
    expect(heard()).toBe(true);
  });
});
