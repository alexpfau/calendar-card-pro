/**
 * Year in the card (backlog items 777 and 778): what opens it, what it asks for and when, what stands
 * in the card where it can't draw, and how the toolbar turns it. The file `year.js` is its modules
 * here, as the page would have them once it is loaded.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year/index';
import * as Planner from '../src/year/planner';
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Card = any;
type Asked = { id: string; from: string; answer(events: unknown[]): void; fail(): void };

const NOW = new Date(2026, 11, 9, 10);
const TRIP = { summary: 'Trip', start: { date: '2027-01-15' }, end: { date: '2027-01-18' } };
const PROFILES = ['anna', 'ben'].map((id) => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  color: '#1e88e5',
  calendars: [`calendar.${id}`],
}));

let widthPx: number;
let asked: Asked[];
/** Answers every calendar at once with these, or null to have a test answer. */
let answers: ((id: string) => unknown[] | Error) | null;
let fetchFile: ReturnType<typeof vi.fn>;
const observers: Array<(entries: unknown[]) => void> = [];

class Observer {
  constructor(callback: (entries: unknown[]) => void) {
    observers.push(callback);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
const originalObserver = globalThis.ResizeObserver;

/** The requests for a year: a page's own load asks for no more than some weeks. */
const forYear = () => asked.filter(({ from }) => from.endsWith('-01'));

function hass(): Types.Hass {
  return {
    states: Object.fromEntries(
      PROFILES.map(({ calendars: [id], name }) => [
        id,
        { entity_id: id, state: 'off', attributes: { friendly_name: name, supported_features: 7 } },
      ]),
    ),
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    callWS: () => Promise.resolve({}),
    localize: (key: string) => key,
    callApi: (_method: string, path: string) =>
      new Promise((resolve, reject) => {
        const [, id, start] = /calendars\/(.*)\?start=([^&]*)/.exec(path)!;
        const at = new Date(decodeURIComponent(start));
        const from = [at.getFullYear(), at.getMonth() + 1, at.getDate()]
          .map((each) => String(each).padStart(2, '0'))
          .join('-');
        const one = { id, from, answer: resolve, fail: () => reject(new Error('gone')) };
        asked.push(one);
        const now = answers?.(id);
        if (now instanceof Error) one.fail();
        else if (now) resolve(now);
      }),
  } as unknown as Types.Hass;
}

const settle = async (card: Card) => {
  for (let at = 0; at < 4; at++) {
    await vi.advanceTimersByTimeAsync(20);
    // A first draw that waits for a file is complete only once that is here.
    if (card.hasUpdated) await card.updateComplete;
  }
};

async function mount(config: Record<string, unknown> = {}) {
  const card: Card = document.createElement('calendar-card-pro-dev');
  Object.defineProperty(card, 'offsetWidth', { get: () => widthPx });
  card.setConfig({
    config_version: 8,
    profiles: PROFILES,
    view: 'year',
    toolbar: { show: true, reset: true },
    ...config,
  });
  card.hass = hass();
  document.body.append(card);
  await settle(card);
  for (const observer of [...observers]) observer([{ contentRect: { width: widthPx } }]);
  await vi.advanceTimersByTimeAsync(500);
  await settle(card);
  const root: ShadowRoot = card.shadowRoot;
  const one = (selector: string) => root.querySelector<HTMLElement>(selector);
  return {
    card,
    one,
    all: (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)],
    text: (selector: string) => one(selector)?.textContent?.replace(/\s+/g, ' ').trim(),
    press: async (selector: string) => {
      one(selector)!.click();
      await settle(card);
    },
    settle: () => settle(card),
  };
}
type Mounted = Awaited<ReturnType<typeof mount>>;
/** What the heading shows: its shorter form where that is drawn, with the full one only spoken. */
const heading = ({ text }: Mounted) =>
  text('.toolbar-month-text > [aria-hidden]') ?? text('.toolbar-month-text');
const names = ({ all }: Mounted) => all('.year-name b').map((each) => each.textContent);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal('localStorage', memoryStorage());
  globalThis.ResizeObserver = Observer as unknown as typeof ResizeObserver;
  observers.length = 0;
  EventUtils.clearPageStore();
  widthPx = 1000;
  asked = [];
  answers = () => [TRIP];
  fetchFile = vi.fn(async () => ({ STAMP: 'YEAR_STAMP', install: () => YearFile }));
  setYearImporter(fetchFile as unknown as Parameters<typeof setYearImporter>[0]);
});
afterEach(async () => {
  document.body.replaceChildren();
  // Cards share a request under way, so one left unanswered would keep the next test's card waiting.
  for (const each of asked) each.answer([]);
  await vi.advanceTimersByTimeAsync(100);
  globalThis.ResizeObserver = originalObserver;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a card that opens in another layout', () => {
  it('fetches nothing of Year, asks for no year and offers none', async () => {
    const list = await mount({ view: undefined });
    expect(list.text('.view-switcher')).not.toContain('Year');
    await mount({ view: 'month', views: ['month', 'year'] });
    expect([fetchFile.mock.calls.length, forYear().length]).toEqual([0, 0]);
  });
});

