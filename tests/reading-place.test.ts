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
import { dayAddOn, tapTargetOn } from '../src/rendering/activation';
import { getLocalDateKey } from '../src/utils/dates';
import { eventIdentity, eventKey } from '../src/utils/event-key';
import { clearPageStore } from '../src/utils/events';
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
  updateEvents(how: 'reload'): Promise<void>;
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
    turnPage(direction: 1 | -1): void;
    goToPickedDate(day: string): void;
    keepHeadingDay(day: Date): void;
  };
  _reading: {
    readonly row: { readonly day: string; readonly key?: string } | null;
    hold(): unknown;
    aim(): void;
    settle(): void;
  };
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
  // A clock put away keeps what waits on it, and that its card.
  vi.clearAllTimers();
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
    // As tall as its days, so a list turns its pages rather than scrolling on.
    card_height: 'auto',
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
/** Scrolls the area as a hand does. */
const drag = (card: Card, top: number) => {
  areaOf(card).dispatchEvent(new Event('wheel'));
  areaOf(card).scrollTop = top;
  areaOf(card).dispatchEvent(new Event('scroll'));
};
/** The same, an event to so far under its top. */
const scrollTo = (card: Card, title: string, px = 0) =>
  drag(card, standsAt(titled(card, title)) - px);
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
  /** What an event's title is by now. */
  let name = (title: string) => title;
  beforeEach(() => {
    clearPageStore();
    name = (title) => title;
  });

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

  it.each([
    ['e22', 'the one'],
    // As a calendar gives a whole series one id, with nothing to tell its days apart.
    ['series', 'its day’s'],
  ])('is found by its id where its title is edited as the view changes, %s', async (uid) => {
    const card = await mount({}, false, (each) => {
      const { callApi } = each.hass as unknown as { callApi(...args: string[]): Promise<Event[]> };
      type Event = { summary: string; uid: string };
      const named = async (...args: string[]) =>
        (await callApi(...args)).map((event) =>
          / c$/.test(event.summary)
            ? { ...event, uid: uid === 'series' ? uid : event.uid, summary: name(event.summary) }
            : event,
        );
      each.hass = { ...each.hass, callApi: named } as unknown as Types.Hass;
    });
    scrollTo(card, 'Dec 14 c');
    name = (title) => title.replace(' c', ' edited');
    card._switcher.chooseLayout('column');
    await card.updateEvents('reload');
    await settle([card]);
    const at = under(card, 'Dec 14 edited');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThanOrEqual(ROOM - ROW);
    expect(card._reading.row?.day).toBe('2026-12-14');
    // Back in the list it stands first, not its day.
    await show(card, 'list');
    expect(under(card, 'Dec 14 edited')).toBe(0);
  });

  it('is on its own day where only that one of a series was renamed', async () => {
    more = [10, 12, 14].map((day) => ({
      uid: 'swim',
      summary: 'Swim',
      start: { dateTime: `2026-12-${day}T21:00:00Z` },
      end: { dateTime: `2026-12-${day}T22:00:00Z` },
    }));
    const card = await mount();
    const swims = eventsOf(card).filter((each) => tapTargetOn(each)?.event.summary === 'Swim');
    expect(swims).toHaveLength(3);
    drag(card, standsAt(swims[1]));
    more = more.map((event, at) => (at === 1 ? { ...event, summary: 'Swim late' } : event));
    card._switcher.chooseLayout('column');
    await card.updateEvents('reload');
    await settle([card]);
    await show(card, 'list');
    expect(under(card, 'Swim late')).toBe(0);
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
      if (back === undefined) drag(card, 50);
      else areaOf(card).scrollTop = 50;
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
    drag(card, 555);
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
      const full = await mount({ scroll: 'off' }, false, (made) => {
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
    drag(card, 450);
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
    drag(card, 470);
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
  areaOf(card).dispatchEvent(new Event('wheel'));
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
    drag(card, 400);
    await turn(card, -1);
    expect(areaOf(card).scrollTop).toBe(400);
  });

  it.each([
    ['hidden', 0],
    ['auto', 16],
  ])('goes sideways only where a hand could take it: %s', async (overflow, left) => {
    const card = await mount();
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(816);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    over = 16;
    scrollTo(card, 'Dec 14 c');
    areaOf(card).style.overflowX = overflow;
    await show(card, 'grid');
    expect(areaOf(card).scrollLeft).toBe(left);
  });

  it('is not left behind for the view after', async () => {
    const card = await mount();
    await show(card, 'grid');
    drag(card, 450);
    // The first event wholly in view, at 12:00 on the first day, is the list's second.
    await show(card, 'list');
    expect(under(card, 'Dec 9 b')).toBe(0);
  });
});

