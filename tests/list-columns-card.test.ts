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
import { pushed } from './helpers/todo-fakes';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import { ListColumnsController } from '../src/rendering/list-columns-controller';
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

/** The card's sizes, and what stands on it but the events area. */
const size = { width: 960, height: 600, chrome: 100, screen: 600 };

const rect = (top: number, height: number, width = 0): DOMRect =>
  ({ top, bottom: top + height, left: 0, right: width, x: 0, y: top, width, height }) as DOMRect;

/** An item's height: the number its title ends with, or 50px. */
const heightOf = (row: Element): number =>
  Number(row.querySelector('.event-title')?.textContent?.match(/@(\d+)/)?.[1] ?? 50);

const isRow = (row: Element) => !row.classList.contains('event-gap-row');
const rowsIn = (within: Element) => [...within.querySelectorAll('tr')].filter(isRow);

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
      return size.height - size.chrome + under;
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
    if (this.matches('.list-columns')) return rect(0, 0, size.width);
    if (this.matches('.day-table tr')) return rect(0, isRow(this) ? heightOf(this) : 0);
    if (this.matches('.day-table')) {
      return rect(
        0,
        rowsIn(this).reduce((sum, row) => sum + heightOf(row), 0),
      );
    }
    if (this.matches('.date-column *')) return rect(0, 46);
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
/** To-dos due on the 17th, by title. */
let due: string[] = [];
let restore = () => {};

const events = (): Types.CalendarEventData[] =>
  Object.entries(june).flatMap(([day, items]) =>
    (typeof items === 'number' ? Array.from({ length: items }, (_, at) => `${day}-${at}`) : items)
      .map((summary, index) => ({ summary, at: Number(summary.split('-')[1] ?? index) }))
      .map(({ summary, at }) => ({
        summary,
        uid: summary,
        start: { dateTime: new Date(2026, 5, Number(day), 8, at).toISOString() },
        end: { dateTime: new Date(2026, 5, Number(day), 9, at).toISOString() },
      })),
  );

const hass = () => ({
  states: Object.fromEntries(
    ['calendar.anna', 'todo.chores'].map((id) => [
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
  callApi: async (_method: string, path: string) => {
    const query = new URLSearchParams(path.split('?')[1]);
    const [from, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    return events().filter(
      ({ start }) => new Date(start.dateTime!) >= from && new Date(start.dateTime!) < to,
    );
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

const CONFIG = {
  type: 'custom:calendar-card-pro-dev',
  config_version: 8,
  profiles: [{ calendars: ['calendar.anna'] }],
  days_to_show: 4,
  event_gap: 0,
  toolbar: { show: true },
};

async function mount(list: unknown = { columns: 'auto' }, more: object = {}) {
  localStorage.clear();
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

const beside = (card: CardUnderTest) => $(card, '.list-columns')!.classList.contains('beside');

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
  Object.assign(size, { width: 960, height: 600, chrome: 100, screen: 600 });
  june = { 17: 4, 18: 3, 19: 2, 20: 3 };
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
    const steps = ListColumnsController.prototype as unknown as Record<string, () => unknown>;
    const draw = vi.spyOn(steps, 'draw');
    const fit = vi.spyOn(steps, '_fit');
    const card = await mount(list ?? undefined, list ? {} : { agenda: undefined });
    expect($(card, '.list-columns')).toBeNull();
    expect(all(card, '.content-container > .day-table')).toHaveLength(4);
    expect($(card, 'ha-card')!.className).not.toMatch(/columns/);
    // Asked with each draw whether there are any, and nothing measured.
    expect(draw).toHaveBeenCalled();
    expect(draw.mock.results.every(({ value }) => value === undefined)).toBe(true);
    expect(fit).not.toHaveBeenCalled();
  });

  it('is every card so far', () => expect(DEFAULT_CONFIG.list).toBeUndefined());

  it.each([
    ['another layout', { view: 'month' }],
    ['lanes', { lanes: true }],
  ])('has none either with %s', async (_name, more) => {
    expect($(await mount({ columns: 'auto' }, more), '.list-columns')).toBeNull();
  });
});

describe('the columns', () => {
  it('start each with a new day while all of it fits', async () => {
    const card = await mount();
    expect(columns(card)).toEqual(['17:4', '18:3', '19:2 20:3']);
    expect($(card, 'ha-card')!.className).toContain('list-in-columns');
    expect($(card, 'ha-card')!.className).not.toContain('columns-scroll');
    expect($(card, '.list-foot')).toBeNull();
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
    expect($(card, '.date-again')!.closest('[aria-hidden="true"]')).not.toBeNull();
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
    expect(rule('.beside > .ends-column')).toEqual({ 'margin-bottom': '-24px' });
    const card = await mount();
    const ends = all(card, '.list-part').map((part) => part.classList.contains('ends-column'));
    expect(ends).toEqual([true, true, false, true]);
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
    expect(columns(card)).toEqual(['17*:6', '18:2']);
    expect($(card, '.event-title')!.textContent).toContain('17-18');
    expect($(card, '.date-again')!.closest('[aria-hidden="true"]')).toBeNull();
    expect($(card, '.date-column [role="heading"]')!.textContent!.trim()).toBe(
      'Wednesday, June 17 continues',
    );
    await turn(card, 0);
    expect(columns(card)[0]).toBe('17:9');
  });

  it('opens the days just before a page nothing led to, at their end', async () => {
    june = { 13: 9, 14: 9, 15: 9, 16: 9, 17: 1 };
    const card = await mount({ columns: 2 });
    await turn(card, 0);
    expect(page(card)).toBe('2026-06-13');
    expect(columns(card)).toEqual(['13:9', '14:9', '15:9', '16:9']);
    expect(area(card).scrollLeft).toBe(2 * STEP);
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

  it('turns by whole pages where the latest day is first, and passes over none', async () => {
    june = { 17: 9, 18: 9, 19: 9, 20: 9, 21: 1 };
    const card = await mount({ columns: 2, event_order: 'latest_first' });
    expect(columns(card)).toEqual(['20:9', '19:9', '18:9', '17:9']);
    await turn(card, 2);
    expect(page(card)).toBe('2026-06-21');
    await turn(card, 0);
    expect(page(card)).toBeNull();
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

  it('starts over at home', async () => {
    june = { 17: 24, 18: 9 };
    const card = await mount({ columns: 2 });
    await press(card, 'End');
    await turn(card, 1);
    expect(area(card).scrollLeft).toBe(0);
    expect(page(card)).toBeNull();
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