describe('a card that opens in Year', () => {
  it('waits for a file that fails, says so, and tries again on Retry', async () => {
    fetchFile.mockRejectedValueOnce(new Error('404'));
    const year = await mount();
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(year.text('.content-container')).toContain("Couldn't load: year-dev.js");
    expect(forYear()).toEqual([]);
    // Another draw doesn't try by itself.
    year.card.requestUpdate();
    await year.settle();
    expect(fetchFile).toHaveBeenCalledTimes(1);
    await year.press('.content-container .fetch-error-retry');
    expect(fetchFile).toHaveBeenCalledTimes(2);
    expect(names(year)).toHaveLength(12);
  });

  it('draws twelve months with their days, today and the weekends', async () => {
    const year = await mount();
    expect(names(year).join(' ')).toBe('Dec Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov');
    expect(year.all('.year-name span').map((each) => each.textContent)).toEqual(['2026', '2027']);
    expect(year.all('.year-month')[2].querySelectorAll('.year-day')).toHaveLength(28);
    expect(year.all('.year-day')).toHaveLength(365);
    expect(year.all('.year-day.today').map((day) => day.getAttribute('aria-label'))).toEqual([
      'Wednesday, December 9, 2026',
    ]);
    expect(year.text('.year-date.today')).toBe('9');
    const weekend = year.all('.year-month')[0].querySelectorAll('.weekend');
    expect(weekend[0].getAttribute('aria-label')).toBe('Saturday, December 5, 2026');
    expect(weekend).toHaveLength(8);
    expect(year.one('.year-planner')!.getAttribute('aria-busy')).toBe('false');
    expect(year.text('.view-switcher .selected')).toBe('Year');
  });

  it('asks each calendar once for the twelve months, beside the card’s own load', async () => {
    await mount();
    expect(forYear().map(({ id, from }) => [id, from])).toEqual([
      ['calendar.anna', '2026-12-01'],
      ['calendar.ben', '2026-12-01'],
    ]);
    expect(asked.length).toBeGreaterThan(2);
  });

  it('turns a year at a time, comes home, and goes to the year of a day picked', async () => {
    const year = await mount();
    expect(heading(year)).toBe('Dec 2026 – Nov 2027');
    const [back, home, on] = ['previous', 'home', 'next'].map(
      (_, at) => `.date-navigation button:nth-of-type(${at + 1})`,
    );
    await year.press(on);
    expect(heading(year)).toBe('Dec 2027 – Nov 2028');
    expect(year.one('.year-day.today')).toBeNull();
    expect(asked[asked.length - 1].from).toBe('2027-12-01');
    await year.press(back);
    await year.press(back);
    expect(heading(year)).toBe('Dec 2025 – Nov 2026');
    await year.press(home);
    expect(heading(year)).toBe('Dec 2026 – Nov 2027');

    const picked: Array<{ date: Date; pick(day: Date): void }> = [];
    const onDialog = (ev: Event) => picked.push((ev as CustomEvent).detail.dialogParams);
    document.addEventListener('show-dialog', onDialog);
    await year.press('.toolbar-month-button');
    document.removeEventListener('show-dialog', onDialog);
    expect(picked[0].date.toDateString()).toBe(NOW.toDateString());
    picked[0].pick(new Date(2029, 10, 30));
    await year.settle();
    expect(heading(year)).toBe('Dec 2028 – Nov 2029');
  });

  it('offers the way back on the reset button, once another year is on screen', async () => {
    const year = await mount();
    const active = () => year.one('.reset-button')?.matches('.unavailable, [aria-hidden="true"]');
    const before = year.one('.reset-button')?.outerHTML;
    await year.press('.date-navigation button:nth-of-type(3)');
    expect(year.one('.reset-button')?.outerHTML, String(active())).not.toBe(before);
    await year.press('.reset-button');
    expect(heading(year)).toBe('Dec 2026 – Nov 2027');
  });

  it('begins where its author says, and marks today after midnight', async () => {
    const year = await mount({ year: { start_month: 'january' } });
    expect(heading(year)).toBe('2026');
    expect(names(year)[0]).toBe('Jan');
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
    year.card.requestUpdate();
    await year.settle();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    await year.settle();
    expect(heading(year)).toBe('2027');
    expect(year.one('.year-day.today')!.getAttribute('aria-label')).toBe('Friday, January 1, 2027');
  });

  it('is headed by its years alone on a narrow card, which it is too wide for', async () => {
    widthPx = 390;
    const year = await mount();
    expect(heading(year)).toBe('2026 – 2027');
    expect(year.text('.content-container')).toBe('Needs a wider card: Planner');
    expect(forYear()).toEqual([]);
  });
});