describe('the keyboard’s focus on a page turned (backlog item 946)', () => {
  const COLUMNS = { min_days_fallback: 'cramp', min_days_to_show: 7 };
  /** Whether focus shows its ring, as it does not after a press by pointer. */
  let ring = true;
  beforeEach(() => {
    // A page another test's card turned to would be drawn as that card had it.
    clearPageStore();
    ring = true;
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ':focus-visible' ? ring : matches.call(this, selector);
    });
  });
  const focused = (card: Card) => card.shadowRoot!.activeElement as HTMLElement | null;
  const dayOn = (card: Card) => {
    const at = dayAddOn(focused(card));
    return at === undefined ? undefined : getLocalDateKey(new Date(at));
  };
  /** Turns the page without pressing anything, which would take focus itself: once at most. */
  const turnPage = async (card: Card) => {
    const given: EventTarget[] = [];
    const hear = (ev: Event) => given.push(ev.target!);
    card.shadowRoot!.addEventListener('focusin', hear);
    card._pages.turnPage(1);
    await settle([card]);
    card.shadowRoot!.removeEventListener('focusin', hear);
    expect(given.length).toBeLessThanOrEqual(1);
  };
  const GRID = {
    view: 'time_grid',
    time_grid: { mode: 'days', scroll: 'off', days: { ...COLUMNS, days_to_show: 7 } },
  };
  /** Dec 21 without an event, where the page before has four on Dec 14. */
  const emptied = (card: Card) => {
    const { hass } = card;
    const { callApi } = hass as unknown as { callApi(...args: string[]): Promise<object[]> };
    const without = async (...args: string[]) =>
      (await callApi(...args)).filter(
        (event) => !(event as { summary: string }).summary.startsWith('Dec 21'),
      );
    card.hass = { ...hass, callApi: without } as unknown as Types.Hass;
  };

  it.each(['list', 'summary'])('goes on from the first date in %s', async (mode) => {
    const card = await mount({ agenda: { mode, modes: ['list', 'summary', 'day_cards'] } });
    (titled(card, 'Dec 14 b') ?? eventsOf(card).slice(-1)[0]).focus();
    expect(focused(card)).not.toBeNull();
    await turnPage(card);
    expect(dayOn(card)).toBe('2026-12-16');
    expect(areaOf(card).scrollTop).toBe(0);
  });

  it('goes on from the date in the same column in Day Cards and Grid', async () => {
    for (const config of [{ agenda: { mode: 'day_cards', day_cards: COLUMNS } }, GRID]) {
      const card = await mount(config, false, emptied);
      titled(card, 'Dec 14 b').focus();
      areaOf(card).scrollTop = 120;
      await turnPage(card);
      expect(dayOn(card)).toBe('2026-12-21');
      // A page of Day Cards starts at its top, and Grid's keeps its hours.
      expect(areaOf(card).scrollTop).toBe('view' in config ? 120 : 0);
      card.remove();
    }
  });

  it('is on the first event where the dates can’t be pressed', async () => {
    const card = await mount({ day_tap_action: { action: 'none' } });
    expect(card.shadowRoot!.querySelector('.day-add-button, .day-opens-apart')).toBeNull();
    titled(card, 'Dec 14 b').focus();
    await turnPage(card);
    expect(tapTargetOn(focused(card)!)?.event.summary).toBe('Dec 16 a');
  });

  it.each([
    ['Day Cards', { agenda: { mode: 'day_cards', day_cards: COLUMNS } }],
    ['Grid', GRID],
  ])('is on the page’s first event in %s where that column has none either', async (_, layout) => {
    const card = await mount({ day_tap_action: { action: 'none' }, ...layout }, false, emptied);
    titled(card, 'Dec 14 b').focus();
    await turnPage(card);
    expect(tapTargetOn(focused(card)!)?.event.summary).toBe('Dec 16 a');
  });

  it('is on the title where a page has nothing to press', async () => {
    const card = await mount({ day_tap_action: { action: 'none' }, ...GRID }, false, (each) => {
      const { hass } = each;
      const { callApi } = hass as unknown as { callApi(...args: string[]): Promise<object[]> };
      const some = async (...args: string[]) =>
        (await callApi(...args)).filter(
          (event) => (event as { summary: string }).summary < 'Dec 16',
        );
      each.hass = { ...hass, callApi: some } as unknown as Types.Hass;
    });
    titled(card, 'Dec 14 b').focus();
    await turnPage(card);
    expect(eventsOf(card)).toHaveLength(0);
    expect(focused(card)!.matches('.toolbar-month-button')).toBe(true);
  });

  it('goes back to the first date in Summary where its own is drawn again for another day', async () => {
    const card = await mount({ agenda: { mode: 'summary', modes: ['list', 'summary'] } });
    const date = [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>('.content-container .day-add-button'),
    ].slice(-1)[0];
    date.focus();
    expect(dayOn(card)).toBe('2026-12-15');
    await turnPage(card);
    expect(date.isConnected).toBe(true);
    expect(dayOn(card)).toBe('2026-12-16');
  });

  it('goes back to the first date though the new page is drawn twice before it is whole', async () => {
    const card = await mount({ agenda: { mode: 'summary', modes: ['list', 'summary'] } });
    const date = [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>('.content-container .day-add-button'),
    ].slice(-1)[0];
    date.focus();
    // As where one calendar has answered and another has not.
    const { _host: host } = card._reading as unknown as { _host: { pageDrawn(): boolean } };
    const whole = vi.spyOn(host, 'pageDrawn').mockReturnValue(false);
    await turnPage(card);
    expect(focused(card)).toBe(date);
    expect(dayOn(card)).toBe('2026-12-22');
    card.requestUpdate();
    await settle([card]);
    whole.mockRestore();
    card.requestUpdate();
    await settle([card]);
    expect(dayOn(card)).toBe('2026-12-16');
  });

  it('brings into view an event drawn again for another day in Day Cards', async () => {
    // Once a week, the eighth of its day.
    more = ['14', '21'].flatMap((day) =>
      ['Tea', 'Walk', 'Bath', 'Gym'].map((summary, at) => ({
        uid: summary,
        summary,
        start: { dateTime: `2026-12-${day}T21:${at}0:00Z` },
        end: { dateTime: `2026-12-${day}T22:30:00Z` },
      })),
    );
    const card = await mount({ agenda: { mode: 'day_cards', day_cards: COLUMNS } });
    const gym = titled(card, 'Gym');
    gym.focus();
    await turnPage(card);
    expect(focused(card)).toBe(gym);
    expect(tapTargetOn(gym)?.event.start.dateTime).toContain('12-21');
    expect(under(card, 'Gym')! + ROW).toBeLessThanOrEqual(ROOM);
  });

  it('is left alone elsewhere on the page, and never given to a pointer', async () => {
    const card = await mount();
    ring = false;
    titled(card, 'Dec 14 b').focus();
    await turnPage(card);
    expect(focused(card)).toBeNull();

    ring = true;
    // Somebody goes elsewhere while the page is still awaited.
    const answers: Array<() => void> = [];
    const { hass } = card;
    const { callApi } = hass as unknown as { callApi(...args: string[]): Promise<object[]> };
    const late = async (...args: string[]) => {
      await new Promise<void>((resolve) => answers.push(resolve));
      return callApi(...args);
    };
    card.hass = { ...hass, callApi: late } as unknown as Types.Hass;
    titled(card, 'Dec 17 b').focus();
    // Further than the pages loaded ahead.
    card._pages.goToDay(new Date(2027, 0, 20));
    await settle([card]);
    expect(card._pages.pageShown).not.toBe(card._pages.pageRequested);
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    answers.forEach((answer) => answer());
    await settle([card]);
    expect(card._pages.pageShown).toBe(card._pages.pageRequested);
    expect(document.activeElement).toBe(field);
  });
});

