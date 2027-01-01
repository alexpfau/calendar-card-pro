/**
 * Year in the card (backlog items 777 and 778): what opens it, what it asks for and when, what stands
 * in the card where it can't draw, and how the toolbar turns it. The file `year.js` is its modules
 * here, as the page would have them once it is loaded.
 */

import { render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { recordArrivals } from './helpers/arrivals';
import { watchDraws } from './helpers/draws';
import { mixedGroups } from './helpers/logical-groups';
import { holdView } from './helpers/relay-held';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import { setYearImporter } from '../src/utils/year-loader';
import { SERVER_ZONE, setZoneImporter } from '../src/utils/zone-loader';
import { datesStyles } from '../src/year/dates-styles';
import * as YearFile from '../src/year/index';
import * as Planner from '../src/year/planner';
import { yearStyles } from '../src/year/styles';
import { todayTileStyles } from '../src/year/today-tile';
import * as ZoneModule from '../src/zone/index';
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

/** The modes of a card that offers Dates on a wide card too. */
const EVERY = ['planner', 'month_columns', 'dates'];

let widthPx: number;
let asked: Asked[];
/** Answers every calendar at once with these, or null to have a test answer. */
let answers: ((id: string, from: string) => unknown[] | Error | null) | null;
/** The same for the year at home and those before it, the ones to come to be answered by a test. */
const upToHome = (of: typeof answers) => (id: string, from: string) =>
  from > '2026-12-01' ? null : of!(id, from);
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
        const now = answers?.(id, from);
        if (now instanceof Error) one.fail();
        else if (now) resolve(now);
      }),
  } as unknown as Types.Hass;
}

const pad = (part: number) => String(part).padStart(2, '0');

const settle = async (card: Card) => {
  for (let at = 0; at < 4; at++) {
    await vi.advanceTimersByTimeAsync(20);
    // A first draw that waits for a file is complete only once that is here.
    if (card.hasUpdated) await card.updateComplete;
  }
};

async function mount(config: Record<string, unknown> = {}) {
  const card: Card = document.createElement('calendar-card-pro-dev');
  Object.defineProperty(card, 'offsetWidth', { configurable: true, get: () => widthPx });
  card.setConfig({
    config_version: 8,
    card_height: 'auto',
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
  /** What there is of it, of a Planner that scrolls in the months in view alone. */
  const all = (selector: string) => {
    const rows = card._year?._view?._rows;
    const months = [...root.querySelectorAll('.year-track > .year-month')];
    const from = months.length > 0 ? rows.first - rows._track.ends[0] : 0;
    const shown = months.slice(from, from + rows?.inView.length);
    return [...root.querySelectorAll<HTMLElement>(selector)].filter((each) => {
      const month = each.closest('.year-track > .year-month');
      return !month || shown.includes(month);
    });
  };
  const one = (selector: string) => all(selector)[0] ?? null;
  return {
    card,
    one,
    all,
    text: (selector: string) => one(selector)?.textContent?.replace(/\s+/g, ' ').trim(),
    press: async (selector: string) => {
      one(selector)!.click();
      await settle(card);
    },
    settle: () => settle(card),
  };
}
type Mounted = Awaited<ReturnType<typeof mount>>;
/** Has the next card ask anew: a request left unanswered would keep it waiting. */
const forgetAll = () => {
  for (const each of asked) each.answer([]);
  asked.length = 0;
  EventUtils.clearPageStore();
};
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
  it('offers Year, and fetches nothing of it before somebody opens it', async () => {
    const list = await mount({ view: undefined });
    expect(list.text('.view-switcher')).toContain('Year');
    await mount({ view: 'month', views: ['month', 'year'] });
    expect([fetchFile.mock.calls.length, forYear().length]).toEqual([0, 0]);
  });

  it('opens Year from the switcher, comes back to it on this device, and to the card’s own on Reset', async () => {
    const config = { view: undefined };
    const first = await mount(config);
    await first.press('.view-switcher [data-view="year"]');
    await vi.advanceTimersByTimeAsync(500);
    expect([first.card.effectiveView, fetchFile.mock.calls.length]).toEqual(['year', 1]);
    expect(names(first)).toHaveLength(12);
    first.card.remove();

    const again = await mount(config);
    expect(again.card.effectiveView).toBe('year');
    await again.press('.reset-button');
    expect(again.card.effectiveView).toBe('list');
    expect(again.one('[data-view="agenda"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('has none where the list of layouts leaves it out', async () => {
    const list = await mount({ view: undefined, views: ['agenda', 'month'] });
    expect(list.text('.view-switcher')).not.toContain('Year');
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
      'Wednesday, December 9, 2026, No events',
    ]);
    expect(year.text('.year-date.today')).toBe('9');
    const weekend = year.all('.year-month')[0].querySelectorAll('.weekend');
    expect(weekend[0].getAttribute('aria-label')).toMatch(/^Saturday, December 5, 2026/);
    expect(weekend).toHaveLength(8);
    expect(year.one('.year-planner')!.getAttribute('aria-busy')).toBe('false');
    expect(year.text('.view-switcher .selected')).toBe('Year');
  });

  it('asks each calendar once for the twelve months, and then for the years beside them', async () => {
    await mount();
    expect(forYear().map(({ id, from }) => [id, from])).toEqual(
      ['2026-12-01', '2025-12-01', '2027-12-01'].flatMap((from) => [
        ['calendar.anna', from],
        ['calendar.ben', from],
      ]),
    );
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
    // The year gone to is here already, and the one after it is asked for.
    expect(asked.slice(-2).map(({ from }) => from)).toEqual(['2028-12-01', '2028-12-01']);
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

  it('keeps a day it is brought to before its file is here, and says where a viewer went', async () => {
    let bring!: (file: unknown) => void;
    fetchFile.mockImplementationOnce(() => new Promise((resolve) => (bring = resolve)));
    const year = await mount();
    const control = year.card._year;
    control.yearToDay(new Date(2028, 7, 18));
    expect(control.yearDayRead).toBeNull();
    bring({ STAMP: 'YEAR_STAMP', install: () => YearFile });
    await year.settle();
    expect([heading(year), control.yearDayRead]).toEqual(['Dec 2027 – Nov 2028', null]);
    await year.press('.date-navigation button:nth-of-type(3)');
    expect(control.yearDayRead).toEqual(new Date(2028, 11, 1));
    await year.press('.date-navigation button:nth-of-type(2)');
    expect([heading(year), control.yearDayRead]).toEqual(['Dec 2026 – Nov 2027', null]);
  });

  it.each(['planner', 'month_columns', 'dates'])(
    'says that a day somebody picked was gone to in %s, until the year goes elsewhere',
    async (mode) => {
      const year = await mount({ year: { mode } });
      const control = year.card._year;
      const picked = new Date(2028, 7, 18);
      for (const leave of [
        () => control.yearToDay(new Date(2027, 4, 2)),
        () => control.resetYear(),
        () => control.showYearOf(new Date()),
      ]) {
        control.showYearOf(picked);
        await year.settle();
        expect(control.yearDayRead).toEqual(picked);
        leave();
        await year.settle();
        expect(control.yearDayRead).toBeNull();
      }
    },
  );

  it('offers the way back on the reset button, once another year is on screen', async () => {
    const year = await mount();
    const active = () => year.one('.reset-button')?.matches('.unavailable, [aria-hidden="true"]');
    const before = year.one('.reset-button')?.outerHTML;
    await year.press('.date-navigation button:nth-of-type(3)');
    expect(year.one('.reset-button')?.outerHTML, String(active())).not.toBe(before);
    await year.press('.reset-button');
    expect(heading(year)).toBe('Dec 2026 – Nov 2027');
  });

  it.each([
    ['today', false],
    ['view', true],
  ])('comes home by itself with `to: %s`: still away is %s', async (to, away) => {
    // An animation never ends here, where no frame is drawn, and one under way holds a return back.
    vi.spyOn(Element.prototype, 'animate').mockReturnValue({
      playState: 'finished',
      finished: Promise.resolve(),
      cancel: () => {},
    } as unknown as Animation);
    const mounted = await mount({ idle_return: { minutes: 5, to, devices: 'all' } });
    const { card, one, press } = mounted;
    await press('.date-navigation-segment[aria-label^="Next"]');
    expect(card._year.yearAway).toBe(true);
    const brought = vi.spyOn(card._year._view, 'goHome');
    const area = one('.content-container')!;
    area.scrollTop = 300;
    card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, composed: true }));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    await mounted.settle();
    expect(card._year.yearAway).toBe(away);
    // Where its months scroll, the year brings today's into view itself.
    expect([brought.mock.calls.length, area.scrollTop]).toEqual([away ? 0 : 1, 300]);
    // Nobody asked, so the page stays where it is.
    if (!away) expect(brought).toHaveBeenCalledWith(false);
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
    expect(year.one('.year-day.today')!.getAttribute('aria-label')).toContain('January 1, 2027');
  });

  describe('today’s month', () => {
    const WINTER = {
      summary: 'Winter break',
      start: { date: '2026-12-23' },
      end: { date: '2027-01-07' },
    };
    const planner = (width: number) => {
      widthPx = width;
      return { narrow: { view: 'year', mode: 'planner' }, views: ['month', 'year'] };
    };
    /** Drawn and read as today's: this one name, which is a button. */
    const both = (name: string) => ({ drawn: [name], said: [name] });
    /** The names drawn in a month or a row that is today's, and what is read as today's. */
    const marked = ({ card }: Mounted) => {
      const root: ShadowRoot = card.shadowRoot;
      const texts = (selector: string) =>
        [...root.querySelectorAll(selector)].map(
          (each) =>
            each.getAttribute('aria-label') ??
            (each.querySelector('b') ?? each).textContent!.trim(),
        );
      return {
        drawn: texts('.current > :is(.year-name, .columns-name) > :is(b, button), .year-dates-now'),
        said: texts(
          '[aria-current="date"]:is(.year-name, .columns-name, .year-month-name, .year-dates-name, .year-dates-open)',
        ),
      };
    };

    it.each([
      ['wide', 1000],
      ['with days that scroll sideways', 390],
    ])('is marked by its name, over midnight too: %s', async (_name, width) => {
      vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
      const year = await mount(planner(width));
      expect(year.one('.year-planner.sideways') !== null).toBe(width < 500);
      expect(marked(year)).toEqual(both('December 2026'));
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      await year.settle();
      expect(marked(year)).toEqual(both('January 2027'));
    });

    it.each(['month_columns', 'dates'])(
      'is marked by its name in %s, over midnight',
      async (mode) => {
        answers = () => [WINTER];
        vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
        const year = await mount({ views: ['month', 'year'], year: { mode } });
        expect(marked(year)).toEqual(both('December 2026'));
        await vi.advanceTimersByTimeAsync(2 * 60_000);
        await year.settle();
        expect(marked(year)).toEqual(both('January 2027'));
      },
    );

    it.each([
      ['planner', 'Dec', 'Dec'],
      ['month_columns', 'December', 'December 2026'],
      ['dates', 'December 2026', 'December 2026'],
    ])('is said once where its name opens nothing: %s', async (mode, drawn, said) => {
      answers = () => [WINTER];
      const year = await mount({ views: ['agenda', 'year'], year: { mode } });
      expect(year.one('.year-month-name, .year-dates-open')).toBeNull();
      expect(marked(year)).toEqual({ drawn: [drawn], said: [said] });
    });

    it.each(['planner', 'dates'])(
      'goes with the time zone the card is read in: %s',
      async (mode) => {
        answers = () => [WINTER];
        const shipped = SERVER_ZONE.enabled;
        SERVER_ZONE.enabled = true;
        setZoneImporter(() => Promise.resolve(ZoneModule));
        try {
          // Still the year before in Honolulu.
          vi.setSystemTime(new Date('2027-01-01T05:00:00Z'));
          const year = await mount({ views: ['month', 'year'], year: { mode } });
          expect(marked(year)).toEqual(both('January 2027'));
          const { hass: here } = year.card;
          const inZone = async (time_zone: string) => {
            year.card.hass = {
              ...here,
              locale: { ...here.locale, time_zone },
              config: { ...here.config, time_zone: 'Pacific/Honolulu' },
            };
            await year.settle();
            return marked(year);
          };
          expect(await inZone('server')).toEqual(both('December 2026'));
          expect(await inZone('local')).toEqual(both('January 2027'));
        } finally {
          SERVER_ZONE.enabled = shipped;
          setZoneImporter(undefined);
        }
      },
    );
  });

  it('is headed by its years alone on a narrow card, and is a list of dates there', async () => {
    widthPx = 390;
    const year = await mount();
    expect(heading(year)).toBe('2026 – 2027');
    expect([year.one('.year-planner'), year.all('.year-item').length]).toEqual([null, 2]);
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
    const again = asked.filter(({ from }) => from === '2026-12-01');
    expect(again.map(({ id }) => id)).toEqual(['calendar.ben']);
    expect([year.one('.fetch-error'), year.one('.year-says')]).toEqual([null, null]);
  });

  /** The forms a year has, and what each of them alone draws. */
  const FORMS: Array<[string, object, string]> = [
    ['a Planner that scrolls', { mode: 'planner' }, '.year-track'],
    ['one that doesn’t', { mode: 'planner', planner: { scroll: 'off' } }, '.year-planner'],
    ['Month Columns', { mode: 'month_columns' }, '.columns-grid'],
    ['Dates', { mode: 'dates' }, 'i.year-size'],
  ];
  const SAYS = '.year-says, .columns-says, .year-dates-says';

  it.each(FORMS)(
    'is nothing once every calendar failed, which the notice says, in %s',
    async (_name, form, own) => {
      answers = () => [];
      const year = await mount({ year: form, toolbar: { show: true, refresh: true } });
      expect(year.card.shadowRoot.querySelector(own)).not.toBeNull();
      expect(year.one('.year-track') !== null).toBe(own === '.year-track');
      expect(year.text(SAYS)).toBe('No all-day or multi-day events from these calendars');
      answers = () => new Error('gone');
      await year.press('.refresh-button');
      await vi.advanceTimersByTimeAsync(3000);
      await year.settle();
      expect(year.text('.fetch-error-text')).toBe("Couldn't load: Anna, Ben");
      expect(year.text('.content-container')).not.toMatch(/No |Loading/);
      expect(year.one(SAYS)).toBeNull();
    },
  );

  it.each(FORMS)(
    'calls nothing empty while a Retry is out, in %s, and does once one answers',
    async (_name, form) => {
      answers = () => [];
      const year = await mount({ year: form, toolbar: { show: true, refresh: true } });
      const free = () => year.all('[aria-label*="No events"]').length;
      const wasFree = free();
      answers = () => new Error('gone');
      await year.press('.refresh-button');
      await vi.advanceTimersByTimeAsync(3000);
      await year.settle();
      answers = null;
      asked.length = 0;
      await year.press('.fetch-error-retry');
      expect(forYear().length).toBeGreaterThanOrEqual(2);
      expect(year.text('.content-container')).not.toMatch(/No (all-day|events)/);
      expect(free()).toBe(0);
      for (const each of asked) each.answer([]);
      await year.settle();
      expect(year.text(SAYS)).toBe('No all-day or multi-day events from these calendars');
      expect(free()).toBe(wasFree);
    },
  );

  it('is nothing where those the year is for failed, whatever else loaded', async () => {
    answers = (id) => (id === 'calendar.anna' ? new Error('gone') : []);
    const year = await mount({ year: { sources: ['anna'] } });
    expect(year.text('.fetch-error-text')).toBe("Couldn't load: Anna");
    expect(year.one('.year-says')).toBeNull();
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
      'year-bar opens over',
      'year-bar opens after arrows',
      'year-bar opens before arrows',
    ]);
    expect(titles(year, '.year-mark .year-title')).toEqual(['Mia']);
    expect(year.all('.year-day .year-icons')).toHaveLength(52);
    // Once a month, and nowhere twice.
    const months = year.all('.year-month').map((month) => month.querySelectorAll('.year-repeat'));
    expect(months.every((each) => each.length <= 1)).toBe(true);
    expect(year.all('.year-repeat').length).toBeGreaterThan(9);
    // A day is read with all its list holds; a year draws no appointment.
    expect(year.one('.year-day.today')!.getAttribute('aria-label')).toBe(
      'Wednesday, December 9, 2026, 2 events, Anna: Mia, Dentist',
    );
    expect(year.text('.year-planner')).not.toContain('Dentist');
  });

  it('draw no day again for a state that has nothing to do with them', async () => {
    answers = (id) => (id === 'calendar.anna' ? YEAR : []);
    const year = await mount();
    const render = vi.spyOn(Planner, 'renderMonthRow');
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
    const kept = () => [view._plans.size, view._rows._placed.size, view._rows._geometry];
    // With the years beside it, and the months of theirs drawn around the twelve.
    expect(kept()).toEqual([3, 20, expect.anything()]);
    year.card.remove();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(kept()).toEqual([0, 0, undefined]);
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

  // CSSOM moves a declaration to the end of its style where that holds another of its group with
  // a different mapping, so a style mixing physical and logical insets reads in another order once
  // Lit updates it. The Year and Month copies are compared by what their styles say in order, so
  // Back from Month cut wherever a bar had been updated before the tap (`setLikeCssom`). Dates and
  // Month draw no inset inline today, so there only what they may come to draw is held to it.
  const CROWD = [
    ...Array.from({ length: 6 }, (_, at) => day(`Crowd ${at}`, '2027-01-11', '2027-01-15')),
    day('Away', '2027-02-01', '2027-03-20'),
  ];
  const tinted = [{ ...PROFILES[0], calendars: [{ entity: 'calendar.anna', day_tint: true }] }];
  it.each([
    ['a Planner', 1000, {}, ['year-bar', 'year-pill']],
    ['a shaded Planner', 1000, { profiles: [...tinted, PROFILES[1]] }, ['year-wash-name']],
    ['Month Columns', 1000, { year: { mode: 'month_columns' } }, ['columns-bar', 'columns-on']],
    ['Dates', 390, { year: { mode: 'dates' } }, []],
    ['Month', 1000, { view: 'month' }, []],
    ['a narrow Month', 390, { view: 'month' }, []],
  ])(
    'mix no physical and logical insets in one style, in %s',
    async (_name, width, config, own) => {
      widthPx = width;
      answers = (id) => (id === 'calendar.anna' ? [...YEAR, ...CROWD] : []);
      const { card } = await mount(config);
      const styles = [...card.shadowRoot.querySelectorAll('[style]')].map(
        (each) => [each.classList[0], each.getAttribute('style')!] as const,
      );
      const names = (style: string) => style.split(';').map((part) => part.split(':')[0].trim());
      // Each of what this form draws at a block offset of its own says it logically.
      const logical = new Set(
        styles.flatMap(([name, style]) =>
          names(style).some((each) => /^inset-block-(?:start|end)$/.test(each)) ? [name] : [],
        ),
      );
      const mixed = styles.flatMap(([name, style]) =>
        mixedGroups(style)
          .filter((group) => group === 'inset')
          .map((group) => `${name}: ${group}`),
      );
      expect({ logical: own.filter((each) => logical.has(each)), mixed }).toEqual({
        logical: own,
        mixed: [],
      });
    },
  );
});