describe('what a year says of its calendars', () => {
  it('is that none of them has anything of a day or longer', async () => {
    answers = null;
    const year = await mount();
    const says = () => year.text('.year-says');
    expect([says(), year.one('.year-planner')!.getAttribute('aria-busy')]).toEqual([
      undefined,
      'true',
    ]);
    const call = {
      start: { dateTime: '2027-01-04T10:00:00' },
      end: { dateTime: '2027-01-04T11:00:00' },
    };
    for (const each of forYear()) each.answer([{ summary: 'Call', ...call }]);
    await year.settle();
    expect(says()).toBe('No all-day or multi-day events from these calendars');
  });

  it('is which year is on its way, where no toolbar names it', async () => {
    answers = null;
    const year = await mount({ toolbar: { show: false } });
    expect(year.text('.year-says [role="status"]')).toBe(
      'December 2026 – November 2027 · Loading calendar events...',
    );
    for (const each of forYear()) each.answer([TRIP]);
    await year.settle();
    expect(year.one('.year-says')).toBeNull();
  });

  it('is nothing of a calendar that failed and this viewer may not know of', async () => {
    answers = (id) => (id === 'calendar.ben' ? new Error('gone') : []);
    const [anna, ben] = PROFILES;
    const visibility = [{ condition: 'user', users: ['somebody'] }];
    const year = await mount({ profiles: [anna, { ...ben, visibility }] });
    expect(year.one('.fetch-error')).toBeNull();
    expect(year.text('.year-says')).toBe('No all-day or multi-day events from these calendars');
  });

  it('is nothing about calendars Year isn’t for', async () => {
    answers = (id) => (id === 'calendar.ben' ? [TRIP] : []);
    const year = await mount({ year: { sources: ['anna'] } });
    expect(year.text('.year-says')).toBe('No all-day or multi-day events from these calendars');
  });

  it('is which of them failed, with a Retry that asks them alone', async () => {
    answers = (id) => (id === 'calendar.ben' ? new Error('gone') : []);
    const year = await mount();
    expect(year.text('.fetch-error-text')).toBe("Couldn't load: Ben");
    expect(year.text('.year-says')).toBe('No events from the calendars that loaded');
    asked.length = 0;
    answers = () => [TRIP];
    await year.press('.fetch-error-retry');
    expect(asked.map(({ id }) => id)).toEqual(['calendar.ben']);
    expect([year.one('.fetch-error'), year.one('.year-says')]).toEqual([null, null]);
  });

  it('is that the filter hides them, with a button that shows them', async () => {
    const year = await mount({
      profiles: PROFILES.map((profile) => ({ ...profile, hidden_by_default: true })),
      toolbar: { show: true, legend: 'menu' },
    });
    expect(year.text('.calendars-hidden p')).toBe('Every calendar is hidden by the filter.');
    await year.press('.calendars-hidden-show');
    expect(names(year)).toHaveLength(12);
  });
});

