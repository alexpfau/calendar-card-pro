/**
 * Agenda's List as it fills a height it is given and scrolls on through the days (`scroll`), on the card
 * itself: which cards do, who draws the list where Column List may, how ‹ and › go through a day taller than
 * the card, what a day keeps of what it says on a page, and the way back on a card without a toolbar.
 *
 * What it has in common with a Summary that scrolls on is `summary-run-card.test.ts`'s.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOut, resetSize, size, topOf } from './helpers/summary-run-layout';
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
  readonly _pages: { pageRequested: string | null };
}

/** Wednesday, June 17, 2026. */
const NOW = new Date(2026, 5, 17, 6, 0);
const SETTLED = 220;
const LANDED = 600;

const pad = (part: number) => String(part).padStart(2, '0');
const keyOf = (day: Date) =>
  `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

/** How many events a day has, an hour each from 8:00 on. */
let many: (date: string) => number = () => 1;
let asked: string[] = [];
/** What lasts all day, by its first day and the one after its last. */
let trips: Array<[string, string]> = [];
let restore = () => {};

const hass = () => ({
  states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} } },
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
    const events: unknown[] = trips
      .filter(([first, end]) => end > keyOf(day) && first < keyOf(to))
      .map(([first, end]) => ({
        summary: 'Trip',
        uid: first,
        location: 'Cabin',
        start: { date: first },
        end: { date: end },
      }));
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

type More = Record<string, unknown> & { agenda?: object };

/** A List of rows 50 px high, in an area of 400 px, whose events are drawn. */
async function mount(more: More = {}, before: (card: Card) => void = () => {}): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro-dev',
    config_version: 8,
    profiles: [{ calendars: ['calendar.anna'] }],
    view: 'agenda',
    days_to_show: 4,
    card_height: '500px',
    toolbar: { show: true, view_switcher: false },
    ...more,
    agenda: { mode: 'list', ...more.agenda },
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

/** Somebody's finger or pointer comes to the card. */
async function come(card: Card): Promise<void> {
  haCard(card).dispatchEvent(new Event('pointerenter'));
  await settle(card, 60);
}

/** The days in view, each with how far under the area's top it stands. */
function inView(card: Card): Record<string, number> {
  const { scrollTop } = area(card);
  const heightOf = (part: Element) =>
    size.row > 0 ? part.querySelectorAll('.day-table tr').length * size.row : size.day;
  return Object.fromEntries(
    parts(card)
      .map((part) => [part, Math.round(topOf(part) - scrollTop)] as const)
      .filter(([part, top]) => top + heightOf(part) > 1 && top < size.area - 1)
      .map(([part, top]) => [part.dataset.day!, top]),
  );
}

async function scroll(card: Card, by: number): Promise<void> {
  const box = area(card);
  const steps = Math.ceil(Math.abs(by) / 200);
  for (let step = 0; step < steps; step += 1) {
    box.dispatchEvent(new Event('wheel'));
    box.scrollTop += by / steps;
    box.dispatchEvent(new Event('scroll'));
    await settle(card);
  }
  await settle(card, LANDED);
}

/** Presses ‹ (0) or › (2). */
async function turn(card: Card, segment: 0 | 2): Promise<void> {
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

  it('keeps the row it was going to where a browser stops short of it', async () => {
    many = (date) => (date === '2026-06-17' ? 30 : 1);
    const card = await mount();
    await come(card);
    await turn(card, 2);
    const box = area(card);
    let into = 0;
    vi.spyOn(box, 'scrollTo').mockImplementationOnce(((to: ScrollToOptions) => {
      into = to.top! - topOf(parts(card).find((part) => part.dataset.day === '2026-06-17')!);
      box.scrollTop = to.top! - 40;
    }) as typeof box.scrollTo);
    await turn(card, 2);
    await settle(card, LANDED);
    expect(into).toBeGreaterThan(200);
    expect(inView(card)['2026-06-17']).toBe(-Math.round(into));
  });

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
});

describe('a phone', () => {
  it('has the list end with its page, which hands a finger on, and ‹ › go on from there', async () => {
    widen(390);
    const card = await mount();
    expect(runs(card)).toBe(false);
    expect(area(card).hasAttribute('data-goes-on')).toBe(false);
    expect(area(card).querySelectorAll('.day-table')).toHaveLength(4);
    await turn(card, 2);
    expect(card._pages.pageRequested).toBe('2026-06-21');
  });

  it('has it go on in a panel the card fills, which has no page behind it', async () => {
    widen(390);
    const inPanel = async (more: More) =>
      runs(await mount(more, (made) => (made.layout = 'panel')));
    expect(await inPanel({ card_height: undefined })).toBe(true);
    expect(await inPanel({ card_height: undefined, agenda: { mode: 'summary' } })).toBe(true);
    // As tall as its days, or as its author wrote, it leaves the finger to the page.
    expect(await inPanel({ card_height: 'auto' })).toBe(false);
    expect(await inPanel({ card_height: '900px' })).toBe(false);
    expect(await inPanel({ card_height: undefined, card_max_height: '500px' })).toBe(false);
  });

  it('has a Summary fill its height and go on', async () => {
    widen(390);
    size.row = 0;
    const card = await mount({ days_to_show: 3, agenda: { mode: 'summary' } });
    expect(runs(card)).toBe(true);
    expect(Object.keys(inView(card)).length).toBeGreaterThan(5);
  });

  it('is told as the window becomes one, and as it is none any more', async () => {
    const card = await mount();
    expect(runs(card)).toBe(true);
    widen(390);
    await settle(card, 20);
    expect(runs(card)).toBe(false);
    widen(1000);
    await settle(card, 20);
    expect(runs(card)).toBe(true);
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
    await settle(card, 20);
    expect(runs(card)).toBe(false);
    widen(1000);
    await settle(card, 20);
    expect(runs(card)).toBe(true);
    vi.restoreAllMocks();
  });

  it('scrolls on at full size, with no page behind it', async () => {
    widen(390);
    const card = await mount({}, (made) => (made.overlayFrame = { close: () => {}, hidden: [] }));
    expect(runs(card)).toBe(true);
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
  const laneOf = (name: string) => ({ name, calendars: ['calendar.anna'] });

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
    ['lanes', { agenda: { list: { lanes: true } }, profiles: ['Anna', 'Ben'].map(laneOf) }],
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
