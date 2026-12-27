/**
 * List in columns on the card itself (`agenda.list.columns`): when the days stand beside each
 * other, that they are measured and drawn before anything is painted, how they scroll and page, the
 * keys, what stays where it was as they move, and that a card without the line knows nothing of it.
 *
 * happy-dom lays nothing out, so this file does (`layOut`): every item is as tall as its title says,
 * a day's date 50px, and the card as wide and as tall as the test asks. Which day goes in which
 * column for such heights is `list-columns.test.ts`'s; how it looks was checked in Chromium and
 * WebKit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { computesBackground, fakeCanvas } from './helpers/fake-canvas';
import { pushed } from './helpers/todo-fakes';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import * as EventUtils from '../src/utils/events';
import * as Loader from '../src/utils/todos-loader';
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

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  layout?: string;
  readonly updateComplete: Promise<boolean>;
  fitToWidth(width: number): void;
  updateEvents(force?: boolean): Promise<void>;
  requestUpdate(): void;
}

//-----------------------------------------------------------------------------
// A LAYOUT
//-----------------------------------------------------------------------------

/** The card's sizes, what stands on it but the events area, and how far the page is scrolled. */
const size = { width: 960, height: 600, chrome: 100, button: 0, screen: 600, scrolled: 0 };

const rect = (top: number, height: number, width = 0): DOMRect =>
  ({ top, bottom: top + height, left: 0, right: width, x: 0, y: top, width, height }) as DOMRect;

/** An item's height: the number its title ends with, or 50px. */
const heightOf = (row: Element): number =>
  Number(row.querySelector('.event-title')?.textContent?.match(/@(\d+)/)?.[1] ?? 50);

const isRow = (row: Element) => !row.classList.contains('event-gap-row');
const rowsIn = (within: Element) => [...within.querySelectorAll('tr')].filter(isRow);

/** How far down the screen a row stands: under the rows of its column, or of the whole list. */
function topOf(row: Element): number {
  let top = size.chrome - size.scrolled;
  let box = row.closest('.list-part');
  for (const each of rowsIn(box!)) {
    if (each === row) break;
    top += heightOf(each);
  }
  while ((box = box!.previousElementSibling) && !box.matches('.list-break')) {
    top += rowsIn(box).reduce((sum, each) => sum + heightOf(each), 0);
  }
  return top;
}

/** Lays the card out until the returned function is called. */
function layOut(): () => void {
  const element = HTMLElement.prototype;
  const any = Element.prototype;
  const kept = (
    [
      [element, 'offsetWidth'],
      [element, 'offsetHeight'],
      [element, 'clientWidth'],
      [element, 'scrollWidth'],
      [any, 'getBoundingClientRect'],
      [any, 'scrollTo'],
    ] as const
  ).map(([on, name]) => ({ on, name, was: Object.getOwnPropertyDescriptor(on, name) }));
  const get = (on: object, name: string, value: (this: HTMLElement) => number) =>
    Object.defineProperty(on, name, { configurable: true, get: value });
  const isArea = (each: Element) => each.classList.contains('content-container');
  get(element, 'offsetWidth', function () {
    return size.width;
  });
  get(element, 'offsetHeight', function () {
    if (this.localName === 'ha-card') return size.height;
    if (isArea(this)) {
      // With what the stylesheet has it keep under its content.
      const under = this.closest('.list-in-columns') ? 12 : 1;
      const row = this.closest('ha-card')!.querySelector('.mode-button') ? size.button : 0;
      return size.height - size.chrome - row + under;
    }
    return this.style.position === 'fixed' ? size.screen : 0;
  });
  get(element, 'clientWidth', function () {
    if (!isArea(this)) return 0;
    return size.width - (this.querySelector('.list-columns.beside') ? 0 : 24);
  });
  get(element, 'scrollWidth', function () {
    const list = isArea(this) ? this.querySelector<HTMLElement>('.list-columns') : null;
    return (list && parseFloat(list.style.width)) || 0;
  });
  any.getBoundingClientRect = function (this: Element) {
    if (this.matches('.list-columns')) return rect(size.chrome - size.scrolled, 0, size.width);
    if (this.matches('.content-container')) return rect(size.chrome - size.scrolled, 5000);
    if (this.matches('.list-part tr')) return rect(topOf(this), isRow(this) ? heightOf(this) : 0);
    if (this.matches('.day-table')) {
      return rect(
        0,
        rowsIn(this).reduce((sum, row) => sum + heightOf(row), 0),
      );
    }
    if (this.matches('.date-column *')) return rect(0, 46);
    // Read by what it holds, a row is 8px taller than read as one, as rounding can have it a little:
    // where that decides, the days stay as they are drawn (`MOST_PASSES`).
    if (this.matches('.day-table td *')) return rect(0, heightOf(this.closest('tr')!));
    return rect(0, 0);
  };
  any.scrollTo = function (this: Element, to?: unknown) {
    this.scrollLeft = (to as ScrollToOptions).left ?? 0;
    this.dispatchEvent(new Event('scroll'));
  };
  return () =>
    kept.forEach(({ on, name, was }) =>
      was ? Object.defineProperty(on, name, was) : Reflect.deleteProperty(on, name),
    );
}

//-----------------------------------------------------------------------------
// A CARD
//-----------------------------------------------------------------------------

/** Wednesday, June 17, 2026. */
const NOW = new Date(2026, 5, 17, 6, 0);

/** Items a day by its date in June: how many, each 50px, or their titles. */
let june: Record<number, number | string[]> = {};
/** The same of a second calendar. */
let ben: typeof june = {};
/** The second one's trips, by their first day and the one after their last. */
let trips: Array<readonly [from: number, to: number]> = [];
/** To-dos due on the 17th, by title. */
let due: string[] = [];
let restore = () => {};

const events = (of = june): Types.CalendarEventData[] =>
  Object.entries(of).flatMap(([day, items]) =>
    (typeof items === 'number' ? Array.from({ length: items }, (_, at) => `${day}-${at}`) : items)
      // What stands after a ~ was edited in later, which leaves an event its id and its time.
      .map((summary, index) => ({ summary, uid: summary.split('~')[0], index }))
      .map(({ summary, uid, index }) => ({ summary, uid, at: Number(uid.split('-')[1] ?? index) }))
      .map(({ summary, uid, at }) => ({
        summary,
        uid,
        start: { dateTime: new Date(2026, 5, Number(day), 8, at).toISOString() },
        end: { dateTime: new Date(2026, 5, Number(day), 9, at).toISOString() },
      })),
  );

const tripEvents = (): Types.CalendarEventData[] =>
  trips.map(([from, to]) => ({
    summary: `Trip ${from}`,
    uid: `Trip ${from}`,
    start: { date: `2026-06-${String(from).padStart(2, '0')}` },
    end: { date: `2026-06-${String(to).padStart(2, '0')}` },
  }));

