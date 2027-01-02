/**
 * A page for a small month whose list runs on (`month-run.test.ts` and its neighbors): Home Assistant
 * with an event at noon of every day in Anna's calendar, and the sizes happy-dom has none of. A day of
 * the list is 100 px, a week 100 px.
 *
 * Wednesday, November 18, 2026, 10:00 UTC; Mondays first. Names are invented.
 */
import * as HappyDom from 'happy-dom/lib/PropertySymbol.js';
import { afterEach, beforeEach, vi } from 'vitest';

import { swipeAcross } from './arrivals';
import { quickQueries } from './quick-queries';
import type * as Types from '../../src/config/types';
import * as EventUtils from '../../src/utils/events';
import { memoryStorage } from '../memory-storage';
import '../../src/calendar-card-pro';

export interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  updateEvents(force?: boolean): Promise<void>;
  refreshEvents(afterWrite?: number): Promise<void>;
  requestUpdate(): void;
  updateComplete: Promise<boolean>;
  readonly isLoading: boolean;
  readonly _pages: {
    readonly pageShown: string | null;
    readonly pageRequested: string | null;
    readonly dateInView: () => Date | null;
    goToPage(page: null): void;
    goToDay(day: Date): void;
  };
  readonly _drawnRange: { readonly start: Date };
  _newEventDate(): Date;
  _cardSize(view: string): Record<string, string>;
  readonly _month: {
    readonly monthSelectionAway: boolean;
    monthToStart(afresh?: boolean): void;
    dayRead(): { readonly day: Date; readonly item: Element | null } | null;
    bringItem(item: Element): void;
  };
}

export const DAY = 86_400_000;

/** What a test sets of the page, Home Assistant and their sizes, put back before each. */
const fresh = () => ({
  widths: [] as Array<(width: number) => void>,
  /** What Home Assistant was asked for: the first day of each request, in order. */
  asked: [] as string[],
  /** And each of those requests whole, its first day and the one after its last. */
  spans: [] as Array<[from: number, to: number]>,
  /** What every answer waits for. */
  gate: null as Promise<void> | null,
  /** What else is on in Anna's calendar. */
  anna: [] as unknown[],
  /** What is on in Ben's calendar. */
  ben: [] as unknown[],
  /** Whether Home Assistant answers a request at all. */
  answers: true,
  /** The Home Assistant a card is given, where a test has one of its own. */
  given: undefined as Types.Hass | undefined,
  /** How tall a day of the list is, by its date. */
  dayPx: ((): number => 100) as (day: string) => number,
  title: 'Swim',
  /** Whether the card is hidden, as on a tab turned away from, where nothing has a height. */
  hidden: false,
  /** How tall the weeks' box is, and how far down its week a day's marks end. */
  trackPx: 600,
  marksPx: 46,
  /** How far over the box's foot the way back begins. */
  backPx: 33,
  /** How tall that box over a list still is while it grows or folds. */
  growsPx: null as number | null,
  /** How tall the events area is. */
  areaPx: 660,
  /** How tall a week's date and one line of an event are each, where the card may measure them. */
  linePx: 0,
  /** Where each day of the list begins, as last laid out, and what by. */
  laid: null as {
    box: Element;
    px: (day: string) => number;
    by: readonly unknown[];
    tops: Map<string, number>;
  } | null,
  /** Answers a calendar's subscriptions, by the first day each asks for; refused while undefined. */
  pushes: undefined as Map<string, (events: unknown[]) => void> | undefined,
});
export const lab = fresh();

export const eventsFrom = (start: number, end: number) =>
  Array.from({ length: Math.round((end - start) / DAY) }, (_day, index) => {
    const day = new Date(start + index * DAY).toISOString().slice(0, 10);
    return {
      summary: `${lab.title} ${day}`,
      start: { dateTime: `${day}T12:00:00Z` },
      end: { dateTime: `${day}T13:00:00Z` },
    };
  });

