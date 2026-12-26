/**
 * A small month whose list beside it runs on without an end (backlog item 776): the months on either
 * side are loaded as a reader comes near them, the weeks follow the day being read, and the page of the
 * card goes along at rest.
 *
 * happy-dom lays nothing out, so the boxes are given here: a day of the list is 100 px, a week 100 px.
 *
 * Wednesday, November 18, 2026, 10:00 UTC; Mondays first. Names are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CHORES } from './helpers/dock-month';
import { headingDatePicker } from './helpers/heading-date-picker';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import { weeksLack } from '../src/rendering/month';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  updateEvents(force?: boolean): Promise<void>;
  refreshEvents(afterWrite?: number): Promise<void>;
  requestUpdate(): void;
  updateComplete: Promise<boolean>;
  readonly _pages: { readonly pageShown: string | null; goToPage(page: null): void };
  _cardSize(view: string): Record<string, string>;
  readonly _month: {
    monthToStart(afresh?: boolean): void;
    dayRead(): { readonly day: Date; readonly item: Element | null } | null;
    bringItem(item: Element): void;
  };
}

const DAY = 86_400_000;
let widths: Array<(width: number) => void> = [];
/** What Home Assistant was asked for: the first day of each request, in order. */
let asked: string[] = [];
/** What every answer waits for. */
let gate: Promise<void> | null = null;
/** What is on in Ben's calendar. */
let ben: unknown[] = [];
/** Whether Home Assistant answers a request at all. */
let answers = true;
/** The Home Assistant a card is given, where a test has one of its own. */
let given: Types.Hass | undefined;
/** How tall a day of the list is, by its date. */
let dayPx: (day: string) => number = () => 100;
let title = 'Swim';
/** Whether the card is hidden, as on a tab turned away from, where nothing has a height. */
let hidden = false;
/** How tall the weeks' box is, and how far down its week a day's marks end. */
let trackPx = 600;
let marksPx = 46;
/** How far over the box's foot the way back begins. */
let backPx = 33;
/** How tall that box over a list still is while it grows or folds. */
let growsPx: number | null = null;
/** How tall the events area is. */
let areaPx = 660;
/** Where each day of the list begins, as last laid out, and what by. */
let laid: {
  box: Element;
  px: typeof dayPx;
  by: readonly unknown[];
  tops: Map<string, number>;
} | null = null;
/** Answers a calendar's subscriptions, by the first day each asks for; refused while undefined. */
let pushes: Map<string, (events: unknown[]) => void> | undefined;

const eventsFrom = (start: number, end: number) =>
  Array.from({ length: Math.round((end - start) / DAY) }, (_day, index) => {
    const day = new Date(start + index * DAY).toISOString().slice(0, 10);
    return {
      summary: `${title} ${day}`,
      start: { dateTime: `${day}T12:00:00Z` },
      end: { dateTime: `${day}T13:00:00Z` },
    };
  });

const hass = (): Types.Hass =>
  ({
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { friendly_name: 'Anna' },
      },
      'calendar.ben': {
        entity_id: 'calendar.ben',
        state: 'off',
        attributes: { friendly_name: 'Ben' },
      },
    },
    language: 'en',
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: {},
    themes: { darkMode: false },
    connection: {
      subscribeMessage: (
        heard: (message: unknown) => void,
        message: { type: string; start?: string; end?: string },
      ) => {
        if (!pushes || message.type !== 'calendar/event/subscribe') {
          return Promise.reject({ code: 'unknown_command' });
        }
        const [start, end] = [message.start!, message.end!].map(Date.parse);
        // Pushed as Home Assistant does, whose events are flat.
        const push = (events: unknown[]) =>
          heard({
            events: (events as Array<{ start: { dateTime: string } }>).map((event) => ({
              ...event,
              start: event.start.dateTime,
              end: (event as unknown as { end: { dateTime: string } }).end.dateTime,
            })),
          });
        pushes.set(new Date(start).toISOString().slice(0, 10), push);
        void Promise.resolve().then(() => push(eventsFrom(start, end)));
        const key = new Date(start).toISOString().slice(0, 10);
        return Promise.resolve(() => pushes?.delete(key));
      },
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    localize: (key: string) => key,
    callApi: async (_method: string, path: string) => {
      if (path.includes('calendar.ben')) return ben;
      const params = new URL(path, 'http://ha').searchParams;
      const [start, end] = ['start', 'end'].map((each) => Date.parse(params.get(each)!));
      asked.push(new Date(start).toISOString().slice(0, 10));
      await gate;
      if (!answers) throw new Error('unreachable');
      return eventsFrom(start, end);
    },
  }) as unknown as Types.Hass;

const HEIGHTS: Array<[selector: string, px: number]> = [
  ['ha-card', 800],
  ['.month-weekdays', 26],
  ['.month-container', 626],
  ['.month-days', 600],
  ['.month-day-list-heading', 40],
  ['[data-length]', 800],
];
/** Weeks over a list are 100 px tall, and their box as tall as those it shows. */
const overPx = (track: HTMLElement) =>
  100 *
  Number(track.parentElement!.style.getPropertyValue('--calendar-card-month-shown').trim() || '6');
const heightOf = (element: HTMLElement): number =>
  hidden
    ? 0
    : element.matches('.content-container')
      ? areaPx
      : element.matches('.month-under .month-track')
        ? (growsPx ?? overPx(element))
        : element.matches('.month-under .month-track-weeks')
          ? 100 * element.childElementCount
          : element.matches('.month-days-day')
            ? dayPx(element.dataset.day!)
            : element.matches('.month-track')
              ? trackPx
              : element.matches('.month-week')
                ? Math.floor(trackPx / 6)
                : (HEIGHTS.find(([selector]) => element.matches(selector))?.[1] ?? 0);

const GIVEN = ['offsetHeight', 'offsetWidth', 'offsetTop', 'clientHeight', 'scrollHeight'] as const;
const originals = GIVEN.map(
  (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(heard: (entries: unknown[]) => void) {
        widths.push((width) => heard([{ contentRect: { width } }]));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  EventUtils.clearPageStore();
  widths = [];
  asked = [];
  gate = null;
  answers = true;
  ben = [];
  given = undefined;
  pushes = undefined;
  dayPx = () => 100;
  hidden = false;
  trackPx = 600;
  growsPx = null;
  marksPx = 46;
  backPx = 33;
  areaPx = 660;
  title = 'Swim';
  const define = (name: string, get: (this: HTMLElement) => number) =>
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  define('offsetHeight', function () {
    return heightOf(this);
  });
  define('clientHeight', function () {
    return heightOf(this);
  });
  define('offsetWidth', function () {
    return heightOf(this) > 0 ? 300 : 0;
  });
  define('offsetTop', function () {
    if (this.matches('.month-track-weeks')) {
      return 100 * Number(this.style.getPropertyValue('--calendar-card-month-from')) - 1;
    }
    if (!this.matches('.month-days-day')) return 0;
    const box = this.closest<HTMLElement>('.month-days')!;
    const days = box.firstElementChild!.children;
    const lead = box.style.getPropertyValue('--calendar-card-month-days-lead');
    const ends = [days[0], days[days.length - 1]].map(
      (month) => (month.firstElementChild as HTMLElement).dataset.day,
    );
    const by = [lead, ...ends, hidden];
    if (laid?.box !== box || laid.px !== dayPx || !by.every((each, at) => each === laid!.by[at])) {
      laid = { box, px: dayPx, by, tops: new Map() };
      let top = parseFloat(lead) || 0;
      for (const day of box.querySelectorAll<HTMLElement>('.month-days-day')) {
        laid.tops.set(day.dataset.day!, top);
        top += hidden ? 0 : dayPx(day.dataset.day!);
      }
    }
    return laid.tops.get(this.dataset.day!) ?? 0;
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.matches('.month-narrow-marks')) return { top: 40, bottom: marksPx } as DOMRect;
    if (this.matches('.month-return')) return { top: trackPx - backPx, height: 32 } as DOMRect;
    const height = heightOf(this as HTMLElement);
    return { top: 0, bottom: height, height, width: height > 0 ? 300 : 0, left: 0 } as DOMRect;
  });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  for (const [name, original] of originals) {
    if (original) Object.defineProperty(HTMLElement.prototype, name, original);
    else Reflect.deleteProperty(HTMLElement.prototype, name);
  }
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const settle = async (card: CardUnderTest, after = 0) => {
  await vi.advanceTimersByTimeAsync(after);
  for (let turn = 0; turn < 4; turn += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
};
/** Long enough for a scroll to rest and the page to go along. */
const REST = 450;

const CONFIG = {
  config_version: 8,
  view: 'month',
  first_day_of_week: 'monday',
  toolbar: { show: true },
  profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
};

async function mount(
  month: Record<string, unknown> = {},
  width = 900,
  rest: Record<string, unknown> = {},
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({ ...CONFIG, month: { mode: 'day_list', ...month }, ...rest });
  card.hass = given ?? hass();
  document.body.appendChild(card);
  await settle(card);
  for (const heard of widths) heard(width);
  await settle(card);
  return card;
}

const $ = <T extends HTMLElement>(card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector)!;
const list = (card: CardUnderTest) => $(card, '.month-days');
const dayOf = (card: CardUnderTest, day: string) => $(card, `.month-days-day[data-day="${day}"]`);
const words = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
const keyOf = (cell: Element) =>
  new Date((cell as unknown as { calendarCardMonthCell: number }).calendarCardMonthCell)
    .toISOString()
    .slice(0, 10);
const cells = (card: CardUnderTest, selector = '.month-day') => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(`.month-track ${selector}`),
];
const cellOf = (card: CardUnderTest, day: string) =>
  cells(card).find((cell) => keyOf(cell) === day)!;

/** What a reader sees: the month named, the day marked, and the first day of the weeks in view. */
const seen = (card: CardUnderTest) => {
  const from = Number(
    $(card, '.month-track-weeks').style.getPropertyValue('--calendar-card-month-from'),
  );
  const row = $(card, '.month-track').scrollTop / 100 - from;
  return [
    words($(card, '.toolbar-month-text')),
    cells(card, '.month-selected').map(keyOf).join(),
    keyOf(cells(card)[row * 7]),
  ];
};

/** A reader's scroll to a day, or a way into it, which the card hears. */
const scroll = (card: CardUnderTest, day: string, into = 0) => {
  list(card).scrollTop = dayOf(card, day).offsetTop + into;
  list(card).dispatchEvent(new Event('scroll'));
};
/** Fingers coming onto something or leaving it, each by its number. */
const finger = (on: Element, type: 'touchstart' | 'touchend' | 'touchcancel', ...ids: number[]) =>
  on.dispatchEvent(
    Object.assign(new Event(type, { bubbles: true }), {
      changedTouches: ids.map((identifier) => ({ identifier, target: on })),
    }),
  );
/** Reads day after day, as a slow scroll does. */
const read = async (card: CardUnderTest, from: string, to: string) => {
  const step = from < to ? DAY : -DAY;
  for (let at = Date.parse(from); at !== Date.parse(to) + step; at += step) {
    scroll(card, new Date(at).toISOString().slice(0, 10));
    await settle(card, 16);
  }
};
const press = async (card: CardUnderTest, day: string) => {
  const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
  const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
  const cell = cellOf(card, day);
  cell.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  cell.dispatchEvent(new PointerEvent('pointerup', pointer));
  cell.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  await settle(card);
};
const turn = async (card: CardUnderTest, to: 'previous' | 'home' | 'next', after = REST) => {
  const at = { previous: 0, home: 1, next: 2 }[to];
  card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment')[at].click();
  await settle(card, after);
};
const key = async (card: CardUnderTest, name: string) => {
  (card.shadowRoot!.activeElement as HTMLElement).dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true, cancelable: true }),
  );
  await settle(card);
};