const hass = () => ({
  states: Object.fromEntries(
    ['calendar.anna', 'calendar.ben', 'todo.chores'].map((id) => [
      id,
      { entity_id: id, state: 'off', attributes: { supported_features: 127 } },
    ]),
  ),
  connection: {
    connected: true,
    subscribeMessage: async (heard: (message: unknown) => void, { type }: { type: string }) => {
      if (type !== 'todo/item/subscribe') throw { code: 'unknown_command' };
      heard({ items: due.map((title) => pushed(title, title, { due: '2026-06-17' })) });
      return () => undefined;
    },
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
    const [from, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    const moment = ({ dateTime, date }: Types.CalendarEventData['start']) =>
      new Date(dateTime ?? `${date}T00:00`);
    const own = path.includes('calendar.ben') ? [...events(ben), ...tripEvents()] : events(june);
    return own.filter(({ start, end }) => moment(end) > from && moment(start) < to);
  },
  localize: (key: string) => key,
});

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

/** Draws the card again at the size it has now. */
async function redraw(card: CardUnderTest): Promise<void> {
  card.requestUpdate();
  await settle(card);
}

/** Two people side by side. */
const LANES = {
  lanes: true,
  profiles: [
    { name: 'Anna', calendars: ['calendar.anna'] },
    { name: 'Ben', calendars: ['calendar.ben'] },
  ],
};

const CONFIG = {
  type: 'custom:calendar-card-pro-dev',
  config_version: 8,
  profiles: [{ calendars: ['calendar.anna'] }],
  days_to_show: 4,
  event_gap: 0,
  toolbar: { show: true },
};

async function mount(
  list: unknown = { columns: 'auto' },
  more: object = {},
): Promise<CardUnderTest> {
  localStorage.clear();
  return mountAgain(list, more);
}

/** Mounts a card on a device that keeps what was chosen before. */
async function mountAgain(list: unknown, more: object = {}): Promise<CardUnderTest> {
  EventUtils.clearPageStore();
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({
    ...CONFIG,
    ...(list === undefined ? {} : { agenda: { list } }),
    ...more,
  });
  card.hass = hass();
  document.body.append(card);
  await settle(card);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const all = (card: CardUnderTest, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const area = (card: CardUnderTest) => $(card, '.content-container')!;

/** The columns as drawn: each day's number and items, `*` where it goes on. */
function columns(card: CardUnderTest): string[] {
  const drawn: string[][] = [[]];
  for (const each of $(card, '.list-columns')!.children) {
    if (each.classList.contains('list-break')) drawn.push([]);
    if (!each.classList.contains('list-part')) continue;
    const goesOn = each.querySelector('.date-again') ? '*' : '';
    drawn[drawn.length - 1].push(
      `${each.querySelector('.day')!.textContent!.trim()}${goesOn}:${rowsIn(each).length}`,
    );
  }
  return drawn.map((parts) => parts.join(' '));
}

/** What runs the card's columns, if anything does. */
const controller = (card: CardUnderTest) =>
  (
    card as unknown as {
      _listColumns?: { active: boolean; refit(): void; _layout: { inView: number } | null };
    }
  )._listColumns;

const beside = (card: CardUnderTest) => $(card, '.list-columns')!.classList.contains('beside');

/** Picks a row of the menu beside the date, which the caller opened. */
async function pick(card: CardUnderTest, mode: string): Promise<void> {
  $(card, `[data-mode="${mode}"]`)!.click();
  await settle(card);
}

/** Presses ‹ (0), the home button (1) or › (2). */
async function turn(card: CardUnderTest, segment: 0 | 1 | 2): Promise<void> {
  all(card, '.date-navigation-segment')[segment].click();
  await settle(card);
}

/** Presses a key on the events area. Returns whether the card took it. */
async function press(card: CardUnderTest, key: string, more: KeyboardEventInit = {}) {
  const ev = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...more,
  });
  area(card).dispatchEvent(ev);
  await settle(card);
  return ev.defaultPrevented;
}

/** Two columns that scroll: their width, and from one to the next. */
const WIDTH = (960 - 8 - 2 * 16 - 48) / 2;
const STEP = WIDTH + 16;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  Object.assign(size, {
    width: 960,
    height: 600,
    chrome: 100,
    button: 0,
    screen: 600,
    scrolled: 0,
  });
  june = { 17: 4, 18: 3, 19: 2, 20: 3 };
  ben = {};
  trips = [];
  due = [];
  restore = layOut();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  restore();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

//-----------------------------------------------------------------------------

describe('a card without the line', () => {
  it.each([undefined, {}, { columns: 1 }])('draws one column as before (%j)', async (list) => {
    const card = await mount(list ?? undefined, list ? {} : { agenda: undefined });
    expect($(card, '.list-columns')).toBeNull();
    expect(all(card, '.content-container > .day-table')).toHaveLength(4);
    expect($(card, 'ha-card')!.className).not.toMatch(/columns/);
    // Only a menu that could offer them asks whether they would fit.
    expect(controller(card)?.active ?? false).toBe(false);
  });

  it('is one again once the line is taken away, a panel’s height with it', async () => {
    const card = await mount();
    card.layout = 'panel';
    await redraw(card);
    // As the card hands it to its style, which happy-dom does not clear again.
    const height = () =>
      (card as unknown as { _cardSize(view: string): { height?: string } })._cardSize('list')
        .height;
    for (const list of [{}, { columns: 1 }]) {
      card.setConfig({ ...CONFIG, agenda: { list: { columns: 'auto' } } });
      await settle(card);
      expect(beside(card)).toBe(true);
      expect(height()).toContain('100svh');
      card.setConfig({ ...CONFIG, agenda: { list } });
      await settle(card);
      expect($(card, '.list-columns')).toBeNull();
      expect(height()).toBeUndefined();
      expect(controller(card)?.active ?? false).toBe(false);
    }
  });

  it('is Summary, whatever List says of its columns', async () => {
    const agenda = { mode: 'summary', list: { columns: 2 } };
    const card = await mount(undefined, { agenda });
    expect($(card, '.summary-day')).not.toBeNull();
    expect($(card, '.list-columns')).toBeNull();
    expect(controller(card)?.active).toBe(false);
  });

  it('is Day Cards until a viewer picks List in Columns', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const agenda = { mode: 'day_cards', modes: ['list', 'day_cards'], list: { columns: 2 } };
    const card = await mount(undefined, { agenda });
    card.fitToWidth(size.width);
    await settle(card);
    expect($(card, '.list-columns')).toBeNull();
    $(card, '.mode-button[aria-haspopup]')!.click();
    await settle(card);
    await pick(card, 'list_columns');
    expect(columns(card)).toEqual(['17:9', '18:9', '19:9', '20:9']);
    await pick(card, 'day_cards');
    expect($(card, '.list-columns')).toBeNull();
    // List is one column, whatever the author's line says of the other row.
    await pick(card, 'list');
    expect(beside(card)).toBe(false);
  });

  it.each([
    ['one column kept', { columns: 1 }, {}],
    ['no menu', {}, { toolbar: { show: true, view_switcher: false } }],
    ['no toolbar', {}, { toolbar: undefined }],
  ])('asks nothing with %s', async (_name, list, more) => {
    expect(controller(await mount(list, more))).toBeUndefined();
  });

  it('is every card so far', () => expect(DEFAULT_CONFIG.list).toBeUndefined());

  describe('the menu’s row', () => {
    const openMenu = async (card: CardUnderTest) => {
      card.fitToWidth(size.width);
      await settle(card);
      $(card, '.mode-button[aria-haspopup]')?.click();
      await settle(card);
    };
    /** The menu's rows for the list: which are there, and which is checked. */
    const rows = (card: CardUnderTest) =>
      all(card, '.mode-menu [data-mode^="list"]').map(
        (row) => (row.getAttribute('aria-checked') === 'true' ? '✓' : '') + row.dataset.mode,
      );
    const IN_COLUMNS = ['list', '✓list_columns'];
    const IN_ONE = ['✓list', 'list_columns'];
    const missing = (card: CardUnderTest) =>
      all(card, '.mode-menu > .mode-note').map((note) => note.textContent);
    const lanesSwitch = (card: CardUnderTest) =>
      $(card, '[data-switch="lanes"]')?.getAttribute('aria-checked');
    const lanesDrawn = (card: CardUnderTest) => $(card, '.lane-label') !== null;
    const flipLanes = async (card: CardUnderTest) => {
      $(card, '[data-switch="lanes"]')!.click();
      await settle(card);
    };
    const inColumns = (card: CardUnderTest) => $(card, '.list-columns.beside') !== null;
    const kept = (name: string): unknown => {
      const all = JSON.stringify({ ...localStorage }).replace(/\\"/g, '"');
      return all.match(new RegExp(`"${name}":\\{"value":([^,}]+)`))?.[1];
    };

    beforeEach(() => {
      localStorage.clear();
      june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    });

    it('draws auto on a card without the line, which draws nothing for it until then', async () => {
      const card = await mount({});
      await openMenu(card);
      expect(rows(card)).toEqual(IN_ONE);
      const row = $(card, '[data-mode="list_columns"]')!;
      expect(row.querySelector('.layout-menu-label')!.textContent).toBe(
        'List in ColumnsRuns on, column by column',
      );
      expect([row.getAttribute('role'), row.getAttribute('aria-label')]).toEqual([
        'menuitemradio',
        null,
      ]);
      expect(controller(card)!.active).toBe(false);
      await pick(card, 'list_columns');
      expect(rows(card)).toEqual(IN_COLUMNS);
      expect(columns(card)).toEqual(['17:9', '18:9', '19:9', '20:9']);
      expect($(card, '.mode-button')!.getAttribute('aria-label')).toBe('Mode: List in Columns');
      expect($(card, '.toolbar-range-text')!.textContent).toMatch(/^List in Columns, /);
      // Kept on this device, and off again as the card has it.
      expect(kept('columns')).toBe('"picked"');
      card.remove();
      const again = await mountAgain({});
      again.fitToWidth(size.width);
      await settle(again);
      expect(inColumns(again)).toBe(true);
      await pick(again, 'list');
      expect([rows(again), inColumns(again), kept('columns')]).toEqual([IN_ONE, false, undefined]);
      again.remove();
      expect(inColumns(await mountAgain({}))).toBe(false);
    });

    it('leaves the author’s columns for one, and never draws more than they allow', async () => {
      size.width = 1200;
      const card = await mount({ columns: 2 });
      await openMenu(card);
      expect(rows(card)).toEqual(IN_COLUMNS);
      const both = columns(card);
      await pick(card, 'list');
      expect([rows(card), inColumns(card), kept('columns')]).toEqual([IN_ONE, false, 'false']);
      await pick(card, 'list_columns');
      expect([rows(card), columns(card)]).toEqual([IN_COLUMNS, both]);
      // What the line says is no pick.
      expect(kept('columns')).toBeUndefined();
    });

    it('comes and goes with the room alone, as the columns do', async () => {
      for (const list of [{}, { columns: 'auto' }]) {
        Object.assign(size, { width: 560, height: 600, screen: 600 });
        const card = await mount(list);
        const there = async (sized: Partial<typeof size>) => {
          Object.assign(size, sized);
          // As the card hears of its own size, or the probe of the screen's.
          controller(card)!.refit();
          await settle(card);
          const offered = $(card, '[data-mode="list_columns"]') !== null;
          if ('columns' in list) expect(inColumns(card)).toBe(offered);
          return offered || missing(card)[0];
        };
        const wider = 'Needs a wider card: List in Columns';
        const taller = 'Needs a taller card: List in Columns';
        expect(await there({})).toBe(wider);
        expect(await there({ width: 621 })).toBe(wider);
        expect(await there({ width: 622 })).toBe(true);
        expect(await there({ width: 594 })).toBe(true);
        expect(await there({ width: 593 })).toBe(wider);
        expect(await there({ width: 960 })).toBe(true);
        expect(missing(card)).toEqual([]);
        expect(await there({ height: 390, screen: 390 })).toBe(taller);
        expect(await there({ height: 410, screen: 410 })).toBe(taller);
        expect(await there({ height: 420, screen: 420 })).toBe(true);
        expect(await there({ height: 410, screen: 410 })).toBe(true);
        card.remove();
      }
    });

    it.each([{}, { columns: 'auto' }])(
      'judges the room with the row its button takes, and settles (%j)',
      async (list) => {
        // 335px without the button, 295 with it, on a card that has it for the columns alone.
        Object.assign(size, { height: 370, screen: 370, chrome: 35, button: 40 });
        const agenda = { modes: ['list'], list };
        const card = await mount(undefined, { agenda, views: ['agenda'] });
        const asked = vi.spyOn(card, 'requestUpdate');
        await redraw(card);
        expect($(card, '.mode-button')).toBeNull();
        expect(asked.mock.calls.length).toBeLessThan(4);
        // Known by now, so a later look asks for nothing.
        asked.mockClear();
        controller(card)!.refit();
        await settle(card);
        expect(asked).not.toHaveBeenCalled();
        Object.assign(size, { height: 400, screen: 400 });
        controller(card)!.refit();
        await settle(card);
        expect($(card, '.mode-button')).not.toBeNull();
      },
    );

    it('hears of what grows above the days, and watches no row for it', async () => {
      const watched: Array<{ element: Element; heard: () => void }> = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(private readonly heard: () => void) {}
          observe(element: Element) {
            watched.push({ element, heard: this.heard });
          }
          unobserve() {}
          disconnect() {}
        },
      );
      Object.assign(size, { height: 430, screen: 430 });
      const card = await mount({}, { card_height: '430px' });
      expect(rows(card)).toEqual(IN_ONE);
      expect(watched.filter(({ element }) => element.closest('tr'))).toEqual([]);
      const areaMoved = async () => {
        for (const { element, heard } of watched) if (element === area(card)) heard();
        await settle(card);
      };
      // A font arrives late and the title takes another line, on a card of the same size.
      size.chrome += 40;
      await areaMoved();
      expect(rows(card)).toEqual(['✓list']);
      size.chrome -= 40;
      await areaMoved();
      expect(rows(card)).toEqual(IN_ONE);
    });

    it('keeps the page as it was read, and the way back from it', async () => {
      const card = await mount({ columns: 2, skip_first_events: 1 });
      await openMenu(card);
      const home = columns(card);
      await turn(card, 2);
      const rest = columns(card);
      expect(rest).not.toEqual(home);
      await pick(card, 'list');
      expect(inColumns(card)).toBe(false);
      await pick(card, 'list_columns');
      expect(columns(card)).toEqual(rest);
      await turn(card, 0);
      expect(columns(card)).toEqual(home);
    });

    it('stands before the lanes, which List has again', async () => {
      const { profiles } = LANES;
      for (const list of [{ lanes: true }, { lanes: true, columns: 'auto' }]) {
        const card = await mount(list, { profiles });
        await openMenu(card);
        expect([rows(card), lanesDrawn(card), lanesSwitch(card)]).toEqual([IN_ONE, true, 'true']);
        await pick(card, 'list_columns');
        expect([rows(card), inColumns(card), lanesDrawn(card)]).toEqual([IN_COLUMNS, true, false]);
        // No switch beside them, for lanes or for anything else.
        expect($(card, '.mode-switch')).toBeNull();
        const again = await mountAgain(list, { profiles });
        again.fitToWidth(size.width);
        await settle(again);
        expect([rows(again), lanesDrawn(again)]).toEqual([IN_COLUMNS, false]);
        again.remove();
        await pick(card, 'list');
        expect([rows(card), lanesDrawn(card), lanesSwitch(card)]).toEqual([IN_ONE, true, 'true']);
        // As its author starts it, so nothing is kept.
        expect([kept('columns'), kept('lanes.list')]).toEqual([undefined, undefined]);
        card.remove();
      }
    });

    it('leaves the filter’s chips their room, its name giving way to its pictogram', async () => {
      const laidOut = Element.prototype.getBoundingClientRect;
      const form = (button: HTMLElement) =>
        button.dataset.form === 'icon' ? 50 : button.textContent!.trim().length * 10;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const width = this.matches('calendar-card-pro-dev, .toolbar-heading')
          ? size.width
          : this.matches('.toolbar-month-probe, .date-navigation')
            ? 100
            : this.matches('.mode-button')
              ? form(this as HTMLElement)
              : this.matches('.legend-chips')
                ? 300
                : undefined;
        return width === undefined ? laidOut.call(this) : new DOMRect(0, 0, width, 24);
      });
      const drawn = async (width: number) => {
        size.width = width;
        const toolbar = { show: true, legend: 'chips' };
        const card = await mount({ columns: 2 }, { profiles: LANES.profiles, toolbar });
        await openMenu(card);
        const look = () => [
          $(card, '.legend-chips') !== null,
          $(card, '.toolbar-heading .mode-button')!.dataset.form,
        ];
        const inTwo = look();
        await pick(card, 'list');
        const inOne = look();
        card.remove();
        return { inTwo, inOne };
      };
      // Beside 200px for the date and the arrows, 300 for the chips and 150 for the whole name.
      expect(await drawn(649)).toEqual({ inTwo: [true, 'icon'], inOne: [true, 'full'] });
      expect(await drawn(650)).toEqual({ inTwo: [true, 'full'], inOne: [true, 'full'] });
    });

    /** What the menu says of columns on a card that opens in a mode, and what a pick of them draws. */
    const answer = async (mode: string, list: object, more: object, layout?: string) => {
      const card = await mount(undefined, { days_to_show: 4, agenda: { mode, list }, ...more });
      if (layout) card.layout = layout;
      await settle(card);
      await openMenu(card);
      const offered = $(card, '[data-mode="list_columns"]') !== null;
      const named = missing(card).some((note) => note!.includes('List in Columns'));
      if (offered) await pick(card, 'list_columns');
      const drawn = inColumns(card);
      card.remove();
      return { offered, named, drawn };
    };
    const YES = { offered: true, named: false, drawn: true };
    const NO = { offered: false, named: true, drawn: false };

    it.each<[limit: Record<string, string>, expected: typeof YES]>([
      [{}, YES],
      [{ max_height: '250px' }, NO],
      [{ height: '250px' }, NO],
      [{ max_height: '360px' }, YES],
      [{ height: '360px' }, YES],
      [{ max_height: '15em' }, NO],
      [{ height: '15em' }, NO],
      [{ max_height: '30em' }, YES],
    ])('is offered from every mode as List has it, with %j', async (limit, expected) => {
      Object.assign(size, { width: 1200 });
      for (const mode of ['list', 'day_cards', 'summary']) {
        for (const [where, list, more] of [
          ['on List', limit, {}],
          ['on the card', {}, limit],
        ] as const) {
          expect([mode, where, await answer(mode, list, more)]).toEqual([mode, where, expected]);
        }
      }
    });

    it.each<[limit: Record<string, string>, given: boolean, expected: typeof YES]>([
      [{ max_height: '30%' }, true, NO],
      [{ max_height: 'calc(30% + 200px)' }, true, YES],
      [{ max_height: '60%' }, true, YES],
      // Of a card as high as what it holds, a percentage is nothing.
      [{ max_height: '30%' }, false, YES],
      [{ height: '30%' }, false, YES],
    ])(
      'takes a percentage of a height the card is given, with %j',
      async (limit, given, expected) => {
        Object.assign(size, { width: 1200, height: 700 });
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
          this: HTMLElement,
        ) {
          return this.localName === 'ha-card' ? size.height : 0;
        });
        // A box in one of a height of its own, as a browser draws it.
        const computed = window.getComputedStyle.bind(window);
        vi.spyOn(window, 'getComputedStyle').mockImplementation((box, pseudo) => {
          const { height = '' } = (box as HTMLElement).style;
          const [, share, plus = '0'] = /^(?:calc\()?(\d+)%(?: \+ (\d+)px\))?$/.exec(height) ?? [];
          if (!share) return computed(box, pseudo);
          const around = parseFloat(box.parentElement!.style.height);
          return {
            height: `${(around * Number(share)) / 100 + Number(plus)}px`,
          } as CSSStyleDeclaration;
        });
        const slot = given ? { grid_options: { rows: 11 } } : {};
        for (const mode of ['list', 'day_cards', 'summary']) {
          for (const [where, list, more] of [
            ['on List', limit, {}],
            ['on the card', {}, limit],
          ] as const) {
            const said = await answer(mode, list, { ...more, ...slot }, given ? 'grid' : undefined);
            expect([mode, where, said]).toEqual([mode, where, expected]);
          }
        }
      },
    );

    it('goes by List’s own lines from another mode, not by that mode’s', async () => {
      const summary = { max_height: '200px' };
      const card = await mount(undefined, { agenda: { mode: 'summary', summary } });
      await openMenu(card);
      expect(rows(card)).toEqual(['list', 'list_columns']);
    });

    it('says what was drawn, where a pick comes to one column after all', async () => {
      const card = await mount({}, { agenda: { mode: 'summary' } });
      await openMenu(card);
      expect(rows(card)).toEqual(['list', 'list_columns']);
      // The room goes with the pick, as a rule from outside can have it.
      Object.assign(size, { height: 300, screen: 300 });
      await pick(card, 'list_columns');
      expect(inColumns(card)).toBe(false);
      expect($(card, '.toolbar-range-text')!.textContent).toMatch(/^List, /);
    });

    it('says apart what waits for a wider card and what for a taller one', async () => {
      Object.assign(size, { width: 700, height: 390, screen: 390 });
      const card = await mount({}, { agenda: { day_cards: { min_day_width: 800 } } });
      await openMenu(card);
      expect(rows(card)).toEqual(['✓list']);
      const both = ['Needs a wider card: Day Cards', 'Needs a taller card: List in Columns'];
      expect(missing(card)).toEqual(both);
      // The menu is described by the two of them.
      const ids = $(card, '.mode-menu [role="menu"]')!.getAttribute('aria-describedby')!;
      expect(ids.split(' ').map((id) => $(card, `#${id}`)!.textContent)).toEqual(both);
    });

    it('gives way to the lanes on a card too narrow for it', async () => {
      const card = await mount({ lanes: true }, { profiles: LANES.profiles });
      await openMenu(card);
      await pick(card, 'list_columns');
      size.width = 560;
      card.fitToWidth(560);
      controller(card)!.refit();
      await settle(card);
      expect([rows(card), lanesDrawn(card), lanesSwitch(card)]).toEqual([['✓list'], true, 'true']);
      // Switched there, they are List's: List in Columns still waits for a wider card.
      await flipLanes(card);
      expect(lanesDrawn(card)).toBe(false);
      size.width = 960;
      card.fitToWidth(960);
      controller(card)!.refit();
      await settle(card);
      expect([rows(card), inColumns(card)]).toEqual([IN_COLUMNS, true]);
    });

    it('is not what List comes to as its lanes are turned off', async () => {
      const { profiles } = LANES;
      const card = await mount({ lanes: true, columns: 'auto' }, { profiles });
      await openMenu(card);
      await flipLanes(card);
      expect([rows(card), inColumns(card), lanesSwitch(card)]).toEqual([IN_ONE, false, 'false']);
      expect([kept('columns'), kept('lanes.list')]).toEqual(['false', 'false']);
      await flipLanes(card);
      expect([rows(card), lanesDrawn(card)]).toEqual([IN_ONE, true]);
      expect([kept('columns'), kept('lanes.list')]).toEqual([undefined, undefined]);
    });

    it.each<[name: string, list: object, chosen: object, drawn: 'columns' | 'lanes' | 'list']>([
      ['on', {}, { columns: true }, 'columns'],
      ['on, under lanes', {}, { columns: true, 'lanes.list': true }, 'lanes'],
      ['on, under the author’s lanes', { lanes: true }, { columns: true }, 'lanes'],
      ['on, their lanes off', { lanes: true }, { columns: true, 'lanes.list': false }, 'columns'],
      ['off', { columns: 'auto' }, { columns: false }, 'list'],
      ['off, under lanes', { columns: 'auto' }, { columns: false, 'lanes.list': true }, 'lanes'],
    ])('draws what the switch before it left on a device: %s', async (_, list, chosen, drawn) => {
      const { profiles } = LANES;
      const card = await mount(list, { profiles });
      // Any choice, for the record to put these in.
      await openMenu(card);
      await pick(card, 'day_cards');
      card.remove();
      for (const [key, text] of Object.entries({ ...localStorage })) {
        const put = (value: unknown): unknown => {
          if (typeof value !== 'object' || value === null) return value;
          if ('mode.agenda' in value) {
            return Object.fromEntries(Object.entries(chosen).map(([k, v]) => [k, { value: v }]));
          }
          return Array.isArray(value)
            ? value.map(put)
            : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, put(v)]));
        };
        localStorage.setItem(key, JSON.stringify(put(JSON.parse(text as string))));
      }
      const again = await mountAgain(list, { profiles });
      again.fitToWidth(size.width);
      await settle(again);
      expect([inColumns(again), lanesDrawn(again)]).toEqual([
        drawn === 'columns',
        drawn === 'lanes',
      ]);
      expect(rows(again)).toEqual(drawn === 'columns' ? IN_COLUMNS : IN_ONE);
    });

    it.each(['day_cards', 'summary'])(
      'is picked straight from %s, and judged there',
      async (from) => {
        size.width = 1200;
        const card = await mount({}, { days_to_show: 2 });
        await openMenu(card);
        await pick(card, from);
        Object.assign(size, { height: 300, screen: 300 });
        await redraw(card);
        $(card, 'dialog.mode-menu')!.removeAttribute('open');
        $(card, 'dialog.mode-menu')!.dispatchEvent(new Event('close'));
        await openMenu(card);
        expect(rows(card)).toEqual(['list']);
        expect(missing(card)).toEqual(['Needs a taller card: List in Columns']);
        Object.assign(size, { height: 600, screen: 600 });
        controller(card)!.refit();
        await settle(card);
        await pick(card, 'list_columns');
        expect([rows(card), inColumns(card)]).toEqual([IN_COLUMNS, true]);
      },
    );

    it.each([
      ['a card too narrow for two', {}, {}, { width: 560 }],
      ['a card too low for them', {}, {}, { height: 300, screen: 300 }],
      ['one column asked for', { columns: 1 }, {}, {}],
      [
        'List left out of the modes',
        undefined,
        { agenda: { modes: ['day_cards', 'summary'] } },
        {},
      ],
    ])('is not there with %s', async (_name, list, more, sized) => {
      Object.assign(size, sized);
      const low = 'height' in sized && { card_height: '300px' };
      const card = await mount(list, { ...more, ...low });
      await openMenu(card);
      expect($(card, '[data-mode="list_columns"]')).toBeNull();
      const named = missing(card).some((note) => note!.includes('List in Columns'));
      expect(named).toBe(Object.keys(sized).length > 0);
    });
  });

  it.each([
    ['another layout', { view: 'month' }],
    ['lanes', { lanes: true }],
  ])('has none either with %s', async (_name, more) => {
    expect($(await mount({ columns: 'auto' }, more), '.list-columns')).toBeNull();
  });
});

