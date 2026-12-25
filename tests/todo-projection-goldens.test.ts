/**
 * The calendar's days as every layout draws them before to-dos reach them (spec §4, §21): the
 * goldens the projection of to-dos onto calendar days is held to.
 *
 * Each case mounts the real card twice and records its calendar region (`.content-container`),
 * and the Day Panel where a case opens one, one node to a line with Lit's marker numbers masked:
 * once with no to-do list, and once with two lists that put nothing on a day. Chores holds only
 * to-dos without a date, and Shopping, whose dated to-dos are all in the future, does not show on
 * calendar days. The second card loads the real `todos.js`, so it draws the days through the
 * to-do seams.
 *
 * The records were written on the tree before the projection landed. A card without lists, and a
 * card whose lists project nothing, must draw its days exactly as recorded: a record that differs
 * is a stop, not something to update. Never run `vitest -u` on this file, and never delete a
 * record to make it pass.
 *
 * Grid's now indicator (backlog item 798) changes every grid record: the grid container's two new
 * properties, the axis's class and the time's place on it, the pill and the sizer's pill-wide
 * reading inside the axis, and the faint line before the day bodies. Its pill then moved into the
 * card's padding and gave the axis back its labels' width, so `grid-narrow` is measured at 400px
 * again and keeps its three days there. Today is each record's first day, whose line now starts at
 * the pill, with a class saying so and no dot; the pill sits in an anchor that places it, and the
 * sizer's reading in a span of its own.
 *
 * Every profile has a color (DESIGN A22): a calendar after the first without one draws the swatch
 * most distinct from every color on the card, so every record's later calendars changed color and
 * nothing else. The lists' colors are on the card too, so where the card with lists drew its days
 * as the card without, each is now recorded on its own, and the two differ in those calendars'
 * colors alone.
 *
 * List draws an event over several days on each of them by default since v8.0. Its records hold the
 * fixture's trip on one row (`WHOLE`), as they were taken, and are unchanged. In Columns the days of
 * a trip say which one they are, "Day 2 of 3", where they read "All day" (backlog item 771).
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOutMonthList } from './helpers/month-geometry';
import { pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, serializeNodes, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import * as EventUtils from '../src/utils/events';
import * as Loader from '../src/utils/todos-loader';
import '../src/calendar-card-pro';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const NOW = new Date('2026-06-17T10:00:00Z');
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type CardUnderTest = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  requestUpdate(): void;
  readonly updateComplete: Promise<boolean>;
};

const timed = (calendar: string, summary: string, date: string, from: string, to: string) => ({
  calendar,
  summary,
  start: { dateTime: `${date}T${from}:00Z` },
  end: { dateTime: `${date}T${to}:00Z` },
});

/**
 * Two calendars: a Tuesday of exactly four, a Wednesday of three, a Thursday of five that hides
 * some at four lines a day, a stretch of all-day bars and a quiet next week.
 */
const EVENTS = [
  { calendar: BEN, summary: 'Holiday', start: { date: '2026-06-15' }, end: { date: '2026-06-16' } },
  timed(ANNA, 'Physio', '2026-06-16', '07:30', '08:15'),
  timed(BEN, 'School run', '2026-06-16', '08:00', '08:30'),
  timed(ANNA, 'Haircut', '2026-06-16', '11:00', '11:30'),
  timed(BEN, 'Choir', '2026-06-16', '17:00', '18:00'),
  timed(ANNA, 'Standup', '2026-06-17', '08:00', '08:15'),
  { ...timed(ANNA, 'Dentist', '2026-06-17', '15:00', '16:00'), location: 'Main Street 1' },
  timed(BEN, 'Football', '2026-06-17', '18:00', '19:30'),
  timed(ANNA, 'Review', '2026-06-18', '09:00', '10:00'),
  timed(ANNA, 'Lunch with David', '2026-06-18', '12:00', '13:00'),
  timed(BEN, 'Swimming', '2026-06-18', '16:00', '17:00'),
  timed(BEN, 'Piano', '2026-06-18', '17:30', '18:15'),
  timed(ANNA, 'Book club', '2026-06-18', '19:00', '21:00'),
  { calendar: BEN, summary: 'Camp', start: { date: '2026-06-19' }, end: { date: '2026-06-22' } },
  timed(ANNA, 'Market', '2026-06-24', '11:00', '11:30'),
];