/** Has the card take another width, as its observer says it. */
const resize = async (year: Mounted, px: number) => {
  widthPx = px;
  for (const observer of [...observers]) observer([{ contentRect: { width: px } }]);
  await vi.advanceTimersByTimeAsync(500);
  await year.settle();
};

describe('the width a year is drawn for', () => {
  const form = ({ one }: Mounted) => (one('.year-planner') ? 'planner' : 'dates');
  const PLANNER = { year: { mode: 'planner' } };
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['says it', { borderBoxSize: [{ inlineSize: 605, blockSize: 400 }] }],
    ['says none, as before Safari 15.4', {}],
  ])('is the whole card’s, its border among it, where the browser %s', async (_, box) => {
    const year = await mount(PLANNER);
    const hear = async (border: number, content: number) => {
      widthPx = border;
      const said = 'borderBoxSize' in box && { borderBoxSize: [{ inlineSize: border }] };
      const entry = { contentRect: { width: content }, ...said };
      for (const observer of [...observers]) observer([entry]);
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
      return form(year);
    };
    expect([await hear(605, 585), await hear(585, 565)]).toEqual(['planner', 'dates']);
  });

  it('is read once a draw at most before the card heard of one, and never after', async () => {
    const reads: string[] = [];
    let draws = 0;
    const card: Card = document.createElement('calendar-card-pro-dev');
    const { updated } = card;
    card.updated = function (...args: unknown[]) {
      draws += 1;
      updated.apply(this, args);
    };
    Object.defineProperty(card, 'offsetWidth', {
      get: () => {
        if (/_heardPx/.test(new Error().stack!)) reads.push(`draw ${draws}`);
        return widthPx;
      },
    });
    card.setConfig({ config_version: 8, profiles: PROFILES, view: 'year', ...PLANNER });
    card.hass = hass();
    document.body.append(card);
    await settle(card);
    expect(reads.length).toBeGreaterThan(0);
    expect([...new Set(reads)]).toEqual(reads);
    for (const observer of [...observers]) observer([{ contentRect: { width: widthPx } }]);
    await vi.advanceTimersByTimeAsync(500);
    reads.length = 0;
    card.requestUpdate();
    await settle(card);
    expect(reads).toEqual([]);
  });

  it('is the one it has by now on the way back, not the one it was left in', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.matches('.year-planner') ? widthPx - 32 : 0;
    });
    const year = await mount({ ...PLANNER, views: ['month', 'year'] });
    const drawnIn = async (width: number) => {
      await year.press('.view-switcher [data-view="month"]');
      await resize(year, width);
      const drawn: number[] = [];
      const { updated } = year.card;
      year.card.updated = function (...args: unknown[]) {
        if (year.one('.year-planner')) drawn.push(year.card._year._view._rows._geometry.room);
        updated.apply(this, args);
      };
      await year.press('.view-switcher [data-view="year"]');
      year.card.updated = updated;
      return [...new Set(drawn.map((room) => parseInt(String(room), 10)))];
    };
    expect(await drawnIn(1000)).toEqual([968]);
    expect(await drawnIn(700)).toEqual([668]);
  });
});

describe('a Planner that scrolls', () => {
  /** Every month of the track, in view or not. */
  const track = ({ card }: Mounted) => [
    ...(card.shadowRoot as ShadowRoot).querySelectorAll<HTMLElement>('.year-track > .year-month'),
  ];

  it('is a table of four years, with a row for each month that is drawn', async () => {
    const year = await mount();
    expect(year.one('.year-planner')!.getAttribute('aria-rowcount')).toBe('49');
    expect(track(year)).toHaveLength(48);
    const drawn = track(year).filter((row) => row.getAttribute('role') === 'row');
    // The twelve in view, and some more either side for a first scroll.
    expect(drawn.map((row) => row.getAttribute('aria-rowindex'))).toEqual(
      Array.from({ length: drawn.length }, (_, at) => String(10 + at)),
    );
    expect(drawn).toHaveLength(20);
    for (const row of track(year)) {
      if (drawn.includes(row)) continue;
      expect([row.getAttribute('aria-hidden'), row.childElementCount]).toEqual(['true', 0]);
    }
  });

  it('says of another year that it is still to come, month by month', async () => {
    answers = upToHome(answers);
    const year = await mount();
    const under = () => year.all('.year-name > span').map((each) => each.textContent!.trim());
    expect(under()).toEqual(['2026', '2027']);
    answers = null;
    year.card._year.turnYear(1);
    await year.settle();
    expect(under()).toEqual(Array(12).fill('…'));
    for (const each of forYear()) each.answer([TRIP]);
    await year.settle();
    expect(under()).toEqual(['2027', '2028']);
  });

  it('names a month once, and says of none that it loads before it is asked for', async () => {
    const year = await mount({ view_switcher: true });
    const names = track(year).flatMap((row) => [...row.querySelectorAll('.year-name')]);
    for (const name of names) {
      const isButton = name.querySelector('button') !== null;
      const under = name.querySelector(':scope > span');
      if (under) expect(under.getAttribute('aria-hidden')).toBe(isButton ? 'true' : null);
    }
    const days = track(year).flatMap((row) => [...row.querySelectorAll('.year-day')]);
    expect(days.length).toBeGreaterThan(365);
    expect(days.filter((each) => /Loading/.test(each.getAttribute('aria-label')!))).toEqual([]);
  });

  describe('turned while the months in view are still to come', () => {
    /** Trips of a year side by side, so that its months are higher than quiet ones. */
    const full = (year: number) =>
      Array.from({ length: 12 }, (_, month) =>
        Array.from({ length: 4 }, (_, at) => ({
          summary: `Trip ${at}`,
          start: { date: `${year}-${pad(month + 1)}-03` },
          end: { date: `${year}-${pad(month + 1)}-20` },
        })),
      ).flat();
    const HIGH = [...full(2028), ...full(2029)];
    const [BACK, HOME, ON] = [1, 2, 3].map((at) => `.date-navigation button:nth-of-type(${at})`);
    const answer = async (year: Mounted, from: string) => {
      for (const each of forYear().filter((one) => one.from === from)) {
        each.answer(HIGH.filter(({ start }) => start.date >= from));
      }
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
    };
    /** At home in a year of quiet months, nine in view, the next years to be answered by hand. */
    const atHome = async () => {
      answers = upToHome(() => []);
      const year = await mount();
      const { _view: view } = year.card._year;
      view._rows._look = { ...view._guess(1000), room: 619 };
      year.card.requestUpdate();
      await year.settle();
      answers = null;
      expect(heading(year)).toBe('Dec 2026 – Aug 2027');
      return year;
    };

    it('leaves no month out, whatever order the calendars answer in', async () => {
      const slow = await atHome();
      const stops: string[] = [];
      for (let at = 0; at < 3; at++) {
        await slow.press(ON);
        await answer(slow, '2027-12-01');
        await answer(slow, '2028-12-01');
        stops.push(heading(slow)!);
      }
      slow.card.remove();
      forgetAll();
      const quick = await atHome();
      for (let at = 0; at < 3; at++) await quick.press(ON);
      expect(heading(quick)!.split(' – ')[0]).toBe('Sep 2027');
      expect(quick.one(ON)!.getAttribute('aria-disabled')).not.toBe('true');
      await answer(quick, '2028-12-01');
      expect(heading(quick)!.split(' – ')[0]).toBe('Sep 2027');
      await answer(quick, '2027-12-01');
      await answer(quick, '2028-12-01');
      expect(heading(quick)).toBe(stops[2]);
    });

    it('says on its button how many turns wait, and forgets them as somebody scrolls', async () => {
      const year = await atHome();
      const next = () => year.one(ON)!;
      const quiet = next().className;
      expect(next().getAttribute('aria-label')).toBe('Next: September 2027 – May 2028');
      await year.press(ON);
      expect(next().className).toBe(quiet);
      await year.press(ON);
      expect(next().getAttribute('aria-label')).toBe('Next: Loading calendar events');
      await year.press(ON);
      expect(next().getAttribute('aria-label')).toBe('Next ×2: Loading calendar events');
      expect(next().className).toBe(`${quiet} busy`);
      await year.press(BACK);
      expect(next().getAttribute('aria-label')).toBe('Next: Loading calendar events');
      // Within the month that is at the top, too.
      const track = year.one('.year-track')!;
      track.scrollTop += 30;
      track.dispatchEvent(new Event('scroll'));
      year.card.requestUpdate();
      await year.settle();
      expect(next().className).toBe(quiet);
    });

    it('waits for no calendar that isn’t drawn', async () => {
      const press = async (sources: string[], hidden: string[] = []) => {
        forgetAll();
        answers = (id) => (id === 'calendar.ben' ? null! : []);
        const year = await mount({ year: { sources } });
        const { _view: view } = year.card._year;
        const viewer = view._host.viewer();
        vi.spyOn(view._host, 'viewer').mockReturnValue({ ...viewer, hidden: new Set(hidden) });
        year.card.requestUpdate();
        await year.settle();
        await year.press(ON);
        const { turnsWaiting } = view;
        year.card.remove();
        return turnsWaiting;
      };
      expect(await press(['calendar.anna'])).toBe(0);
      expect(await press(['calendar.anna', 'calendar.ben'])).toBe(1);
      expect(await press(['calendar.anna', 'calendar.ben'], ['profile:ben'])).toBe(0);
    });

    it('takes a turn back for one the other way, and all of them on the way home', async () => {
      const year = await atHome();
      for (const button of [ON, ON, BACK]) await year.press(button);
      await answer(year, '2027-12-01');
      expect(heading(year)!.split(' – ')[0]).toBe('Sep 2027');
      year.card.remove();
      forgetAll();
      const home = await atHome();
      for (const button of [ON, ON, ON, HOME]) await home.press(button);
      await answer(home, '2027-12-01');
      expect(heading(home)).toBe('Dec 2026 – Aug 2027');
    });
  });

  it('gives focus back to its day where the card was narrow, in an empty year too', async () => {
    answers = () => [];
    const year = await mount();
    const active = () => year.card.shadowRoot.activeElement as HTMLElement;
    const day = year
      .all('.year-day')
      .find((each) => each.getAttribute('aria-label')!.includes('March 17, 2027'))!;
    day.focus();
    // Nothing of the year is a row: the card's heading has focus meanwhile.
    await resize(year, 390);
    expect(active().className).toContain('toolbar-month-button');
    await resize(year, 1000);
    expect(active().getAttribute('aria-label')).toContain('March 17, 2027');
  });

  it.each([false, true])(
    'gives focus back where the card was narrow before the year was in, unless it left (%s)',
    async (leaves) => {
      answers = () => [];
      const year = await mount();
      answers = null;
      year.card._year.turnYear(1);
      await year.settle();
      const active = () => year.card.shadowRoot.activeElement as HTMLElement;
      const day = year
        .all('.year-day')
        .find((each) => each.getAttribute('aria-label')!.includes('March 17, 2028'))!;
      day.focus();
      await resize(year, 390);
      expect(active().className).toContain('toolbar-month-button');
      const home = '.date-navigation button:nth-of-type(2)';
      if (leaves) year.one(home)!.focus();
      await resize(year, 1000);
      if (leaves) expect(active()).toBe(year.one(home));
      else expect(active().getAttribute('aria-label')).toContain('March 17, 2028');
    },
  );

  it('brings the day with focus into view in a list of dates, in its own year', async () => {
    answers = () => [
      { summary: 'Day', start: { date: '2028-02-17' }, end: { date: '2028-02-18' } },
      { summary: 'First', start: { date: '2027-12-02' }, end: { date: '2027-12-03' } },
    ];
    const year = await mount();
    const { _view: view } = year.card._year;
    view._rows._look = { ...view._guess(1000), room: 619 };
    year.card._year.turnYear(1);
    await year.settle();
    expect(heading(year)).toBe('Sep 2027 – May 2028');
    const active = () => year.card.shadowRoot.activeElement as HTMLElement;
    const label = () => active().getAttribute('aria-label');
    // A day without an event of its own: the next row stands in for it.
    year
      .all('.year-day')
      .find((each) => each.getAttribute('aria-label')!.includes('February 3, 2028'))!
      .focus();
    const brought = vi.spyOn(view._dates, 'show');
    await resize(year, 390);
    expect(brought.mock.calls[0][0]).toEqual(new Date(2028, 1, 3));
    expect(heading(year)).toBe('2027 – 2028');
    expect(active().closest('.year-item')!.textContent).toContain('Day');
    await resize(year, 1000);
    expect(label()).toContain('February 3, 2028');
  });

  it('finds its months and the day with focus again after the card was narrow', async () => {
    answers = () => [
      { summary: 'Day', start: { date: '2028-03-17' }, end: { date: '2028-03-18' } },
    ];
    const year = await mount();
    year.card._year.turnYear(1);
    await year.settle();
    const label = () =>
      (year.card.shadowRoot.activeElement as HTMLElement | null)?.getAttribute('aria-label');
    year
      .all('.year-day')
      .find((each) => each.getAttribute('aria-label')!.includes('March 17, 2028'))!
      .focus();
    const was = heading(year);
    await resize(year, 390);
    expect(year.one('.year-list')!.contains(year.card.shadowRoot.activeElement)).toBe(true);
    await resize(year, 1000);
    expect([heading(year), label()]).toEqual([was, expect.stringContaining('March 17, 2028')]);
  });

  it('is a year alone with `scroll: off`, which ‹ and › turn', async () => {
    const year = await mount({ year: { planner: { scroll: 'off' } } });
    expect([year.one('.year-track'), year.all('.year-month').length]).toEqual([null, 12]);
    expect(year.one('.year-planner')!.hasAttribute('aria-rowcount')).toBe(false);
    await year.press('.date-navigation button:nth-of-type(3)');
    expect([heading(year), names(year)[0]]).toEqual(['Dec 2027 – Nov 2028', 'Dec']);
  });

  it('goes on from where it was read as its mode changes, and back', async () => {
    const year = await mount({ year: { modes: EVERY } });
    const pick = async (mode: string) => {
      year.card._modes.modeMenu().onPick(mode);
      await year.settle();
      await vi.advanceTimersByTimeAsync(1000);
      await year.settle();
    };
    year.card._year.turnYear(1);
    await year.settle();
    await pick('month_columns');
    expect(heading(year)).toMatch(/^Dec 2027/);
    await pick('planner');
    expect(heading(year)).toBe('Dec 2027 – Nov 2028');
    await pick('dates');
    expect(heading(year)).toBe('Dec 2027 – Nov 2028');
  });
});

describe('a year in a panel view', () => {
  it('fills the screen under the dashboard’s header, unless its author wrote a height', async () => {
    const heights = async (config: Record<string, unknown>) => {
      const { card, one, settle: drawn } = await mount(config);
      card.layout = 'panel';
      await drawn();
      const { height, maxHeight } = one('ha-card')!.style;
      return [height, maxHeight, card._year._view._host.fills()];
    };
    const screen = 'calc(100svh - var(--header-height, 56px))';
    expect(await heights({})).toEqual([screen, '', true]);
    expect(await heights({ year: { mode: 'dates' } })).toEqual([screen, '', true]);
    expect(await heights({ card_height: '900px' })).toEqual(['900px', '', true]);
    expect(await heights({ height: '900px' })).toEqual(['', '', true]);
  });
});

