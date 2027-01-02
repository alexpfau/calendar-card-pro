/**
 * What the card offers a month whose list runs on past its page: a page taken over as a reader
 * scrolls into it, the events of a page the card doesn't hold, the month its heading names, word of
 * events that may have changed, and the heading's slide.
 *
 * Wednesday, November 18, 2026, 10:00 UTC; Mondays first. Names are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from './memory-storage';
import { TIMING } from '../src/config/constants';
import type * as Types from '../src/config/types';
import type { MonthController, MonthHost } from '../src/rendering/month-controller';
import { slideMonth } from '../src/rendering/toolbar';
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

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  events: Types.CalendarEventData[];
  updateEvents(force?: boolean): Promise<void>;
  refreshEvents(afterWrite?: number): Promise<void>;
  requestUpdate(): void;
  updateComplete: Promise<boolean>;
  readonly _month: MonthController;
  readonly _pages: { goToPage(day: Date): void };
  readonly _viewHost: MonthHost;
}

let asked: string[] = [];
/** Answers held back, by the first day their request asks for. */
let held: Record<string, Promise<void>> = {};

const hass = (): Types.Hass =>
  ({
    states: Object.fromEntries(
      ['anna', 'ben'].map((name) => [
        `calendar.${name}`,
        { entity_id: `calendar.${name}`, state: 'off', attributes: { friendly_name: name } },
      ]),
    ),
    language: 'en',
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: {},
    themes: { darkMode: false },
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    localize: (key: string) => key,
    callApi: async (_method: string, path: string) => {
      asked.push(path);
      const start = new URL(path, 'http://ha').searchParams.get('start')!.slice(0, 10);
      await held[start];
      const [, name] = /calendar\.(\w+)/.exec(path)!;
      // One event a calendar, on the second day of the second week it is asked for.
      const day = new Date(Date.parse(`${start}T12:00:00Z`) + 8 * 86_400_000).toISOString();
      return [
        {
          summary: `${name} ${day.slice(0, 10)}`,
          start: { dateTime: day },
          end: { dateTime: day.replace('T12', 'T13') },
        },
      ];
    },
  }) as unknown as Types.Hass;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
  EventUtils.clearPageStore();
  asked = [];
  held = {};
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const settle = async (card: CardUnderTest) => {
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  await card.updateComplete;
};

