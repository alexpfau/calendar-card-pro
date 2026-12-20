/**
 * `start_date: url`: the card starts on the day the page URL names in `?date=`, so a
 * `day_tap_action` that navigates to a day's view opens it on the tapped day.
 *
 * The grammar half reads the anchor and its operators against a query string, and today where
 * there is none. The card half pins how the card takes the day up: on configuration, on Home
 * Assistant's `location-changed`, on back and forward (`popstate`), and on being put back on the
 * page, which is how Home Assistant shows a view it kept while another was shown. It pins that a
 * `popstate` leaving the day alone, as every closing dialog fires, does nothing, that Home goes
 * back to the URL's day, that Month opens its month and a layout's own count runs from it, and
 * that a card whose start date does not read the URL never listens for it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import * as Logger from '../src/utils/logger';
import * as StartDate from '../src/utils/start-date';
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

/** Wednesday, June 17, 2026, mid-morning; the unit project runs on UTC. */
const NOW = new Date(2026, 5, 17, 10, 0);

//-----------------------------------------------------------------------------
// THE GRAMMAR
//-----------------------------------------------------------------------------

describe('a start date anchored on url', () => {
  it('is told from every other start date, in any case and with any spaces', () => {
    for (const value of ['url', 'URL', ' url + 1 ', 'url-mon', 'Url+1w']) {
      expect(StartDate.isUrlAnchored(value), value).toBe(true);
    }
    for (const value of [undefined, '', 'today', 'today+url', 'start_of_week', '2026-06-22', 7]) {
      expect(StartDate.isUrlAnchored(value), String(value)).toBe(false);
    }
  });

  it('stands for the day in ?date=, with its operators applied', () => {
    const at = (value: string, search: string) =>
      StartDate.resolveUrlStartDate(value, search).startDate;

    expect(at('url', '?date=2026-12-22')).toBe('2026-12-22');
    expect(at('url+1', '?date=2026-12-22')).toBe('2026-12-23');
    expect(at('url-7', '?date=2026-12-22')).toBe('2026-12-15');
    expect(at('url+1w', '?date=2026-12-22')).toBe('2026-12-29');
    // December 22, 2026 is a Tuesday: back to its week's Monday, on to its Saturday.
    expect(at('url-mon', '?date=2026-12-22')).toBe('2026-12-21');
    expect(at('url+sat', '?date=2026-12-22')).toBe('2026-12-26');
    expect(at(' URL + 1 ', '?date=2026-12-22')).toBe('2026-12-23');
    // Across a month and a year.
    expect(at('url+10', '?date=2026-12-22')).toBe('2027-01-01');
    // Among other parameters, in any order.
    expect(at('url', '?edit=1&date=2026-03-01&x=y')).toBe('2026-03-01');
  });

  it('is left as written where the URL names no day, and read as today', () => {
    for (const search of ['', '?', '?date=', '?day=2026-12-22', '?edit=1']) {
      expect(StartDate.resolveUrlStartDate('url-mon', search), search).toEqual({
        startDate: 'url-mon',
      });
    }
    const now = new Date(2026, 5, 17, 10);
    expect(StartDate.getTimeWindow(1, 'url', 1, now).start).toEqual(new Date(2026, 5, 17));
    expect(StartDate.getTimeWindow(1, 'url+1', 1, now).start).toEqual(new Date(2026, 5, 18));
    // Wednesday June 17 back to Monday June 15.
    expect(StartDate.getTimeWindow(1, 'url-mon', 1, now).start).toEqual(new Date(2026, 5, 15));
    // So it moves on at midnight, as today does.
    expect(StartDate.startDateFollowsToday('url', now)).toBe(true);
  });

  it('reports a ?date= that is not a real day as YYYY-MM-DD, and reads it as none', () => {
    for (const raw of [
      '2026-2-3',
      '2026-02-30',
      '2026-13-01',
      '0000-01-01',
      'tomorrow',
      '2026-12-22T10:00',
      '22.12.2026',
      ' 2026-12-22',
    ]) {
      expect(
        StartDate.resolveUrlStartDate('url+1', `?date=${encodeURIComponent(raw)}`),
        raw,
      ).toEqual({ startDate: 'url+1', invalid: raw });
    }
  });

  it('leaves a malformed expression as written, for the window to report', () => {
    expect(StartDate.resolveUrlStartDate('url+xyz', '?date=2026-12-22')).toEqual({
      startDate: 'url+xyz',
    });
    expect(StartDate.parseStartDateExpression('url+xyz', 1, new Date()).kind).toBe('error');
  });

  it('never depends on the first day of the week', () => {
    expect(StartDate.isWeekRelative('url')).toBe(false);
    expect(StartDate.isWeekRelative('url-mon')).toBe(false);
  });
});