describe('a year that isn’t on screen', () => {
  it('has no failures, and nothing asks for it, once the filter hides every calendar', async () => {
    answers = (id) => (id === 'calendar.ben' ? new Error('gone') : []);
    const year = await mount({ toolbar: { show: true, legend: 'menu' } });
    expect(year.card._shownFailures).toEqual(['calendar.ben']);
    const hide = async (ids: string[]) => {
      year.card._calendarFilter._hideCalendars(new Set(ids), 'Hid for a test');
      await year.settle();
    };
    await hide(year.card._calendarFilter.filterIds);
    expect(year.one('.calendars-hidden')).not.toBeNull();
    expect(year.card._shownFailures).toEqual([]);
    asked.length = 0;
    year.card._refreshNow?.();
    year.card._year.refreshYear();
    year.card._year.retryYear();
    await year.settle();
    expect(forYear()).toEqual([]);
    // With them shown it is shown again, and the calendar that failed gets its next chance.
    await hide([]);
    expect(names(year)).toHaveLength(12);
    const again = forYear().filter(({ from }) => from === '2026-12-01');
    expect(again.map(({ id }) => id)).toEqual(['calendar.ben']);
  });

  it('keeps the year it is asked for as a list of dates on a card too narrow for more', async () => {
    const year = await mount();
    asked.length = 0;
    await resize(year, 390);
    expect([year.one('.year-list') !== null, forYear()]).toEqual([true, []]);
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
    expect(forYear().filter(({ from }) => from === '2026-12-01')).toHaveLength(2);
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

describe('a year as a list of dates', () => {
  const allDay = (summary: string, from: string, to: string) => ({
    summary,
    uid: summary,
    start: { date: from },
    end: { date: to },
  });
  const BUSY = [
    allDay('Over', '2026-12-02', '2026-12-03'),
    allDay('Course', '2026-12-07', '2026-12-12'),
    allDay('Bins', '2026-12-10', '2026-12-11'),
    allDay('Winter break', '2026-12-23', '2027-01-07'),
  ];
  const rows = ({ all }: Mounted) =>
    all('.year-item').map((row) =>
      ['.year-item-title', '.year-item-when']
        .map((part) => row.querySelector(part)!.textContent!)
        .join(' | ')
        .replace(/[\u2066-\u2069]/g, '')
        .replace(/\s+/g, ' '),
    );
  const months = ({ all }: Mounted) =>
    all('.year-dates-name').map((each) => each.textContent!.trim());
  const dates = (more: Record<string, unknown> = {}) =>
    mount({ year: { mode: 'dates' }, profiles: PROFILES.slice(0, 1), ...more });

  beforeEach(() => {
    answers = () => BUSY;
  });

  it('names each event with its days and its length, and what runs on under the next month', async () => {
    const year = await dates();
    expect(year.one('.year-planner')).toBeNull();
    expect(months(year)).toEqual(['December 2026', 'January 2027']);
    expect(rows(year)).toEqual([
      'Course | Today Mon, Dec 7 – Fri, Dec 11 · lasts 5 days',
      'Bins | Thu, Dec 10',
      'Winter break | Wed, Dec 23 – Wed, Jan 6 · lasts 15 days',
      'Winter break | since Wed, Dec 23, until Wed, Jan 6',
    ]);
  });

  it('comes in from above for a year before, and from below for one after', async () => {
    const arrived = recordArrivals();
    const year = await dates();
    const press = (at: number) => year.press(`.date-navigation button:nth-of-type(${at})`);
    await press(1);
    expect(arrived()).toEqual(['content-container from above']);
    await press(2);
    expect(arrived()).toEqual(['content-container from below']);
    await press(3);
    expect(arrived()).toEqual(['content-container from below']);
  });

  it('folds what is over behind a line that counts it, in the year of today alone', async () => {
    const year = await dates();
    expect(year.text('.year-earlier')).toBe('Earlier (1)');
    await year.press('.year-earlier');
    expect(year.one('.year-earlier')!.getAttribute('aria-expanded')).toBe('true');
    expect(rows(year)[0]).toBe('Over | Wed, Dec 2');
    expect(months(year)).toEqual(['December 2026', 'January 2027']);
    // The year before has nothing to fold, and today's opens folded again.
    await year.press('.date-navigation button:nth-of-type(1)');
    expect(year.one('.year-earlier')).toBeNull();
    await year.press('.date-navigation button:nth-of-type(2)');
    expect(year.one('.year-earlier')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('counts down as the card does, or as Year alone is told to', async () => {
    const counted = (year: Mounted) => rows(year).map((row) => row.split(' · ').pop());
    const on = { show_countdown: true, show_countdown_allday: true };
    expect(counted(await dates(on))).toEqual([
      'lasts 5 days',
      'tomorrow',
      'in 14 days',
      'Winter break | since Wed, Dec 23, until Wed, Jan 6',
    ]);
    const own = await dates({ year: { mode: 'dates', ...on } });
    expect(counted(own)[1]).toBe('tomorrow');
    const off = await dates({ ...on, year: { mode: 'dates', dates: { show_countdown: false } } });
    expect(counted(off)[1]).toBe('Bins | Thu, Dec 10');
  });

  it('takes no more of the page than a month does, unless its height is written or given', async () => {
    const most = async (more: Record<string, unknown> = {}) =>
      (await dates(more)).one('ha-card')!.style.maxHeight;
    expect(await most()).toBe('min(760px, 100svh - var(--calendar-card-screen-chrome, 72px))');
    expect(await most({ toolbar: { show: false } })).toBe(
      'min(632px, 100svh - var(--calendar-card-screen-chrome, 72px))',
    );
    expect(await most({ card_height: '900px' })).toBe('');
    expect(await most({ card_max_height: '70em' })).toBe('70em');
    expect(await most({ height: '900px' })).toBe('');
    expect(await most({ max_height: '1200px' })).toBe('');
    // The Planner is as high as its twelve months, up to what the screen leaves; a year alone always is.
    expect(await most({ year: { mode: 'planner' } })).toBe(
      'calc(100svh - var(--calendar-card-screen-chrome, 72px))',
    );
    expect(await most({ year: { mode: 'planner', planner: { scroll: 'off' } } })).toBe('');
    widthPx = 380;
    expect(await most({ year: { mode: 'planner' } })).toBe(
      'min(760px, 100svh - var(--calendar-card-screen-chrome, 72px))',
    );
  });

  it('says what repeats in one line a month, which a press unfolds', async () => {
    const weekly = Array.from({ length: 50 }, (_, at) => {
      const on = (add: number) => {
        const date = new Date(2026, 11, 3 + 7 * at + add);
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      };
      return allDay('Swimming', on(0), on(1));
    });
    const daily = Array.from({ length: 14 }, (_, at) =>
      allDay('Pills', `2027-01-${pad(at + 1)}`, `2027-01-${pad(at + 2)}`),
    );
    answers = () => [...BUSY.slice(1), ...weekly, ...daily];
    const year = await dates();
    const lines = () =>
      year.all('.year-often').map((each) => each.textContent!.replace(/\s+/g, ' ').trim());
    // The 3rd is over, and unfolds with everything else that is.
    expect([year.text('.year-earlier'), ...lines().slice(0, 2)]).toEqual([
      'Earlier (1)',
      'ASwimming 10, 17, 24, 31',
      'APills 14× ASwimming 7, 14, 21, 28',
    ]);
    expect(rows(year)).toHaveLength(4);
    await year.press('.year-earlier');
    expect(lines()[0]).toBe('ASwimming 3, 10, 17, 24, 31');
    await year.press('.year-earlier');
    const [line, next] = year.all('.year-often');
    expect([line, next].map((each) => each.getAttribute('aria-label'))).toEqual([
      'Swimming 10, 17, 24, 31',
      'Pills 14×, Swimming 7, 14, 21, 28',
    ]);
    line.focus();
    line.click();
    await year.settle();
    expect(year.all('.year-often')[0]).toBe(line);
    expect(line.getAttribute('aria-expanded')).toBe('true');
    expect(year.card.shadowRoot.activeElement).toBe(line);
    const inMonth = [...line.parentElement!.querySelectorAll('.year-item, .year-often')];
    expect(
      inMonth.slice(inMonth.indexOf(line)).map((each) => each.className.split(' ')[0]),
    ).toEqual(['year-often', ...Array(4).fill('year-item')]);
    line.click();
    await year.settle();
    expect(rows(year)).toHaveLength(4);
    // Another year begins folded.
    line.click();
    await year.settle();
    year.card._year.turnYear(1);
    year.card._year.turnYear(-1);
    await year.settle();
    expect(rows(year)).toHaveLength(4);
  });

  describe('on the line of what repeats', () => {
    /** One a week from December 10 on, as many as asked for, and a trip in December. */
    const weekly = (count: number) => [
      ...BUSY.slice(3),
      ...Array.from({ length: count }, (_, at) => {
        const on = (add: number) => {
          const date = new Date(2026, 11, 10 + 7 * at + add);
          return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
        };
        return { ...allDay('Swimming', on(0), on(1)), uid: `swimming-${at}` };
      }),
    ];
    const focused = ({ card }: Mounted) => card.shadowRoot.activeElement as HTMLElement | null;
    const reload = async (year: Mounted, events: ReturnType<typeof weekly>) => {
      answers = () => events;
      year.card._year.refreshYear();
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
    };

    it.each(['.year-often', '.year-earlier'])(
      'keeps a press on %s from the card’s own action',
      async (line) => {
        answers = () => [BUSY[0], ...weekly(13)];
        const year = await dates({ tap_action: { action: 'more-info' } });
        const pressed = vi.fn();
        year.card.shadowRoot.querySelector('ha-card').addEventListener('pointerdown', pressed);
        const init = { bubbles: true, composed: true, pointerId: 1, isPrimary: true, button: 0 };
        year.one(line)!.dispatchEvent(new PointerEvent('pointerdown', init));
        expect(pressed).not.toHaveBeenCalled();
      },
    );

    it('stays where it was pressed as its rows open under it', async () => {
      answers = () => weekly(50);
      const year = await dates();
      const line = year.all('.year-often')[3];
      const area = year.one('.content-container')!;
      vi.spyOn(year.card._year._view._dates, '_area', 'get').mockReturnValue(area);
      let top = 200;
      vi.spyOn(line, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, top, 300, 40),
      );
      const scrolled = vi.spyOn(year.card._year._view._dates, '_scrollBy');
      const restored = vi.spyOn(year.card._year._view._dates, '_restore');
      line.click();
      // Whatever the browser did with the rows over it.
      top = 230;
      await year.settle();
      expect(line.getAttribute('aria-expanded')).toBe('true');
      expect([scrolled.mock.calls[0], restored.mock.calls.length]).toEqual([[30], 0]);
    });

    it('hands focus to its first date where too few are left, and takes it back', async () => {
      const [trip, ...all] = weekly(13);
      answers = () => [trip, ...all];
      const year = await dates();
      year.one('.year-often')!.focus();
      // The first is gone, and the twelve that are left are rows of their own.
      await reload(year, [trip, ...all.slice(1)]);
      expect(year.all('.year-often')).toHaveLength(0);
      const row = focused(year)?.closest('.year-item');
      expect(row?.textContent).toMatch(/Swimming[^]*Dec 17/);
      await reload(year, [trip, ...all]);
      expect(focused(year)).toBe(year.one('.year-often'));
    });
  });

  it('says that nothing is left where the rest of the year is empty', async () => {
    answers = () => BUSY.slice(0, 1);
    const year = await dates();
    expect(year.text('.year-list')).toBe('Earlier (1) No events');
  });

  it('draws a face where its calendar turns faces off, and both of an event two people share', async () => {
    const quiet = PROFILES.map((each) => ({ ...each, avatar: 'none' }));
    answers = () => [TRIP];
    const year = await dates({ profiles: quiet, filter_duplicates: true });
    const [row] = year.all('.year-item');
    expect(row.querySelectorAll('.year-item-faces > .ccp-avatar')).toHaveLength(2);
    expect(row.querySelector('.year-item-title')!.textContent).toContain('Anna');
  });

  it('opens a day from its button and comes back to the year, on the page it was', async () => {
    const year = await dates();
    const button = year.all('.year-item-day')[2];
    // Its tooltip is its name: beside a label of the same words it would be read twice.
    expect([button.title, button.getAttribute('aria-label')]).toEqual([
      'Open Day, Wednesday, December 23, 2026',
      null,
    ]);
    button.focus();
    button.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await year.settle();
    expect(year.one('.year-list')).toBeNull();
    year.card._day.leaveDay(true);
    await year.settle();
    expect(rows(year)).toHaveLength(4);
    expect(year.card._pages.pageRequested).toBeNull();
  });

  it('comes back to the row whose day was opened, and to the day a search opened', async () => {
    const deep = () => year.card.shadowRoot.activeElement as HTMLElement | null;
    const titleOf = (at: HTMLElement | null) =>
      at?.closest('.year-item')?.querySelector('.year-item-title')?.textContent;
    const same = ['A', 'B', 'C'].map((each) => allDay(each, '2026-12-28', '2026-12-29'));
    answers = () => [...same, allDay('Far', '2027-02-03', '2027-02-04')];
    const year = await dates();
    const button = year.all('.year-item-day')[1];
    button.focus();
    button.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await year.settle();
    year.card._day.leaveDay(true);
    await year.settle();
    expect(titleOf(deep())).toBe('B');
    const shown = vi.spyOn(year.card._year, 'yearToDay');
    year.card._day.openDay(new Date(2027, 1, 3), true);
    await year.settle();
    year.card._day.leaveDay(true);
    await year.settle();
    expect(titleOf(deep())).toBe('Far');
    expect(shown).toHaveBeenCalledOnce();
  });

  describe('a month’s name', () => {
    const offered = { views: ['month', 'year'] };
    const focused = ({ card }: Mounted) =>
      (card.shadowRoot.activeElement as HTMLElement | null)?.textContent!.trim();
    const reload = async (year: Mounted, events: unknown[]) => {
      answers = () => events;
      year.card._year.refreshYear();
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
    };

    it('is a button over its rows that opens the month, by pointer and by key, and has focus again', async () => {
      const year = await dates(offered);
      const controls = year.all('.year-list button').map((each) => each.className.split(' ')[0]);
      // Each comes before its rows' own.
      expect(controls.indexOf('year-dates-open')).toBe(controls.indexOf('year-earlier') + 1);
      expect(year.all('h3 > .year-dates-open')).toHaveLength(2);
      const open = vi.spyOn(year.card._visit, 'openMonth');
      for (const detail of [1, 0]) {
        const [, january] = year.all('.year-dates-open');
        january.focus();
        january.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));
        await year.settle();
        expect(open.mock.lastCall!.slice(0, 2)).toEqual([new Date(2027, 0, 1), detail === 0]);
        expect([heading(year), year.one('.year-list')]).toEqual(['January 2027', null]);
        year.card._visit.leaveMonth(true);
        await year.settle();
        expect(focused(year)).toBe('January 2027');
      }
    });

    it('comes back to the next month with something in it from one without', async () => {
      const year = await dates(offered);
      await reload(year, [...BUSY, allDay('Far', '2027-04-03', '2027-04-04')]);
      year.all('.year-dates-open')[1].click();
      await year.settle();
      await year.press('.date-navigation button[aria-label^="Next"]');
      expect(heading(year)).toBe('February 2027');
      year.card._visit.leaveMonth(true);
      await year.settle();
      expect(focused(year)).toBe('April 2027');
    });

    it('keeps focus as its rows change, and hands it to the next month’s where it goes', async () => {
      const year = await dates(offered);
      year.all('.year-dates-open')[0].focus();
      await reload(year, [allDay('New', '2026-12-08', '2026-12-09'), ...BUSY]);
      expect(focused(year)).toBe('December 2026');
      await reload(year, [allDay('Far', '2027-04-03', '2027-04-04')]);
      expect(focused(year)).toBe('April 2027');
    });

    /** A month's days from the 1st on, one event each. */
    const days = (year: number, month: number, count: number, title?: string) =>
      Array.from({ length: count }, (_, at) => {
        const day = (of: number) => `${year}-${pad(month)}-${pad(of)}`;
        return allDay(title ?? `Visit ${day(at + 1)}`, day(at + 1), day(at + 2));
      });
    const openMonth = async (year: Mounted, name: string) => {
      year
        .all('.year-dates-open')
        .find((each) => each.textContent!.trim() === name)!
        .click();
      await year.settle();
    };
    const back = async (year: Mounted) => {
      year.card._visit.leaveMonth(true);
      await year.settle();
    };
    const next = (year: Mounted) => year.press('.date-navigation button[aria-label^="Next"]');

    it('leaves the list where it went back to by its rows, not by what was scrolled past before', async () => {
      const year = await dates(offered);
      const area = year.one('.content-container')!;
      area.scrollTop = 120;
      await openMonth(year, 'January 2027');
      const written: number[] = [];
      Object.defineProperty(area, 'scrollTop', {
        configurable: true,
        get: () => 40,
        set: (to: number) => void written.push(to),
      });
      await back(year);
      expect(focused(year)).toBe('January 2027');
      expect(written).not.toContain(120);
    });

    describe('in a year still to hear from', () => {
      /** Back from December 2027, turned to from November, whose year is asked for only then. */
      const intoNextYear = async () => {
        answers = () => [allDay('Far', '2027-11-20', '2027-11-21')];
        const year = await dates(offered);
        await openMonth(year, 'November 2027');
        await next(year);
        expect(heading(year)).toBe('December 2027');
        answers = null;
        await back(year);
        expect(year.one('.year-dates-open')).toBeNull();
        expect(year.card.shadowRoot.activeElement).toBe(year.one('.toolbar-month-button'));
        return year;
      };
      const answerWith = async (year: Mounted, events: unknown[]) => {
        for (const each of asked) each.answer(events);
        await year.settle();
      };
      const DECEMBER = [
        allDay('Early', '2027-12-04', '2027-12-05'),
        allDay('Later', '2028-02-04', '2028-02-05'),
      ];

      it('has its name take focus once it is drawn', async () => {
        const year = await intoNextYear();
        await answerWith(year, DECEMBER);
        expect(focused(year)).toBe('December 2027');
      });

      it('has the next one take it where the month turns out empty, and the heading keep it in an empty year', async () => {
        const year = await intoNextYear();
        await answerWith(year, DECEMBER.slice(1));
        expect(focused(year)).toBe('February 2028');
        document.body.replaceChildren();
        forgetAll();
        const none = await intoNextYear();
        const kept = none.card.shadowRoot.activeElement;
        await answerWith(none, []);
        expect(none.card.shadowRoot.activeElement).toBe(kept);
        expect(none.card._visit._focus).toBeNull();
      });

      it.each([
        ['pointerdown', 'the card'],
        ['wheel', 'the card'],
        ['keydown', 'the card'],
        ['wheel', 'the page'],
        ['touchmove', 'the page'],
        ['scroll', 'the page'],
      ])('leaves focus where it is once somebody goes on: %s on %s', async (type, where) => {
        const year = await intoNextYear();
        const kept = year.card.shadowRoot.activeElement;
        const on = where === 'the page' ? document.body : kept;
        on.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
        await answerWith(year, DECEMBER);
        expect(year.card.shadowRoot.activeElement).toBe(kept);
      });

      it('waits on though the page gives way to a year still empty', async () => {
        answers = () => [allDay('Far', '2027-11-20', '2027-11-21')];
        const year = await dates(offered);
        await openMonth(year, 'November 2027');
        await next(year);
        answers = null;
        year.card._visit.leaveMonth(true);
        await year.card.updateComplete;
        document.dispatchEvent(new Event('scroll'));
        await year.settle();
        await answerWith(year, DECEMBER);
        expect(focused(year)).toBe('December 2027');
      });

      it('scrolls the name into the card and never the page, which the step back alone may', async () => {
        const scrolled = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
        const paged = vi.spyOn(window, 'scrollBy');
        const year = await intoNextYear();
        // As in a year that fits the card, whose rows the page scrolls.
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
          () => new DOMRect(0, -900, 300, 20),
        );
        await answerWith(year, DECEMBER);
        expect(focused(year)).toBe('December 2027');
        expect([scrolled.mock.calls.length, paged.mock.calls.length]).toEqual([0, 0]);
        vi.restoreAllMocks();
      });

      it('leaves it to whatever took it meanwhile', async () => {
        const year = await intoNextYear();
        const other = year.one('.view-switcher-segment')!;
        other.focus();
        await answerWith(year, DECEMBER);
        expect(year.card.shadowRoot.activeElement).toBe(other);
      });
    });

    describe('of a month with nothing in it but what repeats', () => {
      const JANUARY = days(2027, 1, 3);
      const MARCH = days(2027, 3, 19, 'Practice');
      const APRIL = days(2027, 4, 3);

      it('is where the way back from an empty month leads, and what is brought into view', async () => {
        answers = () => [...JANUARY, ...MARCH, ...APRIL];
        const year = await dates(offered);
        await openMonth(year, 'January 2027');
        await next(year);
        expect(heading(year)).toBe('February 2027');
        const list = year.card._year._view._dates;
        const brought = vi.spyOn(list, '_nameAsked');
        await back(year);
        expect(focused(year)).toBe('March 2027');
        expect(brought.mock.results.map(({ value }) => value.textContent.trim())).toContain(
          'March 2027',
        );
      });

      it('gives focus to the next month as it goes, not to the first', async () => {
        answers = () => [...BUSY, ...MARCH];
        const year = await dates(offered);
        year.all('.year-dates-open')[2].focus();
        expect(focused(year)).toBe('March 2027');
        // Those after it have come in since.
        await reload(year, [...BUSY, ...MARCH, ...APRIL, ...days(2027, 5, 3)]);
        expect(focused(year)).toBe('March 2027');
        await reload(year, [...BUSY, ...APRIL, ...days(2027, 5, 3)]);
        expect(focused(year)).toBe('April 2027');
        await reload(year, BUSY);
        expect(focused(year)).toBe('January 2027');
      });
    });
  });

  it('shares no class with the Planner, whose rules would reach its rows', async () => {
    const own = datesStyles.cssText;
    // Today's tile is one for all of Year, by the names of its places.
    const planner = yearStyles.cssText.replace(own, '').replace(todayTileStyles.cssText, '');
    const reached = ({ all }: Mounted, form: string, css: string) =>
      [...new Set(all(`${form} *`).flatMap((each) => [...each.classList]))].filter(
        (name) => name !== 'ccp-avatar' && new RegExp(`\\.${name}(?![\\w-])`).test(css),
      );
    answers = () => [...BUSY, ...BUSY.map((each) => ({ ...each, summary: 'Two', uid: 'two' }))];
    const list = await dates();
    await list.press('.year-earlier');
    expect(list.one('.is-over')).not.toBeNull();
    expect(reached(list, '.year-list', planner)).toEqual([]);
    expect(reached(await mount(), '.year-planner', own)).toEqual([]);
  });

  it('writes nothing of a private event into the page but what it says', async () => {
    const [{ calendars, ...profile }] = PROFILES;
    answers = () => [{ ...allDay('Surprise', '2026-12-28', '2026-12-29'), uid: undefined }];
    const year = await dates({
      profiles: [{ ...profile, calendars: [{ entity: calendars[0], private: true }] }],
    });
    expect(year.all('.year-item')).toHaveLength(1);
    expect(year.card.shadowRoot.innerHTML).not.toContain('Surprise');
  });

  it('says that a year is empty where the days of its events are left out', async () => {
    const [{ calendars, ...profile }] = PROFILES;
    answers = () => [allDay('Market', '2026-12-12', '2026-12-13')];
    const on = (days: string) =>
      dates({
        profiles: [{ ...profile, calendars: [{ entity: calendars[0], days_of_week: days }] }],
      });
    expect((await on('weekends')).all('.year-item')).toHaveLength(1);
    expect((await on('weekdays')).text('.year-dates-says')).toBe(
      'No all-day or multi-day events from these calendars',
    );
  });

  it('goes by its own lines wherever it is drawn, for want of width too', async () => {
    answers = (id) => [allDay(id.slice(9), '2026-12-28', '2026-12-29')];
    const lines = {
      profiles: PROFILES,
      year: {
        mode: 'planner',
        planner: { sources: ['calendar.anna'] },
        dates: { sources: ['calendar.ben'], show_countdown: true, show_countdown_allday: true },
      },
    };
    widthPx = 380;
    expect(rows(await dates(lines))).toEqual(['Ben, ben | Mon, Dec 28 · in 19 days']);
  });

  it('is a mode to pick where the author names it, and stays picked on a narrow card', async () => {
    const toolbar = { show: true, view_switcher: true };
    const usual = (await mount({ toolbar })).card._modes.modeMenu();
    expect(usual.rows.map(({ mode }: { mode: string }) => mode)).toEqual([
      'planner',
      'month_columns',
    ]);
    observers.length = 0;
    const year = await mount({ toolbar, year: { modes: EVERY } });
    const menu = () => year.card._modes.modeMenu();
    expect(menu()?.rows.map((row: { label: string }) => row.label)).toEqual([
      'Planner',
      '6 Months',
      'Dates',
    ]);
    menu().onPick('dates');
    await year.settle();
    expect([year.one('.year-planner'), menu()?.label]).toEqual([null, 'Dates']);
    widthPx = 390;
    for (const observer of [...observers]) observer([{ contentRect: { width: widthPx } }]);
    await vi.advanceTimersByTimeAsync(500);
    await year.settle();
    expect(year.one('.year-list')).not.toBeNull();
    expect(menu().rows.map((row: { label: string }) => row.label)).toEqual([
      'Planner',
      '2 Months',
      'Dates',
    ]);
    expect(menu().missing).toBeUndefined();
  });

  it('is offered on a narrow card beside the Planner, whether or not the author names it', async () => {
    widthPx = 390;
    const wider = async (px: number) => {
      widthPx = px;
      for (const observer of [...observers]) observer([{ contentRect: { width: px } }]);
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
    };
    const toolbar = { show: true, view_switcher: true };
    const year = await mount({ toolbar, year: { mode: 'month_columns' } });
    const modes = () => {
      const { rows } = year.card._modes.modeMenu();
      return rows.map(({ mode, checked }: { mode: string; checked: boolean }) =>
        checked ? `${mode} ✓` : mode,
      );
    };
    expect(modes()).toEqual(['planner', 'month_columns ✓', 'dates']);
    year.card._modes.modeMenu().onPick('dates');
    await year.settle();
    expect(year.one('.year-list')).not.toBeNull();
    expect(modes()).toEqual(['planner', 'month_columns', 'dates ✓']);
    // A wide card offers none, so it draws what its author asks for until it is narrow again.
    await wider(1000);
    expect(modes()).toEqual(['planner', 'month_columns ✓']);
    await wider(390);
    expect(modes()).toEqual(['planner', 'month_columns', 'dates ✓']);
    year.card._modes.modeMenu().onPick('month_columns');
    await year.settle();
    expect(modes()).toEqual(['planner', 'month_columns ✓', 'dates']);
  });
});

describe('the Planner on a narrow card', () => {
  const toolbar = { show: true, view_switcher: true };
  const menu = ({ card }: Mounted) => card._modes.modeMenu();
  const pick = async (year: Mounted, mode: string) => {
    menu(year).onPick(mode);
    await year.settle();
  };
  const form = (year: Mounted) => {
    if (year.one('.year-list')) return 'dates';
    return year.one('.year-planner.sideways') ? 'planner, sideways' : 'planner';
  };

  it('opens in Dates and is the Planner once picked, on this device from then on', async () => {
    widthPx = 390;
    const year = await mount({ toolbar, year: { mode: 'planner' } });
    expect([form(year), menu(year).label]).toEqual(['dates', 'Dates']);
    expect(year.card._modes.picksDiffer).toBe(false);
    await pick(year, 'planner');
    expect([form(year), menu(year).label]).toEqual(['planner, sideways', 'Planner']);
    // A second press on it changes nothing.
    await pick(year, 'planner');
    expect(menu(year).label).toBe('Planner');
    year.card.remove();
    const again = await mount({ toolbar, year: { mode: 'planner' } });
    expect(form(again)).toBe('planner, sideways');
    // Dates is what the card opens in, so picking it leaves no choice behind.
    await pick(again, 'dates');
    expect([form(again), again.card._modes.picksDiffer]).toEqual(['dates', false]);
  });

  it('opens in the Planner where `narrow` names it, and in Dates where that names the layout alone', async () => {
    widthPx = 390;
    const named = await mount({ toolbar, narrow: { view: 'year', mode: 'planner' } });
    expect(form(named)).toBe('planner, sideways');
    await pick(named, 'dates');
    expect([form(named), named.card._modes.picksDiffer]).toEqual(['dates', true]);
    named.card.remove();
    localStorage.clear();
    expect(form(await mount({ toolbar, view: 'agenda', narrow: { view: 'year' } }))).toBe('dates');
  });

  it('is what the card’s own width decides, not what its lists leave of it', async () => {
    const year = await mount({ toolbar });
    const offered = () => menu(year).rows.map(({ mode }: { mode: string }) => mode);
    const wide = offered();
    expect(form(year)).toBe('planner');
    vi.spyOn(year.card, '_layoutWidth').mockReturnValue(430);
    await resize(year, 800);
    year.card.requestUpdate();
    await year.settle();
    expect(form(year)).toBe('planner, sideways');
    expect(offered()).toEqual(wide);
    expect(wide).not.toContain('dates');
  });

  it.each(['auto', 'off'])(
    'names each month beside its days and gives them to its row, scroll %s',
    async (scroll) => {
      widthPx = 390;
      const year = await mount({ toolbar, year: { planner: { scroll } } });
      await pick(year, 'planner');
      const root: ShadowRoot = year.card.shadowRoot;
      const rows = [...root.querySelectorAll('.year-head[role="row"]')];
      expect(rows.length).toBeGreaterThanOrEqual(12);
      for (const row of rows) {
        const days = root.getElementById(row.getAttribute('aria-owns')!)!;
        expect(row.querySelectorAll('[role="rowheader"]')).toHaveLength(1);
        expect(days.closest('.year-across')).not.toBeNull();
        expect(days.querySelectorAll('[role="gridcell"]').length).toBeGreaterThanOrEqual(28);
        expect([days.getAttribute('role'), days.style.height]).toEqual([
          'presentation',
          (row as HTMLElement).style.height,
        ]);
      }
      expect(root.querySelectorAll('.year-strip [role="columnheader"]')).toHaveLength(31);
    },
  );

  it('leaves a finger to its days, which no swipe turns, and turns a wide one as ever', async () => {
    widthPx = 390;
    const year = await mount({ toolbar });
    await pick(year, 'planner');
    expect(year.one('ha-card')!.classList.contains('swipe-paging')).toBe(false);
  });

  it.each([
    ['its author opens in months side by side', { year: { mode: 'month_columns' } }, 'dates'],
    ['`narrow` names the Planner', { narrow: { view: 'year', mode: 'planner' } }, 'dates'],
  ])('is left for Dates for good, where %s', async (_where, config, left) => {
    widthPx = 390;
    const year = await mount({ toolbar, ...config });
    await pick(year, 'planner');
    await pick(year, 'dates');
    expect(form(year)).toBe(left);
    year.card.remove();
    const again = await mount({ toolbar, ...config });
    expect([form(again), menu(again).label]).toEqual([left, 'Dates']);
    // A wide card has its author's mode still.
    again.card.remove();
    widthPx = 1000;
    const wide = await mount({ toolbar, ...config });
    expect(form(wide)).not.toBe('dates');
  });

  /** Has the Planner be as wide as the card, and its days as much of it as the names leave. */
  const inWidths = () => {
    const isOf = (each: HTMLElement, name: string) => each.classList.contains(name);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return isOf(this, 'year-planner') ? widthPx - 32 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return isOf(this, 'year-across') ? widthPx - 78 : widthPx - 32;
    });
  };
  const PHONE = { toolbar, narrow: { view: 'year', mode: 'planner' } };
  const scrolled = (scroll: string) => ({ ...PHONE, year: { planner: { scroll } } });
  const focusedIn = ({ card }: Mounted) =>
    card.shadowRoot.activeElement?.getAttribute('aria-label');

  it.each(['auto', 'off'])(
    'keeps focus on a day and on a month’s name as its days begin to scroll and cease to, scroll %s',
    async (scroll) => {
      inWidths();
      widthPx = 580;
      const year = await mount(scrolled(scroll));
      const root: ShadowRoot = year.card.shadowRoot;
      for (const selector of [
        '.year-day[tabindex="0"]',
        '.year-month-name[aria-label^="December 2026"]',
      ]) {
        root.querySelector<HTMLElement>(selector)!.focus();
        const held = focusedIn(year);
        expect(held).toMatch(/December/);
        for (const [px, as] of [
          [480, 'planner, sideways'],
          [580, 'planner'],
        ] as const) {
          await resize(year, px);
          expect([form(year), focusedIn(year)]).toEqual([as, held]);
        }
      }
      // Not where it went elsewhere.
      const button = year.one('.date-navigation button')!;
      button.focus();
      await resize(year, 480);
      expect(root.activeElement).toBe(button);
    },
  );

  it.each(['auto', 'off'])(
    'lets go of what scrolled sideways as all of its days fit, scroll %s',
    async (scroll) => {
      inWidths();
      widthPx = 480;
      const year = await mount(scrolled(scroll));
      const root: ShadowRoot = year.card.shadowRoot;
      const regions = ['.year-strip', '.year-across'].map((each) => root.querySelector(each)!);
      const gone = vi.spyOn(Observer.prototype, 'disconnect');
      await resize(year, 580);
      expect(form(year)).toBe('planner');
      expect(regions.some((each) => each.isConnected)).toBe(false);
      expect(gone.mock.calls.length).toBeGreaterThanOrEqual(regions.length);
    },
  );

  it.each(['auto', 'off'])(
    'moves focus to a day in sight once its days were scrolled away from it, scroll %s',
    async (scroll) => {
      inWidths();
      widthPx = 390;
      const year = await mount(scrolled(scroll));
      const root: ShadowRoot = year.card.shadowRoot;
      root.querySelector<HTMLElement>('.year-day[tabindex="0"]')!.focus();
      expect(focusedIn(year)).toMatch(/December 9/);
      const days = root.querySelector('.year-across')!;
      days.scrollLeft = 314;
      days.dispatchEvent(new Event('scroll'));
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect([focusedIn(year)?.match(/December \d+/)?.[0], days.scrollLeft]).toEqual([
        'December 18',
        314,
      ]);
      // Focus elsewhere is nobody's to move.
      const button = year.one('.date-navigation button')!;
      button.focus();
      days.scrollLeft = 0;
      days.dispatchEvent(new Event('scroll'));
      await vi.advanceTimersByTimeAsync(300);
      expect(root.activeElement).toBe(button);
    },
  );

  it('has the title of a long trip go along inside it, clear of its arrows, and no other', async () => {
    widthPx = 390;
    const long = {
      ...TRIP,
      summary: 'Rome',
      start: { date: '2027-03-02' },
      end: { date: '2027-03-20' },
    };
    answers = (id) => (id === 'calendar.anna' ? [TRIP, long] : []);
    const year = await mount({ toolbar });
    await pick(year, 'planner');
    const titles = (path: string) =>
      [...new Set(year.all(`.year-bar > ${path}`).map((each) => each.textContent))].sort();
    expect(titles('.year-run > .year-label > .year-title')).toEqual(['Rome']);
    expect(titles('.year-title')).toEqual(['Trip']);
  });
});

describe('a press in the Planner', () => {
  answerNullForFocusElsewhere();
  const day = (summary: string, from: string, to: string) => ({
    summary,
    uid: summary,
    start: { date: from },
    end: { date: to },
  });
  const YEAR = [
    day('Break', '2026-12-23', '2027-01-07'),
    day('Mia', '2026-12-10', '2026-12-11'),
    day('Fair', '2026-12-15', '2026-12-16'),
    {
      summary: 'Dentist',
      uid: 'dentist',
      start: { dateTime: '2026-12-15T14:00:00Z' },
      end: { dateTime: '2026-12-15T15:00:00Z' },
    },
  ];
  type Dialog = { tag: string; params: Card };
  let dialogs: Dialog[];
  const onDialog = (ev: Event) => {
    const { dialogTag, dialogParams } = (ev as CustomEvent).detail;
    dialogs.push({ tag: dialogTag.replace('calendar-card-pro-dev-', ''), params: dialogParams });
  };
  beforeEach(() => {
    dialogs = [];
    document.addEventListener('show-dialog', onDialog);
    // A year that has a width is measured, and what its days hold is counted.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('year-planner')
        ? 968
        : this.classList.contains('year-columns')
          ? 998
          : 0;
    });
    answers = (id) => (id === 'calendar.anna' ? YEAR : []);
  });
  afterEach(() => {
    document.removeEventListener('show-dialog', onDialog);
    vi.restoreAllMocks();
  });

  /** What the dialog opened last lists or names. */
  const opened = () => {
    const last = dialogs[dialogs.length - 1];
    dialogs = [];
    if (!last) return undefined;
    if (last.tag === 'event-popover') return `details: ${last.params.entry.summary}`;
    const holder = document.createElement('div');
    render(last.params.source.rows(), holder);
    const rows = [...holder.querySelectorAll('.month-day-event-title, .month-day-list-empty')];
    const words = rows.length ? rows : [holder];
    return `${last.params.title}: ${words
      .map((each) =>
        each
          .textContent!.replace(/[\u2060\u2066-\u2069]/g, '')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .join(', ')}`;
  };
  const tap = async (year: Mounted, target: Element) => {
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
    target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    target.dispatchEvent(new PointerEvent('pointerup', pointer));
    target.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    await vi.advanceTimersByTimeAsync(400);
    await year.settle();
    return opened();
  };
  // A press that opens a day with a tile shows the tile alone (backlog item 1077); a Year date,
  // which has none, keeps its wash.
  it('washes a date it opens, which draws no tile', async () => {
    const year = await mount({ year: { mode: 'planner' }, day_tap_action: { action: 'open-day' } });
    const date = year.one('.year-day')!;
    expect(date.querySelector('.day-tile')).toBeNull();
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
    date.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    expect(year.card._dayPressOn({ element: date, day: 0 })).toBe('open');
    expect(year.all('[data-add-pressed]')).toEqual([date]);
  });

  /** A click of its own on something that stops the card's gestures. */
  const tapOn = async (year: Mounted, selector: string) => {
    const init = { bubbles: true, composed: true, detail: 1 };
    year.one(selector)!.dispatchEvent(new MouseEvent('click', init));
    await year.settle();
  };
  const focused = ({ card }: Mounted) => card.shadowRoot.activeElement as HTMLElement | null;
  const key = async (year: Mounted, name: string) => {
    const init = { key: name, bubbles: true, composed: true, cancelable: true };
    const target = focused(year)!;
    target.dispatchEvent(new KeyboardEvent('keydown', init));
    target.dispatchEvent(new KeyboardEvent('keyup', init));
    await year.settle();
  };
  /** A day by its date; by the first from this month on where the year isn't named. */
  const cell = ({ all }: Mounted, date: string) => {
    const those = all('.year-day, .columns-day').filter((each) =>
      each.getAttribute('aria-label')!.includes(date),
    );
    const isPast = (each: HTMLElement) =>
      new Date(/\w+ \d+, \d{4}/.exec(each.getAttribute('aria-label')!)![0]) < new Date(2026, 11, 1);
    return those.find((each) => !isPast(each)) ?? those[0];
  };
  /** The day open in the card. */
  const openDay = ({ card }: Mounted): string | null => card._day._asked;
  /** What Space lists of a day. */
  const list = async (year: Mounted, date: string) => {
    cell(year, date).focus();
    await key(year, ' ');
    return opened();
  };
  const mark = ({ all }: Mounted, title: string) =>
    all('.year-mark, .columns-on').find((each) => each.textContent!.includes(title))!;

  it('opens the details of what is pressed, whatever else its day holds', async () => {
    const year = await mount();
    // The mocked layout has every day at the same place but the one the press is on.
    const under = cell(year, 'December 24');
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    box.mockImplementation(function (this: HTMLElement) {
      return new DOMRect(this === under ? 0 : 500, 0, 38, 60);
    });
    expect(await tap(year, year.one('.year-bar')!)).toBe('details: Break');
    expect(focused(year)).toBe(under);
    box.mockRestore();
    expect(await tap(year, mark(year, 'Mia'))).toBe('details: Mia');
    // An appointment is on the same day.
    expect(await tap(year, mark(year, 'Fair'))).toBe('details: Fair');
  });

  it.each([undefined, { action: 'none' }, { action: 'navigate', navigation_path: '/x' }])(
    'opens a day anywhere else on it, with day_tap_action %o',
    async (day_tap_action) => {
      const year = await mount({ tap_action: { action: 'more-info' }, day_tap_action });
      for (const date of ['December 15', 'February 3']) {
        expect(await tap(year, cell(year, date))).toBeUndefined();
        expect(year.card._day.dayIsOpen).toBe(true);
        expect(year.text('.day-way-back')).toBe(date === 'February 3' ? '2027' : '2026');
        await year.press('.day-way-back');
        expect([year.card._day.dayIsOpen, focused(year)]).toEqual([false, cell(year, date)]);
      }
      // Assistive technology's click is a press as well.
      cell(year, 'December 15').dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }),
      );
      await year.settle();
      expect(year.card._day.dayIsOpen).toBe(true);
    },
  );

  it.each(['planner', 'month_columns'])(
    'is the card’s on an event whose own action is off, in %s',
    async (mode) => {
      const actions: unknown[] = [];
      const year = await mount({
        year: { mode },
        event_tap_action: { action: 'none' },
        tap_action: { action: 'more-info' },
      });
      year.card.addEventListener('hass-action', (ev: CustomEvent) =>
        actions.push(ev.detail.config.tap_action.action),
      );
      for (const pressed of [mark(year, 'Mia'), year.one('.year-bar, .columns-bar')!]) {
        await tap(year, pressed);
      }
      expect([actions, year.card._day.dayIsOpen]).toEqual([['more-info', 'more-info'], false]);
    },
  );

  it('lists a day where the card says so', async () => {
    const listed = await mount({ day_tap_action: { action: 'day-panel' } });
    expect(await tap(listed, cell(listed, 'December 15'))).toMatch(/Fair.*Dentist/);
  });

  it('shows how many things a mark stands for, and lists them', async () => {
    answers = (id) =>
      id === 'calendar.anna' ? [...YEAR, day('Market', '2026-12-15', '2026-12-16')] : [];
    const year = await mount();
    const two = mark(year, 'Fair');
    expect([two.querySelector('.year-count')!.textContent, year.all('.year-count').length]).toEqual(
      ['2', 1],
    );
    expect(two.querySelector('.year-title')!.textContent!.trim()).toBe('Fair, Market');
    expect(two.querySelector('.ccp-avatar')).toBeNull();
    // The two of them, without the appointment.
    expect((await tap(year, two))!.replace(/[\u2066-\u2069]/g, '')).toMatch(
      /^Tue, Dec 15: AFair.*AMarket[^,]*$/,
    );
    expect(year.card._day.dayIsOpen).toBe(false);
    expect(focused(year)).toBe(cell(year, 'December 15'));
  });

  it('says each owner of what a day holds once, a private event as it is drawn', async () => {
    const [anna, ben] = PROFILES;
    const at = (summary: string, hour: number) => ({
      summary,
      start: { dateTime: new Date(2027, 1, 3, hour).toISOString() },
      end: { dateTime: new Date(2027, 1, 3, hour + 1).toISOString() },
    });
    answers = (id) =>
      id === 'calendar.anna' ? [at('Dentist', 9), at('Call', 15)] : [at('A secret', 11)];
    const calendars = [{ entity: 'calendar.ben', private: true }];
    const year = await mount({ profiles: [anna, { ...ben, calendars }] });
    expect(cell(year, 'February 3').getAttribute('aria-label')).toBe(
      'Wednesday, February 3, 2027, 3 events, Anna: Dentist, Call, Ben: Private',
    );
  });

  it('counts a day’s to-dos in its name', async () => {
    const card = customElements.get('calendar-card-pro-dev')!.prototype as Card;
    const count = card._countDays;
    vi.spyOn(card, '_countDays').mockImplementation(function (this: Card, ...ask: unknown[]) {
      const held = count.apply(this, ask) as Array<{ events: number; says: string }>;
      return held.map((each) => ({
        ...each,
        todos: each.events,
        name: ', 1 to-do',
        says: `${each.says}, Groceries: Milk`,
      }));
    });
    const year = await mount();
    expect(cell(year, 'December 10').getAttribute('aria-label')).toContain(
      '1 event, 1 to-do, Anna: Mia, Groceries: Milk',
    );
  });

  it('finds an event as the year holds it by now, once what it opens in has loaded', async () => {
    const year = await mount();
    const [bar] = year.card._year.yearEvents();
    // The card's own load is of some weeks.
    year.card.events = [];
    expect(year.card._eventAsHeld(bar)?.summary).toBe('Break');
  });

  it('turns to the year of a search result', async () => {
    const year = await mount();
    year.card._pickSearchDay('2028-03-04');
    await vi.advanceTimersByTimeAsync(300);
    await year.settle();
    expect(heading(year)).toBe('Dec 2027 – Nov 2028');
  });

  it('has ⌂ go to today on a key, and stay on the button for a pointer', async () => {
    const year = await mount();
    const home = year.one('.date-navigation button:nth-of-type(2)')!;
    for (const [detail, from] of [
      [1, 'home'],
      [0, 'today'],
    ] as const) {
      await year.press('.date-navigation button:nth-of-type(3)');
      home.focus();
      home.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect(focused(year)).toBe(from === 'home' ? home : year.one('.year-day.today'));
      expect(heading(year)).toBe('Dec 2026 – Nov 2027');
    }
  });

  it('names a day with all its list holds', async () => {
    const year = await mount();
    const name = (date: string) => cell(year, date).getAttribute('aria-label');
    expect(name('December 15')).toBe('Tuesday, December 15, 2026, 2 events, Anna: Fair, Dentist');
    expect(name('February 3')).toBe('Wednesday, February 3, 2027, No events');
  });

  describe.each([
    ['the Planner', {}],
    ['Month Columns', { year: { mode: 'month_columns' } }],
  ])('names in %s nothing a viewer may no longer see', (_as, mode) => {
    const FAIR = 'Tuesday, December 15, 2026, 2 events, Anna: Fair, Dentist';
    const nameNow = (year: Mounted) => cell(year, 'December 15').getAttribute('aria-label');
    /** Has somebody scroll the months, for as long as the last of a scroll is waited for. */
    const roll = (year: Mounted) => {
      const columns = year.card._year._view._columns;
      columns._rolls = true;
      columns.restSoon();
    };
    /** One draw, before anything is counted anew. */
    const drawn = async (year: Mounted) => {
      year.card.requestUpdate();
      await year.card.updateComplete;
      return nameNow(year);
    };
    const profiles = (more: Record<string, unknown>, calendar: unknown = 'calendar.anna') => [
      { ...PROFILES[0], ...more, calendars: [calendar] },
      ...PROFILES.slice(1),
    ];
    const rolling = 'year' in mode ? [false, true] : [false];

    it.each(rolling)('once the filter hides it (scrolled: %s)', async (rolls) => {
      const year = await mount(mode);
      expect(nameNow(year)).toBe(FAIR);
      if (rolls) roll(year);
      const filter = year.card._calendarFilter;
      filter._hideCalendars(new Set([filter.filterIds[0]]), 'Hid for a test');
      expect(await drawn(year)).toBe('Tuesday, December 15, 2026, Loading calendar events');
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
      expect(nameNow(year)).toBe('Tuesday, December 15, 2026, No events');
    });

    it.each(rolling)('once a condition does (scrolled: %s)', async (rolls) => {
      const visibility = [{ condition: 'state', entity: 'input_boolean.anna', state: 'on' }];
      const year = await mount({ ...mode, profiles: profiles({ visibility }) });
      const is = async (state: string) => {
        const now = hass();
        const entity_id = 'input_boolean.anna';
        now.states[entity_id] = { entity_id, state, attributes: {} } as never;
        year.card.hass = now;
        await year.card.updateComplete;
      };
      await is('on');
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
      expect(nameNow(year)).toBe(FAIR);
      if (rolls) roll(year);
      await is('off');
      expect(nameNow(year)).not.toMatch(/Fair|Dentist/);
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
      expect(nameNow(year)).toBe('Tuesday, December 15, 2026, No events');
    });

    it.each(rolling)('once it is private (scrolled: %s)', async (rolls) => {
      const config = { config_version: 8, view: 'year', ...mode };
      const year = await mount(mode);
      expect(nameNow(year)).toBe(FAIR);
      if (rolls) roll(year);
      const secret = { entity: 'calendar.anna', private: true };
      year.card.setConfig({ ...config, profiles: profiles({}, secret) });
      expect(await drawn(year)).not.toMatch(/Fair|Dentist/);
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
      expect(nameNow(year)).toBe('Tuesday, December 15, 2026, 2 events, Anna: Private, Private');
    });

    it('and a calendar by its new name', async () => {
      const year = await mount({
        ...mode,
        profiles: [
          { ...PROFILES[0], calendars: ['calendar.anna', 'calendar.work'] },
          ...PROFILES.slice(1),
        ],
      });
      const named = async (friendly_name: string) => {
        const { states } = hass();
        states['calendar.anna'].attributes.friendly_name = friendly_name;
        year.card.hass = { ...year.card.hass, states };
        await year.card.updateComplete;
        const first = nameNow(year);
        await vi.advanceTimersByTimeAsync(500);
        await year.settle();
        return [first, nameNow(year)];
      };
      await named('School');
      expect(nameNow(year)).toContain('Anna, School: Fair, Dentist');
      const [first, last] = await named('Choir');
      expect(first).not.toContain('School');
      expect(last).toContain('Anna, Choir: Fair, Dentist');
    });
  });

  it('says that a calendar failed, and that a hidden one has something, on an empty day', async () => {
    answers = (id) => (id === 'calendar.anna' ? new Error('gone') : [TRIP]);
    const year = await mount();
    expect(await list(year, 'February 3')).toMatch(/: No events from the calendars that loaded$/);
    // Where none loaded, the list says which, as the card's own notice does.
    answers = () => new Error('gone');
    EventUtils.clearPageStore();
    const none = await mount();
    expect(await list(none, 'February 3')).toMatch(/: Couldn't load: Anna, Ben$/);
  });

  it('doesn’t call a day empty while a Retry is out, though it was before the calendars failed', async () => {
    answers = () => [];
    const year = await mount({ toolbar: { show: true, refresh: true } });
    answers = () => new Error('gone');
    await year.press('.refresh-button');
    await vi.advanceTimersByTimeAsync(3000);
    await year.settle();
    answers = null;
    await year.press('.fetch-error-retry');
    expect(await list(year, 'February 3')).toMatch(/: Loading calendar events\.\.\.$/);
  });

  it('goes by the calendars of a day’s own year, where two years are on screen', async () => {
    const year = await mount({ year: { start_month: 'january', mode: 'month_columns' } });
    const { _view } = year.card._year;
    const failing = (first: string[], next: string[]) => {
      const all = ['calendar.anna', 'calendar.ben'];
      const of = (failed: string[]) => ({
        failed,
        retried: [],
        waiting: [],
        answered: all.filter((id) => !failed.includes(id)),
      });
      const events = _view._events;
      vi.spyOn(events, 'answersFor').mockImplementation(((key: string) =>
        of(key.startsWith('2026') ? first : next)) as never);
      vi.spyOn(events, 'answers', 'get').mockReturnValue([of(first), of(next)]);
      return [new Date(2026, 11, 20), new Date(2027, 0, 4)].map((day) => _view.dayAnswers(day));
    };
    const BOTH = ['calendar.anna', 'calendar.ben'];
    expect(failing([], BOTH)).toEqual([
      { awaited: false, failed: [], none: false },
      { awaited: false, failed: BOTH, none: true },
    ]);
    expect(failing(['calendar.ben'], ['calendar.anna'])).toEqual([
      { awaited: false, failed: ['calendar.ben'], none: false },
      { awaited: false, failed: ['calendar.anna'], none: false },
    ]);
    answers = (id) => (id === 'calendar.anna' ? YEAR : [TRIP]);
    EventUtils.clearPageStore();
    const hidden = await mount();
    const filter = hidden.card._calendarFilter;
    filter._hideCalendars(new Set([filter.filterIds[0]]), 'Hid for a test');
    await hidden.settle();
    expect(await list(hidden, 'December 10')).toMatch(/: Hidden: Anna Show all$/);
  });

  it('lists what had no room, and only what is still there', async () => {
    const trips = ['One', 'Two', 'Three', 'Four'].map((name) =>
      day(name, '2027-02-08', '2027-02-13'),
    );
    answers = (id) => (id === 'calendar.anna' ? trips : []);
    const year = await mount({ year: { max_rows: 2 } });
    const pill = year.one('.year-pill')!;
    expect(pill.textContent!.trim()).toBe('+3 more');
    pill.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await year.settle();
    const { source, title } = dialogs[0].params;
    expect(title.replace(/[\u2066-\u2069]/g, '').replace(/\s/g, ' ')).toBe('Feb 8 – 12, 2027');
    const events = () => {
      const holder = document.createElement('div');
      render(source.rows(), holder);
      return ['One', 'Two', 'Three', 'Four'].filter((name) => holder.textContent!.includes(name));
    };
    const listed = events();
    expect([listed.length, source.openDay()]).toEqual([3, undefined]);
    // One of them is deleted while the list is open.
    answers = (id) => (id === 'calendar.anna' ? trips.filter((t) => t.summary !== listed[0]) : []);
    EventUtils.clearPageStore();
    year.card._year.refreshYear();
    await vi.advanceTimersByTimeAsync(500);
    await year.settle();
    expect(events()).toEqual(listed.slice(1));
  });

  it('lists a day on Space, opens it on Enter, and has one tab stop that follows', async () => {
    const year = await mount();
    const stops = () => year.all('.year-day[tabindex="0"]');
    expect(stops()).toEqual([year.one('.year-day.today')]);
    stops()[0].focus();
    await key(year, 'ArrowRight');
    expect(stops()).toEqual([cell(year, 'December 10')]);
    await key(year, ' ');
    expect(opened()).toMatch(/^Thursday, December 10.*Mia/);
    await key(year, 'PageDown');
    await vi.advanceTimersByTimeAsync(100);
    expect(focused(year)).toBe(cell(year, 'December 10, 2027'));
    cell(year, 'February 29, 2028').focus();
    // Once the scroll there has come to its end, it is sure where the months before begin.
    for (let at = 0; at < 3; at++) {
      await vi.advanceTimersByTimeAsync(200);
      vi.advanceTimersToNextFrame();
    }
    await year.settle();
    await key(year, 'PageUp');
    expect(focused(year)).toBe(cell(year, 'February 28, 2027'));
    await key(year, 'Enter');
    expect([opened(), year.card._day.dayIsOpen]).toEqual([undefined, true]);
  });

  it('says nothing for sure until every calendar has answered, those Year isn’t for too', async () => {
    answers = (id) => (id === 'calendar.anna' ? YEAR : null!);
    const year = await mount({ year: { sources: ['anna'] } });
    const name = (date: string) => cell(year, date).getAttribute('aria-label');
    expect([name('December 10'), name('February 3')]).toEqual([
      'Thursday, December 10, 2026, Loading calendar events, Anna: Mia',
      'Wednesday, February 3, 2027, Loading calendar events',
    ]);
    const status = () => year.text('.year > [role="status"]');
    expect(status()).toBe('Loading calendar events...');
    expect(await tap(year, mark(year, 'Mia'))).toBe('details: Mia');
    expect(await list(year, 'February 3')).toMatch(/: Loading calendar events/);
    for (const each of asked) if (each.id === 'calendar.ben') each.answer([]);
    await vi.advanceTimersByTimeAsync(200);
    await year.settle();
    expect([name('February 3'), status()]).toEqual(['Wednesday, February 3, 2027, No events', '']);
  });

  it('says nothing of a day without events where a calendar failed', async () => {
    answers = (id) => (id === 'calendar.anna' ? YEAR : new Error('gone'));
    const year = await mount();
    const name = (date: string) => cell(year, date).getAttribute('aria-label');
    expect([name('December 10'), name('February 3')]).toEqual([
      'Thursday, December 10, 2026, 1 event, Anna: Mia',
      'Wednesday, February 3, 2027',
    ]);
  });

  it('keeps last year’s counts out of the year turned to', async () => {
    answers = upToHome(answers);
    const year = await mount();
    answers = null;
    year.card._year.turnYear(1);
    await year.settle();
    expect(cell(year, 'February 3, 2028').getAttribute('aria-label')).toBe(
      'Thursday, February 3, 2028, Loading calendar events',
    );
  });

  it('keeps each day its element as a month ends and as the year turns', async () => {
    const year = await mount({ year: { start_month: 'current' } });
    const february = cell(year, 'February 15, 2027');
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
    year.card.requestUpdate();
    await year.settle();
    expect(names(year)[0]).toBe('Jan');
    expect(cell(year, 'February 15, 2027')).toBe(february);
  });

  it('lists what had no room from the month’s name on Space, and comes back to it', async () => {
    const trips = ['8', '9', '10'].map((end) => ({
      summary: 'Trip',
      start: { date: '2027-01-05' },
      end: { date: `2027-01-${end.padStart(2, '0')}` },
    }));
    const long = day('Long', '2027-01-02', '2027-01-20');
    answers = (id) => (id === 'calendar.anna' ? [long, ...trips] : []);
    const toolbar = { show: true, view_switcher: true };
    for (const [views, keyPressed] of [
      [['month', 'year'], ' '],
      [['list', 'year'], ' '],
    ] as const) {
      const year = await mount({ toolbar, views, year: { max_rows: 2 } });
      const name = year.all('.year-month-name').find((each) => each.textContent!.includes('Jan'))!;
      expect(name.getAttribute('aria-label')).toBe('January 2027, +3 more');
      name.focus();
      await key(year, keyPressed);
      // Three trips alike but for their ends, each of them once.
      const { source } = dialogs[0].params;
      const holder = document.createElement('div');
      render(source.rows(), holder);
      const ends = holder.textContent!.match(/Jan \d+/g)!;
      expect(ends.sort()).toEqual(['Jan 7', 'Jan 8', 'Jan 9']);
      expect([year.card.effectiveView, focused(year)]).toEqual(['year', name]);
      dialogs = [];
      year.card.remove();
    }
  });

  it('reads a finger from where it is, not from the day a browser hands it to', async () => {
    const year = await mount();
    const [january] = year.all('.year-month').slice(1);
    const touch = async (target: Element, under: Element) => {
      const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
      const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
      const root = year.card.shadowRoot;
      root.elementFromPoint = () => under;
      target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
      target.dispatchEvent(new PointerEvent('pointerup', pointer));
      target.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
      await vi.advanceTimersByTimeAsync(400);
      await year.settle();
      return opened();
    };
    const near = cell(year, 'December 10');
    expect(await touch(near, january)).toBeUndefined();
    expect(openDay(year)).toBeNull();
    await touch(near, cell(year, 'December 15'));
    expect(openDay(year)).toBe('2026-12-15');
    year.card._day.leaveDay(true);
    await year.settle();
    await touch(cell(year, 'December 10'), cell(year, 'December 10'));
    expect(openDay(year)).toBe('2026-12-10');
  });

  it('goes to a month from its name, where viewers can go to Month', async () => {
    const toolbar = { show: true, view_switcher: true };
    const plain = await mount({ toolbar, views: ['list', 'year'] });
    expect([plain.one('.year-month-name'), plain.text('.year-name b')]).toEqual([null, 'Dec']);
    const year = await mount({ toolbar, views: ['month', 'year'] });
    const name = year.all('.year-month-name')[2];
    expect(name.getAttribute('aria-label')).toBe('February 2027');
    name.focus();
    name.click();
    await vi.advanceTimersByTimeAsync(500);
    await year.settle();
    expect([year.card.effectiveView, heading(year)]).toEqual(['month', 'February 2027']);
    expect(focused(year)!.getAttribute('aria-label')).toContain('February 1, 2027');
  });

  it('is nothing of the card’s while the dashboard is edited', async () => {
    const year = await mount();
    year.card.editMode = true;
    year.card.preview = true;
    await year.settle();
    expect(await tap(year, cell(year, 'December 15'))).toBeUndefined();
    expect(await tap(year, year.one('.year-bar')!)).toBeUndefined();
  });

  it('is the day’s on days a calendar shades, and their name’s own on that', async () => {
    const [anna, ben] = PROFILES;
    const calendars = [{ entity: 'calendar.anna', day_tint: true }];
    const year = await mount({ profiles: [{ ...anna, calendars }, ben] });
    const names = year.all('.year-wash-name');
    expect(names.map((each) => each.querySelector('.year-title')!.textContent)).toEqual([
      'Mia',
      'Fair',
      'Break',
      'Break',
    ]);
    expect([year.all('.year-wash').length, year.all('.year-bar, .year-mark').length]).toEqual([
      4, 0,
    ]);
    expect(year.one('.year-says')).toBeNull();
    expect(await tap(year, names[2])).toBe('details: Break');
    expect(cell(year, 'December 24').getAttribute('aria-label')).toBe(
      'Thursday, December 24, 2026, 1 event, Anna: Break',
    );
    await tap(year, cell(year, 'December 24'));
    expect(openDay(year)).toBe('2026-12-24');
  });

  it('lists shaded days without room for a name, from under the month’s and by its key', async () => {
    const [anna, ben] = PROFILES;
    const calendars = [{ entity: 'calendar.anna', day_tint: true }];
    const busy = [day('Trip', '2027-01-01', '2027-02-01')];
    const days = [day('Fair', '2027-01-15', '2027-01-16')];
    const marks = Array.from({ length: 31 }, (_, at) => {
      const date = (add: number) =>
        `2027-0${at + add > 31 ? 2 : 1}-${String(((at + add - 1) % 31) + 1).padStart(2, '0')}`;
      return day(`Day ${at}`, date(1), date(2));
    });
    answers = (id) => (id === 'calendar.anna' ? days : [...busy, ...marks]);
    const year = await mount({ profiles: [{ ...anna, calendars }, ben], year: { max_rows: 2 } });
    const pill = year.one('.year-unnamed')!;
    expect(pill.textContent).toBe('+1');
    expect(pill.closest('.year-name')!.querySelector('button')!.getAttribute('aria-label')).toBe(
      'January 2027, +1 more',
    );
    pill.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await year.settle();
    expect(opened()).toMatch(/^Jan 1.*2027: .*Fair/);
  });

  it('is on each event once in what had no room, however many pieces it is in', async () => {
    const [anna, ben] = PROFILES;
    const calendars = [{ entity: 'calendar.anna', day_tint: true, days_of_week: 'weekdays' }];
    const course = [day('Course', '2027-01-01', '2027-02-01')];
    const trip = [day('Trip', '2027-01-01', '2027-02-01')];
    const marks = Array.from({ length: 30 }, (_, at) =>
      day(`Day ${at}`, `2027-01-${pad(at + 1)}`, `2027-01-${pad(at + 2)}`),
    );
    answers = (id) =>
      id === 'calendar.anna' ? course : [...trip, { ...trip[0], uid: 'two' }, ...marks];
    const year = await mount({ profiles: [{ ...anna, calendars }, ben], year: { max_rows: 2 } });
    const january = year.all('.year-month')[1];
    expect(january.querySelectorAll('.year-wash').length).toBeGreaterThan(3);
    const pill = january.querySelector<HTMLElement>('.year-unnamed');
    expect(pill?.textContent).toBe('+1');
    expect(january.querySelector('button')!.getAttribute('aria-label')).toBe(
      'January 2027, +1 more',
    );
    // The year's line holds it, so the row is as high as any other.
    expect(pill!.parentElement!.textContent).toContain('2027');
    pill!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await year.settle();
    expect(opened()!.split('Course')).toHaveLength(2);

    // Its weekends are Ben's too, so what is drawn there is a copy that has both.
    answers = (id) => (id === 'calendar.busy' ? [...trip, ...marks] : course);
    const shared = await mount({
      profiles: [
        { ...anna, calendars: [{ entity: 'calendar.anna', day_tint: true }] },
        { ...ben, calendars: [{ entity: 'calendar.ben', days_of_week: 'weekends' }] },
        { id: 'busy', name: 'Busy', calendars: ['calendar.busy'] },
      ],
      filter_duplicates: true,
    });
    expect(shared.text('.year-unnamed')).toBe('+1');

    answers = (id) => (id === 'calendar.anna' ? course : []);
    const free = await mount({ profiles: [{ ...anna, calendars }, ben] });
    expect(free.one('.year-unnamed')).toBeNull();
  });

  it('gives focus to a day of what was pressed, though its title runs on past them', async () => {
    const [anna, ben] = PROFILES;
    const calendars = [{ entity: 'calendar.anna', day_tint: true }];
    answers = (id) =>
      id === 'calendar.anna'
        ? [day('A holiday with a long name', '2027-02-28', '2027-03-01')]
        : [day('A trip with a long name', '2027-01-12', '2027-01-14')];
    const year = await mount({ profiles: [{ ...anna, calendars }, ben] });
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    // Every day is left of the press, the later the nearer.
    box.mockImplementation(function (this: HTMLElement) {
      const at = this.classList.contains('year-day')
        ? [...this.parentElement!.querySelectorAll('.year-day')].indexOf(this)
        : 0;
      return new DOMRect(at * 30 - 2000, 0, 30, 60);
    });
    for (const [pressed, date] of [
      ['.year-wash-name', 'February 28'],
      ['.year-bar', 'January 13'],
    ]) {
      expect(await tap(year, year.one(pressed)!), pressed).toMatch(/^details/);
      expect(focused(year), pressed).toBe(cell(year, date));
    }
  });

  it('is a list with everything in it, where a card shades days but draws no Planner', async () => {
    const [anna, ben] = PROFILES;
    const calendars = [{ entity: 'calendar.anna', day_tint: true }];
    const year = await mount({ profiles: [{ ...anna, calendars }, ben], year: { mode: 'dates' } });
    // December's three, and Break again under January.
    expect(year.all('.year-item').length).toBe(4);
    const wide = await mount({ profiles: [{ ...anna, calendars }, ben] });
    expect([wide.all('.year-item').length, wide.all('.year-wash').length]).toEqual([0, 4]);
  });

  it('has the color of an event two share on what it shades', async () => {
    const [anna, ben] = PROFILES;
    const calendars = [{ entity: 'calendar.anna', day_tint: true }];
    answers = () => [day('Joint', '2027-01-12', '2027-01-14')];
    const year = await mount({
      profiles: [{ ...anna, calendars }, ben],
      filter_duplicates: true,
      duplicate_accent_color: '#ff00ff',
    });
    expect(
      year.all('.year-wash').map((each) => each.style.getPropertyValue('--year-color')),
    ).toEqual(['#ff00ff']);
    expect(year.all('.year-wash-name .ccp-avatar')).toHaveLength(2);
  });

  it('says where `days_of_week` leaves nothing to draw', async () => {
    answers = (id) => (id === 'calendar.anna' ? [day('Mia', '2026-12-10', '2026-12-11')] : []);
    const [anna, ben] = PROFILES;
    const calendars = [{ entity: 'calendar.anna', days_of_week: 'weekends' }];
    const year = await mount({ profiles: [{ ...anna, calendars }, ben] });
    expect(year.text('.year-says')).toBe('No all-day or multi-day events from these calendars');
  });

  describe('where months stand side by side', () => {
    const COLUMNS = { year: { mode: 'month_columns' } };

    it('opens what is pressed whatever else its day holds, and the day anywhere else', async () => {
      const year = await mount(COLUMNS);
      const under = cell(year, 'December 24');
      const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
      box.mockImplementation(function (this: HTMLElement) {
        return new DOMRect(0, this === under ? 0 : 500, 150, 20);
      });
      expect(await tap(year, year.one('.columns-bar')!)).toBe('details: Break');
      expect(focused(year)).toBe(under);
      box.mockRestore();
      expect(await tap(year, mark(year, 'Mia'))).toBe('details: Mia');
      expect(await tap(year, mark(year, 'Fair'))).toBe('details: Fair');
      expect(cell(year, 'December 15').getAttribute('aria-label')).toBe(
        'Tuesday, December 15, 2026, 2 events, Anna: Fair, Dentist',
      );
      for (const date of ['December 15', 'February 3']) {
        expect(await tap(year, cell(year, date))).toBeUndefined();
        expect([openDay(year), year.text('.day-way-back')]).toEqual(
          date === 'February 3' ? ['2027-02-03', '2027'] : ['2026-12-15', '2026'],
        );
        await year.press('.day-way-back');
        expect([openDay(year), focused(year)]).toEqual([null, cell(year, date)]);
      }
    });

    it('lists what a mark with a number counts, and opens the day from what repeats', async () => {
      const weekly = Array.from({ length: 50 }, (_, at) => {
        const on = (add: number) => {
          const date = new Date(2026, 11, 3 + 7 * at + add);
          return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
        };
        return day('Swimming', on(0), on(1));
      });
      const more = [day('Market', '2026-12-15', '2026-12-16'), ...weekly];
      answers = (id) => (id === 'calendar.anna' ? [...YEAR, ...more] : []);
      const year = await mount(COLUMNS);
      const two = mark(year, 'Fair');
      expect([
        two.querySelector('.year-count')!.textContent,
        year.all('.year-count').length,
      ]).toEqual(['2', 1]);
      expect(await tap(year, two)).toMatch(/^Tue, Dec 15: AFair.*AMarket[^,]*$/);
      expect(focused(year)).toBe(cell(year, 'December 15'));
      expect(await tap(year, year.one('.columns-on.repeats')!)).toBeUndefined();
      expect(openDay(year)).toBe('2026-12-03');
    });

    it('goes down by days, across by months and on by pages, with one tab stop', async () => {
      const year = await mount(COLUMNS);
      const stops = () => year.all('[role="gridcell"][tabindex="0"]');
      expect(stops()).toEqual([year.one('.columns-day.today')]);
      stops()[0].focus();
      const goes = async (name: string) => {
        await key(year, name);
        return focused(year)!.getAttribute('aria-label')!.split(', ').slice(1, 3).join(' ');
      };
      expect(await goes('ArrowDown')).toBe('December 10 2026');
      expect(stops()).toEqual([cell(year, 'December 10')]);
      expect(await goes('ArrowRight')).toBe('January 10 2027');
      expect(await goes('End')).toBe('January 31 2027');
      expect(await goes('ArrowRight')).toBe('February 28 2027');
      expect(await goes('ArrowDown')).toBe('March 1 2027');
      expect(heading(year)).toBe('Dec 2026 – May 2027');
      expect(await goes('PageDown')).toBe('September 1 2027');
      expect(heading(year)).toBe('Jun – Nov 2027');
      // Past the first month in view comes the one before it, and no more.
      cell(year, 'June 12, 2027').focus();
      expect(await goes('ArrowLeft')).toBe('May 12 2027');
      expect(heading(year)).toBe('May – Oct 2027');
      await key(year, ' ');
      expect(opened()).toMatch(/^Wednesday, May 12/);
      await key(year, 'Enter');
      expect([opened(), year.card._day.dayIsOpen]).toEqual([undefined, true]);
    });

    it('stops at the ends of its track, on its arrows and its keys', async () => {
      const year = await mount(COLUMNS);
      const [back, , on] = year.all('.date-navigation button');
      const ended = () => [back, on].map((each) => each.getAttribute('aria-disabled'));
      expect(ended()).toEqual([null, null]);
      for (let at = 0; at < 2; at++) await year.press('.date-navigation button:nth-of-type(1)');
      expect([heading(year), ...ended()]).toEqual(['Dec 2025 – May 2026', 'true', null]);
      cell(year, 'December 5, 2025').focus();
      for (const name of ['ArrowLeft', 'PageUp']) await key(year, name);
      expect(focused(year)).toBe(cell(year, 'December 5, 2025'));
    });

    it('goes to Month from a month’s name, and lists there what had no room', async () => {
      const trips = ['One', 'Two', 'Three', 'Four'].map((name) =>
        day(name, '2027-02-08', '2027-02-13'),
      );
      answers = (id) => (id === 'calendar.anna' ? trips : []);
      const year = await mount({ ...COLUMNS, toolbar: { show: true, view_switcher: true } });
      const name = year.all('.columns-name .year-month-name')[14];
      expect(name.getAttribute('aria-label')).toBe('February 2027, +2 more');
      cell(year, 'February 1, 2027').focus();
      await key(year, 'ArrowUp');
      expect(focused(year)).toBe(name);
      await key(year, ' ');
      expect(dialogs[0].params.title.replace(/[\u2066-\u2069]/g, '')).toMatch(/^Feb 1/);
      const pill = year.one('.columns-pill')!;
      dialogs = [];
      pill.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
      await year.settle();
      expect(dialogs[0].params.title.replace(/[\u2066-\u2069]/g, '')).toMatch(/^Feb 8/);
      name.click();
      await year.settle();
      expect(year.card.effectiveView).toBe('month');
    });

    const resize = async (year: Mounted, width: number) => {
      widthPx = width;
      for (const observer of [...observers]) observer([{ contentRect: { width } }]);
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
    };
    const inView = (year: Mounted) =>
      year.card._year._view._columns.inView.map(({ month }: { month: number }) => month);

    it('says where ‹ and › lead, and has ⌂ go to today on a key', async () => {
      const year = await mount(COLUMNS);
      const arrows = () => {
        const [back, , on] = year.all('.date-navigation button');
        return [back, on].map((each) => each.getAttribute('aria-label'));
      };
      expect(arrows()).toEqual([
        'Previous: June 2026 – November 2026',
        'Next: June 2027 – November 2027',
      ]);
      const home = year.one('.date-navigation button:nth-of-type(2)')!;
      const press = async (detail: number) => {
        home.focus();
        home.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));
        await vi.advanceTimersByTimeAsync(300);
        await year.settle();
        return year.card.shadowRoot.activeElement;
      };
      await year.press('.date-navigation button:nth-of-type(3)');
      expect(await press(1)).toBe(home);
      await year.press('.date-navigation button:nth-of-type(3)');
      expect([await press(0), heading(year)]).toEqual([
        year.one('.columns-day.today'),
        'Dec 2026 – May 2027',
      ]);
      for (let at = 0; at < 2; at++) await year.press('.date-navigation button:nth-of-type(1)');
      expect(arrows()).toEqual([
        expect.not.stringContaining(':'),
        'Next: June 2026 – November 2026',
      ]);
      const planner = await mount();
      expect(planner.one('.date-navigation button')!.title).toBe(
        'Previous: December 2025 – November 2026',
      );
    });

    it('gives its rows the height of digits a browser enlarged', async () => {
      const style = window.getComputedStyle;
      let size = '12px';
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
        const real = style(element);
        return (element as HTMLElement).matches?.('.columns-day > b')
          ? ({ ...real, fontSize: size } as CSSStyleDeclaration)
          : real;
      });
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.classList.contains('year-columns') ? 1000 : 0;
      });
      const row = async () =>
        (await mount(COLUMNS)).one('.year-columns')!.style.getPropertyValue('--columns-row');
      expect(await row()).toBe('24px');
      size = '24px';
      expect(await row()).toBe('48px');
    });

    it('moves focus with today as another month begins', async () => {
      vi.setSystemTime(new Date(2026, 11, 31, 23, 50));
      const year = await mount(COLUMNS);
      cell(year, 'December 31, 2026').focus();
      vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
      year.card.requestUpdate();
      await year.settle();
      expect(heading(year)).toBe('Jan – Jun 2027');
      expect(focused(year)).toBe(cell(year, 'January 1, 2027'));
      expect(year.all('[role="gridcell"][tabindex="0"]')).toEqual([focused(year)]);
    });

    it.each(['today', undefined])(
      'comes back to its own months by itself, with `to: %s`',
      async (to) => {
        vi.spyOn(Element.prototype, 'animate').mockReturnValue({
          playState: 'finished',
          finished: Promise.resolve(),
          cancel: () => {},
        } as unknown as Animation);
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
          this: HTMLElement,
        ) {
          return this.classList.contains('year-columns') ? widthPx : 0;
        });
        vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(function (
          this: Element,
          to?: unknown,
        ) {
          this.scrollLeft = (to as ScrollToOptions).left!;
          this.dispatchEvent(new Event('scroll'));
        });
        const year = await mount({
          ...COLUMNS,
          idle_return: { minutes: 5, ...(to && { to }), devices: 'all' },
        });
        const track = year.one('.columns-track')!;
        const home = track.scrollLeft;
        expect(home).toBeGreaterThan(0);
        await year.press('.date-navigation button:nth-of-type(3)');
        await vi.advanceTimersByTimeAsync(300);
        expect(track.scrollLeft).toBeGreaterThan(home);
        year.card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, composed: true }));
        await vi.advanceTimersByTimeAsync(5 * 60_000);
        await year.settle();
        expect([track.scrollLeft, heading(year)]).toEqual([home, 'Dec 2026 – May 2027']);
      },
    );

    it('keeps the day that has focus in view as fewer months fit', async () => {
      const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get');
      width.mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('year-columns') ? widthPx : 0;
      });
      const year = await mount(COLUMNS);
      const april = cell(year, 'April 9, 2027');
      april.focus();
      await resize(year, 400);
      expect(inView(year)).toEqual([2, 3]);
      expect(focused(year)).toBe(april);
    });

    /** Lays the days out in rows of 20 px, of which the card shows so many pixels. */
    const inRows = (height: number) => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.classList.contains('year-columns') ? widthPx : 0;
      });
      const shows = { height };
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => shows.height);
      return shows;
    };
    const SCROLLS = { ...COLUMNS, card_height: '300px' };

    it('has the title of a long trip go along with the days, where they scroll, and no other', async () => {
      const long = {
        ...TRIP,
        summary: 'Rome',
        start: { date: '2026-12-02' },
        end: { date: '2026-12-20' },
      };
      answers = (id) => (id === 'calendar.anna' ? [TRIP, long] : []);
      const along = (year: Mounted) =>
        [...new Set(year.all('.columns-bar.along').map((each) => each.textContent!.trim()))].sort();
      inRows(300);
      const year = await mount(SCROLLS);
      expect(year.all('.columns-bar').length).toBeGreaterThan(1);
      expect(along(year)).toHaveLength(1);
      expect(along(year)[0]).toContain('Rome');
      inRows(900);
      expect(along(await mount({ ...COLUMNS, card_height: '900px' }))).toEqual([]);
    });

    const scroll = async (year: Mounted, top: number) => {
      const days = year.one('.columns-down')!;
      days.scrollTop = top;
      days.dispatchEvent(new Event('scroll'));
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
    };
    const label = (year: Mounted) => focused(year)?.getAttribute('aria-label')?.split(', ')[1];

    it('moves focus to the nearest day in sight, not the days, once a scroll has come to rest', async () => {
      inRows(300);
      const year = await mount(SCROLLS);
      const days = year.one('.columns-down')!;
      const { row } = year.card._year._view._columns._lay().sizes;
      cell(year, 'December 9, 2026').focus();
      await scroll(year, 12 * row);
      // The 13th is the first under the month's name, and lies in the fade there.
      const first = 13 + Math.ceil(32 / row);
      expect([label(year), days.scrollTop]).toEqual([`December ${first}`, 12 * row]);
      // And back up, where the last day in sight is above the fade.
      cell(year, 'December 22, 2026').focus();
      await scroll(year, 0);
      expect([label(year), days.scrollTop]).toEqual([
        `December ${Math.floor((300 - 28 - 32) / row)}`,
        0,
      ]);
      // Focus elsewhere is nobody's to move.
      const button = year.one('.date-navigation button')!;
      button.focus();
      await scroll(year, 12 * row);
      expect(focused(year)).toBe(button);
    });

    it('scrolls the months and their days each in its own, so that a swipe moves one of them', async () => {
      inRows(300);
      const year = await mount(SCROLLS);
      const [track, days] = ['.columns-track', '.columns-down'].map((each) => year.one(each)!);
      expect([days.closest('.columns-track'), year.all('.columns-stops > .rests')]).toEqual([
        track,
        year.all('.columns-stops > *'),
      ]);
      const home = track.scrollLeft;
      // At the end the days have come to, so that the page takes over from there.
      await scroll(year, 0);
      expect(track.scrollTop).toBe(0);
      await scroll(year, 200);
      expect(track.scrollTop).toBe(1);
      const asked: unknown[] = [];
      vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(function (this: Element, to) {
        asked.push([this, to]);
      });
      await year.press('.date-navigation button:nth-of-type(3)');
      expect(asked).toEqual([[track, { left: expect.any(Number), behavior: 'smooth' }]]);
      asked.length = 0;
      // Home is a month and a day of it, and both are on their way at once.
      await year.press('.date-navigation button:nth-of-type(2)');
      expect(asked).toEqual([
        [track, { left: home, behavior: 'smooth' }],
        [days, { top: expect.any(Number), behavior: 'smooth' }],
      ]);
    });

    it.each([
      ['come to it', 0, /^June 1$/],
      ['are stopped on their way', 200, /^June (?!1$)/],
    ])(
      'keeps focus on the day asked for until its month and its days both rest: they %s',
      async (_how, rests, then) => {
        inRows(300);
        const year = await mount(SCROLLS);
        const [track, days] = ['.columns-track', '.columns-down'].map((each) => year.one(each)!);
        // The last day of the last month in view: the next is in the month after it, and up at its start.
        cell(year, 'May 31, 2027').focus();
        await scroll(year, 400);
        expect(label(year)).toBe('May 31');
        const asked = new Map<Element, ScrollToOptions>();
        vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(function (this: Element, to) {
          asked.set(this, to as ScrollToOptions);
        });
        /** A scroller is somewhere by so many milliseconds later. */
        const at = async (
          element: Element,
          key: 'scrollLeft' | 'scrollTop',
          px: number,
          ms = 60,
        ) => {
          element[key] = px;
          element.dispatchEvent(new Event('scroll'));
          await vi.advanceTimersByTimeAsync(ms);
          await year.card.updateComplete;
        };
        await key(year, 'ArrowDown');
        expect(label(year)).toBe('June 1');
        const { left } = asked.get(track)!;
        const { top } = asked.get(days)!;
        expect(top).toBe(0);
        // The month is there first, and longer than anything takes to rest its days are still on the way.
        await at(track, 'scrollLeft', left!);
        for (const px of [320, 240, 160, 80, 40]) await at(days, 'scrollTop', px, 150);
        expect(label(year)).toBe('June 1');
        await at(days, 'scrollTop', rests, 600);
        await year.settle();
        expect(label(year)).toMatch(then);
        // A reader's own scroll afterward has it go along.
        await at(days, 'scrollTop', 300, 600);
        await year.settle();
        expect(label(year)).toMatch(/^June (?!1$)/);
      },
    );

    it('draws the months once a scroll has come to rest, or as one comes that isn’t drawn', async () => {
      inRows(900);
      const year = await mount(COLUMNS);
      const track = year.one('.columns-track')!;
      const { month } = year.card._year._view._columns._lay();
      const days = (at: number) =>
        year.all('.columns-month')[at].querySelectorAll('.columns-day').length;
      // From December, the 13th month of the track, six are in view and twelve drawn on each side.
      expect([days(0), days(12), days(29), days(30)]).toEqual([31, 31, 31, 0]);
      const changed: MutationRecord[] = [];
      const watch = new MutationObserver((records) => changed.push(...records));
      watch.observe(track, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
      });
      const roll = async (months: number) => {
        track.scrollLeft = (12 + months) * month;
        track.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(50);
        await year.card.updateComplete;
        changed.push(...watch.takeRecords());
      };
      // Focus waits as well: moved on the way, it had WebKit go a month too far.
      cell(year, 'December 24, 2026').focus();
      const held = focused(year);
      changed.push(...watch.takeRecords());
      changed.length = 0;
      for (const months of [1, 2, 5, 12]) await roll(months);
      expect([heading(year), changed, focused(year)]).toEqual(['Dec 2027 – May 2028', [], held]);
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect([days(30), days(41), days(42)]).toEqual([30, 31, 0]);
      expect(label(year)).toBe('December 1');
      // Further than what is drawn, it doesn't wait.
      await roll(26);
      expect([heading(year), days(42)]).toEqual(['Feb – Jul 2029', 30]);
      watch.disconnect();
    });

    it('draws the card once a scroll over months that are drawn has come to rest, and names them meanwhile', async () => {
      inRows(900);
      const year = await mount(COLUMNS);
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
      const track = year.one('.columns-track')!;
      const { month } = year.card._year._view._columns._lay();
      const watched = watchDraws(year.card);
      const says = () => year.one('.toolbar-range-text')!.textContent!.trim();
      const before = says();
      const askedFor = forYear().length;
      answers = null;
      const named: string[] = [];
      for (const months of [1, 2, 5, 7, 12]) {
        track.scrollLeft = (12 + months) * month;
        track.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(50);
        named.push(heading(year));
      }
      expect(named).toEqual([
        'Jan – Jun 2027',
        'Feb – Jul 2027',
        'May – Oct 2027',
        'Jul – Dec 2027',
        'Dec 2027 – May 2028',
      ]);
      // The years come near are asked for all the same, and what they answer waits as well.
      const coming = forYear().slice(askedFor);
      expect(coming.length).toBeGreaterThan(0);
      for (const each of coming) each.answer([TRIP]);
      await vi.advanceTimersByTimeAsync(50);
      expect([watched.draws(), says()]).toEqual([0, before]);
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect(watched.draws()).toBeGreaterThan(0);
      expect(watched.heard()).toEqual(['December 2027 – May 2028: said']);
      expect(heading(year)).toBe('Dec 2027 – May 2028');
    });

    it('draws a year out of view once, with the last of its calendars', async () => {
      inRows(900);
      const all = answers!;
      answers = (id, from) => (from === '2025-12-01' ? null : all(id, from));
      const year = await mount(COLUMNS);
      await vi.advanceTimersByTimeAsync(500);
      const waiting = forYear().filter(({ from }) => from === '2025-12-01');
      expect(waiting).toHaveLength(2);
      const watched = watchDraws(year.card);
      const answer = async ({ answer: say }: Asked) => {
        say([TRIP]);
        await year.settle();
        return watched.draws();
      };
      expect(await answer(waiting[0])).toBe(0);
      expect(await answer(waiting[1])).toBeGreaterThan(0);
    });

    it('puts nothing over the months, and takes nothing away, until a scroll has come to rest', async () => {
      inRows(900);
      const year = await mount(COLUMNS);
      const track = year.one('.columns-track')!;
      const { month } = year.card._year._view._columns._lay();
      const to = async (at: number) => {
        track.scrollLeft = at * month;
        track.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(50);
        await year.card.updateComplete;
        const first = year.one('.columns-says') !== null;
        await vi.advanceTimersByTimeAsync(400);
        await year.settle();
        return [heading(year), first, year.one('.columns-says') !== null];
      };
      // Laid out anew on the way, the months went on to the next stop in WebKit.
      expect(await to(24)).toEqual(['Dec 2027 – May 2028', false, true]);
      expect(await to(12)).toEqual(['Dec 2026 – May 2027', true, false]);
    });

    it('names a day with focus by its to-dos as they are, in a year just scrolled away', async () => {
      inRows(900);
      const year = await mount(COLUMNS);
      const { _view: view } = year.card._year;
      const says = vi.spyOn(view._host, 'todosSay').mockReturnValue('Bread');
      year.card.requestUpdate();
      await vi.advanceTimersByTimeAsync(500);
      await year.settle();
      const cell15 = cell(year, 'December 15');
      cell15.focus();
      const draw = async () => {
        year.card.requestUpdate();
        await year.card.updateComplete;
        return cell15.getAttribute('aria-label');
      };
      const before = 'Tuesday, December 15, 2026, 2 events, Anna: Fair, Dentist';
      const track = year.one('.columns-track')!;
      track.scrollLeft = 5 * view._columns._lay().month;
      track.dispatchEvent(new Event('scroll'));
      expect([await draw(), heading(year)]).toEqual([before, 'May – Oct 2026']);
      says.mockReturnValue('Milk');
      // Its year is out of view and counted no longer: nothing of it is on its way.
      expect(await draw()).toBe('Tuesday, December 15, 2026, Anna: Fair');
      expect(focused(year)).toBe(cell15);
      // That once, and not as focus goes elsewhere: the scroll goes on.
      const drawn = vi.spyOn(view._columns, '_drawMonths');
      await draw();
      year.one('.date-navigation button')!.focus();
      await draw();
      expect(drawn).not.toHaveBeenCalled();
    });

    it('draws the months further out once the first picture stands and nobody scrolls', async () => {
      inRows(900);
      const year = await mount(COLUMNS);
      const columns = year.card._year._view._columns;
      const track = year.one('.columns-track')!;
      const { month } = columns._lay();
      const drawn = () =>
        year
          .all('.columns-month')
          .flatMap((each, at) => (each.querySelector('.columns-day') ? [at] : []));
      const ends = () => [Math.min(...drawn()), Math.max(...drawn())];
      expect(ends()).toEqual([0, 29]);
      // Opened again, as after another layout.
      columns.leave();
      year.card.requestUpdate();
      await year.card.updateComplete;
      expect(ends()).toEqual([8, 21]);
      // Somebody scrolls before they are drawn: they wait for its end.
      for (const left of [12.2, 12.6, 13, 13.4, 14]) {
        track.scrollLeft = left * month;
        track.dispatchEvent(new Event('scroll'));
        await vi.advanceTimersByTimeAsync(150);
        await year.card.updateComplete;
        expect(ends()).toEqual([8, 21]);
      }
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect(ends()).toEqual([2, 31]);
    });

    it('waits with them while the year is on its way in, whose motion a draw would hold up', async () => {
      inRows(900);
      const year = await mount(COLUMNS);
      const columns = year.card._year._view._columns;
      const filled = () => columns._track.isFilled;
      const arriving = { playState: 'running', cancel: () => {} };
      year.card._swipe._swipeMotion = arriving;
      columns.leave();
      year.card.requestUpdate();
      await vi.advanceTimersByTimeAsync(900);
      await year.settle();
      expect(filled()).toBe(false);
      arriving.playState = 'finished';
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect(filled()).toBe(true);
    });

    it('does so after a new month began under a day that had focus', async () => {
      inRows(300);
      vi.setSystemTime(new Date(2026, 11, 31, 23, 50));
      const year = await mount(SCROLLS);
      cell(year, 'January 31, 2027').focus();
      vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
      year.card.requestUpdate();
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect(heading(year)).toBe('Jan – Jun 2027');
      const [first, last] = year.card._year._view._columns.sight;
      expect([first, label(year)]).toEqual([1, `January ${last}`]);
    });

    it('does so for a day or a month’s name that what opened from it gives focus back to', async () => {
      const year = await mount({ ...COLUMNS, toolbar: { show: true, view_switcher: true } });
      const february = cell(year, 'February 12, 2027');
      const name = year.all('.year-month-name')[14];
      february.focus();
      february.blur();
      for (let at = 0; at < 3; at++) await year.press('.date-navigation button:nth-of-type(3)');
      expect([heading(year), february.isConnected]).toEqual(['Jun – Nov 2028', true]);
      for (const [from, to] of [
        [february, 'Thursday, June 1, 2028'],
        [name, 'June 2028'],
      ] as const) {
        from.focus();
        await vi.advanceTimersByTimeAsync(300);
        await year.settle();
        expect(focused(year)?.getAttribute('aria-label')).toContain(to);
        expect(heading(year)).toBe('Jun – Nov 2028');
      }
    });

    it('takes a day where a month’s name is no button, as where Month isn’t offered', async () => {
      const [anna, ben] = PROFILES;
      const calendars = [{ entity: 'calendar.ben', day_tint: true }];
      answers = () => [day('Fair '.repeat(20), '2026-12-13', '2026-12-14')];
      const year = await mount({
        ...COLUMNS,
        views: ['agenda', 'year'],
        profiles: [anna, { ...ben, calendars }],
      });
      year.one('.year-month-name')!.focus();
      year.card._year._view._columns._track.turn(1);
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect(focused(year)?.getAttribute('aria-label')).toContain('June 1, 2027');
    });

    it('leaves the days where they are as only the height changes under a month’s name', async () => {
      const shows = inRows(300);
      const year = await mount({ ...SCROLLS, toolbar: { show: true, view_switcher: true } });
      const days = year.one('.columns-down')!;
      await scroll(year, 205);
      year.one('.columns-month.current .year-month-name')!.focus();
      shows.height = 260;
      year.card._year.yearResized();
      await year.settle();
      expect(days.scrollTop).toBe(205);
      // A day that has focus is kept in sight instead.
      cell(year, 'December 12, 2026').focus();
      shows.height = 150;
      year.card._year.yearResized();
      await year.settle();
      expect(label(year)).toBe('December 12');
    });

    it('counts an event once, however many pieces of it have no room', async () => {
      const [anna, ben] = PROFILES;
      const calendars = [{ entity: 'calendar.ben', days_of_week: 'weekdays' }];
      const all = (summary: string) => ({
        ...day(summary, '2026-12-01', '2027-01-01'),
        uid: summary,
      });
      answers = (id) =>
        id === 'calendar.anna' ? [all('A Long'), all('B Other')] : [all('Course')];
      const year = await mount({
        profiles: [anna, { ...ben, calendars }],
        year: { mode: 'month_columns', max_rows: 2 },
      });
      const pill = year.one('.columns-month.current .columns-pill')!;
      expect(pill.textContent!.trim()).toBe('+2');
      const name = year.one('.columns-month.current .year-month-name')!;
      expect(name.getAttribute('aria-label')).toMatch(/\+2 more$/);
      // The list comes back to the day that was pressed, not to the first of those it covers.
      const under = cell(year, 'December 21, 2026');
      const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
      box.mockImplementation(function (this: HTMLElement) {
        return new DOMRect(0, this === under ? 0 : 500, 150, 20);
      });
      pill.dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true, detail: 1, clientY: 5 }),
      );
      box.mockRestore();
      await year.settle();
      const holder = document.createElement('div');
      render(dialogs[0].params.source.rows(), holder);
      expect(holder.textContent!.match(/B Other|Course/g)).toHaveLength(2);
      expect(focused(year)).toBe(under);
    });

    it('has room for "+1" beside a month’s name, and gives focus back to the name', async () => {
      const [anna, ben] = PROFILES;
      const calendars = [{ entity: 'calendar.ben', day_tint: true }];
      const on = [day('Fair '.repeat(20), '2026-12-13', '2026-12-14')];
      answers = () => on;
      const at = (months: number) =>
        mount({
          profiles: [anna, { ...ben, calendars }],
          year: { mode: 'month_columns', month_columns: { months } },
        });
      const head = (year: Mounted) => year.text('.columns-month.current .columns-name');
      expect(head(await at(4))).toBe('December 2026+1');
      const year = await at(8);
      expect(head(year)).toBe('Dec 2026+1');
      await tapOn(year, '.columns-month.current .year-unnamed');
      expect(focused(year)).toBe(year.one('.columns-month.current .year-month-name'));
    });

    it('reads no width from the page as it draws: that lays out the view that leaves', async () => {
      const year = await mount({ year: { mode: 'month_columns' } });
      const { card } = year;
      const { render } = card;
      let isDrawing = false;
      card.render = function () {
        isDrawing = true;
        const drawn = render.call(this);
        isDrawing = false;
        return drawn;
      };
      let reads = 0;
      Object.defineProperty(card, 'offsetWidth', {
        get: () => {
          if (isDrawing) reads += 1;
          return widthPx;
        },
      });
      card.requestUpdate();
      await year.settle();
      expect(reads).toBe(0);
    });

    it('measures its words off the page, where the browser can', async () => {
      const asked = vi.spyOn(document, 'createElement');
      const pen = { font: '', measureText: () => ({ width: 21 }) };
      vi.stubGlobal(
        'OffscreenCanvas',
        class {
          getContext = () => pen;
        },
      );
      vi.resetModules();
      const { widthsIn } = await import('../src/year/measure');
      expect([widthsIn('serif', 12, 700)('May'), pen.font]).toEqual([21, '700 12px serif']);
      expect(asked).not.toHaveBeenCalledWith('canvas');
      vi.unstubAllGlobals();
    });

    it('says in the menu how many months would fit now, whatever the year is drawn as', async () => {
      const year = await mount({ year: { mode: 'month_columns', modes: EVERY } });
      const label = () =>
        year.card._modes
          .modeMenu()
          .rows.find(({ mode }: { mode: string }) => mode === 'month_columns').label;
      expect(label()).toBe('6 Months');
      year.card._modes.modeMenu().onPick('dates');
      await year.settle();
      await resize(year, 400);
      expect(label()).toBe('2 Months');
      await resize(year, 1000);
      expect(label()).toBe('6 Months');
      // At twice the text fewer fit, before they were ever drawn.
      const style = window.getComputedStyle;
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
        const real = style(element);
        return (element as HTMLElement).matches?.('.year-planner, .year-size')
          ? ({ ...real, fontSize: '28px', fontFamily: 'sans-serif' } as CSSStyleDeclaration)
          : real;
      });
      const large = await mount();
      expect(
        large.card._modes
          .modeMenu()
          .rows.find(({ mode }: { mode: string }) => mode === 'month_columns').label,
      ).toBe('3 Months');
      answers = () => [];
      const empty = await mount({ year: { mode: 'dates' } });
      expect(empty.one('.year-list')).toBeNull();
      expect(
        empty.card._modes
          .modeMenu()
          .rows.find(({ mode }: { mode: string }) => mode === 'month_columns').label,
      ).toBe('3 Months');
    });

    it('has as many months as the menu’s number asks for, on this device', async () => {
      const year = await mount({ ...COLUMNS, toolbar: { show: true, view_switcher: true } });
      const menu = () => year.card._modes.modeMenu();
      expect(menu()).toMatchObject({
        label: '6 Months',
        count: { value: 6, auto: { on: true }, more: { possible: true } },
      });
      menu().onStep(1);
      await year.settle();
      expect([menu().label, heading(year)]).toEqual(['7 Months', 'Dec 2026 – Jun 2027']);
      menu().onStep(-5);
      await year.settle();
      expect([menu().label, heading(year)]).toEqual(['2 Months', 'Dec 2026 – Jan 2027']);
      menu().onStep(8);
      await year.settle();
      expect(menu().count).toMatchObject({ value: 10, more: { possible: false } });
      menu().onAuto();
      await year.settle();
      expect(menu().count).toMatchObject({ value: 6, auto: { on: true } });
    });

    it('counts a year turned to on its own, and lets the others keep theirs', async () => {
      const year = await mount({ ...COLUMNS, toolbar: { show: true } });
      answers = null;
      for (let at = 0; at < 2; at++) await year.press('.date-navigation button:nth-of-type(3)');
      await year.settle();
      expect(cell(year, 'February 3, 2028').getAttribute('aria-label')).toBe(
        'Thursday, February 3, 2028, Loading calendar events',
      );
      await year.press('.date-navigation button:nth-of-type(1)');
      await vi.advanceTimersByTimeAsync(200);
      await year.settle();
      expect(cell(year, 'August 3, 2027').getAttribute('aria-label')).toContain('No events');
    });
  });
});