describe('one day’s hours in Grid', () => {
  const times = (mode: string) => ({
    time_grid: { mode, start_time: '00:00', end_time: '24:00' },
  });
  // A list that ends: one that scrolls on has a place of its own (`list-days-run.test.ts`).
  const both = () => mount({ ...times('day'), height: '400px', scroll: 'off' });
  /** Scrolls the hours as a hand does. */
  const wheel = async (card: Card, top: number) => {
    drag(card, top);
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
    drag(card, 14 * ROW);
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

describe('the way back', () => {
  /** What covers the top of the area: rows measured there, and the fade under them. */
  const cover = (card: Card, pinned: number, fade: number) => {
    areaOf(card).style.setProperty('--calendar-card-pinned-head-height', `${pinned}px`);
    areaOf(card).style.setProperty('scroll-padding-top', `${fade}px`);
  };

  it('is exact, wherever the row stood', async () => {
    const card = await mount();
    for (const view of ['column', 'grid', 'month']) {
      scrollTo(card, 'Dec 14 c', 60);
      const { scrollTop } = areaOf(card);
      await show(card, view);
      await show(card, 'list');
      expect(areaOf(card).scrollTop, view).toBe(scrollTop);
    }
    // Between the modes of one layout too, on the page it was on.
    await show(card, 'grid');
    drag(card, 450);
    for (const mode of ['summary', 'list']) {
      card._switcher.chooseLayout('list', undefined, mode);
      await settle([card]);
    }
    await show(card, 'grid');
    expect([card._pages.pageRequested, areaOf(card).scrollTop]).toEqual([null, 450]);
  });

  it('is kept from the browser, which would move the days on for the rows that stay over them', async () => {
    const card = await mount({ time_grid: { scroll: 'off' } });
    const anchor = () => areaOf(card).style.getPropertyValue('overflow-anchor');
    scrollTo(card, 'Dec 14 c');
    await show(card, 'grid');
    expect(anchor()).toBe('none');
    await vi.advanceTimersByTimeAsync(1000);
    expect(anchor()).toBe('');
  });

  it('goes by the row where the layout has another size by then', async () => {
    const card = await mount();
    scrollTo(card, 'Dec 14 c', 40);
    await show(card, 'month');
    tall += 100;
    await show(card, 'list');
    // Where it stood under the top.
    expect(under(card, 'Dec 14 c')).toBe(40);
  });

  /** Reads an event of a page counted from today, and comes back to it once it is tomorrow. */
  const pastMidnight = async (title: string) => {
    vi.setSystemTime(new Date('2026-12-09T23:59:58Z'));
    const card = await mount({ show_past_events: true });
    scrollTo(card, title, 20);
    const { scrollTop } = areaOf(card);
    await show(card, 'grid');
    await vi.advanceTimersByTimeAsync(3000);
    await settle([card]);
    await show(card, 'list');
    return { card, scrollTop };
  };

  it('goes by the row where other days stand there by midnight, as many and as high', async () => {
    const { card, scrollTop } = await pastMidnight('Dec 12 c');
    expect(titled(card, 'Dec 9 a')).toBeUndefined();
    expect(areaOf(card).scrollTop).not.toBe(scrollTop);
    expect(under(card, 'Dec 12 c')).toBe(20);
  });

  it('keeps the page of a row on a day that is over by then', async () => {
    const { card } = await pastMidnight('Dec 9 c');
    expect(card._pages.pageRequested).toBe('2026-12-09');
    expect(under(card, 'Dec 9 c')).toBe(0);
  });

  it('goes by the row where an event went from before it to after it', async () => {
    const at = (day: number, uid = 'x') => ({
      uid,
      summary: 'Dentist',
      start: { dateTime: `2026-12-${day}T06:00:00Z` },
      end: { dateTime: `2026-12-${day}T07:00:00Z` },
    });
    const load = async (card: Card, events: object[]) => {
      more = events;
      await card.updateEvents('reload');
      await settle([card]);
    };
    more = [at(11)];
    const card = await mount();
    scrollTo(card, 'Dec 14 c', 20);
    const { scrollTop } = areaOf(card);
    await show(card, 'grid');
    // Loaded again as it was, nothing has moved.
    await load(card, [at(11)]);
    await show(card, 'list');
    expect(areaOf(card).scrollTop).toBe(scrollTop);

    await show(card, 'grid');
    await load(card, [at(15)]);
    await show(card, 'list');
    expect(areaOf(card).scrollTop).not.toBe(scrollTop);
    expect(under(card, 'Dec 14 c')).toBe(20);

    // The page at hand is as it was, and the newer events come in a moment later.
    await load(card, [at(11)]);
    scrollTo(card, 'Dec 14 c', 20);
    await show(card, 'grid');
    await show(card, 'list');
    await load(card, [at(15)]);
    expect(under(card, 'Dec 14 c')).toBe(20);

    // A date the card itself went to, which nobody has read on from, stays where it is as well.
    await load(card, [at(11)]);
    card._pages.keepHeadingDay(new Date('2026-12-14T00:00:00'));
    card.requestUpdate();
    await settle([card]);
    areaOf(card).scrollTop = standsAt(titled(card, 'Dec 14 a'));
    areaOf(card).dispatchEvent(new Event('scroll'));
    expect(card._reading.row).toBeNull();
    await show(card, 'grid');
    await show(card, 'list');
    await load(card, [at(15)]);
    expect(under(card, 'Dec 14 a')).toBe(0);
  });

  it('is over once somebody goes on anywhere', async () => {
    for (const go of [
      (card: Card) => turn(card, -1),
      async (card: Card) => drag(card, 450),
      async (card: Card) => card._pages.goToDay(new Date('2026-12-20T00:00:00')),
      // A result picked in a search goes there by itself.
      async (card: Card) => {
        card._searchRing = { day: '2026-12-11', page: null, until: Date.now() + 1000, target: {} };
        card.requestUpdate();
      },
    ]) {
      const card = await mount();
      scrollTo(card, 'Dec 14 c', 60);
      const { scrollTop } = areaOf(card);
      await show(card, 'grid');
      await go(card);
      await settle([card]);
      card._searchRing = null;
      await show(card, 'list');
      expect(areaOf(card).scrollTop, String(go)).not.toBe(scrollTop);
    }
  });

  it('puts a row clear of what stays at the top, which is measured once it is drawn', async () => {
    const card = await mount();
    scrollTo(card, 'Dec 14 c');
    await show(card, 'grid');
    drag(card, 750);
    cover(card, 68, 36);
    await show(card, 'list');
    const title = card._reading.row!.key!.split(',')[2];
    expect(under(card, title)).toBe(36);
    // The row naming the lanes.
    cover(card, 68, 36);
    card._reading.settle();
    expect(under(card, title)).toBe(104);
    // Never under a reader who has gone on.
    drag(card, 100);
    cover(card, 20, 36);
    card._reading.settle();
    expect(areaOf(card).scrollTop).toBe(100);
  });

  it('keeps the day read where the days change under it, by no hand', async () => {
    const card = await mount({ time_grid: { scroll: 'off' } });
    scrollTo(card, 'Dec 14 c');
    await show(card, 'grid');
    await vi.advanceTimersByTimeAsync(5000);
    const { scrollTop } = areaOf(card);
    // A calendar hidden: fewer rows, and the browser moves what is left.
    tall -= 50;
    areaOf(card).scrollTop = scrollTop - 24;
    areaOf(card).dispatchEvent(new Event('scroll'));
    expect(card._reading.row?.key).toContain('Dec 14 c');
    // And a little later, which is the same change still.
    areaOf(card).scrollTop = scrollTop - 30;
    areaOf(card).dispatchEvent(new Event('scroll'));
    expect(card._reading.row?.key).toContain('Dec 14 c');
    // Long after it, a scroll is a reader's, though no hand made it, as with a screen reader.
    await vi.advanceTimersByTimeAsync(5000);
    areaOf(card).scrollTop = 400;
    areaOf(card).dispatchEvent(new Event('scroll'));
    expect(card._reading.row?.key).not.toContain('Dec 14 c');
  });

  it('marks the day in a wide month, and never over one that was picked there', async () => {
    const marked = (card: Card) =>
      [
        ...card.shadowRoot!.querySelectorAll(
          ".month-day[aria-selected='true'] + .month-date > .day",
        ),
      ].map((each) => each.textContent?.trim());
    const card = await mount();
    scrollTo(card, 'Dec 14 c');
    await show(card, 'month');
    expect(marked(card)).toEqual(['14']);
    await show(card, 'list');
    card._pages.keepHeadingDay(new Date('2026-12-12T00:00:00'));
    card.requestUpdate();
    await settle([card]);
    scrollTo(card, 'Dec 14 d');
    await show(card, 'month');
    expect(marked(card)).toEqual(['12']);
  });
});

it('is the uppermost in sight where days stand side by side, and the earliest day’s of those', async () => {
  const card = await mount();
  await show(card, 'grid');
  const at = {
    hour: (title: string) => new Date(tapTargetOn(titled(card, title))!.event.start.dateTime!),
  };
  expect(at.hour('Dec 9 b').getHours()).toBe(at.hour('Dec 10 b').getHours());
  // Half an hour of the first day's is cut off, while a later day has one that is whole.
  more = [];
  const box = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
  vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
    const is = this.matches('.event-interactive') && tapTargetOn(this)?.event.summary;
    const { top, height } = box.call(this);
    return is === 'Dec 11 b' ? rect(top - 20, height) : box.call(this);
  });
  drag(card, 450);
  expect(card._reading.row).toMatchObject({ day: '2026-12-11' });
  drag(card, 590);
  expect(card._reading.row).toMatchObject({ day: '2026-12-09' });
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
  const card = await mount({ time_grid: { scroll: 'off' } });
  scrollTo(card, 'Dec 14 c');
  card._day.openDay(new Date('2026-12-10T00:00:00'), false);
  // The list parts for it first, and the draw waits for that frame.
  await vi.advanceTimersByTimeAsync(Constants.TIMING.FRAME);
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
  const swim = (owner: string, more: object = {}) =>
    ({
      summary: 'Swim',
      start: { dateTime: '2026-12-09T08:00:00Z' },
      end: { dateTime: '2026-12-09T09:00:00Z' },
      uid: 'swim',
      _entityId: 'calendar.family',
      _matchedConfig: { entity: 'calendar.family', _ownerId: owner },
      ...more,
    }) as Types.CalendarEventData;
  const key = (owner: string, more?: object) => eventKey(swim(owner, more));
  const identity = (owner: string, more?: object) => eventIdentity(swim(owner, more));
  expect(key('anna')).not.toBe(key('ben'));
  expect(key('anna')).not.toBe(key('anna', { recurrence_id: '20261209' }));
  // Two trips that overlap, from a calendar that gives neither an id, on a day of both.
  const trip = (date: string) => key('anna', { uid: undefined, _source: { start: { date } } });
  expect(trip('2026-12-10')).not.toBe(trip('2026-12-11'));
  // Its title is what the view makes of it.
  expect(key('anna')).toBe(
    key('anna', { summary: 'Swim (3)', _source: { uid: 'swim', summary: 'Swim' } }),
  );
  // An edited title is another key, and the same event.
  expect(key('anna')).not.toBe(key('anna', { summary: 'Swim early' }));
  expect(identity('anna')).toBe(identity('anna', { summary: 'Swim early' }));
  expect(identity('anna')).not.toBe(identity('ben'));
  expect(identity('anna')).not.toBe(identity('anna', { recurrence_id: '20261209' }));
  expect(identity('anna', { uid: undefined })).toBeUndefined();
});

describe('the to-do lists opened and closed beside Day Cards', () => {
  beforeEach(() => clearPageStore());

  const dates = (card: Card) =>
    card.shadowRoot!.querySelector('.toolbar-range-text')!.textContent!.trim().replace(/\s/g, ' ');
  /** Past what the browser may still move the days for, and with another page's events in. */
  const lists = async (card: Card) => {
    await press(card, '.todos-button');
    await vi.advanceTimersByTimeAsync(3000);
    await settle([card]);
  };

  /** Six days, of which the last alone goes on under the fourth row, a page on from home. */
  async function read(top: number): Promise<Card> {
    more = Array.from({ length: 12 }, (_, at) => ({
      uid: `late-${at}`,
      summary: `Late ${at}`,
      start: { dateTime: `2026-12-20T21:${10 + at}:00Z` },
      end: { dateTime: `2026-12-20T22:${10 + at}:00Z` },
    }));
    const card = await mount(
      {
        agenda: {
          mode: 'day_cards',
          day_cards: { days_to_show: 7, min_days_to_show: 5, scroll: 'off' },
        },
      },
      true,
    );
    deliverWidth(card, 1000);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await turn(card, -1);
    drag(card, top);
    return card;
  }

  it('keeps what is read in view, and goes back to the page and the scroll it left', async () => {
    const card = await read(5 * ROW);
    const before = dates(card);
    expect(before).toBe('Dec 15 – 20');
    await lists(card);
    const beside = dates(card);
    expect(beside).toBe('Dec 20 – 24');
    const top = areaOf(card).scrollTop;
    await lists(card);
    expect([dates(card), areaOf(card).scrollTop]).toEqual([before, 5 * ROW]);
    await lists(card);
    expect([dates(card), areaOf(card).scrollTop]).toEqual([beside, top]);
  });

  it('stays where somebody turned to, though that is the page it opened on', async () => {
    const card = await read(5 * ROW);
    const [before, was] = [dates(card), card._pages.pageRequested];
    await lists(card);
    const page = card._pages.pageRequested;
    expect(page).not.toBe(was);
    await turn(card, -1);
    await turn(card, 0);
    expect(card._pages.pageRequested).toBe(page);
    await lists(card);
    expect(card._pages.pageRequested).toBe(page);
    expect(dates(card)).not.toBe(before);
  });

  it('stays with a reader who scrolled on beside them', async () => {
    const card = await read(5 * ROW);
    await lists(card);
    const page = card._pages.pageRequested;
    drag(card, areaOf(card).scrollTop + 2 * ROW);
    await lists(card);
    expect(card._pages.pageRequested).toBe(page);
  });

  it('has nothing to go back to once the card has another configuration', async () => {
    const card = await read(5 * ROW);
    // Each way leaves a record of where the days stood on the other side of it.
    await lists(card);
    await lists(card);
    const { _stands: stands } = card._reading as unknown as { _stands: Map<string, unknown> };
    const beside = () => [...stands.keys()].filter((key) => / (alone|beside)$/.test(key)).length;
    expect(beside()).toBe(2);
    const { config } = (card as unknown as { given: { config: object } }).given;
    card.setConfig({ ...config });
    expect(beside()).toBe(2);
    card.setConfig({ ...config, title: 'Family' });
    expect(beside()).toBe(0);
  });
});
