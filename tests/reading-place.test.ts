/**
 * The row somebody reads, kept as the days are drawn another way (`reading-place.ts`, backlog item
 * 767): another view and back, the sidebar opened and closed, To-do in the days' place, a page turned.
 *
 * happy-dom lays nothing out, so this file does: every event is 50px tall, one under another in the
 * list and at its hour in Grid, in an events area of 300px. How it looks was checked in Chromium and
 * WebKit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { tapTargetOn } from '../src/rendering/activation';
import { eventKey } from '../src/utils/event-key';
import * as Loader from '../src/utils/todos-loader';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year/index';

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

interface Card extends HTMLElement {
  setConfig(config: object): void;
  hass?: Types.Hass;
  readonly effectiveView: string;
  readonly updateComplete: Promise<unknown>;
  requestUpdate(): void;
  openOn(day: Date | null, heading?: Date, opened?: boolean, read?: unknown): void;
  overlayFrame?: { close(): void; hidden: string[] };
  _openOverlay(): void;
  _year: {
    readonly yearDay?: Date;
    showYearOf(day: Date): void;
    turnYear(direction: 1 | -1): boolean;
  };
  _pages: {
    readonly pageRequested: string | null;
    readonly pageShown: string | null;
    goToDay(day: Date): void;
    goToPickedDate(day: string): void;
    keepHeadingDay(day: Date): void;
  };
  _reading: { readonly row: { readonly day: string } | null; hold(): unknown; aim(): void };
  _day: {
    readonly dayIsOpen: boolean;
    openDay(day: Date, keyboard: boolean): void;
  };
  _searchRing: object | null;
  _switcher: { chooseLayout(view: string, side?: undefined, mode?: string): void };
}

const ROW = 50;
const ROOM = 300;
const TOP = 100;
/** How tall the days are in the events area. */
let tall = 0;
/** How far an event of Grid hangs over the area's end. */
let over = 0;
/** How much of its size the card is drawn at. */
let scale = 1;
/** What the calendar holds besides `EVENTS`. */
let more: object[] = [];

const rect = (top: number, height: number, over = 0) =>
  ({ top, bottom: top + height, left: over, right: 900 + over, width: 900, height }) as DOMRect;

const areaOf = (card: Card) => card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;
const eventsOf = (card: Card) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>('.content-container .event-interactive'),
];
const titled = (card: Card, title: string) =>
  eventsOf(card).find((each) => tapTargetOn(each)?.event.summary === title)!;
/** How far under the area's top an event stands, or undefined where it isn't drawn. */
const under = (card: Card, title: string) => {
  const event = titled(card, title);
  return event && event.getBoundingClientRect().top - TOP;
};

/** Where an event stands in the days, whatever is scrolled. */
function standsAt(event: HTMLElement): number {
  const card = (event.getRootNode() as ShadowRoot).host as Card;
  const { start } = tapTargetOn(event)!.event;
  if (card.effectiveView === 'grid') return new Date(start.dateTime!).getHours() * ROW;
  const within = event.closest('.day-column') ?? areaOf(card);
  return [...within.querySelectorAll('.event-interactive')].indexOf(event) * ROW;
}