async function mount(rest: Record<string, unknown> = {}): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({
    config_version: 8,
    view: 'month',
    month: { mode: 'day_list' },
    first_day_of_week: 'monday',
    toolbar: { show: true, navigation: true },
    profiles: [
      { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
      { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
    ],
    ...rest,
  });
  card.hass = hass();
  document.body.appendChild(card);
  await card.updateEvents(true);
  await settle(card);
  return card;
}

const DECEMBER = new Date(2026, 11, 1);

/** Loads a month's events without the card, as one held beside its own is loaded. */
async function loadAhead(card: CardUnderTest, day: Date): Promise<Types.EventFetchResult> {
  const { config, instanceId } = card._viewHost.pageLoad(day);
  return EventUtils.fetchEventData(card.hass, config, instanceId, 'cache', 0, undefined, 'page');
}

const $ = (card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<HTMLElement>(selector);
const heading = (card: CardUnderTest) =>
  $(card, '.toolbar-month-text')!.textContent!.replace(/\s+/g, ' ').trim();
const press = async (card: CardUnderTest, name: 'previous' | 'next', settled = true) => {
  const [previous, , next] = card.shadowRoot!.querySelectorAll<HTMLElement>(
    '.date-navigation-segment',
  );
  (name === 'next' ? next : previous).click();
  if (settled) await settle(card);
};
const pages = (card: CardUnderTest) => [card._viewHost.pageRequested(), card._viewHost.pageShown()];

describe('a page taken over as a reader scrolls into it', () => {
  it('is the card’s at once, asks for nothing and keeps the day selected', async () => {
    const card = await mount();
    await loadAhead(card, DECEMBER);
    const selection = { page: null, day: '2026-12-08' };
    card._month.monthSelection = selection;
    asked = [];

    expect(card._viewHost.adoptPage(DECEMBER)).toBe(true);
    expect(pages(card)).toEqual(['2026-12-01', '2026-12-01']);
    await settle(card);
    expect(asked).toEqual([]);
    expect(card.events.map((event) => event.summary)).toEqual([
      'anna 2026-12-08',
      'ben 2026-12-08',
    ]);
    expect(card._month.monthSelection).toBe(selection);
    expect(heading(card)).toBe('December 2026');
    expect($(card, '.page-pending')).toBeNull();
  });

  it('isn’t said, and the next one turned to is', async () => {
    const card = await mount();
    await loadAhead(card, DECEMBER);
    const live = () => $(card, '.toolbar-range-text')!;
    expect(live().getAttribute('aria-live')).toBe('polite');
    card._viewHost.adoptPage(DECEMBER);
    const said: Array<string | null> = [];
    const watch = new MutationObserver(() => said.push(live().getAttribute('aria-live')));
    watch.observe(live(), { attributes: true });
    await settle(card);
    expect(live().textContent).toContain('Nov 30');
    await vi.advanceTimersByTimeAsync(TIMING.DATES_UNSAID);
    // Off for the draw that changes the dates, and on again by itself, before anyone turns a page.
    expect(said).toEqual(['off', 'polite']);
    watch.disconnect();
    await press(card, 'next');
    expect(live().getAttribute('aria-live')).toBe('polite');
    // So is the page itself, once somebody turns back to it.
    await press(card, 'previous');
    expect(card._viewHost.pageShown()).toBe('2026-12-01');
    expect(live().getAttribute('aria-live')).toBe('polite');
  });

  it('stays the page before while its events are not at hand, or another page is on its way', async () => {
    const card = await mount();
    expect(card._viewHost.adoptPage(DECEMBER)).toBe(false);
    expect(pages(card)).toEqual([null, null]);

    await loadAhead(card, DECEMBER);
    let answer = () => {};
    held['2026-09-28'] = new Promise((resolve) => (answer = resolve));
    card._pages.goToPage(new Date(2026, 9, 1));
    await settle(card);
    expect(card._viewHost.adoptPage(DECEMBER)).toBe(false);
    answer();
    await settle(card);
    expect(pages(card)).toEqual(['2026-10-01', '2026-10-01']);
  });

  it('is not overwritten by an answer still out for the page before', async () => {
    const card = await mount();
    await loadAhead(card, DECEMBER);
    let answer = () => {};
    held['2026-10-26'] = new Promise((resolve) => (answer = resolve));
    const refresh = card.refreshEvents();
    await settle(card);
    // Its events from before the refresh are not at hand any more.
    expect(card._viewHost.adoptPage(DECEMBER)).toBe(false);
    await loadAhead(card, DECEMBER);
    card._viewHost.adoptPage(DECEMBER);
    answer();
    await refresh;
    await settle(card);
    expect(pages(card)).toEqual(['2026-12-01', '2026-12-01']);
    expect(card.events[0].summary).toBe('anna 2026-12-08');
  });

  it('is home again in home’s own month', async () => {
    const card = await mount();
    await loadAhead(card, DECEMBER);
    card._viewHost.adoptPage(DECEMBER);
    expect(card._viewHost.adoptPage(new Date(2026, 10, 9))).toBe(true);
    expect(pages(card)).toEqual([null, null]);
  });
});

it('draws of another month’s events what it draws of its own', async () => {
  const card = await mount({
    profiles: [
      { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
      { id: 'ben', name: 'Ben', calendars: ['calendar.ben'], hidden_by_default: true },
    ],
  });
  const { events } = await loadAhead(card, DECEMBER);
  expect(events.map((event) => event._entityId)).toEqual(['calendar.anna', 'calendar.ben']);
  expect(card._viewHost.shownOf(events).map((event) => event._entityId)).toEqual(['calendar.anna']);
});

describe('the month a reader is in', () => {
  it('is what the heading names and the arrows count from', async () => {
    const card = await mount();
    const named = vi.spyOn(card._month, 'namedMonth', 'get').mockReturnValue(new Date(2027, 1, 1));
    card.requestUpdate();
    await settle(card);
    expect(heading(card)).toBe('February 2027');
    await press(card, 'next', false);
    named.mockRestore();
    // The month turned to is the one read from then on, so a second press before it is drawn adds up.
    await press(card, 'next');
    expect(heading(card)).toBe('April 2027');
    await vi.advanceTimersByTimeAsync(TIMING.READING_SETTLED + 50);
    await settle(card);
    expect(card._viewHost.pageRequested()).toBe('2027-04-01');
  });
});

it('hears of a refresh, of the write it is for, and of what is pushed', async () => {
  const card = await mount();
  const heard = vi.spyOn(card._month, 'monthsChanged');
  await card.refreshEvents();
  await card.refreshEvents(3);
  expect(heard.mock.calls.filter(([load]) => load === 'reload')).toEqual([
    ['reload', undefined],
    ['reload', 3],
  ]);
  heard.mockClear();
  (card as unknown as { _onLiveChange(id: string): void })._onLiveChange('calendar.anna');
  expect(heard.mock.calls).toEqual([['live']]);
});

describe('the heading’s slide', () => {
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  const root = () => {
    const box = document.createElement('div');
    box.innerHTML = '<bdi class="toolbar-month-text">May</bdi><svg></svg>';
    box.querySelector<HTMLElement>('bdi')!.animate = animate as never;
    return box;
  };
  const from = () => (animate.mock.lastCall as unknown as unknown[])[0] as [{ transform: string }];

  it('comes from below as time goes on, from above as it goes back, one at a time', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const box = root();
    slideMonth(box, true);
    expect(from()[0].transform).toBe('translateY(0.8em)');
    const first = animate.mock.results[animate.mock.results.length - 1].value;
    slideMonth(box, false);
    expect(from()[0].transform).toBe('translateY(-0.8em)');
    expect(first.cancel).toHaveBeenCalledOnce();
  });

  it('leaves the mark the controls are centered by where it is', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const box = root();
    const cap = document.createElement('span');
    cap.className = 'toolbar-month-cap';
    const still = vi.fn(() => ({ cancel: vi.fn() }));
    cap.animate = still as never;
    box.querySelector('bdi')!.prepend(cap);
    slideMonth(box, true);
    const [[frames]] = still.mock.calls as unknown as [[{ transform: string }]][];
    expect([from()[0].transform, frames[0].transform]).toEqual([
      'translateY(0.8em)',
      'translateY(-0.8em)',
    ]);
  });

  it('is left out for a viewer who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    animate.mockClear();
    slideMonth(root(), true);
    expect(animate).not.toHaveBeenCalled();
  });
});