describe('a day closed over Dates', () => {
  it('has what the arrows lead to drawn once the list has come in', async () => {
    const year = await mount({ year: { mode: 'dates' } });
    const { card } = year;
    card._day.openDay(new Date(2026, 11, 24));
    await year.settle();
    card._day.leaveDay();
    const comeIn = holdView(card);
    await year.settle();
    const area = year.one('.content-container')!;
    const rows = () => year.all('.year-item').map(({ textContent }) => textContent);
    const was = [rows(), area.scrollTop];
    expect(rows().length).toBeGreaterThan(0);
    const { draws } = watchDraws(card);
    // As its place is put back, the list hears a scroll that came to rest.
    card._year._view._dates._steps._left();
    await vi.advanceTimersByTimeAsync(400);
    expect(draws()).toBe(0);
    comeIn();
    await vi.advanceTimersByTimeAsync(400);
    await year.settle();
    expect([draws(), [rows(), area.scrollTop]]).toEqual([1, was]);
  });

  it('has nothing of that drawn in the layout picked meanwhile', async () => {
    const year = await mount({ year: { mode: 'dates' }, views: ['month', 'year'] });
    const { card } = year;
    card._day.openDay(new Date(2026, 11, 24));
    await year.settle();
    card._day.leaveDay();
    const comeIn = holdView(card);
    await year.settle();
    card._year._view._dates._steps._left();
    card._switcher.chooseLayout('month');
    await vi.advanceTimersByTimeAsync(400);
    await year.settle();
    expect(year.one('.year')).toBeNull();
    const { draws } = watchDraws(card);
    comeIn();
    await vi.advanceTimersByTimeAsync(400);
    await year.settle();
    expect(draws()).toBe(0);
  });
});