export const hass = (): Types.Hass =>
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
        if (!lab.pushes || message.type !== 'calendar/event/subscribe') {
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
        lab.pushes.set(new Date(start).toISOString().slice(0, 10), push);
        void Promise.resolve().then(() => push(eventsFrom(start, end)));
        const key = new Date(start).toISOString().slice(0, 10);
        return Promise.resolve(() => lab.pushes?.delete(key));
      },
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    localize: (key: string) => key,
    callApi: async (_method: string, path: string) => {
      const params = new URL(path, 'http://ha').searchParams;
      const [start, end] = ['start', 'end'].map((each) => Date.parse(params.get(each)!));
      // Those of the days asked for, as Home Assistant answers.
      const within = (events: unknown[]) =>
        (events as Array<Record<'start' | 'end', { date?: string; dateTime?: string }>>).filter(
          (event) => {
            const [from, to] = [event.start, event.end].map((at) =>
              Date.parse(at.dateTime ?? at.date!),
            );
            return from < end && to > start;
          },
        );
      if (path.includes('calendar.ben')) return within(lab.ben);
      lab.asked.push(new Date(start).toISOString().slice(0, 10));
      lab.spans.push([start / DAY, end / DAY]);
      await lab.gate;
      if (!lab.answers) throw new Error('unreachable');
      return [...eventsFrom(start, end), ...within(lab.anna)];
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
/** Whether an element has a class, asked for its size hundreds of times in one draw. */
const has = (element: Element, name: string) =>
  ` ${element.getAttribute('class') ?? ''} `.includes(` ${name} `);
/** A day without boxes is as tall as it was told to be, whatever it holds by now. */
const dayHigh = (day: HTMLElement): number =>
  day.hasAttribute('data-rests')
    ? Number(/calc\(([\d.]+)px/.exec(day.style.height)![1])
    : lab.dayPx(day.dataset.day!);
export const heightOf = (element: HTMLElement): number => {
  if (lab.hidden) return 0;
  if (has(element, 'content-container')) return lab.areaPx;
  if (element.dataset.probe) return lab.linePx;
  if (has(element, 'month-days-day')) return dayHigh(element);
  if (has(element, 'month-week')) return Math.floor(lab.trackPx / 6);
  if (has(element, 'month-track')) {
    return element.closest('.month-under') ? (lab.growsPx ?? overPx(element)) : lab.trackPx;
  }
  if (has(element, 'month-track-weeks')) {
    return element.closest('.month-under') ? 100 * element.childElementCount : 0;
  }
  return HEIGHTS.find(([selector]) => element.matches(selector))?.[1] ?? 0;
};

const GIVEN = ['offsetHeight', 'offsetWidth', 'offsetTop', 'clientHeight', 'scrollHeight'] as const;
const originals = GIVEN.map(
  (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
);

/** Gives every test of a file that page. */
export function setUpLab(): void {
  const { getComputedStyle } = window;
  let slow = () => {};
  /**
   * happy-dom's own window, behind the global one. Its `Animation` ends on that window's timers,
   * which fake timers don't replace, so a glide's `finished` came in real time: still running on a
   * fast machine, over on a slow one, and the next scroll counted as momentum or as a hand by it.
   */
  const inner = (
    document as unknown as Record<symbol, Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'>>
  )[HappyDom.window];
  const timers = { setTimeout: inner.setTimeout, clearTimeout: inner.clearTimeout };
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(inner, {
      setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
      clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    });
    vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(heard: (entries: unknown[]) => void) {
          lab.widths.push((width) => heard([{ target: document.body, contentRect: { width } }]));
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    EventUtils.clearPageStore();
    Object.assign(lab, fresh());
    // No rule of the card's counts here, and happy-dom reads all of them for every style asked for,
    // which with a month's list is a third of each draw.
    slow = quickQueries();
    window.getComputedStyle = (element) => (element as HTMLElement).style;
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
      if (has(this, 'month-track-weeks')) {
        return 100 * Number(this.style.getPropertyValue('--calendar-card-month-from')) - 1;
      }
      if (has(this, 'month-week') && this.closest('.month-track')) {
        return 100 * [...this.parentElement!.children].indexOf(this);
      }
      if (!has(this, 'month-days-day')) return 0;
      const box = this.closest<HTMLElement>('.month-days')!;
      const days = box.firstElementChild!.children;
      const lead = box.style.getPropertyValue('--calendar-card-month-days-lead');
      const ends = [days[0], days[days.length - 1]].map(
        (month) => (month.firstElementChild as HTMLElement).dataset.day,
      );
      const rests = box.querySelectorAll('[data-rests]').length;
      const by = [lead, ...ends, lab.hidden, rests];
      if (
        lab.laid?.box !== box ||
        lab.laid.px !== lab.dayPx ||
        !by.every((each, at) => each === lab.laid!.by[at])
      ) {
        lab.laid = { box, px: lab.dayPx, by, tops: new Map() };
        let top = parseFloat(lead) || 0;
        for (const day of box.querySelectorAll<HTMLElement>('.month-days-day')) {
          lab.laid.tops.set(day.dataset.day!, top);
          top += lab.hidden ? 0 : dayHigh(day);
        }
      }
      return (lab.laid.tops.get(this.dataset.day!) ?? 0) + (parseFloat(this.style.top) || 0);
    });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (has(this, 'month-narrow-marks')) return { top: 40, bottom: lab.marksPx } as DOMRect;
      if (has(this, 'month-return'))
        return { top: lab.trackPx - lab.backPx, height: 32 } as DOMRect;
      const height = heightOf(this as HTMLElement);
      return { top: 0, bottom: height, height, width: height > 0 ? 300 : 0, left: 0 } as DOMRect;
    });
  });

  afterEach(() => {
    document.body.replaceChildren();
    window.getComputedStyle = getComputedStyle;
    slow();
    vi.restoreAllMocks();
    for (const [name, original] of originals) {
      if (original) Object.defineProperty(HTMLElement.prototype, name, original);
      else Reflect.deleteProperty(HTMLElement.prototype, name);
    }
    vi.unstubAllGlobals();
    Object.assign(inner, timers);
    vi.useRealTimers();
  });
}