/**
 * What Grid's cases add: an all-day day today, a second bar over Camp, which a band of one row
 * drops, and two events over Thursday's Swimming, which a cap of two collapses.
 */
const GRID_EVENTS = [
  ...EVENTS,
  {
    calendar: ANNA,
    summary: 'Bake sale',
    start: { date: '2026-06-17' },
    end: { date: '2026-06-18' },
  },
  {
    calendar: BEN,
    summary: 'Grandma visits',
    start: { date: '2026-06-19' },
    end: { date: '2026-06-21' },
  },
  timed(ANNA, 'Call with the bank', '2026-06-18', '16:15', '17:15'),
  timed(BEN, 'Pick up the parcel', '2026-06-18', '16:30', '17:00'),
];

/** Chores keeps no dates; Shopping's are all ahead and stay off calendar days. */
const CHORE_ITEMS = [
  pushed('c1', 'Dust the shelves'),
  pushed('c2', 'Sort the socks'),
  pushed('c3', 'Fix the gate', { status: 'completed' }),
];
const SHOPPING_ITEMS = [
  pushed('s1', 'Milk', { due: '2026-06-20' }),
  pushed('s2', 'Bread', { due: '2026-06-23T09:00:00Z' }),
];

/**
 * The lists, without the day line: a card whose list shows on calendar days draws the line through
 * every List and Columns day, whatever its lists put there (`config/day-line.ts`), which is the one
 * thing a list changes about a day on its own. It is held in `todo-projection.test.ts` ("the day
 * line"), so these records hold everything else.
 */
const LISTS = {
  todo_lists: [CHORES, { entity: SHOPPING, show_in_calendar: false }],
  todos: { sidebar: 'closed' },
  day_line: false,
};

/** The words the card borrows from Home Assistant. */
const STRINGS: Record<string, string> = {
  'ui.common.close': 'Close',
  'ui.components.calendar.event.add': 'Add event',
};