describe('a list read on past the month', () => {
  it('takes the month along a week at a time, and names the month of the day read', async () => {
    const card = await mount();
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);
    await read(card, '2026-11-19', '2026-11-22');
    // The fourth week stands still, and past it each week read moves the month by one.
    expect(seen(card)).toEqual(['November 2026', '2026-11-22', '2026-10-26']);
    await read(card, '2026-11-23', '2026-11-30');
    expect(seen(card)).toEqual(['November 2026', '2026-11-30', '2026-11-09']);
    await read(card, '2026-12-01', '2026-12-07');
    expect(seen(card)).toEqual(['December 2026', '2026-12-07', '2026-11-16']);
    expect($(card, '.month-container').getAttribute('aria-label')).toBe('December 2026');
    // The days of every other month stand back from it.
    const back = cells(card, '.other-month').map((cell) => keyOf(cell).slice(0, 7));
    expect(back).toHaveLength(cells(card).length - 31);
    expect(back).not.toContain('2026-12');
  });

  it('asks for a month once, as the page it is, and for no more as the page goes along', async () => {
    const card = await mount();
    // Twelve days from the end of what the page holds, nobody having scrolled.
    expect(asked).toEqual(['2026-10-26']);
    scroll(card, '2026-11-19');
    await settle(card);
    // The one ahead first.
    expect(asked).toEqual(['2026-10-26', '2026-11-30', '2026-09-28']);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');

    await read(card, '2026-11-20', '2026-12-04');
    expect(card._pages.pageShown).toBeNull();
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    // January, which December has beside it now.
    expect(asked).toEqual(['2026-10-26', '2026-11-30', '2026-09-28', '2026-12-28']);
    expect(seen(card)).toEqual(['December 2026', '2026-12-04', '2026-11-09']);
    await turn(card, 'next');
    expect(seen(card)[0]).toBe('January 2027');
    expect(asked).toHaveLength(4);
  });

  it('holds the next month near the end of its own, though nobody has scrolled', async () => {
    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    await mount();
    expect(asked).toEqual(['2026-10-26', '2026-11-30']);

    // As well where its own events were at hand, and nothing draws the card again.
    document.body.replaceChildren();
    localStorage.clear();
    asked = [];
    EventUtils.clearPageStore();
    const first = await mount({ scroll: 'off' });
    expect(asked).toEqual(['2026-10-26']);
    first.remove();
    widths = [];
    await mount();
    expect(asked).toEqual(['2026-10-26', '2026-11-30']);
  });

  it('never says a day is free before its month has come, and stays with the reader as it does', async () => {
    const card = await mount();
    let answer = () => {};
    gate = new Promise((resolve) => (answer = resolve));
    scroll(card, '2026-11-19');
    await settle(card);
    expect(
      words(dayOf(card, '2026-10-20').querySelector('.month-day-list-rows, .month-day-list')),
    ).not.toContain('No events');
    expect(words(dayOf(card, '2026-10-20'))).toContain('Loading calendar events...');
    expect(cellOf(card, '2026-10-20').getAttribute('aria-label')).toBe('Tuesday, October 20, 2026');
    // Eleven days up, past what the page holds, two thirds into a day still to come.
    scroll(card, '2026-10-20', 60);
    await settle(card, REST);
    // Its month isn't here, so the page waits.
    expect(card._pages.pageShown).toBeNull();
    const at = list(card).scrollTop;
    const below = dayOf(card, '2026-10-21').offsetTop - at;
    dayPx = (day) => (day < '2026-10-26' ? 250 : 100);
    answer();
    await settle(card, REST);
    expect(words(dayOf(card, '2026-10-20'))).toContain('Swim 2026-10-20');
    // What stood under the reader stands there still, and nothing was scrolled for it.
    expect(dayOf(card, '2026-10-21').offsetTop - list(card).scrollTop).toBe(below);
    expect(list(card).scrollTop).toBe(at);
    expect(card._pages.pageShown).toBe('2026-10-01');
  });
});

it('goes back to its start day and weeks as `idle_return` brings the card home', async () => {
  for (const day of ['2026-11-29']) {
    const card = await mount();
    scroll(card, day);
    await settle(card, REST);
    expect(seen(card)[1]).toBe(day);
    // As `_returnToStart` does; going home alone turns no page where the card is there.
    card._pages.goToPage(null);
    card._month.monthToStart();
    card.requestUpdate();
    await settle(card, REST);
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-11-18').offsetTop);
  }
});

it('slides the heading the way the reader goes, and leaves out the number of the week it opens on', async () => {
  const slides: string[] = [];
  const animate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
  Element.prototype.animate = function (this: Element, frames: unknown) {
    if (this.matches('.toolbar-month-text')) {
      slides.push((frames as [{ transform: string }])[0].transform);
    }
    return { cancel: () => {} } as Animation;
  };
  const card = await mount({}, 900, {
    show_week_numbers: 'iso',
    show_current_week_number: false,
  });
  const numbers = () =>
    [...card.shadowRoot!.querySelectorAll('.month-track .month-week')]
      .filter((week) => !words(week.querySelector('.month-week-number')))
      .map((week) => keyOf(week.querySelector('.month-day')!));
  expect(numbers()).toEqual(['2026-10-26']);
  scroll(card, '2026-11-19');
  await settle(card);
  expect(slides).toEqual([]);
  scroll(card, '2026-12-01');
  await settle(card);
  scroll(card, '2026-11-30');
  await settle(card);
  expect(slides).toEqual(['translateY(0.8em)', 'translateY(-0.8em)']);
  expect(numbers()).toEqual(['2026-10-26']);
  if (animate) Object.defineProperty(Element.prototype, 'animate', animate);
  else Reflect.deleteProperty(Element.prototype, 'animate');
});

describe('the month after it was sent somewhere', () => {
  it('has its 1st on top, and moves nothing with the first scroll', async () => {
    const card = await mount();
    await turn(card, 'next');
    expect(seen(card)).toEqual(['December 2026', '2026-12-01', '2026-11-30']);
    await read(card, '2026-12-01', '2026-12-06');
    expect(seen(card)).toEqual(['December 2026', '2026-12-06', '2026-11-30']);
    // Back over its start, two weeks at a time until the week read is among the middle ones.
    await read(card, '2026-12-05', '2026-11-29');
    expect(seen(card)[2]).toBe('2026-11-16');
    await read(card, '2026-11-28', '2026-11-22');
    expect(seen(card)[2]).toBe('2026-11-02');
  });

  it('comes home from anywhere in its own month, and back from the next before the page went along', async () => {
    const card = await mount();
    scroll(card, '2026-11-29');
    await settle(card, REST);
    await turn(card, 'home');
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);

    scroll(card, '2026-12-02');
    await settle(card, 16);
    expect(card._pages.pageShown).toBeNull();
    await turn(card, 'previous');
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);
  });

  it('never moves under a press, not even on another month’s day', async () => {
    const card = await mount();
    await press(card, '2026-12-05');
    expect(seen(card)).toEqual(['December 2026', '2026-12-05', '2026-10-26']);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-12-05').offsetTop);
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    expect(seen(card)).toEqual(['December 2026', '2026-12-05', '2026-10-26']);
    // Read on from there it follows, two weeks for the first and one for the next.
    await read(card, '2026-12-06', '2026-12-07');
    expect(seen(card)[2]).toBe('2026-11-09');
  });
});