describe('the columns', () => {
  it('are filled to their end, one after the other, as low as all of it fits', async () => {
    const card = await mount();
    expect(columns(card)).toEqual(['17:4', '18:3 19:2', '20:3']);
    expect($(card, 'ha-card')!.className).toContain('list-in-columns');
    expect($(card, 'ha-card')!.className).not.toContain('columns-scroll');
    expect($(card, '.list-foot')).toBeNull();
  });

  it('leave the width of a column nothing goes into to the others', async () => {
    // Three have the room, and two items make one column of 400px.
    june = { 17: 2 };
    const card = await mount();
    expect(columns(card)).toEqual(['17:2']);
    expect($(card, '.list-part')!.style.width).toBe('400px');
    june = { 17: 4, 18: 4, 19: 4 };
    expect($(await mount(), '.list-part')!.style.width).toBe('301px');
  });

  it('are filled one after the other in a height that is set, down one alone too', async () => {
    size.height = 600;
    const set = { columns: 'auto', card_height: '600px' };
    expect(columns(await mount(set))).toEqual(['17:4 18:3 19:2', '20:3']);
    june = { 17: 4, 18: 3 };
    expect(columns(await mount(set))).toEqual(['17:4 18:3']);
  });

  it('are no more than the author allows', async () => {
    expect(columns(await mount({ columns: 2 }))).toEqual(['17:4 18:3', '19:2 20:3']);
  });

  it('need the wide line, and 320px of height, or 304 to stay', async () => {
    size.width = 593;
    expect(beside(await mount())).toBe(false);
    size.width = 594;
    expect(beside(await mount())).toBe(true);
    size.screen = 419;
    expect(beside(await mount())).toBe(false);
    size.screen = 420;
    const card = await mount();
    expect(beside(card)).toBe(true);
    size.screen = 404;
    await redraw(card);
    expect(beside(card)).toBe(true);
    size.screen = 403;
    await redraw(card);
    expect(beside(card)).toBe(false);
  });

  it('draw a day that runs on with its date again, for the eye alone', async () => {
    june = { 17: 14, 18: 2 };
    const card = await mount({ columns: 2 });
    expect(columns(card)).toEqual(['17:8', '17*:6 18:2']);
    const again = $(card, '.date-again')!;
    expect(again.closest('[aria-hidden="true"]')).not.toBeNull();
    // Its rows are named by the day they go on with.
    expect(again.closest('table')!.getAttribute('aria-label')).toBe('Wednesday, June 17 continues');
    expect(all(card, '.day-table[aria-label]')).toHaveLength(1);
  });

  it('scroll where they don’t all fit, and say at the foot what goes on', async () => {
    june = { 17: 24, 18: 9 };
    const card = await mount({ columns: 2 });
    // 500px less the foot hold nine items.
    expect(columns(card)).toEqual(['17:9', '17*:9', '17*:6 18:3', '18*:6']);
    expect($(card, 'ha-card')!.className).toContain('columns-scroll');
    const feet = all(card, '.list-foot');
    const seen = (foot: HTMLElement) => foot.querySelector('[aria-hidden]')!.textContent!.trim();
    expect(feet.map(seen)).toEqual(['Wed continues ›', 'Wed continues ›', 'Thu continues ›']);
    // Heard with its date, as the region is with its days.
    expect(feet[2].querySelector('.label-name')!.textContent).toBe('Thursday, June 18 continues');
    expect(area(card).getAttribute('aria-label')).toMatch(/^List, Jun 17\s–\s20$/);
    const shown = () => feet.map((foot) => foot.classList.contains('last-in-view'));
    expect(shown()).toEqual([false, true, false]);
    await press(card, 'ArrowRight');
    expect(shown()).toEqual([false, false, true]);
  });

  it('cut an item taller than a column, with a button that opens it', async () => {
    june = { 17: 2, 18: ['Camp @900'], 19: 2 };
    const card = await mount();
    expect(columns(card)).toEqual(['17:2', '18:1', '19:2']);
    const cut = $(card, '.list-part.cut')!;
    expect(cut.style.maxHeight).toBe('482px');
    const opened = vi.fn();
    document.addEventListener('show-dialog', opened, { once: true });
    cut.querySelector<HTMLElement>('.list-show-all')!.click();
    expect(opened).toHaveBeenCalledOnce();
  });

  it('take their sizes on the elements, not as properties every row would inherit', async () => {
    june = { 17: 24 };
    const card = await mount({ columns: 2 });
    const list = $(card, '.list-columns')!;
    // Two of them, and 48px of the third.
    expect(list.style.width).toBe(`${960 + STEP}px`);
    expect(list.style.height).toBe('500px');
    const widths = all(card, '.list-part').map((part) => part.style.width);
    expect(new Set(widths)).toEqual(new Set([`${WIDTH}px`]));
    expect(list.getAttribute('style')).not.toContain('--');
  });

  it('wrap at their breaks alone, even where a day comes out taller than measured', async () => {
    const rule = (selector: string) =>
      Object.fromEntries(
        declarations(cardStyles.cssText)
          .filter(({ selectors }) => selectors.includes(selector))
          .map(({ property, value }) => [property, value]),
      );
    // What a date keeps above it is counted (`DATE_TOP`); under it there is nothing to count.
    expect(rule('.beside .day-table td.date-column')['padding-block']).toBe('4px 0');
    // And the last day of a column may be 24px over before it would wrap past the others.
    // Never lower than that, or a day alone in its column would take no room after its break.
    expect(rule('.beside > .ends-column')).toEqual({
      'min-height': '25px',
      'margin-bottom': '-24px',
    });
    const card = await mount();
    const ends = all(card, '.list-part').map((part) => part.classList.contains('ends-column'));
    expect(ends).toEqual([true, false, true, true]);
  });

  it('leave out a day whose every event a limit left out, as one column does', async () => {
    june = { 17: 3, 18: 1 };
    ben = { 19: ['Concert'] };
    const more = {
      show_empty_days: true,
      days_to_show: 3,
      profiles: [
        { calendars: [{ entity: 'calendar.anna', compact_events_to_show: 3 }, 'calendar.ben'] },
      ],
    };
    const card = await mount({ columns: 'auto' }, more);
    expect(columns(card)).toEqual(['17:3', '19:1']);
  });

  it('stop at a column’s start, and at no other place', () => {
    const { value } = declarations(cardStyles.cssText).find(
      ({ selectors, property }) =>
        property === 'scroll-snap-type' &&
        selectors.includes('ha-card.list-in-columns.columns-scroll .content-container'),
    )!;
    expect(value).toBe('x mandatory');
  });

  /** Stands in for the browser's resize observer, and tells who watches an element that it moved. */
  function observing(): (moved: (element: Element) => boolean) => void {
    const heard: Array<[Element, () => void]> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly _changed: () => void) {}
        observe = (element: Element) => {
          // The card's own observer reads its width off what it is told.
          if (element.localName !== 'calendar-card-pro-dev') heard.push([element, this._changed]);
        };
        unobserve = () => undefined;
        disconnect = () => undefined;
      },
    );
    return (moved) => heard.forEach(([element, changed]) => moved(element) && changed());
  }

  it('are fitted again as a title that wraps leaves the area lower', async () => {
    const tell = observing();
    june = { 17: 9 };
    const card = await mount({ columns: 2, card_height: '600px' });
    expect($(card, '.list-columns')!.style.height).toBe('500px');
    size.chrome = 160;
    tell((element) => element === area(card));
    await settle(card);
    expect($(card, '.list-columns')!.style.height).toBe('440px');
  });

  it('go and come back as the height alone changes, with nothing else to draw the card', async () => {
    const tell = observing();
    const isProbe = (element: Element) => (element as HTMLElement).style.position === 'fixed';
    // The screen's height, which the length measured beside the card hears.
    const free = await mount();
    for (const [screen, there] of [
      [400, false],
      [600, true],
    ] as const) {
      size.screen = screen;
      tell((element) => isProbe(element) && element.getRootNode() === free.shadowRoot);
      await settle(free);
      expect(beside(free)).toBe(there);
    }
    // A slot's, which the area hears.
    const slotted = await mount({ columns: 'auto' }, { grid_options: { rows: 8 } });
    slotted.layout = 'grid';
    await settle(slotted);
    for (const [height, there] of [
      [380, false],
      [600, true],
    ] as const) {
      size.height = height;
      tell((element) => element === area(slotted));
      await settle(slotted);
      expect(beside(slotted)).toBe(there);
    }
  });

  it('are given up for good where a height from outside has each form read itself', async () => {
    // As `height` on the card in someone's own CSS leaves it: the area is as tall as what it holds.
    const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!;
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        if (!this.classList.contains('content-container')) return height.get!.call(this) as number;
        return this.querySelector('.list-columns.beside') ? 250 : 450;
      },
    });
    const card = await mount();
    expect(beside(card)).toBe(false);
    const drawn = vi.spyOn(card as unknown as { updated(): void }, 'updated');
    await redraw(card);
    expect(drawn).toHaveBeenCalledOnce();
    expect(beside(card)).toBe(false);
  });

  it('are drawn once more where nothing changed, and no more', async () => {
    const card = await mount();
    const asked = vi.spyOn(card, 'requestUpdate');
    await redraw(card);
    expect(asked).toHaveBeenCalledTimes(1);
  });
});