/** A Home Assistant with both calendars and both lists, whose lists push their items. */
function fakeHass(
  lists: boolean,
  events: ReadonlyArray<(typeof EVENTS)[number]> = EVENTS,
): Types.Hass {
  const state = (id: string, name: string, value = 'off', features = 7) => ({
    entity_id: id,
    state: value,
    attributes: { friendly_name: name, supported_features: features },
    last_changed: '2026-06-17T08:00:00Z',
    last_updated: '2026-06-17T08:00:00Z',
  });
  const items: Record<string, unknown[]> = { [CHORES]: CHORE_ITEMS, [SHOPPING]: SHOPPING_ITEMS };
  return {
    states: {
      [ANNA]: state(ANNA, 'Anna'),
      [BEN]: state(BEN, 'Ben'),
      ...(lists
        ? {
            [CHORES]: state(CHORES, 'Chores', '2', 127),
            [SHOPPING]: state(SHOPPING, 'Shopping', '2', 127),
          }
        : {}),
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    language: 'en',
    config: { country: 'DE', time_zone: 'UTC', version: '2026.6.0' },
    themes: { darkMode: false },
    user: { id: 'u-anna', is_admin: true },
    entities: {},
    devices: {},
    areas: {},
    connection: {
      subscribeMessage: (
        callback: (message: unknown) => void,
        message: Record<string, unknown>,
      ) => {
        if (message.type !== 'todo/item/subscribe') {
          return Promise.reject({ code: 'unknown_command' });
        }
        const listed = items[message.entity_id as string] ?? [];
        // The first snapshot arrives as Home Assistant sends one, after the subscription.
        setTimeout(() => callback({ items: structuredClone(listed) }), 0);
        return Promise.resolve(() => {});
      },
      subscribeEvents: () => Promise.resolve(() => {}),
      sendMessagePromise: () => Promise.reject({ code: 'unknown_command' }),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    callWS: () => Promise.reject({ code: 'unknown_command' }),
    callService: () => Promise.resolve({}),
    callApi: (_method: string, path: string) => {
      const [, id, query] = /^calendars\/([^?]+)\?(.*)$/.exec(path) ?? [];
      if (!id) return Promise.resolve([]);
      const params = new URLSearchParams(query);
      const from = Date.parse(params.get('start')!);
      const to = Date.parse(params.get('end')!);
      const at = (when: { dateTime?: string; date?: string }) =>
        Date.parse(when.dateTime ?? `${when.date}T00:00:00Z`);
      return Promise.resolve(
        events
          .filter((event) => event.calendar === id && at(event.start) < to && at(event.end) > from)
          .map(({ calendar: _calendar, ...event }) => structuredClone(event)),
      );
    },
    localize: (key: string) => STRINGS[key] ?? '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
}

/** One case: a card's configuration, its width, and what is done to it once drawn. */
interface Case {
  readonly name: string;
  readonly config: Record<string, unknown>;
  readonly width: number;
  /** The month's line capacity, where the case sets one. */
  readonly capacity?: number;
  /** Opens the Day Panel through the element matching this selector. */
  readonly opens?: string;
  /** The events, where the case needs more than the shared ones. */
  readonly events?: ReadonlyArray<(typeof EVENTS)[number]>;
}

/** An event over several days on one row, as List drew it by default when these were taken. */
const WHOLE = { split_multiday_events: false };

const CASES: ReadonlyArray<Case> = [
  { name: 'list', config: { view: 'list', days_to_show: 7, ...WHOLE }, width: 400 },
  {
    name: 'list-latest-first',
    config: { view: 'list', days_to_show: 7, event_order: 'latest_first', ...WHOLE },
    width: 400,
  },
  {
    name: 'list-compact',
    config: { view: 'list', days_to_show: 7, compact_events_to_show: 3, ...WHOLE },
    width: 400,
  },
  {
    name: 'list-empty-days-gap',
    config: { view: 'list', days_to_show: 7, show_empty_days: true, event_gap: '4px', ...WHOLE },
    width: 400,
  },
  {
    name: 'list-lanes',
    config: { view: 'list', days_to_show: 4, lanes: true, ...WHOLE },
    width: 900,
  },
  { name: 'columns', config: { view: 'column', days_to_show: 4 }, width: 900 },
  {
    name: 'columns-without-empty-days',
    config: { view: 'column', days_to_show: 7, show_empty_days: false },
    width: 1200,
  },
  { name: 'columns-lanes', config: { view: 'column', days_to_show: 3, lanes: true }, width: 1200 },
  { name: 'month-wide', config: { view: 'month' }, width: 1200 },
  { name: 'month-wide-two-lines', config: { view: 'month' }, width: 1200, capacity: 2 },
  { name: 'month-wide-no-room', config: { view: 'month' }, width: 1200, capacity: 0 },
  { name: 'month-narrow-day-list', config: { view: 'month' }, width: 375 },
  {
    name: 'day-panel-from-month',
    config: { view: 'month' },
    width: 1200,
    opens: '.month-more',
  },
  { name: 'grid', config: { view: 'grid', days_to_show: 7 }, width: 1200, events: GRID_EVENTS },
  {
    name: 'grid-columns',
    config: { view: 'grid', days_to_show: 7, time_grid: { overlap_layout: 'columns' } },
    width: 1200,
    events: GRID_EVENTS,
  },
  {
    name: 'grid-lanes',
    config: { view: 'grid', days_to_show: 3, lanes: true },
    width: 1200,
    events: GRID_EVENTS,
  },
  {
    name: 'grid-card-height',
    config: { view: 'grid', days_to_show: 7, card_height: '560px' },
    width: 1200,
    events: GRID_EVENTS,
  },
  {
    name: 'grid-narrow',
    config: { view: 'grid', days_to_show: 7 },
    width: 400,
    events: GRID_EVENTS,
  },
  {
    name: 'grid-band-one-row',
    config: { view: 'grid', days_to_show: 7, time_grid: { allday_band_max_rows: 1 } },
    width: 1200,
    events: GRID_EVENTS,
  },
  {
    name: 'grid-two-at-once',
    config: {
      view: 'grid',
      days_to_show: 7,
      time_grid: { max_simultaneous_events: 2, overlap_layout: 'columns' },
    },
    width: 1200,
    events: GRID_EVENTS,
  },
];

let recorder: Recorder;
let unlayOut: () => void = () => {};

/** Home Assistant's dialog manager, as far as `show-dialog` goes. */
function dialogManager(): () => void {
  const made = new Map<string, HTMLElement & { hass?: unknown; showDialog(p: unknown): void }>();
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: unknown }>).detail;
    if (!customElements.get(detail.dialogTag)) return;
    let dialog = made.get(detail.dialogTag);
    if (!dialog) {
      dialog = document.createElement(detail.dialogTag) as never;
      made.set(detail.dialogTag, dialog!);
    }
    dialog!.hass = (event.target as CardUnderTest).hass;
    dialog!.showDialog(detail.dialogParams);
    if (!dialog!.isConnected) document.body.appendChild(dialog!);
  };
  document.addEventListener('show-dialog', listener);
  return () => document.removeEventListener('show-dialog', listener);
}