describe('a scroll past the first day drawn', () => {
  /** The day at the top of the list, where one is there. */
  const top = (card: CardUnderTest) => {
    const at = list(card).scrollTop;
    return [...list(card).querySelectorAll<HTMLElement>('[data-day]')].find(
      (day) => day.offsetTop <= at && at < day.offsetTop + dayPx(day.dataset.day!),
    )?.dataset.day;
  };
  const jump = async (card: CardUnderTest, by: number) => {
    const at = dayOf(card, '2026-10-01').offsetTop - by;
    list(card).scrollTop = at;
    list(card).dispatchEvent(new Event('scroll'));
    await settle(card);
    return at;
  };

  it('is the day as far back, drawn there with nothing scrolled for it', async () => {
    const card = await mount();
    const at = await jump(card, 9_000);
    // Ninety days before October 1.
    expect([top(card), list(card).scrollTop]).toEqual(['2026-07-03', at]);
    expect(seen(card)).toEqual(['July 2026', '2026-07-03', '2026-06-15']);
    // And from there on as ever.
    scroll(card, '2026-06-28');
    await settle(card, REST);
    expect([top(card), card._pages.pageShown]).toEqual(['2026-06-28', '2026-06-01']);
  });

  it('leaves what is still in view where it is, whatever stands above it', async () => {
    const card = await mount();
    dayPx = (day) => (day < '2026-10-01' ? 170 : 100);
    const at = await jump(card, 250);
    expect(dayOf(card, '2026-10-01').offsetTop - at).toBe(250);
    expect(list(card).scrollTop).toBe(at);
    expect(top(card)).toBe('2026-09-29');
    expect(seen(card)[1]).toBe('2026-09-29');
  });

  it('has room for the next once it is at rest, but never under a finger', async () => {
    const card = await mount();
    const lead = () =>
      parseFloat(list(card).style.getPropertyValue('--calendar-card-month-days-lead'));
    finger(list(card), 'touchstart', 1);
    await jump(card, 30_000);
    await settle(card, REST);
    const day = top(card);
    expect([lead() < 20_000, day]).toEqual([true, '2025-12-05']);
    const within = list(card).scrollTop - dayOf(card, day!).offsetTop;
    finger(list(card), 'touchend', 1);
    list(card).scrollTop += 110;
    list(card).dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect([lead(), top(card)]).toEqual([40_000, '2025-12-06']);
    expect(list(card).scrollTop - dayOf(card, day!).offsetTop).toBe(within + 110);
  });

  it('is drawn at the browser’s own start under a finger too, with nothing scrolled for it', async () => {
    const card = await mount();
    const box = list(card);
    let at = box.scrollTop;
    const written = vi.fn();
    Object.defineProperty(box, 'scrollTop', {
      configurable: true,
      get: () => at,
      set: (px: number) => {
        written(px);
        at = px;
      },
    });
    // On a day that has left the list by the time the finger does.
    const under = dayOf(card, '2026-11-18');
    finger(under, 'touchstart', 1);
    at = 0;
    box.dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    const day = top(card)!;
    expect(day < '2025-10-01').toBe(true);
    expect(written).not.toHaveBeenCalled();
    const within = Math.abs(dayOf(card, day).offsetTop);
    expect(under.isConnected).toBe(false);
    // Lifted, it is scrolled to where the same day has room above it again.
    finger(under, 'touchend', 1);
    await settle(card, REST);
    expect(written).toHaveBeenCalledOnce();
    expect([top(card), at - dayOf(card, day).offsetTop]).toEqual([day, within]);
    expect(box.style.getPropertyValue('--calendar-card-month-days-lead')).toBe('40000px');
  });

  it('is evened once no finger that came onto the list is left, and by no list but its own', async () => {
    const card = await mount();
    const lead = () =>
      parseFloat(list(card).style.getPropertyValue('--calendar-card-month-days-lead'));
    const heading = dayOf(card, '2026-11-18');
    // Two on one row, of which one goes, then another elsewhere on the screen, which stays.
    finger(heading, 'touchstart', 1);
    finger(heading, 'touchstart', 2);
    await jump(card, 30_000);
    finger(heading, 'touchend', 1);
    await settle(card, REST);
    expect(lead()).toBeLessThan(20_000);
    finger(document.body, 'touchstart', 3);
    finger(heading, 'touchend', 2);
    await settle(card, REST);
    expect(lead()).toBe(40_000);

    // One that lifts from a list gone meanwhile does nothing to the next.
    const old = dayOf(card, seen(card)[1]!);
    finger(old, 'touchstart', 4);
    for (const width of [500, 900]) {
      for (const heard of widths) heard(width);
      await settle(card, REST);
    }
    expect(list(card).contains(old)).toBe(false);
    const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
    const other = days.find((day) => day !== old)!;
    finger(other, 'touchstart', 5);
    list(card).scrollTop = days[0].offsetTop - 30_000;
    list(card).dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    finger(old, 'touchend', 4);
    await settle(card, REST);
    expect(lead()).toBeLessThan(20_000);
    finger(other, 'touchcancel', 5);
    await settle(card, REST);
    expect(lead()).toBe(40_000);
  });

  it('goes by Home and End to the ends of the month read, and on to the next', async () => {
    const card = await mount();
    dayOf(card, '2026-11-18').querySelector<HTMLElement>('.month-days-back')!.focus();
    const went: Array<string | undefined> = [];
    // Only a list's height below what is drawn can come to the top.
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        const days = this.querySelectorAll<HTMLElement>('.month-days-day');
        return days.length > 0 ? days[days.length - 1].offsetTop + 100 : 0;
      },
    });
    for (const name of ['Home', 'Home', 'End', 'End']) {
      await key(card, name);
      const box = list(card);
      box.scrollTop = Math.min(box.scrollTop, box.scrollHeight - box.clientHeight);
      box.dispatchEvent(new Event('scroll'));
      await settle(card, REST);
      went.push(top(card));
    }
    expect(went).toEqual(['2026-11-01', '2026-10-01', '2026-10-31', '2026-11-30']);
  });
});