let recorder: Recorder;
const restore: Array<() => void> = [];

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T06:00:00Z'));
  recorder.install();
  localStorage.clear();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const card = (this.getRootNode() as ShadowRoot).host as Card | undefined;
    const area = card?.shadowRoot && areaOf(card);
    if (area && this === area) return rect(TOP, ROOM * scale);
    if (area?.contains(this) && this.matches('.event-interactive') && tapTargetOn(this)) {
      if (this.matches('.grid-banner')) return rect(TOP + 5, 20);
      const at = (standsAt(this as HTMLElement) - area.scrollTop) * scale;
      return rect(TOP + at, ROW * scale, card!.effectiveView === 'grid' ? over : 0);
    }
    if (area?.contains(this) && this.matches('.grid-day-body')) {
      return rect(TOP - area.scrollTop, 24 * ROW);
    }
    return rect(0, 0);
  });
  tall = 40 * ROW;
  over = 0;
  scale = 1;
  more = [];
  const height = (name: 'scrollHeight' | 'clientHeight' | 'offsetHeight', px: () => number) => {
    const was = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name);
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get(this: Element) {
        if (name === 'offsetHeight' && this.classList.contains('grid-day-body')) return 24 * ROW;
        if (!this.classList.contains('content-container')) return 0;
        const alone = this.querySelectorAll('.grid-day-body').length === 1;
        return name === 'scrollHeight' && alone ? 24 * ROW : px();
      },
    });
    restore.push(() => {
      if (was) Object.defineProperty(HTMLElement.prototype, name, was);
      else Reflect.deleteProperty(HTMLElement.prototype, name);
    });
  };
  height('scrollHeight', () => tall);
  height('clientHeight', () => ROOM);
  height('offsetHeight', () => ROOM);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  restore.splice(0).forEach((each) => each());
  vi.useRealTimers();
  recorder.uninstall();
});

/** Four events a day from Dec 9 on, "Dec 14 c" the third of its day. */
const EVENTS = Array.from({ length: 200 }, (_, at) => {
  const start = new Date(Date.UTC(2026, 11, 9 + Math.floor(at / 4), 8 + 4 * (at % 4)));
  const day = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return {
    uid: `e${at}`,
    summary: `${day} ${'abcd'[at % 4]}`,
    start: { dateTime: start.toISOString() },
    end: { dateTime: new Date(+start + 3_600_000).toISOString() },
  };
});

async function mount(
  config: object = {},
  lists = false,
  before: (card: Card) => void = () => {},
): Promise<Card> {
  // What a card before it chose on this device would have it open in another view.
  localStorage.clear();
  const fake = fakeTodoHass({
    lists: { 'todo.chores': { state: '0', attributes: { supported_features: 127 } } },
  });
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    config_version: 8,
    view: 'agenda',
    agenda: { modes: ['list', 'summary', 'day_cards'] },
    profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
    toolbar: { show: true },
    days_to_show: 7,
    ...(lists && { todo_lists: ['todo.chores'], todos: { sidebar: 'closed' } }),
    ...config,
  });
  card.hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} },
    },
    locale: { language: 'en', time_format: '24', first_weekday: 'monday' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: (_method: string, path: string) => {
      const query = new URLSearchParams(path.split('?')[1]);
      const from = +new Date(query.get('start')!);
      const to = +new Date(query.get('end')!);
      const timed = EVENTS.filter(
        ({ start, end }) => +new Date(start.dateTime) < to && +new Date(end.dateTime) > from,
      );
      return Promise.resolve([...more, ...timed]);
    },
    callService: () => {},
  } as unknown as Types.Hass;
  before(card);
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1100);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  return card;
}

const show = async (card: Card, view: string) => {
  card._switcher.chooseLayout(view);
  await settle([card]);
};
/** Scrolls the area as a hand does, an event to so far under its top. */
const scrollTo = (card: Card, title: string, px = 0) => {
  areaOf(card).scrollTop = standsAt(titled(card, title)) - px;
};
const press = async (card: Card, selector: string) => {
  card.shadowRoot!.querySelector<HTMLElement>(selector)!.click();
  await settle([card]);
};
/** Presses ‹ (0), ⌂ (1) or › (-1). */
const turn = async (card: Card, at: 0 | 1 | -1) => {
  const buttons = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment')];
  buttons[at < 0 ? buttons.length - 1 : at].click();
  await settle([card]);
};

