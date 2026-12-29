/**
 * A card with List in columns, for `list-columns-card.test.ts` and its walks: what is on, its size by
 * `columns-layout.ts`, and how it is mounted, read and pressed.
 *
 * A test file still mocks `src/config/view` itself, for the width a column asks for.
 */
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';

import { layOut, resetSize, rowsIn } from './columns-layout';
import { pushed } from './todo-fakes';
import type * as Types from '../../src/config/types';
import * as EventUtils from '../../src/utils/events';
import '../../src/calendar-card-pro';

export interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  layout?: string;
  readonly updateComplete: Promise<boolean>;
  fitToWidth(width: number): void;
  updateEvents(force?: boolean): Promise<void>;
  requestUpdate(): void;
}

/** Wednesday, June 17, 2026. */
export const NOW = new Date(2026, 5, 17, 6, 0);

/** Items of a day in June: how many, each 50px, or their titles. */
type Items = Record<number, number | string[]>;

/** What is on, put back before each test. */
const fresh = () => ({
  /** Anna's items a day by its date in June. */
  june: { 17: 4, 18: 3, 19: 2, 20: 3 } as Items,
  /** The same of a second calendar. */
  ben: {} as Items,
  /** The second one's trips, by their first day and the one after their last. */
  trips: [] as Array<readonly [from: number, to: number]>,
  /** To-dos due on the 17th, by title. */
  due: [] as string[],
});
export const fake = fresh();
let restore = () => {};

const events = (of = fake.june): Types.CalendarEventData[] =>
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
  fake.trips.map(([from, to]) => ({
    summary: `Trip ${from}`,
    uid: `Trip ${from}`,
    start: { date: `2026-06-${String(from).padStart(2, '0')}` },
    end: { date: `2026-06-${String(to).padStart(2, '0')}` },
  }));

export const hass = () => ({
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
      heard({ items: fake.due.map((title) => pushed(title, title, { due: '2026-06-17' })) });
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
    const own = path.includes('calendar.ben')
      ? [...events(fake.ben), ...tripEvents()]
      : events(fake.june);
    return own.filter(({ start, end }) => moment(end) > from && moment(start) < to);
  },
  localize: (key: string) => key,
});

export async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

/** Draws the card again at the size it has now. */
export async function redraw(card: CardUnderTest): Promise<void> {
  card.requestUpdate();
  await settle(card);
}

/** Two people side by side. */
export const LANES = {
  lanes: true,
  profiles: [
    { name: 'Anna', calendars: ['calendar.anna'] },
    { name: 'Ben', calendars: ['calendar.ben'] },
  ],
};

export const CONFIG = {
  type: 'custom:calendar-card-pro-dev',
  config_version: 8,
  card_height: 'auto',
  profiles: [{ calendars: ['calendar.anna'] }],
  days_to_show: 4,
  event_gap: 0,
  toolbar: { show: true },
};

export async function mount(
  list: unknown = { columns: 'auto' },
  more: object = {},
): Promise<CardUnderTest> {
  localStorage.clear();
  return mountAgain(list, more);
}

/** Mounts a card on a device that keeps what was chosen before. */
export async function mountAgain(list: unknown, more: object = {}): Promise<CardUnderTest> {
  EventUtils.clearPageStore();
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({
    ...CONFIG,
    // Kept to pages: columns that scroll on without an end are `list-run-card.test.ts`'s.
    ...(list === undefined ? {} : { agenda: { list: { scroll: 'off', ...(list as object) } } }),
    ...more,
  });
  card.hass = hass();
  document.body.append(card);
  await settle(card);
  return card;
}

export const $ = <T extends HTMLElement = HTMLElement>(card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
export const all = (card: CardUnderTest, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
export const area = (card: CardUnderTest) => $(card, '.content-container')!;

/** The columns as drawn: each day's number and items, `*` where it goes on. */
export function columns(card: CardUnderTest): string[] {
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
export const controller = (card: CardUnderTest) =>
  (
    card as unknown as {
      _listColumns?: { active: boolean; refit(): void; _layout: { inView: number } | null };
    }
  )._listColumns;

export const beside = (card: CardUnderTest) => $(card, '.list-columns.beside') !== null;

/** Picks a row of the menu beside the date, which the caller opened. */
export async function pick(card: CardUnderTest, mode: string): Promise<void> {
  $(card, `[data-mode="${mode}"]`)!.click();
  await settle(card);
}

/** Presses ‹ (0), the home button (1) or › (2). */
export async function turn(card: CardUnderTest, segment: 0 | 1 | 2): Promise<void> {
  all(card, '.date-navigation-segment')[segment].click();
  await settle(card);
}

/** Presses a key on the events area. Returns whether the card took it. */
export async function press(card: CardUnderTest, key: string, more: KeyboardEventInit = {}) {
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

/** What stands over the columns where they hold nine items of 50px, and not a tenth. */
export const NINE_ROWS = 118;

/** Two columns that scroll: their width, and from one to the next. */
export const WIDTH = (960 - 8 - 2 * 16 - 48) / 2;
export const STEP = WIDTH + 16;

/**
 * Puts the page, the time and what is on right before each test, and all of it away after.
 *
 * @param before - When: `beforeAll` for tests that go on with one card
 * @param after - When it goes
 */
export function setUpColumns(
  before: typeof beforeEach | typeof beforeAll = beforeEach,
  after: typeof afterEach | typeof afterAll = afterEach,
): void {
  before(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    resetSize();
    Object.assign(fake, fresh());
    restore = layOut();
  });

  after(() => {
    document.body.replaceChildren();
    localStorage.clear();
    restore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}