describe('the weeks browsed by hand', () => {
  const track = (card: CardUnderTest) => $(card, '.month-track');
  /** Scrolls the weeks as a hand does, by weeks or parts of one; at rest unless told otherwise. */
  const browse = async (card: CardUnderTest, weeks: number, after = REST) => {
    for (let left = Math.abs(weeks); left > 0; left -= 1) {
      track(card).scrollTop += Math.sign(weeks) * 100 * Math.min(1, left);
      track(card).dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    await settle(card, after);
  };
  const chip = (card: CardUnderTest) =>
    card.shadowRoot!.querySelector<HTMLElement>('.month-return');
  /** What is seen, and the way back. */
  const shown = (card: CardUnderTest) => [...seen(card), words(chip(card)) ?? null];
  const HOME = ['November 2026', '2026-11-18', '2026-10-26', null];

  it('are named by their first week from the first move on, while the list stays', async () => {
    const card = await mount();
    const at = list(card).scrollTop;
    await browse(card, 1.4, 0);
    // The week of November 2 is on top, or will be.
    expect(words($(card, '.toolbar-month-text'))).toBe('November 2026');
    expect(words(chip(card))).toBe('↑ Back to calendar Wed, Nov 18');
    await settle(card, REST);
    expect(track(card).scrollTop % 100).toBe(0);
    expect(shown(card)[2]).toBe('2026-11-02');
    await browse(card, 4, 0);
    expect(shown(card).slice(0, 2)).toEqual(['December 2026', '2026-11-18']);
    const standBack = cells(card, '.other-month').map((cell) => keyOf(cell).slice(0, 7));
    expect(new Set(standBack).has('2026-12')).toBe(false);
    await settle(card, REST);
    expect(words($(card, '.toolbar-range-text'))).toBe('Nov 30 – Jan 10');
    expect([list(card).scrollTop, card._pages.pageShown]).toEqual([at, null]);
    await browse(card, -7);
    expect(shown(card)).toEqual([
      'October 2026',
      '2026-11-18',
      '2026-10-12',
      '↓ Back to calendar Wed, Nov 18',
    ]);
    // The one tab stop is the day being read, or the first in view where that isn't.
    const stops = () => cells(card, '.month-day[tabindex="0"]').map(keyOf);
    expect(stops()).toEqual(['2026-11-18']);
    await browse(card, -3);
    expect(stops()).toEqual(['2026-09-21']);
  });

  it('come to rest only once the finger is up, though its week has left the box', async () => {
    const card = await mount();
    const under = cellOf(card, '2026-10-28');
    finger(under, 'touchstart', 1);
    await browse(card, 12.3);
    expect([under.isConnected, Math.round(track(card).scrollTop % 100)]).toEqual([false, 30]);
    finger(under, 'touchend', 1);
    await settle(card, REST);
    expect(track(card).scrollTop % 100).toBe(0);
  });

  /** The first of the weeks a screen reader finds, and how many there are. */
  const found = (card: CardUnderTest) => {
    const weeks = cells(card, '.month-week:not([aria-hidden])');
    return [keyOf(weeks[0].querySelector('.month-day')!), weeks.length];
  };

  it('leave the way back a week’s room where their marks reach down to it, and no longer', async () => {
    const card = await mount();
    const rows = () => track(card).style.getPropertyValue('--calendar-card-month-rows');
    await browse(card, 5);
    expect([rows(), ...found(card)]).toEqual(['', '2026-11-30', 6]);
    // A card too low for both: 34 px are needed from the marks to the foot of the week.
    marksPx = 67;
    for (const heard of widths) heard(900);
    expect([rows(), ...found(card)]).toEqual(['5', '2026-11-30', 5]);
    marksPx = 66;
    for (const heard of widths) heard(900);
    expect([rows(), ...found(card)]).toEqual(['', '2026-11-30', 6]);

    marksPx = 80;
    chip(card)!.click();
    await settle(card, REST);
    expect([rows(), ...found(card)]).toEqual(['', '2026-10-26', 6]);
    // A day the keyboard goes on to is never in the week that gives way.
    for (let week = 0; week < 3; week += 1) await key(card, 'ArrowDown');
    expect([rows(), ...found(card)]).toEqual(['5', '2026-11-09', 5]);
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-09');
    expect(words($(card, '.toolbar-range-text'))).toBe('Nov 9 – Dec 13');
    await key(card, 'Escape');
    await settle(card, REST);
    expect(words($(card, '.toolbar-range-text'))).toBe('Oct 26 – Dec 6');
  });

  it('keep the date with focus in view as the card gets lower, and say which weeks are left', async () => {
    const card = await mount();
    const range = () => words($(card, '.toolbar-range-text'));
    cellOf(card, '2026-11-18').focus();
    for (let week = 0; week < 4; week += 1) await key(card, 'ArrowDown');
    expect([found(card), range()]).toEqual([['2026-11-09', 6], 'Nov 9 – Dec 20']);
    const lower = async (marks: number) => {
      marksPx = marks;
      for (const heard of widths) heard(900);
      await settle(card, REST);
    };
    await lower(80);
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-16');
    expect([found(card), range()]).toEqual([['2026-11-16', 5], 'Nov 16 – Dec 20']);
    await lower(46);
    expect([found(card), range()]).toEqual([['2026-11-16', 6], 'Nov 16 – Dec 27']);

    // With nothing in them focused they stay; under a finger they are said once it is up.
    (card.shadowRoot!.activeElement as HTMLElement).blur();
    await browse(card, 1);
    await lower(80);
    expect([found(card), range()]).toEqual([['2026-11-23', 5], 'Nov 23 – Dec 27']);
    finger(track(card), 'touchstart', 1);
    await browse(card, 0.3);
    await lower(46);
    expect([track(card).scrollTop % 100, range()]).toEqual([30, 'Nov 23 – Dec 27']);
    finger(track(card), 'touchend', 1);
    await settle(card, REST);
    expect(range()).toBe('Nov 23 – Jan 3');
  });

  it('say which weeks they are however many years away, where the track is laid anew', async () => {
    const card = await mount();
    track(card).scrollTop += 59_000;
    track(card).dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect(seen(card)[2]).toBe('2038-02-15');
    expect(words($(card, '.toolbar-range-text'))).toContain('Feb 15');
  });

  /** The date with focus. */
  const focusedDay = (card: CardUnderTest) => {
    const active = card.shadowRoot!.activeElement;
    return active && keyOf(active);
  };

  it('give focus to the day read on the way back from weeks far away', async () => {
    const card = await mount();
    await browse(card, 30);
    chip(card)!.focus();
    chip(card)!.click();
    await settle(card, REST);
    expect([focusedDay(card), seen(card)[2]]).toEqual(['2026-11-18', '2026-10-26']);
  });

  it('give focus to the day read by Escape from a date the keyboard is on far away', async () => {
    const card = await mount();
    await browse(card, 20);
    cellOf(card, '2027-03-31').focus();
    await key(card, 'ArrowDown');
    expect(focusedDay(card)).toBe('2027-04-07');
    await key(card, 'Escape');
    await settle(card, REST);
    expect([focusedDay(card), seen(card)[2]]).toEqual(['2026-11-18', '2026-10-26']);
  });

  it('give no focus on the way back where nothing had it', async () => {
    const card = await mount();
    await browse(card, 30);
    chip(card)!.click();
    await settle(card, REST);
    expect(focusedDay(card)).toBeNull();
  });

  it('keep the lines at their feet clear of it too, where calendars tint their days', async () => {
    const rows = async (day_tint: boolean) => {
      const calendars = [{ entity: 'calendar.anna', day_tint }];
      const card = await mount({}, 900, { profiles: [{ ...CONFIG.profiles[0], calendars }] });
      await browse(card, 5);
      return track(card).style.getPropertyValue('--calendar-card-month-rows');
    };
    expect([await rows(false), await rows(true)]).toEqual(['', '']);
    // Up into the fifth week, under its marks: over the line at its foot.
    backPx = 110;
    expect([await rows(false), await rows(true)]).toEqual(['5', '4']);
  });

  it('are hidden from a screen reader only where nothing of them is in view', async () => {
    const card = await mount();
    finger(track(card), 'touchstart', 1);
    // Two thirds of a week on, the first is still partly there, and so is a seventh.
    await browse(card, 5.65, 0);
    expect(found(card)).toEqual(['2026-11-30', 7]);
    expect(words($(card, '.toolbar-month-text'))).toBe('December 2026');
    finger(track(card), 'touchend', 1);
    await settle(card, REST);
    expect(found(card)).toEqual(['2026-12-07', 6]);
  });

  it('stay where a hand has them as the card gets another height, and at midnight', async () => {
    const card = await mount();
    finger(track(card), 'touchstart', 1);
    await browse(card, 9.3, 0);
    const heading = () => words($(card, '.toolbar-month-text'));
    expect(heading()).toBe('January 2027');
    const at = track(card).scrollTop / 100;
    trackPx = 450;
    for (const heard of widths) heard(900);
    await settle(card, REST);
    expect(track(card).scrollTop / 75).toBeCloseTo(at);
    trackPx = 600;
    for (const heard of widths) heard(900);
    expect(track(card).scrollTop / 100).toBeCloseTo(at);

    vi.setSystemTime(new Date('2026-11-18T23:59:59Z'));
    card.requestUpdate();
    await settle(card, 2000);
    expect(track(card).scrollTop / 100).toBeCloseTo(at);
    expect(heading()).toBe('January 2027');
    expect(words(chip(card))).toBe('↑ Back to calendar Thu, Nov 19');
    finger(track(card), 'touchend', 1);
    await settle(card, REST);
    expect(track(card).scrollTop / 100).toBe(Math.round(at));
  });

  it('are the month the date picker opens on, with no day picked in it', async () => {
    const card = await mount();
    const opens = () => {
      const { date, unselected } = headingDatePicker(card as never);
      return [date.toISOString().slice(0, 10), unselected ?? false];
    };
    expect(opens()).toEqual(['2026-11-18', false]);
    await browse(card, 9);
    expect(seen(card)[0]).toBe('January 2027');
    expect(opens()).toEqual(['2027-01-18', true]);
  });

  it('go back by the way back, by Escape and with the next scroll of the list', async () => {
    const card = await mount();
    await browse(card, 6);
    chip(card)!.click();
    await settle(card, REST);
    expect(shown(card)).toEqual(HOME);
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-11-18');

    await browse(card, 2);
    await key(card, 'Escape');
    await settle(card, REST);
    expect(shown(card)).toEqual(HOME);

    await browse(card, 9, 0);
    (card.shadowRoot!.activeElement as HTMLElement).blur();
    scroll(card, '2026-11-19');
    await settle(card, 16);
    expect(shown(card)).toEqual(['November 2026', '2026-11-19', '2026-10-26', null]);
    // A hand's momentum that still runs takes them nowhere; the next hand does.
    await browse(card, 1);
    expect(shown(card)[2]).toBe('2026-10-26');
    track(card).dispatchEvent(new Event('wheel'));
    await browse(card, 1);
    expect(shown(card)[2]).toBe('2026-11-02');
  });

  it('stay where they are as a day of theirs is chosen', async () => {
    const card = await mount();
    await browse(card, 5);
    await press(card, '2026-12-23');
    await settle(card, REST);
    expect(shown(card)).toEqual(['December 2026', '2026-12-23', '2026-11-30', null]);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-12-23').offsetTop);
    expect(card._pages.pageShown).toBe('2026-12-01');
  });

  it('are what the arrows count from, and Home brings them back', async () => {
    const card = await mount();
    await browse(card, 9);
    expect(seen(card)[0]).toBe('January 2027');
    await turn(card, 'next');
    expect(shown(card)).toEqual(['February 2027', '2027-02-01', '2027-02-01', null]);
    await browse(card, 4);
    expect(seen(card)[0]).toBe('March 2027');
    // To the page the card is on.
    await turn(card, 'previous');
    expect(shown(card)).toEqual(['February 2027', '2027-02-01', '2027-02-01', null]);
    await turn(card, 'home');
    await browse(card, -3);
    await turn(card, 'home');
    expect(shown(card)).toEqual(HOME);
  });

  it('hold the months they show, and say of no day there that it is free before', async () => {
    const card = await mount();
    let answer = () => {};
    gate = new Promise((resolve) => (answer = resolve));
    asked = [];
    await browse(card, 18);
    const far = '2027-03-17';
    expect(cellOf(card, far).getAttribute('aria-label')).toBe('Wednesday, March 17, 2027');
    answer();
    gate = null;
    await settle(card, REST);
    expect(cellOf(card, far).getAttribute('aria-label')).toContain('1 event');
    // Those passed on the way are asked for no more than two at once.
    expect(asked).toContain('2027-03-01');
    chip(card)!.click();
    await settle(card, REST);
    asked = [];
    await card.refreshEvents();
    expect(asked).not.toContain('2027-03-01');
  });

  it('go on with the keyboard, which reaches the way back, the list and what is behind it', async () => {
    const card = await mount();
    cellOf(card, '2026-11-18').focus();
    for (let week = 0; week < 4; week += 1) await key(card, 'ArrowDown');
    expect(shown(card)).toEqual([
      'November 2026',
      '2026-11-18',
      '2026-11-09',
      '↑ Back to calendar Wed, Nov 18',
    ]);
    const tab = async (shift = false) => {
      const ev = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: shift,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      card.shadowRoot!.activeElement!.dispatchEvent(ev);
      await settle(card);
      return ev.defaultPrevented;
    };
    // The browser's own, to the way back, which comes next.
    expect(await tab()).toBe(false);
    chip(card)!.focus();
    expect(await tab()).toBe(true);
    const day = () =>
      card.shadowRoot!.activeElement!.closest<HTMLElement>('[data-day]')?.dataset.day;
    expect(day()).toBe('2026-11-18');
    expect(await tab(true)).toBe(true);
    expect(card.shadowRoot!.activeElement).toBe(chip(card));

    // From the last thing in the month being read, on from behind the list.
    dayOf(card, '2026-11-29').querySelector<HTMLElement>('.month-days-back')!.focus();
    expect(await tab()).toBe(false);
    expect(day()).toBe('2026-11-29');
    dayOf(card, '2026-11-30').querySelector<HTMLElement>('.month-days-back')!.focus();
    expect(await tab()).toBe(false);
    const status = $(card, '.month-days-status');
    expect([card.shadowRoot!.activeElement, status.tabIndex]).toEqual([status, 0]);
    status.blur();
    expect(status.hasAttribute('tabindex')).toBe(false);
  });

  it('cannot be browsed on a card that turns no pages', async () => {
    const card = await mount({}, 900, { toolbar: { show: true, navigation: false } });
    expect($(card, '.month-browses')).toBeNull();
    const still = await mount();
    expect($(still, '.month-browses')).not.toBeNull();
  });
});

describe('a list that runs on under the weeks', () => {
  const ON = { day_list: { narrow_scroll: 'on' } };
  const fold = (card: CardUnderTest) => card.shadowRoot!.querySelector<HTMLElement>('.month-fold');
  /** What the button says, and how many weeks a screen reader finds from which. */
  const over = (card: CardUnderTest) => {
    const weeks = cells(card, '.month-week:not([aria-hidden])');
    return [
      fold(card)?.getAttribute('aria-label') ?? null,
      weeks.length,
      keyOf(weeks[0].querySelector('.month-day')!),
    ];
  };
  const toggle = async (card: CardUnderTest) => {
    fold(card)!.click();
    await settle(card, REST);
  };
  const sized = async (card: CardUnderTest, px: number, width = 390) => {
    areaPx = px;
    for (const heard of widths) heard(width);
    await settle(card);
  };

  it('is asked for on a dashboard, where one day is listed otherwise and the page scrolls', async () => {
    areaPx = 900;
    for (const month of [{}, { day_list: { narrow_scroll: 'off' } }]) {
      const card = await mount(month, 390);
      expect([list(card), $(card, '.month-track'), fold(card)]).toEqual([null, null, null]);
      expect(card.shadowRoot!.querySelectorAll('.month-day-list')).toHaveLength(1);
      expect(asked).toHaveLength(1);
      asked = [];
      EventUtils.clearPageStore();
      localStorage.clear();
    }
    const card = await mount(ON, 390);
    expect($(card, '.month-under')).not.toBeNull();
    // The card has a height for it: at most the screen's.
    expect(card._cardSize('month').height).toBe('min(760px, 100svh - 72px)');
    // A card's own number of weeks is no month, and stays as it was.
    const weeks = await mount({ mode: 'weeks', ...ON }, 390);
    expect(list(weeks)).toBeNull();
  });

  it('takes the whole month along, as beside it, or the one week being read', async () => {
    areaPx = 900;
    const card = await mount(ON, 390);
    expect(over(card)).toEqual(['Show week', 6, '2026-10-26']);
    expect(fold(card)!.getAttribute('aria-expanded')).toBe('true');
    await read(card, '2026-11-19', '2026-12-07');
    expect(seen(card)).toEqual(['December 2026', '2026-12-07', '2026-11-16']);

    const at = list(card).scrollTop;
    await toggle(card);
    expect(over(card)).toEqual(['Show month', 1, '2026-12-07']);
    expect(fold(card)!.getAttribute('aria-expanded')).toBe('false');
    expect(list(card).scrollTop).toBe(at);
    expect($(card, '.month-browses')).toBeNull();
    await read(card, '2026-12-08', '2026-12-14');
    expect(over(card)[2]).toBe('2026-12-14');
    await read(card, '2026-12-13', '2026-11-30');
    await settle(card, REST);
    expect([seen(card)[0], over(card)[2]]).toEqual(['November 2026', '2026-11-30']);
    expect(words($(card, '.toolbar-range-text'))).toBe('Nov 30 – Dec 6');

    // The month named, from its 1st's week on, and the months beside it stay in the list.
    await toggle(card);
    expect(over(card)).toEqual(['Show week', 6, '2026-10-26']);
    expect(list(card).querySelectorAll('[data-waits]')).toHaveLength(0);
  });

  it('opens with one week where the month would leave it less than three rows', async () => {
    areaPx = 760;
    const card = await mount(ON, 390);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-16']);
    // What a viewer asked for holds, through pages and Home, until the card starts over.
    await toggle(card);
    await turn(card, 'next');
    expect(over(card)).toEqual(['Show week', 6, '2026-11-30']);
    await turn(card, 'home');
    card._month.monthToStart();
    await settle(card);
    expect(over(card)[1]).toBe(6);
    // Where the whole month would leave no row, there is nothing to ask for.
    await sized(card, 690);
    expect(over(card)).toEqual([null, 1, '2026-11-16']);
    await sized(card, 760);
    expect(over(card)[1]).toBe(6);
    card._month.monthToStart(true);
    card.requestUpdate();
    await settle(card);
    expect(over(card)[1]).toBe(1);
    // And where one week leaves none, the weeks stand alone, until there is room again.
    await sized(card, 190);
    expect([list(card), $(card, '.month-short') !== null]).toEqual([null, true]);
    await sized(card, 760);
    expect(over(card)[1]).toBe(1);
  });

  it('never folds under a date the keyboard is on, but for a press', async () => {
    areaPx = 900;
    const card = await mount(ON, 390);
    const cell = cellOf(card, '2026-11-04');
    cell.focus();
    const matches = cell.matches.bind(cell);
    vi.spyOn(cell, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector),
    );
    await sized(card, 740);
    expect(over(card)[1]).toBe(6);
    await toggle(card);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-16']);
    expect(cells(card, '[tabindex="0"]').map(keyOf)).toEqual(['2026-11-18']);
  });

  it('folds under one where the month leaves the list no row, and takes it along', async () => {
    areaPx = 900;
    const card = await mount(ON, 390);
    const focused = () => card.shadowRoot!.activeElement!;
    const onKeyboard = (day: string) => {
      const cell = cellOf(card, day);
      cell.focus();
      const matches = cell.matches.bind(cell);
      vi.spyOn(cell, 'matches').mockImplementation(
        (selector) => selector === ':focus-visible' || matches(selector),
      );
    };
    // In the week that stays it stays, else its weekday there takes focus.
    onKeyboard('2026-11-20');
    await sized(card, 360);
    expect(over(card)).toEqual([null, 1, '2026-11-16']);
    expect(keyOf(focused())).toBe('2026-11-20');
    await sized(card, 900);
    expect(over(card)[1]).toBe(6);
    onKeyboard('2026-11-01');
    await sized(card, 360);
    expect(over(card)).toEqual([null, 1, '2026-11-16']);
    expect(keyOf(focused())).toBe('2026-11-22');
    expect(cells(card, '[tabindex="0"]').map(keyOf)).toEqual(['2026-11-22']);
    // The button goes with it, and hands its focus to the day being read.
    await sized(card, 900);
    await toggle(card);
    fold(card)!.focus();
    await sized(card, 360);
    expect([fold(card), keyOf(focused())]).toEqual([null, '2026-11-18']);
    await sized(card, 900);
    fold(card)!.focus();
    await sized(card, 190);
    expect($(card, '.month-short')).not.toBeNull();
    expect(focused().matches('.month-day.month-selected')).toBe(true);
  });

  it('has the way back in the line of the day’s name, beside the button, which leads back too', async () => {
    areaPx = 900;
    const card = await mount(ON, 390);
    // Under the weeks, so none of them gives way to it.
    backPx = -4;
    marksPx = 90;
    const track = $(card, '.month-track');
    for (let week = 0; week < 6; week += 1) {
      track.scrollTop += 100;
      track.dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    await settle(card, REST);
    expect(over(card)).toEqual(['Show week', 6, '2026-12-07']);
    expect([...$(card, '.month-foot').children].map(words)).toEqual([
      '↑ Back to calendar Wed, Nov 18',
      'Show monthShow week',
    ]);
    // The name behind it is nothing to go to: Tab leads to the day's first row, and back.
    const covered = () => $(card, '.month-days-covered');
    const tab = async (shiftKey: boolean) => {
      const ev = { key: 'Tab', shiftKey, bubbles: true, composed: true, cancelable: true };
      card.shadowRoot!.activeElement!.dispatchEvent(new KeyboardEvent('keydown', ev));
      await settle(card);
      return card.shadowRoot!.activeElement!;
    };
    const day = dayOf(card, '2026-11-18');
    expect(covered()).toBe(day);
    fold(card)!.focus();
    expect(await tab(false)).toBe(day.querySelector('.event-button'));
    expect(await tab(true)).toBe(fold(card));

    // Weeks that far away are not drawn once it folds, so the last one slides in alone.
    const slides: string[] = [];
    HTMLElement.prototype.animate = function (this: HTMLElement, frames: unknown) {
      if (this.matches('.month-track-weeks')) slides.push(JSON.stringify(frames));
      return { cancel: () => undefined } as Animation;
    };
    await toggle(card);
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    expect(slides).toEqual([expect.stringContaining('translateY(-100px)')]);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-16']);
    expect($(card, '.month-return')).toBeNull();
    expect(covered()).toBeNull();
  });

  it.each([-6, -3, -1, 1, 2, 3, 5, 6, 9])(
    'folds from %i weeks on with weeks all over the box',
    async (away) => {
      areaPx = 900;
      const card = await mount(ON, 390);
      const track = $(card, '.month-track');
      for (let week = 0; week < Math.abs(away); week += 1) {
        track.scrollTop += 100 * Math.sign(away);
        track.dispatchEvent(new Event('scroll'));
        await settle(card, 16);
      }
      await settle(card, REST);
      const was = track.scrollTop;
      let slid = 0;
      HTMLElement.prototype.animate = function (this: HTMLElement, frames: unknown) {
        const [first] = frames as Array<{ transform?: string; height?: string }>;
        if (first.height) growsPx = parseFloat(first.height);
        else if (this.matches('.month-track-weeks')) slid = parseFloat(first.transform!.slice(11));
        return { cancel: () => undefined } as Animation;
      };
      await toggle(card);
      Reflect.deleteProperty(HTMLElement.prototype, 'animate');
      expect(growsPx).toBe(600);
      const weeks = $(card, '.month-track-weeks');
      const top = track.scrollTop - weeks.offsetTop - slid;
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top + 600).toBeLessThanOrEqual(100 * weeks.childElementCount + 1);
      // Where they are drawn, they go on from where they stood.
      const by = track.scrollTop - was;
      if (away >= -3 && away <= 5) expect(slid).toBe(by < -200 ? -100 : by);
    },
  );

  it('hands focus from the day’s name to the way back that goes over it', async () => {
    areaPx = 900;
    // A calendar that takes events makes the name a button.
    given = hass();
    given.states['calendar.anna'].attributes.supported_features = 7;
    const card = await mount(ON, 390);
    dayOf(card, '2026-11-18').querySelector<HTMLElement>('.day-add-button')!.focus();
    const track = $(card, '.month-track');
    for (let week = 0; week < 2; week += 1) {
      track.scrollTop += 100;
      track.dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    await settle(card, REST);
    expect(card.shadowRoot!.activeElement).toBe($(card, '.month-return'));
  });

  it('goes on with the keyboard from one week to the next, past the button to the list', async () => {
    areaPx = 900;
    const card = await mount(ON, 390);
    await toggle(card);
    cellOf(card, '2026-11-18').focus();
    await key(card, 'ArrowDown');
    expect(over(card)[2]).toBe('2026-11-23');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-11-25');
    await key(card, 'Escape');
    await settle(card, REST);
    expect(over(card)[2]).toBe('2026-11-16');
    await key(card, 'PageDown');
    await settle(card, REST);
    expect(over(card)[2]).toBe('2026-11-30');
    const tab = async (shiftKey = false) => {
      const ev = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      card.shadowRoot!.activeElement!.dispatchEvent(ev);
      await settle(card);
      return ev.defaultPrevented;
    };
    // The browser's own, to the button, which comes next.
    expect(await tab()).toBe(false);
    fold(card)!.focus();
    expect(await tab()).toBe(true);
    const focused = () => card.shadowRoot!.activeElement!;
    expect(focused().closest<HTMLElement>('[data-day]')?.dataset.day).toBe('2026-12-01');
    expect(await tab(true)).toBe(true);
    expect(focused()).toBe(fold(card));
  });

  it('shows the week read out of those of its page on a card that turns none', async () => {
    areaPx = 900;
    const card = await mount(ON, 390, { toolbar: { show: true, navigation: false } });
    await read(card, '2026-11-19', '2026-11-25');
    expect(over(card)).toEqual(['Show week', 6, '2026-10-26']);
    await toggle(card);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-23']);
    await read(card, '2026-11-26', '2026-12-06');
    expect(over(card)[2]).toBe('2026-11-30');
    expect(cells(card)).toHaveLength(42);
    cellOf(card, '2026-12-02').focus();
    await key(card, 'ArrowDown');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-02');
    await key(card, 'ArrowUp');
    expect(over(card)[2]).toBe('2026-11-23');
  });

  it('stands beside all six weeks once the card is wide, and folds again under them', async () => {
    areaPx = 900;
    // One week over the list says nothing of the room six of them need beside it.
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return heightOf(this);
      },
    });
    const card = await mount(ON, 390);
    await toggle(card);
    await read(card, '2026-11-19', '2026-12-03');
    await settle(card, REST);
    await sized(card, 660, 900);
    expect([$(card, '.month-under'), over(card)[1], seen(card)[1]]).toEqual([
      null,
      6,
      '2026-12-03',
    ]);
    await sized(card, 900);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-30']);
    expect(seen(card)[1]).toBe('2026-12-03');
  });
});

