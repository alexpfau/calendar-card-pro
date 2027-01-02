/**
 * Agenda's List as it fills a height it is given and scrolls on through the days (`scroll`), on the card
 * itself: which cards do, who draws the list where Column List may, how ‹ and › go through a day taller than
 * the card, what a day keeps of what it says on a page, and the way back on a card without a toolbar.
 *
 * What it has in common with a Summary that scrolls on is `summary-run-card.test.ts`'s.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordArrivals, swipeAcross } from './helpers/arrivals';
import { watchDraws } from './helpers/draws';
import { pickHeadingDay } from './helpers/heading-date-picker';
import { holdView } from './helpers/relay-held';
import { layOut, resetSize, resized, size, topOf } from './helpers/summary-run-layout';
import { TIMING } from '../src/config/constants';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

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
  setConfig(config: unknown): void;
  hass: unknown;
  layout?: string;
  overlayFrame?: object;
  readonly updateComplete: Promise<boolean>;
  requestUpdate(): void;
  refreshEvents(): Promise<void>;
  readonly _day: { openDay(day: Date): void; leaveDay(): void };
  readonly _calendarFilter: {
    setAllCalendars(shown: boolean): void;
    readonly hiddenCalendars: ReadonlySet<string>;
    showCalendars(ids: string[], shown: boolean): void;
  };
  readonly _pages: { pageRequested: string | null; goToPage(page: string | null): void };
  toggleExpanded(): void;
  _scrollsToStart: boolean;
}

/** Wednesday, June 17, 2026. */
const NOW = new Date(2026, 5, 17, 6, 0);
const SETTLED = 220;