//-----------------------------------------------------------------------------
// THE CARD
//-----------------------------------------------------------------------------

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  config: Types.Config;
  readonly updateComplete: Promise<boolean>;
}

/** One event a day at 09:00, named for its day, from May through August. */
function eventsBetween(start: Date, end: Date): Types.CalendarEventData[] {
  const events: Types.CalendarEventData[] = [];
  for (let day = new Date(2026, 4, 1); day < new Date(2026, 8, 1);) {
    const key = day.toISOString().slice(0, 10);
    const at = new Date(`${key}T09:00:00.000Z`);
    if (at >= start && at < end) {
      events.push({
        summary: `Event ${key}`,
        start: { dateTime: `${key}T09:00:00.000Z` },
        end: { dateTime: `${key}T09:30:00.000Z` },
      });
    }
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  }
  return events;
}

const callApi = vi.fn();

/** Every window the card asked Home Assistant for, as its first and last-exclusive days. */
function fetched(): Array<[string, string]> {
  return callApi.mock.calls.map((call) => {
    const query = new URLSearchParams(String(call[1]).split('?')[1]);
    return [query.get('start')!.slice(0, 10), query.get('end')!.slice(0, 10)];
  });
}

/** The first day of the window the card asked for last. */
const lastStart = (): string | undefined => {
  const windows = fetched();
  return windows[windows.length - 1]?.[0];
};

function hass(): Record<string, unknown> {
  return {
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { supported_features: 7 },
      },
    },
    locale: { language: 'en' },
    callApi,
    localize: (key: string) =>
      ({
        'ui.common.previous': 'Previous',
        'ui.common.next': 'Next',
      })[key] ?? key,
  };
}

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 3; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

const BASE: Partial<Types.Config> = {
  entities: ['calendar.anna'],
  days_to_show: 1,
  start_date: 'url',
  first_day_of_week: 'monday',
  show_past_events: true,
  toolbar: {
    show: true,
    navigation: true,
    view_switcher: false,
    add_event: false,
    reset: false,
    refresh: false,
    search: false,
    legend: false,
  },
};

/** Puts the card on the page at `path`, configured with `overrides`. */
async function mount(path: string, overrides: Partial<Types.Config> = {}): Promise<CardUnderTest> {
  window.history.replaceState(null, '', path);
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(buildConfig({ ...BASE, ...overrides }));
  card.hass = hass();
  document.body.appendChild(card);
  await settle(card);
  return card;
}

/** Navigates as Home Assistant does: a new history entry, then `location-changed`. */
async function navigate(card: CardUnderTest, path: string): Promise<void> {
  window.history.pushState(null, '', path);
  window.dispatchEvent(new Event('location-changed'));
  await settle(card);
}

/** Back or forward to `path`, as the browser reports it. */
async function pop(card: CardUnderTest, path: string): Promise<void> {
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  await settle(card);
}

const root = (card: CardUnderTest): ShadowRoot => card.shadowRoot!;

async function press(card: CardUnderTest, which: 'previous' | 'home' | 'next'): Promise<void> {
  root(card)
    .querySelectorAll<HTMLButtonElement>('.date-navigation-segment')
    [{ previous: 0, home: 1, next: 2 }[which]].click();
  await settle(card);
}

/** The days on screen, as the hidden live region holds them. */
const range = (card: CardUnderTest): string =>
  root(card).querySelector('.toolbar-range-text')!.textContent!.trim();

/** The days whose events the card draws. */
const drawnDays = (card: CardUnderTest): string[] =>
  [...root(card).querySelectorAll('.event-title')].map((title) =>
    (title.textContent ?? '').trim().replace('Event ', ''),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(NOW);
  callApi.mockReset();
  callApi.mockImplementation(async (_method: string, path: string) => {
    const query = new URLSearchParams(path.split('?')[1]);
    return eventsBetween(new Date(query.get('start')!), new Date(query.get('end')!));
  });
  vi.mocked(Logger.warn).mockClear();
  document.body.innerHTML = '';
  localStorage.clear();
  EventUtils.clearPageStore();
});