it('goes back from a day’s first event to its name with nothing scrolled for it', async () => {
  const card = await mount({}, 900, { event_tap_action: { action: 'more-info' } });
  scroll(card, '2026-11-20', 30);
  await settle(card, REST);
  const day = dayOf(card, '2026-11-20');
  const name = day.querySelector<HTMLElement>('.day-add-button')!;
  day.querySelector<HTMLElement>('.event-interactive')!.focus();
  const focus = vi.spyOn(name, 'focus');
  const ev = new KeyboardEvent('keydown', {
    key: 'Tab',
    shiftKey: true,
    bubbles: true,
    composed: true,
    cancelable: true,
  });
  card.shadowRoot!.activeElement!.dispatchEvent(ev);
  expect([ev.defaultPrevented, focus.mock.calls]).toEqual([true, [[{ preventScroll: true }]]]);
});

describe('where a reader stands, for another layout', () => {
  it('is a day scrolled to and the item under its name, and is found again', async () => {
    const card = await mount();
    expect(card._month.dayRead()).toBeNull();
    scroll(card, '2026-11-20', 30);
    await settle(card, REST);
    const read = card._month.dayRead()!;
    expect(keyOf({ calendarCardMonthCell: read.day.getTime() } as unknown as Element)).toBe(
      '2026-11-20',
    );
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    const items = [...list(card).querySelectorAll('.event-interactive')];
    const at = new Map(items.map((item, index) => [item, (index - 50) * 70]));
    rects.mockImplementation(function (this: Element) {
      const top = at.get(this) ?? 0;
      return { top, bottom: top + (at.has(this) ? 60 : 600) } as DOMRect;
    });
    // Under a name of 40 px.
    const item = card._month.dayRead()!.item!;
    expect(at.get(item)).toBe(70);
    const from = list(card).scrollTop;
    card._month.bringItem(item);
    expect(list(card).scrollTop).toBe(from + 30);
    list(card).dispatchEvent(new Event('scroll'));
    card.requestUpdate();
    await settle(card, REST);
    expect([list(card).scrollTop, seen(card)[1]]).toEqual([from + 30, '2026-11-20']);

    // Nor is one brought up read, where the day was chosen.
    await press(card, '2026-11-24');
    expect(card._month.dayRead()).toBeNull();
    card._month.bringItem(item);
    list(card).dispatchEvent(new Event('scroll'));
    expect(card._month.dayRead()).toBeNull();
  });
});

