/**
 * Progressive rendering on a cold load (#20).
 *
 * Calendars are requested together, but the card used to commit them together too, so one slow
 * calendar held back the first paint of every other. On a cold load, with nothing drawn yet for
 * the window, each calendar is now drawn as it answers. A warm load keeps its cached events
 * until every calendar has answered, so no calendar vanishes and comes back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import * as EventUtils from '../src/utils/events';

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  isLoading: boolean;
  isInitialLoad: boolean;
  readonly updateComplete: Promise<boolean>;
  updateEvents(force?: boolean): Promise<void>;
}

const EVENTS: Record<string, Types.CalendarEventData[]> = {
  'calendar.anna': [
    {
      summary: 'Anna swim',
      start: { dateTime: '2026-06-17T15:00:00Z' },
      end: { dateTime: '2026-06-17T16:00:00Z' },
    },
  ],
  'calendar.ben': [
    {
      summary: 'Ben piano',
      start: { dateTime: '2026-06-17T17:00:00Z' },
      end: { dateTime: '2026-06-17T18:00:00Z' },
    },
  ],
  'calendar.leo': [
    {
      summary: 'Leo football',
      start: { dateTime: '2026-06-17T12:00:00Z' },
      end: { dateTime: '2026-06-17T13:00:00Z' },
    },
  ],
  // After the grid's last hour, so the grid draws no block for it.
  'calendar.mia': [
    {
      summary: 'Mia late show',
      start: { dateTime: '2026-06-17T22:30:00Z' },
      end: { dateTime: '2026-06-17T23:30:00Z' },
    },
  ],
  // Tomorrow, on a day a narrow grid sheds.
  'calendar.noah': [
    {
      summary: 'Noah dentist',
      start: { dateTime: '2026-06-18T15:00:00Z' },
      end: { dateTime: '2026-06-18T16:00:00Z' },
    },
  ],
  // Later in the week, on Sunday and Monday.
  'calendar.ivy': [
    {
      summary: 'Ivy hike',
      start: { dateTime: '2026-06-21T09:00:00Z' },
      end: { dateTime: '2026-06-21T12:00:00Z' },
    },
  ],
  'calendar.max': [
    {
      summary: 'Max gym',
      start: { dateTime: '2026-06-22T09:00:00Z' },
      end: { dateTime: '2026-06-22T10:00:00Z' },
    },
  ],
  // Over before the card loads, so with past events hidden it draws nothing.
  'calendar.clara': [
    {
      summary: 'Clara breakfast',
      start: { dateTime: '2026-06-17T07:00:00Z' },
      end: { dateTime: '2026-06-17T08:00:00Z' },
    },
  ],
};

/** How long each calendar takes to answer, and whether it fails or answers with nothing. */
type Answer = { after: number; fail?: boolean; empty?: boolean };

function hassFor(answers: Record<string, Answer>) {
  const callApi = vi.fn((_method: string, path: string) => {
    const id = path.slice('calendars/'.length).split('?')[0];
    const answer = answers[id] ?? { after: 0 };
    return new Promise((resolve, reject) =>
      setTimeout(() => {
        if (answer.fail) reject(new Error('Internal Server Error'));
        else resolve(answer.empty ? [] : EVENTS[id]);
      }, answer.after),
    );
  });
  const hass = {
    states: {},
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    callApi,
    callService: vi.fn(),
  } as unknown as Types.Hass;
  return { hass, callApi };
}

/** Attached with hass already set, as Home Assistant does: the card starts its own load. */
function attach(hass: Types.Hass, entities: string[]): CardUnderTest {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({ entities, days_to_show: 1 });
  card.hass = hass;
  document.body.appendChild(card);
  return card;
}

async function settleFor(card: CardUnderTest, ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await card.updateComplete;
}

const drawn = (card: CardUnderTest): string[] =>
  [...card.shadowRoot!.querySelectorAll('.event-title')].map((el) => el.textContent!.trim());

const failureNotice = (card: CardUnderTest): string =>
  card.shadowRoot!.querySelector('.fetch-error')?.textContent?.trim() ?? '';

/**
 * Answers each calendar with one event on the first day of the window asked for, or fails
 * where `failOn` names that day.
 */