afterEach(async () => {
  await new Promise((resolve) => setImmediate(resolve));
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('a card that starts on the day the page URL names', () => {
  it('loads and draws that day', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    expect(fetched()).toEqual([['2026-06-22', '2026-06-23']]);
    expect(drawnDays(card)).toEqual(['2026-06-22']);
    expect(card.config.start_date).toBe('2026-06-22');
  });

  it('starts on today where the URL names no day', async () => {
    const card = await mount('/family/day');
    expect(lastStart()).toBe('2026-06-17');
    expect(drawnDays(card)).toEqual(['2026-06-17']);
    expect(Logger.warn).not.toHaveBeenCalled();
  });

  it('starts on today where ?date= is no day, and says so once', async () => {
    const card = await mount('/family/day?date=2026-02-30');
    expect(lastStart()).toBe('2026-06-17');
    expect(Logger.warn).toHaveBeenCalledTimes(1);
    expect(vi.mocked(Logger.warn).mock.calls[0][0]).toContain('?date=2026-02-30');

    // The same value heard again is not reported again, after another value too.
    await pop(card, '/family/day?date=2026-02-30');
    card.setConfig(buildConfig({ ...BASE }));
    await settle(card);
    await navigate(card, '/family/day?date=2026-06-22');
    await pop(card, '/family/day?date=2026-02-30');
    expect(Logger.warn).toHaveBeenCalledTimes(1);
    await pop(card, '/family/day?date=yesterday');
    expect(Logger.warn).toHaveBeenCalledTimes(2);
  });

  it('takes the URL day up when configured while already on the page', async () => {
    const card = await mount('/family/day?date=2026-06-22', { start_date: 'today' });
    expect(lastStart()).toBe('2026-06-17');
    card.setConfig(buildConfig({ ...BASE }));
    await settle(card);
    expect(lastStart()).toBe('2026-06-22');
    expect(drawnDays(card)).toEqual(['2026-06-22']);
  });

  it('applies its operators to the URL day', async () => {
    await mount('/family/week?date=2026-06-24', { start_date: 'url-mon', days_to_show: 7 });
    // Wednesday June 24 back to Monday June 22.
    expect(fetched()).toEqual([['2026-06-22', '2026-06-29']]);
  });

  it('moves to the day Home Assistant navigates to, and draws it', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    await navigate(card, '/family/day?date=2026-06-25');
    expect(lastStart()).toBe('2026-06-25');
    expect(drawnDays(card)).toEqual(['2026-06-25']);
  });

  it('follows back and forward', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    await navigate(card, '/family/day?date=2026-06-25');
    await pop(card, '/family/day?date=2026-06-22');
    expect(drawnDays(card)).toEqual(['2026-06-22']);
    await pop(card, '/family/day?date=2026-06-25');
    expect(drawnDays(card)).toEqual(['2026-06-25']);
  });

  it('does nothing for a popstate that leaves the day alone, as a closing dialog fires', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    await press(card, 'next');
    const before = callApi.mock.calls.length;
    const config = card.config;
    const paged = range(card);
    await pop(card, '/family/day?date=2026-06-22');
    // Another parameter changing leaves it alone too.
    await pop(card, '/family/day?date=2026-06-22&more-info=calendar.anna');
    expect(callApi.mock.calls.length).toBe(before);
    expect(card.config).toBe(config);
    // The page it was paged to stays.
    expect(range(card)).toBe(paged);
    expect(drawnDays(card)).toEqual(['2026-06-23']);
  });

  it('takes a URL naming today, where it started on today for want of one, and stays on it at midnight', async () => {
    const card = await mount('/family/day');
    await press(card, 'next');
    const before = callApi.mock.calls.length;
    await navigate(card, '/family/day?date=2026-06-17');
    // The same day, so the page it was paged to stays, and nothing is loaded for it.
    expect(card.config.start_date).toBe('2026-06-17');
    expect(callApi.mock.calls.length).toBe(before);
    expect(drawnDays(card)).toEqual(['2026-06-18']);
    await press(card, 'home');
    expect(drawnDays(card)).toEqual(['2026-06-17']);

    // The URL names a day, so the card stays on it as the date changes.
    await vi.advanceTimersByTimeAsync(15 * 60 * 60 * 1000);
    await settle(card);
    expect(new Date().getDate()).toBe(18);
    expect(drawnDays(card)).toEqual(['2026-06-17']);
  });

  it('takes a URL that stops naming today, and moves on with today at midnight', async () => {
    const card = await mount('/family/day?date=2026-06-17');
    const before = callApi.mock.calls.length;
    await navigate(card, '/family/day');
    expect(card.config.start_date).toBe('url');
    expect(drawnDays(card)).toEqual(['2026-06-17']);
    expect(callApi.mock.calls.length).toBe(before);
    // What it holds is loaded for the query it now shows, which the refresh and live updates read.
    const held = card as unknown as { _eventsInstanceId: string; _instanceId: string };
    expect(held._eventsInstanceId).toBe(held._instanceId);

    await vi.advanceTimersByTimeAsync(15 * 60 * 60 * 1000);
    await settle(card);
    expect(new Date().getDate()).toBe(18);
    expect(drawnDays(card)).toEqual(['2026-06-18']);
  });

  it.each([
    ['comes to name today', '/family/day', '/family/day?date=2026-06-17'],
    ['stops naming today', '/family/day?date=2026-06-17', '/family/day'],
  ])(
    'keeps what it draws at home where the URL %s, through a refresh that fails',
    async (_name, from, to) => {
      const card = await mount(from);
      const before = callApi.mock.calls.length;
      await navigate(card, to);
      expect(callApi.mock.calls.length).toBe(before);
      // The events it holds are its own under the new form, so a failing calendar keeps them.
      callApi.mockRejectedValue(new Error('offline'));
      await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);
      await settle(card);
      expect(callApi.mock.calls.length).toBeGreaterThan(before);
      expect(drawnDays(card)).toEqual(['2026-06-17']);
    },
  );

  it.each([
    ['a refresh', 'refresh'],
    ['the load of a card put back on the page', 'reconnect'],
  ])(
    'holds only its own events where the URL names the same day while %s is under way',
    async (_name, how) => {
      const card = await mount('/family/day');
      let release: () => void = () => {};
      callApi.mockImplementationOnce(
        (_method: string, path: string) =>
          new Promise((resolve) => {
            release = () => {
              const query = new URLSearchParams(path.split('?')[1]);
              resolve(eventsBetween(new Date(query.get('start')!), new Date(query.get('end')!)));
            };
          }),
      );
      const before = callApi.mock.calls.length;
      if (how === 'refresh') {
        // The refresh, every 30 minutes, starts and waits for its answer.
        await vi.advanceTimersByTimeAsync(31 * 60 * 1000);
      } else {
        // Put back a minute later, it draws what is cached and asks again.
        await vi.advanceTimersByTimeAsync(60 * 1000);
        card.remove();
        document.body.appendChild(card);
        await settle(card);
      }
      expect(callApi.mock.calls.length).toBe(before + 1);
      await navigate(card, '/family/day?date=2026-06-17');
      release();
      await settle(card);
      expect(drawnDays(card)).toEqual(['2026-06-17']);
      // What it holds is loaded for the query it shows, whichever answer came last.
      const held = card as unknown as { _eventsInstanceId: string; _instanceId: string };
      expect(held._eventsInstanceId).toBe(held._instanceId);
    },
  );

  it('loads the new day where the URL names it just after midnight, before the card moved on', async () => {
    const card = await mount('/family/day');
    expect(drawnDays(card)).toEqual(['2026-06-17']);
    // Past midnight, before the card's own midnight timer has run.
    vi.setSystemTime(new Date(2026, 5, 18, 0, 0, 1));
    await navigate(card, '/family/day?date=2026-06-18');
    expect(lastStart()).toBe('2026-06-18');
    expect(drawnDays(card)).toEqual(['2026-06-18']);
  });

  it('acts on nothing for a URL on another dashboard, which may load while it stays on the page', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    const before = callApi.mock.calls.length;
    const config = card.config;
    await navigate(card, '/config/areas');
    expect(callApi.mock.calls.length).toBe(before);
    expect(card.config).toBe(config);
    // Another view of its own dashboard is its own.
    await navigate(card, '/family/0?date=2026-06-24');
    expect(drawnDays(card)).toEqual(['2026-06-24']);
  });

  it('acts on nothing where the change takes it off the page, as leaving its view does', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    const before = callApi.mock.calls.length;
    const config = card.config;
    // Home Assistant fires `location-changed` while the view being left is still on the page, and
    // takes it off before the next frame.
    window.history.pushState(null, '', '/family/home');
    window.dispatchEvent(new Event('location-changed'));
    card.remove();
    await settle(card);
    expect(callApi.mock.calls.length).toBe(before);
    expect(card.config).toBe(config);

    // Back on its own day, it finds it unchanged.
    window.history.pushState(null, '', '/family/day?date=2026-06-22');
    document.body.appendChild(card);
    await settle(card);
    expect(card.config).toBe(config);
    expect(drawnDays(card)).toEqual(['2026-06-22']);
  });

  it('reads the URL again when it is put back on the page, as Home Assistant shows a kept view', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    card.remove();
    // Home Assistant fires `location-changed` before it puts the view back, while the card is off
    // the page.
    window.history.pushState(null, '', '/family/day?date=2026-06-26');
    window.dispatchEvent(new Event('location-changed'));
    document.body.appendChild(card);
    await settle(card);
    expect(lastStart()).toBe('2026-06-26');
    expect(drawnDays(card)).toEqual(['2026-06-26']);
  });

  it('goes home on a new day from a page, and Home goes back to the URL day', async () => {
    const card = await mount('/family/day?date=2026-06-22');
    const home = range(card);
    await press(card, 'next');
    expect(lastStart()).toBe('2026-06-23');
    await press(card, 'home');
    expect(range(card)).toBe(home);

    await press(card, 'next');
    await navigate(card, '/family/day?date=2026-06-25');
    expect(drawnDays(card)).toEqual(['2026-06-25']);
    await press(card, 'next');
    await press(card, 'home');
    expect(drawnDays(card)).toEqual(['2026-06-25']);
  });

  it('opens the month holding the URL day in Month', async () => {
    const card = await mount('/family/month?date=2026-08-10', { view: 'month' });
    expect(root(card).querySelector('.toolbar-month-text')!.textContent!.trim()).toBe(
      'August 2026',
    );
    // August's weeks from Monday July 27, as `first_day_of_week: monday` starts them.
    expect(lastStart()).toBe('2026-07-27');
  });

  it('starts Month on the week holding the URL day under month → start: week', async () => {
    await mount('/family/month?date=2026-08-13', {
      view: 'month',
      month: { start: 'week' },
    } as Partial<Types.Config>);
    // Thursday August 13 is in the week from Monday August 10.
    expect(lastStart()).toBe('2026-08-10');
  });

  it("runs a layout's own day count from the URL day", async () => {
    await mount('/family/day?date=2026-06-22', { days_to_show: 7, list: { days_to_show: 2 } });
    expect(fetched()).toEqual([['2026-06-22', '2026-06-24']]);
  });

  it('loads the longest count among the layouts it can show, from the URL day', async () => {
    await mount('/family/day?date=2026-06-22', {
      days_to_show: 7,
      list: { days_to_show: 2 },
      column: { days_to_show: 4 },
      toolbar: { ...BASE.toolbar, view_switcher: true, view_switcher_layouts: ['list', 'column'] },
    } as Partial<Types.Config>);
    expect(fetched()).toEqual([['2026-06-22', '2026-06-26']]);
  });

  it('listens for the URL only while it reads it, and only while on the page', async () => {
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    const urlTypes = (spy: typeof added) =>
      spy.mock.calls
        .map(([type]) => type)
        .filter((type) => type === 'location-changed' || type === 'popstate');

    const card = await mount('/family/day', { start_date: 'today' });
    expect(urlTypes(added)).toEqual([]);

    card.setConfig(buildConfig({ ...BASE }));
    expect(urlTypes(added)).toEqual(['location-changed', 'popstate']);
    card.remove();
    expect(urlTypes(removed)).toEqual(['location-changed', 'popstate']);

    // Back on the page, configured to read no URL: it listens to nothing.
    card.setConfig(buildConfig({ ...BASE, start_date: 'start_of_week' }));
    document.body.appendChild(card);
    await settle(card);
    expect(urlTypes(added)).toEqual(['location-changed', 'popstate']);
    const before = callApi.mock.calls.length;
    await navigate(card, '/family/day?date=2026-06-25');
    expect(callApi.mock.calls.length).toBe(before);
  });
});