describe('the row read', () => {
  it('comes along to another view, on the page it was read on, and back', async () => {
    const card = await mount();
    for (const view of ['column', 'grid', 'month']) {
      scrollTo(card, 'Dec 14 c');
      await show(card, view);
      expect(card.effectiveView).toBe(view);
      if (view !== 'month') {
        const at = under(card, 'Dec 14 c');
        expect(at, view).toBeGreaterThanOrEqual(0);
        expect(at, view).toBeLessThanOrEqual(ROOM - ROW);
        // Today stays on it.
        expect(titled(card, 'Dec 9 a'), view).toBeDefined();
      }
      await show(card, 'list');
      expect(card._pages.pageRequested, view).toBeNull();
      expect(under(card, 'Dec 14 c'), view).toBe(0);
    }
  });

  it('opens a page of its own only where the one it was read on leaves its day out', async () => {
    const card = await mount({
      agenda: { modes: ['list', 'day_cards'], day_cards: { days_to_show: 3 } },
    });
    scrollTo(card, 'Dec 10 b');
    await show(card, 'column');
    expect(card._pages.pageRequested).toBeNull();
    await show(card, 'list');
    scrollTo(card, 'Dec 14 c');
    await show(card, 'column');
    expect(titled(card, 'Dec 14 c')).toBeDefined();
    expect(titled(card, 'Dec 9 a')).toBeUndefined();
  });

  it('is nobody’s once somebody turned the page or asked for a day', async () => {
    const card = await mount();
    scrollTo(card, 'Dec 14 c');
    await show(card, 'month');
    await turn(card, -1);
    await show(card, 'list');
    expect(card._pages.pageRequested).toBe('2027-01-01');
    expect(areaOf(card).scrollTop).toBe(0);

    // In the very task that switched.
    const other = await mount();
    scrollTo(other, 'Dec 11 c');
    other._switcher.chooseLayout('month');
    other._pages.goToDay(new Date('2027-02-10T00:00:00'));
    await settle([other]);
    await show(other, 'list');
    expect(other._pages.pageRequested).toBe('2027-02-01');
  });

  it('outlasts days that turn out shorter, which the browser moves up, but no hand', async () => {
    const card = await mount();
    for (const [height, back] of [
      [350, 0],
      [2000, undefined],
    ] as const) {
      scrollTo(card, 'Dec 14 c');
      card._switcher.chooseLayout('list', undefined, 'summary');
      await settle([card]);
      expect(areaOf(card).scrollTop).toBeGreaterThan(50);
      tall = height;
      areaOf(card).scrollTop = 50;
      card._switcher.chooseLayout('list', undefined, 'list');
      tall = 40 * ROW;
      await settle([card]);
      if (back === undefined) expect(under(card, 'Dec 14 c')).not.toBe(0);
      else expect(under(card, 'Dec 14 c')).toBe(back);
    }
  });

  it('stays where it stood as the sidebar opens and closes, and focus with it', async () => {
    const card = await mount({}, true);
    const docked = () => card.shadowRoot!.querySelector('.todo-sidebar') !== null;
    expect(docked()).toBe(false);
    scrollTo(card, 'Dec 11 b', 20);
    titled(card, 'Dec 11 c').focus();
    for (const open of [true, false]) {
      const area = areaOf(card);
      await press(card, '.todos-button');
      expect(docked()).toBe(open);
      expect(areaOf(card)).not.toBe(area);
      expect(under(card, 'Dec 11 b')).toBe(20);
      expect(tapTargetOn(card.shadowRoot!.activeElement)?.event.summary).toBe('Dec 11 c');
    }
    // Grid's hours, whatever is on them.
    await show(card, 'grid');
    areaOf(card).scrollTop = 555;
    await press(card, '.todos-button');
    expect(areaOf(card).scrollTop).toBe(555);
  });

  it('waits while To-do stands in its place', async () => {
    const card = await mount({}, true);
    scrollTo(card, 'Dec 12 d', 10);
    await show(card, 'todos');
    expect(areaOf(card)).toBeNull();
    await show(card, 'list');
    expect(under(card, 'Dec 12 d')).toBe(10);
  });

  it('takes a year to its day, and comes from the one a year was turned to', async () => {
    const file = async () => ({ STAMP: 'YEAR_STAMP', install: () => YearFile });
    setYearImporter(file as unknown as Parameters<typeof setYearImporter>[0]);
    const card = await mount();
    const year = () => card._year.yearDay!.toDateString();
    card._pages.goToDay(new Date('2028-08-18T00:00:00'));
    await settle([card]);
    const page = card._pages.pageRequested;
    await show(card, 'year');
    // The first day of the twelve months that hold it.
    expect(year()).toBe('Wed Dec 01 2027');
    // Nobody went anywhere in it, so the page is where it was.
    await show(card, 'list');
    expect(card._pages.pageRequested).toBe(page);

    await show(card, 'year');
    card._year.turnYear(1);
    await settle([card]);
    await show(card, 'list');
    expect(card._pages.pageRequested).toBe('2028-12-01');
    // A date picked there as well.
    await show(card, 'year');
    card._year.showYearOf(new Date('2027-03-10T00:00:00'));
    await settle([card]);
    await show(card, 'list');
    expect(card._pages.pageRequested).toBe('2027-03-10');
    // From home it is at home again.
    await turn(card, 1);
    await show(card, 'year');
    expect(year()).toBe('Wed Dec 09 2026');
  });

  it('is first in full size, on the page it was read on, and stays the card’s', async () => {
    const card = await mount();
    let params: { day: Date | null; read?: unknown } | undefined;
    card.addEventListener('show-dialog', (ev) => {
      params = (ev as CustomEvent<{ dialogParams: typeof params }>).detail.dialogParams;
    });
    const open = async () => {
      card._openOverlay();
      const { day, read } = params!;
      const full = await mount({}, false, (made) => {
        made.overlayFrame = { close: () => {}, hidden: [] };
        made.openOn(day, undefined, undefined, read);
      });
      return full;
    };
    expect(areaOf(await open()).scrollTop).toBe(0);
    scrollTo(card, 'Dec 14 c', 30);
    const full = await open();
    expect(full._pages.pageRequested).toBeNull();
    expect(under(full, 'Dec 14 c')).toBe(0);
    expect(under(card, 'Dec 14 c')).toBe(30);
  });

  it('is found in the card’s own pixels while a dialog growing draws it smaller', async () => {
    const card = await mount();
    scrollTo(card, 'Dec 14 c');
    const stands = areaOf(card).scrollTop;
    await show(card, 'month');
    scale = 0.5;
    await show(card, 'list');
    expect(areaOf(card).scrollTop).toBe(stands);
  });

  it('is no banner of Grid’s, which stands above the hours wherever they are', async () => {
    const day = (date: string) => ({ date });
    more = [{ uid: 't', summary: 'Trip', start: day('2026-12-13'), end: day('2026-12-15') }];
    const card = await mount();
    await show(card, 'grid');
    expect(titled(card, 'Trip')?.closest('.grid-allday-row')).toBeTruthy();
    areaOf(card).scrollTop = 450;
    await show(card, 'list');
    expect(under(card, 'Dec 9 b')).toBe(0);
  });

  it('is only its day where no event can be pressed', async () => {
    const card = await mount({ event_tap_action: { action: 'none' } }, true);
    const days = () => [...card.shadowRoot!.querySelectorAll<HTMLElement>('.day-table')];
    expect(days().length).toBeGreaterThan(3);
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      const at = days().indexOf(this as HTMLElement);
      return at < 0 ? rect(TOP, ROOM) : rect(TOP + at * 200 - areaOf(card).scrollTop, 200);
    });
    areaOf(card).scrollTop = 470;
    await press(card, '.todos-button');
    expect(areaOf(card).scrollTop).toBe(470);
  });
});