function pagedHass(answers: Record<string, Answer & { failOn?: string }>) {
  const callApi = vi.fn((_method: string, path: string) => {
    const id = path.slice('calendars/'.length).split('?')[0];
    const day = new URLSearchParams(path.split('?')[1]).get('start')!.slice(0, 10);
    const name = id === 'calendar.anna' ? 'Anna swim' : 'Ben piano';
    return new Promise((resolve, reject) =>
      setTimeout(
        () =>
          answers[id].failOn === day
            ? reject(new Error('Internal Server Error'))
            : resolve([
                {
                  summary: `${name} ${day}`,
                  start: { dateTime: `${day}T15:00:00Z` },
                  end: { dateTime: `${day}T16:00:00Z` },
                },
              ]),
        answers[id].after,
      ),
    );
  });
  return {
    states: {},
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    callApi,
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

/** Answers each calendar with one event on every day of the window asked for. */
function dailyHass(answers: Record<string, Answer>) {
  const callApi = vi.fn((_method: string, path: string) => {
    const id = path.slice('calendars/'.length).split('?')[0];
    const query = new URLSearchParams(path.split('?')[1]);
    const name = id === 'calendar.anna' ? 'Anna swim' : 'Ben piano';
    const events: Types.CalendarEventData[] = [];
    for (
      let day = new Date(query.get('start')!);
      day < new Date(query.get('end')!);
      day = new Date(day.getTime() + 86_400_000)
    ) {
      const date = day.toISOString().slice(0, 10);
      events.push({
        summary: `${name} ${date}`,
        start: { dateTime: `${date}T15:00:00Z` },
        end: { dateTime: `${date}T16:00:00Z` },
      });
    }
    return new Promise((resolve) => setTimeout(() => resolve(events), answers[id].after));
  });
  return {
    states: {},
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    callApi,
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

/** Anna has an event on every day of the window asked for; Ben has an all-day trip, 17–19 June. */
function tripHass(answers: Record<string, Answer>) {
  const daily = dailyHass(answers);
  const callApi = vi.fn((method: string, path: string) => {
    const id = path.slice('calendars/'.length).split('?')[0];
    if (id !== 'calendar.ben') return daily.callApi(method, path);
    return new Promise((resolve) =>
      setTimeout(
        () =>
          resolve([
            { summary: 'Ben trip', start: { date: '2026-06-17' }, end: { date: '2026-06-20' } },
          ]),
        answers[id].after,
      ),
    );
  });
  return { ...daily, callApi } as unknown as Types.Hass;
}

beforeEach(() => {
  // Pages are kept page-wide, and one case's page must not be another's cache.
  EventUtils.clearPageStore();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(async () => {
  // Settle every request still out. The requests are shared page-wide by calendar and dates,
  // so one left pending would be joined by the next case and decide what it sees. The cards go
  // first, so none of them starts another request, a failure's retry, while time passes.
  document.body.replaceChildren();
  await vi.advanceTimersByTimeAsync(60_000);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a cold load', () => {
  it('draws the calendars that answered while a slow one is still out', async () => {
    const { hass, callApi } = hassFor({
      'calendar.anna': { after: 100 },
      'calendar.ben': { after: 3000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);

    await settleFor(card, 200);

    expect(drawn(card)).toEqual(['Anna swim']);
    expect(card.isLoading).toBe(true);
    expect(failureNotice(card)).toBe('');

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    expect(card.isLoading).toBe(false);
    expect(callApi).toHaveBeenCalledTimes(2);
  });

  it('draws only once when every calendar answers together', async () => {
    const { hass } = hassFor({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 100 } });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    const render = vi.spyOn(card as unknown as { render(): unknown }, 'render');

    await settleFor(card, 200);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    // The loading state, then the full result. A partial draw in between would be a third.
    expect(render.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('keeps its loading state while the calendars that answered have nothing to draw', async () => {
    // Drawing them would claim the day is empty until the slow calendar arrives.
    const { hass } = hassFor({
      'calendar.anna': { after: 100, empty: true },
      'calendar.ben': { after: 3000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);

    await settleFor(card, 200);

    expect(card.isInitialLoad).toBe(true);

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Ben piano']);
  });

  it('names a failed calendar only once every calendar has answered', async () => {
    // Anna fails first. Leo's answer is drawn while Ben is still out, with no notice yet.
    const { hass } = hassFor({
      'calendar.anna': { after: 100, fail: true },
      'calendar.leo': { after: 150 },
      'calendar.ben': { after: 3000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.leo', 'calendar.ben']);

    await settleFor(card, 200);
    expect(drawn(card)).toEqual(['Leo football']);
    expect(failureNotice(card)).toBe('');

    await settleFor(card, 3000);
    expect(drawn(card)).toEqual(['Leo football', 'Ben piano']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('keeps its loading state while what answered would draw no event', async () => {
    // Clara's only event is over, and past events are hidden: drawing her answer would show
    // the day as empty while Ben is still out.
    const { hass } = hassFor({
      'calendar.clara': { after: 100 },
      'calendar.ben': { after: 3000 },
    });
    const card = attach(hass, ['calendar.clara', 'calendar.ben']);

    await settleFor(card, 200);

    expect(card.isInitialLoad).toBe(true);

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Ben piano']);
  });

  it('draws nothing of a request a newer one has replaced', async () => {
    const { hass } = hassFor({
      'calendar.anna': { after: 100 },
      'calendar.ben': { after: 3000 },
      'calendar.leo': { after: 3000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 0);

    card.setConfig({ entities: ['calendar.leo'], days_to_show: 1 });
    await settleFor(card, 200);

    expect(drawn(card)).not.toContain('Anna swim');

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Leo football']);
  });

  it("is not held back by a replaced request's answer arriving after its own", async () => {
    // Released by hand: Leo answers the new request, then Anna the replaced one, in one task.
    const pending: Array<[string, () => void]> = [];
    const release = (id: string): void => {
      const index = pending.findIndex(([key]) => key === id);
      pending.splice(index, 1)[0][1]();
    };
    const callApi = vi.fn((_method: string, path: string) => {
      const id = path.slice('calendars/'.length).split('?')[0];
      return new Promise((resolve) => pending.push([id, () => resolve(EVENTS[id])]));
    });
    const hass = {
      states: {},
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      callApi,
      callService: vi.fn(),
    } as unknown as Types.Hass;
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 0);
    card.setConfig({ entities: ['calendar.leo', 'calendar.ben'], days_to_show: 1 });
    await settleFor(card, 0);

    release('calendar.leo');
    release('calendar.anna');
    await settleFor(card, 10);

    expect(drawn(card)).toEqual(['Leo football']);
    while (pending.length) pending.shift()![1]();
  });

  it('is shared with a second card that joins the request', async () => {
    const { hass, callApi } = hassFor({
      'calendar.anna': { after: 100 },
      'calendar.ben': { after: 3000 },
    });
    const first = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(first, 150);
    expect(drawn(first)).toEqual(['Anna swim']);
    // Joins after Anna answered, so it can only learn of her from what the request kept.
    const second = attach(hass, ['calendar.anna', 'calendar.ben']);

    await settleFor(second, 50);

    expect(drawn(second)).toEqual(['Anna swim']);
    await settleFor(second, 3000);
    expect(callApi).toHaveBeenCalledTimes(2);
  });
});

describe('a page of dates not shown before', () => {
  it('draws the calendars that answered on the new page, under its own dates', async () => {
    // Ben failed on today's page; whether he fails on the next is not known until he answers.
    const hass = pagedHass({
      'calendar.anna': { after: 100 },
      'calendar.ben': { after: 3000, failOn: '2026-06-17' },
    });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 1,
      toolbar: {
        show: true,
        navigation: true,
        view_switcher: false,
        add_event: false,
        reset: false,
        refresh: false,
      },
    });
    card.hass = hass;
    document.body.appendChild(card);
    await settleFor(card, 3100);
    expect(drawn(card)).toEqual(['Anna swim 2026-06-17']);
    expect(failureNotice(card)).toContain('calendar.ben');

    card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settleFor(card, 200);

    expect(drawn(card)).toEqual(['Anna swim 2026-06-18']);
    expect(failureNotice(card)).toBe('');

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Anna swim 2026-06-18', 'Ben piano 2026-06-18']);
    expect(failureNotice(card)).toBe('');
  });
});

describe('a load the view would not draw', () => {
  it("keeps its loading state while what answered lies outside the grid's hours", async () => {
    const { hass } = hassFor({ 'calendar.mia': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({ view: 'grid', entities: ['calendar.mia', 'calendar.ben'], days_to_show: 1 });
    card.hass = hass;
    document.body.appendChild(card);

    await settleFor(card, 200);

    expect(card.isInitialLoad).toBe(true);

    await settleFor(card, 3000);

    expect(card.isInitialLoad).toBe(false);
    expect(card.shadowRoot!.textContent).toContain('Ben piano');
  });

  it('keeps its loading state while what answered lies on a day the width sheds', async () => {
    // Three days, measured to one column: only today is drawn, and Noah's only event is
    // tomorrow's.
    const { hass } = hassFor({ 'calendar.noah': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest & {
      _handleWidthMeasured(widthPx: number): void;
      _shownColumnCount: number;
    };
    card.setConfig({ view: 'grid', entities: ['calendar.noah', 'calendar.ben'], days_to_show: 3 });
    card.hass = hass;
    document.body.appendChild(card);
    await settleFor(card, 10);
    card._handleWidthMeasured(200);
    await card.updateComplete;
    expect(card._shownColumnCount).toBe(1);

    await settleFor(card, 200);

    expect(card.isInitialLoad).toBe(true);

    await settleFor(card, 3000);

    expect(card.shadowRoot!.textContent).toContain('Ben piano');
  });
});

describe('a start date not shown before', () => {
  it('draws the calendars that answered under the new dates', async () => {
    const hass = pagedHass({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 3100);
    expect(drawn(card)).toEqual(['Anna swim 2026-06-17', 'Ben piano 2026-06-17']);

    card.setConfig({
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 1,
      start_date: '2026-06-24',
    });
    await settleFor(card, 200);

    expect(drawn(card)).toEqual(['Anna swim 2026-06-24']);

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Anna swim 2026-06-24', 'Ben piano 2026-06-24']);
  });
});

describe('the next day, at midnight', () => {
  it('keeps the days still on screen drawn until every calendar has answered', async () => {
    // Two days from today: at midnight the window moves one day, and the 18th, still on
    // screen, must not lose Ben while only Anna has answered.
    vi.setSystemTime(new Date('2026-06-17T23:58:00Z'));
    const hass = dailyHass({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    (card as unknown as { setConfig(c: unknown): void }).setConfig({
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 2,
    });
    await settleFor(card, 3100);
    expect(drawn(card)).toContain('Ben piano 2026-06-18');

    // Past midnight, and the load the midnight timer starts is out.
    await settleFor(card, 2 * 60_000 - 3100 + 1300);

    expect(drawn(card)).toContain('Ben piano 2026-06-18');

    await settleFor(card, 3000);

    expect(drawn(card)).toContain('Ben piano 2026-06-19');
  });

  it("keeps a slow calendar's trip on a one-day card while the trip goes on", async () => {
    // The trip was loaded for the 17th and is drawn on the 18th as well, beyond the window it
    // was loaded for: the midnight load must not take it off while only Anna has answered.
    vi.setSystemTime(new Date('2026-06-17T23:58:00Z'));
    const hass = tripHass({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 3100);
    expect(drawn(card)).toContain('Ben trip');

    await settleFor(card, 2 * 60_000 - 3100 + 1300);

    expect(drawn(card)).toEqual(['Ben trip']);

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Ben trip', 'Anna swim 2026-06-18']);
  });
});

describe('a retry after every calendar failed', () => {
  it('draws the calendars that answered, with nothing drawn to keep', async () => {
    const answers: Record<string, Answer> = {
      'calendar.anna': { after: 100, fail: true },
      'calendar.ben': { after: 100, fail: true },
    };
    const { hass, callApi } = hassFor(answers);
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 200);
    expect(drawn(card)).toEqual([]);
    expect(failureNotice(card)).toContain('calendar.anna');

    answers['calendar.anna'] = { after: 100 };
    answers['calendar.ben'] = { after: 3000 };
    // The retry starts a minute after the failure, and Anna answers it 100 ms later.
    await settleFor(card, 60_300);

    expect(callApi).toHaveBeenCalledTimes(4);
    expect(drawn(card)).toEqual(['Anna swim']);
    expect(card.isLoading).toBe(true);

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
  });
});

describe('a page with the same dates home loads', () => {
  it('is drawn as it answers, since its days are not on screen', async () => {
    // A week from the start of the week, shed to one column: home draws Wednesday, and the
    // page starting Monday loads exactly home's dates but shows other days.
    const hass = dailyHass({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest & {
      _handleWidthMeasured(widthPx: number): void;
      _pages: { goToPickedDate(value: string): void; pageShown: string | null };
    };
    card.setConfig({
      view: 'grid',
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 7,
      start_date: 'start_of_week',
      toolbar: { show: true, navigation: true, view_switcher: false, add_event: false },
    });
    card.hass = hass;
    document.body.appendChild(card);
    await settleFor(card, 10);
    card._handleWidthMeasured(200);
    await settleFor(card, 3100);

    card._pages.goToPickedDate('2026-06-15');
    await settleFor(card, 200);

    expect(card._pages.pageShown).toBe('2026-06-15');
    expect(card.shadowRoot!.textContent).toContain('Anna swim 2026-06-15');
  });
});

describe('days drawn, against days loaded', () => {
  type Measured = CardUnderTest & {
    _handleWidthMeasured(widthPx: number): void;
    _pages: { goToPickedDate(value: string): void; pageShown: string | null };
  };

  function weekGrid(hass: Types.Hass): Measured {
    const card = document.createElement('calendar-card-pro-dev') as unknown as Measured;
    card.setConfig({
      view: 'grid',
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 7,
      toolbar: { show: true, navigation: true, view_switcher: false, add_event: false },
    });
    card.hass = hass;
    document.body.appendChild(card);
    return card;
  }

  it('draws a page as it answers when the width narrowed after the week was loaded', async () => {
    // Loaded at full width, then narrowed to one column: only today is drawn. Tomorrow was
    // loaded but is not on screen, so its page is new to the eye.
    const hass = dailyHass({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = weekGrid(hass);
    await settleFor(card, 3100);
    card._handleWidthMeasured(200);
    await card.updateComplete;

    card._pages.goToPickedDate('2026-06-18');
    await settleFor(card, 200);

    expect(card._pages.pageShown).toBe('2026-06-18');
    expect(card.shadowRoot!.textContent).toContain('Anna swim 2026-06-18');
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);

  it('keeps the day on screen at midnight when a week was loaded behind one column', async () => {
    // The 18th was loaded the day before and is the day drawn after midnight; the midnight
    // load must not take Ben off it while only Anna has answered.
    vi.setSystemTime(new Date('2026-06-17T23:58:00Z'));
    const hass = dailyHass({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = weekGrid(hass);
    await settleFor(card, 10);
    card._handleWidthMeasured(200);
    await settleFor(card, 3100);

    await settleFor(card, 2 * 60_000 - 3110 + 1300);

    expect(card.shadowRoot!.textContent).toContain('Ben piano 2026-06-18');
  });

  it('draws the next month as it answers while a calendar is still out', async () => {
    // November's load spans its six weeks from 26 October. December's rows start on 30 November,
    // so a partial draw measured against November's window would leave December a week of room
    // and hide Anna's 10 December until Ben timed out.
    vi.setSystemTime(new Date('2026-11-21T07:30:00Z'));
    const callApi = vi.fn((_method: string, path: string) => {
      const id = path.slice('calendars/'.length).split('?')[0];
      const start = new URLSearchParams(path.split('?')[1]).get('start')!;
      const home = start < '2026-11-01';
      if (id === 'calendar.ben') {
        return home ? Promise.resolve([]) : new Promise(() => undefined);
      }
      return Promise.resolve(
        home
          ? [
              {
                summary: 'Anna November',
                start: { dateTime: '2026-11-25T09:00:00Z' },
                end: { dateTime: '2026-11-25T10:00:00Z' },
              },
            ]
          : [
              {
                summary: 'Anna December',
                start: { dateTime: '2026-12-10T09:00:00Z' },
                end: { dateTime: '2026-12-10T10:00:00Z' },
              },
            ],
      );
    });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({
      view: 'month',
      entities: ['calendar.anna', 'calendar.ben'],
      toolbar: { show: true, navigation: true, view_switcher: false, add_event: false },
    });
    card.hass = {
      states: {},
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      callApi,
      callService: vi.fn(),
    } as unknown as Types.Hass;
    document.body.appendChild(card);
    await settleFor(card, 100);
    expect(card.shadowRoot!.textContent).toContain('Anna November');

    [...card.shadowRoot!.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => /next/i.test(button.getAttribute('aria-label') ?? ''))!
      .click();
    await settleFor(card, 200);

    expect(card.isLoading).toBe(true);
    expect(card.shadowRoot!.textContent).toContain('Anna December');
  });

  it("draws today as it answers over yesterday's saved events", async () => {
    // One day per page: yesterday's events, still under a day old, are drawn for today on
    // opening, and none of them is on today. Today's calendars draw as they answer.
    const hass = dailyHass({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const yesterday = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(yesterday, 3100);
    expect(drawn(yesterday)).toEqual(['Anna swim 2026-06-17', 'Ben piano 2026-06-17']);
    yesterday.remove();

    vi.setSystemTime(new Date('2026-06-18T08:00:00Z'));
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 200);

    expect(drawn(card)).toEqual(['Anna swim 2026-06-18']);
  });
});

describe('a reload of the days on screen', () => {
  it('keeps them drawn when the width sheds days and empty days are not drawn', async () => {
    // A week in two columns, without the date navigation: the columns are the first two days
    // with events, Sunday and Monday, not today and tomorrow. Reloading them must not take Max
    // off while only Ivy has answered.
    const { hass } = hassFor({ 'calendar.ivy': { after: 100 }, 'calendar.max': { after: 3000 } });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest & {
      _handleWidthMeasured(widthPx: number): void;
      _shownColumnCount: number;
      refreshEvents(): Promise<void>;
    };
    card.setConfig({
      view: 'grid',
      entities: ['calendar.ivy', 'calendar.max'],
      days_to_show: 7,
      time_grid: { show_empty_days: false },
    });
    card.hass = hass;
    document.body.appendChild(card);
    await settleFor(card, 10);
    card._handleWidthMeasured(300);
    await settleFor(card, 3100);
    expect(card._shownColumnCount).toBe(2);
    expect(card.shadowRoot!.textContent).toContain('Max gym');

    void card.refreshEvents();
    await settleFor(card, 200);

    expect(card.isLoading).toBe(true);
    expect(card.shadowRoot!.textContent).toContain('Max gym');

    await settleFor(card, 3000);

    expect(card.shadowRoot!.textContent).toContain('Ivy hike');
    expect(card.shadowRoot!.textContent).toContain('Max gym');
  });
});

describe('a calendar the legend hides', () => {
  it('keeps the loading state while only it has answered', async () => {
    const { hass } = hassFor({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest & {
      _calendarFilter: { hiddenCalendars: ReadonlySet<string> };
    };
    card.setConfig({
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 1,
      toolbar: { show: true, legend: true, view_switcher: false, add_event: false },
    });
    card.hass = hass;
    document.body.appendChild(card);
    // After attaching, which reads the calendars this device hides from its storage. The filter
    // hides profiles: Anna's calendar's, named for its object id.
    card._calendarFilter.hiddenCalendars = new Set(['profile:anna']);

    await settleFor(card, 200);

    expect(card.isInitialLoad).toBe(true);

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Ben piano']);
  });
});

describe('a configuration change on the same dates', () => {
  it('keeps the events drawn until every calendar has answered', async () => {
    // A card whose configuration changes in place, outside the editor's preview (which builds a
    // new card for every edit): adding a calendar must not take the others away for as long as
    // the slowest one takes.
    const { hass } = hassFor({
      'calendar.anna': { after: 100 },
      'calendar.ben': { after: 3000 },
      'calendar.leo': { after: 3000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 3100);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    card.setConfig({
      entities: ['calendar.anna', 'calendar.ben', 'calendar.leo'],
      days_to_show: 1,
    });
    await settleFor(card, 200);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    await settleFor(card, 3000);

    expect(drawn(card)).toEqual(['Leo football', 'Anna swim', 'Ben piano']);
  });
});

describe('a warm load', () => {
  it('keeps every cached calendar until every calendar has answered', async () => {
    const { hass } = hassFor({ 'calendar.anna': { after: 0 }, 'calendar.ben': { after: 0 } });
    const earlier = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(earlier, 10);
    expect(drawn(earlier)).toEqual(['Anna swim', 'Ben piano']);
    earlier.remove();
    await vi.advanceTimersByTimeAsync(60_000);

    const slow = hassFor({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 3000 } });
    const card = attach(slow.hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 200);

    // The appear load refetches in the background (`refresh_on_navigate`), and while it is out
    // the cached Ben stays drawn rather than giving way to Anna's fresh answer alone.
    expect(slow.callApi).toHaveBeenCalled();
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    await settleFor(card, 3000);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
  });
});

describe('a calendar still out (backlog item 837)', () => {
  const waiting = (card: CardUnderTest): HTMLElement | null =>
    card.shadowRoot!.querySelector('.calendar-waiting');

  /** What the delayed animation does in a browser: happy-dom runs no CSS animation. */
  async function reveal(card: CardUnderTest): Promise<void> {
    waiting(card)!.dispatchEvent(new Event('animationstart'));
    await card.updateComplete;
  }

  it('draws its line hidden and empty, naming nothing, until the wait reveals it', async () => {
    const { hass } = hassFor({
      'calendar.anna': { after: 100, empty: true },
      'calendar.ben': { after: 10_000 },
      'calendar.leo': { after: 5000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.ben', 'calendar.leo']);

    await settleFor(card, 200);
    expect(waiting(card)?.classList.contains('shown')).toBe(false);
    expect(waiting(card)?.textContent).toBe('');

    // The element that waited is the one revealed, so its live region reads the names.
    const waited = waiting(card);
    await reveal(card);
    expect(waiting(card)).toBe(waited);
    expect(waiting(card)?.classList.contains('shown')).toBe(true);
    expect(waiting(card)?.textContent?.trim()).toBe('Still loading: calendar.ben, calendar.leo');

    await settleFor(card, 5000);
    expect(drawn(card)).toEqual(['Leo football']);
    expect(waiting(card)?.textContent?.trim()).toBe('Still loading: calendar.ben');

    await settleFor(card, 5000);
    expect(waiting(card)).toBeNull();
    expect(drawn(card)).toEqual(['Leo football', 'Ben piano']);
  });

  it('starts its own wait when a load replaces another, never the one it replaced', async () => {
    const { hass } = hassFor({
      'calendar.ben': { after: 10_000 },
      'calendar.leo': { after: 300 },
    });
    const card = attach(hass, ['calendar.ben']);
    await settleFor(card, 200);
    const replaced = waiting(card)!;

    card.setConfig({ entities: ['calendar.leo'], days_to_show: 1 });
    await settleFor(card, 0);
    expect(waiting(card)).not.toBe(replaced);
    // What is left of the replaced load's wait runs out: the new load is not named for it.
    replaced.dispatchEvent(new Event('animationstart'));
    await card.updateComplete;
    expect(waiting(card)?.classList.contains('shown')).toBe(false);

    await settleFor(card, 400);
    expect(waiting(card)).toBeNull();
    expect(drawn(card)).toEqual(['Leo football']);
  });

  it('names what a page of dates not shown before waits for, from its loading draw', async () => {
    const hass = pagedHass({
      'calendar.anna': { after: 100 },
      'calendar.ben': { after: 100 },
    });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 1,
      toolbar: { show: true, navigation: true, view_switcher: false, add_event: false },
    });
    card.hass = hass;
    document.body.appendChild(card);
    await settleFor(card, 200);
    expect(waiting(card)).toBeNull();

    const slow = hass.callApi as unknown as ReturnType<typeof vi.fn>;
    slow.mockImplementation(() => new Promise(() => {}));
    card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settleFor(card, 200);
    expect(waiting(card)?.textContent).toBe('');

    await reveal(card);
    expect(waiting(card)?.textContent?.trim()).toBe('Still loading: calendar.anna, calendar.ben');
  });

  it('names what a retry waits for above the failures that still stand', async () => {
    const answers: Record<string, Answer> = {
      'calendar.anna': { after: 100, fail: true },
      'calendar.ben': { after: 100, fail: true },
    };
    const { hass } = hassFor(answers);
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 200);
    expect(waiting(card)).toBeNull();

    answers['calendar.anna'] = { after: 10_000 };
    answers['calendar.ben'] = { after: 10_000 };
    // The retry starts a minute after the failure.
    await settleFor(card, 60_100);
    expect(waiting(card)?.textContent).toBe('');
    expect(failureNotice(card)).toContain('calendar.anna');

    await reveal(card);
    expect(waiting(card)?.textContent?.trim()).toBe('Still loading: calendar.anna, calendar.ben');
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('draws only the notice where the one calendar that answered is hidden in the legend', async () => {
    const { hass } = hassFor({
      'calendar.anna': { after: 40_000 },
      'calendar.ben': { after: 100, empty: true },
    });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest & {
      _calendarFilter: { hiddenCalendars: ReadonlySet<string> };
    };
    card.setConfig({
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 1,
      toolbar: { show: true, legend: true, view_switcher: false, add_event: false },
    });
    card.hass = hass;
    document.body.appendChild(card);
    // The key the filter holds: Ben's calendar's profile, as a press on its chip stores it.
    card._calendarFilter.hiddenCalendars = new Set(['profile:ben']);

    await settleFor(card, 30_200);
    expect(drawn(card)).toEqual([]);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('never names what a load waits for while the events on screen stay drawn', async () => {
    const answers: Record<string, Answer> = {
      'calendar.anna': { after: 100 },
      'calendar.ben': { after: 100 },
    };
    const { hass } = hassFor(answers);
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 200);

    answers['calendar.ben'] = { after: 10_000 };
    void card.updateEvents('network' as unknown as boolean);
    await settleFor(card, 200);
    const line = waiting(card);
    line?.dispatchEvent(new Event('animationstart'));
    await card.updateComplete;

    expect(waiting(card)?.classList.contains('shown') ?? false).toBe(false);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
  });

  it('keeps the element that waited when the failures above it clear', async () => {
    const answers: Record<string, Answer> = {
      'calendar.anna': { after: 100, fail: true },
      'calendar.ben': { after: 100, fail: true },
    };
    const { hass } = hassFor(answers);
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);
    await settleFor(card, 200);

    answers['calendar.anna'] = { after: 1000 };
    answers['calendar.ben'] = { after: 10_000 };
    await settleFor(card, 60_100);
    const waited = waiting(card);
    expect(failureNotice(card)).toContain('calendar.anna');

    // Anna's answer is drawn, which clears the earlier failures under the line.
    await settleFor(card, 1000);
    expect(drawn(card)).toEqual(['Anna swim']);
    expect(failureNotice(card)).toBe('');
    expect(waiting(card)).toBe(waited);
  });

  it("draws a request's own line when it starts while another's is out, for what is left of its wait", async () => {
    const { hass } = hassFor({ 'calendar.ben': { after: 10_000 } });
    const card = attach(hass, ['calendar.ben']);
    await settleFor(card, 200);
    const replaced = waiting(card)!;

    // A second load while the first is out: the card is loading already, so nothing redraws.
    void card.updateEvents('reload' as unknown as boolean);
    await settleFor(card, 0);
    // The first load's cue, 2 seconds after it started: the second has waited 1.8 of its own.
    await settleFor(card, 1800);
    replaced.dispatchEvent(new Event('animationstart'));
    await card.updateComplete;

    expect(waiting(card)).not.toBe(replaced);
    expect(waiting(card)?.classList.contains('shown')).toBe(false);
    expect(waiting(card)?.style.animationDelay).toBe('200ms');
    await reveal(card);
    expect(waiting(card)?.textContent?.trim()).toBe('Still loading: calendar.ben');
  });

  it("waits only what is left of a request's wait when any draw shows its line late", async () => {
    const { hass } = hassFor({ 'calendar.ben': { after: 10_000 } });
    const card = attach(hass, ['calendar.ben']);
    await settleFor(card, 200);
    const replaced = waiting(card)!;

    void card.updateEvents('reload' as unknown as boolean);
    await settleFor(card, 1500);
    // Something else draws the card before the first load's cue fires.
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await card.updateComplete;

    expect(waiting(card)).not.toBe(replaced);
    expect(waiting(card)?.style.animationDelay).toBe('500ms');
  });

  it('waits as long as the stylesheet delays the reveal', () => {
    const delay =
      /\.calendar-waiting\s*\{[^}]*animation:\s*calendar-card-waiting\s+1ms\s+(\d+)s;/.exec(
        cardStyles.cssText,
      );
    expect(Number(delay?.[1]) * 1000).toBe(Constants.TIMING.WAITING_NOTICE_DELAY);
  });

  it('leaves no line behind on a load whose calendars answer in time', async () => {
    const { hass } = hassFor({ 'calendar.anna': { after: 100 }, 'calendar.ben': { after: 300 } });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);

    await settleFor(card, 50);
    expect(waiting(card)?.textContent).toBe('');
    await settleFor(card, 400);

    expect(waiting(card)).toBeNull();
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
  });

  it('draws the days, empty, beside the notice when a calendar answered by the deadline', async () => {
    const { hass } = hassFor({
      'calendar.anna': { after: 100, empty: true },
      'calendar.ben': { after: 40_000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);

    await settleFor(card, 200);
    expect(card.isInitialLoad).toBe(true);

    await settleFor(card, 30_000);
    expect(card.isInitialLoad).toBe(false);
    expect(drawn(card)).toEqual(['No events from the calendars that loaded']);
    expect(failureNotice(card)).toContain('calendar.ben');
    expect(waiting(card)).toBeNull();
  });

  it('draws only the notice when no calendar answered by the deadline', async () => {
    const { hass } = hassFor({
      'calendar.anna': { after: 40_000 },
      'calendar.ben': { after: 40_000 },
    });
    const card = attach(hass, ['calendar.anna', 'calendar.ben']);

    await settleFor(card, 200);
    await reveal(card);
    expect(waiting(card)?.textContent?.trim()).toBe('Still loading: calendar.anna, calendar.ben');

    await settleFor(card, 30_000);
    expect(card.shadowRoot!.querySelector('.content-container')?.children.length).toBe(0);
    expect(failureNotice(card)).toContain('calendar.anna');
    expect(failureNotice(card)).toContain('calendar.ben');
    expect(waiting(card)).toBeNull();
  });
});

describe('a calendar the legend hides, with events, at the deadline (backlog item 863)', () => {
  type Hiding = CardUnderTest & { _calendarFilter: { hiddenCalendars: ReadonlySet<string> } };
  const TOOLBAR = { show: true, legend: true, view_switcher: false, add_event: false };
  const content = (card: CardUnderTest): Element =>
    card.shadowRoot!.querySelector('.content-container')!;

  /** Anna late or failing, Ben with an event; the legend hides `hidden` once the card is attached. */
  async function atDeadline(
    anna: Answer,
    config: Record<string, unknown>,
    hidden?: string[],
  ): Promise<Hiding> {
    const { hass } = hassFor({ 'calendar.anna': anna, 'calendar.ben': { after: 100 } });
    const card = document.createElement('calendar-card-pro-dev') as unknown as Hiding;
    card.setConfig({ days_to_show: 1, toolbar: TOOLBAR, ...config });
    card.hass = hass;
    document.body.appendChild(card);
    if (hidden) card._calendarFilter.hiddenCalendars = new Set(hidden);
    await settleFor(card, 30_200);
    return card;
  }

  for (const view of ['list', 'column', 'grid', 'month'] as const) {
    it(`draws only the notice in ${view} where the one that answered is hidden`, async () => {
      const card = await atDeadline(
        { after: 40_000 },
        { view, entities: ['calendar.anna', 'calendar.ben'] },
        ['profile:ben'],
      );

      expect(card.isInitialLoad).toBe(false);
      expect(content(card).children.length).toBe(0);
      expect(failureNotice(card)).toContain('calendar.anna');
      expect(failureNotice(card)).not.toContain('calendar.ben');
    });
  }

  it('draws only the notice where the shown calendar failed outright', async () => {
    const card = await atDeadline(
      { after: 100, fail: true },
      { entities: ['calendar.anna', 'calendar.ben'] },
      ['profile:ben'],
    );

    expect(content(card).children.length).toBe(0);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('draws only the notice where the calendar starts hidden, under chips', async () => {
    const card = await atDeadline(
      { after: 40_000 },
      {
        entities: ['calendar.anna', { entity: 'calendar.ben', hidden_by_default: true }],
        toolbar: { ...TOOLBAR, legend: 'chips' },
      },
    );

    expect(content(card).children.length).toBe(0);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it("draws only the notice where the menu hides one calendar of a person's two", async () => {
    const card = await atDeadline(
      { after: 40_000 },
      {
        entities: undefined,
        config_version: 7,
        profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna', 'calendar.ben'] }],
      },
      ['source:anna/calendar.ben'],
    );

    expect(content(card).children.length).toBe(0);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('draws the days beside the notice once the legend shows the calendar again', async () => {
    const card = await atDeadline(
      { after: 40_000 },
      { entities: ['calendar.anna', 'calendar.ben'] },
      ['profile:ben'],
    );

    card._calendarFilter.hiddenCalendars = new Set();
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await card.updateComplete;

    expect(drawn(card)).toEqual(['Ben piano']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });
});

describe('an event kept from an earlier load that has since ended (backlog item 877)', () => {
  const STANDUP: Types.CalendarEventData = {
    summary: 'Anna stand-up',
    start: { dateTime: '2026-06-17T10:15:00Z' },
    end: { dateTime: '2026-06-17T10:45:00Z' },
  };
  type Retrying = CardUnderTest & { requestUpdate(): void; toggleExpanded(): void };
  const content = (card: CardUnderTest): Element =>
    card.shadowRoot!.querySelector('.content-container')!;

  /**
   * Anna's stand-up, 10:15–10:45, or `events`, loaded at 10:00; at `at` her calendar fails a
   * reload, so the card keeps what it drew of her.
   */
  async function keptUntil(
    at: string,
    config: Record<string, unknown> = {},
    events: Types.CalendarEventData[] = [STANDUP],
  ): Promise<Retrying> {
    let fail = false;
    const callApi = vi.fn(() =>
      fail ? Promise.reject(new Error('Internal Server Error')) : Promise.resolve(events),
    );
    const hass = {
      states: {},
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      callApi,
      callService: vi.fn(),
    } as unknown as Types.Hass;
    const card = document.createElement('calendar-card-pro-dev') as unknown as Retrying;
    card.setConfig({
      entities: ['calendar.anna'],
      days_to_show: 1,
      show_past_events: false,
      ...config,
    });
    card.hass = hass;
    document.body.appendChild(card);
    await settleFor(card, 200);

    vi.setSystemTime(new Date(at));
    fail = true;
    await card.updateEvents();
    await settleFor(card, 200);
    return card;
  }

  const LAYOUTS = {
    list: { view: 'list' },
    column: { view: 'column' },
    grid: { view: 'grid', time_grid: { show_past_events: false } },
    month: { view: 'month', month: { show_past_events: false } },
  };
  for (const [view, config] of Object.entries(LAYOUTS)) {
    it(`draws only the notice in ${view} once nothing kept is drawn`, async () => {
      const card = await keptUntil('2026-06-17T10:50:00Z', config);

      expect(failureNotice(card)).toContain('calendar.anna');
      expect(content(card).children.length).toBe(0);
    });
  }

  it("keeps the days in grid, whose past events stay drawn by the layout's default", async () => {
    const card = await keptUntil('2026-06-17T10:50:00Z', { view: 'grid' });

    expect(failureNotice(card)).toContain('calendar.anna');
    expect(content(card).textContent).toContain('Anna stand-up');
  });

  it("keeps the days in grid where its band's +N stands for what it kept", async () => {
    const day = (summary: string) => ({
      summary,
      start: { date: '2026-06-17' },
      end: { date: '2026-06-18' },
    });
    const card = await keptUntil(
      '2026-06-17T10:30:00Z',
      { view: 'grid', time_grid: { allday_band_max_rows: 1 } },
      [day('Anna on leave'), day('Anna moving day')],
    );

    expect(failureNotice(card)).toContain('calendar.anna');
    const last = content(card).querySelector('.grid-last');
    expect(last?.querySelector('.grid-banner')?.textContent).toContain('Anna moving day');
    expect(last?.querySelector('.grid-more')?.textContent?.trim()).toBe('+1');
  });

  it('keeps the days folded where the compact limits hold back what it kept', async () => {
    const card = await keptUntil('2026-06-17T10:30:00Z', {
      compact_events_to_show: 0,
      tap_action: { action: 'expand' },
    });

    expect(failureNotice(card)).toContain('calendar.anna');
    expect(content(card).children.length).toBe(1);
    card.toggleExpanded();
    await card.updateComplete;
    expect(drawn(card)).toEqual(['Anna stand-up']);
  });

  it('draws only the notice folded where nothing can unfold what it kept', async () => {
    const card = await keptUntil('2026-06-17T10:30:00Z', { compact_events_to_show: 0 });

    expect(failureNotice(card)).toContain('calendar.anna');
    expect(content(card).children.length).toBe(0);
  });

  it('keeps a narrow month whose own day model draws what it kept, while the next month loads', async () => {
    // A weekdays-only calendar keeps Monday's part of an overnight trip that June's window does
    // not hold; the narrow month's day model covers the whole page, July 13 included.
    vi.setSystemTime(new Date('2026-06-30T23:59:30Z'));
    let fail = false;
    let finish: (() => void) | undefined;
    const callApi = vi.fn((_method: string, path: string) => {
      if (path.includes('start=2026-06-29')) {
        return new Promise((_resolve, reject) => {
          finish = () => reject(new Error('Offline'));
        });
      }
      if (fail) return Promise.reject(new Error('Offline'));
      return Promise.resolve([
        {
          summary: 'Overnight',
          start: { dateTime: '2026-07-12T22:00:00Z' },
          end: { dateTime: '2026-07-13T04:00:00Z' },
        },
        {
          summary: 'Tuesday meeting',
          start: { dateTime: '2026-06-30T23:00:00Z' },
          end: { dateTime: '2026-06-30T23:59:45Z' },
        },
      ]);
    });
    const card = document.createElement('calendar-card-pro-dev') as unknown as Retrying & {
      _handleWidthMeasured(width: number): void;
    };
    card.setConfig({
      view: 'month',
      days_to_show: 1,
      first_day_of_week: 'monday',
      month: { show_past_events: false, narrow_card_max_height: '40rem' },
      entities: [{ entity: 'calendar.anna', days_of_week: 'weekdays' }],
    });
    card.hass = {
      states: {},
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      callApi,
      callService: vi.fn(),
    } as unknown as Types.Hass;
    document.body.appendChild(card);
    await settleFor(card, 200);
    card._handleWidthMeasured(360);
    await settleFor(card, 200);

    fail = true;
    await card.updateEvents(true);
    await settleFor(card, 200);

    // Past midnight, the redraw starts July's request, which stays out.
    vi.setSystemTime(new Date('2026-07-01T00:00:02Z'));
    card.requestUpdate();
    await settleFor(card, 200);

    const marked = [...card.shadowRoot!.querySelectorAll('.month-day[aria-label]')].filter((day) =>
      day.querySelector('.month-narrow-mark'),
    );
    expect(finish).toBeDefined();
    expect(failureNotice(card)).toContain('calendar.anna');
    expect(marked[0]?.getAttribute('aria-label')).toBe('Monday, July 13, 2026, 1 event');
    finish?.();
    await settleFor(card, 200);
  });

  it('draws what it kept beside the notice while it is still under way', async () => {
    const card = await keptUntil('2026-06-17T10:30:00Z');

    expect(failureNotice(card)).toContain('calendar.anna');
    expect(drawn(card)).toEqual(['Anna stand-up']);
  });
});

describe("fetchEventData's onPending", () => {
  it('names the calendars still out as it starts and as each answers or fails', async () => {
    const { hass } = hassFor({
      'calendar.anna': { after: 100, fail: true },
      'calendar.ben': { after: 300 },
      'calendar.leo': { after: 200, empty: true },
    });
    const config = {
      entities: ['calendar.anna', 'calendar.ben', 'calendar.leo'],
      days_to_show: 1,
      start_date: 'today',
    } as unknown as Types.Config;
    const told: string[][] = [];
    const load = EventUtils.fetchEventData(
      hass,
      config,
      'pending-test',
      'network',
      0,
      undefined,
      'persistent',
      undefined,
      (pending) => told.push([...pending]),
    );
    await vi.advanceTimersByTimeAsync(400);
    await load;

    expect(told).toEqual([
      ['calendar.anna', 'calendar.ben', 'calendar.leo'],
      ['calendar.ben', 'calendar.leo'],
      ['calendar.ben'],
      [],
    ]);
  });
});