export const settle = async (card: CardUnderTest, after = 0) => {
  await vi.advanceTimersByTimeAsync(after);
  for (let turn = 0; turn < 4; turn += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
};
/** Long enough for a scroll to rest and the page to go along. */
export const REST = 450;

export const CONFIG = {
  config_version: 8,
  view: 'month',
  first_day_of_week: 'monday',
  toolbar: { show: true },
  // Told to take the height a month needs, as every card from before v8 is.
  card_height: 'auto',
  profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
};

export async function mount(
  month: Record<string, unknown> = {},
  width = 900,
  rest: Record<string, unknown> = {},
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({ ...CONFIG, month: { mode: 'day_list', ...month }, ...rest });
  card.hass = lab.given ?? hass();
  document.body.appendChild(card);
  await settle(card);
  for (const heard of lab.widths) heard(width);
  await settle(card);
  return card;
}

export const $ = <T extends HTMLElement>(card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector)!;
export const list = (card: CardUnderTest) => $(card, '.month-days');
export const dayOf = (card: CardUnderTest, day: string) =>
  $(card, `.month-days-day[data-day="${day}"]`);
export const words = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
export const keyOf = (cell: Element) =>
  new Date((cell as unknown as { calendarCardMonthCell: number }).calendarCardMonthCell)
    .toISOString()
    .slice(0, 10);
export const cells = (card: CardUnderTest, selector = '.month-day') => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(`.month-track ${selector}`),
];
export const cellOf = (card: CardUnderTest, day: string) =>
  cells(card).find((cell) => keyOf(cell) === day)!;

/** What a reader sees: the month named, the day marked, and the first day of the weeks in view. */
export const seen = (card: CardUnderTest) => {
  const from = Number(
    $(card, '.month-track-weeks').style.getPropertyValue('--calendar-card-month-from'),
  );
  // The week mostly in view, as weeks may rest part of one on top (backlog item 1077).
  const row = Math.round($(card, '.month-track').scrollTop / 100) - from;
  return [
    words($(card, '.toolbar-month-text')),
    cells(card, '.month-selected').map(keyOf).join(),
    keyOf(cells(card)[row * 7]),
  ];
};

/** A reader's scroll to a day, or a way into it, which the card hears. */
export const scroll = (card: CardUnderTest, day: string, into = 0) => {
  list(card).scrollTop = dayOf(card, day).offsetTop + into;
  list(card).dispatchEvent(new Event('scroll'));
};
/** Fingers coming onto something or leaving it, each by its number. */
export const finger = (
  on: Element,
  type: 'touchstart' | 'touchend' | 'touchcancel',
  ...ids: number[]
) =>
  on.dispatchEvent(
    Object.assign(new Event(type, { bubbles: true }), {
      changedTouches: ids.map((identifier) => ({ identifier, target: on })),
    }),
  );
/** Reads day after day, as a slow scroll does. */
export const read = async (card: CardUnderTest, from: string, to: string) => {
  const step = from < to ? DAY : -DAY;
  for (let at = Date.parse(from); at !== Date.parse(to) + step; at += step) {
    scroll(card, new Date(at).toISOString().slice(0, 10));
    await settle(card, 16);
  }
};
export const press = async (card: CardUnderTest, day: string) => {
  const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
  const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
  const cell = cellOf(card, day);
  cell.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  cell.dispatchEvent(new PointerEvent('pointerup', pointer));
  cell.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  // The tile sets out a frame before the card draws (`TileTrace.press`).
  await settle(card, 170);
};
export const turn = async (card: CardUnderTest, to: 'previous' | 'home' | 'next', after = REST) => {
  const at = { previous: 0, home: 1, next: 2 }[to];
  card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment')[at].click();
  await settle(card, after);
};
/** A finger's swipe to the left over the days, which turns to the next page. */
export const swipeOn = async (card: CardUnderTest, after = REST) => {
  swipeAcross(card.shadowRoot!.querySelector('.content-container')!, 500, 330);
  await settle(card, after);
};
export const key = async (card: CardUnderTest, name: string) => {
  (card.shadowRoot!.activeElement as HTMLElement).dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true, cancelable: true }),
  );
  await settle(card);
};