/** Lets renders, frames and short timers run. */
async function play(card: CardUnderTest, ms = 1000): Promise<void> {
  const elements = () => [
    card,
    ...document.body.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>('*'),
  ];
  await settle(elements());
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle(elements(), 1);
  }
  await settle(elements());
}

/** Mounts a case's card, with or without the lists, and returns its record. */
async function record(entry: Case, lists: boolean): Promise<string> {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  const stopDialogs = dialogManager();
  try {
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA, BEN],
      // The default when the records were taken; what a day's own button adds is
      // `todo-zero-impact`'s and `month-dom`'s to record.
      day_tap_action: { action: 'none' },
      ...entry.config,
      ...(lists ? LISTS : {}),
    });
    card.hass = fakeHass(lists, entry.events);
    document.body.appendChild(card);
    await play(card, 0);
    deliverWidth(card, entry.width);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await play(card);
    await Promise.allSettled(
      vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value),
    );
    await play(card);
    if (entry.capacity !== undefined) {
      (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity =
        entry.capacity;
      card.requestUpdate();
      await play(card);
    }
    const shadow = card.shadowRoot!;
    const region = shadow.querySelector('.content-container');
    expect(region, 'the calendar region').not.toBeNull();
    const notes: string[] = [];
    if (entry.opens) {
      const opener = shadow.querySelector<HTMLElement>(entry.opens);
      notes.push(opener ? `pressed ${entry.opens}` : `nothing matched ${entry.opens}`);
      opener?.click();
      await play(card);
    }
    const panel = document.body.querySelector(DAY_PANEL_TAG);
    const panelRows = panel?.shadowRoot?.querySelector('.day-panel');
    return [
      ...notes.map((note) => `#act ${note}`),
      '## region',
      serializeNodes([region!]),
      ...(entry.opens ? ['## day panel', panelRows ? serializeNodes([panelRows]) : '(none)'] : []),
    ].join('\n');
  } finally {
    stopDialogs();
    document.body.replaceChildren();
    recorder.uninstall();
    vi.useRealTimers();
  }
}

/**
 * A record with each style attribute read as its declarations, sorted, and without the ones
 * happy-dom writes as `null` when a style binding removes a property: a fresh element writes its
 * styles in Lit's order and spacing, one updated in place has them written back by happy-dom's
 * CSSOM. A card with lists draws again once `todos.js` and each list's first snapshot arrive, so
 * its styles are always the second kind.
 */
function declarations(record: string): string {
  return record.replace(/ style="([^"]*)"/g, (_, text: string) => {
    const parts = text
      .split(';')
      .map((part) => {
        const at = part.indexOf(':');
        return at === -1 ? '' : `${part.slice(0, at).trim()}: ${part.slice(at + 1).trim()}`;
      })
      .filter((part) => part !== '' && !part.endsWith(': null') && !part.endsWith(': '))
      .sort();
    return ` style=${JSON.stringify(parts.join('; '))}`;
  });
}

beforeEach(() => {
  document.body.replaceChildren();
  // Room for eight rows in a narrow month's Day List.
  unlayOut = layOutMonthList({ room: 400 });
});

afterEach(() => {
  unlayOut();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a calendar’s days before to-dos reach them', () => {
  for (const entry of CASES) {
    it(`records the same: ${entry.name}`, { timeout: 60_000 }, async () => {
      const plain = await record(entry, false);
      const lists = declarations(await record(entry, true));
      // The card without lists as it draws, byte for byte; the card with lists, by declarations.
      const text =
        declarations(plain) === lists
          ? [
              '# no lists',
              plain,
              '# lists that project nothing: the same, its style attributes read as declarations',
            ]
          : ['# no lists', plain, '# lists that project nothing, by declarations', lists];
      await expect([`# ${entry.name}`, ...text, ''].join('\n')).toMatchFileSnapshot(
        `./__snapshots__/todo-projection-goldens/${entry.name}.txt`,
      );
    });
  }
});