describe('the card’s height', () => {
  const heights = { columns: 'auto', card_height: '500px', narrow_card_height: '300px' };
  const height = (card: CardUnderTest) => $(card, 'ha-card')!.style.height;

  it('is narrow_card_height in one column, and card_height in several', async () => {
    const card = await mount(heights);
    expect(height(card)).toBe('500px');
    size.width = 500;
    await redraw(card);
    expect(height(card)).toBe('300px');
    // On a card that never draws columns too, since it is a list of one.
    expect(height(await mount({ ...heights, columns: 1 }))).toBe('300px');
    // And card_height in both where the narrow one is not written.
    expect(height(await mount({ columns: 'auto', card_height: '500px' }))).toBe('500px');
  });

  it('is a layout inside the events area’s own height or most, where one is written', async () => {
    june = { 17: 24 };
    const tall = (card: CardUnderTest) => $(card, '.list-columns')!.style.height;
    expect(tall(await mount({ columns: 2, max_height: '400px' }))).toBe('400px');
    expect(tall(await mount({ columns: 2, height: '360px' }))).toBe('360px');
    // The card's height sets the area's own aside.
    expect(tall(await mount({ columns: 2, height: '360px', card_height: '600px' }))).toBe('500px');
    expect(beside(await mount({ columns: 2, max_height: '300px' }))).toBe(false);
    // Said by a theme or card-mod alone, which the YAML knows nothing of.
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((box, pseudo) => {
      const style = computed(box, pseudo);
      if (!(box as Element).matches('.content-container')) return style;
      return new Proxy(style, {
        get: (of, key) => (key === 'maxHeight' ? '250px' : Reflect.get(of, key, of)),
      });
    });
    expect(beside(await mount({ columns: 'auto' }))).toBe(false);
    expect(beside(await mount({ columns: 'auto', max_height: '400px' }))).toBe(false);
  });

  it('is the screen’s under the dashboard’s header in a panel, unless one is written', async () => {
    const card = await mount();
    expect(height(card)).toBe('');
    card.layout = 'panel';
    await redraw(card);
    expect(height(card)).toBe('calc(100svh - var(--header-height, 56px))');
    const written = await mount(heights);
    written.layout = 'panel';
    await redraw(written);
    expect(height(written)).toBe('500px');
  });
});