describe('what is asked for later', () => {
  const next = (card: Card) => {
    const buttons = card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment');
    buttons[buttons.length - 1].click();
  };
  const threeDays = { agenda: { modes: ['list', 'day_cards'], day_cards: { days_to_show: 3 } } };

  it('wins over a place not given back yet, and over one only scrolled to', async () => {
    const card = await mount();
    scrollTo(card, 'Dec 11 c');
    card._switcher.chooseLayout('month');
    card._pages.goToDay(new Date('2027-02-10T00:00:00'));
    // Before anything is drawn.
    await show(card, 'grid');
    expect(card._pages.pageRequested).toMatch(/^2027-02/);

    const other = await mount();
    scrollTo(other, 'Dec 14 c');
    next(other);
    await show(other, 'grid');
    expect(other._pages.pageRequested).toBe('2026-12-16');
  });

  it('is a day picked on the same page, though the list is scrolled further', async () => {
    const card = await mount({}, true);
    scrollTo(card, 'Dec 14 c');
    card._pages.goToPickedDate('2026-12-10');
    card._pages.keepHeadingDay(new Date('2026-12-10T00:00:00'));
    card.requestUpdate();
    await settle([card]);
    expect(card._reading.row).toBeNull();
    // Nobody moved the list, so the sidebar doesn't either.
    await press(card, '.todos-button');
    expect(under(card, 'Dec 14 c')).toBe(0);
  });

  it('starts the page it turns at its top while a place is still to be given back', async () => {
    const card = await mount();
    scrollTo(card, 'Dec 14 c');
    card._switcher.chooseLayout('list', undefined, 'summary');
    next(card);
    await settle([card]);
    expect(card._pages.pageRequested).toBe('2026-12-16');
    expect(areaOf(card).scrollTop).toBe(0);

    // In the same form as well, as Day Cards are about to draw fewer days.
    scrollTo(card, 'Dec 18 c');
    card._reading.hold();
    card._reading.aim();
    next(card);
    await settle([card]);
    expect(areaOf(card).scrollTop).toBe(0);
  });

  it.each([true, false])('is a scroll while the page is on its way, by hand: %s', async (hand) => {
    const card = await mount({
      ...threeDays,
      // A calendar of its own, whose pages no other card has loaded.
      profiles: [{ id: 'anna', name: 'Anna', calendars: [`calendar.anna_${hand}`] }],
    });
    card._pages.goToDay(new Date('2026-12-30T00:00:00'));
    await settle([card]);
    scrollTo(card, 'Jan 4 c');
    let answer = () => {};
    const waits = new Promise<void>((resolve) => (answer = resolve));
    const { callApi } = card.hass!;
    card.hass!.callApi = ((...call: Parameters<typeof callApi>) =>
      waits.then(() => callApi(...call))) as typeof callApi;
    await show(card, 'column');
    expect(card._pages.pageShown).not.toBe(card._pages.pageRequested);
    areaOf(card).scrollTop = 123;
    if (hand) areaOf(card).dispatchEvent(new Event('wheel', { bubbles: true, composed: true }));
    answer();
    await settle([card]);
    await settle([card]);
    expect(card._pages.pageShown).toBe(card._pages.pageRequested);
    if (hand) expect(areaOf(card).scrollTop).toBe(123);
    else expect(areaOf(card).scrollTop).not.toBe(123);
  });

  it('leaves a search result its ring, on the page that holds it', async () => {
    const card = await mount(threeDays);
    const ring = { day: '2026-12-14', page: null, until: Date.now() + 60_000, target: {} };
    card._searchRing = ring;
    card._switcher.chooseLayout('column');
    expect(card._searchRing).toBe(ring);
    expect(ring.page).not.toBeNull();
    expect(ring.page).toBe(card._pages.pageRequested);
  });
});