describe('a day read in the list, through another layout', () => {
  type Reads = CardUnderTest & {
    readonly effectiveView: string;
    openOn(day: null, heading: undefined, opened: boolean, read: unknown): void;
    readonly _reading: { readonly row: { readonly day: string } | null };
    readonly _switcher: { chooseLayout(view: string): void };
    readonly _month: { monthSelectedDay(): Date };
  };
  const both = { views: ['month', 'agenda'], agenda: { mode: 'list' }, days_to_show: 7 };
  const show = async (card: CardUnderTest, view: string) => {
    (card as Reads)._switcher.chooseLayout(view);
    await settle(card, REST);
    expect((card as Reads).effectiveView).toBe(view);
  };
  const reads = (card: CardUnderTest) => (card as Reads)._reading.row?.day;
  const stands = (card: CardUnderTest) => (card as Reads)._month.monthSelectedDay().toISOString();

  it('goes along with its item, which stands under its day’s name again', async () => {
    // On the day before as well, and first on both.
    ben = [{ summary: 'Trip', start: { date: '2026-11-23' }, end: { date: '2026-11-26' } }];
    const calendars = ['calendar.ben', 'calendar.anna'];
    const card = await mount({}, 900, {
      ...both,
      profiles: [{ id: 'anna', name: 'Anna', calendars }],
    });
    // An event of a day of the list starts 45 px into it, under a name of 40 px.
    const rects = vi.mocked(Element.prototype.getBoundingClientRect);
    const box = rects.getMockImplementation()!;
    rects.mockImplementation(function (this: Element) {
      const day = this.closest<HTMLElement>('.month-days-day');
      if (!day || !this.matches('.event-interactive')) return box.call(this);
      const top = day.offsetTop + 45 - day.closest('.month-days')!.scrollTop;
      return { top, bottom: top + 50, height: 50, width: 300, left: 0, right: 300 } as DOMRect;
    });
    scroll(card, '2026-11-24', 2);
    await settle(card, REST);
    expect(reads(card)).toBe('2026-11-24');
    await show(card, 'list');
    // The page it is on holds the day, so today stays on it.
    expect([reads(card), card._pages.pageShown]).toEqual(['2026-11-24', null]);
    const read = (card as Reads)._reading.row;
    await show(card, 'month');
    // To the pixel where it stood.
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-11-24').offsetTop + 2);
    expect(reads(card)).toBe('2026-11-24');

    // A list that never stood anywhere has it right under the day's name, which is no reading.
    const full = document.createElement('calendar-card-pro-dev') as unknown as Reads;
    full.setConfig({
      ...CONFIG,
      ...both,
      month: { mode: 'day_list' },
      profiles: [{ id: 'anna', name: 'Anna', calendars }],
    });
    full.hass = hass();
    full.openOn(null, undefined, false, read);
    document.body.appendChild(full);
    await settle(full);
    for (const heard of widths) heard(900);
    await settle(full, REST);
    expect(list(full).scrollTop).toBe(dayOf(full, '2026-11-24').offsetTop + 5);
    expect(full._month.dayRead()).toBeNull();
    expect(reads(full)).toBe('2026-11-24');
  });

  it('is the one the way back leads to, whatever weeks were browsed to', async () => {
    const card = await mount({}, 900, both);
    scroll(card, '2026-11-24');
    await settle(card, REST);
    const track = $(card, '.month-track');
    track.scrollTop += 500;
    track.dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect($(card, '.month-return')).not.toBeNull();
    expect([reads(card), stands(card).slice(0, 10)]).toEqual(['2026-11-24', '2026-11-24']);
    await show(card, 'list');
    expect(reads(card)).toBe('2026-11-24');
    await show(card, 'month');
    expect([$(card, '.month-return'), stands(card).slice(0, 10)]).toEqual([null, '2026-11-24']);
  });
});