describe('to-dos', () => {
  const people = {
    profiles: [{ calendars: ['calendar.anna'], todo_lists: ['todo.chores'] }],
  };
  /** The rows' titles in reading order. */
  const titles = (card: CardUnderTest) =>
    all(card, '.day-table .event-title, .day-table .todo-title').map((each) =>
      each.textContent!.trim(),
    );
  const loaded = async (card: CardUnderTest) => {
    card.fitToWidth(size.width);
    await Promise.all(vi.mocked(Loader.loadTodos).mock.results.map(({ value }) => value));
    await settle(card);
    await redraw(card);
  };

  it('run on with their day, each once and in the order one column has', async () => {
    due = Array.from({ length: 6 }, (_, at) => `Chore ${at}`);
    june = { 17: 6, 18: 2 };
    const card = await mount({ columns: 2 }, { ...people, todos: { sidebar: 'closed' } });
    await loaded(card);
    expect(columns(card)).toEqual(['17:7', '17*:5 18:2']);
    const drawn = titles(card);
    expect(drawn).toHaveLength(14);
    expect(new Set(drawn).size).toBe(14);
    size.width = 500;
    await redraw(card);
    expect(beside(card)).toBe(false);
    expect(titles(card)).toEqual(drawn);
  });

  it('leave a cut event on their day the button that opens it', async () => {
    due = ['Chore'];
    june = { 17: ['Camp @900'], 18: 1 };
    const card = await mount({ columns: 2 }, { ...people, todos: { sidebar: 'closed' } });
    await loaded(card);
    const cut = all(card, '.list-part.cut');
    expect(cut).toHaveLength(1);
    expect(cut[0].textContent).toContain('Camp');
    const opened = vi.fn();
    document.addEventListener('show-dialog', opened, { once: true });
    cut[0].querySelector<HTMLElement>('.list-show-all')!.click();
    expect(opened.mock.calls[0][0].detail.dialogParams.entry.summary).toBe('Camp @900');
  });

  it('open no sidebar by themselves where it would take the columns', async () => {
    const open = (card: CardUnderTest) => $(card, '.todo-sidebar') !== null;
    const wide = await mount({ columns: 'auto' }, people);
    await loaded(wide);
    expect(open(wide)).toBe(true);
    size.width = 768;
    const narrow = await mount({ columns: 'auto' }, people);
    await loaded(narrow);
    expect(open(narrow)).toBe(false);
    expect(beside(narrow)).toBe(true);
    // A list of one column has none to lose.
    const one = await mount({ columns: 1 }, people);
    await loaded(one);
    expect(open(one)).toBe(true);
  });

  it.each([{}, { columns: 2 }])(
    'keep a height that holds them as the lists open and close (%j)',
    async (list) => {
      const row = (card: CardUnderTest) => $(card, '[data-mode="list_columns"]') !== null;
      const columnsDrawn = (card: CardUnderTest) => $(card, '.list-columns.beside') !== null;
      size.width = 768;
      const card = await mount(list, { ...people, todos: { sidebar: 'closed' } });
      await loaded(card);
      const written = 'columns' in list;
      // Less than they need to begin with, and more than they need to stay.
      Object.assign(size, { height: 410, screen: 410 });
      await redraw(card);
      expect([row(card), columnsDrawn(card)]).toEqual([true, written]);
      for (const open of [true, false]) {
        $(card, '.todos-button')!.click();
        await redraw(card);
        await redraw(card);
        expect([row(card), columnsDrawn(card)]).toEqual([true, written && !open]);
      }
      await pick(card, 'list_columns');
      expect(columnsDrawn(card)).toBe(true);
      // Given up for want of height, they wait for the height that begins them.
      Object.assign(size, { height: 400, screen: 400 });
      await redraw(card);
      expect([row(card), columnsDrawn(card)]).toEqual([false, false]);
      Object.assign(size, { height: 410, screen: 410 });
      await redraw(card);
      expect(columnsDrawn(card)).toBe(false);
    },
  );

  it('are offered beside a sidebar that opens by itself, which gives way to them', async () => {
    const open = (card: CardUnderTest) => $(card, '.todo-sidebar') !== null;
    const row = (card: CardUnderTest) =>
      $(card, '[data-mode="list_columns"]')?.getAttribute('aria-checked');
    size.width = 768;
    const card = await mount({}, people);
    await loaded(card);
    // It leaves the days no room for two columns, and would leave them all of the card.
    expect([open(card), row(card)]).toEqual([true, 'false']);
    await pick(card, 'list_columns');
    expect([open(card), row(card), beside(card)]).toEqual([false, 'true', true]);
    await pick(card, 'list');
    expect([open(card), row(card)]).toEqual([true, 'false']);
    card.remove();
    // One its author keeps open closes for them as well, and stays closed until ◧ is pressed.
    const kept = await mount({}, { ...people, todos: { sidebar: 'open' } });
    await loaded(kept);
    expect([open(kept), row(kept)]).toEqual([true, 'false']);
    await pick(kept, 'list_columns');
    expect([open(kept), row(kept), beside(kept)]).toEqual([false, 'true', true]);
    await pick(kept, 'list');
    expect(open(kept)).toBe(false);
    kept.remove();
    // Where closing them would not do, the menu names what is missing.
    Object.assign(size, { height: 300, screen: 300 });
    const low = await mount({}, { ...people, todos: { sidebar: 'open' } });
    await loaded(low);
    const missing = all(low, '.mode-menu > .mode-note').map((note) => note.textContent);
    expect([open(low), row(low), missing]).toEqual([
      true,
      undefined,
      ['Needs a taller card: List in Columns'],
    ]);
    low.remove();
    // Nor on one the lists leave the width.
    size.width = 1200;
    const wide = await mount({}, { ...people, todos: { sidebar: 'open' } });
    await loaded(wide);
    expect([open(wide), row(wide)]).toEqual([true, undefined]);
  });
});

describe('the keys', () => {
  const long = () => {
    june = { 17: 24, 18: 9 };
    return mount({ columns: 2 });
  };

  it('go a column, and to the page’s ends', async () => {
    const card = await long();
    expect(area(card).tabIndex).toBe(0);
    expect(await press(card, 'ArrowRight')).toBe(true);
    expect(area(card).scrollLeft).toBe(STEP);
    await press(card, 'End');
    expect(area(card).scrollLeft).toBe(2 * STEP);
    await press(card, 'ArrowLeft');
    expect(area(card).scrollLeft).toBe(STEP);
    await press(card, 'Home');
    expect(area(card).scrollLeft).toBe(0);
  });

  it('enter at the first item in view, whatever stands before it', async () => {
    const title = (card: CardUnderTest) =>
      card.shadowRoot!.activeElement?.querySelector('.event-title')?.textContent?.trim();
    const card = await long();
    expect(await press(card, 'Enter')).toBe(true);
    expect(title(card)).toBe('17-0');
    // On an item it is the item's own.
    await press(card, 'End');
    const own = all(card, '.list-part [tabindex], .list-part button').find((each) =>
      each.textContent!.includes('17-20'),
    )!;
    own.focus();
    own.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    await settle(card);
    expect(title(card)).toBe('17-20');
    // A day with nothing to focus is passed over.
    own.blur();
    card.remove();
    june = { 17: 0, 18: 24 };
    const empty = await mount({ columns: 2 }, { show_empty_days: true });
    await press(empty, 'Enter');
    expect(title(empty)).toBe('18-0');
  });

  it('take the focus along from an item they scroll away', async () => {
    const card = await long();
    const focused = () =>
      card.shadowRoot!.activeElement!.querySelector('.event-title')!.textContent!.trim();
    await press(card, 'Enter');
    const key = async (name: string) => {
      card.shadowRoot!.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: name,
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      );
      await settle(card);
    };
    await key('End');
    expect(focused()).toBe('17-18');
    expect(area(card).scrollLeft).toBe(2 * STEP);
    // One still in view keeps it.
    await key('ArrowLeft');
    expect(focused()).toBe('17-18');
    expect(area(card).scrollLeft).toBe(STEP);
  });

  it('cover the event they cut on a see-through card too, after every update (backlog item 1015)', async () => {
    june = { 17: ['Camp @900'], 18: 9, 19: 9 };
    const card = await mount({ columns: 2 });
    const ground = () =>
      $(card, '.list-show-all')!.style.getPropertyValue('--calendar-card-cover-ground');
    let background = 'rgb(9, 9, 9)';
    fakeCanvas();
    computesBackground(
      (element) => element.localName === 'ha-card',
      () => ({ background }),
    );
    const updated = async () => {
      card.requestUpdate();
      await settle(card);
      return ground();
    };
    expect(await updated()).toBe('');
    background = 'rgba(0, 0, 0, 0)';
    expect(await updated()).toBe('rgb(255, 255, 255)');
    background = 'rgb(9, 9, 9)';
    expect(await updated()).toBe('');
  });

  it('take it along from the button under an event cut too', async () => {
    june = { 17: ['Camp @900'], 18: 9, 19: 9 };
    const card = await mount({ columns: 2 });
    const button = $(card, '.list-show-all')!;
    button.focus();
    button.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, composed: true, cancelable: true }),
    );
    await settle(card);
    expect(area(card).scrollLeft).toBe(STEP);
    expect(card.shadowRoot!.activeElement!.textContent).toContain('18-0');
    // And Tab to it brings its column back.
    button.focus();
    expect(area(card).scrollLeft).toBe(0);
  });

  it('follow the reading direction', async () => {
    const card = await long();
    $(card, 'ha-card')!.style.direction = 'rtl';
    await press(card, 'ArrowLeft');
    expect(area(card).scrollLeft).toBe(-STEP);
    await press(card, 'ArrowRight');
    expect(Math.abs(area(card).scrollLeft)).toBe(0);
  });

  it('are left alone with a modifier, and where nothing scrolls', async () => {
    const card = await long();
    expect(await press(card, 'ArrowRight', { altKey: true })).toBe(false);
    expect(area(card).scrollLeft).toBe(0);
    june = { 17: 2, 18: 2 };
    expect(await press(await mount(), 'End')).toBe(false);
  });
});