it('reads Grid’s day off its heads where no event can be pressed', async () => {
  const card = await mount({ event_tap_action: { action: 'none' } });
  await show(card, 'grid');
  const heads = [...card.shadowRoot!.querySelectorAll('.grid-day-header')];
  expect(heads).toHaveLength(7);
  vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
    const at = heads.indexOf(this);
    if (at < 0) return rect(TOP, ROOM);
    const left = at * 200 - areaOf(card).scrollLeft;
    return { ...rect(TOP, 40), left, right: left + 200, width: 200 } as DOMRect;
  });
  areaOf(card).scrollLeft = 420;
  expect(card._reading.row?.day).toBe('2026-12-11');
});

describe('the scroll', () => {
  it('starts another page of Agenda at its top, and leaves Grid at its hours', async () => {
    const card = await mount();
    scrollTo(card, 'Dec 12 c');
    await turn(card, -1);
    expect(card._pages.pageRequested).toBe('2026-12-16');
    expect(areaOf(card).scrollTop).toBe(0);
    scrollTo(card, 'Dec 18 a');
    await turn(card, 0);
    expect(areaOf(card).scrollTop).toBe(0);

    await show(card, 'grid');
    areaOf(card).scrollTop = 400;
    await turn(card, -1);
    expect(areaOf(card).scrollTop).toBe(400);
  });

  it('goes sideways only where a hand could take it', async () => {
    const card = await mount();
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(816);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    over = 16;
    for (const [overflow, left] of [
      ['hidden', 0],
      ['auto', 16],
    ] as const) {
      scrollTo(card, 'Dec 14 c');
      areaOf(card).style.overflowX = overflow;
      await show(card, 'grid');
      expect(areaOf(card).scrollLeft, overflow).toBe(left);
      await show(card, 'list');
    }
  });

  it('is not left behind for the view after', async () => {
    const card = await mount();
    await show(card, 'grid');
    areaOf(card).scrollTop = 450;
    // The first event wholly in view, at 12:00 on the first day, is the list's second.
    await show(card, 'list');
    expect(under(card, 'Dec 9 b')).toBe(0);
  });
});