describe('a year as months side by side', () => {
  const COLUMNS = { year: { mode: 'month_columns' } };
  const inView = (year: Mounted) =>
    year
      .all('.columns-month')
      .filter((each) => each.querySelector('.columns-day'))
      .map((each) => nameOf(each));
  const nameOf = (month: HTMLElement) =>
    month.querySelector('.columns-name')!.getAttribute('aria-label');

  it('draws as many as fit, on a narrow card too, and names them', async () => {
    const year = await mount(COLUMNS);
    expect(heading(year)).toBe('Dec 2026 – May 2027');
    expect(year.all('.columns-month')).toHaveLength(48);
    expect(nameOf(year.one('.columns-month.current')!)).toBe('December 2026');
    expect(year.one('.columns-day.today')!.textContent!.trim()).toMatch(/^9/);
    expect(year.all('.columns-bar').length).toBe(2);
    widthPx = 390;
    const phone = await mount(COLUMNS);
    expect([phone.one('.year-list'), phone.card.effectiveView]).toEqual([null, 'year']);
    expect(heading(phone)).toMatch(/^Dec.*Jan/);
  });

  it('reads as a table with a column for each month and a row for each date', async () => {
    const year = await mount(COLUMNS);
    const grid = year.one('[role="grid"]')!;
    expect(['aria-rowcount', 'aria-colcount'].map((each) => grid.getAttribute(each))).toEqual([
      '32',
      '48',
    ]);
    const table = () =>
      [...grid.querySelectorAll(':scope > [role="row"]')].map((row) =>
        row
          .getAttribute('aria-owns')!
          .split(' ')
          .map((id) => year.one(`[id="${id}"]`)!),
      );
    const [names, ...dates] = table();
    expect([names.length, dates.length]).toEqual([14, 31]);
    for (const [at, row] of dates.entries()) {
      expect(row.map((each) => each.ariaColIndex ?? each.getAttribute('aria-colindex'))).toEqual(
        names.map((each) => each.getAttribute('aria-colindex')),
      );
      for (const [column, cell] of row.entries()) {
        const [, month, , on] =
          cell.getAttribute('aria-label')?.match(/, (\w+) ((\d+), \d+)/) ?? [];
        // February has no 30th: an empty cell, which keeps March's under March.
        if (month === undefined) {
          expect(cell.className).toBe('columns-none');
          continue;
        }
        expect(Number(on)).toBe(at + 1);
        expect(names[column].getAttribute('aria-label')).toContain(month);
      }
    }
    const february = names.findIndex((each) => each.getAttribute('aria-label') === 'February 2027');
    expect(dates.slice(27).map((row) => row[february].className)).toEqual([
      'columns-day weekend',
      ...Array(3).fill('columns-none'),
    ]);
    expect(names[february].getAttribute('aria-colindex')).toBe('15');
    // A month without cells has no column, and isn't there for a reader.
    const far = year.all('.columns-name')[40];
    expect([far.getAttribute('role'), far.getAttribute('aria-hidden')]).toEqual([null, 'true']);
    // Months come and go with the page, and their cells with them.
    await year.press('.date-navigation button:nth-of-type(3)');
    await vi.advanceTimersByTimeAsync(300);
    await year.settle();
    const owned = table().flat();
    expect(owned).not.toContain(null);
    expect(owned.length).toBe(
      year.all('.columns-name[role]').length + year.all('[role="gridcell"]').length,
    );
  });

  it('says its language, and fades no word of what is over', async () => {
    for (const mode of ['planner', 'dates', 'month_columns']) {
      const year = await mount({ language: 'de', year: { mode } });
      expect(year.one('.year')!.lang, mode).toBe('de');
    }
    // What a rule fades of a day that is over: faces, icons, dots and shades, and no word.
    const rules = [
      ...yearStyles.cssText.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g),
    ];
    const faded = rules
      .filter(([, on, does]) => on.includes('.over') && /(?<!-)opacity: 0/.test(does))
      .flatMap(([, on]) => on.split(',').map((each) => each.trim()))
      .filter((each) => !each.includes('::before'));
    const wordless =
      /(year-faces|ccp-avatar|columns-aside|> i|year-icons\.over|columns-shade\.over|year-wash\.over)$/;
    expect(faded.length).toBeGreaterThan(0);
    expect(faded.filter((each) => !wordless.test(each))).toEqual([]);
  });

  it('draws nothing on the area a finger hits, which reaches further on one side than another', () => {
    const rules = [
      ...yearStyles.cssText.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g),
    ].map(([, on, does]) => ({ on: on.trim(), does }));
    const reaches = rules
      .filter(({ does }) => /--year-press-|--columns-before/.test(does))
      .map(({ on }) => on.split(',')[0].trim())
      .filter((on) => on.endsWith('::before'));
    expect(reaches).toEqual(['.year-mark.opens::before', '.columns-on.opens::before']);
    for (const each of reaches) {
      const mark = each.replace('::before', '');
      const drawn = rules.filter(
        ({ on, does }) => on.startsWith(mark) && does.includes('background'),
      );
      expect(drawn.map(({ on }) => on)).toEqual([`${mark}:hover::after`]);
    }
  });

  it('turns by the months in view, asks for the next year as it comes near, and goes home', async () => {
    const year = await mount(COLUMNS);
    // Six months in view: those before them are another year's, those after them still this one's.
    const HERE = ['2026-12-01', '2026-12-01', '2025-12-01', '2025-12-01'];
    expect(forYear().map(({ from }) => from)).toEqual(HERE);
    await year.press('.date-navigation button:nth-of-type(3)');
    expect(heading(year)).toBe('Jun – Nov 2027');
    expect(inView(year)).toContain('November 2027');
    await year.settle();
    expect(
      forYear()
        .map(({ from }) => from)
        .slice(4),
    ).toEqual(['2027-12-01', '2027-12-01']);
    await year.press('.date-navigation button:nth-of-type(2)');
    expect(heading(year)).toBe('Dec 2026 – May 2027');
    await year.press('.date-navigation button:nth-of-type(1)');
    expect(heading(year)).toBe('Jun – Nov 2026');
    // That year is here since home, and the months go back no further than its first.
    expect(forYear()).toHaveLength(6);
  });

  it('holds the months its author asks for, a whole year from where years begin', async () => {
    const some = { mode: 'month_columns', month_columns: { months: 3 } };
    expect(heading(await mount({ year: some }))).toBe('Dec 2026 – Feb 2027');
    widthPx = 1900;
    const all = { mode: 'month_columns', start_month: 'january', month_columns: { months: 12 } };
    const year = await mount({ year: all });
    expect(heading(year)).toBe('2026');
    expect(year.all('.columns-stops > .rests')).toHaveLength(4);
  });

  it('goes on from the year and the day another form was at', async () => {
    const year = await mount({ year: { modes: ['planner', 'month_columns', 'dates'] } });
    await year.press('.date-navigation button:nth-of-type(3)');
    expect(heading(year)).toBe('Dec 2027 – Nov 2028');
    await year.press('button.mode-button');
    const row = (name: string) =>
      year.all('[role="menuitemradio"]').find((each) => each.textContent!.includes(name))!;
    row('6 Months').click();
    await year.settle();
    expect(heading(year)).toBe('Dec 2027 – May 2028');
    await year.press('button.mode-button');
    row('Planner').click();
    await year.settle();
    expect(heading(year)).toBe('Dec 2027 – Nov 2028');
  });

  it.each(['Planner', 'Dates'])('comes back home after Today in %s', async (other) => {
    const year = await mount({ year: { mode: 'month_columns', modes: EVERY } });
    const pick = async (name: string) => {
      await year.press('button.mode-button');
      const rows = year.all('[role="menuitemradio"]');
      rows.find((each) => each.textContent!.includes(name))!.click();
      await year.settle();
    };
    for (let at = 0; at < 2; at++) await year.press('.date-navigation button:nth-of-type(3)');
    expect(heading(year)).toBe('Dec 2027 – May 2028');
    await pick(other);
    await year.press('.date-navigation button:nth-of-type(2)');
    await pick('6 Months');
    expect(heading(year)).toBe('Dec 2026 – May 2027');
    expect(year.one('.columns-day.today')).not.toBeNull();
  });

  it('keeps the plans of the years on its track’s page, and no others', async () => {
    const year = await mount(COLUMNS);
    const plans = year.card._year._view._plans;
    for (const day of ['2010-01-05', '2030-01-05', '2050-01-05', '2070-01-05']) {
      year.card._year.showYearOf(new Date(`${day}T12:00:00`));
      await vi.advanceTimersByTimeAsync(300);
      await year.settle();
      expect(plans.size, day).toBeLessThanOrEqual(3);
    }
    await year.press('.date-navigation button:nth-of-type(2)');
    expect(heading(year)).toBe('Dec 2026 – May 2027');
  });

  it('draws the events of the months it scrolls away from until they are gone', async () => {
    answers = () => [
      TRIP,
      { summary: 'Fair', start: { date: '2027-08-03' }, end: { date: '2027-08-04' } },
    ];
    const year = await mount(COLUMNS);
    vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(() => {});
    for (let at = 0; at < 2; at++) {
      year.one('.date-navigation button:nth-of-type(3)')!.click();
      await vi.advanceTimersByTimeAsync(10);
      await year.card.updateComplete;
    }
    const august = () => year.all('.columns-month')[20];
    expect(nameOf(august())).toBe('August 2027');
    expect(heading(year)).toBe('Dec 2027 – May 2028');
    expect(august().querySelectorAll('.columns-on').length).toBeGreaterThan(0);
  });

  it('brings the new day into view as another month begins', async () => {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 50));
    const year = await mount(COLUMNS);
    const show = vi.spyOn(year.card._year._view._columns._track, 'place');
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
    year.card.requestUpdate();
    await year.settle();
    expect(heading(year)).toBe('Jan – Jun 2027');
    expect(year.card._year._view._columns._reveal?.getDate() ?? 1).toBe(1);
    show.mockRestore();
  });

  it('says that nothing is there, and which year is on its way', async () => {
    answers = () => [];
    expect((await mount(COLUMNS)).text('.columns-says')).toBe(
      'No all-day or multi-day events from these calendars',
    );
    answers = null;
    const year = await mount({ ...COLUMNS, toolbar: { show: false } });
    expect(year.text('.columns-says')).toBe(
      'December 2026 – May 2027 · Loading calendar events...',
    );
    expect(year.one('[role="grid"]')!.getAttribute('aria-busy')).toBe('true');
    // What stands there is the status, so nothing else says it.
    expect(year.text('.year > [role="status"]')).toBe('');
  });

  it('leaves a finger to its track, which a swipe turns by a month', async () => {
    const year = await mount(COLUMNS);
    expect(year.one('ha-card')!.classList.contains('swipe-paging')).toBe(false);
    const planner = await mount();
    expect(planner.one('ha-card')!.classList.contains('swipe-paging')).toBe(true);
  });
});