describe('the events of a year', () => {
  const day = (summary: string, from: string, to: string) => ({
    summary,
    start: { date: from },
    end: { date: to },
  });
  const weekly = Array.from({ length: 52 }, (_, at) => {
    const on = (add: number) =>
      new Date(Date.UTC(2026, 11, 3 + at * 7 + add)).toISOString().slice(0, 10);
    return day('Bins', on(0), on(1));
  });
  const YEAR = [
    day('Lake', '2026-12-05', '2026-12-08'),
    day('Break', '2026-12-23', '2027-01-07'),
    day('Mia', '2026-12-09', '2026-12-10'),
    {
      summary: 'Dentist',
      start: { dateTime: '2026-12-09T14:00:00Z' },
      end: { dateTime: '2026-12-09T15:00:00Z' },
    },
    ...weekly,
  ];
  const titles = ({ all }: Mounted, selector: string) =>
    all(selector).map((each) => each.textContent!.trim());

  it('are trips over their days, marks on theirs and small icons for what repeats', async () => {
    answers = (id) => (id === 'calendar.anna' ? YEAR : []);
    const year = await mount();
    const bars = year.all('.year-bar');
    expect(bars.map((bar) => bar.className)).toEqual([
      'year-bar over',
      'year-bar after arrows',
      'year-bar before arrows',
    ]);
    expect(titles(year, '.year-mark .year-title')).toEqual(['Mia']);
    expect(year.all('.year-day .year-icons')).toHaveLength(52);
    // Once a month, and nowhere twice.
    const months = year.all('.year-month').map((month) => month.querySelectorAll('.year-repeat'));
    expect(months.every((each) => each.length <= 1)).toBe(true);
    expect(year.all('.year-repeat').length).toBeGreaterThan(9);
    // A day is read with what it holds; a year draws no appointment.
    expect(year.one('.year-day.today')!.getAttribute('aria-label')).toBe(
      'Wednesday, December 9, 2026, Mia',
    );
    expect(year.text('.year-planner')).not.toContain('Dentist');
  });

  it('draw no day again for a state that has nothing to do with them', async () => {
    answers = (id) => (id === 'calendar.anna' ? YEAR : []);
    const year = await mount();
    const render = vi.spyOn(Planner, 'renderPlanner');
    year.card.requestUpdate();
    await year.settle();
    expect(render).not.toHaveBeenCalled();
    // A day later the first of its events is over, so it is.
    vi.setSystemTime(new Date(2026, 11, 10, 10));
    year.card.requestUpdate();
    await year.settle();
    expect(render).toHaveBeenCalled();
    render.mockRestore();
  });

  it('have the color of the rule that gave it, on two calendars at once too', async () => {
    const trips = [day('Red', '2027-01-04', '2027-01-07'), day('Blue', '2027-01-11', '2027-01-14')];
    answers = () => trips;
    const [anna, ben] = PROFILES;
    const rules = ['Red', 'Blue'].map((words) => ({ words, color: words.toLowerCase() }));
    const calendars = [{ entity: 'calendar.anna', rules }];
    const year = await mount({ profiles: [{ ...anna, calendars }, ben], filter_duplicates: true });
    const colors = year.all('.year-bar').map((bar) => bar.style.getPropertyValue('--year-color'));
    expect(colors).toEqual(['red', 'blue']);
  });

  it('are kept by nothing once their year has left memory', async () => {
    answers = () => YEAR;
    const year = await mount({ refresh_interval: 1 });
    const view = year.card._year._view;
    expect(view._plan._value.plan).toHaveLength(12);
    year.card.remove();
    await vi.advanceTimersByTimeAsync(120_000);
    expect([view._plan._value, view._placed._value]).toEqual([undefined, undefined]);
  });

  it('have their calendar’s own icon where they repeat, and a face everywhere else', async () => {
    answers = (id) => (id === 'calendar.anna' ? YEAR : []);
    const [anna, ben] = PROFILES;
    const entry = { entity: 'calendar.anna', label: 'mdi:trash-can', show_avatar: false };
    const year = await mount({ profiles: [{ ...anna, calendars: [entry] }, ben] });
    expect(year.one('.year-icons ha-icon')!.getAttribute('icon')).toBe('mdi:trash-can');
    expect(year.text('.year-mark .ccp-avatar')).toBe('A');
    const plain = await mount();
    expect(plain.text('.year-icons .ccp-avatar')).toBe('A');
  });
});