describe('one day’s hours in Grid', () => {
  const times = (mode: string) => ({
    time_grid: { mode, start_time: '00:00', end_time: '24:00' },
  });
  const both = () => mount({ ...times('day'), height: '400px' });
  /** Scrolls the hours as a hand does. */
  const wheel = async (card: Card, top: number) => {
    areaOf(card).dispatchEvent(new Event('wheel'));
    areaOf(card).scrollTop = top;
    areaOf(card).dispatchEvent(new Event('scroll'));
    await settle([card]);
  };
  const shown = (card: Card, title: string) => {
    const at = under(card, title);
    expect(at, title).toBeGreaterThanOrEqual(0);
    expect(at, title).toBeLessThanOrEqual(ROOM - ROW);
  };

  it('open at what was read in the list, and lead back to it', async () => {
    const card = await both();
    for (const title of ['Dec 14 d', 'Dec 14 a']) {
      scrollTo(card, title);
      await show(card, 'grid');
      expect(card.shadowRoot!.querySelectorAll('.grid-day-body')).toHaveLength(1);
      shown(card, title);
      // They stand there, and nobody has scrolled them.
      expect(areaOf(card).scrollTop, title).toBeGreaterThan(100);
      await show(card, 'list');
      expect(under(card, title)).toBe(0);
    }
  });

  it('are where somebody left them, while the same is read in the list', async () => {
    const card = await both();
    scrollTo(card, 'Dec 14 a');
    await show(card, 'grid');
    await wheel(card, 590);
    await show(card, 'list');
    expect(under(card, 'Dec 14 b')).toBe(0);
    await show(card, 'grid');
    expect(areaOf(card).scrollTop).toBe(590);
    // Another one read since goes before the hour, and again where Grid was turned away meanwhile.
    for (const turns of [false, true]) {
      if (turns) await turn(card, -1);
      await show(card, 'list');
      card._pages.goToDay(new Date('2026-12-14T00:00:00'));
      await settle([card]);
      scrollTo(card, 'Dec 14 d', 5);
      await show(card, 'grid');
      shown(card, 'Dec 14 d');
    }
  });

  it('open at it where several days become one', async () => {
    const card = await mount({ height: '400px', ...times('days') });
    await show(card, 'grid');
    expect(card.shadowRoot!.querySelectorAll('.grid-day-body').length).toBeGreaterThan(1);
    areaOf(card).scrollTop = 14 * ROW;
    const { day } = card._reading.row!;
    deliverWidth(card, 200);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect(card.shadowRoot!.querySelectorAll('.grid-day-body')).toHaveLength(1);
    expect([day, card._reading.row?.day]).toEqual(['2026-12-09', '2026-12-09']);
    shown(card, 'Dec 9 c');
  });

  it('say nothing of what is read where they opened by themselves', async () => {
    const card = await both();
    const tops: Array<[string, number]> = [];
    const top = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!;
    vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (
      this: Element,
      to: number,
    ) {
      tops.push([card.effectiveView, to]);
      top.set!.call(this, to);
    });
    await show(card, 'grid');
    expect(areaOf(card).scrollTop).toBeGreaterThan(0);
    // Not for a moment at the start of the day either.
    expect(tops.filter(([view, to]) => view === 'grid' && to === 0)).toEqual([]);
    expect(card._reading.row).toBeNull();
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(card._reading.row).toBeNull();
    await show(card, 'list');
    expect([card._pages.pageRequested, areaOf(card).scrollTop]).toEqual([null, 0]);
  });
});

