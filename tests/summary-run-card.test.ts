/**
 * Agenda's Summary as it fills a height it is given and scrolls on through the days
 * (`scroll`), on the card itself: which cards do and which keep pages, that nothing in
 * view moves for what comes in elsewhere, that the card's page follows the reader, and where ‹, › and
 * Today lead.
 *
 * What a day says is `summary.test.ts`'s, and what days there are and how failures count among them
 * `list-run-card.test.ts`'s, whose loader this shares. That a finger's scroll is never written over, and
 * that nothing moves from frame to frame, was checked in Chromium and WebKit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { headingDatePicker } from './helpers/heading-date-picker';
import { layOut, resetSize, resized, size, topOf } from './helpers/summary-run-layout';
import type * as Types from '../src/config/types';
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

interface Known {
  readonly days: ReadonlyArray<Types.EventsByDay>;
}

interface Card extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  layout?: string;
  readonly updateComplete: Promise<boolean>;
  requestUpdate(): void;
  refreshEvents(): Promise<void>;
  _endedOn(timestamp: number): number;
  readonly _daysRun: {
    readonly daysInView: { readonly days: number } | null;
    readonly _drawn: { readonly stands: string; readonly known: Known };
    readonly _list: {
      readonly scrolls: boolean;
      readonly offRest: number;
      readonly _settling?: ReturnType<typeof setTimeout>;
    };
    readonly _days: { _grouped: unknown; daysAround(day: string): Known };
  };
  readonly _summary: { readonly _places: Map<string, string> };
  readonly _day: {
    readonly dayIsOpen: boolean;
    openDay(day: Date): void;
    turnDay(direction: -1 | 1): boolean;
    leaveDay(): void;
  };
  readonly _reading: { _given: object | null; settle(): void };
  readonly _pages: {
    pageRequested: string | null;
    goToPickedDate(day: string): void;
  };
}

/** Wednesday, June 17, 2026. */
const NOW = new Date(2026, 5, 17, 6, 0);

/** How long a scroll takes to count as at rest, and a hand's, which first slides there. */
const SETTLED = 220;
const LANDED = 600;