describe('paging', () => {
  const page = (card: CardUnderTest) =>
    (card as unknown as { _pages: { pageRequested: string | null } })._pages.pageRequested;

  it('opens at the first day not wholly in view, and goes back as it was read', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    expect(columns(card)).toEqual(['17:9', '18:9', '19:9', '20:9']);
    await press(card, 'ArrowRight');
    await turn(card, 2);
    expect(page(card)).toBe('2026-06-20');
    expect(area(card).scrollLeft).toBe(0);
    await turn(card, 0);
    expect(page(card)).toBeNull();
    expect(area(card).scrollLeft).toBe(STEP);
  });

  it('turns to the next window once this one’s end is in view', async () => {
    const card = await mount();
    await turn(card, 2);
    expect(page(card)).toBe('2026-06-21');
  });

  it('goes on inside a day taller than a page, whose date then heads it', async () => {
    june = { 17: 24, 18: 2 };
    const card = await mount({ columns: 2 });
    await turn(card, 2);
    expect(page(card)).toBeNull();
    expect(columns(card)).toEqual(['17*:4', '17*:2 18:2']);
    expect($(card, '.event-title')!.textContent).toContain('17-18');
    // The button that opens the day is its heading, and says the date once.
    const heading = $(card, '.date-column [role="heading"]')!;
    expect(heading.querySelector('.label-name')).toBeNull();
    expect(heading.querySelector('[role="button"]')!.getAttribute('aria-label')).toBe(
      'Open Day, Wednesday, June 17 continues',
    );
    expect($(card, '[role="button"] .date-again')!.hasAttribute('aria-hidden')).toBe(false);
    // The page's range, read out once a press turned to it, says so first (backlog item 784).
    const said = () => $(card, '.toolbar-range-text')!.textContent!.trim().replace(/\s/g, ' ');
    expect(said()).toMatch(/^Wednesday, June 17 continues, Jun 17/);
    await turn(card, 0);
    expect(columns(card)[0]).toBe('17:9');
    expect(said()).toMatch(/^Jun 17/);

    // Where nothing is pressed there, a heading says it and what is drawn is not read again.
    const plain = await mount({ columns: 2 }, { day_tap_action: { action: 'none' } });
    await turn(plain, 2);
    expect($(plain, '.date-again')!.getAttribute('aria-hidden')).toBe('true');
    expect($(plain, '.date-column [role="heading"]')!.textContent!.trim()).toBe(
      'Wednesday, June 17 continues',
    );
  });

  it('opens the days just before a page nothing led to, at their end', async () => {
    june = { 13: 9, 14: 9, 15: 9, 16: 9, 17: 1 };
    const card = await mount({ columns: 2 });
    await turn(card, 0);
    expect(page(card)).toBe('2026-06-13');
    expect(columns(card)).toEqual(['13:9', '14:9', '15:9', '16:9']);
    expect(area(card).scrollLeft).toBe(2 * STEP);
  });

  it('counts what is in view at the width the card has, told of it or not', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount();
    expect(controller(card)!._layout!.inView).toBe(3);
    size.width = 700;
    await turn(card, 2);
    expect(page(card)).toBe('2026-06-19');
    // And one too narrow for columns turns its whole page.
    size.width = 500;
    await turn(card, 2);
    expect(page(card)).toBe('2026-06-23');
  });

  it('goes back while the next page is still loading', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const { callApi } = hass();
    card.hass = {
      ...hass(),
      callApi: (...call: [string, string]) => held.then(() => callApi(...call)),
    };
    await turn(card, 2);
    expect(page(card)).toBe('2026-06-19');
    await turn(card, 0);
    expect(page(card)).toBeNull();
    answer();
    await settle(card);
    expect(columns(card)[0]).toBe('17:9');
  });

  it('forgets where a page opened inside a day at midnight, in one column and on another card', async () => {
    june = { 17: 24, 18: 24, 19: 1 };
    const inside = async () => {
      const card = await mount({ columns: 2 });
      await turn(card, 2);
      expect(columns(card)[0]).toBe('17*:6 18:3');
      return card;
    };
    const midnight = await inside();
    vi.setSystemTime(new Date(2026, 5, 18, 0, 0, 5));
    await midnight.updateEvents(true);
    await settle(midnight);
    expect(columns(midnight)[0]).toBe('18:9');
    vi.setSystemTime(NOW);

    const narrow = await inside();
    size.width = 500;
    await redraw(narrow);
    expect(columns(narrow)).toEqual(['17:24 18:24 19:1']);
    size.width = 960;

    const edited = await inside();
    edited.setConfig({ ...CONFIG, agenda: { list: { columns: 3 } } });
    await settle(edited);
    expect(columns(edited)[0]).toBe('17:9');
  });

  it('goes on in the next tall day where that one was left, not further on', async () => {
    june = { 17: 24, 18: 40, 19: 2 };
    const card = await mount({ columns: 2 });
    await turn(card, 2);
    expect(columns(card)[0]).toBe('17*:6 18:3');
    await press(card, 'ArrowRight');
    await turn(card, 2);
    expect(page(card)).toBe('2026-06-18');
    expect($(card, '.event-title')!.textContent).toContain('18-21');
    // And on from there in the same day, whose last item is not left alone.
    await turn(card, 2);
    expect($(card, '.event-title')!.textContent).toContain('18-38');
  });

  it.each([
    [
      'the latest day is first',
      { event_order: 'latest_first' },
      [
        ['17:5', '17*:4'],
        ['20:9', '19:9', '18:9', '17:9'],
      ],
      true,
    ],
    [
      'some are skipped',
      { skip_first_events: 1 },
      [
        ['20:5', '20*:4'],
        ['17:8', '18:9', '19:9', '20:9'],
      ],
      true,
    ],
    [
      'a limit counts them',
      { compact_events_to_show: 30 },
      [
        ['19:6', '19*:3 20:3'],
        ['17:9', '18:9', '19:9', '20:3'],
      ],
      false,
    ],
  ])(
    'draws the rest of the window before the next one where %s',
    async (_name, list, [rest, all], byHand) => {
      june = { 17: 9, 18: 9, 19: 9, 20: 9, 21: 1 };
      const card = await mount({ columns: 2, ...list });
      expect(columns(card)).toEqual(all);
      // One column on by hand, so that an odd number is left.
      if (byHand) await press(card, 'ArrowRight');
      await turn(card, 2);
      expect(page(card)).toBeNull();
      // Only what was not read, with every limit counted from the window's start.
      expect(columns(card)).toEqual(rest);
      expect(area(card).scrollLeft).toBe(0);
      await turn(card, 2);
      expect(page(card)).toBe('2026-06-21');
      // Back the same way.
      await turn(card, 0);
      expect([page(card), columns(card)]).toEqual([null, rest]);
      await turn(card, 0);
      expect([page(card), columns(card)]).toEqual([null, all]);
      expect(area(card).scrollLeft).toBe(byHand ? STEP : 0);
    },
  );

  it.each([
    ['skip_first_events', { skip_first_events: 1 }, /^List, Jun 19\s–\s22$/],
    ['latest_first', { event_order: 'latest_first' }, /^List, Jun 17\s–\s20$/],
  ])('names the days it still draws of a window (%s)', async (_name, list, named) => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9, 21: 9, 22: 9 };
    const card = await mount({ columns: 2, ...list }, { days_to_show: 6 });
    expect(area(card).getAttribute('aria-label')).toMatch(/^List, Jun 17\s–\s22$/);
    await turn(card, 2);
    expect(columns(card)).toHaveLength(4);
    expect(area(card).getAttribute('aria-label')).toMatch(named);
  });

  it('counts no limit of a calendar the card shows nothing of', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const profiles = (visibility?: object[]) => ({
      profiles: [
        { calendars: ['calendar.anna'] },
        {
          calendars: [{ entity: 'calendar.ben', compact_events_to_show: 2 }],
          ...(visibility && { visibility }),
        },
      ],
    });
    const seen = await mount({ columns: 2 }, profiles());
    await turn(seen, 2);
    expect(page(seen)).toBeNull();
    const hidden = await mount(
      { columns: 2 },
      profiles([{ condition: 'user', users: ['someone'] }]),
    );
    await turn(hidden, 2);
    expect(page(hidden)).toBe('2026-06-19');
  });

  it.each([
    ['some are skipped', { skip_first_events: 1 }, 'null 19:9 20:9'],
    ['the latest day is first', { event_order: 'latest_first' }, 'null 18:9 17:9'],
  ])('comes back from Day Cards to the day it was on where %s', async (_name, list, there) => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const agenda = { mode: 'list', modes: ['list', 'day_cards'], list: { columns: 2, ...list } };
    const card = await mount(undefined, { agenda });
    const pick = async (mode: string) => {
      $(card, '.mode-button[aria-haspopup]')!.click();
      await settle(card);
      $(card, `[data-mode="${mode}"]`)!.click();
      await settle(card);
    };
    const inView = () => {
      const first = Math.round(area(card).scrollLeft / STEP);
      return `${page(card)} ${columns(card)
        .slice(first, first + 2)
        .join(' ')}`;
    };
    await turn(card, 2);
    expect(inView()).toBe(there);
    await pick('day_cards');
    expect($(card, '.list-columns')).toBeNull();
    await pick('list');
    expect(inView()).toBe(there);
  });

  describe('while a page is on its way', () => {
    /** Holds what a calendar answers until told, or every one. */
    function hold(card: CardUnderTest, only?: string): () => Promise<void> {
      let answer = () => {};
      const held = new Promise<void>((resolve) => (answer = resolve));
      const { callApi } = hass();
      card.hass = {
        ...hass(),
        callApi: (...call: [string, string]) =>
          only && !call[1].includes(only) ? callApi(...call) : held.then(() => callApi(...call)),
      };
      return async () => {
        answer();
        for (let round = 0; round < 5; round += 1) await settle(card);
      };
    }

    it('keeps one press, which the opposite one takes back', async () => {
      june = { 17: 9, 18: 9, 19: 9, 20: 9, 21: 9, 22: 9, 23: 9, 24: 9 };
      for (const [presses, lands] of [
        [[2, 2], '2026-06-21'],
        [[2, 2, 2, 2], '2026-06-21'],
        [[2, 2, 0], '2026-06-19'],
        [[2, 0], null],
      ] as const) {
        const card = await mount({ columns: 2 });
        const release = hold(card);
        for (const segment of presses) await turn(card, segment);
        await release();
        expect(page(card)).toBe(lands);
        // And nothing is left to move the reader later.
        await redraw(card);
        expect(page(card)).toBe(lands);
        card.remove();
      }
    });

    it.each([
      ['on every day', {}],
      ['some are skipped', { skip_first_events: 1 }],
      ['the latest day is first', { event_order: 'latest_first' }],
    ])('keeps the columns last read on screen (%s)', async (_name, list) => {
      june = { 17: 9, 18: 9, 19: 9, 20: 9, 21: 9, 22: 9, 23: 9, 24: 9 };
      const card = await mount({ columns: 2, ...list });
      // Read on inside the window: by scrolling, or on the page of its unread rest.
      if (Object.keys(list).length) await turn(card, 2);
      else await press(card, 'ArrowRight');
      const stop = [columns(card), area(card).scrollLeft];
      const release = hold(card);
      const before = page(card);
      await turn(card, 2);
      expect(page(card)).not.toBe(before);
      expect(area(card).className).toContain('page-pending');
      expect([columns(card), area(card).scrollLeft]).toEqual(stop);
      await release();
      expect(columns(card)).not.toEqual(stop[0]);
      await turn(card, 0);
      expect([columns(card), area(card).scrollLeft]).toEqual(stop);
    });

    it('waits for the calendars still to answer, whatever the first one has drawn', async () => {
      june = { 17: 9, 18: 9, 21: 1 };
      ben = { 22: Array.from({ length: 24 }, (_, at) => `Ben-${at}`) };
      const two = { profiles: [{ calendars: ['calendar.anna', 'calendar.ben'] }] };
      const card = await mount({ columns: 2 }, two);
      const release = hold(card, 'calendar.ben');
      await turn(card, 2);
      await new Promise((resolve) => setTimeout(resolve, 5));
      await settle(card);
      expect(page(card)).toBe('2026-06-21');
      expect(columns(card)).toEqual(['21:1']);
      await turn(card, 2);
      expect(page(card)).toBe('2026-06-21');
      await release();
      expect(page(card)).toBe('2026-06-22');
      expect($(card, '.event-title')!.textContent).toContain('Ben-0');
    });

    it('turns on in one column where the card grew too narrow meanwhile', async () => {
      june = { 17: 9, 18: 9, 19: 9, 20: 9 };
      const card = await mount({ columns: 2 });
      const release = hold(card);
      await turn(card, 2);
      await turn(card, 2);
      size.width = 560;
      await redraw(card);
      await release();
      expect(page(card)).toBe('2026-06-23');
    });
  });

  it('puts a day picked first, on the page shown too, and leads back no other way', async () => {
    june = { 17: 24, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    const { _pages } = card as unknown as {
      _pages: { goToPickedDate(day: string): void; dateInView(): Date | null };
    };
    const pick = async (day: string) => {
      _pages.goToPickedDate(day);
      await settle(card);
      const first = Math.round(area(card).scrollLeft / STEP);
      return `${page(card)} ${columns(card)[first]}`;
    };
    expect(await pick('2026-06-19')).toBe('null 18*:6 19:3');
    // Another layout opens on the day asked for, not on the end of the one before it.
    expect(_pages.dateInView()).toEqual(new Date(2026, 5, 19));
    await press(card, 'Home');
    // From a page opened inside the day.
    await turn(card, 2);
    expect(columns(card)[0]).toMatch(/^17\*/);
    expect(await pick('2026-06-17')).toBe('null 17:9');
    // A day nothing is on: the one read next.
    june = { 17: 9, 18: 9, 20: 9, 21: 9 };
    const other = await mount({ columns: 2 });
    (other as unknown as typeof card & { _pages: typeof _pages })._pages.goToPickedDate(
      '2026-06-19',
    );
    await settle(other);
    expect(area(other).scrollLeft).toBe(STEP);
  });

  it('arrives at a page’s start, though it holds the day read before too', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9, 21: 9, 22: 9 };
    const card = await mount({ columns: 2 });
    await turn(card, 2);
    expect(columns(card)).toEqual(['19:9', '20:9', '21:9', '22:9']);
    await press(card, 'ArrowRight');
    expect(area(card).scrollLeft).toBe(STEP);
    await turn(card, 0);
    expect(columns(card)).toEqual(['17:9', '18:9', '19:9', '20:9']);
    expect(area(card).scrollLeft).toBe(0);

    await turn(card, 2);
    await press(card, 'ArrowRight');
    // As the date picker does.
    const { _pages } = card as unknown as { _pages: { goToPage(day: Date): void } };
    _pages.goToPage(new Date(2026, 5, 18));
    await settle(card);
    expect(columns(card)).toEqual(['18:9', '19:9', '20:9', '21:9']);
    expect(area(card).scrollLeft).toBe(0);
  });

  it('brings an event a search picked into view, from inside its day too', async () => {
    june = { 17: 40, 18: 2 };
    const card = await mount({ columns: 2 });
    await turn(card, 2);
    const search = card as unknown as {
      _pickSearchResult(row: object): void;
      _searchPanelGone: boolean;
    };
    for (const [title, column] of [
      ['17-3', 0],
      ['17-29', 2],
    ] as const) {
      const start = new Date(2026, 5, 17, 8, Number(title.split('-')[1])).toISOString();
      const target = { entityId: 'calendar.anna', uid: title, start, summary: title };
      search._pickSearchResult({ day: '2026-06-17', target });
      search._searchPanelGone = true;
      await redraw(card);
      await redraw(card);
      expect($(card, '.search-ring')!.textContent).toContain(title);
      expect(area(card).scrollLeft).toBe(column * STEP);
    }
  });

  it('keeps the column and the focus as an earlier event arrives', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    await press(card, 'ArrowRight');
    await press(card, 'ArrowRight');
    const title = () => card.shadowRoot!.activeElement?.querySelector('.event-title')?.textContent;
    const row = all(card, '.event-title').find((each) => each.textContent!.includes('19-0'))!;
    row.closest<HTMLElement>('[tabindex], button')!.focus();
    expect(title()).toContain('19-0');
    june = { ...june, 19: ['Earlier--1', ...Array.from({ length: 8 }, (_, at) => `19-${at}`)] };
    await card.updateEvents(true);
    await settle(card);
    expect(columns(card)[2]).toBe('19:9');
    expect($(card, '.list-part:nth-child(5) .event-title')!.textContent).toContain('Earlier');
    expect(area(card).scrollLeft).toBe(2 * STEP);
    expect(title()).toContain('19-0');
  });

  it('keeps the focus as a limit lets an event in at the start and one go at the end', async () => {
    june = { 17: 40 };
    const card = await mount({ columns: 2, compact_events_to_show: 30 });
    expect(columns(card)).toEqual(['17:9', '17*:9', '17*:9', '17*:3']);
    await press(card, 'ArrowRight');
    const title = () => card.shadowRoot!.activeElement?.querySelector('.event-title')?.textContent;
    // The last of its column, which goes to the next one.
    const row = all(card, '.event-title').find((each) => each.textContent!.includes('17-26'))!;
    row.closest<HTMLElement>('[tabindex], button')!.focus();
    june = { 17: ['Earlier--1', ...Array.from({ length: 40 }, (_, at) => `17-${at}`)] };
    await card.updateEvents(true);
    await settle(card);
    expect(columns(card)).toEqual(['17:9', '17*:9', '17*:9', '17*:3']);
    expect(title()).toContain('17-26');
    expect(area(card).scrollLeft).toBe(2 * STEP);
  });

  it('starts over at home', async () => {
    june = { 17: 24, 18: 9 };
    const card = await mount({ columns: 2 });
    await press(card, 'End');
    await turn(card, 1);
    expect(area(card).scrollLeft).toBe(0);
    expect(page(card)).toBeNull();
  });
});

