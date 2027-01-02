/**
 * List's columns as they scroll on without an end (`scroll`), on the card itself: what
 * stands first, that nothing in view moves for what comes in elsewhere, that the card's page follows
 * the reader, how far the search for events goes, and which cards keep to pages.
 *
 * How a column is filled is `columns-flow.test.ts`'s, the columns kept to pages
 * `list-columns-card.test.ts`'s. That a swipe is never written over was checked in Chromium and WebKit.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { recordArrivals } from './helpers/arrivals';
import { layOut, resetSize, rowsIn, size } from './helpers/columns-layout';
import { watchDraws } from './helpers/draws';
import { holdView } from './helpers/relay-held';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

// Two columns on a card 960px wide, whatever the default.
vi.mock('../src/config/view', async (load) => ({
  ...(await load<typeof import('../src/config/view')>()),
  columnListWidth: () => size.column,
}));

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

interface Card extends HTMLElement {
  readonly _calendarFilter: { setAllCalendars(shown: boolean): void };
  setConfig(config: unknown): void;
  hass: unknown;
  readonly updateComplete: Promise<boolean>;
  requestUpdate(): void;
  refreshEvents(): Promise<void>;
  fitToWidth(width: number): void;
  readonly _pages: {
    pageRequested: string | null;
    goToPickedDate(day: string): void;
  };
  readonly _switcher: { chooseLayout(view: string, side?: undefined, mode?: string): void };
}

/** Wednesday, June 17, 2026. */
const NOW = new Date(2026, 5, 17, 6, 0);