/** Has the card take another width, as its observer says it. */
const resize = async (year: Mounted, px: number) => {
  widthPx = px;
  for (const observer of [...observers]) observer([{ contentRect: { width: px } }]);
  await vi.advanceTimersByTimeAsync(500);
  await year.settle();
};

describe('a year that isn’t on screen', () => {
  it('has no failures, and nothing asks for it, once the card is too narrow for it', async () => {
    answers = (id) => (id === 'calendar.ben' ? new Error('gone') : []);
    const year = await mount();
    expect(year.card._shownFailures).toEqual(['calendar.ben']);
    await resize(year, 390);
    expect(year.card._shownFailures).toEqual([]);
    asked.length = 0;
    year.card._refreshNow?.();
    year.card._year.refreshYear();
    year.card._year.retryYear();
    await year.settle();
    expect(forYear()).toEqual([]);
    // Wide again it is shown again, and the calendar that failed gets its next chance.
    await resize(year, 1000);
    expect(names(year)).toHaveLength(12);
    expect(forYear().map(({ id }) => id)).toEqual(['calendar.ben']);
  });

  it('isn’t asked for by a card that is gone before its file comes, but once it is back', async () => {
    let arrive = (_: unknown) => {};
    fetchFile.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    const year = await mount();
    year.card.remove();
    arrive({ STAMP: 'YEAR_STAMP', install: () => YearFile });
    await vi.advanceTimersByTimeAsync(2000);
    expect(forYear()).toEqual([]);
    document.body.append(year.card);
    await year.settle();
    expect(forYear()).toHaveLength(2);
    expect(names(year)).toHaveLength(12);
  });
});

describe('the first draw', () => {
  const late = () => {
    let arrive = () => {};
    const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
    fetchFile.mockReturnValueOnce(
      new Promise((resolve) => (arrive = () => resolve(file))) as never,
    );
    return () => arrive();
  };

  it('waits for the file, for as long as it waits for any', async () => {
    const arrive = late();
    const year = await mount();
    expect([year.card.hasUpdated, year.one('ha-card')]).toEqual([false, null]);
    arrive();
    await year.settle();
    expect(names(year)).toHaveLength(12);
  });

  it('has no year to turn before the file is here', async () => {
    const arrive = late();
    const year = await mount();
    await vi.advanceTimersByTimeAsync(2000);
    await year.settle();
    expect(year.card._navigation().inert).toBe(true);
    arrive();
    await year.settle();
    expect(year.card._navigation().inert).toBe(false);
  });

  it('fetches no file for a card that starts elsewhere at its width', async () => {
    const narrow = { below: 500, view: 'agenda' };
    widthPx = 390;
    const list = await mount({ narrow });
    expect([list.card.effectiveView, fetchFile.mock.calls.length]).toEqual(['list', 0]);
    widthPx = 1000;
    const year = await mount({ narrow });
    expect(names(year)).toHaveLength(12);
  });
});

describe('leaving Year', () => {
  it('draws the layout picked, and comes back without asking again', async () => {
    const year = await mount();
    const segment = (name: string) =>
      year.all('.view-switcher-segment').find((each) => each.textContent!.includes(name))!;
    segment('Month').click();
    await vi.advanceTimersByTimeAsync(1000);
    await year.settle();
    expect(year.one('.year-planner')).toBeNull();
    expect(year.all('.month-week').length).toBeGreaterThan(3);
    asked.length = 0;
    segment('Year').click();
    await year.settle();
    expect(names(year)).toHaveLength(12);
    expect(forYear()).toEqual([]);
  });
});