describe('reading on', () => {
  /** Numbers that come out the same every time. */
  const random = (seed: number) => (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 8) % below;
  };

  /** The rows of days in the columns in view, or of every day in one column: date and title. */
  function inView(card: CardUnderTest): string[] {
    const list = $(card, '.list-columns.beside');
    const parts = list ? [...list.children] : all(card, '.day-table');
    const first = list
      ? Math.round(area(card).scrollLeft / (parseFloat($(card, '.list-part')!.style.width) + 16))
      : 0;
    let column = 0;
    return parts.flatMap((part) => {
      if (part.classList.contains('list-break')) column += 1;
      if (list && (column < first || column >= first + controller(card)!._layout!.inView))
        return [];
      return [...part.querySelectorAll('.event-title')].map(
        (each) => `${part.querySelector('.day')!.textContent!.trim()} ${each.textContent!.trim()}`,
      );
    });
  }

  const page = (card: CardUnderTest) =>
    (card as unknown as { _pages: { pageRequested: string | null } })._pages.pageRequested ??
    '2026-06-17';

  /** A card, its calendars and its room, all by chance. */
  function anyCard(seed: number) {
    const chance = random(seed);
    const one = <T>(...of: T[]): T => of[chance(of.length)];
    const days = 1 + chance(5);
    const some = () =>
      Object.fromEntries(
        Array.from({ length: 24 }, (_, at) => [7 + at, one(0, 1, 2, 4, 7, 12, 26)] as const).filter(
          ([, count]) => count > 0,
        ),
      );
    june = some();
    ben = Object.fromEntries(
      Object.entries(some()).map(([day, count]) => [
        day,
        Array.from({ length: Math.min(3, count as number) }, (_, at) => `Ben ${day}-${at * 7}`),
      ]),
    );
    trips = Array.from({ length: chance(3) }, () => 7 + chance(20)).map((from) => [
      from,
      from + 1 + chance(3),
    ]);
    Object.assign(size, { width: 594 + chance(900), screen: 440 + chance(320) });
    const kind = seed % 6;
    return {
      days,
      list: {
        columns: one<string | number>('auto', 'auto', 2, 3),
        ...(kind === 1 && { event_order: 'latest_first' }),
        ...(kind === 2 && { skip_first_events: 1 + chance(20) }),
        ...(kind === 3 && { compact_events_to_show: 5 + chance(40) }),
        ...(kind === 4 && { compact_days_to_show: 1 + chance(days) }),
      },
      more: {
        days_to_show: days,
        show_empty_days: chance(3) === 0,
        profiles: [
          {
            calendars: [
              { entity: 'calendar.anna', ...(kind === 5 && { compact_events_to_show: 9 }) },
              'calendar.ben',
            ],
          },
        ],
      },
    };
  }

  /** What one column shows of two windows, in the order read, and the day after them. */
  async function oneColumn({ days, list, more }: ReturnType<typeof anyCard>) {
    const card = await mount({ ...list, columns: 1 }, more);
    const first = inView(card);
    await turn(card, 2);
    const shown = [...first, ...inView(card)];
    card.remove();
    return { shown, end: `2026-06-${17 + 2 * days}` };
  }

  const cards = (count: number) => Array.from({ length: count }, (_, seed) => seed);

  it.each(cards(36))(
    'by › and by hand shows what one column does, once, and ‹ goes back over it (card %i)',
    async (seed) => {
      const any = anyCard(seed);
      const { shown, end } = await oneColumn(any);
      const till = Number(end.slice(-2));
      const day = (row: string) => row.split(' ')[0];
      const card = await mount(any.list, any.more);
      const chance = random(seed + 100);
      /** Every row in view, stop by stop, as it is and with nothing left out. */
      const stops: string[][] = [inView(card)];
      const left: string[] = [];
      const state = () => [page(card), ...columns(card), area(card).scrollLeft].join(' ');
      while (page(card) < end) {
        let now = inView(card);
        if (chance(3) === 0) {
          await press(card, 'ArrowRight');
          now = inView(card);
          stops.push(now);
        }
        const every = all(card, '.day-table').flatMap((table) =>
          [...table.querySelectorAll('.event-title')].map(
            (each) =>
              `${table.querySelector('.day')!.textContent!.trim()} ${each.textContent!.trim()}`,
          ),
        );
        const last = now[now.length - 1];
        const goesOn =
          last && every.slice(every.indexOf(last) + 1).some((row) => day(row) === day(last));
        const read = new Set(stops.flat());
        left.push(state());
        await turn(card, 2);
        if (page(card) >= end) break;
        // Another stop shows again only the day the last one ended in, from its start.
        const next = inView(card);
        const again = next.filter((row) => read.has(row));
        if (again.length > 0) {
          expect(goesOn && day(next[0]) === day(last)).toBe(true);
          expect(new Set(again.map(day))).toEqual(new Set([day(last)]));
        }
        stops.push(next);
        expect(stops.length).toBeLessThan(200);
      }
      const first = [...new Set(stops.flat())];
      expect(first.filter((row) => parseInt(row) >= 17 && parseInt(row) < till)).toEqual(shown);

      // Back the way it came, stop by stop as each was left.
      for (const each of left.reverse()) {
        await turn(card, 0);
        expect(state()).toBe(each);
      }
    },
  );

  it.each(cards(18))(
    'by ‹ from a day nothing led to passes over nothing either (card %i)',
    async (seed) => {
      const any = anyCard(seed + 50);
      const { shown, end } = await oneColumn(any);
      const card = await mount(any.list, any.more);
      const { _pages } = card as unknown as { _pages: { goToPage(day: Date): void } };
      _pages.goToPage(new Date(2026, 5, Number(end.slice(-2))));
      await settle(card);
      const back = new Set<string>();
      for (let presses = 0; page(card) > '2026-06-17' || area(card).scrollLeft > 0; presses += 1) {
        expect(presses).toBeLessThan(200);
        await turn(card, 0);
        inView(card).forEach((row) => back.add(row));
      }
      expect(shown.filter((row) => !back.has(row))).toEqual([]);
    },
  );
});