const pad = (part: number) => String(part).padStart(2, '0');
const keyOf = (day: Date) =>
  `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

/** What a day holds, by its date: each title an hour long, from 8:00 on. */
let onDay: (date: string) => ReadonlyArray<string> = () => [];
/** The hour one of them begins at, by its place among them. */
let startsAt: (at: number) => number = (at) => 8 + at;
/** All-day events of more than one day: their first day, and the one after their last. */
let trips: ReadonlyArray<readonly [from: string, to: string]> = [];
/** Every request, by its first day; whether one fails, and what it waits for. */
let asked: string[] = [];
let fails: (from: string) => boolean = () => false;
let waits: (from: string) => Promise<void> | null = () => null;
let restore = () => {};

function answer(from: Date, to: Date): Types.CalendarEventData[] {
  const events: Types.CalendarEventData[] = [];
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (; day < to; day.setDate(day.getDate() + 1)) {
    const date = keyOf(day);
    onDay(date).forEach((summary, at) => {
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), startsAt(at));
      events.push({
        summary,
        uid: `${date} ${summary}`,
        start: { dateTime: start.toISOString() },
        end: { dateTime: new Date(start.getTime() + 3_600_000).toISOString() },
      });
    });
  }
  for (const [start, end] of trips) {
    if (new Date(`${end}T00:00`) <= from || new Date(`${start}T00:00`) >= to) continue;
    events.push({ summary: 'Trip', uid: start, start: { date: start }, end: { date: end } });
  }
  return events;
}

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
    const [from, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    asked.push(keyOf(from));
    await waits(keyOf(from));
    if (fails(keyOf(from))) throw new Error('no answer');
    return answer(from, to);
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

/** Waits for something the card comes to by itself, however long this machine takes over it. */
async function until(card: Card, isSo: () => boolean): Promise<void> {
  const end = performance.now() + 10_000;
  while (!isSo() && performance.now() < end) await settle(card, 5);
}

/** Lines of a card's own over the test's. */
type More = { readonly agenda?: object } & Readonly<Record<string, unknown>>;

async function mount(more: More = {}, layout?: string, comes = true): Promise<Card> {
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
    agenda: { mode: 'summary', ...more.agenda },
  });
  if (layout) card.layout = layout;
  card.hass = hass();
  document.body.append(card);
  // The days around those in view are drawn once the browser has painted.
  await settle(card, 5);
  // Those beside them are asked for as somebody comes.
  if (comes) await come(card);
  return card;
}

/** Somebody's finger or pointer comes to the card. */
async function come(card: Card): Promise<void> {
  haCard(card).dispatchEvent(new Event('pointerenter'));
  await settle(card, 5);
}

const root = (card: Card) => card.shadowRoot!;
const haCard = (card: Card) => root(card).querySelector<HTMLElement>('ha-card')!;
const area = (card: Card) => root(card).querySelector<HTMLElement>('.content-container')!;
const runs = (card: Card) => haCard(card).matches('.days-run-on');
const parts = (card: Card) => [...area(card).querySelectorAll<HTMLElement>('.days-part')];
const dates = (card: Card) => parts(card).map((part) => part.dataset.day!);
const notes = (card: Card) =>
  [...area(card).querySelectorAll('.list-note')].map((note) =>
    note.textContent!.replace(/\s+/g, ' ').trim(),
  );

/** The days in view, each with how far under the area's top it stands. */
function inView(card: Card): Record<string, number> {
  const { scrollTop } = area(card);
  return Object.fromEntries(
    parts(card)
      .map((part) => [part.dataset.day!, Math.round(topOf(part) - scrollTop)] as const)
      .filter(([, top]) => top > 1 - size.day && top < size.area - 1),
  );
}
const first = (card: Card) => Object.keys(inView(card))[0];

/** Lets the days come to rest, however late a timer comes: after a hand's scroll with one at the top. */
async function rest(card: Card, after: typeof SETTLED | typeof LANDED): Promise<void> {
  await settle(card, after);
  const { _list: list } = card._daysRun;
  // Nothing takes the days on to a day's start any more (backlog item 1077): rest is where they stop.
  await until(card, () => !list.scrolls);
}

/** Puts a finger on the days, under which nothing comes to rest, or lifts it. */
function finger(card: Card, type: 'touchstart' | 'touchend'): void {
  const box = area(card);
  const changedTouches = [{ identifier: 1, target: box }];
  box.dispatchEvent(Object.assign(new Event(type), { changedTouches }));
}

/** Scrolls by a hand, and lets the days come to rest or not. */
async function scroll(card: Card, by: number, rests = true): Promise<void> {
  const box = area(card);
  const steps = Math.ceil(Math.abs(by) / 240);
  for (let step = 0; step < steps; step += 1) {
    // A finger is heard as it comes down, any other hand as it moves them.
    box.dispatchEvent(new Event('wheel'));
    box.scrollTop += by / steps;
    box.dispatchEvent(new Event('scroll'));
    await settle(card);
  }
  if (rests) await settle(card, LANDED);
}

/** Presses ‹ (0), the home button (1) or › (2). */
async function turn(card: Card, segment: 0 | 1 | 2): Promise<void> {
  root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[segment].click();
  await settle(card, SETTLED);
}

const heading = (card: Card) =>
  root(card).querySelector('.toolbar-month-text')!.textContent!.replace(/\s+/g, ' ').trim();

/** A gate that answers wait at, and what opens it. */
function gate(): { readonly shut: Promise<void>; open(): void } {
  let open = () => {};
  const shut = new Promise<void>((resolve) => (open = resolve));
  return { shut, open: () => open() };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  resetSize();
  localStorage.clear();
  EventUtils.clearPageStore();
  onDay = () => ['Yoga'];
  startsAt = (at) => 8 + at;
  trips = [];
  asked = [];
  fails = () => false;
  waits = () => null;
  restore = layOut();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

//-----------------------------------------------------------------------------

describe('a Summary in a height it is given', () => {
  it('fills it with days, whatever `days_to_show` says, and has more on either side', async () => {
    const card = await mount();
    expect(runs(card)).toBe(true);
    expect(inView(card)['2026-06-17']).toBe(0);
    expect(Object.keys(inView(card))).toHaveLength(10);
    expect(dates(card)).toContain('2026-06-10');
    expect(dates(card)).toContain('2026-07-01');
    expect(card._pages.pageRequested).toBeNull();
  });

  it('goes on past every load, each day once and none left out', async () => {
    const card = await mount();
    let day = new Date(2026, 5, 17);
    for (let round = 0; round < 6; round += 1) {
      const seen = Object.keys(inView(card));
      for (const date of seen) {
        expect(date).toBe(keyOf(day));
        day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      }
      await scroll(card, seen.length * size.day, round % 3 === 0);
    }
    expect(day.getMonth()).toBeGreaterThan(6);
  });

  it('leaves everything in view where it is as days come in before it', async () => {
    const { shut, open } = gate();
    waits = (from) => (from < '2026-05-15' ? shut : null);
    const card = await mount();
    await scroll(card, -22 * size.day);
    // Still under way, where a scroll of the card's own would stop a finger's momentum, for as long as
    // this takes: a slow machine would have it come to rest meanwhile.
    const { _list } = card._daysRun;
    area(card).scrollTop -= size.day;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(_list.scrolls).toBe(true);
    clearTimeout(_list._settling);
    await settle(card);
    const [was, at, before] = [inView(card), area(card).scrollTop, dates(card)[0]];
    // One above gets taller meanwhile, as where a font arrives.
    size.tall.set(before, 25);
    open();
    await settle(card, 20);
    card.requestUpdate();
    await settle(card);
    expect(dates(card)[0] < before).toBe(true);
    expect(inView(card)).toEqual(was);
    // The room above them took it, not the scroll position.
    expect(area(card).scrollTop).toBe(at);
    area(card).dispatchEvent(new Event('scroll'));
    await settle(card, SETTLED);
    expect(_list.scrolls).toBe(false);
    expect(inView(card)).toEqual(was);
    expect(topOf(parts(card)[0])).toBeGreaterThan(0);
  });

  it('has the card’s page follow the reader once at rest, and the heading at once', async () => {
    const card = await mount();
    area(card).scrollTop += 15 * size.day;
    area(card).dispatchEvent(new Event('scroll'));
    await card.updateComplete;
    expect(first(card)).toBe('2026-07-02');
    expect(heading(card)).toBe('July 2026');
    expect(card._pages.pageRequested).toBeNull();
    await settle(card, SETTLED);
    expect(card._pages.pageRequested).toBe('2026-07-02');
    expect(inView(card)['2026-07-02']).toBe(0);
    await turn(card, 1);
    expect(card._pages.pageRequested).toBeNull();
    expect(inView(card)['2026-06-17']).toBe(0);
  });

  it('stays where a finger’s movement ends, part of a day cut, though it stood close to a day’s start', async () => {
    const card = await mount();
    const box = area(card);
    const from = box.scrollTop;
    const moves = async (...frames: number[]) => {
      for (const by of frames) {
        box.scrollTop += by;
        box.dispatchEvent(new Event('scroll'));
        await settle(card, 16);
      }
    };
    finger(card, 'touchstart');
    await moves(30, 30);
    // Lifted as it moves, with no wait between, which a busy machine could make look like standing.
    box.scrollTop += 30;
    box.dispatchEvent(new Event('scroll'));
    finger(card, 'touchend');
    await moves(20, 12, 6, 2);
    await rest(card, SETTLED);
    await settle(card, LANDED);
    // Three days and a half down, which no scroll of the card's own follows.
    expect(box.scrollTop - from).toBe(130);
    expect(card._pages.pageRequested).toBe('2026-06-20');
    // A finger that stood ten pixels past a day's start leaves it there (backlog item 1077).
    finger(card, 'touchstart');
    await moves(-20);
    await settle(card, 200);
    finger(card, 'touchend');
    await rest(card, LANDED);
    expect(box.scrollTop - from).toBe(110);
  });

  it('leaves a date picker open that somebody opened before the scroll came to rest', async () => {
    const card = await mount();
    // A day and a part of the next, where it then rests.
    await scroll(card, size.day + 14, false);
    expect(card._pages.pageRequested).toBeNull();
    const close = vi.fn();
    headingDatePicker(card).attach!(close);
    await rest(card, LANDED);
    expect(card._pages.pageRequested).toBe('2026-06-18');
    expect(close).not.toHaveBeenCalled();
    // Not on a page that was asked for since.
    card._pages.goToPickedDate('2026-08-01');
    await settle(card);
    expect(close).toHaveBeenCalled();
  });

  it('comes back with Today from a scroll that has not come to rest', async () => {
    const card = await mount();
    area(card).scrollTop += 16 * size.day;
    await new Promise((resolve) => setTimeout(resolve, 2));
    await card.updateComplete;
    expect(card._pages.pageRequested).toBeNull();
    await turn(card, 1);
    expect(inView(card)['2026-06-17']).toBe(0);
  });

  it('turns by the days wholly in view, back past the start as well', async () => {
    size.area = 370;
    const card = await mount();
    await turn(card, 2);
    expect(inView(card)['2026-06-26']).toBe(0);
    await turn(card, 0);
    expect(inView(card)['2026-06-17']).toBe(0);
    await turn(card, 0);
    expect(inView(card)['2026-06-08']).toBe(0);
    expect(card._pages.pageRequested).toBe('2026-06-08');
  });

  it('turns once the days it goes to are there, as often as asked', async () => {
    const { shut, open } = gate();
    waits = (from) => (from > '2026-06-17' ? shut : null);
    const card = await mount();
    await turn(card, 2);
    await turn(card, 2);
    expect(first(card)).toBe('2026-06-17');
    open();
    await settle(card, 3 * SETTLED);
    expect(first(card) >= '2026-07-05').toBe(true);
    expect(inView(card)[first(card)]).toBe(0);
  });

  it.each([
    ['at once under what a finger left it with', 'before'],
    ['not under what one leaves it with that comes after the press', 'after'],
    ['not under what a wheel does to it', null],
  ])('turns once those days are there, %s', async (_name, comes) => {
    const isFlung = comes === 'before';
    const { shut, open } = gate();
    waits = (from) => (from > '2026-06-17' ? shut : null);
    const card = await mount();
    const box = area(card);
    /** How far it went from one picture to the next, as it runs on without a stop. */
    const on = async (pictures: number) => {
      let most = 0;
      for (let picture = 0; picture < pictures; picture += 1) {
        const was = box.scrollTop;
        if (!comes) box.dispatchEvent(new Event('wheel'));
        // Back, as there is nothing farther on yet.
        box.scrollTop -= 1;
        box.dispatchEvent(new Event('scroll'));
        await settle(card, 16);
        most = Math.max(most, box.scrollTop - was);
      }
      return most;
    };
    if (isFlung) finger(card, 'touchstart');
    await on(4);
    if (isFlung) finger(card, 'touchend');
    await on(2);
    root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[2].click();
    // Heard of only once it has left again, as on a busy page.
    if (comes === 'after') {
      finger(card, 'touchstart');
      // What waits is noted anew with a draw, which makes it no newer.
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle(card);
      finger(card, 'touchend');
    }
    expect(await on(4)).toBeLessThan(5);
    open();
    expect((await on(25)) > 100).toBe(isFlung);
    // A hand's scroll after the press takes it back for good.
    const was = first(card);
    await rest(card, LANDED);
    if (!isFlung) expect(first(card)).toBe(was);
  });

  it('puts a day picked at the top, and stays there past midnight', async () => {
    const card = await mount();
    card._pages.goToPickedDate('2026-10-05');
    await settle(card, 20);
    expect(inView(card)['2026-10-05']).toBe(0);
    vi.setSystemTime(new Date(2026, 5, 18, 0, 1));
    card.requestUpdate();
    await settle(card, 20);
    expect(inView(card)['2026-10-05']).toBe(0);
    await turn(card, 1);
    expect(inView(card)['2026-06-18']).toBe(0);
  });

  it('goes along at midnight where it stands at its start', async () => {
    const card = await mount();
    vi.setSystemTime(new Date(2026, 5, 18, 0, 1));
    card.requestUpdate();
    await settle(card, 20);
    expect(inView(card)['2026-06-18']).toBe(0);
  });

  it('keeps the place through a refresh and another height', async () => {
    const card = await mount();
    await scroll(card, 10 * size.day);
    const was = inView(card);
    expect(was['2026-06-27']).toBe(0);
    await card.refreshEvents();
    await settle(card, 20);
    expect(inView(card)).toEqual(was);
    size.area = 300;
    card.requestUpdate();
    await settle(card, 20);
    expect(inView(card)['2026-06-27']).toBe(0);
  });

  it('counts what is over today, and lists it on the days before', async () => {
    onDay = () => ['Yoga', 'Piano'];
    vi.setSystemTime(new Date(2026, 5, 17, 20, 0));
    const card = await mount();
    const says = (date: string) => {
      const part = parts(card).find((each) => each.dataset.day === date)!;
      const line = part.querySelector<HTMLElement & { calendarCardSummary?: unknown }>(
        '.summary-line',
      );
      return line!.calendarCardSummary;
    };
    expect(says('2026-06-17')).toMatchObject({ ended: 2, items: 2 });
    expect(says('2026-06-16')).toMatchObject({ ended: 0, items: 2 });
  });

  it('has a trip on the day it begins, and where the card opens while it is on', async () => {
    onDay = () => [];
    trips = [
      ['2026-06-12', '2026-06-20'],
      ['2026-06-25', '2026-06-29'],
    ];
    const card = await mount();
    await settle(card, 50);
    expect(dates(card)).toEqual(['2026-06-12', '2026-06-17', '2026-06-25']);
  });

  it('keeps Tab and a screen reader to the days in view', async () => {
    const card = await mount();
    const having = (selector: string) =>
      parts(card).flatMap((part) => (part.querySelector(selector) ? [part.dataset.day!] : []));
    const read = () =>
      parts(card).flatMap((part) => (part.hasAttribute('aria-hidden') ? [] : [part.dataset.day!]));
    expect(having('.summary-snippet[tabindex="0"]')).toEqual(Object.keys(inView(card)));
    expect(read()).toEqual(Object.keys(inView(card)));
    await scroll(card, 5 * size.day);
    expect(having('.summary-snippet[tabindex="0"]')).toEqual(Object.keys(inView(card)));
    expect(read()).toEqual(Object.keys(inView(card)));
    expect(area(card).tabIndex).toBe(0);
  });

  it('keeps the keyboard among the days in view as Today leaves the day it was on', async () => {
    const card = await mount();
    card._pages.goToPickedDate('2026-09-09');
    await settle(card, SETTLED);
    const seen = root(card).querySelector<HTMLElement>('[data-day="2026-09-09"] .summary-snippet')!;
    seen.focus();
    const matches = vi.spyOn(seen, 'matches');
    matches.mockImplementation(
      (of) => of === ':focus-visible' || Element.prototype.matches.call(seen, of),
    );
    card.requestUpdate();
    await settle(card);
    root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[1].click();
    await settle(card, SETTLED);
    expect(first(card)).toBe('2026-06-17');
    expect(root(card).activeElement).toBe(area(card));
  });

  it('goes by months with Home and End, and to the first item in view with Enter', async () => {
    const card = await mount();
    const press = async (key: string) => {
      const keydown = { key, bubbles: true, composed: true, cancelable: true };
      area(card).dispatchEvent(new KeyboardEvent('keydown', keydown));
      await settle(card, SETTLED);
    };
    await press('End');
    expect(inView(card)['2026-06-30']).toBe(0);
    await press('End');
    expect(inView(card)['2026-07-31']).toBe(0);
    // Further back than days are drawn.
    await press('Home');
    expect(inView(card)['2026-07-01']).toBe(0);
    await press('Home');
    expect(inView(card)['2026-06-01']).toBe(0);
    await press('End');
    area(card).focus();
    await press('Enter');
    const day = root(card).activeElement!.closest<HTMLElement>('.days-part')!.dataset.day;
    expect(day).toBe('2026-06-30');
  });

  it('keeps a finger’s scroll in the card while more days come', async () => {
    const card = await mount();
    expect(area(card).hasAttribute('data-goes-on')).toBe(true);
    card.remove();
    EventUtils.clearPageStore();
    localStorage.clear();
    onDay = () => [];
    const quiet = await mount();
    await settle(quiet, 50);
    expect(area(quiet).hasAttribute('data-goes-on')).toBe(false);
  });
});

describe('where the card goes, and who may say so', () => {
  const press = (card: Card, key: string) =>
    area(card).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }),
    );
  const segment = (card: Card, at: 0 | 1 | 2) =>
    root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[at].click();
  /** Picks another of Agenda's modes in the menu. */
  const mode = async (card: Card, name: string) => {
    root(card).querySelector<HTMLElement>('.mode-button')!.click();
    await settle(card);
    root(card).querySelector<HTMLElement>(`.mode-menu [data-mode="${name}"]`)!.click();
    await settle(card, 20);
  };
  const ASKS = {
    End: (card: Card) => press(card, 'End'),
    Home: (card: Card) => press(card, 'Home'),
    '›': (card: Card) => segment(card, 2),
    '‹': (card: Card) => segment(card, 0),
    Today: (card: Card) => segment(card, 1),
    'a day picked': (card: Card) => card._pages.goToPickedDate('2026-09-09'),
    'a hand': (card: Card) => scroll(card, 10, false),
    'List and back': async (card: Card) => {
      await mode(card, 'list');
      await mode(card, 'summary');
    },
    'nothing else': () => undefined,
  } as const;
  type Ask = keyof typeof ASKS;

  // June 1 to 4 are there, and in view June 1 to 3. The rest comes once all was asked for.
  // A hand's ten pixels down from June 1 stay there, close to June 2 though they stand (backlog item
  // 1077).
  it.each<readonly [first: Ask, then: Ask, day: string, days?: number]>([
    ['End', 'nothing else', '2026-06-29'],
    ['End', 'nothing else', '2026-06-29', 1],
    ['End', 'Today', '2026-06-01'],
    ['End', '›', '2026-06-04'],
    ['End', 'Home', '2026-05-01'],
    ['End', 'a day picked', '2026-09-09'],
    ['End', 'a hand', '2026-06-01'],
    ['End', 'List and back', '2026-06-01'],
    ['Home', 'nothing else', '2026-05-01'],
    ['Home', 'nothing else', '2026-05-01', 1],
    ['Home', 'Today', '2026-06-01'],
    ['Home', 'End', '2026-06-29'],
    ['›', 'nothing else', '2026-06-04', 1],
    ['›', 'End', '2026-06-29', 1],
    ['›', 'Today', '2026-06-01', 1],
    ['›', '‹', '2026-06-01', 1],
    ['›', '›', '2026-06-07', 1],
    ['›', 'a hand', '2026-06-01'],
    ['‹', 'nothing else', '2026-05-29'],
    ['‹', 'End', '2026-06-29'],
    ['‹', 'Today', '2026-06-01'],
    // All that is asked for as a page comes in counts from there.
    ['a day picked', 'nothing else', '2026-09-09'],
    ['a day picked', '›', '2026-09-12'],
    ['a day picked', '‹', '2026-09-06'],
    ['a day picked', 'End', '2026-09-30'],
    ['a day picked', 'Home', '2026-09-01'],
    ['a day picked', 'Today', '2026-06-01'],
    ['a day picked', 'a hand', '2026-06-01'],
  ])('goes by the last thing asked for: %s, then %s', async (one, other, day, days = 4) => {
    size.area = 3 * size.day;
    const { shut, open } = gate();
    waits = (from) => (from === '2026-06-01' ? null : shut);
    onDay = (date) => (date === '2026-06-30' ? [] : ['Yoga']);
    const card = await mount({
      start_date: '2026-06-01',
      days_to_show: days,
      toolbar: { show: true, view_switcher: false, mode_button: true },
    });
    await ASKS[one!](card);
    await settle(card);
    await ASKS[other!](card);
    await settle(card, 20);
    open();
    await settle(card, 3 * SETTLED);
    expect(first(card)).toBe(day);
  });

  it('has its place written by nobody else, as one read in another mode is given back', async () => {
    const card = await mount({
      toolbar: { show: true, view_switcher: false, mode_button: true },
    });
    for (const by of [0, 5 * size.day]) {
      if (by) await scroll(card, by);
      const was = inView(card);
      await mode(card, 'list');
      await mode(card, 'summary');
      expect(inView(card)).toEqual(was);
      // What is pinned comes to rest a moment later, and has the place given once more, with no
      // draw of the card to put the days right after.
      const { _reading: reading } = card;
      expect(reading._given).not.toBeNull();
      reading._given = { ...reading._given, covered: -1, at: -Infinity, exact: false };
      reading.settle();
      await settle(card, SETTLED);
      expect(inView(card)).toEqual(was);
    }
  });

  it('goes on from a page that could not be loaded', async () => {
    const card = await mount();
    fails = (from) => from >= '2026-09-01' && from < '2026-09-14';
    card._pages.goToPickedDate('2026-09-09');
    await settle(card, SETTLED);
    expect(card._pages.pageRequested).toBe('2026-09-09');
    segment(card, 2);
    await settle(card, SETTLED);
    fails = () => false;
    await card.refreshEvents();
    await settle(card, 3 * SETTLED);
    expect(first(card) >= '2026-09-09').toBe(true);
    expect(inView(card)[first(card)]).toBe(0);
  });

  it.each([
    ['one in view', '2026-06-25', 0, null],
    ['one in view, turned to another', '2026-06-25', -1, null],
    ['one turned out of view', '2026-06-25', 9, '2026-07-04'],
  ])('stands where it stood once a day opened is left: %s', async (_name, day, turns, top) => {
    // Four days are a page, of which this is none of the first.
    const card = await mount();
    await scroll(card, 2 * size.day);
    const [was, page] = [inView(card), card._pages.pageRequested];
    expect(was[day]).toBeGreaterThan(0);
    const [year, month, date] = day.split('-').map(Number);
    card._day.openDay(new Date(year, month - 1, date));
    await settle(card, 20);
    expect(card._day.dayIsOpen).toBe(true);
    for (let turn = 0; turn < Math.abs(turns); turn += 1) card._day.turnDay(turns < 0 ? -1 : 1);
    await settle(card, 20);
    card._day.leaveDay();
    await settle(card, SETTLED);
    if (top) expect(inView(card)[top]).toBe(0);
    else expect([inView(card), card._pages.pageRequested]).toEqual([was, page]);
  });

  it('gets to where it was going though something else than a hand stopped it', async () => {
    size.area = 3 * size.day;
    const card = await mount();
    const stop = async () => {
      // Focus that goes into the days has the browser scroll, and another width does.
      area(card).scrollTop -= 60;
      await new Promise((resolve) => setTimeout(resolve, 5));
    };
    segment(card, 2);
    await stop();
    await settle(card, SETTLED);
    expect(inView(card)['2026-06-20']).toBe(0);
    // What is asked for by then goes before it, and has nothing loaded that it needn't.
    const count = asked.length;
    segment(card, 2);
    await stop();
    press(card, 'End');
    await settle(card, SETTLED);
    expect(inView(card)['2026-06-30']).toBe(0);
    expect(asked.length).toBeLessThanOrEqual(count + 2);
    // A hand does stop it, where it then stands.
    segment(card, 2);
    area(card).dispatchEvent(new Event('wheel'));
    await stop();
    await settle(card, LANDED);
    expect(inView(card)['2026-07-01']).toBe(-20);
  });

  it('goes on under a finger that reached the first day before those above it came in', async () => {
    const { shut, open } = gate();
    waits = (from) => (from < '2026-06-17' ? shut : null);
    const card = await mount();
    const box = area(card);
    finger(card, 'touchstart');
    await scroll(card, -90, false);
    expect(box.scrollTop).toBe(0);
    const was = inView(card);
    const under = was['2026-06-17']! + 5 * size.day;
    open();
    await settle(card, 50);
    // Nothing in view moved for them, and there is something to scroll into.
    expect(inView(card)).toMatchObject(was);
    expect(box.scrollTop).toBeGreaterThan(5 * size.day);
    await scroll(card, -5 * size.day, false);
    expect(inView(card)['2026-06-17']).toBe(under);
    // It comes to rest where the finger leaves it, short of the day it had nearly reached.
    finger(card, 'touchend');
    await rest(card, LANDED);
    expect(under % size.day).not.toBe(0);
    expect(inView(card)['2026-06-17']).toBe(under);
  });
});

describe('what changes around the reader', () => {
  /** Another height for the events area, as a window or a slot gives it. */
  const grow = async (card: Card, height: number) => {
    size.area = height;
    // The browser moves the days up at once, and may say so before anything hears of the height.
    void area(card).scrollTop;
    await new Promise((resolve) => setTimeout(resolve, 2));
    resized();
    await settle(card, 20);
  };

  it('stays on its day in a taller card, as the browser would move it up', async () => {
    size.area = 120;
    const card = await mount();
    await grow(card, 2400);
    expect(inView(card)['2026-06-17']).toBe(0);
    // As many days as it holds now, and more under them.
    expect(Object.keys(inView(card))).toHaveLength(60);
    await settle(card, SETTLED);
    expect(inView(card)['2026-06-17']).toBe(0);
    expect(card._pages.pageRequested).toBeNull();
    // And where a hand has it, within a day.
    await grow(card, 120);
    finger(card, 'touchstart');
    await scroll(card, 5 * size.day + 15);
    await grow(card, 1200);
    expect(inView(card)['2026-06-22']).toBe(-15);
  });

  it('stays on its day as the few before it come in late', async () => {
    const { shut, open } = gate();
    waits = (from) => (from < '2026-06-17' ? shut : null);
    const days = ['2026-04-10', '2026-05-12', '2026-06-15', '2026-06-17', '2026-06-19'];
    onDay = (date) => (days.includes(date) ? ['Yoga'] : []);
    const card = await mount();
    await settle(card, 50);
    expect(inView(card)['2026-06-17']).toBe(0);
    open();
    await settle(card, 50);
    expect(dates(card)).toEqual(days);
    expect(inView(card)['2026-06-17']).toBe(0);
  });

  it('shows no empty room above the first day known, while more are on their way', async () => {
    const { shut, open } = gate();
    waits = (from) => (from < '2026-06-17' ? shut : null);
    const card = await mount();
    finger(card, 'touchstart');
    for (let step = 0; step < 5; step += 1) {
      area(card).scrollTop -= 180;
      await new Promise((resolve) => setTimeout(resolve, 1));
      const top = topOf(parts(card)[0]) - area(card).scrollTop;
      expect(top).toBeLessThanOrEqual(size.note);
      await card.updateComplete;
    }
    const was = inView(card);
    open();
    await settle(card, 20);
    expect(inView(card)).toMatchObject(was);
    expect(dates(card)[0] < '2026-06-17').toBe(true);
  });

  it('scrolls on in a height that comes late, and never tries one of nothing again', async () => {
    size.area = 0;
    const card = await mount();
    expect(runs(card)).toBe(false);
    resized();
    await settle(card);
    expect(runs(card)).toBe(false);
    expect(haCard(card).className).not.toContain('days-run-on');
    await grow(card, 400);
    expect(runs(card)).toBe(true);
    expect(Object.keys(inView(card))).toHaveLength(10);
  });

  it('lets Tab past the days that were in view as it came', async () => {
    size.area = 130;
    const card = await mount();
    const stops = () =>
      parts(card).flatMap((part) =>
        part.querySelector('.summary-snippet[tabindex="0"]') ? [part.dataset.day!] : [],
      );
    const seen = stops();
    expect(seen).toHaveLength(4);
    const snippet = (date: string) =>
      root(card).querySelector<HTMLElement>(`[data-day="${date}"] .summary-snippet`)!;
    // The browser brings what takes focus into view, and the next day with it.
    snippet(seen[3]).focus();
    area(card).scrollTop += 2 * size.day;
    await rest(card, SETTLED);
    expect(inView(card)[seen[3]]).toBeDefined();
    expect(stops()).toEqual(seen);
    snippet(seen[3]).blur();
    await settle(card);
    expect(stops()).toEqual(Object.keys(inView(card)));
    expect(stops()).not.toEqual(seen);
  });

  it.each([
    ['a wheel', (card: Card) => area(card).dispatchEvent(new Event('wheel'))],
    ['a finger', (card: Card) => area(card).dispatchEvent(new Event('touchmove'))],
    [
      'the arrow keys',
      (card: Card) =>
        (card.shadowRoot!.activeElement as HTMLElement).dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }),
        ),
    ],
  ])(
    'gives Tab the days %s brought into view beside the one with focus',
    async (_name, scrolls) => {
      size.area = 130;
      const card = await mount();
      const stops = () =>
        parts(card).flatMap((part) =>
          part.querySelector('.summary-snippet[tabindex="0"]') ? [part.dataset.day!] : [],
        );
      const seen = stops();
      const snippet = (date: string) =>
        root(card).querySelector<HTMLElement>(`[data-day="${date}"] .summary-snippet`)!;
      snippet(seen[2]).focus();
      await rest(card, SETTLED);
      scrolls(card);
      area(card).scrollTop += 2 * size.day;
      await rest(card, SETTLED);
      const now = stops();
      expect(now[0]).toBe(seen[2]);
      expect(now).toEqual(Object.keys(inView(card)));
      expect(root(card).activeElement).toBe(snippet(seen[2]));
      // Tab goes on through those, and its own scrolling adds none, so that it gets past them.
      snippet(now[3]).focus();
      area(card).scrollTop += 2 * size.day;
      await rest(card, SETTLED);
      expect(stops()).toEqual(now);
    },
  );

  it('gives Tab a day that a short scroll brought in under the same first one', async () => {
    size.area = 110;
    const card = await mount();
    const open = () =>
      parts(card).flatMap((part) =>
        part.querySelector('.summary-snippet[tabindex="0"]') ? [part.dataset.day!] : [],
      );
    const before = open();
    finger(card, 'touchstart');
    area(card).scrollTop += Math.floor(size.day * 0.4);
    await rest(card, SETTLED);
    expect(first(card)).toBe(before[0]);
    expect(open()).toEqual(Object.keys(inView(card)));
    expect(open()).toHaveLength(before.length + 1);
  });

  it('says which days it went to where the day picked holds nothing', async () => {
    onDay = (date) => (date >= '2026-06-20' && date < '2026-07-05' ? [] : ['Market']);
    const card = await mount();
    card._pages.goToPickedDate('2026-06-24');
    await settle(card, SETTLED);
    expect(first(card)).toBe('2026-07-05');
    const said = root(card).querySelector('.toolbar-range-text')!.textContent!;
    expect(said.replace(/\s/g, ' ')).toMatch(/^Jul 5 –/);
  });

  it('counts the same days as in view for the heading and for ›', async () => {
    // The eighth day ends in view, and only the room to the next is cut.
    size.area = 8 * size.day - size.gap;
    const card = await mount();
    expect(Object.keys(inView(card))).toHaveLength(8);
    expect(card._daysRun.daysInView).toMatchObject({ days: 8 });
    await turn(card, 2);
    expect(inView(card)['2026-06-25']).toBe(0);
    await turn(card, 0);
    expect(inView(card)['2026-06-17']).toBe(0);
  });

  it('keeps the rule its first day opened with as the days before it come in', async () => {
    const { shut, open } = gate();
    waits = (from) => (from < '2026-07-01' ? shut : null);
    const rules = {
      start_date: '2026-07-01',
      show_month: false,
      month_separator_width: '1px',
      agenda: { month_separator_label: true },
    };
    const card = await mount(rules);
    const day = () => root(card).querySelector('[data-day="2026-07-01"]')!;
    const [was, at] = [day().children.length, inView(card)['2026-07-01']];
    open();
    await settle(card, 50);
    expect(dates(card)[0] < '2026-07-01').toBe(true);
    expect([day().children.length, inView(card)['2026-07-01']]).toEqual([was, at]);
    // One that is no such day has its month's name over it.
    expect(root(card).querySelector('[data-day="2026-06-30"]')!.children).toHaveLength(1);
  });

  it('has the rule of a month that begins where it opened come in over that day, which stays', async () => {
    vi.setSystemTime(new Date(2026, 6, 1, 6, 0));
    const { shut, open } = gate();
    waits = (from) => (from < '2026-07-01' ? shut : null);
    const card = await mount();
    const rules = () =>
      [...root(card).querySelectorAll('.month-separator')].map((rule) => [
        rule.textContent!.replace(/\s+/g, ' ').trim(),
        (rule.nextElementSibling as HTMLElement | null)?.dataset.day,
      ]);
    // The heading says July right over the day.
    expect(heading(card)).toBe('July 2026');
    expect(rules()).toEqual([]);
    const at = inView(card)['2026-07-01'];
    const day = root(card).querySelector('[data-day="2026-07-01"]');
    open();
    await settle(card, 50);
    expect(rules()).toEqual([['Jul 2026', '2026-07-01']]);
    expect(root(card).querySelector('[data-day="2026-07-01"]')).toBe(day);
    expect(inView(card)['2026-07-01']).toBe(at);
    await scroll(card, -200);
    expect(heading(card)).toBe('June 2026');
    await turn(card, 1);
    expect(inView(card)['2026-07-01']).toBe(at);
  });

  it('has a screen reader read the rule over the day it opened on only while it is in view', async () => {
    vi.setSystemTime(new Date(2026, 6, 1, 6, 0));
    const card = await mount({}, undefined, false);
    // The days before are asked for as somebody comes, which the card hears once it has days.
    await until(card, () => parts(card).length > 0);
    await come(card);
    // Outside the days, which is this one alone: August's stands in its day.
    const rule = () => root(card).querySelector('.days-run > .month-separator');
    const isRead = () => rule()?.getAttribute('aria-hidden') === null;
    await until(card, () => rule() !== null);
    // Over the day at the top.
    expect(isRead()).toBe(false);
    /** Scrolls until that is another, which it is only once the days have come to rest. */
    const turns = async (by: number) => {
      const was = isRead();
      await scroll(card, by, false);
      await until(card, () => isRead() !== was);
      return isRead();
    };
    expect(await turns(-80)).toBe(true);
    // As far up as the area is tall, and more: under the last day in view.
    expect(await turns(-size.area - size.day)).toBe(false);
    expect(Object.keys(inView(card))).not.toContain('2026-07-01');
    expect(await turns(200 + size.day)).toBe(true);
    expect(await turns(600)).toBe(false);
    expect(rule()).not.toBeNull();
  });

  it('names the same month of another year where nothing lies between', async () => {
    onDay = (date) => (date < '2026-07-01' || date > '2027-05-31' ? ['Yoga'] : []);
    const card = await mount();
    await scroll(card, 480);
    const day = root(card).querySelector('[data-day="2027-06-01"]')!;
    expect(day.previousElementSibling!.getAttribute('data-day')).toBe('2026-06-30');
    expect(day.querySelector('.month-separator-label')!.textContent).toBe('Jun 2027');
  });

  it('never offers to scroll past what is loaded', async () => {
    const { shut, open } = gate();
    waits = (from) => (from < '2026-06-17' ? shut : null);
    const card = await mount();
    // Nothing is known above, so only the line that says it loads can be scrolled to.
    const { scrollTop: least } = area(card);
    open();
    await settle(card, 50);
    const above = card._daysRun._drawn.known.days.findIndex(
      ({ timestamp }) => new Date(timestamp).getDate() === 17,
    );
    expect(least).toBeLessThanOrEqual(size.note);
    expect(area(card).scrollTop).toBeGreaterThan(size.note);
    expect(area(card).scrollTop).toBeLessThanOrEqual(above * size.day + size.note);
  });

  it('goes to the last day of a month with something, whether or not that was loaded', async () => {
    onDay = (date) => (['2026-06-30', '2026-07-31'].includes(date) ? [] : ['Yoga']);
    size.area = 120;
    const card = await mount({ start_date: '2026-06-01' });
    const keydown = { key: 'End', bubbles: true, composed: true, cancelable: true };
    for (const date of ['2026-06-29', '2026-07-30']) {
      area(card).dispatchEvent(new KeyboardEvent('keydown', keydown));
      await settle(card, SETTLED);
      expect(inView(card)[date]).toBe(0);
    }
  });

  it('groups what a load adds as it would all the days', async () => {
    trips = [
      ['2026-06-19', '2026-06-23'],
      ['2026-07-14', '2026-07-24'],
      ['2026-05-18', '2026-05-22'],
    ];
    const card = await mount();
    for (const by of [30, -60, 80]) await scroll(card, by * size.day);
    const { _days, _drawn } = card._daysRun;
    const says = (days: ReadonlyArray<Types.EventsByDay>) =>
      days.map(({ timestamp, events }) => [
        keyOf(new Date(timestamp)),
        events.map(({ summary }) => summary),
      ]);
    const added = says(_days.daysAround(_drawn.stands).days);
    _days._grouped = null;
    expect(says(_days.daysAround(_drawn.stands).days)).toEqual(added);
    expect(added.length).toBeGreaterThan(60);
  });

  it('lists events that start together as they came in, after a refresh as well', async () => {
    let titles = ['Yoga', 'Choir'];
    onDay = () => titles;
    startsAt = () => 8;
    const card = await mount({ agenda: { summary: { lines: 3 } } });
    const listed = () =>
      parts(card).map((part) =>
        [...part.querySelectorAll('.summary-snippet')].map((each) => each.textContent!.trim()),
      );
    const [says] = listed();
    expect(says[0]).toContain('Yoga');
    titles = ['Choir', 'Yoga'];
    await card.refreshEvents();
    await settle(card, SETTLED);
    expect(listed().every(([one, other]) => /Choir/.test(one) && /Yoga/.test(other))).toBe(true);
  });

  it('forgets where the events of days no longer held stood', async () => {
    trips = [
      ['2026-06-19', '2026-06-23'],
      ['2026-12-18', '2026-12-22'],
    ];
    const card = await mount();
    const held = () =>
      card._daysRun._drawn.known.days.flatMap(({ events }) =>
        events.flatMap(({ _standsOnce: once }) => (once ? [once.key] : [])),
      );
    // Given by a layout, which there is none of here.
    const { _places } = card._summary;
    const [first] = held();
    _places.set(first, '2026-06-20');
    await scroll(card, size.day);
    expect([...card._summary._places.keys()]).toEqual([first]);
    card._pages.goToPickedDate('2026-12-16');
    await settle(card, SETTLED);
    expect(held().join()).toContain('2026-12-18');
    expect(card._summary._places.size).toBe(0);
  });

  it('draws only the days that come as it scrolls, and all of them for anything else', async () => {
    const card = await mount();
    // On far enough for days that are loaded and not drawn.
    await scroll(card, 12 * size.day);
    await settle(card, SETTLED);
    const before = new Set(dates(card));
    // Asked once for each day drawn.
    const day = vi.spyOn(card, '_endedOn');
    area(card).scrollTop += 9 * size.day;
    await new Promise((resolve) => setTimeout(resolve, 2));
    await card.updateComplete;
    const came = dates(card).filter((date) => !before.has(date));
    expect(came.length).toBeGreaterThan(0);
    expect(day).toHaveBeenCalledTimes(came.length);
    day.mockClear();
    card.requestUpdate();
    await card.updateComplete;
    expect(day).toHaveBeenCalledTimes(dates(card).length);
  });

  it('names the month of the first day there is', async () => {
    const days = ['2026-08-02', '2026-08-07', '2026-09-30'];
    onDay = (date) => (days.includes(date) ? ['Yoga'] : []);
    const card = await mount();
    await settle(card, 50);
    expect(dates(card)).toEqual(days);
    expect(heading(card)).toBe('August 2026');
  });
});

describe('where nothing comes', () => {
  it('says how far it looked once a year is empty, and never that there is nothing', async () => {
    onDay = (date) => (date === '2026-06-19' ? ['Yoga'] : []);
    const card = await mount();
    await settle(card, 50);
    expect(dates(card)).toEqual(['2026-06-19']);
    expect(notes(card)).toEqual([
      expect.stringMatching(/^No events found since \w+ 2025$/),
      expect.stringMatching(/^No events found until \w+ 2027$/),
    ]);
    // The day stands at the top, and above it is the note, with no room to scroll into besides.
    expect(inView(card)['2026-06-19']).toBe(0);
    expect(topOf(parts(card)[0])).toBe(size.note);
  });

  it('names a calendar that failed there', async () => {
    onDay = (date) => (date < '2026-07-10' ? ['Yoga'] : []);
    fails = (from) => from > '2026-07-20';
    const card = await mount();
    await scroll(card, 40 * size.day);
    expect(notes(card).join()).toContain('Retry');
    expect(notes(card).join()).not.toContain('No events');
  });
});

describe('a Summary that keeps pages', () => {
  const paged = async (more: More, layout?: string) => {
    const card = await mount(more, layout);
    expect(runs(card)).toBe(false);
    expect(area(card).querySelector('.days-run')).toBeNull();
    return card;
  };

  it.each([
    ['no height', { card_height: 'auto' }],
    ['a height that is only a most', { card_height: undefined, card_max_height: '500px' }],
    ['`off`', { agenda: { summary: { scroll: 'off' } } }],
    ['a bare `off`', { agenda: { summary: { scroll: false } } }],
    ['events skipped', { skip_first_events: 1 }],
    ['the latest day first', { event_order: 'latest_first' }],
    [
      'a calendar’s own limit',
      { profiles: [{ calendars: [{ entity: 'calendar.anna', compact_events_to_show: 3 }] }] },
    ],
  ])('does with %s', async (_name, more) => {
    const card = await paged(more);
    const days = area(card).querySelectorAll('.summary-day').length;
    expect(days).toBeGreaterThan(0);
    expect(days).toBeLessThanOrEqual(4);
  });

  it('draws the same with the option as without it where no height is set', async () => {
    const drawn = async (summary: object) => {
      const card = await paged({ card_height: 'auto', agenda: { summary } });
      return [haCard(card).className, area(card).outerHTML.replace(/lit\$\d+\$/g, '')];
    };
    expect(await drawn({})).toEqual(await drawn({ scroll: 'off' }));
    // And asks for its own page alone.
    expect(new Set(asked).size).toBe(1);
  });

  it('does in a height that is one of nothing, as a percentage in a card that grows', async () => {
    size.area = 0;
    const card = await mount({ card_height: undefined, height: '100%' });
    expect(runs(card)).toBe(false);
    expect(area(card).querySelectorAll('.summary-day')).toHaveLength(4);
    expect(area(card).querySelector('.days-run-room')).toBeNull();
  });
});

describe('the option', () => {
  it('is not that of Column List', async () => {
    const card = await mount({ agenda: { column_list: { scroll: 'off' } } });
    expect(runs(card)).toBe(true);
  });
});

describe('a panel', () => {
  it('gives a Summary the screen’s height, which it fills', async () => {
    const card = await mount({ card_height: undefined }, 'panel');
    expect(runs(card)).toBe(true);
    expect(haCard(card).style.height).toContain('100svh');
  });

  it('scrolls on again once a screen that had no room for it is taller', async () => {
    const card = await mount({ card_height: undefined }, 'panel');
    size.area = 10;
    resized();
    await settle(card);
    expect(runs(card)).toBe(false);
    // Still without: a phone on its side turned a little, say.
    size.area = 20;
    window.dispatchEvent(new Event('resize'));
    await settle(card);
    expect(runs(card)).toBe(false);
    size.area = 400;
    window.dispatchEvent(new Event('resize'));
    await settle(card);
    expect(runs(card)).toBe(true);
    expect(haCard(card).style.height).toContain('100svh');
  });

  it('gives it to one that keeps pages as well, unless its author says otherwise', async () => {
    const off = { card_height: undefined, agenda: { summary: { scroll: 'off' } } };
    expect(haCard(await mount(off, 'panel')).style.height).toContain('100svh');
    const fitted = { ...off, card_height: 'auto' };
    expect(haCard(await mount(fitted, 'panel')).style.height).toBe('');
  });
});