const pad = (part: number) => String(part).padStart(2, '0');
const keyOf = (day: Date) =>
  `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

/** What a day holds, by its date and calendar: titles, each 50px, or as many as `@…` says. */
let onDay: (date: string, whose?: string) => ReadonlyArray<string> = () => [];
/** Whether a day's items begin at the same time. */
let together = false;
/** All-day events of more than one day: their first day, the one after their last, and whose. */
let trips: ReadonlyArray<readonly [from: string, to: string, whose?: string]> = [];
/** Every request, by its first day and how many it asks for. */
let asked: string[] = [];
/** Whether a request fails, by its first day, the one after its last, and whose it is. */
let fails: (from: string, to: string, whose: string) => boolean = () => false;
/** What every answer waits for. */
let line: Promise<void> | null = null;
/** What one waits for besides, by its first day, the one after its last, and whose it is. */
let waits: (from: string, to: string, whose: string) => Promise<void> | null = () => null;
/** How many requests are on their way, and the most that were at once. */
let underWay = { now: 0, most: 0 };
let restore = () => {};

function answer(from: Date, to: Date, whose: string): Types.CalendarEventData[] {
  const events: Types.CalendarEventData[] = [];
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (; day < to; day.setDate(day.getDate() + 1)) {
    const date = keyOf(day);
    onDay(date, whose).forEach((summary, at) => {
      const start = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        8,
        together ? 0 : at,
      );
      events.push({
        summary,
        uid: `${date} ${summary}`,
        start: { dateTime: start.toISOString() },
        end: { dateTime: new Date(start.getTime() + 3_600_000).toISOString() },
      });
    });
  }
  for (const [start, end, its = 'anna'] of trips) {
    if (its === whose && new Date(`${end}T00:00`) > from && new Date(`${start}T00:00`) < to) {
      events.push({
        summary: 'Trip',
        uid: `trip ${start}`,
        start: { date: start },
        end: { date: end },
      });
    }
  }
  return events;
}

const hass = () => ({
  states: {
    'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} },
    'calendar.ben': {
      entity_id: 'calendar.ben',
      state: 'off',
      attributes: { friendly_name: 'Ben' },
    },
  },
  connection: {
    connected: true,
    subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
    subscribeEvents: async () => () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
  locale: { language: 'en' },
  translationMetadata: { translations: { en: { isRTL: false } } },
  language: 'en',
  user: { id: 'me' },
  callApi: async (_method: string, path: string) => {
    const [whose, search] = path.replace('calendars/calendar.', '').split('?');
    const query = new URLSearchParams(search);
    const [from, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    asked.push(`${keyOf(from)}+${Math.round((to.getTime() - from.getTime()) / 86_400_000)}`);
    underWay = { now: underWay.now + 1, most: Math.max(underWay.most, underWay.now + 1) };
    await line;
    await waits(keyOf(from), keyOf(to), whose);
    underWay.now -= 1;
    if (fails(keyOf(from), keyOf(to), whose)) throw new Error('no answer');
    return answer(from, to, whose);
  },
  localize: (key: string) => key,
});

async function settle(card: Card, ms = 0): Promise<void> {
  for (let round = 0; round < 12; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
  if (ms === 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle(card);
}

/** Waits for something the card comes to by itself, however long this machine takes over it. */
async function until(card: Card, isSo: () => boolean): Promise<void> {
  const end = performance.now() + 10_000;
  while (!isSo() && performance.now() < end) await settle(card, 5);
}

const configOf = (list: object, more: object) => ({
  type: 'custom:calendar-card-pro-dev',
  config_version: 8,
  profiles: [{ calendars: ['calendar.anna'] }],
  view: 'agenda',
  days_to_show: 4,
  event_gap: 0,
  toolbar: { show: true, view_switcher: false },
  // As tall as its days: a height has a List and a Summary scroll on as well, not its columns alone.
  card_height: 'auto',
  agenda: { list: { columns: 2, ...list } },
  ...more,
});

async function mount(list: object = {}, more: object = {}, given: object = hass()): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig(configOf(list, more));
  card.hass = given;
  document.body.append(card);
  // The columns around those in view are drawn once the browser has painted.
  await settle(card, 5);
  return card;
}

const area = (card: Card) => card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;
const runs = (card: Card) => card.shadowRoot!.querySelector('ha-card')!.matches('.columns-run');

/** Two columns: how wide each is, and from one to the next. */
const STEP = (960 - 8 - 2 * 16 - 48) / 2 + 16;

/** The columns drawn by their place on the track: each day's date and items, `*` where it goes on. */
function track(card: Card): Map<number, string> {
  const list = area(card).querySelector<HTMLElement>('.list-columns')!;
  let at = Math.round((parseFloat(list.style.marginInlineStart) || 0) / STEP);
  const columns = new Map<number, string[]>([[at, []]]);
  for (const each of list.children) {
    if (each.classList.contains('list-break')) columns.set((at += 1), []);
    if (each.classList.contains('list-note'))
      columns.get(at)!.push(`“${each.textContent!.trim()}”`);
    if (!each.classList.contains('list-part')) continue;
    const day = each.querySelector('.day')!.textContent!.trim();
    const month = each.querySelector('.month')?.textContent?.trim() ?? '';
    columns
      .get(at)!
      .push(`${day}${month}${each.querySelector('.date-again') ? '*' : ''}:${rowsIn(each).length}`);
  }
  return new Map([...columns].map(([number, parts]) => [number, parts.join(' ')]));
}

/** The columns in view, the first of them first. */
function inView(card: Card): string[] {
  const first = Math.round(area(card).scrollLeft / STEP);
  const columns = track(card);
  return [first, first + 1].map((at) => columns.get(at) ?? '');
}

/** Scrolls the columns by a hand to so many from where they are, and lets them come to rest or not. */
async function scroll(card: Card, by: number, rests = true): Promise<void> {
  const box = area(card);
  const steps = Math.ceil(Math.abs(by) / 2);
  for (let step = 0; step < steps; step += 1) {
    box.dispatchEvent(new Event('wheel'));
    box.scrollLeft += (by / steps) * STEP;
    box.dispatchEvent(new Event('scroll'));
    await settle(card);
  }
  if (rests) await settle(card, 400);
}

/** Presses ‹ (0), the home button (1) or › (2). */
async function turn(card: Card, segment: 0 | 1 | 2): Promise<void> {
  card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment')[segment].click();
  await settle(card, 20);
}

const heading = (card: Card) =>
  card.shadowRoot!.querySelector('.toolbar-month-text')!.textContent!.replace(/\s+/g, ' ').trim();

/** So many items on every day. */
const each = (count: number) => () => Array.from({ length: count }, (_item, at) => `Item ${at}`);

/** Days of many heights, so that a column cut from its end holds other rows than one cut from its start. */
const uneven = (date: string, more = 0) => {
  const day = Number(date.slice(-2));
  const count = ((day * 7) % 6) + more;
  return Array.from({ length: count }, (_i, at) => `Item @${50 + ((day * 37 + at * 53) % 90)}`);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  resetSize();
  localStorage.clear();
  EventUtils.clearPageStore();
  together = false;
  onDay = each(4);
  trips = [];
  asked = [];
  fails = () => false;
  line = null;
  waits = () => null;
  underWay = { now: 0, most: 0 };
  restore = layOut();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

//-----------------------------------------------------------------------------

describe('columns that scroll on', () => {
  it('open on the card’s start, with more on either side', async () => {
    const card = await mount();
    expect(runs(card)).toBe(true);
    expect(inView(card)).toEqual(['17Jun:4 18Jun:4', '19Jun:4 20Jun:4']);
    const columns = [...track(card).values()];
    expect(columns).toContain('15Jun:4 16Jun:4');
    expect(columns).toContain('25Jun:4 26Jun:4');
    expect(card._pages.pageRequested).toBeNull();
  });

  it('have the list to themselves in a height it is given, until a viewer picks List', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.matches('.content-container') ? 500 : 0;
      },
    });
    onTestFinished(() => void Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight'));
    const card = await mount({}, { card_height: '600px' });
    const down = () => area(card).querySelector('.days-run') !== null;
    expect([runs(card), down()]).toEqual([true, false]);
    card._switcher.chooseLayout('list', undefined, 'list');
    await settle(card, 50);
    expect([runs(card), down()]).toEqual([false, true]);
    card._switcher.chooseLayout('list', undefined, 'column_list');
    await settle(card, 50);
    expect([runs(card), down()]).toEqual([true, false]);
  });

  it('go as far as they are scrolled to before they are, which a browser would cut short', async () => {
    const at: Array<readonly [to: number, end: number]> = [];
    const own = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollLeft')!;
    vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation(function (
      this: Element,
      to: number,
    ) {
      const reach = this.querySelector<HTMLElement>('.list-reach');
      if (reach) at.push([to, parseFloat(reach.style.insetInlineStart)]);
      own.set!.call(this, to);
    });
    await mount();
    expect(at.length).toBeGreaterThan(0);
    for (const [to, end] of at) expect(end).toBeGreaterThanOrEqual(to + size.width - 1);
  });

  it('have a page turned to said, and one scrolled to not, without a draw to have it heard again', async () => {
    const card = await mount();
    const { draws, heard, mode } = watchDraws(card);
    await turn(card, 2);
    expect(heard().length).toBeGreaterThan(0);
    for (const says of heard()) expect(says).toMatch(/: said$/);
    await settle(card, 1_100);
    heard().length = 0;
    await scroll(card, 1);
    expect(heard().length).toBeGreaterThan(0);
    for (const says of heard()) expect(says).toMatch(/: unsaid$/);
    expect(mode()).toBe('off');
    const before = draws();
    await settle(card, 1_100);
    expect([mode(), draws()]).toEqual(['polite', before]);
  });

  it('have a page said that waited for its days', async () => {
    const card = await mount();
    let arrive = () => {};
    line = new Promise((resolve) => (arrive = resolve));
    const { heard } = watchDraws(card);
    // On to the last day known, and once more than that.
    let before = -1;
    for (let press = 0; press < 40 && heard().length > before; press += 1) {
      before = heard().length;
      await turn(card, 2);
    }
    expect(heard().length).toBe(before);
    line = null;
    arrive();
    await settle(card, 50);
    expect(heard().length).toBeGreaterThan(before);
    for (const says of heard()) expect(says).toMatch(/: said$/);
  });

  it('show no fewer and no more days for `days_to_show`', async () => {
    const drawn = async (days: number) => {
      const card = await mount({}, { days_to_show: days });
      return [inView(card), area(card).querySelector<HTMLElement>('.list-columns')!.style.height];
    };
    expect(await drawn(1)).toEqual(await drawn(30));
  });

  it('go on past every load, each day in one place and none left out', async () => {
    const card = await mount();
    let last = new Date(2026, 5, 17);
    for (let round = 0; round < 12; round += 1) {
      for (const column of inView(card)) {
        for (const day of column.split(' ')) {
          expect(day).toBe(`${last.getDate()}${last.toLocaleString('en', { month: 'short' })}:4`);
          last = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
        }
      }
      await scroll(card, 2, false);
    }
    expect(last.getTime()).toBeGreaterThan(new Date(2026, 7, 1).getTime());
    // Only what was not held yet is asked for.
    const days = asked.flatMap((each) => {
      const [from, count] = each.split('+');
      const day = new Date(`${from}T00:00`);
      return Array.from({ length: Number(count) }, (_day, at) =>
        keyOf(new Date(day.getFullYear(), day.getMonth(), day.getDate() + at)),
      );
    });
    expect(new Set(days).size).toBe(days.length);
  });

  it('have the card’s page follow them at rest, and the heading at once', async () => {
    const card = await mount();
    await scroll(card, 8, false);
    expect(heading(card)).toBe('July 2026');
    await settle(card, 220);
    expect(card._pages.pageRequested).toBe('2026-07-03');
    await turn(card, 1);
    expect(card._pages.pageRequested).toBeNull();
    expect(inView(card)[0]).toBe('17Jun:4 18Jun:4');
  });

  it('turn by the columns in view, back past the start as well', async () => {
    const card = await mount();
    await turn(card, 2);
    expect(inView(card)).toEqual(['21Jun:4 22Jun:4', '23Jun:4 24Jun:4']);
    await turn(card, 0);
    await turn(card, 0);
    expect(inView(card)).toEqual(['13Jun:4 14Jun:4', '15Jun:4 16Jun:4']);
    expect(card._pages.pageRequested).toBe('2026-06-13');
  });

  it('have the days again that the card’s page has left, where no other load holds them', async () => {
    // One column in view and a week on the page: nothing after it is loaded before › goes on.
    size.width = 520;
    onDay = each(5);
    const card = await mount({}, { days_to_show: 7, show_past_events: true });
    await settle(card, 250);
    const [start] = inView(card);
    expect(start).toMatch(/^17Jun:/);
    await turn(card, 2);
    await settle(card, 250);
    expect(inView(card)[0]).not.toBe(start);
    const count = asked.length;
    await turn(card, 0);
    await settle(card, 250);
    expect(inView(card)[0]).toBe(start);
    expect(asked.length).toBe(count);
    // They are heard from again as any others are.
    onDay = each(4);
    await card.refreshEvents();
    await settle(card, 250);
    expect(said(card)).toContain('17Jun:4');
  });

  it('have the start as it was last heard from, back there after a refresh', async () => {
    size.width = 520;
    const [first, second] = ['2026-06-17', '2026-06-23'];
    let moved = false;
    onDay = (date, whose) => {
      if (whose === 'ben') return date === first ? ['Ben'] : [];
      const own = Array.from({ length: 5 }, (_item, at) => `${date.slice(-2)} ${at}`);
      return moved
        ? date === first
          ? own.slice(1)
          : date === second
            ? [...own, '17 0']
            : own
        : own;
    };
    const card = await mount(
      {},
      {
        ...BOTH,
        days_to_show: 7,
        show_past_events: true,
        toolbar: { show: true, view_switcher: false },
      },
    );
    await settle(card, 250);
    await turn(card, 2);
    await settle(card, 250);
    moved = true;
    fails = (_from, _to, whose) => whose === 'ben';
    await card.refreshEvents();
    await settle(card, 250);
    const has = () => {
      const { events } = card as unknown as { events: Types.CalendarEventData[] };
      return events.filter(({ summary }) => summary === '17 0').map(({ uid }) => uid);
    };
    await turn(card, 0);
    await settle(card, 250);
    expect(card._pages.pageRequested).toBeNull();
    expect(has()).toEqual([`${second} 17 0`]);
    // And Retry is there while Ben still fails.
    const retry = card.shadowRoot!.querySelector('.fetch-error-retry');
    expect(retry?.getAttribute('aria-label')).toBe('Retry, Ben');
    // Asked for once, and there for the next time.
    const count = asked.length;
    await turn(card, 2);
    await turn(card, 0);
    await settle(card, 250);
    expect(asked.length).toBe(count);
  });

  it.each(['moved', 'deleted'])(
    'keep what a refresh said of an event %s, as the start fails',
    async (how) => {
      size.width = 520;
      let changed = false;
      onDay = (date) => {
        const own = Array.from({ length: 5 }, (_item, at) => `${date.slice(-2)} ${at}`);
        if (!changed) return own;
        if (date === '2026-06-17') return own.slice(1);
        return date === '2026-06-23' && how === 'moved' ? [...own, '17 0'] : own;
      };
      const card = await mount({}, { days_to_show: 7, show_past_events: true });
      await settle(card, 250);
      await turn(card, 2);
      await settle(card, 250);
      changed = true;
      vi.setSystemTime(new Date(+NOW + 1000));
      await card.refreshEvents();
      await settle(card, 250);
      fails = () => true;
      await turn(card, 0);
      await settle(card, 250);
      const has = () => {
        const { _run: run } = (
          card as unknown as { _listColumns: { _run: { heldEvents: Types.CalendarEventData[] } } }
        )._listColumns;
        return run.heldEvents.filter(({ summary }) => summary === '17 0').map(({ uid }) => uid);
      };
      const now = how === 'moved' ? ['2026-06-23 17 0'] : [];
      const retry = () => card.shadowRoot!.querySelector<HTMLElement>('.fetch-error-retry');
      expect(card._pages.pageRequested).toBeNull();
      expect(inView(card)[0]).toMatch(/^17Jun:4/);
      expect(has()).toEqual(now);
      expect(retry()).not.toBeNull();
      fails = () => false;
      retry()!.click();
      await settle(card, 250);
      expect(has()).toEqual(now);
      expect(retry()).toBeNull();
    },
  );

  it('have another mode open on the day come back to, while the start is still asked for', async () => {
    size.width = 520;
    onDay = each(5);
    const card = await mount(
      {},
      {
        days_to_show: 7,
        show_past_events: true,
        agenda: { mode: 'column_list', modes: ['column_list', 'summary'] },
        toolbar: { show: true, view_switcher: false, mode_button: true },
      },
    );
    await settle(card, 250);
    await turn(card, 2);
    await settle(card, 250);
    expect(card._pages.pageRequested).not.toBeNull();
    await card.refreshEvents();
    await settle(card, 250);
    let come = () => {};
    line = new Promise<void>((resolve) => (come = resolve));
    await turn(card, 0);
    await settle(card, 250);
    const root = card.shadowRoot!;
    root.querySelector<HTMLElement>('.mode-button')!.click();
    await settle(card);
    root.querySelector<HTMLElement>('.mode-menu [data-mode="summary"]')!.click();
    await settle(card, 50);
    const first = () => root.querySelector('.summary-day .day')?.textContent?.trim();
    expect(first()).toBe('17');
    line = null;
    come();
    await settle(card, 250);
    expect(first()).toBe('17');
    expect(card._pages.pageRequested).toBeNull();
  });

  it('stay where a reader goes on to while the start is asked for', async () => {
    size.width = 520;
    onDay = each(5);
    const card = await mount({}, { days_to_show: 7, show_past_events: true });
    await settle(card, 250);
    await turn(card, 2);
    await settle(card, 250);
    await card.refreshEvents();
    await settle(card, 250);
    let come = () => {};
    line = new Promise<void>((resolve) => (come = resolve));
    await turn(card, 0);
    await settle(card, 250);
    expect(inView(card)[0]).toMatch(/^17Jun:/);
    await scroll(card, 2);
    const stood = inView(card);
    expect(stood[0]).not.toMatch(/^17Jun:/);
    line = null;
    come();
    await settle(card, 250);
    expect(inView(card)).toEqual(stood);
  });

  it('put a day picked first', async () => {
    const card = await mount();
    card._pages.goToPickedDate('2026-10-05');
    await settle(card, 20);
    expect(inView(card)).toEqual(['5Oct:4 6Oct:4', '7Oct:4 8Oct:4']);
    await turn(card, 0);
    expect(inView(card)).toEqual(['1Oct:4 2Oct:4', '3Oct:4 4Oct:4']);
  });

  it('take ← and →, and Home to the start', async () => {
    const card = await mount();
    const press = async (key: string) => {
      area(card).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }),
      );
      await settle(card, 20);
    };
    await press('ArrowRight');
    expect(inView(card)[0]).toBe('19Jun:4 20Jun:4');
    await press('ArrowLeft');
    await press('ArrowLeft');
    expect(inView(card)[0]).toBe('15Jun:4 16Jun:4');
    await press('Home');
    expect(inView(card)[0]).toBe('17Jun:4 18Jun:4');
  });

  it('take each ← and → of a key held, however little of the last one is seen', async () => {
    const card = await mount();
    // Every slide is still where it began as the next key comes.
    let away = 0;
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        readonly m41 = away;
      },
    );
    const had = Element.prototype.animate;
    onTestFinished(() => {
      Element.prototype.animate = had;
      vi.unstubAllGlobals();
    });
    Element.prototype.animate = function (this: Element, frames) {
      const { style } = this as HTMLElement;
      const { transform } = (frames as Keyframe[])[0];
      away = Number.parseFloat(String(transform).split('(')[1]) || 0;
      style.transform = String(transform);
      const cancel = () => style.removeProperty('transform');
      const slide = { playState: 'running', effect: { target: this }, cancel };
      return slide as unknown as Animation;
    };
    const press = async (...keys: string[]) => {
      for (const key of keys) {
        area(card).dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }),
        );
        await settle(card, 3);
      }
    };
    await press('ArrowRight', 'ArrowRight', 'ArrowRight');
    expect(inView(card)[0]).toBe('23Jun:4 24Jun:4');
    await press('ArrowRight', 'ArrowLeft', 'ArrowLeft');
    expect(inView(card)[0]).toBe('21Jun:4 22Jun:4');
  });

  it('go along with midnight at the start, and stay elsewhere', async () => {
    const card = await mount();
    const midnight = async (day: number) => {
      vi.setSystemTime(new Date(2026, 5, day, 0, 1));
      card.requestUpdate();
      await settle(card, 5);
    };
    await midnight(18);
    expect(inView(card)[0]).toBe('18Jun:4 19Jun:4');
    await turn(card, 2);
    const read = inView(card);
    await midnight(19);
    expect(inView(card)).toEqual(read);
  });
});

describe('the day the card opens on', () => {
  it('starts a column whichever way it is come to', async () => {
    onDay = (date) => each((Number(date.slice(-2)) * 7) % 6)();
    const card = await mount();
    card._pages.goToPickedDate('2026-07-14');
    await settle(card, 20);
    const day = () => inView(card).find((column) => column.includes('17Jun:'));
    for (let round = 0; round < 12 && !day(); round += 1) await scroll(card, -2, false);
    expect(day()).toMatch(/^17Jun:/);
  });
});

describe('what is in view', () => {
  it('is cut as it was read, going back, whatever comes and goes before it', async () => {
    onDay = (date) => uneven(date);
    const card = await mount();
    for (let round = 0; round < 3; round += 1) await turn(card, 0);
    const read = inView(card);
    const first = `2026-0${read[0].includes('May') ? 5 : 6}-${pad(parseInt(read[0], 10))}`;
    for (const more of [2, 0, 5]) {
      onDay = (date) => uneven(date, date < first ? more : 0);
      await card.refreshEvents();
      await settle(card, 5);
      expect(inView(card)).toEqual(read);
    }
  });

  it('moves for no day that comes in on either side', async () => {
    onDay = (date) => uneven(date);
    const card = await mount();
    const box = area(card);
    let seen = 0;
    // Under a hand all the way, over everything that is loaded meanwhile.
    for (const by of [2, 2, 2, 2, -2, -2, -2, -2, -2, -2, -2, -2, 1, 1, 6, -9, 3]) {
      box.dispatchEvent(new Event('wheel'));
      box.scrollLeft += by * STEP;
      const before = inView(card);
      box.dispatchEvent(new Event('scroll'));
      await settle(card, 5);
      for (const [at, column] of inView(card).entries()) {
        if (before[at]) expect(column).toBe(before[at]);
        if (before[at]) seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('stays as a column comes in before it that is taller than it was taken for', async () => {
    onDay = (date) => uneven(date);
    const card = await mount();
    let answers = () => {};
    line = new Promise((resolve) => (answers = resolve));
    // Back past everything there is, but for one column.
    const waits = () => inView(card)[0].startsWith('“Loading');
    for (let step = 0; step < 40 && !waits(); step += 1) await scroll(card, -1, false);
    const [, read] = inView(card);
    expect(read).toMatch(/^\d/);
    answers();
    await settle(card, 5);
    expect(waits()).toBe(false);
    expect(inView(card)[1]).toBe(read);
  });

  it('stays while events before it come, go and are renamed', async () => {
    const card = await mount();
    await turn(card, 2);
    const read = inView(card);
    for (const count of [1, 9, 0, 4]) {
      onDay = (date) => each(date < '2026-06-20' ? count : 4)();
      await card.refreshEvents();
      await settle(card, 5);
      expect(inView(card)).toEqual(read);
      expect(area(card).scrollLeft % STEP).toBe(0);
    }
  });

  it('keeps the row read on its day as items come in before it there', async () => {
    onDay = (date) => each(date === '2026-06-17' ? 24 : 4)();
    const card = await mount();
    await scroll(card, 1);
    const first = () => {
      const [column] = inView(card);
      const list = [...area(card).querySelectorAll('.list-part')];
      return [column.split(' ')[0], list.length > 0];
    };
    expect(first()[0]).toMatch(/^17Jun\*/);
    const title = () => {
      const number = Math.round(area(card).scrollLeft / STEP);
      const parts = [...track(card).keys()].indexOf(number);
      let at = 0;
      for (const each of area(card).querySelector('.list-columns')!.children) {
        if (each.classList.contains('list-break')) at += 1;
        else if (at === parts) return each.querySelector('.event-title')?.textContent?.trim();
      }
      return undefined;
    };
    const read = title();
    onDay = (date) => (date === '2026-06-17' ? ['New 0', 'New 1', ...each(24)()] : each(4)());
    await card.refreshEvents();
    await settle(card, 5);
    expect(title()).toBe(read);
  });

  it('is kept as the columns become one and stand side by side again', async () => {
    const card = await mount();
    await turn(card, 2);
    const read = inView(card);
    size.width = 370;
    card.fitToWidth(370);
    await settle(card, 5);
    expect(runs(card)).toBe(false);
    const dates = [...card.shadowRoot!.querySelectorAll('.day-table .day')].map((day) =>
      day.textContent!.trim(),
    );
    // A page of its own from the day read on, `days_to_show` long.
    expect(dates).toEqual(['21', '22', '23', '24']);
    size.width = 960;
    card.fitToWidth(960);
    card.requestUpdate();
    await settle(card, 5);
    expect(inView(card)).toEqual(read);
  });
});

describe('from right to left', () => {
  /** A card read from right to left, how far its track goes in pixels, and a finger on its columns. */
  const mirrored = async () => {
    const card = await mount();
    vi.spyOn(
      card as unknown as { _cardRightToLeft: boolean },
      '_cardRightToLeft',
      'get',
    ).mockReturnValue(true);
    const box = area(card);
    box.scrollLeft = -box.scrollLeft;
    card.requestUpdate();
    await settle(card, 220);
    const end = () =>
      parseFloat(box.querySelector<HTMLElement>('.list-reach')!.style.insetInlineStart);
    const finger = (type: string) => {
      const event = new Event(type, { bubbles: true, composed: true });
      const changedTouches = [{ identifier: 1, target: box }];
      box.dispatchEvent(Object.assign(event, { changedTouches }));
    };
    return { card, box, end, finger };
  };

  it('end where they did for as long as a hand has them, whatever comes in', async () => {
    const { card, box, end, finger } = await mirrored();
    const last = () => Math.max(...track(card).keys());
    const [held, drawn] = [end(), last()];
    finger('touchstart');
    for (let step = 1; step <= 12; step += 1) {
      box.scrollLeft -= STEP;
      box.dispatchEvent(new Event('scroll'));
      await settle(card);
      expect(end()).toBe(held);
    }
    expect(last()).toBeGreaterThan(drawn + 10);
    finger('touchend');
    await settle(card, 220);
    expect(end()).toBeGreaterThan(held);
  });

  it.each(['touchend', 'touchcancel'])(
    'end where the days do once a finger that never moved is gone, by %s',
    async (gone) => {
      // Nothing comes after the first page, which is known only while the finger is down.
      onDay = (date) => (date < '2026-06-24' ? ['Item'] : []);
      let answers = () => {};
      const answered = new Promise<void>((resolve) => (answers = resolve));
      waits = (from) => (from > '2026-06-17' ? answered : null);
      const { card, end, finger } = await mirrored();
      const open = end();
      finger('touchstart');
      answers();
      await settle(card, 50);
      expect([...track(card).values()].join()).toContain('No events');
      expect(end()).toBe(open);
      finger(gone);
      await settle(card);
      expect(end()).toBeLessThan(open - 30 * STEP);
      // One that left nothing waiting has nothing drawn.
      const drawn = vi.spyOn(card, 'requestUpdate');
      finger('touchstart');
      finger(gone);
      expect(drawn).not.toHaveBeenCalled();
    },
  );

  it('say how far they go beside what slides, not in it', async () => {
    const { box } = await mirrored();
    expect(box.querySelector('.list-reach')!.closest('.list-columns')).toBeNull();
  });
});

answerNullForFocusElsewhere();

describe('a day opened from its date', () => {
  let config: { profiles?: object[] } = {};
  const day = (card: Card) =>
    (
      card as unknown as {
        _day: {
          dayDrawn: Date | null;
          openDay(day: Date): void;
          leaveDay(keyboard?: boolean): void;
        };
      }
    )._day;

  it('leaves the part it goes on in first, where it began in a column out of view', async () => {
    // Wednesday's 24 items fill two columns and go on in a third.
    onDay = (date) =>
      Array.from({ length: date === '2026-06-17' ? 24 : 9 }, (_item, at) => `${date} no. ${at}`);
    const card = await mount({}, { day_tap_action: { action: 'open-day' } });
    await scroll(card, 1);
    const left = area(card).scrollLeft;
    const seen = inView(card);
    expect(seen[0]).toMatch(/^17Jun\*:/);
    const list = area(card).querySelector<HTMLElement>('.list-columns')!;
    const parts = [...list.querySelectorAll<HTMLElement>('.list-part')];
    const again = parts.find((part) => part.querySelector('.date-again'))!;
    const first = rowsIn(again)[0].querySelector('.event-title')!.textContent!.trim();
    const at = { bubbles: true, composed: true, cancelable: true, button: 0, pointerId: 1 };
    const date = again.querySelector<HTMLElement>('.date-again')!;
    date.dispatchEvent(new PointerEvent('pointerdown', { ...at, isPrimary: true, buttons: 1 }));
    date.dispatchEvent(new PointerEvent('pointerup', { ...at, isPrimary: true }));
    await settle(card);
    expect(day(card).dayDrawn!.getDate()).toBe(17);

    day(card).leaveDay(true);
    await settle(card, 220);
    expect(area(card).scrollLeft).toBe(left);
    expect(inView(card)).toEqual(seen);
    // Its date there is for the eye alone, so its first item takes the focus.
    expect(card.shadowRoot!.activeElement!.textContent).toContain(first);
  });

  it('closes with one draw, and those around the columns in view once they have come in', async () => {
    onDay = each(4);
    const card = await mount();
    const [seen, all] = [inView(card), track(card)];
    day(card).openDay(new Date(2026, 5, 18));
    await settle(card, 40);
    const { draws } = watchDraws(card);
    day(card).leaveDay();
    const comeIn = holdView(card);
    await settle(card, 40);
    expect([draws(), inView(card)]).toEqual([1, seen]);
    expect(track(card).size).toBeLessThan(all.size);
    comeIn();
    await settle(card, 60);
    expect(track(card)).toEqual(all);
  });

  /** Presses the date of a day in some column from the first in view, as a browser does: with focus. */
  const pressDate = async (card: Card, column: number): Promise<HTMLElement> => {
    const list = area(card).querySelector<HTMLElement>('.list-columns')!;
    const first = Math.round(Math.abs(area(card).scrollLeft) / STEP);
    let at = Math.round((parseFloat(list.style.marginInlineStart) || 0) / STEP);
    let date: HTMLElement | null = null;
    for (const each of list.children) {
      if (each.matches('.list-break')) at += 1;
      else if (at === first + column) date ??= each.querySelector<HTMLElement>('.day-add-button');
    }
    const press = { bubbles: true, composed: true, button: 0, pointerId: 1, isPrimary: true };
    date!.dispatchEvent(new PointerEvent('pointerdown', { ...press, buttons: 1 }));
    date!.dispatchEvent(new MouseEvent('mousedown', press));
    date!.focus();
    date!.dispatchEvent(new PointerEvent('pointerup', press));
    await vi.waitFor(() => expect(day(card).dayDrawn).toBeTruthy());
    await settle(card, 40);
    return date!;
  };
  const focusedDay = (card: Card) =>
    card
      .shadowRoot!.activeElement?.closest('.list-part')
      ?.querySelector('.day')
      ?.textContent?.trim();

  it.each([
    ['where the card opens', 0, {}, false],
    ['scrolled on', 2, {}, false],
    ['past the days of its page', 0, { days_to_show: 2 }, false],
    ['from right to left', 0, {}, true],
  ])(
    'leads back to the columns as they stood, one cut off pressed: %s',
    async (_name, by, more, rtl) => {
      onDay = each(9);
      const card = await mount({}, { day_tap_action: { action: 'open-day' }, ...more });
      if (rtl) {
        card.shadowRoot!.querySelector<HTMLElement>('ha-card')!.style.direction = 'rtl';
        area(card).scrollLeft *= -1;
      }
      if (by) await scroll(card, by);
      /** Where they stand, and what the two in view and the one cut off hold. */
      const columns = () => {
        const first = Math.round(Math.abs(area(card).scrollLeft) / STEP);
        return [area(card).scrollLeft, ...[0, 1, 2].map((at) => track(card).get(first + at))];
      };
      const stood = columns();
      for (let round = 0; round < 2; round += 1) {
        const date = await pressDate(card, 2);
        const pressed = date.closest('.list-part')!.querySelector('.day')!.textContent!.trim();
        expect(day(card).dayDrawn?.getDate()).toBe(Number(pressed));
        const { draws } = watchDraws(card);
        // A key shows where focus goes, which brings its column into view anywhere else.
        const matches = Element.prototype.matches;
        const ring = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
          this: Element,
          of,
        ) {
          return of === ':focus-visible' || matches.call(this, of);
        });
        day(card).leaveDay(true);
        const comeIn = holdView(card);
        await settle(card, 40);
        expect([draws(), area(card).scrollLeft, focusedDay(card)]).toEqual([1, stood[0], pressed]);
        ring.mockRestore();
        comeIn();
        // As long as what the press still sends is kept from what it uncovered.
        await settle(card, 320);
        expect(columns()).toEqual(stood);
        expect(focusedDay(card)).toBe(pressed);
        expect((card.shadowRoot!.activeElement as HTMLElement).tabIndex).toBe(0);
      }
    },
  );

  /** The date of the day in the column cut off. */
  const dateCutOff = (card: Card) => {
    const cut = [...area(card).querySelectorAll('.list-part')].filter(
      (part) => !part.hasAttribute('aria-hidden'),
    )[2];
    return cut.querySelector<HTMLElement>('.day-add-button')!;
  };

  it.each(['alone', 'after a press that gave none', 'after another date was pressed'])(
    'shows a date in the column cut off once focus is given to it %s',
    async (when) => {
      onDay = each(9);
      const card = await mount({}, { day_tap_action: { action: 'open-day' } });
      const left = area(card).scrollLeft;
      const date = dateCutOff(card);
      const down = () => new MouseEvent('mousedown', { bubbles: true, composed: true });
      if (when === 'after a press that gave none') {
        date.dispatchEvent(down());
        await settle(card, 5);
      } else if (when !== 'alone') {
        area(card)
          .querySelector('.list-part:not([aria-hidden]) .day-add-button')!
          .dispatchEvent(down());
      }
      date.focus();
      await settle(card, 400);
      expect(area(card).scrollLeft).toBe(left + STEP);
    },
  );

  it.each([
    ['in the next column', 960, 2],
    ['further on than what is drawn by then', 1860, 4],
  ])(
    'brings its date back into view on a card made narrower, %s',
    async (_where, width, column) => {
      onDay = each(9);
      size.width = width;
      const card = await mount({}, { day_tap_action: { action: 'open-day' } });
      const date = await pressDate(card, column);
      const pressed = date.closest('.list-part')!.querySelector('.day')!.textContent!.trim();
      size.width = 600;
      card.requestUpdate();
      await settle(card, 40);
      day(card).leaveDay();
      await settle(card, 400);
      const cut = [...area(card).querySelectorAll('.list-part')].filter(
        (part) => !part.hasAttribute('aria-hidden'),
      );
      expect(focusedDay(card)).toBe(pressed);
      expect(cut.map((part) => part.querySelector('.day')!.textContent!.trim())).toContain(pressed);
      expect((card.shadowRoot!.activeElement as HTMLElement).tabIndex).toBe(0);
    },
  );

  it.each([
    ['in the column cut off', 19],
    ['further on', 25],
  ])('closes with one draw as well on a day turned to meanwhile, %s', async (_where, to) => {
    onDay = each(9);
    const card = await mount({}, { day_tap_action: { action: 'open-day' }, days_to_show: 14 });
    await pressDate(card, 0);
    while (day(card).dayDrawn!.getDate() < to) await turn(card, 2);
    const { draws } = watchDraws(card);
    day(card).leaveDay();
    const comeIn = holdView(card);
    await settle(card, 40);
    const seen = inView(card).map((column) => parseInt(column, 10));
    expect([draws(), seen, focusedDay(card)]).toEqual([1, [to - 1, to], String(to)]);
    comeIn();
    await settle(card, 60);
    expect(inView(card).map((column) => parseInt(column, 10))).toEqual(seen);
    expect(focusedDay(card)).toBe(String(to));
  });

  it('brings a day turned to meanwhile into view by no more than its column', async () => {
    onDay = each(9);
    const card = await mount({}, { day_tap_action: { action: 'open-day' } });
    const left = area(card).scrollLeft;
    const all = track(card);
    const first = Math.round(left / STEP);
    const [last, next] = [first + 1, first + 2].map((at) => parseInt(all.get(at)!, 10));
    await pressDate(card, 1);
    expect(day(card).dayDrawn?.getDate()).toBe(last);
    await turn(card, 2);
    expect(day(card).dayDrawn?.getDate()).toBe(next);
    day(card).leaveDay();
    await settle(card, 400);
    expect(area(card).scrollLeft).toBe(left + STEP);
    expect(inView(card)).toEqual([all.get(first + 1), all.get(first + 2)]);
    expect(focusedDay(card)).toBe(String(next));
  });

  it('closes with one draw again where another day was opened before the last had come to rest', async () => {
    onDay = each(4);
    const card = await mount();
    const all = track(card);
    const ends: Array<() => void> = [];
    const { draws } = watchDraws(card);
    const drew: number[] = [];
    for (const date of [18, 19]) {
      day(card).openDay(new Date(2026, 5, date));
      await settle(card, 5);
      const before = draws();
      // What the first one had waiting would run as the second closes.
      ends[0]?.();
      day(card).leaveDay();
      ends.push(holdView(card));
      await settle(card, 5);
      drew.push(draws() - before);
    }
    const before = draws();
    await settle(card, 80);
    expect([...drew, draws() - before]).toEqual([1, 1, 0]);
    expect(track(card).size).toBeLessThan(all.size);
    ends[1]();
    await settle(card, 80);
    expect(track(card)).toEqual(all);
  });

  it('has those around the columns in view at once where no move plays', async () => {
    onDay = each(4);
    const card = await mount();
    const all = track(card);
    day(card).openDay(new Date(2026, 5, 18));
    await settle(card, 40);
    day(card).leaveDay();
    await settle(card, 5);
    expect(track(card)).toEqual(all);
  });

  it.each([
    ['turns on', (card: Card) => turn(card, 2)],
    ['turns back', (card: Card) => turn(card, 0)],
    ['scrolls on', (card: Card) => scroll(card, 2, false)],
    ['scrolls back', (card: Card) => scroll(card, -2, false)],
  ])('has a reader who %s before it has come in find the columns there', async (_how, go) => {
    onDay = each(4);
    const card = await mount();
    const openAndLeave = async () => {
      day(card).openDay(new Date(2026, 5, 18));
      await settle(card, 40);
      day(card).leaveDay();
    };
    await go(card);
    await settle(card, 40);
    const there = inView(card);
    expect(there.every((column) => /Jun:4/.test(column))).toBe(true);
    await turn(card, 1);
    await settle(card, 40);
    await openAndLeave();
    holdView(card);
    await settle(card, 20);
    await go(card);
    expect(inView(card)).toEqual(there);
    expect(track(card).size).toBeGreaterThan(5);
  });

  it.each([
    ['width', () => void (size.width = 1460)],
    ['text size', () => void (size.row = 90)],
    ['events', () => void (onDay = each(7))],
    ['calendar', () => void (config = { profiles: [{ calendars: ['calendar.ben'] }] })],
  ])('draws what there is by then where the %s is another', async (_what, change) => {
    config = {};
    onDay = (_date, whose) => each(whose === 'ben' ? 6 : 4)();
    const card = await mount();
    const before = [...track(card).values()].join();
    day(card).openDay(new Date(2026, 5, 18));
    await settle(card, 40);
    change();
    if (config.profiles) card.setConfig(configOf({}, config));
    await card.refreshEvents();
    await settle(card, 20);
    if (day(card).dayDrawn) day(card).leaveDay();
    await settle(card, 60);
    const now = [inView(card), [...track(card).values()].join()];
    card.remove();
    const fresh = await mount({}, config);
    await settle(fresh, 60);
    expect(now[0]).toEqual(inView(fresh));
    expect(now[1]).not.toBe(before);
  });
});

describe('an event of several days', () => {
  it('is on the day it began, and once more where the card opens while it runs', async () => {
    onDay = () => [];
    trips = [['2026-06-10', '2026-06-20']];
    const card = await mount();
    expect(inView(card)[0]).toMatch(/^17Jun:1/);
    const all = [...track(card).values()].join(' ');
    expect(all).toContain('10Jun:1');
    expect(all.match(/Jun:1/g)).toHaveLength(2);
  });

  it('is there once where it runs from one load into the next', async () => {
    onDay = () => [];
    trips = [['2026-06-18', '2026-09-30']];
    const card = await mount();
    const all = [...track(card).values()].join(' ');
    expect(all.match(/:\d/g)).toEqual([':1']);
  });
});

describe('where nothing more comes', () => {
  it('says how far it looked, and asks no further', async () => {
    onDay = (date) => (date === '2026-06-20' || date === '2026-05-02' ? ['One'] : []);
    const card = await mount();
    const all = [...track(card).values()].join(' ');
    expect(all).toMatch(/20Jun:1 “No events found until \w+ 202[78]”/);
    expect(all).toMatch(/“No events found since \w+ 202[45]” 2May:1/);
    // The start stands first though everything would fit beside it.
    expect(inView(card)[0]).toMatch(/^20Jun:1/);
    await scroll(card, 1);
    expect(inView(card)[0]).toMatch(/^20Jun:1/);
    const count = asked.length;
    await turn(card, 2);
    await turn(card, 0);
    expect(asked).toHaveLength(count);
  });

  it('says so on a card without any event', async () => {
    onDay = () => [];
    const card = await mount();
    expect(inView(card)[0]).toMatch(/^“No events found until \w+ 202[78]”$/);
  });

  it('goes on for as long as empty days are shown', async () => {
    onDay = () => [];
    const card = await mount({}, { show_empty_days: true });
    await scroll(card, 12);
    expect(inView(card)[0]).toMatch(/^\d+\w+:1 /);
    expect([...track(card).values()].join()).not.toContain('found');
  });

  it('names a calendar that failed there, and asks it again', async () => {
    fails = (_from, to) => to > '2026-06-22';
    const card = await mount();
    const all = () => [...track(card).values()].join(' ');
    expect(all()).toContain("Couldn't load");
    expect(inView(card)[0]).toBe('17Jun:4 18Jun:4');
    fails = () => false;
    card.shadowRoot!.querySelector<HTMLElement>('.list-retry')!.click();
    await settle(card, 5);
    expect(all()).not.toContain("Couldn't load");
    expect(all()).toContain('21Jun:4');
  });
});

describe('a month', () => {
  it('is named with its year where it begins, unless its name is off, and its line with it', async () => {
    onDay = (date) => (date.endsWith('-17') ? ['One'] : []);
    const named = async (list?: object) => {
      const card = await mount(list);
      // Both are in the columns in view, which keep them: those further off are let go of after a while.
      const isDrawn = () => card.shadowRoot!.querySelector('.list-columns') !== null;
      const seen = () => (isDrawn() ? inView(card).join(' ') : '');
      await until(card, () => seen().includes('17Feb'));
      expect(seen()).toMatch(/17Jan.* 17Feb/);
      const lines = area(card).querySelectorAll('.month-separator-line').length;
      expect(lines).toBe(area(card).querySelectorAll('.month-separator-label').length);
      return [...area(card).querySelectorAll('.month-separator-label')].map((label) =>
        label.textContent!.trim(),
      );
    };
    const labels = await named();
    expect(labels).toContain('Jan 2027');
    expect(labels).toContain('Feb 2027');
    expect(await named({ month_separator_label: false })).toEqual([]);
  });
});

describe('a card that keeps to pages', () => {
  it.each([
    ['scroll: off', { scroll: 'off' }, {}],
    ['a bare off', { scroll: false }, {}],
    ['no arrows', {}, { toolbar: { show: true, navigation: false } }],
    ['a limit of events', {}, { compact_events_to_show: 50 }],
    ['a limit of days', {}, { compact_days_to_show: 2 }],
    ['events skipped', {}, { skip_first_events: 1 }],
    ['the latest first', {}, { event_order: 'latest_first' }],
  ])('with %s', async (_name, list, more) => {
    onDay = each(9);
    const card = await mount(list, more);
    expect(runs(card)).toBe(false);
    expect(card.shadowRoot!.querySelector('.list-reach')).toBeNull();
    const count = asked.length;
    await settle(card, 20);
    // Its own page and nothing beside it.
    expect(count).toBe(1);
    expect(asked).toHaveLength(1);
  });

  it('without columns', async () => {
    const card = await mount({ columns: 1 });
    expect(area(card).querySelector('.list-columns')).toBeNull();
    expect(asked).toHaveLength(1);
  });
});

/** Two calendars, Anna's and Ben's. */
const BOTH = { profiles: [{ calendars: ['calendar.anna'] }, { calendars: ['calendar.ben'] }] };
const said = (card: Card) => [...track(card).values()].join(' ');

describe('where the card opens', () => {
  /** An event a month before, and one two months on, whose loads come in one order or the other. */
  const opened = async (late: 'before' | 'after', after = true) => {
    onDay = (date) => (date === '2026-05-20' || (after && date === '2026-08-22') ? ['One'] : []);
    let come = () => {};
    const gate = new Promise<void>((resolve) => (come = resolve));
    waits = (from) =>
      (late === 'before' ? from < '2026-06-17' : from > '2026-06-17') ? gate : null;
    const card = await mount();
    await settle(card, 250);
    const first = [inView(card)[0], card._pages.pageRequested, heading(card)];
    come();
    await settle(card, 250);
    return [first, [inView(card)[0], card._pages.pageRequested, heading(card)]];
  };

  it('is its start, whichever days are there first', async () => {
    const loading = expect.stringMatching(/^“Loading/);
    const [early, whole] = await opened('after');
    expect(early).toEqual([loading, null, 'June 2026']);
    expect(whole).toEqual([expect.stringMatching(/^22Aug:1/), null, 'June 2026']);
    document.body.replaceChildren();
    localStorage.clear();
    EventUtils.clearPageStore();
    expect((await opened('before'))[1]).toEqual(whole);
  });

  it('is its start with nothing after it, and again after a look back', async () => {
    const [, whole] = await opened('after', false);
    const none = expect.stringMatching(/^“No events found until/);
    expect(whole).toEqual([none, null, 'June 2026']);
    const card = document.querySelector('calendar-card-pro-dev') as unknown as Card;
    await scroll(card, -1);
    expect([inView(card)[0], heading(card)]).toEqual([
      expect.stringMatching(/20May:1$/),
      'May 2026',
    ]);
    await turn(card, 1);
    expect([inView(card)[0], card._pages.pageRequested, heading(card)]).toEqual(whole);
  });

  it('keeps its first day as an event comes in before the first one', async () => {
    onDay = (date) => (date === '2026-08-22' ? ['One'] : []);
    const card = await mount();
    expect(inView(card)[0]).toMatch(/^22Aug:1/);
    onDay = (date) => (date === '2026-08-22' || date === '2026-07-01' ? ['One'] : []);
    await card.refreshEvents();
    await settle(card, 250);
    expect([inView(card)[0], card._pages.pageRequested]).toEqual([
      expect.stringMatching(/^1Jul:1 22Aug:1/),
      null,
    ]);
  });

  it('lists events that start together as they came in, after a refresh as well', async () => {
    let titles = ['Yoga', 'Choir'];
    onDay = () => titles;
    together = true;
    const card = await mount();
    const listed = () =>
      [...area(card).querySelectorAll('.list-part')].map((part) =>
        [...part.querySelectorAll('.event-title')].map((each) => each.textContent!.trim()).join(),
      );
    expect(new Set(listed())).toEqual(new Set(['Yoga,Choir']));
    titles = ['Choir', 'Yoga'];
    await card.refreshEvents();
    await settle(card, 250);
    expect(new Set(listed())).toEqual(new Set(['Choir,Yoga']));
  });

  it('says what it said once Today is pressed on a card without any event', async () => {
    onDay = () => [];
    const card = await mount();
    const before = inView(card)[0];
    expect(before).toMatch(/^“No events found until/);
    const count = asked.length;
    // From the first draw on, not only once it has looked again.
    card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment')[1].click();
    await card.updateComplete;
    expect(inView(card)[0]).toBe(before);
    await settle(card, 20);
    expect(inView(card)[0]).toBe(before);
    // The same where it starts over with days it holds already.
    card._pages.goToPickedDate('2026-07-20');
    await settle(card, 250);
    await turn(card, 1);
    await settle(card, 250);
    expect(inView(card)[0]).toMatch(/^“No events found until/);
    expect(asked.length).toBeLessThan(count * 2 + 4);
  });
});

describe('a calendar that failed', () => {
  it('has what another load of it brought drawn, though the page never heard from it', async () => {
    onDay = (_date, whose) => (whose === 'anna' ? ['One'] : []);
    trips = [['2026-06-19', '2026-06-26', 'ben']];
    fails = (from, to, whose) => whose === 'ben' && from === '2026-06-17' && to <= '2026-06-22';
    const card = await mount({}, { ...BOTH, days_to_show: 3, split_multiday_events: true });
    const trip = [...area(card).querySelectorAll('.event-title')].filter(
      (title) => title.textContent!.trim() === 'Trip',
    );
    expect(trip).toHaveLength(7);
  });

  it.each([
    ['later', (from: string) => from >= '2026-06-21'],
    ['earlier', (from: string) => from < '2026-06-17'],
  ])('is named with a way to ask again among %s days, not taken for empty', async (_side, out) => {
    const far = _side === 'later' ? '2026-09-10' : '2026-03-10';
    onDay = (date, whose) =>
      (whose === 'anna' ? date === '2026-06-18' : date === far) ? ['One'] : [];
    // What a request asks for past the page, or the whole of it where that failed.
    fails = (from, to, whose) =>
      whose === 'ben' && (_side === 'later' ? to > '2026-06-22' : out(from));
    const card = await mount({}, BOTH);
    const note = said(card).match(/“Couldn't load: Ben\s+Retry”/);
    expect(note).not.toBeNull();
    expect(said(card)).not.toContain(_side === 'later' ? 'found until' : 'found since');
    fails = () => false;
    card.shadowRoot!.querySelector<HTMLElement>('.list-retry')!.click();
    await settle(card, 250);
    expect(said(card)).toContain(_side === 'later' ? '10Sep:1' : '10Mar:1');
    expect(said(card)).not.toContain("Couldn't load");
  });

  it('takes no day away that was there, as the card’s page goes on to days that failed', async () => {
    const card = await mount({}, { days_to_show: 40 });
    fails = () => true;
    for (let press = 0; press < 12 && !said(card).includes("Couldn't load"); press += 1) {
      await turn(card, 2);
    }
    expect(said(card)).toMatch(/25Jul:4 26Jul:4 “Couldn't load/);
    expect(inView(card)[0]).toMatch(/Jul:4/);
  });

  it('is named on a card without any event, whichever side it failed on', async () => {
    onDay = () => [];
    fails = (from, _to, whose) => whose === 'ben' && from < '2026-06-17';
    const card = await mount({}, BOTH);
    expect(inView(card)[0]).toMatch(/^“Couldn't load: Ben\s+Retry”/);
  });
});

describe('what a calendar says last', () => {
  /** A connection that pushes what each window holds now to whoever subscribed to it. */
  const live = () => {
    const open = new Set<{ from: Date; to: Date; push: () => void }>();
    const made: string[] = [];
    const subscribeMessage = async (
      heard: (message: unknown) => void,
      { type, start, end, entity_id: id }: Record<string, string>,
    ) => {
      if (type !== 'calendar/event/subscribe') throw { code: 'unknown_command' };
      const [from, to] = [new Date(start), new Date(end)];
      const whose = id.replace('calendar.', '');
      const flat = (edge: { dateTime?: string; date?: string }) => edge.dateTime ?? edge.date;
      const push = () =>
        heard({
          events: answer(from, to, whose).map((event) => ({
            ...event,
            start: flat(event.start),
            end: flat(event.end),
          })),
        });
      const its = { from, to, push };
      open.add(its);
      made.push(`${start} ${end}`);
      setTimeout(push, 0);
      return () => open.delete(its);
    };
    const own = hass();
    return { open, made, hass: { ...own, connection: { ...own.connection, subscribeMessage } } };
  };
  const titles = (card: Card) =>
    [...area(card).querySelectorAll('.list-part:not([aria-hidden]) .event-title')].map((title) =>
      title.textContent!.trim(),
    );

  it('is heard by one subscription as the card’s page leaves days it followed', async () => {
    size.width = 520;
    onDay = each(5);
    const { made, hass: given } = live();
    const card = await mount({}, { days_to_show: 7, show_past_events: true }, given);
    await settle(card, 250);
    await turn(card, 2);
    await settle(card, 250);
    expect(card._pages.pageRequested).not.toBeNull();
    expect(made.length).toBeGreaterThan(1);
    expect(new Set(made).size).toBe(made.length);
  });

  it('goes on being heard for every day in view after a refresh', async () => {
    onDay = (date) => [`Old ${date}`, `Old ${date}`, `Old ${date}`, `Old ${date}`];
    const { open, hass: given } = live();
    const card = await mount({}, { days_to_show: 1 }, given);
    await settle(card, 50);
    await card.refreshEvents();
    await settle(card, 50);
    onDay = (date) => [`New ${date}`, `New ${date}`, `New ${date}`, `New ${date}`];
    for (const { push } of open) push();
    await settle(card, 50);
    expect(titles(card).length).toBeGreaterThanOrEqual(16);
    expect(titles(card).filter((title) => title.startsWith('Old'))).toEqual([]);
  });

  it('goes on being heard once another card that shows the same days is gone', async () => {
    onDay = (date) => each(4)().map(() => `Old ${date}`);
    const { open, hass: given } = live();
    const other = await mount({}, { days_to_show: 1 }, given);
    const card = await mount({}, { days_to_show: 1 }, given);
    await settle(card, 50);
    // It closes every subscription, and has them open again first.
    await other.refreshEvents();
    await settle(card, 50);
    const count = open.size;
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    other.remove();
    vi.advanceTimersByTime(60_000);
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    await settle(card, 20);
    expect(open.size).toBe(count);
  });

  it('counts over a page read before, whether it has an event more or none', async () => {
    onDay = (date) => (date === '2026-06-17' ? ['Gone'] : each(4)());
    const card = await mount({}, { days_to_show: 1 });
    const { _host: host } = (
      card as unknown as { _listColumns: { _host: { loadedPage(): object } } }
    )._listColumns;
    // The page as it was read an hour ago, and the days around it since.
    const page = host.loadedPage() as { loadedAt: Record<string, number> };
    const early = { ...page, loadedAt: { 'calendar.anna': Date.now() - 3_600_000 } };
    onDay = each(4);
    await card.refreshEvents();
    await settle(card, 250);
    host.loadedPage = () => early;
    card.requestUpdate();
    await settle(card, 20);
    expect(said(card)).toContain('17Jun:4');
    expect(titles(card)).not.toContain('Gone');
  });

  it('counts by its own answer, whenever the calendars asked beside it come in', async () => {
    const anna = (what: string) => (date: string, whose?: string) =>
      whose === 'anna' ? [`${what} ${date.slice(-2)}`] : [];
    onDay = anna('Old');
    const card = await mount({}, { ...BOTH, days_to_show: 3 });
    // A page further on, whose days are among those around the start as well.
    await turn(card, 2);
    await settle(card, 250);
    const page = card._pages.pageRequested!;
    expect(titles(card)[0]).toBe(`Old ${page.slice(-2)}`);
    // The page hears from Anna before her event is renamed and from Ben last; the days around it hear
    // from her after.
    let [ben, late] = [() => {}, () => {}];
    const [bens, lates] = [
      new Promise<void>((resolve) => (ben = resolve)),
      new Promise<void>((resolve) => (late = resolve)),
    ];
    const isPage = (from: string, to: string) =>
      from === page && to <= keyOf(new Date(+new Date(`${page}T00:00`) + 3 * 86_400_000));
    waits = (from, to, whose) =>
      isPage(from, to) ? (whose === 'ben' ? bens : null) : whose === 'anna' ? lates : null;
    void card.refreshEvents();
    await settle(card, 20);
    vi.setSystemTime(new Date(+NOW + 1000));
    onDay = anna('New');
    late();
    await settle(card, 20);
    vi.setSystemTime(new Date(+NOW + 2000));
    ben();
    await settle(card, 50);
    expect(titles(card)[0]).toBe(`New ${page.slice(-2)}`);
  });
});

describe('a long way', () => {
  it('holds a few loads and days around the reader, however far it went', async () => {
    onDay = () => ['Item @100'];
    const card = await mount({}, { days_to_show: 3 });
    const { _run: run } = (card as unknown as { _listColumns: { _run: object } })._listColumns;
    const held = () => {
      const { _heights, _days } = run as {
        _heights: Map<string, unknown>;
        _days: { _spans: object[]; _held: { _months: Map<string, unknown> } };
      };
      return { heights: _heights.size, loads: _days._spans.length, held: _days._held._months.size };
    };
    const most = { heights: 0, loads: 0, held: 0 };
    for (const presses of [32, 64]) {
      for (let press = presses / 2; press > 0; press -= 1) {
        await turn(card, 2);
        const now = held();
        for (const each of ['heights', 'loads', 'held'] as const) {
          most[each] = Math.max(most[each], now[each]);
        }
      }
      await settle(card, 250);
      underWay.most = 0;
      await card.refreshEvents();
      await settle(card, 250);
      expect(underWay.most).toBeLessThanOrEqual(4);
    }
    expect(most.loads).toBeLessThanOrEqual(7);
    expect(most.held).toBeLessThanOrEqual(8);
    expect(most.heights).toBeLessThanOrEqual(250);
    expect(inView(card)[0]).not.toMatch(/Jun:/);
  }, 180_000);

  /** The run's days and the cuts it remembers. */
  const kept = (card: Card) =>
    (
      card as unknown as {
        _listColumns: { _run: { _at: Map<string, number>; _seen: Map<string, unknown> } };
      }
    )._listColumns._run;

  it('leads back over the same columns, past days let go of on the way', async () => {
    onDay = (date) => uneven(date);
    const card = await mount();
    const read = [inView(card)];
    for (let press = 0; press < 30; press += 1) {
      await turn(card, 2);
      read.push(inView(card));
    }
    expect(kept(card)._at.has('2026-06-17')).toBe(false);
    const back = [inView(card)];
    for (let press = 0; press < 30; press += 1) {
      await turn(card, 0);
      back.unshift(inView(card));
    }
    expect(back).toEqual(read);
  }, 60_000);

  it('leaves no day out and none twice where days let go of have changed', async () => {
    onDay = (date) => uneven(date);
    const card = await mount();
    for (let press = 0; press < 30; press += 1) await turn(card, 2);
    expect(kept(card)._at.has('2026-06-17')).toBe(false);
    // Of the days gone by then some have more, some less and some nothing.
    onDay = (date) => {
      const day = Number(date.slice(-2));
      if (date > '2026-07-15' || day % 3 === 0) return uneven(date);
      return day % 3 === 1 ? uneven(date, 2) : uneven(date).slice(2);
    };
    await card.refreshEvents();
    await settle(card, 5);
    const rows: string[] = [];
    for (let press = 0; press < 30; press += 1) {
      await turn(card, 0);
      rows.unshift(...inView(card).flatMap((column) => column.split(' ').filter(Boolean)));
    }
    const days = new Map<string, number>();
    for (const row of rows) {
      const [day, count] = row.replace('*', '').split(':');
      days.set(day, (days.get(day) ?? 0) + Number(count));
    }
    // The first and the last may go on out of view.
    const names = [...days.keys()].slice(1, -1);
    const wanted = new Map<string, number>();
    for (
      const day = new Date(2026, 5, 1);
      day < new Date(2026, 11, 1);
      day.setDate(day.getDate() + 1)
    ) {
      const name = `${day.getDate()}${day.toLocaleDateString('en-US', { month: 'short' })}`;
      const { length } = onDay(keyOf(day));
      if (length > 0) wanted.set(name, length);
    }
    const all = [...wanted.keys()];
    const first = all.indexOf(names[0]);
    expect(names).toEqual(all.slice(first, first + names.length));
    expect(names.map((name) => days.get(name))).toEqual(names.map((name) => wanted.get(name)));
    expect(names.length).toBeGreaterThan(40);
  }, 60_000);

  it('remembers so many columns and no more', async () => {
    onDay = () => ['Item @300'];
    const card = await mount();
    for (let press = 0; press < 160; press += 1) await turn(card, 2);
    expect(kept(card)._seen.size).toBe(300);
  }, 120_000);
});

describe('Tab', () => {
  /** What Tab goes through in the days, by the columns they stand in, counted from the first in view. */
  const stops = (card: Card) => {
    const list = area(card).querySelector<HTMLElement>('.list-columns')!;
    let at = Math.round((parseFloat(list.style.marginInlineStart) || 0) / STEP);
    const first = Math.round(area(card).scrollLeft / STEP);
    const found = new Map<number, number>();
    for (const each of list.children) {
      if (each.classList.contains('list-break')) at += 1;
      const count = [...each.querySelectorAll<HTMLElement>('[tabindex], button, a[href]')].filter(
        (stop) => stop.getAttribute('tabindex') !== '-1',
      ).length;
      if (count > 0) found.set(at - first, (found.get(at - first) ?? 0) + count);
    }
    return [...found.keys()];
  };

  it('goes to what is in view alone, here and wherever the columns are scrolled to', async () => {
    const card = await mount();
    expect(stops(card)).toEqual([0, 1]);
    const hidden = area(card).querySelectorAll('.list-part[aria-hidden="true"]');
    expect(hidden.length).toBeGreaterThan(0);
    await turn(card, 2);
    expect(stops(card)).toEqual([0, 1]);
    await scroll(card, -5);
    expect(stops(card)).toEqual([0, 1]);
  });

  it('leaves focus in view as its column goes', async () => {
    const card = await mount();
    area(card).querySelector<HTMLElement>('.list-part:not([aria-hidden]) .event')!.focus();
    await scroll(card, 4);
    const focused = card.shadowRoot!.activeElement!;
    expect(focused.closest('.list-part')?.hasAttribute('aria-hidden')).toBe(false);
  });
});

describe('the months of days far apart', () => {
  const labels = (card: Card) =>
    [...area(card).querySelectorAll('.month-separator-label')].map((label) =>
      label.textContent!.trim(),
    );

  it.each([true, false])(
    'are named with their years, dates with their month: %s',
    async (named) => {
      onDay = (date) => (/^202[789]-01-01$/.test(date) ? ['One'] : []);
      const card = await mount({}, { show_month: named });
      expect(labels(card)).toEqual(['Jan 2027', 'Jan 2028', 'Jan 2029']);
    },
  );

  it('are not where the heading names the first one', async () => {
    onDay = (date) => (date === '2026-06-20' || date === '2026-07-02' ? ['One'] : []);
    const card = await mount({}, { show_month: false });
    expect(labels(card)).toEqual(['Jul 2026']);
  });
});

it('says a week once as its start comes in view, in the columns around the one it opened in', async () => {
  onDay = () => ['One', 'Two', 'Three'];
  const card = await mount(
    { week_separator_label: true },
    { first_day_of_week: 'monday', show_week_numbers: 'iso' },
  );
  const over = () =>
    [...area(card).querySelectorAll<HTMLElement>('.list-part')].flatMap((part) => {
      const name = part.querySelector('.week-dates')?.textContent?.replace(/\s+/g, ' ').trim();
      const isAway = part.hasAttribute('data-said-above') && part.dataset.again === 'all';
      const day = part.querySelector('.day')!.textContent!.trim();
      return name === 'Jun 15 – 21' && !isAway ? [day] : [];
    });
  // Its Monday is drawn already, in a column before those in view.
  expect(over()).toEqual(['15', '17']);
  const tall = track(card);
  await scroll(card, -2);
  expect(over()).toEqual(['15']);
  for (const [at, column] of track(card)) if (tall.has(at)) expect(column).toBe(tall.get(at));
  await scroll(card, 2);
  expect(over()).toEqual(['15', '17']);
});

it.each([0, 2])(
  'is back on the columns that were read as calendars hidden with the filter are shown again: %i on',
  async (on) => {
    const card = await mount(
      {},
      { profiles: ['anna', 'ben'].map((name) => ({ name, calendars: [`calendar.${name}`] })) },
    );
    if (on > 0) await scroll(card, on);
    const day = () => inView(card)[0].split(':')[0];
    const before = day();
    card._calendarFilter.setAllCalendars(false);
    await settle(card, 20);
    expect(area(card).querySelector('.calendars-hidden')).not.toBeNull();
    // With the columns gone there is nothing to scroll, and the browser takes the area to its start.
    area(card).scrollLeft = 0;
    area(card).dispatchEvent(new Event('scroll'));
    await settle(card, 400);
    card._calendarFilter.setAllCalendars(true);
    await settle(card, 60);
    expect([before, day()]).toEqual(on > 0 ? ['19Jun*', '19Jun*'] : ['17Jun', '17Jun']);
  },
);

it('names a calendar that failed for days in a column cut at the end, where its titles can be read', async () => {
  onDay = each(5);
  fails = (from, _to, whose) => whose === 'ben' && from > '2026-06-18';
  const profiles = ['anna', 'ben'].map((name) => ({ name, calendars: [`calendar.${name}`] }));
  const notice = (card: Card) => card.shadowRoot!.querySelector('.fetch-error')?.textContent ?? '';
  const card = await mount({}, { profiles, days_to_show: 2 });
  expect(inView(card).map((column) => column.split(':')[0])).toEqual(['17Jun', '18Jun']);
  expect(notice(card)).toBe('');
  Object.defineProperty(area(card), 'clientWidth', { configurable: true, get: () => 936 + 200 });
  card.requestUpdate();
  await settle(card, 20);
  expect(notice(card)).toContain('Ben');
});

it.each([
  [2, 0],
  [3, 2],
  [2, 4],
])(
  'shows the same columns again as the arrows come back over them, %i turns on, %i more a day',
  async (turns, more) => {
    onDay = (date) => uneven(date, more);
    const card = await mount();
    const been = [inView(card)];
    const go = async (segment: 0 | 2) => {
      await turn(card, segment);
      await settle(card, 400);
      return inView(card);
    };
    for (let at = 0; at < turns; at += 1) been.push(await go(2));
    for (let at = turns - 1; at >= 0; at -= 1) expect(await go(0)).toEqual(been[at]);
    for (let at = 1; at <= turns; at += 1) expect(await go(2)).toEqual(been[at]);
  },
);

describe('the days a page has', () => {
  /** Ten days on end, by which the loads after them are sized. */
  const ten = Array.from({ length: 10 }, (_day, at) => `2026-10-${12 + at}`);

  it.each([
    ['a gap longer than a year', [...ten, '2027-12-19'], 10],
    ['a year between two', ['2026-10-12', '2027-10-12', '2028-10-12'], 3],
    ['nothing at all', [], 0],
  ])('have no say in where the search ends: %s', async (_case, dates, found) => {
    onDay = (date) => (dates.includes(date) ? ['One'] : []);
    const until = async (count: number) => {
      const card = await mount({}, { days_to_show: count });
      const columns = said(card);
      document.body.replaceChildren();
      localStorage.clear();
      EventUtils.clearPageStore();
      return columns;
    };
    const week = await until(7);
    expect(week).toMatch(/No events found until \w+ 20/);
    expect(week.match(/:1/g)?.length ?? 0).toBe(found);
    expect(await until(365)).toBe(week);
    expect(await until(30)).toBe(week);
  });

  it('keep the columns to pages under any limit written, as many as a page has too', async () => {
    const limited = await mount({}, { days_to_show: 7, compact_days_to_show: 7 });
    expect(runs(limited)).toBe(false);
  });
});

it('comes home from the side the start lies on', async () => {
  const arrived = recordArrivals();
  onDay = each(6);
  const card = await mount();
  for (const [segment, side] of [
    [2, 'left'],
    [0, 'right'],
  ] as const) {
    for (let press = 0; press < 8; press += 1) await turn(card, segment);
    arrived();
    await turn(card, 1);
    await settle(card, 60);
    expect(arrived().filter((one) => one.startsWith('content-container'))).toEqual([
      `content-container from ${side}`,
    ]);
  }
});