it('is nothing any more once home was pressed, though nothing was scrolled there', async () => {
  const card = await mount();
  scrollTo(card, 'Dec 14 a');
  // The first of its column.
  await show(card, 'column');
  expect([card._reading.row?.day, areaOf(card).scrollTop]).toEqual(['2026-12-14', 0]);
  await turn(card, 1);
  expect(card._reading.row).toBeNull();
  await show(card, 'list');
  expect([card._pages.pageRequested, areaOf(card).scrollTop]).toEqual([null, 0]);
});

it('is the day open over the list, not the row behind it', async () => {
  const card = await mount();
  scrollTo(card, 'Dec 14 c');
  card._day.openDay(new Date('2026-12-10T00:00:00'), false);
  await settle([card]);
  expect(card._day.dayIsOpen).toBe(true);
  await show(card, 'grid');
  // Which draws that row as well.
  expect(titled(card, 'Dec 14 c')).toBeDefined();
  expect(card._reading.row?.day).toBe('2026-12-10');
  // Nothing scrolled the hours down to it: the day’s name has no place in this layout.
  expect(areaOf(card).scrollTop).toBeLessThanOrEqual(0);
});

it('tells an event of a calendar two people have by whose it is', () => {
  const key = (owner: string, more: object = {}) =>
    eventKey({
      summary: 'Swim',
      start: { dateTime: '2026-12-09T08:00:00Z' },
      end: { dateTime: '2026-12-09T09:00:00Z' },
      uid: 'swim',
      _entityId: 'calendar.family',
      _matchedConfig: { entity: 'calendar.family', _ownerId: owner },
      ...more,
    } as Types.CalendarEventData);
  expect(key('anna')).not.toBe(key('ben'));
  expect(key('anna')).not.toBe(key('anna', { recurrence_id: '20261209' }));
  // Two trips that overlap, from a calendar that gives neither an id, on a day of both.
  const trip = (date: string) => key('anna', { uid: undefined, _source: { start: { date } } });
  expect(trip('2026-12-10')).not.toBe(trip('2026-12-11'));
  // Its title is what the view makes of it.
  expect(key('anna')).toBe(
    key('anna', { summary: 'Swim (3)', _source: { uid: 'swim', summary: 'Swim' } }),
  );
});