describe('what a screen reader is told of the weeks', () => {
  const heard = (card: CardUnderTest) =>
    [...card.shadowRoot!.querySelectorAll('.month-track .month-week:not([aria-hidden])')].map(
      (week) => keyOf(week.querySelector('.month-day')!),
    );
  const range = (card: CardUnderTest) => {
    const text = $(card, '.toolbar-range-text');
    return [words(text), text.getAttribute('aria-live')];
  };

  it('is the six in view, and their dates once the reader rests, unannounced', async () => {
    const card = await mount();
    expect([heard(card).length, heard(card)[0]]).toEqual([6, '2026-10-26']);
    const [before] = range(card);
    await read(card, '2026-11-19', '2026-12-08');
    expect([heard(card).length, heard(card)[0]]).toEqual([6, '2026-11-16']);
    // The words stand while the reader goes on.
    expect(range(card)).toEqual([before, 'polite']);
    const said: Array<string | null> = [];
    const live = new MutationObserver(() =>
      said.push($(card, '.toolbar-range-text').getAttribute('aria-live')),
    );
    live.observe($(card, '.toolbar-range-text'), { characterData: true, subtree: true });
    await settle(card, REST);
    expect(range(card)).toEqual(['Nov 16 – Dec 27', 'polite']);
    live.disconnect();
    expect(new Set(said)).toEqual(new Set(['off']));

    await turn(card, 'home');
    expect([heard(card)[0], range(card)[0]]).toEqual(['2026-10-26', before]);
  });

  it('keeps the week with focus until focus has left it', async () => {
    const card = await mount();
    cellOf(card, '2026-10-28').focus();
    await read(card, '2026-11-19', '2026-12-08');
    expect(heard(card)[0]).toBe('2026-10-26');
    cellOf(card, '2026-10-28').blur();
    await settle(card, REST);
    expect([heard(card).length, heard(card)[0]]).toEqual([6, '2026-11-16']);
  });

  it('is never left without focus as a month goes that held it', async () => {
    const card = await mount();
    const back = dayOf(card, '2026-11-25').querySelector<HTMLElement>('.month-days-back')!;
    back.focus();
    scroll(card, '2026-12-30');
    await settle(card, REST);
    scroll(card, '2027-01-30');
    await settle(card, REST);
    expect(back.isConnected).toBe(false);
    const focused = card.shadowRoot!.activeElement!;
    expect(focused.className).toBe('month-days-back');
    expect(focused.closest<HTMLElement>('[data-day]')!.dataset.day).toBe('2027-01-30');
  });
});

describe('the keyboard in the weeks', () => {
  it('goes on past those in view, which follow it, and back to the day read', async () => {
    const card = await mount();
    cellOf(card, '2026-11-18').focus();
    // The browser would scroll the weeks' box to the day, off its whole weeks.
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    for (let week = 0; week < 5; week += 1) await key(card, 'ArrowDown');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-23');
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-11-16']);
    expect(focus.mock.calls.every(([options]) => options?.preventScroll)).toBe(true);
    await key(card, 'Escape');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-11-18');
  });

  it('holds the weeks where they are while it is on one of their days', async () => {
    const card = await mount();
    const cell = cellOf(card, '2026-11-18');
    cell.focus();
    const matches = cell.matches.bind(cell);
    vi.spyOn(cell, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector),
    );
    await read(card, '2026-11-19', '2026-12-10');
    expect(seen(card).slice(1)).toEqual(['2026-12-10', '2026-10-26']);
    cell.blur();
    await read(card, '2026-12-11', '2026-12-14');
    expect(seen(card).slice(1)).toEqual(['2026-12-14', '2026-11-23']);
  });
});

it('ends with its page on a card that turns none, whose month stands still', async () => {
  vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
  for (const toolbar of [{ show: true, navigation: false }, { show: false }]) {
    document.body.replaceChildren();
    localStorage.clear();
    EventUtils.clearPageStore();
    widths = [];
    asked = [];
    const card = await mount({}, 900, { toolbar });
    const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
    expect(days.map((day) => day.dataset.day)).toHaveLength(42);
    expect([days[0].dataset.day, days[41].dataset.day]).toEqual(['2026-10-26', '2026-12-06']);
    expect(cells(card)).toHaveLength(42);
    const month = () => [
      $(card, '.month-container').getAttribute('aria-label'),
      cells(card, '.other-month').length,
      seen(card)[2],
    ];
    const was = month();
    expect(was).toEqual(['November 2026', 12, '2026-10-26']);

    await read(card, '2026-11-28', '2026-12-06');
    await settle(card, REST);
    expect(seen(card)[1]).toBe('2026-12-06');
    expect([month(), card._pages.pageShown, asked]).toEqual([was, null, ['2026-10-26']]);
    // Nothing above its first day, which is read at the very start, and the last can come to the top.
    list(card).scrollTop = 0;
    list(card).dispatchEvent(new Event('scroll'));
    expect(seen(card)[1]).toBe('2026-10-26');
    expect(dayOf(card, '2026-10-26').offsetTop).toBe(0);
    expect(list(card).style.getPropertyValue('--calendar-card-month-days-room')).toBe('600px');

    // The keyboard stops at its last week as well.
    await settle(card, REST);
    cellOf(card, '2026-12-02').focus();
    await key(card, 'ArrowDown');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-02');
    expect(month()).toEqual(was);
  }
});

it('keeps the place in a list that ends as a day above grows or shrinks', async () => {
  const card = await mount({}, 900, { toolbar: { show: true, navigation: false } });
  scroll(card, '2026-11-20', 30);
  await settle(card, REST);
  for (const px of [180, 40]) {
    dayPx = (day) => (day === '2026-11-02' ? px : 100);
    card.requestUpdate();
    await settle(card);
    expect(list(card).scrollTop - dayOf(card, '2026-11-20').offsetTop).toBe(30);
    expect(dayOf(card, '2026-10-26').offsetTop).toBe(0);
  }
});