describe('from columns to one and back', () => {
  /** Lets the page scroll, and says how far down a title stands. */
  function screen() {
    vi.stubGlobal('innerHeight', 700);
    vi.stubGlobal('scrollBy', ({ top }: ScrollToOptions) => (size.scrolled += top!));
    return (card: CardUnderTest, title: string) =>
      all(card, '.list-part tr')
        .find((row) => row.querySelector('.event-title')?.textContent?.includes(title))!
        .getBoundingClientRect().top;
  }

  it('keeps the row read where it stood', async () => {
    const down = screen();
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    await press(card, 'End');
    expect(down(card, '19-0')).toBe(100);
    size.width = 560;
    await redraw(card);
    expect(beside(card)).toBe(false);
    expect(down(card, '19-0')).toBe(100);
    expect(size.scrolled).toBe(18 * 50);
    size.width = 960;
    await redraw(card);
    expect(area(card).scrollLeft).toBe(2 * STEP);
    expect(down(card, '19-0')).toBe(100);
    expect(size.scrolled).toBe(0);
  });

  it('keeps it as well where a viewer picks one column and columns again', async () => {
    const down = screen();
    // Low enough that the row read leaves it on the way up to the toolbar.
    vi.stubGlobal('innerHeight', 520);
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({}, { profiles: LANES.profiles });
    card.fitToWidth(size.width);
    await settle(card);
    $(card, '.mode-button[aria-haspopup]')!.click();
    await settle(card);
    await pick(card, 'list_columns');
    await press(card, 'End');
    // Three fit, so the second day is the first in view.
    const { scrollLeft } = area(card);
    expect(scrollLeft).toBeGreaterThan(0);
    expect(down(card, '18-0')).toBe(100);
    await pick(card, 'list');
    expect(beside(card)).toBe(false);
    expect(down(card, '18-0')).toBe(100);
    expect(size.scrolled).toBe(9 * 50);
    // The menu would have gone along, off the screen, with the page beneath it locked.
    expect($(card, 'dialog.mode-menu')!.hasAttribute('open')).toBe(false);
    expect(card.shadowRoot!.activeElement?.closest('tr')?.textContent).toContain('18-0');
    // Back up to the toolbar, to have them again.
    size.scrolled = 0;
    await pick(card, 'list_columns');
    expect(area(card).scrollLeft).toBe(scrollLeft);
  });

  describe('left for one column where the page has to scroll', () => {
    const off = async (more: object = {}) => {
      screen();
      june = { 17: 9, 18: 9, 19: 9, 20: 9 };
      // With people to give lanes, the menu stays open on a pick, and closes for the page alone.
      const card = await mount({ columns: 2 }, { profiles: LANES.profiles, ...more });
      card.fitToWidth(size.width);
      await settle(card);
      await press(card, 'End');
      $(card, '.mode-button[aria-haspopup]')!.click();
      await settle(card);
      await pick(card, 'list');
      expect($(card, 'dialog.mode-menu')!.hasAttribute('open')).toBe(false);
      return card;
    };

    it('keeps a second tap on the row from what came up under it', async () => {
      const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
      const card = await off();
      const row = card.shadowRoot!.activeElement!.closest('tr')!;
      const heard = vi.fn();
      for (const type of ['pointerdown', 'click']) row.addEventListener(type, heard);
      const tap = () => {
        const init = { bubbles: true, composed: true, cancelable: true, detail: 1 };
        for (const type of ['pointerdown', 'click']) row.dispatchEvent(new MouseEvent(type, init));
      };
      now.mockReturnValue(1090);
      tap();
      expect(heard).not.toHaveBeenCalled();
      // A press of its own, later, is heard.
      now.mockReturnValue(1500);
      tap();
      expect(heard).toHaveBeenCalledTimes(2);
    });

    it('gives focus to the row read where nothing in it can be pressed', async () => {
      const none = { action: 'none' };
      const card = await off({
        day_tap_action: none,
        event_tap_action: none,
        event_hold_action: none,
      });
      const { activeElement } = card.shadowRoot!;
      expect(activeElement?.localName).toBe('tr');
      expect(activeElement?.textContent).toContain('19-0');
      // For this once, and no stop of the Tab key's.
      expect(activeElement?.getAttribute('tabindex')).toBe('-1');
      activeElement?.dispatchEvent(new FocusEvent('blur'));
      expect(activeElement?.hasAttribute('tabindex')).toBe(false);
    });
  });

  it('is of one width to what lays the card out, however many columns there are', async () => {
    for (const days of [{ 17: 4 }, { 17: 9, 18: 9, 19: 9, 20: 9 }] as Array<typeof june>) {
      june = days;
      const { style } = $(await mount({ columns: 2 }), '.list-columns')!;
      const end = parseFloat(style.marginInlineEnd);
      expect(end).toBeLessThan(0);
      expect(parseFloat(style.width) + end).toBe(size.width - 48);
    }
  });

  it('stands where it was in another width, wherever the browser snapped to', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    size.width = 900;
    area(card).scrollLeft = STEP;
    area(card).dispatchEvent(new Event('scroll'));
    await redraw(card);
    expect(columns(card)).toEqual(['17:9', '18:9', '19:9', '20:9']);
    expect(area(card).scrollLeft).toBe(0);
  });

  it('goes to the row scrolled to in between', async () => {
    screen();
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    size.width = 560;
    await redraw(card);
    size.scrolled = 100 + 20 * 50;
    size.width = 960;
    await redraw(card);
    expect(area(card).scrollLeft).toBe(2 * STEP);
  });
});

describe('a day opened from the columns', () => {
  const OPENS = { day_tap_action: { action: 'open-day' } };
  type Day = {
    dayIsOpen: boolean;
    dayDrawn: Date | null;
    slideToDay(day: Date): void;
    leaveDay(keyboard?: boolean): void;
  };
  const opened = (card: CardUnderTest) => (card as unknown as { _day: Day })._day;
  /** Presses a date as a finger does. */
  const tap = async (card: CardUnderTest, date: HTMLElement) => {
    const at = {
      bubbles: true,
      composed: true,
      cancelable: true,
      button: 0,
      isPrimary: true,
      pointerId: 1,
    };
    date.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }));
    date.dispatchEvent(new PointerEvent('pointerup', at));
    await settle(card);
  };
  const focusedDay = (card: CardUnderTest) =>
    card.shadowRoot!.activeElement?.querySelector('.day')?.textContent?.trim();

  it('is the day of the date pressed, the one that goes on too, and comes back to its column', async () => {
    june = { 17: 14, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 }, OPENS);
    expect(columns(card)).toEqual(['17:9', '17*:5 18:4', '18*:5 19:4', '19*:5 20:4', '20*:5']);
    await press(card, 'ArrowRight');
    expect(area(card).scrollLeft).toBe(STEP);

    const again = all(card, '.date-again').find((each) => each.textContent!.includes('18'))!;
    await tap(card, again);
    expect(opened(card).dayIsOpen).toBe(true);
    expect(opened(card).dayDrawn!.getDate()).toBe(18);
    expect($(card, '.list-columns')).toBeNull();
    // The day is not drawn as far along as the columns were scrolled.
    expect(area(card).scrollLeft).toBe(0);

    opened(card).leaveDay(true);
    await settle(card);
    expect(beside(card)).toBe(true);
    expect(area(card).scrollLeft).toBe(STEP);
    expect(focusedDay(card)).toBe('18');
  });

  it('comes back to the part pressed where the day began in a column out of view', async () => {
    june = { 17: 24, 18: 9 };
    const card = await mount({ columns: 2 }, OPENS);
    expect(columns(card)).toEqual(['17:9', '17*:9', '17*:6 18:3', '18*:6']);
    await press(card, 'ArrowRight');
    const back = async (part: number) => {
      await tap(card, all(card, '.date-again')[part]);
      expect(opened(card).dayDrawn!.getDate()).toBe(17);
      opened(card).leaveDay(true);
      await settle(card);
      expect(area(card).scrollLeft).toBe(STEP);
      return card.shadowRoot!.activeElement!.textContent;
    };
    // The date there is for the eye alone, so its first item takes the focus.
    expect(await back(1)).toContain('17-18');
    expect(await back(0)).toContain('17-9');
    // With the day's own date in view, that does.
    await press(card, 'ArrowLeft');
    await tap(card, all(card, '.date-again')[0]);
    opened(card).leaveDay(true);
    await settle(card);
    expect(area(card).scrollLeft).toBe(0);
    expect(focusedDay(card)).toBe('17');
  });

  it('draws a day again that the page left out as read', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2, skip_first_events: 1 }, OPENS);
    await turn(card, 2);
    expect(columns(card)).toEqual(['19:9', '20:9']);
    await tap(card, $(card, '.day')!);
    opened(card).slideToDay(new Date(2026, 5, 18));
    await settle(card);
    opened(card).leaveDay(true);
    await settle(card);
    expect(columns(card)).toEqual(['17:8', '18:9', '19:9', '20:9']);
    expect(focusedDay(card)).toBe('18');
  });

  it('brings the column of the day read last into view', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 }, OPENS);
    await tap(card, $(card, '.day')!);
    expect(opened(card).dayDrawn!.getDate()).toBe(17);
    opened(card).slideToDay(new Date(2026, 5, 20));
    await settle(card);
    opened(card).leaveDay(true);
    await settle(card);
    expect(columns(card)).toEqual(['17:9', '18:9', '19:9', '20:9']);
    expect(focusedDay(card)).toBe('20');
    expect(area(card).scrollLeft).toBe(2 * STEP);
  });

  it('keeps the height the columns had', async () => {
    const card = await mount(
      { columns: 'auto', card_height: '500px', narrow_card_height: '300px' },
      OPENS,
    );
    const height = () => $(card, 'ha-card')!.style.height;
    await tap(card, $(card, '.day')!);
    expect(opened(card).dayIsOpen).toBe(true);
    expect(height()).toBe('500px');
  });

  it('keeps a panel’s height', async () => {
    const panel = await mount({ columns: 'auto' }, OPENS);
    panel.layout = 'panel';
    await redraw(panel);
    await tap(panel, $(panel, '.day')!);
    expect($(panel, 'ha-card')!.style.height).toBe('calc(100svh - var(--header-height, 56px))');
  });
});

describe('what stays as the columns move', () => {
  it('is where the reader is, not an item with focus they scrolled away from', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    all(card, '.day-table .event-button')[0].focus();
    area(card).scrollLeft = 2 * STEP;
    area(card).dispatchEvent(new Event('scroll'));
    june = { ...june, 20: 12 };
    await card.updateEvents(true);
    await settle(card);
    expect(area(card).scrollLeft).toBe(2 * STEP);
    expect(card.shadowRoot!.activeElement?.textContent).toContain('17-0');
  });

  it('is the day in the first column, as items arrive before it', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    await press(card, 'End');
    expect(area(card).scrollLeft).toBe(2 * STEP);
    // A column's worth more on Wednesday puts Friday one further.
    june = { ...june, 17: 18 };
    await card.updateEvents(true);
    await settle(card);
    expect(columns(card)).toEqual(['17:9', '17*:9', '18:9', '19:9', '20:9']);
    expect(area(card).scrollLeft).toBe(3 * STEP);
  });

  it('is the day in the first column, in an area drawn anew at its start', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9 };
    const card = await mount({ columns: 2 });
    await press(card, 'ArrowRight');
    // As a sidebar docking beside it leaves the controller: holding an area no longer drawn.
    const { _listColumns: held } = card as unknown as { _listColumns: { _area: Element } };
    held._area = document.createElement('div');
    area(card).scrollLeft = 0;
    await redraw(card);
    expect(area(card).scrollLeft).toBe(STEP);
  });

  it('is the item with focus, as others come in before it and in other days', async () => {
    june = { 17: 9, 18: 12, 19: 1 };
    const card = await mount({ columns: 2 });
    expect(columns(card)).toEqual(['17:9', '18:9', '18*:3 19:1']);
    const focused = () => card.shadowRoot!.activeElement?.textContent;
    all(card, '.day-table .event-button')
      .find((each) => each.textContent!.includes('18-10'))!
      .focus();
    expect(focused()).toContain('18-10');
    june = { 17: 9, 18: ['Early', ...Array.from({ length: 12 }, (_, at) => `18-${at}`)], 19: 3 };
    await card.updateEvents(true);
    await settle(card);
    expect(columns(card)).toEqual(['17:9', '18:9', '18*:4 19:3']);
    expect(focused()).toContain('18-10');
  });

  it('is the item with focus, as its title is edited and it moves', async () => {
    const items = Array.from({ length: 12 }, (_, at) => `18-${at}`);
    june = { 17: 9, 18: ['Early', ...items], 19: 1 };
    const card = await mount({ columns: 2 });
    all(card, '.day-table .event-button')
      .find((each) => each.textContent!.includes('18-10'))!
      .focus();
    june = { 17: 9, 18: items.map((each) => (each === '18-10' ? '18-10~ later' : each)), 19: 1 };
    await card.updateEvents(true);
    await settle(card);
    expect(card.shadowRoot!.activeElement?.textContent).toContain('18-10~ later');
  });

  it('is the item with focus, from columns to one and back', async () => {
    june = { 17: 12, 18: 9 };
    const card = await mount({ columns: 2 });
    const focused = () => card.shadowRoot!.activeElement?.textContent;
    all(card, '.day-table .event-button')
      .find((each) => each.textContent!.includes('17-10'))!
      .focus();
    const title = focused();
    expect(title).toContain('17-10');
    size.width = 500;
    await redraw(card);
    expect(beside(card)).toBe(false);
    expect(focused()).toBe(title);
    size.width = 960;
    await redraw(card);
    expect(beside(card)).toBe(true);
    expect(focused()).toBe(title);
  });

  it('is a whole day’s own element', async () => {
    const card = await mount();
    const tables = all(card, '.day-table');
    size.width = 500;
    await redraw(card);
    expect(beside(card)).toBe(false);
    expect(all(card, '.day-table')).toEqual(tables);
  });
});