const pad = (part: number) => String(part).padStart(2, '0');
const keyOf = (day: Date) =>
  `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

/** How many events a day has, an hour each from 8:00 on. */
let many: (date: string) => number = () => 1;
let asked: string[] = [];
/** What lasts all day, by its first day and the one after its last. */
let trips: Array<[string, string]> = [];
/** What else a calendar has, by the days it is asked for. */
let more: (from: string, to: string) => object[] = () => [];
/** Whether a calendar fails for the days from one on. */
let fails: (id: string, from: string) => boolean = () => false;
/** What the answers wait for. */
let held: Promise<void> | null = null;
/** The same for the days past the page alone. */
let late: Promise<void> | null = null;
let restore = () => {};

const hass = () => ({
  states: Object.fromEntries(
    ['calendar.anna', 'calendar.ben'].map((id) => [
      id,
      { entity_id: id, state: 'off', attributes: { supported_features: 7 } },
    ]),
  ),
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
    const query = new URLSearchParams(path.split('?')[1]);
    const [day, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    asked.push(keyOf(day));
    if (held) await held;
    if (late && keyOf(day) > '2026-06-19') await late;
    // Somebody with a lane and nothing in it.
    if (size.heads > 0 && path.includes('calendar.ben')) return [];
    if (fails(path.match(/calendar\.\w+/)![0], keyOf(day))) throw new Error('no answer');
    const events: unknown[] = trips
      .filter(([first, end]) => end > keyOf(day) && first < keyOf(to))
      .map(([first, end]) => ({
        summary: 'Trip',
        uid: first,
        location: 'Cabin',
        start: { date: first },
        end: { date: end },
      }));
    events.push(...more(keyOf(day), keyOf(to)));
    for (; day < to; day.setDate(day.getDate() + 1)) {
      for (let at = 0; at < many(keyOf(day)); at += 1) {
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8 + at);
        events.push({
          summary: `${keyOf(day)} ${at + 1}`,
          uid: `${keyOf(day)} ${at}`,
          start: { dateTime: start.toISOString() },
          end: { dateTime: new Date(+start + 3_600_000).toISOString() },
        });
      }
    }
    return events;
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

/** Waits for a slide under way to be over, however long a busy machine takes for it. */
async function landed(card: Card): Promise<void> {
  await settle(card, 20);
  while (root(card).querySelector('.days-part[style*="will-change"]')) await settle(card, 20);
  await settle(card, SETTLED);
}

type More = Record<string, unknown> & { agenda?: object };

/** A List of rows 50 px high, in an area of 400 px, whose events are drawn. */
async function mount(own: More = {}, before: (card: Card) => void = () => {}): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro-dev',
    config_version: 8,
    profiles: [{ calendars: ['calendar.anna'] }],
    view: 'agenda',
    days_to_show: 4,
    card_height: '500px',
    toolbar: { show: true, view_switcher: false },
    ...own,
    agenda: { mode: 'list', ...own.agenda },
  });
  card.hass = hass();
  before(card);
  document.body.append(card);
  await settle(card, 5);
  return card;
}

const root = (card: Card) => card.shadowRoot!;
const haCard = (card: Card) => root(card).querySelector<HTMLElement>('ha-card')!;
const area = (card: Card) => root(card).querySelector<HTMLElement>('.content-container')!;
const runs = (card: Card) => haCard(card).matches('.days-run-on');
const parts = (card: Card) => [...area(card).querySelectorAll<HTMLElement>('.days-part')];
const back = (card: Card) => root(card).querySelector<HTMLElement>('.days-run-back button');

/** A List with a lane for Anna and one for Ben. */
const LANES = {
  agenda: { list: { lanes: true } },
  profiles: ['Anna', 'Ben'].map((name) => ({
    name,
    calendars: [`calendar.${name.toLowerCase()}`],
  })),
};

/** Somebody's finger or pointer comes to the card. */
async function come(card: Card): Promise<void> {
  haCard(card).dispatchEvent(new Event('pointerenter'));
  await settle(card, 60);
}

/** The days in view, each with how far under the area's top it stands. */
function inView(card: Card): Record<string, number> {
  const { scrollTop } = area(card);
  const heightOf = (part: Element) =>
    size.row + size.line > 0 ? part.getBoundingClientRect().height : size.day;
  return Object.fromEntries(
    parts(card)
      .map((part) => [part, Math.round(topOf(part) - scrollTop)] as const)
      .filter(([part, top]) => top + heightOf(part) > 1 && top < size.area - size.under - 1)
      .map(([part, top]) => [part.dataset.day!, top]),
  );
}

const lastOf = (days: string[]) => days[days.length - 1];

async function scroll(card: Card, by: number): Promise<void> {
  const box = area(card);
  const steps = Math.ceil(Math.abs(by) / 200);
  for (let step = 0; step < steps; step += 1) {
    box.dispatchEvent(new Event('wheel'));
    box.scrollTop += by / steps;
    box.dispatchEvent(new Event('scroll'));
    await settle(card);
  }
  await landed(card);
}

/** Presses ‹ (0), Today (1) or › (2). */
async function turn(card: Card, segment: 0 | 1 | 2): Promise<void> {
  root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[segment].click();
  await settle(card, SETTLED);
}

/** Gives the window another width, which a phone is told by. */
function widen(px: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: px });
  window.dispatchEvent(new Event('resize'));
}
const WINDOW = window.innerWidth;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  resetSize();
  size.row = 50;
  localStorage.clear();
  EventUtils.clearPageStore();
  many = () => 1;
  asked = [];
  trips = [];
  more = () => [];
  fails = () => false;
  held = late = null;
  restore = layOut();
});

afterEach(() => {
  document.body.replaceChildren();
  widen(WINDOW);
  localStorage.clear();
  restore();
  vi.useRealTimers();
});

describe('a List in a height it is given', () => {
  it('fills it with days, whatever `days_to_show` says, and goes on either way', async () => {
    const card = await mount();
    expect(runs(card)).toBe(true);
    expect(Object.entries(inView(card)).slice(0, 2)).toEqual([
      ['2026-06-17', 0],
      ['2026-06-18', 58],
    ]);
    expect(Object.keys(inView(card))).toHaveLength(7);
    await come(card);
    await scroll(card, -200);
    expect(Object.keys(inView(card))[0] < '2026-06-17').toBe(true);
  });

  it('asks for nothing but its page before somebody comes, where that fills it', async () => {
    const card = await mount({ days_to_show: 14 });
    await settle(card, 300);
    expect(asked).toHaveLength(1);
    await come(card);
    expect(asked.length).toBeGreaterThan(1);
  });

  it('goes through a day taller than itself by its rows, and back again', async () => {
    many = (date) => (date === '2026-06-18' ? 14 : 1);
    const card = await mount();
    await come(card);
    const seen: Array<Record<string, number>> = [];
    for (const segment of [2, 2, 2, 0, 0, 0] as const) {
      await turn(card, segment);
      seen.push(inView(card));
    }
    expect(seen[0]).toEqual({ '2026-06-18': 0 });
    // On by a good part of the card, and no row of it is passed over.
    const [[day, top]] = Object.entries(seen[1]);
    expect(day).toBe('2026-06-18');
    expect(top).toBeLessThan(-130);
    expect(top).toBeGreaterThan(-400);
    expect(Object.keys(seen[2])[0]).toBe('2026-06-19');
    expect(Object.keys(seen[4])[0]).toBe('2026-06-18');
    expect(seen[5]['2026-06-17']).toBeGreaterThanOrEqual(0);
  });

  it('goes through it alike by presses so quick that each finds the last one under way', async () => {
    many = (date) => (date === '2026-06-18' ? 14 : 1);
    const ends = async (isQuick: boolean) => {
      recordArrivals();
      const card = await mount();
      await come(card);
      const next = root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[2];
      next.click();
      await (isQuick ? settle(card, 60) : landed(card));
      next.click();
      await landed(card);
      return inView(card);
    };
    const slow = await ends(false);
    expect(Object.keys(slow)[0]).toBe('2026-06-18');
    expect(slow['2026-06-18']).toBeLessThan(0);
    expect(await ends(true)).toEqual(slow);
  });

  it('keeps the row that was read as a day is opened and left', async () => {
    many = () => 6;
    const card = await mount();
    await come(card);
    await scroll(card, 400);
    const before = inView(card);
    expect(Object.values(before)[0]).toBeLessThan(0);
    card._day.openDay(new Date(2026, 5, 18));
    await settle(card, 50);
    expect(runs(card)).toBe(false);
    card._day.leaveDay();
    await settle(card, 50);
    expect(inView(card)).toEqual(before);
  });

  it('closes a day with one draw, and the days beside those in view once they have come in', async () => {
    many = () => 6;
    const card = await mount();
    await settle(card, 50);
    const all = parts(card).length;
    card._day.openDay(new Date(2026, 5, 18));
    await settle(card, 50);
    const { draws } = watchDraws(card);
    card._day.leaveDay();
    const comeIn = holdView(card);
    await settle(card, 50);
    expect(draws()).toBe(1);
    expect(parts(card).length).toBeLessThan(all);
    comeIn();
    await settle(card, 50);
    expect(parts(card)).toHaveLength(all);
  });

  it('leaves the day in view where it is to the part of a pixel as those above it are drawn', async () => {
    // Far shorter ones above, so that the room over them is taken for another height as they come.
    many = (date) => (date < '2026-06-14' ? 1 : 6);
    size.row = 50.3;
    const card = await mount();
    await come(card);
    // To a day's own start: inside one the rows in view are kept instead.
    for (let on = 0; on < 3; on += 1) await turn(card, 2);
    card._day.openDay(new Date(2026, 5, 20));
    await settle(card, 50);
    card._day.leaveDay();
    const comeIn = holdView(card);
    await settle(card, 50);
    const [day] = Object.keys(inView(card));
    const stands = () => {
      const part = parts(card).find(({ dataset }) => dataset.day === day)!;
      return Number((topOf(part) - area(card).scrollTop).toFixed(3));
    };
    const [first, top] = [parts(card)[0].dataset.day!, stands()];
    comeIn();
    await settle(card, 50);
    expect(parts(card)[0].dataset.day! < first).toBe(true);
    expect(stands()).toBeCloseTo(top, 2);
    // And as it is measured again, and its room evened out at rest.
    for (const ms of [0, 600]) {
      card.requestUpdate();
      await settle(card, ms);
      expect(stands()).toBeCloseTo(top, 2);
    }
    // A fling past the first day drawn goes by what it went, as do those after it once there is room anew.
    const box = area(card);
    for (let fling = 0; fling < 4; fling += 1) {
      const [part] = parts(card);
      const at = () => topOf(parts(card).find(({ dataset }) => dataset.day === part.dataset.day)!);
      const was = at() - box.scrollTop;
      const by = Math.round(150 - was);
      box.dispatchEvent(new Event('wheel'));
      box.scrollTop -= by;
      box.dispatchEvent(new Event('scroll'));
      await landed(card);
      expect(at() - box.scrollTop, `fling ${fling}`).toBeCloseTo(was + by, 2);
    }
  });

  it.each([800, 800.4])(
    'leaves a day read where it is as those above it come and go, far down it and %d px wide',
    async (width) => {
      // One day far taller than the list, and above it one whose events come and go.
      let above = 1;
      many = (date) => (date === '2026-06-17' ? 60 : date === '2026-06-16' ? above : 2);
      size.row = 50.3;
      size.width = width;
      const card = await mount();
      await come(card);
      const box = area(card);
      const stands = () =>
        topOf(parts(card).find(({ dataset }) => dataset.day === '2026-06-17')!) - box.scrollTop;
      const scroll = (by: number) => {
        box.scrollTop += by;
        box.dispatchEvent(new Event('scroll'));
      };
      scroll(200);
      await landed(card);
      const first = topOf(parts(card).find(({ dataset }) => dataset.day === '2026-06-17')!);
      let gone = 0;
      for (let round = 0; round < 12; round += 1) {
        // Read far from where the days were measured last.
        scroll(round % 2 ? -1900 : 1900);
        const top = stands();
        above = [4, 1, 7, 2][round % 4];
        await card.refreshEvents();
        await settle(card);
        expect(stands(), `round ${round}`).toBeCloseTo(top, 2);
        gone += stands() - top;
      }
      expect(gone).toBeCloseTo(0, 2);
      expect(first).toBeGreaterThan(0);
    },
  );

  it('keeps Tab, a screen reader and Enter to the rows in view of a day read on', async () => {
    many = () => 14;
    const card = await mount({ toolbar: { show: false } });
    await come(card);
    await scroll(card, 300);
    const rows = [
      ...parts(card)
        .find((part) => part.dataset.day === '2026-06-17')!
        .querySelectorAll('.event'),
    ];
    const isRead = () => rows.flatMap((row, at) => (row.hasAttribute('aria-hidden') ? [] : [at]));
    const first = Math.floor(-inView(card)['2026-06-17'] / size.row);
    const seen = Array.from({ length: size.area / size.row }, (_row, at) => first + at);
    expect(first).toBeGreaterThan(3);
    expect(isRead()).toEqual(seen.filter((at) => at < rows.length));
    area(card).focus();
    area(card).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    const focused = root(card).activeElement!;
    expect(seen).toContain(rows.findIndex((row) => row.contains(focused)));
    // It stays to be read once it is scrolled out of view.
    const at = rows.findIndex((row) => row.contains(focused));
    await scroll(card, -300);
    expect(isRead()).toContain(at);
    expect(isRead()).toContain(0);
    expect(isRead()).not.toContain(13);
  });

  it('has the line between the day it opened on and the one before come in with that', async () => {
    const card = await mount({ day_separator_width: '1px', week_separator_width: '0px' });
    expect(area(card).querySelector('.days-run > .separator')).toBeNull();
    const top = inView(card)['2026-06-17'];
    await come(card);
    const line = area(card).querySelector('.days-run > .separator')!;
    expect((line.nextElementSibling as HTMLElement).dataset.day).toBe('2026-06-17');
    expect((line.previousElementSibling as HTMLElement).dataset.day).toBe('2026-06-16');
    expect(inView(card)['2026-06-17']).toBe(top);
  });

  describe('names a week or a month once', () => {
    /** The words over the days drawn that can be read, by the day they stand over. */
    const said = (card: Card) =>
      parts(card).flatMap((part) => {
        const isAway = part.hasAttribute('data-said-above');
        const again = part.dataset.again;
        if (isAway && again === 'all') return [];
        return [...part.querySelectorAll('.month-separator-label')]
          .filter((name) => {
            const isWeek = name.matches('.week-dates');
            return !(isAway && again === (isWeek ? 'week' : 'month'));
          })
          .map(
            (name) =>
              `${part.dataset.day!.slice(5)} ${name.textContent!.replace(/\s+/g, ' ').trim()}`,
          );
      });
    const WEEKS = { first_day_of_week: 'monday', agenda: { week_separator_label: true } };

    it.each(['list', 'summary'])('as a reader goes back over its start: %s', async (mode) => {
      const agenda = { mode, week_separator_label: true };
      const card = await mount({ ...WEEKS, show_week_numbers: 'iso', agenda });
      expect(said(card)).toContain('06-17 Jun 15 – 21');
      await come(card);
      // Its Monday is drawn by now, above what is in view.
      expect(said(card)).toEqual(
        expect.arrayContaining(['06-15 Jun 15 – 21', '06-17 Jun 15 – 21']),
      );
      const height = area(card).scrollHeight;
      await scroll(card, -110);
      expect(Object.keys(inView(card))).toEqual(
        expect.arrayContaining(['2026-06-15', '2026-06-17']),
      );
      expect(said(card).filter((each) => each.endsWith('Jun 15 – 21'))).toEqual([
        '06-15 Jun 15 – 21',
      ]);
      expect(area(card).scrollHeight).toBe(height);
      await turn(card, 1);
      expect(Object.keys(inView(card))[0]).toBe('2026-06-17');
      expect(said(card)).toContain('06-17 Jun 15 – 21');
    });

    it('but for a start with nothing on it, whose words only the later day has', async () => {
      many = (date) => (date < '2026-06-17' && date > '2026-06-13' ? 0 : 1);
      const card = await mount(WEEKS);
      await come(card);
      await scroll(card, -110);
      expect(Object.keys(inView(card))).toContain('2026-06-13');
      expect(said(card)).toContain('06-17 Jun 15 – 21');
    });

    /** In another month than today's, which is June, so the day the card opens on names it. */
    const JULY = { show_month: false, toolbar: { show: false } };

    it('a month too, where no toolbar and no date says it', async () => {
      const card = await mount({ ...JULY, start_date: '2026-07-03' });
      expect(said(card)).toEqual(['07-03 Jul 2026']);
      await come(card);
      await scroll(card, -110);
      expect(said(card)).toEqual(['07-01 Jul 2026']);
    });

    it('and the current one only where it begins', async () => {
      vi.setSystemTime(new Date(2026, 6, 3, 6, 0));
      const card = await mount(JULY);
      expect(said(card)).toEqual([]);
      await come(card);
      await scroll(card, -110);
      expect(said(card)).toEqual(['07-01 Jul 2026']);
    });

    it('and each of the two by itself', async () => {
      // A Monday, on which the week begins but not the month.
      const card = await mount({
        ...JULY,
        start_date: '2026-07-06',
        first_day_of_week: 'monday',
        agenda: { week_separator_label: true, month_separator_label: true },
      });
      expect(said(card)).toEqual(expect.arrayContaining(['07-06 Jul 2026', '07-06 Jul 6 – 12']));
      await come(card);
      await scroll(card, -110);
      expect(said(card)).toContain('07-06 Jul 6 – 12');
      expect(said(card)).toContain('07-01 Jul 2026');
      expect(said(card)).not.toContain('07-06 Jul 2026');
    });

    it('on a phone, where the first of the days drawn begins a page', async () => {
      widen(390);
      const card = await mount(WEEKS);
      await come(card);
      await turn(card, 0);
      const names = said(card);
      expect(new Set(names.map((each) => each.slice(6))).size).toBe(names.length);
    });
  });
});

describe('a List with lanes', () => {
  const lanes = async (own: More = {}): Promise<Card> => {
    size.heads = 60;
    const card = await mount({ ...LANES, ...own, agenda: { ...LANES.agenda, ...own.agenda } });
    await come(card);
    return card;
  };

  const heads = (card: Card) => area(card).querySelectorAll('.days-run > .lane-heads');

  it('goes on either way, each day under the lanes’ names, which are there once', async () => {
    const card = await lanes();
    expect(runs(card)).toBe(true);
    expect(heads(card)).toHaveLength(1);
    expect(heads(card)[0].textContent).toMatch(/Anna[^]*Ben/);
    expect(inView(card)['2026-06-17']).toBe(60);
    await turn(card, 2);
    const [next] = Object.entries(inView(card)).find(([, top]) => top >= 60)!;
    expect(next > '2026-06-20').toBe(true);
    expect(inView(card)[next]).toBe(60);
    await turn(card, 0);
    expect(inView(card)['2026-06-17']).toBe(60);
    await scroll(card, -200);
    expect(Object.keys(inView(card))[0] < '2026-06-17').toBe(true);
    expect(heads(card)).toHaveLength(1);
  });

  it('keeps pages where the names would take too much of a low card to stay over them', async () => {
    size.area = 80;
    expect(runs(await lanes({ toolbar: { show: true, navigation: true } }))).toBe(false);
    document.body.replaceChildren();
    size.area = 100;
    expect(runs(await lanes({ toolbar: { show: true, navigation: true } }))).toBe(true);
  });

  it('draws each day in a part that takes the tracks of them all, its rule over it', async () => {
    const card = await lanes();
    for (const part of parts(card)) {
      expect(part.matches('.lane-matrix')).toBe(true);
      expect(part.lastElementChild!.matches('.lane-day')).toBe(true);
      expect(part.querySelectorAll('.lane-cell')).toHaveLength(2);
    }
    expect(parts(card)[1].firstElementChild!.matches('.separator')).toBe(true);
  });

  it('notes on each day what the next one begins with, and again as days come in', async () => {
    const card = await lanes({ week_separator_width: '2px', month_separator_width: '2px' });
    const under = () =>
      Object.fromEntries(parts(card).map(({ dataset }) => [dataset.day, dataset.under ?? 'rule']));
    expect(under()).toMatchObject({
      '2026-06-18': 'rule',
      '2026-06-20': 'week',
      '2026-06-30': 'month',
    });
    const last = Object.keys(under()).pop()!;
    expect(under()[last]).toBe('rule');
    const week = parts(card).find(({ dataset }) => dataset.day === '2026-06-20')!;
    week.nextElementSibling!.remove();
    card.requestUpdate();
    await settle(card);
    expect(week.dataset.under).toBeUndefined();
    document.body.replaceChildren();
    const plain = await lanes({ day_separator_width: '0px' });
    const marks = parts(plain).map(({ dataset }) => dataset.under);
    expect(marks.pop()).toBeUndefined();
    expect(marks).toContain('near');
  });

  it('has the names and the lines between the lanes stand while a turn takes the days along', async () => {
    recordArrivals();
    const card = await lanes();
    const run = area(card).querySelector<HTMLElement>('.days-run')!;
    root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[2].click();
    await settle(card, 60);
    expect(run.hasAttribute('data-turns')).toBe(true);
    for (const each of run.querySelectorAll<HTMLElement>('.lane-heads, .lane-rail, .lane-rule')) {
      expect(each.style.transform).toBe('');
    }
    await landed(card);
    expect(run.hasAttribute('data-turns')).toBe(false);
  });

  it('is a List like any other once nobody with a lane is shown', async () => {
    const card = await lanes();
    card._calendarFilter.showCalendars(['calendar.anna', 'calendar.ben'], false);
    await settle(card);
    card._calendarFilter.setAllCalendars(true);
    await settle(card, 60);
    expect(heads(card)).toHaveLength(1);
    expect(inView(card)['2026-06-17']).toBe(60);
  });
});

describe('the days it is made of', () => {
  const titles = (card: Card) =>
    [...area(card).querySelectorAll('.event-title')].map((title) => title.textContent!.trim());

  it.each([1, 3])('has each event once past midnight, with %i on a page', async (days) => {
    const card = await mount({ days_to_show: days });
    vi.setSystemTime(new Date(2026, 5, 18, 0, 1));
    card.requestUpdate();
    await settle(card, 20);
    await card.refreshEvents();
    await settle(card, 50);
    const said = titles(card);
    expect(said).toContain('2026-06-18 1');
    expect(said).toEqual([...new Set(said)]);
  });

  it.each([1, 3, 14])('says once where a trip goes, with %i on a page', async (days) => {
    trips = [['2026-06-17', '2026-06-24']];
    const card = await mount({ days_to_show: days, split_multiday_events: true });
    await come(card);
    const rows = [...area(card).querySelectorAll('.event')].filter((row) =>
      row.textContent!.includes('Trip'),
    );
    expect(rows.length).toBe(7);
    expect(rows.map((row) => row.textContent!.includes('Cabin'))).toEqual([
      true,
      ...Array(6).fill(false),
    ]);
  });

  it.each(['list', 'summary'])('asks for no day twice to fill itself: %s', async (mode) => {
    const card = await mount({ days_to_show: 1, agenda: { mode } });
    await settle(card, 300);
    expect(asked).toEqual(['2026-06-17', '2026-06-18']);
  });

  it.each(['list', 'summary'])(
    'lets go as every calendar is hidden, and is back on the day that was read: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      const card = await mount({
        agenda: { mode },
        profiles: ['Anna', 'Ben'].map((name) => ({
          name,
          calendars: [`calendar.${name.toLowerCase()}`],
        })),
      });
      await come(card);
      await turn(card, 2);
      const [day] = Object.keys(inView(card));
      expect(day > '2026-06-17').toBe(true);
      card._calendarFilter.setAllCalendars(false);
      await settle(card, 20);
      const says = area(card).querySelector<HTMLElement>('.calendars-hidden')!;
      expect(says.getAttribute('style')).toBeNull();
      expect(says.firstElementChild!.getAttribute('style')).toBeNull();
      expect([runs(card), area(card).scrollTop]).toEqual([false, 0]);
      card._calendarFilter.showCalendars([[...card._calendarFilter.hiddenCalendars][1]], true);
      await settle(card, 50);
      expect(runs(card)).toBe(true);
      expect(Object.entries(inView(card))[0]).toEqual([day, 0]);
    },
  );

  it('says once where a trip under way goes, with days new on either side at once', async () => {
    trips = [['2026-06-16', '2026-06-25']];
    const card = await mount({ days_to_show: 3, split_multiday_events: true });
    await come(card);
    await turn(card, 2);
    let answer = () => {};
    held = new Promise((resolve) => (answer = resolve));
    const refreshed = card.refreshEvents();
    await turn(card, 1);
    answer();
    held = null;
    await refreshed;
    await settle(card, 60);
    const full = parts(card).filter((part) =>
      [...part.querySelectorAll('.event')].some((row) => row.textContent!.includes('Cabin')),
    );
    // On the day it begins, and where the card opens.
    expect(full.map((part) => part.dataset.day)).toEqual(['2026-06-16', '2026-06-17']);
  });

  it.each([[['Film', 'Train']], [['Train', 'Film']]])(
    'keeps two that start together as their calendar names them, %s, where one goes on',
    async (names) => {
      many = () => 0;
      const at = (day: number, hour: number) => new Date(2026, 5, day, hour).toISOString();
      const ends = { Film: at(21, 1), Train: at(21, 0) };
      more = (from, to) => {
        // Heard later than the page, which is what a load's own copy of an event counts by.
        vi.setSystemTime(Date.now() + 1000);
        return names
          .map((name) => ({
            summary: name,
            uid: name,
            start: { dateTime: at(20, 23) },
            end: { dateTime: ends[name as keyof typeof ends] },
          }))
          .filter(({ end }) => from <= '2026-06-20' || +new Date(end.dateTime) > +new Date(from))
          .filter(() => to > '2026-06-20' && from <= '2026-06-21');
      };
      const card = await mount();
      await come(card);
      const day = parts(card).find((part) => part.dataset.day === '2026-06-20')!;
      const said = day.textContent!;
      expect(names.map((name) => said.indexOf(name) >= 0)).toEqual([true, true]);
      expect(said.indexOf(names[0])).toBeLessThan(said.indexOf(names[1]));
    },
  );

  it('folds to the page of the day that was read', async () => {
    const card = await mount({ days_to_show: 1, agenda: { compact_days_to_show: 1 } });
    expect(runs(card)).toBe(false);
    card.toggleExpanded();
    await settle(card, 60);
    expect(runs(card)).toBe(true);
    await come(card);
    const box = area(card);
    for (let step = 0; step < 4; step += 1) {
      box.dispatchEvent(new Event('wheel'));
      box.scrollTop += 116;
      box.dispatchEvent(new Event('scroll'));
      await settle(card);
    }
    // Before it came to rest, where the card's page is still the one it opened with.
    const [day] = Object.keys(inView(card));
    expect(day > '2026-06-18').toBe(true);
    card.toggleExpanded();
    await settle(card, SETTLED);
    expect(runs(card)).toBe(false);
    expect(area(card).textContent).toContain(`${day} 1`);
  });

  it.each([
    ['a scroll the browser is still to tell of', false],
    ['one it tells of after days came in above', true],
  ])('folds to the day that is in view after %s', async (_name, isDrawn) => {
    const card = await mount({ days_to_show: 1, agenda: { compact_days_to_show: 1 } });
    await turn(card, 2);
    card.toggleExpanded();
    await settle(card, 60);
    haCard(card).dispatchEvent(new Event('pointerenter'));
    area(card).dispatchEvent(new Event('wheel'));
    area(card).scrollTop += 174;
    if (isDrawn) {
      card.requestUpdate();
      await landed(card);
    }
    const [day] = Object.keys(inView(card));
    expect(day).toBe('2026-06-21');
    card.toggleExpanded();
    await settle(card, SETTLED);
    expect(area(card).textContent).toContain(`${day} 1`);
  });

  it.each(['list', 'summary', 'column_list'])(
    'asks for nothing once the card has left the page, though it was still to draw: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      const card = await mount({ agenda: { mode } });
      await come(card);
      card.requestUpdate();
      card.remove();
      localStorage.clear();
      EventUtils.clearPageStore();
      asked = [];
      await settle(card, 60);
      expect(asked).toEqual([]);
    },
  );

  it.each([390, 1000])(
    'forgets its turns with Today, in a day longer than the card too: %i',
    async (px) => {
      widen(px);
      size.area = 217;
      many = (date) => (date === '2026-06-17' ? 12 : 1);
      const card = await mount({ days_to_show: 3 });
      await come(card);
      await turn(card, 2);
      await turn(card, 2);
      expect(area(card).scrollTop).toBeGreaterThan(0);
      await turn(card, 1);
      await turn(card, 0);
      expect(Object.keys(inView(card))[0] < '2026-06-17').toBe(true);
    },
  );

  it.each([
    [390, 1],
    [1000, 1],
    [390, 5],
    [1000, 5],
  ])('goes back though the day it came from got shorter since: %i, to %i', async (px, left) => {
    widen(px);
    size.area = 217;
    many = (date) => (date === '2026-06-17' ? 12 : 1);
    const card = await mount({ days_to_show: 1 });
    await come(card);
    const first = () => Object.keys(inView(card))[0];
    for (let press = 0; first() === '2026-06-17' && press < 9; press += 1) await turn(card, 2);
    const day = first();
    many = (date) => (date === '2026-06-17' ? left : 1);
    await card.refreshEvents();
    await settle(card, 60);
    expect(first()).toBe(day);
    await turn(card, 0);
    expect(first() < day).toBe(true);
    await turn(card, 0);
    expect(first() <= '2026-06-17').toBe(true);
  });

  it.each(['list', 'summary'])(
    'is where it was after a change that came while it was hidden: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      const card = await mount({ agenda: { mode } });
      await come(card);
      await settle(card, 60);
      const before = Object.entries(inView(card)).slice(0, 2);
      const [px, wide, top] = [size.area, size.width, area(card).scrollTop];
      // A tab of a dashboard turned away from: the browser has no place for it meanwhile, and gives it back.
      size.area = size.width = 0;
      area(card).scrollTop = 0;
      many = (date) => (date < '2026-06-01' ? 0 : date === '2026-06-17' ? 2 : 1);
      await card.refreshEvents();
      await settle(card, 60);
      card.requestUpdate();
      await settle(card, 20);
      Object.assign(size, { area: px, width: wide });
      area(card).scrollTop = top;
      resized();
      card.requestUpdate();
      await settle(card, 60);
      expect(Object.entries(inView(card))[0]).toEqual(before[0]);
    },
  );

  it.each([
    ['list', 1000],
    ['summary', 1000],
    ['list', 390],
  ])('is read out and in Tab’s way once it is shown again: %s, %i', async (mode, px) => {
    widen(px);
    if (mode === 'summary') size.row = 0;
    const card = await mount({ days_to_show: 3, agenda: { mode } });
    await come(card);
    const [area_, wide] = [size.area, size.width];
    const dates = () => root(card).querySelector('.toolbar-month-button')!.getAttribute('title');
    const before = dates();
    size.area = size.width = 0;
    for (const events of [2, 1]) {
      many = (date) => (date === '2026-06-17' ? events : 1);
      await card.refreshEvents();
      await settle(card, 20);
    }
    Object.assign(size, { area: area_, width: wide });
    resized();
    await settle(card, 60);
    const seen = parts(card).filter((part) => part.dataset.day! in inView(card));
    expect(seen.map((part) => part.getAttribute('aria-hidden'))).toEqual(seen.map(() => null));
    expect(seen[0].querySelector<HTMLElement>('button, [role="button"]')!.tabIndex).toBe(0);
    expect(dates()).toBe(before);
  });

  it.each(['list', 'summary'])(
    'names every day in view once it is shown again, though the draw that shows it makes room: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      const card = await mount({ days_to_show: 3, agenda: { mode } });
      await come(card);
      const dates = () => root(card).querySelector('.toolbar-month-button')!.getAttribute('title');
      const [before, px, wide] = [dates(), size.area, size.width];
      size.area = size.width = 0;
      many = (date) => (date === '2026-06-17' ? 2 : 1);
      await card.refreshEvents();
      many = () => 1;
      await card.refreshEvents();
      await settle(card, 20);
      // The toolbar has two rows until it is drawn at the card's new width.
      Object.assign(size, { area: px, width: wide, under: 150 });
      const drawn = card as unknown as { update(changed: unknown): void };
      const { update } = drawn;
      const named: Array<string | null> = [];
      drawn.update = function (changed) {
        update.call(this, changed);
        named.push(dates());
        size.under = 0;
      };
      // The card hears of its width before the days hear of their height.
      card.requestUpdate();
      await settle(card, 20);
      resized();
      await settle(card, 60);
      expect(named[0]).not.toBe(before);
      expect(dates()).toBe(before);
    },
  );
});

describe('a calendar that fails for days past the page', () => {
  const both = ['Anna', 'Ben'].map((name) => ({
    name,
    calendars: [`calendar.${name.toLowerCase()}`],
  }));
  const notice = (card: Card) => root(card).querySelector('.fetch-error')?.textContent ?? '';

  it.each(['list', 'summary'])('is named once those are in view, not before: %s', async (mode) => {
    if (mode === 'summary') size.row = 0;
    fails = (id, from) => id === 'calendar.ben' && from > '2026-06-29';
    const card = await mount({ days_to_show: 13, profiles: both, agenda: { mode } });
    await come(card);
    expect(notice(card)).toBe('');
    await scroll(card, 1600);
    expect(lastOf(Object.keys(inView(card))) > '2026-06-30').toBe(true);
    expect(notice(card)).toContain('calendar.ben');
    await turn(card, 1);
    await landed(card);
    expect(notice(card)).toBe('');
  });

  it('stays named though the notice takes the room those days stood in', async () => {
    fails = (id, from) => id === 'calendar.ben' && from > '2026-06-19';
    const card = await mount({ days_to_show: 3, profiles: both });
    expect(notice(card)).toContain('calendar.ben');
    size.area = 160;
    window.dispatchEvent(new Event('resize'));
    card.requestUpdate();
    await settle(card, 20);
    expect(lastOf(Object.keys(inView(card))) < '2026-06-21').toBe(true);
    expect(notice(card)).toContain('calendar.ben');
  });

  it.each(['list', 'summary'])(
    'is named once something of such a day can be read, though it is cut: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      fails = (id, from) => id === 'calendar.ben' && from > '2026-06-19';
      // Three days wholly, and of the fourth nothing, or a line and more.
      const three = 3 * (mode === 'summary' ? 40 : 108);
      size.area = three + 10;
      const none = await mount({ days_to_show: 3, profiles: both, agenda: { mode } });
      expect(notice(none)).toBe('');
      size.area = three + (mode === 'summary' ? 30 : 45);
      const some = await mount({ days_to_show: 3, profiles: both, agenda: { mode } });
      expect(notice(some)).toContain('calendar.ben');
    },
  );

  const button = (card: Card) => root(card).querySelector('.refresh-button')!.classList;

  it.each([
    ['fails again', true, false],
    ['answers', false, false],
    ['fails again, after the page', true, true],
    ['answers after the page', false, true],
  ])('says how a Retry went by those days as well: it %s', async (_name, isLeft, isLate) => {
    fails = (id, from) => id === 'calendar.ben' && from > '2026-06-19';
    const card = await mount({
      days_to_show: 3,
      profiles: both,
      toolbar: { show: true, view_switcher: false, refresh: true },
    });
    await settle(card, 60);
    expect(notice(card)).toContain('calendar.ben');
    if (!isLeft) fails = () => false;
    let answer = () => {};
    if (isLate) late = new Promise((resolve) => (answer = resolve));
    root(card).querySelector<HTMLElement>('.fetch-error button')!.click();
    await settle(card, 1200);
    if (isLate) {
      expect([
        button(card).contains('refresh-done'),
        button(card).contains('refresh-failed'),
      ]).toEqual([false, false]);
      answer();
      // The clock stands still here, so the button turns for its least once more.
      await settle(card, 1200);
    }
    expect([
      button(card).contains('refresh-done'),
      button(card).contains('refresh-failed'),
    ]).toEqual([!isLeft, isLeft]);
    expect(notice(card) !== '').toBe(isLeft);
  });

  it('has a Retry wait for a day its notice took the room of', async () => {
    fails = (id, from) => id === 'calendar.ben' && from > '2026-06-19';
    const card = await mount({
      days_to_show: 3,
      profiles: both,
      toolbar: { show: true, view_switcher: false, refresh: true },
    });
    await settle(card, 60);
    expect(notice(card)).toContain('calendar.ben');
    size.under = 160;
    card.requestUpdate();
    await settle(card, 20);
    expect(lastOf(Object.keys(inView(card))) < '2026-06-20').toBe(true);
    let answer = () => {};
    late = new Promise((resolve) => (answer = resolve));
    root(card).querySelector<HTMLElement>('.fetch-error button')!.click();
    await settle(card, 1200);
    expect(button(card).contains('refresh-failed')).toBe(false);
    answer();
    await settle(card, 1200);
    expect(button(card).contains('refresh-failed')).toBe(true);
  });

  it('keeps an event of those days from being deleted, and none of the page', async () => {
    const opened: Array<{ canDelete: boolean; entry: { summary: string } }> = [];
    const card = await mount({ days_to_show: 3, profiles: both });
    card.addEventListener('show-dialog', (ev) =>
      opened.push((ev as CustomEvent).detail.dialogParams),
    );
    fails = (id, from) => id === 'calendar.ben' && from > '2026-06-19';
    await card.refreshEvents();
    await settle(card, 60);
    expect(notice(card)).toContain('calendar.ben');
    const deletes = async (day: string) => {
      const part = parts(card).find(({ dataset }) => dataset.day === day)!;
      for (const row of part.querySelectorAll<HTMLElement>('.event-button')) row.click();
      await settle(card, 20);
      return opened.splice(0).map(({ canDelete }) => canDelete);
    };
    expect(await deletes('2026-06-18')).toEqual([true, true]);
    expect(await deletes('2026-06-20')).toEqual([true, false]);
  });
});

describe('‹ and ›', () => {
  /** A List or a Summary of every event, on a phone or in a wide window. */
  async function open(mode: string, px: number, count: number): Promise<Card> {
    widen(px);
    if (mode === 'summary') Object.assign(size, { row: 0, line: 30 });
    // As much room under the lanes' names as without.
    if (mode === 'lanes' && size.heads === 0) {
      Object.assign(size, { heads: 60, area: size.area + 60 });
    }
    const card = await mount({
      days_to_show: count,
      ...(mode === 'lanes' ? LANES : { agenda: { mode, summary: { lines: 0 } } }),
    });
    await come(card);
    return card;
  }

  const inOrder = (events: Iterable<string>): string[] =>
    [...events].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

  /** What is wholly in view, as `2026-06-17 3` for a day's third event. */
  const whole = (card: Card): string[] => {
    const rows = size.row > 0 ? '.day-table tr' : '.summary-line > :not(.summary-more)';
    return parts(card).flatMap((part) =>
      [...part.querySelectorAll(rows)].flatMap((row, at) => {
        const { top, bottom } = row.getBoundingClientRect();
        const isIn = top >= size.heads - 1 && bottom <= size.area - size.under + 1;
        return isIn ? [`${part.dataset.day} ${at + 1}`] : [];
      }),
    );
  };

  /** Every event from the first of some to the last, by how many the days have. */
  const between = (seen: Iterable<string>): string[] => {
    const all = inOrder(seen);
    const events: string[] = [];
    const [first, last] = [all[0], lastOf(all)];
    const day = new Date(`${first.slice(0, 10)}T12:00`);
    for (; keyOf(day) <= last.slice(0, 10); day.setDate(day.getDate() + 1)) {
      for (let at = 1; at <= many(keyOf(day)); at += 1) events.push(`${keyOf(day)} ${at}`);
    }
    return events.slice(events.indexOf(first), events.indexOf(last) + 1);
  };

  const PLACES = [
    ['list', 390],
    ['summary', 390],
    ['lanes', 390],
    ['list', 1000],
    ['summary', 1000],
    ['lanes', 1000],
  ] as const;
  // Each way is a test of its own: both in one took a slow runner of CI's to the time limit.

  describe.each(PLACES)('go through a day taller than the card: %s, %i', (mode, px) => {
    let card: Card;

    /** Seven turns one way, each to somewhere else, which pass over no event. */
    const walk = async (way: 0 | 2): Promise<void> => {
      const seen = new Set(whole(card));
      for (let press = 0; press < 7; press += 1) {
        const was = whole(card);
        await turn(card, way);
        expect(whole(card)).not.toEqual(was);
        for (const each of whole(card)) seen.add(each);
      }
      expect(seen.size).toBeGreaterThan(30);
      expect(between(seen).filter((each) => !seen.has(each))).toEqual([]);
    };

    beforeEach(async () => {
      many = (date) => [2, 15, 1][Number(date.slice(-2)) % 3];
      card = await open(mode, px, 3);
    });

    it('on', () => walk(2));

    describe('once seven turns on', () => {
      // All seven, as each is led back by itself.
      beforeEach(async () => {
        for (let press = 0; press < 7; press += 1) await turn(card, 2);
      });

      it('back', () => walk(0));
    });
  });

  it.each(PLACES.flatMap((place) => [[...place, 'on'] as const, [...place, 'back'] as const]))(
    'pass over nothing that came in since: %s, %i, once gone %s',
    async (mode, px, way) => {
      const [there, back] = way === 'on' ? ([2, 0] as const) : ([0, 2] as const);
      const card = await open(mode, px, 1);
      const days = whole(card);
      await turn(card, there);
      // The one of those just left that lies next to these.
      const late = (there === 2 ? lastOf(days) : days[0]).slice(0, 10);
      many = (date) => (date === late ? 4 : 1);
      await card.refreshEvents();
      await settle(card, 60);
      const seen = new Set(whole(card));
      for (let press = 0; press < 2; press += 1) {
        await turn(card, back);
        for (const each of whole(card)) seen.add(each);
      }
      expect(between(seen).filter((each) => !seen.has(each))).toEqual([]);
      expect(seen).toContain(`${late} 4`);
    },
  );

  it('come back to a Summary’s days where they measure a pixel more than on the way there', async () => {
    // Ten days, whose last one ends as far past the foot as a turn on allows.
    Object.assign(size, { row: 0, area: 391 });
    const card = await mount({ agenda: { mode: 'summary' } });
    const first = () => Object.keys(inView(card))[0];
    await come(card);
    await turn(card, 2);
    size.tall.set('2026-06-20', 1);
    resized();
    await turn(card, 2);
    await turn(card, 0);
    await turn(card, 0);
    expect(first()).toBe('2026-06-17');
    // Where one of them grew by more, there would be a day in view at neither place.
    await turn(card, 2);
    size.tall.set('2026-06-20', 60);
    resized();
    await turn(card, 0);
    expect(first() > '2026-06-17').toBe(true);
  });

  it.each(PLACES)('pass over no day that was empty before: %s, %i', async (mode, px) => {
    many = () => 1;
    // Seven or eight days to the pixel, so that none after them is drawn.
    size.area = mode === 'summary' ? 296 : 398;
    const last = lastOf(whole(await open(mode, px, 1))).slice(0, 10);
    const next = new Date(`${last}T12:00`);
    next.setDate(next.getDate() + 1);
    const empty = keyOf(next);
    document.body.replaceChildren();
    EventUtils.clearPageStore();
    many = (date) => (date === empty ? 0 : 1);
    const card = await open(mode, px, 1);
    expect(lastOf(whole(card)).slice(0, 10)).toBe(last);
    await turn(card, 2);
    many = () => 1;
    await card.refreshEvents();
    await settle(card, 60);
    const seen = new Set(whole(card));
    for (let press = 0; press < 2; press += 1) {
      await turn(card, 0);
      for (const each of whole(card)) seen.add(each);
    }
    expect(between(seen).filter((each) => !seen.has(each))).toEqual([]);
    expect(seen).toContain(`${empty} 1`);
  });
});

describe('the draws it takes', () => {
  /** With the days around those in view there already, as after a turn or two. */
  async function open(mode: string): Promise<Card> {
    if (mode === 'summary') Object.assign(size, { row: 0, line: 30 });
    const card = await mount({ agenda: { mode } });
    await come(card);
    await turn(card, 2);
    await turn(card, 0);
    await landed(card);
    return card;
  }

  it.each(['list', 'summary'])('are one for a turn and one as it lands: %s', async (mode) => {
    const card = await open(mode);
    const { draws, heard, mode: region } = watchDraws(card);
    await turn(card, 2);
    await landed(card);
    const atRest = draws();
    expect(atRest).toBeLessThanOrEqual(2);
    expect(card._pages.pageRequested).not.toBeNull();
    // The dates were said as it was pressed, and those of where it landed are not.
    expect(heard()[0]).toMatch(/: said$/);
    await settle(card, TIMING.DATES_UNSAID);
    expect(region()).toBe('polite');
    expect(draws()).toBe(atRest);
  });

  it.each(['list', 'summary'])('leave a reader’s dates unsaid: %s', async (mode) => {
    const card = await open(mode);
    const { draws, heard, mode: region } = watchDraws(card);
    await scroll(card, 120);
    expect(heard().length).toBeGreaterThan(0);
    for (const each of heard()) expect(each).toMatch(/: unsaid$/);
    expect(region()).toBe('off');
    const atRest = draws();
    await settle(card, TIMING.DATES_UNSAID);
    expect(region()).toBe('polite');
    expect(draws()).toBe(atRest);
  });

  it.each(['list', 'summary'])('say a turn that waited for its days: %s', async (mode) => {
    if (mode === 'summary') Object.assign(size, { row: 0, line: 30 });
    let arrive = () => {};
    late = new Promise((resolve) => (arrive = resolve));
    const card = await mount({ agenda: { mode } });
    await come(card);
    const { heard } = watchDraws(card);
    await turn(card, 2);
    expect(heard()).toEqual([]);
    arrive();
    await landed(card);
    expect(heard()[0]).toMatch(/: said$/);
  });

  it('are none for a month passed on the way', async () => {
    vi.setSystemTime(new Date(2026, 5, 29, 6, 0));
    const card = await open('list');
    const { draws } = watchDraws(card);
    await turn(card, 2);
    await landed(card);
    expect(Object.keys(inView(card))[0] > '2026-07-01').toBe(true);
    expect(draws()).toBeLessThanOrEqual(2);
  });
});

describe('a phone', () => {
  const drawn = (card: Card) => parts(card).map((part) => part.dataset.day!);
  /** Whether a finger at its end goes on to the dashboard: nothing more to scroll, and nothing that says so. */
  const letsGo = (card: Card) => {
    const { scrollHeight, scrollTop, clientHeight } = area(card);
    return scrollHeight - scrollTop - clientHeight < 1 && !area(card).hasAttribute('data-goes-on');
  };
  const dayAfter = (day: string) => {
    const next = new Date(`${day}T12:00`);
    next.setDate(next.getDate() + 1);
    return keyOf(next);
  };

  it.each([
    ['list', {}],
    ['summary', { agenda: { mode: 'summary' } }],
    ['column_list', { agenda: { mode: 'column_list' } }],
    ['a height in rows', { card_height: undefined, grid_options: { rows: 8 } }],
  ])('fills the height with days, and ends there: %s', async (name, own) => {
    widen(390);
    size.width = 360;
    if (name === 'summary') size.row = 0;
    const card = await mount({ days_to_show: 3, ...own }, (made) => (made.layout = 'grid'));
    await settle(card, 60);
    expect(runs(card)).toBe(true);
    const days = drawn(card);
    // The last of them is the one that fills it, and no more come as it is scrolled.
    expect([days[0], days.length]).toEqual(['2026-06-17', name === 'summary' ? 11 : 8]);
    expect(area(card).querySelector('.days-run-end')).toBeNull();
    await come(card);
    await scroll(card, 400);
    expect(drawn(card)).toEqual(days);
    expect(letsGo(card)).toBe(true);
  });

  it('never ends before the days a page has, nor asks for more than those', async () => {
    widen(390);
    const card = await mount({ days_to_show: 14 });
    await settle(card, 60);
    expect(drawn(card)).toHaveLength(14);
    expect(asked).toEqual(['2026-06-17']);
    many = () => 9;
    const full = await mount({ days_to_show: 1 });
    await come(full);
    expect(drawn(full)).toEqual(['2026-06-17']);
  });

  it('goes on by ‹ and › with no day passed over', async () => {
    widen(390);
    const card = await mount({ days_to_show: 3 });
    await come(card);
    const read = new Set(Object.keys(inView(card)).slice(0, 6));
    for (let press = 0; press < 3; press += 1) {
      const last = lastOf([...read]);
      await turn(card, 2);
      expect(Object.entries(inView(card))[0]).toEqual([dayAfter(last), 0]);
      for (const day of Object.keys(inView(card)).slice(0, 6)) read.add(day);
    }
    const [first] = drawn(card);
    await turn(card, 0);
    // Back, the day before the first of those there were is wholly in view, and the page begins with a day.
    const days = Object.entries(inView(card));
    const last = days.find(([day]) => dayAfter(day) === first)!;
    expect([days[0][1], last[1] + size.row <= size.area]).toEqual([0, true]);
    expect(last[1] + 2 * (size.row + size.gap)).toBeGreaterThan(size.area);
    await turn(card, 1);
    expect([drawn(card)[0], area(card).scrollTop]).toEqual(['2026-06-17', 0]);
  });

  it('goes back to the end of a day taller than the card, and up through it', async () => {
    widen(390);
    many = () => 12;
    const card = await mount({ days_to_show: 1 });
    await come(card);
    await turn(card, 0);
    expect(drawn(card)[0]).toBe('2026-06-16');
    // Its 600 px in the card's 400.
    expect(area(card).scrollTop).toBe(200);
    await turn(card, 0);
    expect([drawn(card)[0], area(card).scrollTop]).toEqual(['2026-06-16', 0]);
  });

  it('takes every press of › in a row', async () => {
    widen(390);
    const once = await mount({ days_to_show: 3 });
    await come(once);
    for (let press = 0; press < 3; press += 1) await turn(once, 2);
    const card = await mount({ days_to_show: 3 });
    await come(card);
    const [, , next] = root(card).querySelectorAll<HTMLElement>('.date-navigation-segment');
    for (let press = 0; press < 3; press += 1) next.click();
    await settle(card, SETTLED * 2);
    expect(drawn(card)[0]).toBe(drawn(once)[0]);
  });

  it('keeps the days drawn where its way back takes a line of them', async () => {
    widen(390);
    const card = await mount({ days_to_show: 3, toolbar: { show: false } });
    await come(card);
    const days = drawn(card);
    await scroll(card, 56);
    expect(back(card)).not.toBeNull();
    size.under = 60;
    card.requestUpdate();
    await settle(card, 40);
    expect(drawn(card)).toEqual(days);
  });

  /** Days of one to four events each. */
  const uneven = (date: string) => 1 + ((Number(date.slice(-2)) * 7) % 4);

  it.each([
    ['list', 217, 3],
    ['list', 330, 14],
    ['list', 400, 1],
    ['summary', 217, 3],
    ['summary', 400, 14],
  ])('leads back by as many turns the other way: %s, %i px, %i days', async (mode, px, count) => {
    widen(390);
    size.area = px;
    if (mode === 'summary') size.row = 0;
    many = uneven;
    const card = await mount({ days_to_show: count, agenda: { mode } });
    await come(card);
    const at = () => Object.entries(inView(card))[0];
    for (const way of [2, 0] as const) {
      const been = [at()];
      for (let press = 0; press < 3; press += 1) {
        await turn(card, way);
        expect(at()).not.toEqual(been[been.length - 1]);
        been.push(at());
      }
      for (const was of been.slice(0, 3).reverse()) {
        await turn(card, way === 2 ? 0 : 2);
        expect(at()).toEqual(was);
      }
    }
  });

  it.each(['list', 'summary'])(
    'has no more days than fill it once those it opens with are taller, unless somebody moved: %s',
    async (mode) => {
      widen(390);
      if (mode === 'summary') size.row = 0;
      const grow = async (card: Card, height: number) => {
        if (mode === 'list') many = () => height / 50;
        else for (const day of drawn(card)) size.tall.set(day, height - size.day);
        await card.refreshEvents();
        await settle(card, 60);
      };
      const open = async () => {
        many = () => 1;
        size.tall = new Map();
        const card = await mount({ days_to_show: 1, agenda: { mode } });
        await come(card);
        return card;
      };
      // As where one calendar answered before the others, whose events come on the same days.
      const card = await open();
      expect(drawn(card).length).toBeGreaterThanOrEqual(8);
      await grow(card, 150);
      expect(drawn(card)).toEqual(['2026-06-17', '2026-06-18', '2026-06-19']);
      const read = await open();
      await scroll(read, 60);
      const days = drawn(read);
      await grow(read, 150);
      expect(drawn(read)).toEqual(days);
    },
  );

  it.each([2, 3])(
    'shows every day on the way back that it came by, %i turns out',
    async (turns) => {
      widen(390);
      const card = await mount({ days_to_show: 1 });
      await come(card);
      // Somebody was there as the days became taller, so more are drawn than it takes to fill the card.
      await scroll(card, 60);
      await scroll(card, -60);
      many = () => 3;
      await card.refreshEvents();
      await settle(card, 60);
      expect(drawn(card)).toHaveLength(8);
      const seen = [inView(card)];
      const pages = [drawn(card)[0]];
      while (new Set(pages).size < turns) {
        await turn(card, 2);
        seen.push(inView(card));
        pages.push(drawn(card)[0]);
      }
      expect(seen.length).toBeGreaterThan(turns);
      const back = [inView(card)];
      for (let press = 1; press < seen.length; press += 1) {
        await turn(card, 0);
        back.unshift(inView(card));
      }
      expect(back).toEqual(seen);
      // A card of another height then goes by its own days again.
      await turn(card, 1);
      size.area = 300;
      card.requestUpdate();
      await settle(card, 60);
      expect(drawn(card)).toHaveLength(2);
    },
  );

  it('goes on where all of its days fit to the pixel, though the last leaves room after it', async () => {
    widen(390);
    size.row = 0;
    // Eight days of 40, and 8 px after the last.
    size.area = 312;
    const card = await mount({ days_to_show: 3, agenda: { mode: 'summary' } });
    await come(card);
    expect(drawn(card)).toHaveLength(8);
    await turn(card, 2);
    expect(Object.entries(inView(card))[0]).toEqual(['2026-06-25', 0]);
  });

  it.each(['list', 'summary'])(
    'shows what comes for today, where it had nothing: %s',
    async (mode) => {
      widen(390);
      if (mode === 'summary') size.row = 0;
      many = (date) => (date >= '2026-06-19' ? 1 : 0);
      const card = await mount({ days_to_show: 3, agenda: { mode } });
      await settle(card, 60);
      expect(drawn(card)[0]).toBe('2026-06-19');
      many = (date) => (date >= '2026-06-19' || date === '2026-06-17' ? 1 : 0);
      await card.refreshEvents();
      await settle(card, 60);
      expect(Object.entries(inView(card))[0]).toEqual(['2026-06-17', 0]);
    },
  );

  it('is back at its start by itself after a while, from other days', async () => {
    widen(390);
    const card = await mount({ days_to_show: 3 });
    await come(card);
    await turn(card, 2);
    await turn(card, 2);
    card._pages.goToPage(null);
    card._scrollsToStart = true;
    card.requestUpdate();
    await expect(card.updateComplete).resolves.toBeDefined();
    await settle(card, SETTLED);
    expect([drawn(card)[0], area(card).scrollTop]).toEqual(['2026-06-17', 0]);
  });

  it('has no more days than fill it once it was turned, from the one being read', async () => {
    widen(390);
    const card = await mount({ days_to_show: 1 });
    await come(card);
    await scroll(card, 58);
    size.area = 150;
    card.requestUpdate();
    await settle(card, 60);
    expect(Object.keys(inView(card))[0]).toBe('2026-06-18');
    expect(drawn(card)).toHaveLength(4);
  });

  it.each([
    ['list', 'its last day has less'],
    ['summary', 'its last day has less'],
    ['list', 'every day has less'],
    ['summary', 'every day has less'],
    ['list', 'it is wider'],
    ['summary', 'it is wider'],
  ])('stays on the day being read with too few under it: %s, %s', async (mode, why) => {
    widen(390);
    if (mode === 'summary') Object.assign(size, { row: 0, line: 50 });
    size.area = 560;
    many = () => 5;
    const card = await mount({ days_to_show: 4, agenda: { mode, summary: { lines: 0 } } });
    await come(card);
    await turn(card, 2);
    // A day of List's that has less may end above where it was read.
    const at = () => Object.entries(inView(card))[0].slice(0, mode === 'list' ? 1 : 2);
    const was = at();
    const last = lastOf(drawn(card));
    // At the end of the days there are, or nearly.
    expect([was[0] > '2026-06-17', area(card).scrollTop > 0]).toEqual([true, true]);
    if (why === 'it is wider') {
      size.width *= 2;
      for (const each of ['row', 'line'] as const) size[each] /= 2;
      resized();
      card.requestUpdate();
    } else {
      many = (date) => (why === 'every day has less' || date === last ? 1 : 5);
      await card.refreshEvents();
    }
    await settle(card, 60);
    expect(at()).toEqual(was);
    await landed(card);
    expect(at()).toEqual(was);
  });

  it('asks for no more than fills it, by what its days take', async () => {
    widen(390);
    size.row = 0;
    const card = await mount({ days_to_show: 12, agenda: { mode: 'summary' } });
    await settle(card, 60);
    expect(drawn(card)).toHaveLength(12);
    expect(asked).toEqual(['2026-06-17']);
  });

  it('is told as the window becomes one, and as it is none any more', async () => {
    const card = await mount();
    await come(card);
    expect(drawn(card).length).toBeGreaterThan(8);
    widen(390);
    await settle(card, 40);
    expect(drawn(card)).toHaveLength(8);
    widen(1000);
    await settle(card, 40);
    expect(drawn(card).length).toBeGreaterThan(8);
  });

  it('is asked for by a card on the page alone, and is right again on one that comes back', async () => {
    const card = await mount();
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    const heard = (spy: typeof added | typeof removed) =>
      spy.mock.calls.filter(([type]) => type === 'resize').length;
    card.requestUpdate();
    card.remove();
    await card.updateComplete;
    expect(heard(removed) - heard(added)).toBe(1);
    widen(390);
    document.body.append(card);
    await come(card);
    expect(drawn(card)).toHaveLength(8);
    widen(1000);
    await settle(card, 40);
    expect(drawn(card).length).toBeGreaterThan(8);
    vi.restoreAllMocks();
  });

  it.each([
    ['at full size', {}, (made: Card) => (made.overlayFrame = { close: () => {}, hidden: [] })],
    ['in a panel it fills', { card_height: undefined }, (made: Card) => (made.layout = 'panel')],
  ])('goes on %s, with no page behind it', async (_name, own, before) => {
    widen(390);
    const card = await mount(own, before);
    await come(card);
    expect(drawn(card).length).toBeGreaterThan(8);
    expect(area(card).hasAttribute('data-goes-on')).toBe(true);
  });
});

describe('the way the days come in', () => {
  it.each(['list', 'summary'])(
    'leads where slow ones do with turns asked for while another is under way: %s',
    async (mode) => {
      recordArrivals();
      if (mode === 'summary') size.row = 0;
      const card = await mount({ agenda: { mode } });
      await come(card);
      const top = () => Object.keys(inView(card))[0];
      const tops = [top()];
      for (let turns = 0; turns < 2; turns += 1) {
        await turn(card, 2);
        await landed(card);
        tops.push(top());
      }
      const press = async (segment: 0 | 2) => {
        root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[segment].click();
        await settle(card, 60);
      };
      for (const segment of [0, 0] as const) await press(segment);
      await landed(card);
      expect(top()).toBe(tops[0]);
      for (const segment of [2, 0, 2, 2] as const) await press(segment);
      await landed(card);
      expect(top()).toBe(tops[2]);
    },
  );

  it.each(['list', 'summary'])(
    'has the page after the one it goes to drawn before it is there, for a next turn: %s',
    async (mode) => {
      recordArrivals();
      if (mode === 'summary') size.row = 0;
      const card = await mount({ agenda: { mode } });
      await come(card);
      const view = Object.keys(inView(card)).length;
      root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[2].click();
      await settle(card, 60);
      const { _going: goal, _list: list } = (
        card as unknown as { _daysRun: { _going: string; _list: { turns: boolean } } }
      )._daysRun;
      const drawn = [...root(card).querySelectorAll<HTMLElement>('.days-part')].map(
        (each) => each.dataset.day,
      );
      expect(list.turns).toBe(true);
      expect(drawn.length - drawn.indexOf(goal)).toBeGreaterThanOrEqual(1.75 * view);
    },
  );

  /** Picks a day in the date picker. */
  async function pick(card: Card, day: string): Promise<void> {
    pickHeadingDay(card, day);
    await settle(card, SETTLED);
  }

  it.each(['list', 'summary'])(
    'is from above where they lie before what is shown, else from below: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      const arrived = recordArrivals();
      const card = await mount({ agenda: { mode } });
      await come(card);
      for (const segment of [2, 2, 2, 2] as const) await turn(card, segment);
      await landed(card);
      // Those are drawn already, and slide.
      expect([...new Set(arrived())]).toEqual(['days-part from below']);
      await turn(card, 1);
      expect(arrived()).toEqual(['content-container from above']);
      for (const segment of [0, 0, 0, 0] as const) await turn(card, segment);
      await landed(card);
      expect([...new Set(arrived())]).toEqual(['days-part from above']);
      await turn(card, 1);
      expect(arrived()).toEqual(['content-container from below']);
    },
  );

  it.each(['list', 'summary'])(
    'is the same for a date that is picked, and for Home from there: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      const arrived = recordArrivals();
      const card = await mount({ agenda: { mode } });
      await come(card);
      // Picked right after Home, while that is still being confirmed.
      await turn(card, 0);
      await landed(card);
      await turn(card, 1);
      expect(
        (card._pages as unknown as { _homeConfirming: unknown })._homeConfirming,
      ).toBeDefined();
      arrived();
      await pick(card, '2026-09-09');
      expect(arrived()).toEqual(['content-container from below']);
      await turn(card, 1);
      expect(arrived()).toEqual(['content-container from above']);
      await pick(card, '2026-03-04');
      expect(arrived()).toEqual(['content-container from above']);
      await turn(card, 1);
      expect(arrived()).toEqual(['content-container from below']);
    },
  );

  it('is by what is on screen while other days are still on their way', async () => {
    const arrived = recordArrivals();
    const card = await mount();
    await come(card);
    await pick(card, '2026-03-04');
    held = new Promise(() => {});
    await pick(card, '2026-09-09');
    arrived();
    await turn(card, 1);
    expect(Object.keys(inView(card))[0]).toBe('2026-06-17');
    expect(arrived()).toEqual(['content-container from below']);
  });

  it.each(['list', 'summary'])(
    'is that of the arrow on a phone, where others take their place: %s',
    async (mode) => {
      if (mode === 'summary') size.row = 0;
      const arrived = recordArrivals();
      widen(390);
      const card = await mount({ agenda: { mode } });
      await come(card);
      for (let press = 0; press < 5; press += 1) await turn(card, 2);
      expect([...new Set(arrived())]).toEqual(['content-container from below']);
      await turn(card, 1);
      expect(arrived()).toEqual(['content-container from above']);
      await turn(card, 0);
      expect(arrived()).toEqual(['content-container from above']);
      await turn(card, 1);
      expect(arrived()).toEqual(['content-container from below']);
    },
  );

  it('is the arrow’s after a swipe, and an arrow goes on from there', async () => {
    const arrived = recordArrivals();
    const card = await mount();
    await come(card);
    const at: unknown[] = [];
    for (const press of [() => turn(card, 2), () => turn(card, 2)]) {
      await press();
      await landed(card);
      at.push(inView(card));
    }
    const other = await mount();
    await come(other);
    arrived();
    swipeAcross(area(other), 500, 330);
    await landed(other);
    expect(inView(other)).toEqual(at[0]);
    expect([...new Set(arrived())]).toEqual(['days-part from below']);
    await turn(other, 2);
    await landed(other);
    expect(inView(other)).toEqual(at[1]);
    expect(at[0]).not.toEqual(at[1]);
  });

  it('is the arrow’s as well from Summary’s “+N more”', async () => {
    const goes = async (turns: (card: Awaited<ReturnType<typeof mount>>) => unknown) => {
      const card = await mount({ agenda: { mode: 'summary' } });
      await come(card);
      const was = inView(card);
      await turns(card);
      await landed(card);
      expect(inView(card)).not.toEqual(was);
      return inView(card);
    };
    const swiped = await goes((card) =>
      swipeAcross(area(card).querySelector('.summary-more')!, 500, 330),
    );
    expect(swiped).toEqual(await goes((card) => turn(card, 2)));
  });

  it('is none for who wants less motion', async () => {
    const arrived = recordArrivals(true);
    const card = await mount();
    await come(card);
    for (const segment of [2, 2, 2, 1, 0, 0, 0, 1] as const) await turn(card, segment);
    expect(arrived()).toEqual([]);
    expect(Object.entries(inView(card))[0]).toEqual(['2026-06-17', 0]);
  });
});

describe('a day read on into', () => {
  const titleAt = (card: Card) => {
    const rows = [...area(card).querySelectorAll<HTMLElement>('.day-table tr')];
    const row = rows.find((each) => each.getBoundingClientRect().top >= 0)!;
    return [
      row.querySelector('.event-title')!.textContent!.trim(),
      row.getBoundingClientRect().top,
    ];
  };
  const ben = (hour: number, minute: number) => ({
    summary: `Ben ${hour}:${minute}`,
    uid: `ben ${hour}:${minute}`,
    start: { dateTime: new Date(2026, 5, 17, hour, minute).toISOString() },
    end: { dateTime: new Date(2026, 5, 17, hour, 55).toISOString() },
  });
  /** Has Ben have these that day. */
  const gets = (...events: object[]) => {
    more = (from, to) => (from <= '2026-06-17' && to > '2026-06-17' ? events : []);
  };
  const topIn = (card: Card, title: string) =>
    [...area(card).querySelectorAll('.day-table tr')]
      .find((row) => row.querySelector('.event-title')?.textContent?.trim() === title)!
      .getBoundingClientRect().top;

  it('keeps the event read where it stands as more come in over it', async () => {
    many = (date) => (date === '2026-06-17' ? 14 : 1);
    const card = await mount();
    await come(card);
    await scroll(card, 170);
    const was = titleAt(card);
    expect(was[0]).toBe('2026-06-17 5');
    gets(ben(8, 10), ben(8, 20));
    await card.refreshEvents();
    await landed(card);
    expect(area(card).textContent).toContain('Ben 8:10');
    expect(titleAt(card)).toEqual(was);
  });

  it.each(['list', 'summary'])(
    'does where a press opens no event, as where it does: %s',
    async (mode) => {
      many = (date) => (date === '2026-06-17' ? 14 : 1);
      if (mode === 'summary') Object.assign(size, { row: 0, line: 50 });
      const card = await mount({
        agenda: { mode, ...(mode === 'summary' && { summary: { lines: 0 } }) },
        event_tap_action: { action: 'none' },
      });
      await come(card);
      await scroll(card, 170);
      expect(area(card).querySelector('.event-interactive')).toBeNull();
      const drawn = mode === 'summary' ? '.summary-line > *' : '.day-table tr';
      const entry = (title: string) =>
        [...area(card).querySelectorAll(drawn)].find((each) =>
          new RegExp(`${title}(?!\\d)`).test(each.textContent!),
        )!;
      const read = Array.from({ length: 14 }, (_, at) => `2026-06-17 ${at + 1}`).find(
        (title) => entry(title).getBoundingClientRect().top >= 0,
      )!;
      const was = entry(read).getBoundingClientRect().top;
      gets(ben(8, 10), ben(8, 20));
      await card.refreshEvents();
      await landed(card);
      expect(area(card).textContent).toContain('Ben 8:10');
      expect(entry(read).getBoundingClientRect().top).toBe(was);
    },
  );

  const settles = (card: Card) =>
    (card as unknown as { _daysRun: { _list: { scrolls: boolean } } })._daysRun._list.scrolls;

  it('does right after › is there, though the scroll has not settled, and stays there', async () => {
    many = (date) => (date === '2026-06-17' ? 24 : 1);
    const card = await mount();
    await come(card);
    root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[2].click();
    await settle(card, 40);
    expect(settles(card)).toBe(true);
    const was = titleAt(card);
    expect(was[0]).not.toBe('2026-06-17 1');
    gets(ben(8, 10), ben(8, 20));
    await card.refreshEvents();
    await settle(card);
    expect(area(card).textContent).toContain('Ben 8:10');
    expect(titleAt(card)).toEqual(was);
    await settle(card, SETTLED);
    expect(settles(card)).toBe(false);
    expect(titleAt(card)).toEqual(was);
  });

  it('keeps the next one there where that is gone', async () => {
    many = (date) => (date === '2026-06-17' ? 14 : 1);
    gets(ben(12, 5));
    const card = await mount();
    await come(card);
    await scroll(card, 240);
    expect(titleAt(card)[0]).toBe('Ben 12:5');
    const was = topIn(card, '2026-06-17 6');
    gets(ben(8, 10), ben(8, 20));
    await card.refreshEvents();
    await landed(card);
    expect(area(card).textContent).not.toContain('Ben 12:5');
    expect(topIn(card, '2026-06-17 6')).toBe(was);
  });

  it('stays at its own start as they do', async () => {
    many = (date) => (date === '2026-06-17' ? 14 : 1);
    const card = await mount();
    await come(card);
    gets(ben(8, 10), ben(8, 20));
    await card.refreshEvents();
    await landed(card);
    expect(Object.entries(inView(card))[0]).toEqual(['2026-06-17', 0]);
  });

  it('comes back to the foot of the days by › after ‹', async () => {
    many = (date) => ({ '2026-06-17': 14, '2026-06-18': 2, '2026-06-19': 1 })[date] ?? 5;
    widen(390);
    size.area = 220;
    const card = await mount({ days_to_show: 3 });
    await come(card);
    await scroll(card, area(card).scrollHeight);
    const foot = [area(card).scrollTop, inView(card)];
    await turn(card, 0);
    expect(area(card).scrollTop).toBeLessThan(foot[0] as number);
    await turn(card, 2);
    expect([area(card).scrollTop, inView(card)]).toEqual(foot);
  });
});

describe('a card without a toolbar', () => {
  it.each(['list', 'summary'])('scrolls on, and has a way back once away: %s', async (mode) => {
    if (mode === 'summary') size.row = 0;
    const card = await mount({ toolbar: { show: false }, agenda: { mode } });
    expect([runs(card), back(card)]).toEqual([true, null]);
    await come(card);
    await scroll(card, 480);
    expect(back(card)!.textContent!.replace(/\s+/g, ' ').trim()).toBe('↑ Today');
    back(card)!.click();
    await settle(card, SETTLED);
    expect(back(card)).toBeNull();
    expect(Object.entries(inView(card))[0]).toEqual(['2026-06-17', 0]);
    await scroll(card, -480);
    expect(back(card)!.textContent).toContain('↓');
  });

  it.each(['list', 'summary'])('hands the days the focus its way back had: %s', async (mode) => {
    if (mode === 'summary') size.row = 0;
    const card = await mount({ toolbar: { show: false }, agenda: { mode } });
    await come(card);
    await scroll(card, 480);
    back(card)!.focus();
    back(card)!.click();
    await settle(card, SETTLED);
    expect(back(card)).toBeNull();
    expect(root(card).activeElement).toBe(area(card));
  });

  it('keeps pages where its way back would leave the days no room', async () => {
    size.area = 60;
    const bare = await mount({ toolbar: { show: false } });
    expect(runs(bare)).toBe(false);
    const card = await mount();
    expect(runs(card)).toBe(true);
    size.area = 90;
    window.dispatchEvent(new Event('resize'));
    await settle(bare, 20);
    expect(runs(bare)).toBe(true);
  });

  it('counts a day read on as away, and one with arrows has them alone', async () => {
    many = () => 7;
    const bare = await mount({ toolbar: { show: false } });
    await scroll(bare, 120);
    expect(Object.keys(inView(bare))[0]).toBe('2026-06-17');
    expect(back(bare)!.textContent).toContain('↑');
    const card = await mount();
    await scroll(card, 120);
    expect(back(card)).toBeNull();
  });
});

describe('a List that keeps pages', () => {
  it('does in a panel as tall as its days, and goes on in one it fills by itself', async () => {
    const inPanel = (height?: string) =>
      mount({ card_height: height }, (made) => (made.layout = 'panel'));
    const old = await inPanel('auto');
    expect(runs(old)).toBe(false);
    expect(haCard(old).style.height).toBe('');
    const card = await inPanel();
    expect(runs(card)).toBe(true);
    expect(haCard(card).style.height).toContain('100svh');
  });

  it.each([
    ['no height', { card_height: 'auto' }],
    ['a height that is only a most', { card_height: undefined, card_max_height: '500px' }],
    ['`off`', { scroll: 'off' }],
    ['events skipped', { skip_first_events: 1 }],
    ['the latest day first', { event_order: 'latest_first' }],
    ['as many days while compact as a page has', { agenda: { compact_days_to_show: 4 } }],
    ['more days while compact than that', { agenda: { compact_days_to_show: 9 } }],
    [
      'a calendar’s own limit',
      { profiles: [{ calendars: [{ entity: 'calendar.anna', compact_events_to_show: 3 }] }] },
    ],
  ])('does with %s', async (_name, more) => {
    const card = await mount(more);
    expect(runs(card)).toBe(false);
    expect(area(card).querySelector('.days-run')).toBeNull();
    expect(back(card)).toBeNull();
  });
});

it('draws Column List’s days as well where it has no room for columns', async () => {
  size.width = 380;
  const card = await mount({ agenda: { mode: 'column_list' } });
  expect(runs(card)).toBe(true);
  expect(area(card).querySelector('.list-columns')).toBeNull();
});