describe('a month held beside the page', () => {
  it('is asked for again past the cache by a refresh, and drawn anew', async () => {
    const card = await mount();
    scroll(card, '2026-11-19');
    await settle(card);
    title = 'Piano';
    asked = [];
    await card.refreshEvents();
    await settle(card);
    expect(asked.sort()).toEqual(['2026-09-28', '2026-10-26', '2026-11-30']);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Piano 2026-12-20');

    // A month further on, those around that one, and no longer October.
    scroll(card, '2026-12-02');
    await settle(card, REST);
    asked = [];
    await card.refreshEvents();
    await settle(card);
    expect(asked.sort()).toEqual(['2026-10-26', '2026-11-30', '2026-12-28']);
  });

  it('lists its to-dos among its events, in the weeks as well', async () => {
    const fake = fakeTodoHass({ lists: { [CHORES]: '1' } });
    const base = hass();
    given = { ...base, ...fake.hass, states: { ...base.states, ...fake.hass.states } };
    given = { ...given, locale: base.locale, language: 'en', callApi: base.callApi };
    const card = await mount({}, 900, {
      profiles: [{ ...CONFIG.profiles[0], todo_lists: [CHORES] }],
    });
    fake.push(CHORES, [pushed('1', 'Buy milk', { due: '2026-12-20' })]);
    scroll(card, '2026-11-19');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Buy milk');
    // November's last week in view and those drawn after it hold the 20th of December.
    expect(cellOf(card, '2026-12-20').getAttribute('aria-label')).toContain('1 to-do');
  });

  /** A list read on by whole months, while nothing answers. */
  const unanswered = async () => {
    const card = await mount();
    let answer = () => {};
    gate = new Promise((resolve) => (answer = resolve));
    asked = [];
    return {
      card,
      month: async (after: number) => {
        const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
        scroll(card, days[days.length - 1].dataset.day!);
        await settle(card, after);
      },
      answer: async () => {
        answer();
        gate = null;
        await settle(card, REST);
      },
    };
  };

  it('is asked for as others come, but at once where a reader rests', async () => {
    const { card, month, answer } = await unanswered();
    // Past four months without a stop: the first two of them alone.
    for (let each = 0; each < 4; each += 1) await month(16);
    expect(asked).toEqual(['2026-11-30', '2026-12-28']);
    // The one rested on, though nothing has answered yet.
    await settle(card, REST);
    expect(asked.slice(2)).toEqual(['2027-03-01']);
    const day = seen(card)[1]!;
    await answer();
    expect(words(dayOf(card, day))).toContain(`Swim ${day}`);
    // Then those on either side of it.
    expect(asked.slice(3).sort()).toEqual(['2027-02-01', '2027-03-29']);
  });

  it('has at most four others on their way beside the one rested on', async () => {
    const { card, month, answer } = await unanswered();
    for (let each = 0; each < 6; each += 1) await month(250);
    expect(asked).toHaveLength(5);
    const day = seen(card)[1]!;
    expect(words(dayOf(card, day))).toContain('Loading');
    await answer();
    expect(words(dayOf(card, day))).toContain(`Swim ${day}`);
  });

  it('leaves the list where none of its calendars could be loaded, and says so beside it', async () => {
    const card = await mount();
    answers = false;
    scroll(card, '2026-12-20');
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    expect(list(card)).not.toBeNull();
    expect(words(card.shadowRoot!.querySelector('.fetch-error'))).toContain('Anna');
    expect(words(dayOf(card, '2026-12-20'))).not.toContain('No events');
    // The month before is there still, to go back to.
    scroll(card, '2026-11-20');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-11-20'))).toContain('Swim 2026-11-20');
    expect(card.shadowRoot!.querySelector('.fetch-error')).toBeNull();

    scroll(card, '2026-12-20');
    await settle(card, REST);
    answers = true;
    $(card, '.fetch-error-retry').click();
    await settle(card, 2_000);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
  });

  it('shades the days of its calendars that do', async () => {
    ben = [{ summary: 'Break', start: { date: '2026-12-22' }, end: { date: '2027-01-04' } }];
    const card = await mount({}, 900, {
      profiles: [
        CONFIG.profiles[0],
        { id: 'ben', name: 'Ben', calendars: [{ entity: 'calendar.ben', day_tint: true }] },
      ],
    });
    scroll(card, '2026-11-19');
    await settle(card, REST);
    const shaded = cells(card).filter((cell) => cell.parentElement!.querySelector('.month-tint'));
    // The weeks of the 21st and the 28th.
    expect([keyOf(shaded[0]), shaded.length]).toEqual(['2026-12-21', 14]);
  });

  it('dims what is over by now', async () => {
    // February begins on a Monday, so its page holds no day of January, whose list is its own then.
    vi.setSystemTime(new Date('2027-01-18T12:58:00Z'));
    const card = await mount();
    scroll(card, '2027-02-01');
    await settle(card, REST);
    const over = () => dayOf(card, '2027-01-18').querySelector('.past-event') !== null;
    expect(over()).toBe(false);
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    card.requestUpdate();
    await settle(card);
    expect(over()).toBe(true);
  });

  it('says nothing of its days where it could not be loaded, and keeps what it has', async () => {
    const card = await mount();
    answers = false;
    scroll(card, '2026-11-19');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).not.toContain('No events');

    answers = true;
    await card.refreshEvents();
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
    answers = false;
    await card.refreshEvents();
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
  });

  it('leaves out what the calendar filter hides', async () => {
    const card = await mount({}, 900, {
      toolbar: { show: true, legend: 'menu' },
      profiles: [
        { ...CONFIG.profiles[0], hidden_by_default: true },
        { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
      ],
    });
    scroll(card, '2026-11-19');
    await settle(card);
    expect(words(dayOf(card, '2026-12-20'))).not.toContain('Swim');
    dayOf(card, '2026-12-20').querySelector<HTMLElement>('.calendars-hidden-show')!.click();
    await settle(card);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
  });

  it('is loaded for the weeks as they begin by now', async () => {
    const card = await mount({}, 900, { first_day_of_week: 'system' });
    scroll(card, '2026-11-19');
    await settle(card);
    asked = [];
    card.hass = {
      ...hass(),
      locale: { language: 'en', first_weekday: 'sunday', time_format: '24' },
    } as unknown as Types.Hass;
    await settle(card, REST);
    // The first day in view stays there, in a week that begins the day before.
    expect(seen(card)).toEqual(['November 2026', '2026-11-19', '2026-10-25']);
    scroll(card, '2026-11-20');
    await settle(card, REST);
    expect(asked.sort()).toEqual(['2026-09-27', '2026-11-01', '2026-11-29']);
  });

  it('follows its calendars live, as the page does', async () => {
    pushes = new Map();
    const card = await mount();
    scroll(card, '2026-11-19');
    await settle(card, REST);
    expect([...pushes.keys()].sort()).toEqual(['2026-09-28', '2026-10-26', '2026-11-30']);
    title = 'Piano';
    pushes.get('2026-11-30')!(eventsFrom(Date.UTC(2026, 10, 30), Date.UTC(2027, 0, 11)));
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Piano 2026-12-20');
    expect(words(dayOf(card, '2026-11-20'))).toContain('Swim 2026-11-20');
    // Long after the load that began them, too.
    await settle(card, 10 * 60_000);
    title = 'Choir';
    pushes.get('2026-11-30')!(eventsFrom(Date.UTC(2026, 10, 30), Date.UTC(2027, 0, 11)));
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Choir 2026-12-20');
    // The subscriptions answer, not a request.
    expect(asked).toEqual([]);
    // And end as the list goes.
    for (const heard of widths) heard(500);
    await settle(card, 10_000);
    expect([...pushes.keys()]).toEqual(['2026-10-26']);
  });

  it('is let go once the list goes, and asked for by no card without one that runs on', async () => {
    const card = await mount();
    scroll(card, '2026-11-19');
    await settle(card);
    for (const heard of widths) heard(500);
    await settle(card, REST);
    asked = [];
    await card.refreshEvents();
    expect(asked).toEqual(['2026-10-26']);

    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    for (const [month, width] of [
      [{ scroll: 'off' }, 900],
      [{}, 500],
      [{ mode: 'full_month' }, 900],
    ] as const) {
      document.body.replaceChildren();
      widths = [];
      EventUtils.clearPageStore();
      localStorage.clear();
      asked = [];
      await mount(month, width);
      expect(asked).toEqual(['2026-10-26']);
    }
  });
});

it('lists the day read where the card turns narrow, though its page did not hold it yet', async () => {
  const card = await mount();
  await read(card, '2026-11-19', '2026-12-09');
  for (const heard of widths) heard(500);
  await settle(card, REST);
  expect($(card, '.month-beside')).toBeNull();
  expect(words($(card, '.month-day-list-name'))).toBe('Wednesday, December 9, 2026');
});

it('stands where it was left once a hidden card shows again, or where it was sent meanwhile', async () => {
  const card = await mount();
  await read(card, '2026-11-19', '2026-11-27');
  scroll(card, '2026-11-27', 30);
  await settle(card, REST);
  const hide = async (now: boolean) => {
    hidden = now;
    // A browser may leave both boxes at their start, and says so of the list.
    if (now) {
      list(card).scrollTop = $(card, '.month-track').scrollTop = 0;
      list(card).dispatchEvent(new Event('scroll'));
    }
    for (const heard of widths) heard(900);
    await settle(card, REST);
  };
  const into = (day: string) => list(card).scrollTop - dayOf(card, day).offsetTop;
  const was = seen(card);
  await hide(true);
  await hide(false);
  expect(seen(card)).toEqual(was);
  expect(into('2026-11-27')).toBe(30);

  await hide(true);
  await turn(card, 'next');
  await hide(false);
  expect(seen(card)).toEqual(['December 2026', '2026-12-01', '2026-11-30']);
  expect(into('2026-12-01')).toBe(0);
});

it('asks of its height what the weeks need, not what they were given in a taller card', () => {
  const box = document.createElement('div');
  box.className = 'month-track';
  box.innerHTML = '<div class="month-track-weeks"><div class="month-week"></div></div>';
  const week = box.querySelector<HTMLElement>('.month-week')!;
  let needs = 72;
  const given = () =>
    week.parentElement!.style.getPropertyValue('--calendar-card-month-week-px') === '0px' ? 0 : 79;
  // Its rule is a pixel of it.
  for (const [name, more] of [
    ['scrollHeight', 0],
    ['clientHeight', 0],
    ['offsetHeight', 1],
  ] as const) {
    Object.defineProperty(week, name, { get: () => Math.max(needs, given()) + more });
  }
  Object.defineProperty(box, 'clientHeight', { get: () => 448 });
  expect(weeksLack(box)).toBeLessThanOrEqual(0);
  needs = 90;
  expect(weeksLack(box)).toBe(91 * 6 - 448);
  expect(given()).toBe(79);
});

it('changes at most four times a second for a viewer who asked for less motion', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  const card = await mount();
  const tops = new Set<string>();
  // Six weeks in under half a second.
  for (let day = 19; day <= 60; day += 1) {
    scroll(card, new Date(Date.UTC(2026, 10, day)).toISOString().slice(0, 10));
    await vi.advanceTimersByTimeAsync(10);
    await card.updateComplete;
    tops.add(String($(card, '.month-track').scrollTop));
  }
  expect(tops.size).toBeLessThanOrEqual(3);
  await settle(card, REST);
  expect(seen(card).slice(1)).toEqual(['2026-12-30', '2026-12-07']);
});
