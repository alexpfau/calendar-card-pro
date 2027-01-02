/**
 * To-dos on calendar days, with the real `todos.js` behind the card's own loader (spec §4): their
 * rows in List and Columns, a wide month's lines, marks and combined "+N more", a narrow month's
 * capsule segments and its Day List's one fit, the Day Panel from any layout, the overdue entry's
 * three routes, and what each layout's events keep: their days, their order and their tracks,
 * which no to-do ever moves. Only Home Assistant and the layout's sizes are fakes.
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations as cssDeclarations } from './helpers/css-declarations';
import { cssPixels } from './helpers/css-length';
import { drawnText } from './helpers/drawn-text';
import { pickHeadingDay } from './helpers/heading-date-picker';
import { layOutMonthList } from './helpers/month-geometry';
import { ON_RING, ON_TITLE, layOutLine, pressLine } from './helpers/ring-press';
import { pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, serializeNodes, settle } from './helpers/zero-impact';
import * as Config from '../src/config/config';
import * as Constants from '../src/config/constants';
import * as DayLine from '../src/config/day-line';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import type { PopoverParams } from '../src/interaction/popover-model';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { shellStyles } from '../src/rendering/popover-shell';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import {
  SETTLED_CLEAR_MS,
  TODO_GRACE_MAX_MS,
  TODO_GRACE_MS,
  modality,
} from '../src/todos/checkoff';
import { todoStyles } from '../src/todos/styles';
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
/** The lanes of Anna's and Ben's profiles, which their calendars sit under. */
const ANNA_LANE = 'profile:anna';
const BEN_LANE = 'profile:ben';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  requestUpdate(): void;
  readonly effectiveView: string;
  readonly updateComplete: Promise<boolean>;
};

const timed = (calendar: string, summary: string, date: string, from: string, to: string) => ({
  calendar,
  summary,
  start: { dateTime: `${date}T${from}:00Z` },
  end: { dateTime: `${date}T${to}:00Z` },
});

/** The goldens' events (`todo-projection-goldens.test.ts`). */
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

/** Chores shows on calendar days; Shopping does not, and still counts as overdue. */
const CHORE_ITEMS = [
  pushed('c1', 'Call the dentist', { due: '2026-06-17' }),
  pushed('c2', 'Take out the recycling', { due: '2026-06-17T18:00:00Z' }),
  pushed('c3', 'Empty the dishwasher', { due: '2026-06-17T08:00:00Z', status: 'completed' }),
  pushed('c4', 'Water the plants', { due: '2026-06-16' }),
  pushed('c5', 'Pack the swim bag', { due: '2026-06-18' }),
  pushed('c6', 'Dust the shelves'),
  pushed('c7', 'Renew the car insurance', { due: '2026-06-23' }),
];
const SHOPPING_ITEMS = [
  pushed('s1', 'Milk', { due: '2026-06-15' }),
  pushed('s2', 'Bread', { due: '2026-06-20' }),
];

let lists: Record<string, unknown[]> = {};
let calendarEvents: ReadonlyArray<(typeof EVENTS)[number]> = EVENTS;
/** Events deleted since the test began, by title, which Home Assistant no longer returns. */
let deletedEvents = new Set<string>();
let failedCalendars = new Set<string>();
/** How long Home Assistant takes to answer a calendar fetch, in milliseconds; at once where 0. */
let fetchDelay = 0;
/** Each list's subscriber, so a test can push what Home Assistant would. */
let subscribers = new Map<string, (message: unknown) => void>();

/** Home Assistant with both calendars and both lists, whose lists push their items. */
function fakeHass(): Types.Hass {
  const state = (id: string, name: string, value = 'off', features = 7) => ({
    entity_id: id,
    state: value,
    attributes: { friendly_name: name, supported_features: features },
    last_changed: '2026-06-17T08:00:00Z',
    last_updated: '2026-06-17T08:00:00Z',
  });
  return {
    states: {
      [ANNA]: state(ANNA, 'Anna'),
      [BEN]: state(BEN, 'Ben'),
      [CHORES]: state(CHORES, 'Chores', '5', 127),
      [SHOPPING]: state(SHOPPING, 'Shopping', '2', 127),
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
        const items = lists[message.entity_id as string] ?? [];
        subscribers.set(message.entity_id as string, callback);
        setTimeout(() => callback({ items: structuredClone(items) }), 0);
        return Promise.resolve(() => {});
      },
      subscribeEvents: () => Promise.resolve(() => {}),
      sendMessagePromise: () => new Promise(() => {}),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    callWS: () => new Promise(() => {}),
    callService: () => Promise.resolve({}),
    callApi: (_method: string, path: string) => {
      const [, id, query] = /^calendars\/([^?]+)\?(.*)$/.exec(path) ?? [];
      if (!id) return Promise.resolve([]);
      if (failedCalendars.has(id)) return Promise.reject(new Error('Calendar unavailable'));
      const params = new URLSearchParams(query);
      const from = Date.parse(params.get('start')!);
      const to = Date.parse(params.get('end')!);
      const at = (when: { dateTime?: string; date?: string }) =>
        Date.parse(when.dateTime ?? `${when.date}T00:00:00Z`);
      const found = calendarEvents
        .filter(
          (event) =>
            event.calendar === id &&
            at(event.start) < to &&
            at(event.end) > from &&
            !deletedEvents.has(event.summary),
        )
        .map(({ calendar: _calendar, ...event }) => structuredClone(event));
      return fetchDelay
        ? new Promise((resolve) => setTimeout(() => resolve(found), fetchDelay))
        : Promise.resolve(found);
    },
    localize: (key: string) =>
      ({
        'ui.common.close': 'Close',
        'ui.components.calendar.event.add': 'Add event',
        'panel.todo': 'To-do lists',
        'ui.components.todo.item.edit': 'Edit item',
      })[key] ?? '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
}

const LISTS = [CHORES, { entity: SHOPPING, show_in_calendar: false }];

let recorder: Recorder;
let unlayOut: () => void = () => {};
let stopDialogs: () => void = () => {};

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
    dialog!.hass = (event.target as Card).hass;
    dialog!.showDialog(detail.dialogParams);
    if (!dialog!.isConnected) document.body.appendChild(dialog!);
  };
  document.addEventListener('show-dialog', listener);
  return () => document.removeEventListener('show-dialog', listener);
}

/** Lets renders, frames and short timers run. */
async function play(card: Card | null, ms = 1000): Promise<void> {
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

/** Mounts a card at a width, its lists delivered, in a dashboard of a language. */
async function mount(
  config: Record<string, unknown>,
  width = 400,
  dashboard?: { language: string; isRTL: boolean },
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA, BEN],
    todo_lists: LISTS,
    ...config,
  });
  const hass = fakeHass();
  if (dashboard) {
    // As Home Assistant sends it, from which the dashboard's direction is read.
    Object.assign(hass, {
      language: dashboard.language,
      translationMetadata: {
        fragments: [],
        translations: { [dashboard.language]: { nativeName: '', isRTL: dashboard.isRTL } },
      },
    });
  }
  card.hass = hass;
  document.body.appendChild(card);
  await play(card, 0);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await play(card);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await play(card);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<T>(selector),
];
const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '')
    .replace(/[\u200e\u200f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  stopDialogs = dialogManager();
  unlayOut = layOutMonthList({ room: 400 });
  lists = { [CHORES]: CHORE_ITEMS, [SHOPPING]: SHOPPING_ITEMS };
  calendarEvents = EVENTS;
  subscribers = new Map();
  deletedEvents = new Set();
  failedCalendars = new Set();
  fetchDelay = 0;
  document.body.replaceChildren();
});

afterEach(() => {
  modality.keyboard = false;
  unlayOut();
  stopDialogs();
  document.body.replaceChildren();
  recorder.uninstall();
  vi.restoreAllMocks();
  // The card keeps its formatters, and one made under fake timers keeps their clock, with every
  // timer left on it and the test's card with them.
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('dated to-dos beside a calendar failure', () => {
  it.each([
    ['list', 450],
    ['column', 900],
    ['grid', 900],
  ] as const)('does not describe unknown days as empty in %s at %i px', async (view, width) => {
    failedCalendars = new Set([ANNA, BEN]);
    lists = { [CHORES]: [pushed('bag', 'Pack the swim bag', { due: '2026-06-18' })] };
    const card = await mount(
      { view, show_empty_days: true, show_empty_today: true, days_to_show: 3 },
      width,
    );
    expect(text($(card, '.fetch-error-text'))).toContain("Couldn't load: Anna, Ben");
    const content = $(card, '.content-container')!;
    expect(text(content)).toContain('Pack the swim bag');
    if (view === 'list' || view === 'column') {
      const placeholders = $$(card, '.empty-day-title');
      expect(placeholders.length).toBeGreaterThan(0);
      for (const placeholder of placeholders) {
        expect(getComputedStyle(placeholder.closest('.event')!).visibility).toBe('hidden');
        expect(getComputedStyle(placeholder).visibility).toBe('hidden');
      }
    } else {
      expect(text(content)).not.toContain('No events');
    }
    expect(content.querySelector('[aria-label*="No events"]')).toBeNull();
  });

  it.each([
    [
      'wide',
      900,
      '.month-container:not(.month-narrow)',
      ".month-day[aria-selected='true'] + .month-date > .day",
    ],
    ['narrow', 380, '.month-narrow', '.month-day.month-selected .month-date > .day'],
  ] as const)(
    'marks the picked day in %s Month without claiming the unknown days are empty',
    async (form, width, grid, mark) => {
      failedCalendars = new Set([ANNA, BEN]);
      lists = { [CHORES]: [pushed('bag', 'Pack the swim bag', { due: '2026-06-18' })] };
      const card = await mount({ view: 'month', toolbar: { show: true } }, width);
      expect(text($(card, '.fetch-error-text'))).toContain("Couldn't load: Anna, Ben");
      expect($(card, grid)).not.toBeNull();

      // Pick a day without a to-do so the Day List would normally draw an empty notice.
      pickHeadingDay(card, '2026-06-19');
      await play(card);
      const selected = $$(card, `${grid} .month-day[aria-selected="true"]`);
      expect(selected.map((day) => day.getAttribute('aria-label'))).toEqual([
        'Friday, June 19, 2026',
      ]);
      expect($$(card, `${grid} ${mark}`).map((day) => text(day))).toEqual(['19']);
      expect($(card, `${grid} [aria-label*="No events"]`)).toBeNull();
      if (form === 'narrow') {
        expect(text($(card, '.month-day-list-header'))).toContain('Friday, June 19');
        expect($(card, '.month-day-list-empty')).toBeNull();
      }
    },
  );

  it.each([
    ['list', '.date-column .day-opens-apart'],
    ['column', '.column-day-header .day-opens-apart'],
  ])('keeps the empty date and what it opens in %s', async (view, selector) => {
    failedCalendars = new Set([ANNA, BEN]);
    lists = { [CHORES]: [pushed('bag', 'Pack the swim bag', { due: '2026-06-18' })] };
    const card = await mount(
      { view, show_empty_today: true, day_tap_action: { action: 'add-event' } },
      900,
    );
    const date = $(card, '#calendar-card-day-2026-06-17')!;
    const add = date.closest<HTMLElement>(selector);
    expect(add?.getAttribute('role')).toBe('button');
    expect(add?.getAttribute('aria-label')).toBe('Open Day, Wednesday, June 17, 2026');
    expect(add?.tabIndex).toBe(0);
    expect(getComputedStyle(add!).visibility).not.toBe('hidden');
    expect(getComputedStyle($(card, '.empty-day-title')!).visibility).toBe('hidden');
  });

  it('keeps already loaded events and empty-date rows after a failed refresh', async () => {
    const card = await mount({
      view: 'list',
      show_empty_days: true,
      days_to_show: 7,
      toolbar: { show: true, refresh: true },
    });
    const date = () => $(card, '.day-table:has(.empty-day-title) .date-column');
    const before = date();
    expect(before).not.toBeNull();
    const event = text($(card, '.event-title:not(.empty-day-title)'));
    expect(event).not.toBe('');
    failedCalendars = new Set([ANNA, BEN]);
    $(card, '.refresh-button')!.click();
    await play(card);
    expect(text($(card, '.fetch-error-text'))).toContain("Couldn't load: Anna, Ben");
    expect(text($(card, '.event-title:not(.empty-day-title)'))).toBe(event);
    expect(date()).toBe(before);
    expect(getComputedStyle($(card, '.empty-day-title')!).visibility).toBe('hidden');
  });

  it('does not count a calendar hidden by the filter as an answer', async () => {
    failedCalendars.add(BEN);
    calendarEvents = [];
    lists = { [CHORES]: [pushed('bag', 'Pack the swim bag', { due: '2026-06-18' })] };
    const card = await mount({
      view: 'list',
      show_empty_today: true,
      entities: [{ entity: ANNA, hidden_by_default: true }, BEN],
      toolbar: { show: true, legend: 'chips' },
    });
    expect(text($(card, '.fetch-error-text'))).toContain("Couldn't load: Ben");
    expect(getComputedStyle($(card, '.empty-day-title')!).visibility).toBe('hidden');
  });

  it('keeps empty-day notices once a shown calendar answers, even with no events', async () => {
    failedCalendars.add(BEN);
    calendarEvents = [];
    lists = { [CHORES]: [pushed('bag', 'Pack the swim bag', { due: '2026-06-18' })] };
    const card = await mount({ view: 'list', show_empty_today: true });
    expect(text($(card, '.fetch-error-text'))).toContain("Couldn't load: Ben");
    const placeholder = $(card, '.empty-day-title')!;
    expect(text(placeholder)).toContain('No events');
    expect(getComputedStyle(placeholder).visibility).not.toBe('hidden');
    expect(getComputedStyle(placeholder.closest('.event')!).visibility).not.toBe('hidden');
    expect(text($(card, '.content-container'))).toContain('Pack the swim bag');
  });
});

/**
 * A record with each style attribute read as its declarations, sorted, happy-dom's `null` ones
 * left out: a card with lists draws again as its lists arrive, so its styles are written back by
 * happy-dom's CSSOM (`todo-projection-goldens.test.ts`).
 */
function declarations(record: string): string {
  return record.replace(/ style="([^"]*)"/g, (_, value: string) => {
    const parts = value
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

/** The card's calendar region, as a record. */
const region = (card: Card) => declarations(serializeNodes([$(card, '.content-container')!]));

/** Each event the calendar region draws, by its title, with where it is: its day and place. */
function eventPlaces(card: Card): string[] {
  // A day's "No events" is no event: a day gaining to-dos drops it (spec §4.1).
  return $$(card, '.event:not(.todo-cell):not(:has(.empty-day-title))').map((event) => {
    const title = text(event.querySelector('.event-title, .month-line-title, .grid-banner-title'));
    const day =
      event
        .closest<HTMLElement>('.day-column, .day-table, .lane-day')
        ?.querySelector('[id^="calendar-card-day-"]')?.id ?? '';
    const style = event.getAttribute('style') ?? '';
    const grid =
      /grid-column:[^;]*;\s*grid-row:[^;]*/.exec(declarations(` style="${style}"`))?.[0] ?? '';
    return `${title} ${day} ${grid} ${event.id}`.trim();
  });
}

/**
 * Today's overdue entry on its date: in a List day's date cell, a laned List day's date column, or
 * after a Columns day's header (backlog item 493).
 */
const datedEntryOf = (day: Element | null) =>
  day?.querySelector<HTMLElement>(
    '.date-column > .todo-entry-date, .day-column > .todo-entry-date',
  ) ?? null;

/** The visible rows of a List or Columns day, in order: an event's title, ⊙, ○ a to-do, or +N. */
function rowsOf(day: Element): string[] {
  return [...day.querySelectorAll('.event, .todo-cell')].map((row) =>
    row.classList.contains('todo-cell')
      ? row.querySelector('.todo-entry')
        ? '⊙'
        : row.querySelector('.todo-cal-more')
          ? text(row.querySelector('.todo-cal-more'))
          : `○ ${text(row.querySelector('.todo-title'))}`
      : text(row.querySelector('.event-title')),
  );
}

/** Pushes a list's items as Home Assistant would, and lets the card draw them. */
async function push(card: Card, list: string, items: unknown[]): Promise<void> {
  subscribers.get(list)!({ items: structuredClone(items) });
  await play(card);
}

/**
 * A time row's shape: the `.time` under an element and everything it holds, each as its tag, its
 * classes and an icon's name, text left out.
 */
function timeShape(within: Element | null | undefined): string[] {
  const time = within?.querySelector('.time');
  if (!time) return [];
  const walk = (element: Element, depth: number): string[] => [
    `${'  '.repeat(depth)}${element.tagName.toLowerCase()}${[...element.classList].map((name) => `.${name}`).join('')}${element.getAttribute('icon') ? `[${element.getAttribute('icon')}]` : ''}`,
    ...[...element.children]
      .filter((child) => !child.classList.contains('todo-overdue-word') && child.tagName !== 'BDI')
      .flatMap((child) => walk(child, depth + 1)),
  ];
  return walk(time, 0);
}

/** The details button of the calendar to-do titled so. */
const detailsOf = (card: Card, title: string) =>
  $$(card, '.todo-cell .todo-body').find(
    (body) => text(body.querySelector('.todo-title')) === title,
  )!;

const dayOf = (card: Card, key: string) =>
  $(card, `#calendar-card-day-${key}`)?.closest('.day-table, .day-column') ?? null;

/** A wide month's cell for a day. */
const monthCellOf = (card: Card, key: string) =>
  $$(card, '.month-day').find(
    (cell) =>
      (cell as { calendarCardMonthCell?: number }).calendarCardMonthCell ===
      new Date(`${key}T00:00:00`).getTime(),
  )!;

/** Space on a wide month's cell, which lists its day in the Day Panel; Enter opens the day. */
function pressSpace(cell: HTMLElement): void {
  for (const type of ['keydown', 'keyup']) {
    cell.dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true, composed: true }));
  }
}

/** Opens a day's panel from a wide month's cell, as Space on it does; Enter opens the day. */
async function openPanelOn(card: Card, key: string): Promise<HTMLElement> {
  const cell = monthCellOf(card, key);
  cell.focus();
  pressSpace(cell);
  await play(card);
  return document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!;
}

/** A wide month day's "+N more" of to-dos, which opens its panel. */
const todoMoreOf = (card: Card, key: string) => $(card, `#month-todo-${key}-more`);

/** The open Day Panel's shadow root. */
const panelRoot = () => document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)?.shadowRoot ?? null;

/** The titles of the rows of the peek the Day Panel draws, in order. */
const peekRows = () =>
  [...(panelRoot()?.querySelectorAll('.todo-peek .todo-rows > [data-key]') ?? [])].map((row) =>
    text(row.querySelector('.todo-title')),
  );

/** Closes the open Day Panel as a press on its Close does. */
async function pressClose(): Promise<void> {
  const close = panelRoot()!.querySelector<HTMLElement>('.day-panel-close')!;
  close.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
  close.click();
  await play(null);
}

/** The dialogs a card asks Home Assistant to show from now on, by tag. */
function dialogsShown(card: Card): string[] {
  const shown: string[] = [];
  card.addEventListener('show-dialog', (ev) =>
    shown.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag),
  );
  return shown;
}

/** Ten errands on Tuesday the 23rd, a day with no event, so a wide month counts them in a "+N more" of their own. */
const BUSY_TUESDAY = [
  ...CHORE_ITEMS,
  ...Array.from({ length: 10 }, (_, at) =>
    pushed(`e${at}`, `Errand ${at + 1}`, { due: '2026-06-23' }),
  ),
];

/** With nothing of the lists on a day: Chores without dates, Shopping off the days. */
function nothingOnDays(): void {
  lists = {
    [CHORES]: [pushed('c6', 'Dust the shelves')],
    [SHOPPING]: SHOPPING_ITEMS.map((item) => ({ ...item, due: null })),
  };
}

/** Ten more to-dos on Thursday, for "+N more", and one on Saturday under the bar. */
const BUSY = [
  ...CHORE_ITEMS,
  ...Array.from({ length: 10 }, (_, at) =>
    pushed(`t${at}`, `Errand ${at + 1}`, { due: '2026-06-18' }),
  ),
  pushed('sat', 'Change the bed sheets', { due: '2026-06-20' }),
];

describe('List', () => {
  it('merges a day’s to-dos into its events by time, the overdue entry on today’s date', async () => {
    // Without the day line, whose date is a heading carrying the id ("the day line" below), and
    // without a day's tap, whose button carries it.
    const card = await mount({
      view: 'list',
      days_to_show: 7,
      day_line: false,
      day_tap_action: { action: 'none' },
    });
    expect(rowsOf(dayOf(card, '2026-06-17')!)).toEqual([
      '○ Call the dentist',
      '○ Empty the dishwasher',
      'Dentist',
      'Football',
      '○ Take out the recycling',
    ]);
    // A day the page draws for its to-dos alone, and none past the page.
    expect(rowsOf(dayOf(card, '2026-06-23')!)).toEqual(['○ Renew the car insurance']);
    expect($(card, '#calendar-card-day-2026-06-24')).toBeNull();
    // The date cell spans every row, a to-do's included, and holds the entry under the date as
    // "⊙ 2", its words in its name; no other day carries one.
    const label = $(card, '#calendar-card-day-2026-06-17')!;
    const date = label.closest('td')!;
    expect(date.getAttribute('rowspan')).toBe('5');
    const entry = datedEntryOf(date.closest('.day-table'))!;
    expect(entry.closest('.date-column')).toBe(date);
    expect(entry.localName).toBe('button');
    expect(entry.getAttribute('aria-label')).toBe('2 overdue');
    expect(entry.getAttribute('aria-haspopup')).toBe('dialog');
    expect(text(entry.querySelector('.todo-entry-count'))).toBe('2');
    expect($$(card, '.todo-entry')).toEqual([entry]);
    // Each of today's events is described by the date alone: the id moves from the cell to a box
    // around the date, which the entry is not in. Other days keep it on their cell.
    expect(label.closest('.day-heading')).not.toBeNull();
    expect(date.hasAttribute('id')).toBe(false);
    expect(label.contains(entry)).toBe(false);
    const described = $$(card, '[aria-describedby~="calendar-card-day-2026-06-17"]');
    expect(described.length).toBeGreaterThan(0);
  });

  it('reverses only the time under latest_first, events still first on a tie', async () => {
    lists[CHORES] = [
      ...CHORE_ITEMS,
      pushed('tie', 'Bring the kit', { due: '2026-06-17T18:00:00Z' }),
    ];
    const card = await mount({ view: 'list', days_to_show: 7, event_order: 'latest_first' });
    expect(rowsOf(dayOf(card, '2026-06-17')!)).toEqual([
      'Football',
      '○ Take out the recycling',
      '○ Bring the kit',
      'Dentist',
      '○ Empty the dishwasher',
      '○ Call the dentist',
    ]);
  });

  it('draws every event and every to-do of a busy day, and no "+N more"', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'list', days_to_show: 3 });
    const rows = rowsOf(dayOf(card, '2026-06-18')!);
    // Thursday's eleven to-dos and its five events, none held back (backlog item 524).
    expect(rows.filter((row) => row.startsWith('○'))).toHaveLength(11);
    expect(rows.filter((row) => !row.startsWith('○'))).toEqual([
      'Review',
      'Lunch with David',
      'Swimming',
      'Piano',
      'Book club',
    ]);
    expect($(card, '.todo-cal-more')).toBeNull();
    expect($$(card, '.todo-cell').every((cell) => cell.querySelector('.todo-title'))).toBe(true);
  });

  it('draws the date cell a to-do’s first row holds as an event’s first row draws it', async () => {
    const withTodos = await mount({ view: 'list', days_to_show: 7 });
    // Thursday's first row is Pack the swim bag, a date-only to-do; today's carries the entry.
    expect(rowsOf(dayOf(withTodos, '2026-06-18')!)[0]).toBe('○ Pack the swim bag');
    const first = serializeNodes([$(withTodos, '#calendar-card-day-2026-06-18')!]);
    withTodos.remove();
    nothingOnDays();
    const plain = await mount({ view: 'list', days_to_show: 7 });
    const events = serializeNodes([$(plain, '#calendar-card-day-2026-06-18')!]);
    expect(declarations(first).replace(/rowspan="\d+"/, '')).toBe(
      declarations(events).replace(/rowspan="\d+"/, ''),
    );
  });

  it('keeps today with nothing but the entry, its date beside an empty row', async () => {
    lists = {
      [CHORES]: [pushed('c4', 'Water the plants', { due: '2026-06-16' })],
      [SHOPPING]: [],
    };
    // Monday the 22nd has no event and no to-do; List draws no empty day.
    vi.setSystemTime(new Date('2026-06-22T10:00:00Z'));
    const card = await mount({ view: 'list', days_to_show: 3, show_empty_days: false });
    const today = dayOf(card, '2026-06-22')!;
    expect(rowsOf(today)).toEqual(['○ ']);
    expect(today.querySelector('.todo-cell-none')?.childElementCount).toBe(0);
    expect(text(datedEntryOf(today)?.querySelector('.todo-entry-count'))).toBe('1');
  });

  it('adds a day only to-dos are on while folded, no farther than its events reach, counted among compact_days_to_show', async () => {
    const card = await mount({ view: 'list', days_to_show: 14, compact_days_to_show: 4 });
    // Tuesday the 23rd holds no event, only Chores' "Renew the car insurance": after Wednesday,
    // Thursday and Friday the fourth day holding a row, ahead of the 24th's Market, which it takes
    // the place of.
    expect(rowsOf(dayOf(card, '2026-06-23')!)).toEqual(['○ Renew the car insurance']);
    expect(dayOf(card, '2026-06-24')).toBeNull();
    (card as unknown as { isExpanded: boolean }).isExpanded = true;
    await play(card);
    expect(rowsOf(dayOf(card, '2026-06-23')!)).toEqual(['○ Renew the car insurance']);
    expect(rowsOf(dayOf(card, '2026-06-24')!)).toEqual(['Market']);
  });

  it('counts a day’s to-do rows with its events in compact_events_to_show, in the order drawn', async () => {
    const card = await mount({ view: 'list', days_to_show: 7, compact_events_to_show: 4 });
    expect(rowsOf(dayOf(card, '2026-06-17')!)).toEqual([
      '○ Call the dentist',
      '○ Empty the dishwasher',
      'Dentist',
      'Football',
    ]);
    // The entry on the date counts nothing; the budget ends today.
    expect(datedEntryOf(dayOf(card, '2026-06-17'))).not.toBeNull();
    expect(dayOf(card, '2026-06-18')).toBeNull();
    card.remove();
    // A started day is drawn whole under compact_events_complete_days.
    const whole = await mount({
      view: 'list',
      days_to_show: 7,
      compact_events_to_show: 4,
      compact_events_complete_days: true,
    });
    expect(rowsOf(dayOf(whole, '2026-06-17')!)).toHaveLength(5);
    expect(dayOf(whole, '2026-06-18')).toBeNull();
    // Unfolded, nothing is counted.
    (whole as unknown as { isExpanded: boolean }).isExpanded = true;
    await play(whole);
    expect(rowsOf(dayOf(whole, '2026-06-18')!)).toContain('○ Pack the swim bag');
    whole.remove();
    // A limit of 0 holds every row back until the card is unfolded, a to-do's too.
    const none = await mount({ view: 'list', days_to_show: 7, compact_events_to_show: 0 });
    expect($$(none, '.todo-cell, .todo-entry')).toEqual([]);
  });

  it('spends compact_events_to_show exactly on a busy day, past eight to-dos, and adds no "+N more"', async () => {
    lists[CHORES] = BUSY;
    // Today's five rows, then Thursday's first ten of its sixteen, in the order drawn: its
    // date-only to-dos come before its events, so all ten are to-dos, two past the cap of eight
    // to-dos a day that once stopped the count short of the budget.
    const card = await mount({ view: 'list', days_to_show: 3, compact_events_to_show: 15 });
    expect(rowsOf(dayOf(card, '2026-06-17')!)).toHaveLength(5);
    const thursday = rowsOf(dayOf(card, '2026-06-18')!);
    expect(thursday).toHaveLength(10);
    expect(thursday.every((row) => row.startsWith('○'))).toBe(true);
    expect($(card, '.todo-cal-more')).toBeNull();
    // Unfolded, the whole day.
    (card as unknown as { isExpanded: boolean }).isExpanded = true;
    await play(card);
    expect(rowsOf(dayOf(card, '2026-06-18')!)).toHaveLength(16);
  });

  it('cuts a later day holding events alone where an earlier day’s to-dos spent the budget', async () => {
    lists = { [CHORES]: [pushed('c1', 'Call the dentist', { due: '2026-06-17' })], [SHOPPING]: [] };
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const card = await mount({ view: 'list', days_to_show: 3, compact_events_to_show: 4 });
    // Today draws the to-do and both its events left; Thursday, no to-do on it, gets the one row
    // the budget leaves, and draws it as a day of events.
    expect(rowsOf(dayOf(card, '2026-06-17')!)).toEqual([
      '○ Call the dentist',
      'Dentist',
      'Football',
    ]);
    const thursday = dayOf(card, '2026-06-18')!;
    expect(rowsOf(thursday)).toEqual(['Review']);
    expect(thursday.querySelector('.todo-cell, [data-todo-day]')).toBeNull();
    expect(errors).not.toHaveBeenCalled();
  });

  it('skips events alone under skip_first_events, a day’s to-dos staying on it', async () => {
    const card = await mount({ view: 'list', days_to_show: 7, skip_first_events: 1 });
    // Dentist, today's first event List draws, is skipped; today's to-dos stay.
    expect(rowsOf(dayOf(card, '2026-06-17')!)).toEqual([
      '○ Call the dentist',
      '○ Empty the dishwasher',
      'Football',
      '○ Take out the recycling',
    ]);
  });

  it('draws the to-dos of a list without a lane across them all, over the lanes (backlog item 970)', async () => {
    const card = await mount({ view: 'list', days_to_show: 4, lanes: true }, 900);
    expect($$(card, '.lane-day').length).toBeGreaterThan(0);
    // Chores names no lane: one row over the lanes, whose events keep their cells under it.
    const wednesday = laneDay(card, '2026-06-17');
    expect($$(card, '.lane-cell[data-lane] .todo-cell')).toEqual([]);
    expect(rowsOf(wednesday.querySelector('.lane-shared')!)).toEqual([
      '○ Call the dentist',
      '○ Empty the dishwasher',
      '○ Take out the recycling',
    ]);
    expect(rowsOf(laneCell(card, '2026-06-17', BEN_LANE)!)).toEqual(['Football']);
    expect(
      [...wednesday.querySelectorAll<HTMLElement>('.lane-cell[data-lane]')].map((cell) =>
        cell.style.gridArea.split('/')[0].trim(),
      ),
    ).toEqual(['2', '2']);
    expect(
      datedEntryOf($(card, '#calendar-card-day-2026-06-17')!.closest('.lane-day')),
    ).not.toBeNull();
    // Nor does a day of its to-dos alone join the list: Tuesday the 23rd is past the page anyway,
    // and Saturday the 20th holds Camp, so ask the 16th, which only Water the plants is on.
    expect($(card, '#calendar-card-day-2026-06-16')).toBeNull();
  });

  /** A laned list day's lane cell, by its key, and the day's own row under the lanes. */
  const laneDay = (card: Card, key: string) =>
    $(card, `#calendar-card-day-${key}`)!.closest('.lane-day')!;
  const laneCell = (card: Card, key: string, lane: string) =>
    laneDay(card, key).querySelector(`.lane-cell[data-lane="${lane}"]`);
  const acrossOf = (card: Card, key: string) => laneDay(card, key).querySelector('.lane-across');

  it('draws a list’s to-dos in the lane it names, among the lane’s events by time', async () => {
    const card = await mount(
      {
        view: 'list',
        days_to_show: 4,
        lanes: true,
        todo_lists: [
          { entity: CHORES, lane: ANNA },
          { entity: SHOPPING, show_in_calendar: false },
        ],
      },
      900,
    );
    expect(rowsOf(laneCell(card, '2026-06-17', ANNA_LANE)!)).toEqual([
      // Standup is over by 10:00, and List draws no past event.
      '○ Call the dentist',
      '○ Empty the dishwasher',
      'Dentist',
      '○ Take out the recycling',
    ]);
    expect(rowsOf(laneCell(card, '2026-06-17', BEN_LANE)!)).toEqual(['Football']);
    // The overdue entry is on the date, so the day draws no row under the lanes.
    expect(acrossOf(card, '2026-06-17')).toBeNull();
    const entry = datedEntryOf(laneDay(card, '2026-06-17'))!;
    // Outside the box the day's events are described by, as in the plain list.
    expect($(card, '#calendar-card-day-2026-06-17')!.contains(entry)).toBe(false);
    expect(laneCell(card, '2026-06-17', ANNA_LANE)!.getAttribute('role')).toBe('group');
  });

  it('draws every to-do of a busy day in its lane, and only a list without one across them', async () => {
    lists = {
      [CHORES]: BUSY,
      [SHOPPING]: [pushed('s9', 'Buy milk', { due: '2026-06-18' })],
    };
    const card = await mount(
      {
        view: 'list',
        days_to_show: 4,
        lanes: true,
        todo_lists: [{ entity: CHORES, lane: BEN }, SHOPPING],
      },
      900,
    );
    const thursday = rowsOf(laneCell(card, '2026-06-18', BEN_LANE)!);
    expect(thursday.filter((row) => row.startsWith('○'))).toHaveLength(11);
    expect(thursday).toEqual(expect.arrayContaining(['Swimming', 'Piano']));
    expect(rowsOf(laneCell(card, '2026-06-18', ANNA_LANE)!)).toEqual([
      'Review',
      'Lunch with David',
      'Book club',
    ]);
    // Shopping, in no lane, runs across them.
    expect(rowsOf(acrossOf(card, '2026-06-18')!)).toEqual(['○ Buy milk']);
    expect($(card, '.todo-cal-more')).toBeNull();
  });

  it('takes a lane by its name, and draws a list whose lane names none across them all', async () => {
    const card = await mount(
      {
        view: 'list',
        days_to_show: 4,
        lanes: true,
        entities: [
          { entity: ANNA, lane: 'Family' },
          { entity: BEN, lane: 'Family' },
        ],
        todo_lists: [
          { entity: CHORES, lane: 'Family' },
          { entity: SHOPPING, lane: 'calendar.nobody', show_in_calendar: true },
        ],
      },
      900,
    );
    expect(rowsOf(laneCell(card, '2026-06-17', 'Family')!)).toContain('○ Call the dentist');
    // Shopping's lane names a calendar the card does not show, so no lane: its Saturday Bread runs
    // across them, and Saturday, which holds nothing else, is drawn for it.
    expect(rowsOf(acrossOf(card, '2026-06-20')!)).toEqual(['○ Bread']);
  });

  it('takes the lane of the calendar a list links, where it names none', async () => {
    const card = await mount(
      {
        view: 'list',
        days_to_show: 4,
        lanes: true,
        todo_lists: [{ entity: CHORES, link_calendar: BEN }],
      },
      900,
    );
    expect(rowsOf(laneCell(card, '2026-06-17', BEN_LANE)!)).toContain('○ Call the dentist');
    expect($$(card, `.lane-cell[data-lane="${ANNA_LANE}"] .todo-cell`)).toEqual([]);
  });

  it('gives a list a lane of its own by a name no calendar draws in (backlog item 494)', async () => {
    const card = await mount(
      {
        view: 'list',
        days_to_show: 4,
        lanes: true,
        entities: [ANNA, BEN],
        todo_lists: [
          { entity: CHORES, lane: 'Household', label: '🧹', color: '#8d6e63' },
          { entity: SHOPPING, lane: 'Household', show_in_calendar: true },
        ],
      },
      1200,
    );
    const heads = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.lane-header')];
    expect(heads.map((head) => head.dataset.lane)).toEqual([ANNA_LANE, BEN_LANE, 'Household']);
    // Headed by its name and the color of its first list. Each list is a profile of its own, so
    // the lane is shared and named alone, and each row keeps its own label (backlog item 821, A12).
    const own = heads[2];
    expect(text(own.querySelector('.lane-name'))).toBe('Household');
    expect(text(own.querySelector('.lane-label'))).toBe('');
    expect(own.style.getPropertyValue('--calendar-card-lane-accent')).toBe('#8d6e63');
    // Both lists' to-dos in it, the chores' keeping their 🧹, their profile's avatar now (backlog
    // item 845).
    expect(rowsOf(laneCell(card, '2026-06-17', 'Household')!)).toContain('○ 🧹Call the dentist');
    expect(
      text(laneCell(card, '2026-06-17', 'Household')!.querySelector('.ccp-avatar-emoji')),
    ).toBe('🧹');
    expect(rowsOf(laneCell(card, '2026-06-20', 'Household')!)).toEqual(['○ Bread']);
    expect(acrossOf(card, '2026-06-20')).toBeNull();
  });

  it('makes no lane of its own of a calendar’s lane hidden from this viewer', async () => {
    const card = await mount(
      {
        view: 'list',
        days_to_show: 4,
        lanes: true,
        entities: [
          { entity: ANNA, lane: 'Parents', visibility: [{ condition: 'user', users: ['u-ben'] }] },
          BEN,
        ],
        todo_lists: [{ entity: CHORES, lane: 'Parents' }],
      },
      1200,
    );
    const heads = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.lane-header')];
    expect(heads.map((head) => head.dataset.lane)).toEqual([BEN_LANE]);
    // Parents is not drawn, so Chores is in no lane drawn: on no day (backlog item 493), not in a
    // row under the lanes; the overdue count on today's date still counts it.
    expect(acrossOf(card, '2026-06-17')).toBeNull();
    expect($$(card, '.todo-cell')).toEqual([]);
    expect(datedEntryOf(laneDay(card, '2026-06-17'))).not.toBeNull();
    // The width is fitted for the lanes drawn, not for Parents read as the list's own.
    const fitted = (card as unknown as { _fitConfig: Types.Config })._fitConfig;
    expect(ViewConfig.laneFit(fitted, 'list')?.count).toBe(1);
  });

  it('takes the named lane of a calendar it names by its ID', async () => {
    const card = await mount(
      {
        view: 'list',
        days_to_show: 4,
        lanes: true,
        entities: [{ entity: ANNA, lane: 'Parents' }, BEN],
        todo_lists: [{ entity: CHORES, lane: ANNA }],
      },
      900,
    );
    expect(rowsOf(laneCell(card, '2026-06-17', 'Parents')!)).toContain('○ Call the dentist');
    expect(rowsOf(laneCell(card, '2026-06-17', BEN_LANE)!)).toEqual(['Football']);
  });
});

describe('a busy day in List and Columns (backlog item 524)', () => {
  /** A day like a family's busiest: an all-day event, four timed ones and nine to-dos. */
  const BUSY_DAY = [
    ...[
      'Sign the form',
      'Buy stamps',
      'Empty the dishwasher',
      'Charge the camera',
      'Wash the towels',
      'Fold the laundry',
    ].map((summary, at) => pushed(`d${at}`, summary, { due: '2026-06-18' })),
    pushed('t1', 'Collect the parcel', { due: '2026-06-18T12:30:00Z' }),
    pushed('t2', 'Water the plants', { due: '2026-06-18T17:00:00Z' }),
    pushed('t3', 'Put out the bin', { due: '2026-06-18T19:00:00Z' }),
  ];
  const EVENTS_THURSDAY = ['Review', 'Lunch with David', 'Swimming', 'Piano', 'Book club'];

  it.each([
    ['List', { view: 'list' }, 400],
    ['List without the day line', { view: 'list', day_line: false }, 400],
    [
      'List in lanes',
      { view: 'list', lanes: true, todo_lists: [{ entity: CHORES, lane: ANNA }] },
      900,
    ],
    ['Columns', COLUMNS, 900],
    ['Columns without the day line', { ...COLUMNS, day_line: false }, 900],
    [
      'Columns in lanes',
      { ...COLUMNS, lanes: true, todo_lists: [{ entity: CHORES, lane: ANNA }] },
      1200,
    ],
  ])(
    '%s draws every event and every to-do of the day, and no "+N more"',
    async (_name, config, width) => {
      lists = { [CHORES]: BUSY_DAY, [SHOPPING]: [] };
      const card = await mount({ days_to_show: 3, ...config }, width);
      const day = $(card, '#calendar-card-day-2026-06-18')!.closest(
        '.day-table, .day-column, .lane-day',
      )!;
      const rows = rowsOf(day);
      expect(rows.filter((row) => !row.startsWith('○')).sort()).toEqual(
        [...EVENTS_THURSDAY].sort(),
      );
      expect(
        rows
          .filter((row) => row.startsWith('○'))
          .map((row) => row.slice(2))
          .sort(),
      ).toEqual(BUSY_DAY.map((item) => item.summary).sort());
      expect($$(card, '.todo-cal-more, .todo-across')).toEqual([]);
    },
  );
});

describe('a timed to-do’s time on a List or Columns day', () => {
  /** A to-do's time line on the calendar's days, by its title. */
  const metaOf = (card: Card, title: string) =>
    detailsOf(card, title).querySelector<HTMLElement>('.todo-meta');

  beforeEach(() => {
    lists[CHORES] = [
      ...CHORE_ITEMS,
      // Its time passed today without putting it in Overdue.
      pushed('late', 'Feed the cat', { due: '2026-06-17T08:00:00Z' }),
    ];
  });

  it('follows the clock an event’s time is written by, after its clock icon', async () => {
    for (const view of ['list', 'column']) {
      const card = await mount({ ...COLUMNS, view, days_to_show: 2 }, 900);
      expect(text(metaOf(card, 'Take out the recycling'))).toBe('18:00');
      expect(
        metaOf(card, 'Take out the recycling')!.querySelector('ha-icon[icon="mdi:clock-outline"]'),
      ).not.toBeNull();
      expect(text(metaOf(card, 'Feed the cat'))).toBe('8:00 has passed');
      expect(
        metaOf(card, 'Feed the cat')!.querySelector('ha-icon[icon="mdi:clock-outline"]'),
      ).not.toBeNull();
      card.remove();
    }
    const padded = await mount({ view: 'list', days_to_show: 2, time_two_digit_hours: true });
    expect(text(metaOf(padded, 'Feed the cat'))).toBe('08:00 has passed');
    padded.remove();
    const twelve = await mount({ view: 'list', days_to_show: 2, time_24h: false });
    // Isolated, as an event row's reading alone is.
    expect(text(metaOf(twelve, 'Take out the recycling'))).toBe('\u20686:00 PM\u2069');
  });

  it('draws its time row as an event’s: the same elements and classes, its clock included', async () => {
    for (const [view, extra] of [
      ['list', {}],
      ['column', {}],
      ['list', { time_position: 'title' }],
    ] as const) {
      const card = await mount({ ...COLUMNS, view, days_to_show: 2, ...extra }, 900);
      const football = $$(card, '.event:not(.todo-cell)').find(
        (event) => text(event.querySelector('.event-title')) === 'Football',
      )!;
      // Its .time and what it holds, down to the time's text, as the event's (backlog item 520).
      expect(timeShape(metaOf(card, 'Take out the recycling'))).toEqual(timeShape(football));
      const late = metaOf(card, 'Feed the cat')!;
      expect(timeShape(late)).toEqual(timeShape(football));
      expect(late.querySelector('.todo-overdue-glyph')).toBeNull();
      card.remove();
    }
  });

  it('ends the title’s line without its clock under time_position: title', async () => {
    const card = await mount({ view: 'list', days_to_show: 2, time_position: 'title' });
    const cell = detailsOf(card, 'Take out the recycling').closest('.todo-cell')!;
    expect(cell.classList.contains('todo-time-beside')).toBe(true);
    expect(text(cell.querySelector('.todo-meta'))).toBe('18:00');
    expect(cell.querySelector('ha-icon')).toBeNull();
    // A to-do with no time has nothing to put there.
    expect(detailsOf(card, 'Call the dentist').querySelector('.todo-meta')).toBeNull();
  });

  it('hides a passed time with show_time: false, retaining the status in the description', async () => {
    const card = await mount({ view: 'list', days_to_show: 2, show_time: false });
    expect(metaOf(card, 'Take out the recycling')).toBeNull();
    expect(metaOf(card, 'Feed the cat')).toBeNull();
    const cell = detailsOf(card, 'Feed the cat').closest('.todo-cell')!;
    expect(cell.querySelector('[aria-label="Feed the cat, Overdue"]')).toBeNull();
    const passed = detailsOf(card, 'Feed the cat').getAttribute('aria-describedby')!;
    expect(text(card.shadowRoot!.getElementById(passed.split(' ')[1])!)).toContain(
      '8:00 has passed',
    );
    // Its description still says when it is due.
    const about = detailsOf(card, 'Take out the recycling').getAttribute('aria-describedby')!;
    expect(text(card.shadowRoot!.getElementById(about.split(' ')[1])!)).toContain('18:00');
  });

  it('draws an overdue to-do with no mark, its time as any to-do’s, wherever the time goes (A33)', async () => {
    /** The cell of the to-do titled so. */
    const cellOf = (card: Card, title: string) => detailsOf(card, title).closest('.todo-cell')!;
    /** What once marked an overdue to-do in a cell: its mark, and the layout it took alone. */
    const marks = (cell: Element) => [
      ...cell.querySelectorAll('svg.todo-overdue-glyph, svg.todo-line-bang, svg.todo-line-clock'),
      ...(cell.classList.contains('todo-mark-only') ? [cell] : []),
    ];
    // Due on Tuesday the 16th at 9:00, so overdue with a time to show.
    lists[CHORES] = [
      ...lists[CHORES],
      pushed('gate', 'Fix the gate latch', { due: '2026-06-16T09:00:00Z' }),
    ];
    // In lanes, Chores in Ben's.
    const lanes = { lanes: true, todo_lists: [{ entity: CHORES, link_calendar: BEN }] };
    for (const [view, extra] of [
      ['list', {}],
      ['column', {}],
      ['list', lanes],
      ['column', lanes],
      ['list', { time_position: 'title' }],
      ['list', { show_time: false }],
    ] as const) {
      // From Tuesday the 16th, which "Water the plants" was due on, with no time.
      const card = await mount(
        {
          ...COLUMNS,
          view,
          start_date: '2026-06-16',
          days_to_show: 3,
          show_past_events: true,
          ...extra,
        },
        900,
      );
      expect(drewColumns(card)).toBe(view === 'column');
      expect($$(card, '.lane-cell .todo-cell').length > 0).toBe(extra === lanes);
      const water = cellOf(card, 'Water the plants');
      const gate = cellOf(card, 'Fix the gate latch');
      // Overdue, which its title's ink and its name say (styles.ts, rowTemplate), and no mark.
      for (const cell of [water, gate]) {
        expect(cell.querySelector('.todo-row')!.classList.contains('todo-overdue')).toBe(true);
        expect(marks(cell)).toEqual([]);
      }
      expect(water.querySelector('.todo-meta')).toBeNull();
      // A time to show is written as any to-do's: after its clock under the title, alone beside it.
      const time = gate.querySelector('.todo-meta');
      if ('show_time' in extra) {
        expect(time).toBeNull();
      } else {
        expect(text(time)).toBe('9:00');
        expect(!!time!.querySelector('ha-icon[icon="mdi:clock-outline"]')).toBe(
          !('time_position' in extra),
        );
      }
      card.remove();
    }
  });
});

describe('the Day Panel’s and the Day List’s to-do rows', () => {
  const thursdayReview = timed(ANNA, 'Review', '2026-06-18', '09:00', '10:00');

  /**
   * The Day Panel opened from a month's first "+N more", or on Thursday through the card's own
   * opener from List and Columns, which draw no "+N more" (backlog item 524).
   */
  async function panelOf(card: Card): Promise<ShadowRoot> {
    const more = $(card, '.month-day-list-more, .month-more');
    if (more) {
      more.click();
    } else {
      const opener = card as unknown as { _openDayPanel(day: Date, anchor: HTMLElement): void };
      opener._openDayPanel(new Date(2026, 5, 18), $(card, 'ha-card')!);
    }
    await play(card);
    return document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!.shadowRoot!;
  }

  /** A row's cell by its to-do's title. */
  const cellOf = (root: ParentNode, title: string) =>
    [...root.querySelectorAll('td.todo-cell')].find(
      (cell) => text(cell.querySelector('.todo-title')) === title,
    )!;

  beforeEach(() => {
    // Thursday's panel; one of its to-dos has a time, after its last event.
    lists[CHORES] = [
      ...BUSY,
      pushed('t-at', 'Pick up the parcel', { due: '2026-06-18T21:30:00Z' }),
    ];
  });

  it('draws the Day Panel’s rows as List’s, the time beside the title as its events have it', async () => {
    const card = await mount({ view: 'list', days_to_show: 3 });
    const panel = await panelOf(card);
    // A List row: the cell List draws in its table, here the panel's (backlog item 519).
    const cell = cellOf(panel, 'Pick up the parcel');
    expect(cell.closest('table')!.classList.contains('month-day-table')).toBe(true);
    expect([...cell.classList]).toEqual(
      expect.arrayContaining(['todo-cell', 'todo-cell-todo', 'todo-time-beside']),
    );
    // The panel's events have their time beside the title, without a clock, and so does it.
    expect(timeShape(cell.querySelector('.todo-meta'))).toEqual(
      timeShape(panel.querySelector('td.event:not(.todo-cell) .title-aside')),
    );
    expect(text(cell.querySelector('.todo-meta'))).toBe('21:30');
    // The day's last to-do ends the line, as a List day's does.
    const todos = [...panel.querySelectorAll('td.todo-cell-todo')];
    expect(todos.filter((each) => each.classList.contains('todo-item-last'))).toEqual([
      todos[todos.length - 1],
    ]);
  });

  it('draws an overdue to-do with no mark in the Day Panel and the Day List, nor a passed one (A33)', async () => {
    /** What once marked an overdue to-do in a row: its mark, and the layout it took alone. */
    const marks = (cell: Element) => [
      ...cell.querySelectorAll('svg.todo-overdue-glyph, svg.todo-line-bang, svg.todo-line-clock'),
      ...(cell.classList.contains('todo-mark-only') ? [cell] : []),
    ];
    lists[CHORES] = [...BUSY, pushed('late', 'Feed the cat', { due: '2026-06-17T08:00:00Z' })];
    // The panel of Tuesday the 16th, which "Water the plants" was due on, with no time.
    const wide = await mount({ view: 'month' }, 1200);
    const tuesday = (await openPanelOn(wide, '2026-06-16')).shadowRoot!;
    const water = cellOf(tuesday, 'Water the plants');
    expect(water.querySelector('.todo-row')!.classList.contains('todo-overdue')).toBe(true);
    expect(marks(water)).toEqual([]);
    expect(water.querySelector('.todo-meta')).toBeNull();
    wide.remove();
    document.body.replaceChildren();
    // The Day List of Tuesday the 16th, picked under a narrow month, and the copy it fits from.
    const past = await mount({ view: 'month', start_date: '2026-06-16' }, 375);
    for (const list of ['.month-day-list', '.month-day-list-probe']) {
      const row = cellOf($(past, list)!, 'Water the plants');
      expect(row.querySelector('.todo-row')!.classList.contains('todo-overdue')).toBe(true);
      expect(marks(row)).toEqual([]);
      expect(row.querySelector('.todo-meta')).toBeNull();
    }
    past.remove();
    document.body.replaceChildren();
    // Today's Day List and the staged copy it fits from: the passed time stays beside the title.
    for (const [config, meta] of [
      [{}, '8:00 has passed'],
      [{ show_time: false }, ''],
    ] as const) {
      const narrow = await mount({ view: 'month', ...config }, 375);
      for (const list of ['.month-day-list', '.month-day-list-probe']) {
        const root = $(narrow, list)!;
        const feed = cellOf(root, 'Feed the cat');
        expect(feed.classList.contains('todo-time-beside')).toBe(true);
        expect(text(feed.querySelector('.todo-meta'))).toBe(meta);
        expect(marks(feed)).toEqual([]);
      }
      narrow.remove();
      document.body.replaceChildren();
    }
  });

  it.each([
    ['List', { view: 'list' }, true],
    ['Columns', { view: 'column' }, true],
    ['Grid', { view: 'grid' }, true],
    // Columns' own block is not read: the rows are Month's, which List's line decides.
    ['Columns with its own line off', { view: 'column', column: { day_line: false } }, true],
    ['Columns with List’s line off', { view: 'column', list: { day_line: false } }, false],
    ['List with the card’s line off', { view: 'list', day_line: false }, false],
  ] as const)(
    'draws the Day Panel’s line as List resolves it, from %s (553)',
    async (_, config, lined) => {
      // Keep a timed event beside the to-do without fitting a full set of Grid blocks.
      calendarEvents = [thursdayReview];
      lists[CHORES] = [pushed('c5', 'Pack the swim bag', { due: '2026-06-18' })];
      const card = await mount({ days_to_show: 3, todos: { sidebar: 'closed' }, ...config }, 800);
      expect(card.effectiveView).toBe(config.view);
      const rows = (await panelOf(card)).querySelector('.day-panel-rows')!;
      expect(cellOf(rows, 'Pack the swim bag')).toBeDefined();
      expect(text(rows.querySelector('td.event:not(.todo-cell) .event-title'))).toBe('Review');
      expect([...rows.classList]).toEqual(
        lined
          ? ['day-panel-rows', 'day-axis', 'day-line', 'day-stems']
          : ['day-panel-rows', 'day-axis'],
      );
    },
  );

  it.each([
    ['card tint', { event_background_opacity: 20 }, true, true],
    // The rows are Month's, so their tint is Month's: month: and the top level, never list:.
    ['Month tint', { month: { event_background_opacity: 20 } }, true, true],
    ['List tint', { list: { event_background_opacity: 20 } }, true, false],
    ['no tint', {}, true, false],
    ['no line', { day_line: false, event_background_opacity: 20 }, false, null],
  ] as const)(
    'draws the Day Panel’s stems and event tint with %s (539, 553)',
    async (_, config, lined, tinted) => {
      calendarEvents = [thursdayReview, timed(BEN, 'Swimming', '2026-06-18', '16:00', '17:00')];
      lists[CHORES] = [pushed('c5', 'Pack the swim bag', { due: '2026-06-18' })];
      // Literal colors give happy-dom rgba() values it keeps, unlike a theme color-mix().
      const entities = [
        { entity: ANNA, accent_color: '#3f51b5' },
        { entity: BEN, accent_color: '#e91e63' },
      ];
      const card = await mount({ view: 'list', days_to_show: 3, entities, ...config });
      const rows = (await panelOf(card)).querySelector<HTMLElement>('.day-panel-rows')!;
      const events = [...rows.querySelectorAll<HTMLElement>('td.event:not(.todo-cell)')];
      expect(events.map((event) => text(event.querySelector('.event-title')))).toEqual([
        'Review',
        'Swimming',
      ]);
      if (tinted !== null) {
        expect(events.map((event) => event.style.backgroundColor !== '')).toEqual([tinted, tinted]);
      }
      expect([...rows.classList]).toEqual([
        'day-panel-rows',
        'day-axis',
        ...(lined ? ['day-line', 'day-stems'] : []),
        ...(lined && tinted ? ['events-tinted'] : []),
      ]);
    },
  );

  it('draws the Day List’s line as the Day Panel’s, its staged copy too, and none in Month’s weeks (553)', async () => {
    /** What stands on the to-do axis in a narrow month, and its classes. */
    const linedOf = async (config: Record<string, unknown>) => {
      const card = await mount({ view: 'month', ...config }, 375);
      // The Day List's rows are List's rows too.
      const cell = cellOf($(card, '.month-day-list')!, 'Take out the recycling');
      expect(cell.classList.contains('todo-time-beside')).toBe(true);
      // Month's own weeks never draw the line.
      expect($$(card, '.day-line').every((each) => each.classList.contains('day-axis'))).toBe(true);
      const lined = $$(card, '.day-axis').map((each) => [...each.classList]);
      card.remove();
      document.body.replaceChildren();
      return lined;
    };
    const drawn = [
      ['month-day-list', 'day-axis', 'day-line', 'day-stems'],
      ['month-day-list-probe', 'day-axis', 'day-line', 'day-stems'],
    ];
    expect(await linedOf({})).toEqual(drawn);
    expect(await linedOf({ day_line: true })).toEqual(drawn);
    expect(await linedOf({ event_background_opacity: 20 })).toEqual(
      drawn.map((classes) => [...classes, 'events-tinted']),
    );
    // Without the line, the axis stays.
    const bare = [
      ['month-day-list', 'day-axis'],
      ['month-day-list-probe', 'day-axis'],
    ];
    expect(await linedOf({ day_line: false })).toEqual(bare);
    expect(await linedOf({ list: { day_line: false } })).toEqual(bare);
  });

  it('draws the day line through the Day Panel from Month, as List resolves day_line', async () => {
    /** Whether the panel a wide month's first "+N more" opens draws the line. */
    const drawn = async (config: Record<string, unknown>) => {
      const card = await mount({ view: 'month', ...config }, 1200);
      const panel = await panelOf(card);
      expect(panel.querySelector('td.todo-cell')).not.toBeNull();
      // Month's own weeks never draw it.
      expect(card.shadowRoot!.querySelector('.day-line')).toBeNull();
      const line = panel.querySelector('.day-panel-rows.day-line') !== null;
      card.remove();
      document.body.replaceChildren();
      return line;
    };
    // On under auto while a list shows on calendar days, as in List.
    expect(await drawn({})).toBe(true);
    // Off where the card turns it off: at the top level, or in list:, which List reads first.
    expect(await drawn({ day_line: false })).toBe(false);
    expect(await drawn({ list: { day_line: false } })).toBe(false);
    expect(await drawn({ day_line: false, list: { day_line: true } })).toBe(true);
    // month: is not read, as Month draws no line of its own.
    expect(await drawn({ month: { day_line: false } })).toBe(true);
  });
});

describe('a calendar to-do that leaves', () => {
  const without = (...uids: string[]) =>
    CHORE_ITEMS.filter((item) => !uids.includes((item as { uid: string }).uid));
  const focused = (card: Card) => card.shadowRoot!.activeElement as HTMLElement | null;

  it('hands focus to the next to-do on its day, else the one before it', async () => {
    const card = await mount({ view: 'list', days_to_show: 7 });
    detailsOf(card, 'Empty the dishwasher').focus();
    await push(card, CHORES, without('c3'));
    expect(text(focused(card)?.querySelector('.todo-title'))).toBe('Take out the recycling');
    await push(card, CHORES, without('c3', 'c2'));
    expect(text(focused(card)?.querySelector('.todo-title'))).toBe('Call the dentist');
  });

  it('hands focus to the next day drawn, which latest_first draws earlier', async () => {
    // Where a date is a button, the next case's, focus stays on the day.
    const card = await mount({ view: 'list', days_to_show: 7, day_tap_action: { action: 'none' } });
    detailsOf(card, 'Pack the swim bag').focus();
    await push(card, CHORES, without('c5'));
    expect(text(focused(card)?.querySelector('.todo-title'))).toBe('Renew the car insurance');
    card.remove();
    const latest = await mount({
      view: 'list',
      days_to_show: 7,
      event_order: 'latest_first',
      day_tap_action: { action: 'none' },
    });
    detailsOf(latest, 'Pack the swim bag').focus();
    await push(latest, CHORES, without('c5'));
    // Today's first control, its overdue entry.
    expect(focused(latest)?.dataset.todoFocus).toBe('entry');
  });

  it('hands focus to the card where no calendar to-do, nor its day, is left', async () => {
    // Tuesday the 23rd holds this to-do alone, so it goes with it.
    lists = { [CHORES]: [CHORE_ITEMS[6]], [SHOPPING]: [] };
    const card = await mount({ view: 'list', days_to_show: 7 });
    detailsOf(card, 'Renew the car insurance').focus();
    await push(card, CHORES, []);
    expect(dayOf(card, '2026-06-23')).toBeNull();
    // The card's terminal target: with no toolbar, the title row's To-dos button
    // (`Session.focusTarget`).
    expect(focused(card)?.closest('.todo-title-end')).not.toBeNull();
  });

  it('hands a focused checkbox’s focus to the next to-do’s details, never to the page', async () => {
    const card = await mount({ view: 'list', days_to_show: 7 });
    detailsOf(card, 'Empty the dishwasher')
      .closest('.todo-cell')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .focus();
    await push(card, CHORES, without('c3'));
    expect(text(focused(card)?.querySelector('.todo-title'))).toBe('Take out the recycling');
  });

  it('hands focus to the nearest to-do still drawn when the ones beside it leave too', async () => {
    const card = await mount({ view: 'list', days_to_show: 7 });
    // Today's three: Call the dentist, Empty the dishwasher, Take out the recycling.
    detailsOf(card, 'Take out the recycling')
      .closest('.todo-cell')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .focus();
    await push(card, CHORES, without('c2', 'c3'));
    expect(text(focused(card)?.querySelector('.todo-title'))).toBe('Call the dentist');
  });

  it('hands focus to the day’s date where its day keeps no to-do', async () => {
    const card = await mount({
      view: 'list',
      days_to_show: 7,
      day_tap_action: { action: 'add-event' },
    });
    detailsOf(card, 'Pack the swim bag').focus();
    // Thursday's date cell, its add button in it, is drawn anew in its first event's row.
    await push(card, CHORES, without('c5'));
    const add = focused(card)!;
    expect(add.classList.contains('day-opens-apart')).toBe(true);
    expect(
      add.closest('.day-table')!.querySelector('#calendar-card-day-2026-06-18'),
    ).not.toBeNull();
  });

  it('hands focus to the day itself where no to-do is left: its date, column header or cell', async () => {
    // On a card whose dates are no buttons, which would take it.
    lists = { [CHORES]: [CHORE_ITEMS[4]], [SHOPPING]: [] };
    const list = await mount({ view: 'list', days_to_show: 7, day_tap_action: { action: 'none' } });
    detailsOf(list, 'Pack the swim bag').focus();
    await push(list, CHORES, []);
    expect(focused(list)?.classList.contains('date-column')).toBe(true);
    expect(focused(list)?.textContent).toContain('18');
    list.remove();

    lists = { [CHORES]: [CHORE_ITEMS[4]], [SHOPPING]: [] };
    const columns = await mount(
      { ...COLUMNS, days_to_show: 4, day_tap_action: { action: 'none' } },
      900,
    );
    detailsOf(columns, 'Pack the swim bag').focus();
    await push(columns, CHORES, []);
    expect(focused(columns)?.classList.contains('column-day-header')).toBe(true);
    expect(focused(columns)?.textContent).toContain('18');
    columns.remove();

    lists = { [CHORES]: [CHORE_ITEMS[6]], [SHOPPING]: [] };
    const month = await mount({ view: 'month' }, 1200);
    $(month, '.todo-line[data-key]')!.focus();
    await push(month, CHORES, []);
    expect(focused(month)?.getAttribute('aria-label')).toMatch(/^Tuesday, June 23/);
  });

  describe('from a narrow month’s Day List (backlog item 565)', () => {
    /** The Day List's details button of the to-do titled so. */
    const listed = (card: Card, title: string) =>
      $$(card, '.month-day-list-rows .todo-body').find(
        (body) => text(body.querySelector('.todo-title')) === title,
      );
    const focusedTitle = (card: Card) => text(focused(card)?.querySelector('.todo-title'));
    const changed = (uid: string, change: Record<string, unknown>) =>
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === uid ? { ...item, ...change } : item,
      );
    /** A narrow month's cell for a day. */
    const cellOf = (card: Card, day: string) =>
      $$(card, '.month-day').find((each) => each.getAttribute('aria-label')?.startsWith(day))!;

    it('hands focus to the next to-do on its day, else the one before it, as one is deleted', async () => {
      const card = await mount({ view: 'month' }, 375);
      listed(card, 'Empty the dishwasher')!.focus();
      await push(card, CHORES, without('c3'));
      expect(focusedTitle(card)).toBe('Take out the recycling');
      await push(card, CHORES, without('c3', 'c2'));
      expect(focusedTitle(card)).toBe('Call the dentist');
    });

    it('hands focus to the next to-do as one moves to another day or to another list', async () => {
      const card = await mount({ view: 'month' }, 375);
      listed(card, 'Call the dentist')!.focus();
      await push(card, CHORES, changed('c1', { due: '2026-06-19' }));
      expect(focusedTitle(card)).toBe('Empty the dishwasher');
      // To Shopping, which does not show on calendar days: gone from Chores.
      subscribers.get(SHOPPING)!({ items: [...SHOPPING_ITEMS, pushed('s3', 'Dishwasher tabs')] });
      await push(
        card,
        CHORES,
        changed('c1', { due: '2026-06-19' }).filter(
          (item) => (item as { uid: string }).uid !== 'c3',
        ),
      );
      expect(focusedTitle(card)).toBe('Take out the recycling');
    });

    it('hands a checkbox’s focus to the next to-do’s details as a keyboard check-off hides its row', async () => {
      const card = await mount({ view: 'month', todos: { show_completed: false } }, 375);
      const ring = listed(card, 'Call the dentist')!
        .closest('.todo-cell')!
        .querySelector<HTMLInputElement>('input.todo-ring')!;
      ring.focus();
      ring.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true }));
      ring.click();
      await play(card, 100);
      // Keyboard focus holds the cancel window open, the row checked on its day.
      vi.advanceTimersByTime(TODO_GRACE_MS + 100);
      await play(card, 100);
      expect(ring.checked).toBe(true);
      expect(focused(card)).toBe(ring);
      // At its longest the window ends with focus still there, and the row goes with it.
      vi.advanceTimersByTime(TODO_GRACE_MAX_MS);
      await play(card, 100);
      expect(ring.isConnected).toBe(false);
      expect(focusedTitle(card)).toBe('Take out the recycling');
    });

    it('hands focus to the to-do that takes the place of one that left from behind "+N more"', async () => {
      unlayOut();
      // Room for five of today's six rows and "+1 more": its three events, then two to-dos.
      unlayOut = layOutMonthList({ room: 260 });
      const card = await mount({ view: 'month' }, 375);
      expect(listed(card, 'Take out the recycling')).toBeUndefined();
      expect(text($(card, '.month-day-list-rows .month-day-list-more'))).toBe('+1 more');
      listed(card, 'Empty the dishwasher')!.focus();
      await push(card, CHORES, without('c3'));
      expect(listed(card, 'Take out the recycling')).toBeDefined();
      expect(focusedTitle(card)).toBe('Take out the recycling');
    });

    it('hands focus to the day’s add heading, else its cell, where its day keeps no to-do', async () => {
      // Tuesday the 23rd holds this one to-do, and nothing is overdue.
      lists = { [CHORES]: [CHORE_ITEMS[6]], [SHOPPING]: [] };
      const adds = await mount({ view: 'month', day_tap_action: { action: 'add-event' } }, 375);
      cellOf(adds, 'Tuesday, June 23').click();
      await play(adds);
      listed(adds, 'Renew the car insurance')!.focus();
      await push(adds, CHORES, []);
      expect(focused(adds)?.matches('.month-day-list-header > .day-opens-apart')).toBe(true);
      adds.remove();

      lists = { [CHORES]: [CHORE_ITEMS[6]], [SHOPPING]: [] };
      const card = await mount({ view: 'month', day_tap_action: { action: 'none' } }, 375);
      cellOf(card, 'Tuesday, June 23').click();
      await play(card);
      listed(card, 'Renew the car insurance')!.focus();
      await push(card, CHORES, []);
      expect(focused(card)).toBe(cellOf(card, 'Tuesday, June 23'));
    });

    it('leaves focus on another day’s cell its press selects, focused or not', async () => {
      const card = await mount({ view: 'month' }, 375);
      // A press that focuses the cell, as a mouse does in Chromium.
      listed(card, 'Empty the dishwasher')!.focus();
      cellOf(card, 'Thursday, June 18').focus();
      cellOf(card, 'Thursday, June 18').click();
      await play(card);
      expect(listed(card, 'Pack the swim bag')).toBeDefined();
      expect(focused(card)).toBe(cellOf(card, 'Thursday, June 18'));
      // One that leaves focus on the row it takes away, as a tap can: the day selected, never its
      // first to-do.
      cellOf(card, 'Wednesday, June 17').click();
      await play(card);
      listed(card, 'Empty the dishwasher')!.focus();
      cellOf(card, 'Thursday, June 18').click();
      await play(card);
      expect(listed(card, 'Pack the swim bag')).toBeDefined();
      expect(focused(card)).toBe(cellOf(card, 'Thursday, June 18'));
    });
  });

  it('hands focus in the Day Panel to the next row’s details, then to its Close', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'month' }, 1200);
    const panel = await openPanelOn(card, '2026-06-18');
    const inPanel = () => panel.shadowRoot!.activeElement as HTMLElement | null;
    const details = (title: string) =>
      [...panel.shadowRoot!.querySelectorAll<HTMLElement>('.todo-body')].find(
        (body) => text(body.querySelector('.todo-title')) === title,
      )!;
    details('Pack the swim bag').focus();
    await push(
      card,
      CHORES,
      BUSY.filter((item) => (item as { uid: string }).uid !== 'c5'),
    );
    expect(text(inPanel()?.querySelector('.todo-title'))).toBe('Errand 1');
  });

  it.each(['Close', 'Back'])(
    'puts %s first after the autofocus heading in to-do Details',
    async (label) => {
      lists[CHORES] = BUSY;
      const stacked = label === 'Back';
      const card = await mount({ view: stacked ? 'month' : 'list' }, 1200);
      const scope = stacked
        ? (await openPanelOn(card, '2026-06-18')).shadowRoot!
        : card.shadowRoot!;
      const opener = [...scope.querySelectorAll<HTMLElement>('.todo-body, .todo-line')].find(
        (row) => text(row.querySelector('.todo-title')) === 'Pack the swim bag',
      )!;
      opener.click();
      await play(card);
      const root = document.body.querySelector<HTMLElement>(EVENT_POPOVER_TAG)!.shadowRoot!;
      const heading = root.querySelector('h2[autofocus]')!;
      const exit = root.querySelector<HTMLButtonElement>('.details-exit')!;
      const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
      expect(root.activeElement).toBe(heading);
      expect(exit.getAttribute('aria-label')).toBe(label);
      expect(heading.nextElementSibling).toBe(exit);
      expect(exit.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    },
  );

  it('hands focus in the Day Panel down its rows as details close whose row left meanwhile (backlog item 643)', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'month' }, 1200);
    const panel = await openPanelOn(card, '2026-06-18');
    const details = (title: string) =>
      [...panel.shadowRoot!.querySelectorAll<HTMLElement>('.todo-body')].find(
        (body) => text(body.querySelector('.todo-title')) === title,
      )!;
    const swim = details('Pack the swim bag');
    swim.focus();
    swim.click();
    await play(card);
    const shell = document.body.querySelector<HTMLElement>(EVENT_POPOVER_TAG)!;
    expect(shell.shadowRoot!.querySelector('dialog')?.open).toBe(true);
    const back = shell.shadowRoot!.querySelector<HTMLButtonElement>('.details-exit')!;
    expect(back.textContent?.trim()).toBe('Back');
    expect(back.getAttribute('aria-label')).toBe('Back');
    await push(
      card,
      CHORES,
      BUSY.filter((item) => (item as { uid: string }).uid !== 'c5'),
    );
    back.click();
    await play(card, 500);
    expect(panel.shadowRoot!.querySelector('dialog')?.open).toBe(true);
    const active = panel.shadowRoot!.activeElement as HTMLElement | null;
    expect(text(active?.querySelector('.todo-title'))).toBe('Errand 1');
  });

  it('hands focus in the Day Panel to the nearest row still drawn', async () => {
    lists = {
      [CHORES]: [CHORE_ITEMS[0], CHORE_ITEMS[2], CHORE_ITEMS[1]],
      [SHOPPING]: [],
    };
    const card = await mount({ view: 'month' }, 1200);
    const today = $$(card, '.month-day').find((each) => each.classList.contains('today'))!;
    today.focus();
    pressSpace(today);
    await play(card);
    const panel = document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!;
    const details = (title: string) =>
      [...panel.shadowRoot!.querySelectorAll<HTMLElement>('.todo-body')].find(
        (body) => text(body.querySelector('.todo-title')) === title,
      );
    details('Take out the recycling')!.focus();
    await push(card, CHORES, [CHORE_ITEMS[0]]);
    expect(panel.shadowRoot!.activeElement).toBe(details('Call the dentist'));
  });

  it('hands focus in the Day Panel to its Close where its day’s last to-do leaves', async () => {
    // Today's one to-do, nothing overdue; the panel opened from today's cell, which stays.
    lists = { [CHORES]: [CHORE_ITEMS[0]], [SHOPPING]: [] };
    const card = await mount({ view: 'month' }, 1200);
    const today = $$(card, '.month-day').find((each) => each.classList.contains('today'))!;
    today.focus();
    pressSpace(today);
    await play(card);
    const panel = document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!;
    panel.shadowRoot!.querySelector<HTMLInputElement>('.day-panel-rows input.todo-ring')!.focus();
    await push(card, CHORES, []);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    expect(
      (panel.shadowRoot!.activeElement as HTMLElement | null)?.classList.contains(
        'day-panel-close',
      ),
    ).toBe(true);
  });

  it('closes as its anchor goes, in the same update, and keeps focus in the card', async () => {
    lists[CHORES] = BUSY_TUESDAY;
    const card = await mount({ view: 'month' }, 1200);
    todoMoreOf(card, '2026-06-23')!.click();
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    // Tuesday down to its one to-do: its "+N more" of to-dos, the panel's anchor, goes.
    await push(card, CHORES, CHORE_ITEMS);
    expect(todoMoreOf(card, '2026-06-23')).toBeNull();
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
    // Its day where the card names it by id, as List and Columns do; a wide month whose events
    // are not tap targets names none, so the card's terminal target, never the page (spec §4.7).
    expect(card.shadowRoot!.activeElement?.closest('.view-switcher')).not.toBeNull();
  });

  it('keeps focus in the card once a to-do’s details above it have played their way out', async () => {
    lists[CHORES] = BUSY_TUESDAY;
    const card = await mount({ view: 'month' }, 1200);
    todoMoreOf(card, '2026-06-23')!.click();
    await play(card);
    const panel = document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!;
    [...panel.shadowRoot!.querySelectorAll<HTMLElement>('.todo-body')]
      .find((body) => text(body.querySelector('.todo-title')) === 'Errand 5')!
      .click();
    await play(card);
    const details = document.body.querySelector(EVENT_POPOVER_TAG) as HTMLElement & {
      _leave(): unknown[];
    };
    expect(details.shadowRoot!.querySelector('dialog')?.open).toBe(true);
    let played: () => void = () => {};
    // A way out that takes until it is played, as the browser's animation does.
    details._leave = () => [
      { finished: new Promise<void>((resolve) => (played = resolve)), cancel: () => {} },
    ];
    await push(card, CHORES, CHORE_ITEMS);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
    played();
    await play(card);
    expect(details.shadowRoot!.querySelector('dialog')?.open).toBe(false);
    // Its day where the card names it by id, as List and Columns do; a wide month whose events
    // are not tap targets names none, so the card's terminal target, never the page (spec §4.7).
    expect(card.shadowRoot!.activeElement?.closest('.view-switcher')).not.toBeNull();
  });

  it('is not sent while the keyboard stays on its checkbox, with no sidebar or To-dos view', async () => {
    const card = await mount({ view: 'list', days_to_show: 7 });
    expect($(card, '.todo-sb, .todo-view')).toBeNull();
    const calls = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
    const sent = () =>
      calls.mock.calls.filter(
        ([message]) => (message as { service?: string }).service === 'update_item',
      );
    const ring = detailsOf(card, 'Call the dentist')
      .closest('.todo-cell')!
      .querySelector<HTMLInputElement>('input.todo-ring')!;
    ring.focus();
    ring.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true }));
    ring.click();
    await play(card, 100);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toHaveLength(0);
    ring.blur();
    await play(card, 100);
    expect(sent()).toHaveLength(1);
  });

  it('stays checked on its day through its cancel window where completed ones do not show', async () => {
    const card = await mount({ view: 'list', days_to_show: 7, todos: { show_completed: false } });
    expect(detailsOf(card, 'Empty the dishwasher')).toBeUndefined();
    const ring = () =>
      detailsOf(card, 'Call the dentist')
        ?.closest('.todo-cell')
        ?.querySelector<HTMLInputElement>('input.todo-ring');
    ring()!.click();
    await play(card, 100);
    expect(ring()?.checked).toBe(true);
    vi.advanceTimersByTime(TODO_GRACE_MS + 100);
    await push(
      card,
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'c1' ? { ...item, status: 'completed' } : item,
      ),
    );
    expect(ring()).toBeUndefined();
  });
});

/** Columns with the sidebar closed, which at 900 px leaves the columns the whole card. */
const COLUMNS = { view: 'column', todos: { sidebar: 'closed' } };

/** Whether a card drew Columns, so a test of them cannot pass on List. */
const drewColumns = (card: Card) => $$(card, '.day-column').length > 0;

describe('Columns', () => {
  it('draws a row too narrow for its check in its list’s ring color, not the theme’s primary', async () => {
    // Backlog item 513: a Columns row under 140px draws its ring before its title, by its body's
    // ::before, which reads the ring color from the body's ancestors. Only the check's ring carried
    // it, so that ring drew in the primary color whatever the list's. The row carries it now, and
    // its rings take it from there: a list's own color, mixed apart where a ring needs 3:1.
    const card = await mount(
      { ...COLUMNS, days_to_show: 4, todo_lists: [{ entity: CHORES, color: '#ff9800' }, LISTS[1]] },
      900,
    );
    expect(drewColumns(card)).toBe(true);
    const bodies = $$(card, '.day-column .todo-cell .todo-body');
    expect(bodies.length).toBeGreaterThan(2);
    const rings = bodies.map((body) =>
      body
        .closest<HTMLElement>('[style*="--calendar-card-todo-ring"]')
        ?.style.getPropertyValue('--calendar-card-todo-ring'),
    );
    expect(new Set(rings)).toEqual(
      new Set(['color-mix(in srgb, #ff9800 58%, var(--primary-text-color))']),
    );
    // The check's ring inherits it from the row, and sets none of its own.
    for (const ring of $$(card, '.day-column .todo-cell .todo-ring')) {
      expect(ring.style.getPropertyValue('--calendar-card-todo-ring')).toBe('');
      expect(ring.closest('.todo-row')!.getAttribute('style')).toContain('#ff9800 58%');
    }
  });

  it('puts the entry beside today’s date in its header and merges the rest by time', async () => {
    const card = await mount({ ...COLUMNS, days_to_show: 4 }, 900);
    expect(drewColumns(card)).toBe(true);
    const today = dayOf(card, '2026-06-17')!;
    // After the date's heading, never inside it: the header in it is the day's button.
    const entry = datedEntryOf(today)!;
    expect(entry.previousElementSibling?.classList.contains('column-day-heading')).toBe(true);
    expect(entry.closest('.column-day-heading, .column-day-header')).toBeNull();
    expect(rowsOf(today)).toEqual([
      '○ Call the dentist',
      '○ Empty the dishwasher',
      'Dentist',
      'Football',
      '○ Take out the recycling',
    ]);
    expect($$(card, '.todo-entry')).toHaveLength(1);
  });

  it('draws a day’s to-dos in its column beside the sidebar where both fit', async () => {
    const card = await mount({ view: 'column', days_to_show: 4 }, 1200);
    expect($(card, '.todo-sb')).not.toBeNull();
    expect($$(card, '.day-column')).toHaveLength(4);
    expect(rowsOf(dayOf(card, '2026-06-17')!)).toEqual([
      '○ Call the dentist',
      '○ Empty the dishwasher',
      'Dentist',
      'Football',
      '○ Take out the recycling',
    ]);
  });

  it('draws every to-do of a busy day in its lane, and a list without one over the lanes', async () => {
    // A list in no lane has a row over them, which every day keeps.
    const plain = await mount({ ...COLUMNS, days_to_show: 3, lanes: true }, 1200);
    expect($(plain, '.column-grid')!.style.gridTemplateRows).toBe('auto auto repeat(3, auto)');
    expect($$(plain, '.lane-cell[data-lane] .todo-cell')).toEqual([]);
    expect(
      $$(plain, '.day-column').map((day) =>
        rowsOf(day.querySelector('.lane-shared') ?? day.ownerDocument.createElement('div')),
      ),
    ).toEqual([
      ['○ Call the dentist', '○ Empty the dishwasher', '○ Take out the recycling'],
      ['○ Pack the swim bag'],
      [],
    ]);
    // The lanes' names move down with their cells.
    expect($$(plain, '.lane-header').map((head) => head.style.gridRow)).toEqual(['4', '5']);
    expect(datedEntryOf(dayOf(plain, '2026-06-17'))).not.toBeNull();
    plain.remove();
    lists[CHORES] = BUSY;
    const card = await mount(
      {
        ...COLUMNS,
        days_to_show: 3,
        lanes: true,
        todo_lists: [{ entity: CHORES, lane: BEN }, LISTS[1]],
      },
      1200,
    );
    expect(drewColumns(card)).toBe(true);
    // Thursday's eleven to-dos among Ben's events, Anna's untouched, and none held back (backlog
    // item 524).
    const thursday = $$(card, `.lane-cell[data-lane="${BEN_LANE}"]`)[1];
    expect(rowsOf(thursday).filter((row) => row.startsWith('○'))).toHaveLength(11);
    expect(rowsOf(thursday).filter((row) => !row.startsWith('○'))).toEqual(['Swimming', 'Piano']);
    expect(rowsOf($$(card, `.lane-cell[data-lane="${ANNA_LANE}"]`)[1])).toEqual([
      'Review',
      'Lunch with David',
      'Book club',
    ]);
    const grid = $(card, '.column-grid')!;
    expect(grid.style.gridTemplateRows).toBe('auto auto repeat(2, auto)');
    expect($$(card, '.day-column').every((column) => /span 3/.test(column.style.gridRow))).toBe(
      true,
    );
    expect($$(card, '.todo-across, .todo-cal-more')).toEqual([]);
  });

  it('draws a list’s to-dos in its lane’s row, and adds no row under the lanes', async () => {
    const card = await mount(
      {
        ...COLUMNS,
        days_to_show: 3,
        lanes: true,
        todo_lists: [
          { entity: CHORES, lane: BEN },
          { entity: SHOPPING, show_in_calendar: false },
        ],
      },
      1200,
    );
    const ben = $$(card, `.lane-cell[data-lane="${BEN_LANE}"]`)[0];
    expect(rowsOf(ben)).toEqual([
      '○ Call the dentist',
      '○ Empty the dishwasher',
      'Football',
      '○ Take out the recycling',
    ]);
    // The entry is on today's date, so no row under the lanes is left to draw.
    expect($$(card, '.todo-across')).toEqual([]);
    expect(datedEntryOf(dayOf(card, '2026-06-17'))).not.toBeNull();
  });

  /** Every style rule a card's shadow root holds, the kit's included, at any depth. */
  const styleRules = (card: Card) => {
    const rules: CSSStyleRule[] = [];
    const walk = (list: CSSRuleList) => {
      for (const rule of [...list]) {
        if ('selectorText' in rule) rules.push(rule as CSSStyleRule);
        if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of card.shadowRoot!.adoptedStyleSheets) walk(sheet.cssRules);
    return rules;
  };
  const matching = (rules: CSSStyleRule[], element: Element) =>
    rules.filter((rule) => {
      try {
        return element.matches(rule.selectorText);
      } catch {
        return false;
      }
    });
  /** Containment that makes a box lay out on its own, which ends a subgrid. Chromium applies
   * layout containment with `container-type: inline-size` and `size`. */
  const SUBGRID_ENDING =
    /(?:^|[;{\s])(?:container(?:-type)?\s*:[^;}]*\b(?:inline-size|size)\b|contain\s*:[^;}]*\b(?:layout|paint|strict|content|size)\b)/;

  // Backlog item 508: a day column holding today's overdue count was made a size container, and
  // in Chromium that laid its lanes out apart from every other day's.
  it.each([
    ['an overdue count, no list in a lane', 'none', {}],
    [
      'an overdue count and a list in a lane',
      'lane',
      { todo_lists: [{ entity: CHORES, lane: BEN }, LISTS[1]] },
    ],
    [
      'a list in a lane of its own',
      'own',
      { todo_lists: [{ entity: CHORES, lane: 'Household' }, LISTS[1]] },
    ],
    [
      'a list in a lane, no overdue count',
      'quiet',
      { todo_lists: [{ entity: CHORES, lane: ANNA }, LISTS[1]] },
    ],
    // The day line, on in every case above, and its 12px start inset, off.
    ['an overdue count, without the day line', 'none', { day_line: false }],
  ] as const)(
    'lays every day out on the lane heads’ rows with %s',
    async (_name, shape, config) => {
      if (shape === 'quiet') {
        lists[CHORES] = CHORE_ITEMS.filter((item) => (item as { uid: string }).uid !== 'c4');
        lists[SHOPPING] = [];
      }
      const card = await mount({ ...COLUMNS, days_to_show: 3, lanes: true, ...config }, 1200);
      expect(drewColumns(card)).toBe(true);
      expect($(card, 'ha-card')!.classList.contains('day-line')).toBe(!('day_line' in config));
      const entry = datedEntryOf(dayOf(card, '2026-06-17'));
      expect(entry !== null).toBe(shape !== 'quiet');
      if (shape === 'lane' || shape === 'own' || shape === 'quiet') {
        expect($$(card, '.lane-cell .todo-cell').length).toBeGreaterThan(0);
      }
      const heads = $$(card, '.column-grid > .lane-header');
      if (shape === 'own') expect(heads.map((head) => head.dataset.lane)).toContain('Household');
      const rows = Number(
        /repeat\((\d+), auto\)/.exec($(card, '.column-grid')!.style.gridTemplateRows)![1],
      );
      const rules = styleRules(card);
      expect(rules.length).toBeGreaterThan(100);
      const days = $$(card, '.column-grid > .day-column');
      expect(days).toHaveLength(3);
      for (const day of days) {
        // Each day spans the header's row and every lane's, as a subgrid of the card's rows...
        expect(day.style.gridRow).toBe(`2 / span ${rows + 1}`);
        // ...a lane's cell in the row its head stands in (the day starts on the card's row 2)...
        for (const [index, head] of heads.entries()) {
          const cell = day.querySelector<HTMLElement>(
            `.lane-cell[data-lane="${head.dataset.lane}"]`,
          )!;
          expect(Number(cell.style.gridArea.split('/')[0]) + 1).toBe(Number(head.style.gridRow));
          expect(index + rows - heads.length + 3).toBe(Number(head.style.gridRow));
        }
        // ...nothing else in its rows: the header, its rule and the entry share the header's...
        const own = [...day.children]
          // The heading around a date that is a button has no box: what it holds is laid out.
          .flatMap((child) =>
            child.matches('.column-day-heading') ? [...child.children] : [child],
          )
          .filter((child) => !child.classList.contains('column-lanes'));
        for (const child of own) {
          expect(
            child.matches('.column-day-header, .column-header-separator, .todo-entry-date'),
          ).toBe(true);
        }
        if (day.querySelector(':scope > .todo-entry-date')) {
          for (const child of own) {
            const area = matching(rules, child)
              .map((rule) => rule.style.getPropertyValue('grid-area'))
              .filter(Boolean);
            expect(area[area.length - 1]?.replace(/\s/g, '')).toBe('1/1');
          }
        }
        // ...and no containment, which would lay it out on its own rows instead of the card's.
        const contained = matching(rules, day)
          .filter((rule) => SUBGRID_ENDING.test(rule.style.cssText))
          .map((rule) => rule.cssText);
        expect(contained).toEqual([]);
      }
    },
  );
});

describe('a wide month', () => {
  const month = async (capacity?: number, chores = BUSY, config: Record<string, unknown> = {}) => {
    lists[CHORES] = chores;
    const card = await mount({ view: 'month', ...config }, 1200);
    if (capacity !== undefined) {
      (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = capacity;
      card.requestUpdate();
      await play(card);
    }
    return card;
  };
  const cell = (card: Card, key: string) =>
    $$(card, '.month-day').find((each) => {
      const date = new Date(
        Number((each as unknown as { calendarCardMonthCell: number }).calendarCardMonthCell),
      );
      return (
        EventUtils.emptyDay(date, {} as Types.Config, 'en').timestamp &&
        date.getDate() === Number(key.slice(8)) &&
        date.getMonth() === 5
      );
    })!;

  /** A holiday on Friday, June 19, of a calendar that tints its days. */
  const holiday = (extra: Record<string, unknown> = {}) => {
    calendarEvents = [
      {
        calendar: ANNA,
        summary: 'Holiday',
        start: { date: '2026-06-19' },
        end: { date: '2026-06-20' },
      },
    ];
    // The second date takes the corner beside each date, so a name has the lines alone.
    return {
      entities: [{ entity: ANNA, day_tint: true }],
      secondary_calendar: 'hebrew',
      ...extra,
    };
  };
  const onFriday = (count: number) =>
    Array.from({ length: count }, (_, at) => pushed(`f${at}`, `Task ${at}`, { due: '2026-06-19' }));

  it('gives a tinted day’s name no line its to-dos hold, one set larger all of its own', async () => {
    // A list's to-dos take the size of the calendar it is linked to.
    const tall = {
      entities: [
        { entity: ANNA, day_tint: true },
        { entity: BEN, text_scale: 1.65 },
      ],
      todo_lists: [{ entity: CHORES, link_calendar: BEN }],
    };
    const card = await month(2, onFriday(1), holiday(tall));
    expect($(card, '#month-todo-2026-06-19-0')!.style.gridRow).toBe('2 / span 2');
    expect($(card, '#month-todo-2026-06-19-more')).toBeNull();
    expect($(card, '.month-tint-name')).toBeNull();
    // With a line to spare it stands there, under the to-do.
    const roomy = await month(3, onFriday(1), holiday(tall));
    expect($(roomy, '#month-todo-2026-06-19-0')!.style.gridRow).toBe('2 / span 2');
    expect(text($(roomy, '.month-tint-name'))).toContain('Holiday');
  });

  it('leaves today’s overdue entry its line, and its mark the corner beside the date', async () => {
    const late = [pushed('late', 'Water the plants', { due: '2026-06-16' })];
    lists[SHOPPING] = [];
    const today = (extra: Record<string, unknown>) => {
      const config = holiday(extra);
      calendarEvents = [
        { ...calendarEvents[0], start: { date: '2026-06-17' }, end: { date: '2026-06-18' } },
      ];
      return config;
    };
    const lined = await month(1, late, today({ todos: { sidebar: 'closed' } }));
    expect($(lined, '#month-todo-2026-06-17-entry')).not.toBeNull();
    expect($(lined, '.month-tint-name')).toBeNull();

    // With the sidebar open the entry is the mark, and with no line at all a name asks for its place.
    const corner = { secondary_calendar: undefined, todos: { sidebar: 'open' } };
    const marked = await month(0, late, today(corner));
    expect($(marked, '#month-todo-2026-06-17-mark')).not.toBeNull();
    expect($(marked, '.month-tint-beside')).toBeNull();
    const clear = await month(0, [], today(corner));
    expect($(clear, '.month-tint-beside')).not.toBeNull();
  });

  it.each([
    [4, '+10 more', 3],
    [1, '+12', 1],
  ])(
    'counts a tinted day without room for its name in its to-dos’ own "+N", at %i lines',
    async (capacity, said, drawn) => {
      const card = await month(capacity, onFriday(12), holiday());
      const more = $(card, '#month-todo-2026-06-19-more')!;
      expect(text(more)).toBe(said);
      expect(more.getAttribute('aria-label')).toContain(`1 event, ${12 - drawn} to-dos`);
      expect($(card, '.month-tint-name, .month-tint-beside')).toBeNull();
      expect($$(card, '[id^="month-todo-2026-06-19-"]').length).toBe(drawn + 1);
      // Without the holiday the same to-dos stand on the same lines.
      const plain = await month(capacity, onFriday(12), { ...holiday(), entities: [BEN] });
      expect(text($(plain, '#month-todo-2026-06-19-more'))).toBe(
        said.replace(/\d+/, (n) => String(Number(n) - 1)),
      );
    },
  );

  it('follows board 11: hidden events count the rest, an exact fit takes the last line, a free track says "+N more"', async () => {
    const card = await month();
    // Thursday hides two events: its own "+N more" counts its to-dos too.
    const thursday = $(card, '#month-item-2026-06-18-more')!;
    expect(text(thursday)).toBe('+13 more');
    expect(thursday.getAttribute('aria-label')).toBe(
      '+13 more, 2 events, 11 to-dos, Thursday, June 18',
    );
    // Tuesday's four events fill its four tracks exactly: its last line is "+N more", counting
    // the event it took and its to-do. No count of to-dos in its date row.
    const tuesday = $(card, '#month-item-2026-06-16-more')!;
    expect(text(tuesday)).toBe('+2 more');
    expect(tuesday.getAttribute('aria-label')).toBe(
      '+2 more, 1 event, 1 to-do, Tuesday, June 16, 1 of them ended',
    );
    expect($$(card, '.todo-month-mark[data-todo-day="2026-06-16"]')).toEqual([]);
    // Today's one free track reads "+N more" for its three; the entry is the mark's part.
    const today = $(card, '#month-todo-2026-06-17-more')!;
    expect(today.style.gridRow).toBe('5');
    expect(text(today)).toBe('+3 more');
    expect(text($(card, '#month-todo-2026-06-17-mark'))).toBe('2');
    // Saturday's to-do takes the track under the bar.
    expect($(card, '#month-todo-2026-06-20-1')!.style.gridRow).toBe('3');
    expect(cell(card, '2026-06-17').getAttribute('aria-label')).toBe(
      'Wednesday, June 17, 2026, 3 events, 3 to-dos, 2 overdue, ' +
        'Anna: Standup, Dentist, Ben: Football, Chores: Call the dentist, Empty the dishwasher, Take out the recycling',
    );
    expect(cell(card, '2026-06-17').getAttribute('aria-owns')).toContain(
      'month-todo-2026-06-17-more',
    );
  });

  it('shows no count at zero capacity where events are hidden, and keeps both in the name', async () => {
    const card = await month(0);
    expect($$(card, '.month-more')).toEqual([]);
    // Thursday hides its events: no count for its to-dos either, nor for a day of to-dos alone.
    expect($$(card, '.todo-month-mark[data-todo-day="2026-06-18"]')).toEqual([]);
    expect($$(card, '.todo-month-mark[data-todo-day="2026-06-23"]')).toEqual([]);
    expect(cell(card, '2026-06-18').getAttribute('aria-label')).toMatch(
      /^Thursday, June 18, 2026, 5 events, 11 to-dos, Anna: Review, .*, Chores: Pack the swim bag, /,
    );
    // Today's overdue part still applies.
    expect($(card, '#month-todo-2026-06-17-mark')).not.toBeNull();
  });

  /** By capacity, the event a day takes from its lines to count its to-dos in "+N more". */
  const TAKEN: Record<number, string[]> = {
    4: ['Choir  grid-column: 2; grid-row: 5" month-item-2026-06-16-3'],
    1: ['Camp  grid-column: 5 / span 3; grid-row: 2" month-item-2026-06-19-0'],
  };

  /**
   * By capacity, what a short grid draws in a taken event's place: a bar goes on as the pieces the
   * day's count leaves of it.
   */
  const PIECES: Record<number, string[]> = {
    1: [
      'Camp  grid-column: 5 / span 2; grid-row: 2" month-item-2026-06-19-0',
      'Camp  grid-column: 7 / span 1; grid-row: 2" month-item-2026-06-21-0',
    ],
  };

  it('shows an earlier timed to-do first when all timed tracks are full', async () => {
    const card = await month(3, [
      pushed('early', 'Water basil', { due: '2026-06-18T07:00:00Z' }),
      pushed('late', 'Wash brushes', { due: '2026-06-18T20:00:00Z' }),
    ]);
    const title = '#month-item-2026-06-18';
    const todo = $(card, '#month-todo-2026-06-18-0')!;
    expect(text(todo.querySelector('.month-line-title'))).toBe('Water basil');
    expect(todo.style.gridRow).toBe('2');
    expect(text($(card, `${title}-1 .month-line-title`))).toBe('Review');
    expect($(card, `${title}-more`)?.getAttribute('aria-label')).toBe(
      '+4 more, 3 events, 1 to-do, Thursday, June 18',
    );
    expect(cell(card, '2026-06-18').getAttribute('aria-owns')?.split(' ')).toEqual([
      todo.id,
      'month-item-2026-06-18-1',
      // The last line, which the count ends.
      'month-item-2026-06-18-2',
      'month-item-2026-06-18-more',
    ]);
  });

  it.each(['2026-06-18T09:00:00Z', '2026-06-18T10:00:00Z', '2026-06-18'])(
    'keeps the first timed event ahead of a to-do due %s',
    async (due) => {
      const card = await month(3, [pushed('not-before', 'Water basil', { due })]);
      expect(text($(card, '#month-item-2026-06-18-0 .month-line-title'))).toBe('Review');
      expect($(card, '#month-todo-2026-06-18-0')).toBeNull();
    },
  );

  it('promotes a to-do earlier by seconds, as the Day Panel orders it', async () => {
    calendarEvents = EVENTS.map((event) =>
      event.summary === 'Review'
        ? {
            ...timed(ANNA, 'Review', '2026-06-18', '09:00', '10:00'),
            start: { dateTime: '2026-06-18T09:00:40Z' },
          }
        : event,
    );
    const card = await month(3, [
      pushed('same-minute', 'Water basil', { due: '2026-06-18T09:00:20Z' }),
    ]);
    expect(text($(card, '#month-todo-2026-06-18-0 .month-line-title'))).toBe('Water basil');
    expect(text($(card, '#month-item-2026-06-18-1 .month-line-title'))).toBe('Review');
    $(card, '#month-item-2026-06-18-more')!.click();
    await play(card);
    const panel = document.querySelector(DAY_PANEL_TAG)!.shadowRoot!;
    const first = panel.querySelector(
      '.month-day-table .todo-title, .month-day-table .event-title',
    );
    expect(text(first)).toBe('Water basil');
  });

  it.each([
    pushed('date-only', 'Buy seeds', { due: '2026-06-18' }),
    pushed('completed', 'Buy seeds', { due: '2026-06-18T06:00:00Z', status: 'completed' }),
  ])('skips the $uid to-do to promote the first open timed one', async (first) => {
    const card = await month(3, [
      first,
      pushed('early', 'Water basil', { due: '2026-06-18T07:00:00Z' }),
    ]);
    const title = '#month-item-2026-06-18';
    expect(text($(card, '#month-todo-2026-06-18-0 .month-line-title'))).toBe('Water basil');
    expect(text($(card, `${title}-1 .month-line-title`))).toBe('Review');
    expect($(card, `${title}-more`)?.getAttribute('aria-label')).toContain('1 to-do');
  });

  it('does not skip a tall open timed to-do for a later one-line to-do', async () => {
    lists[SHOPPING] = [pushed('early', 'Water basil', { due: '2026-06-18T07:30:00Z' })];
    const card = await month(
      3,
      [
        pushed('all-day', 'Buy seeds', { due: '2026-06-18' }),
        pushed('tall', 'Take out the recycling', { due: '2026-06-18T07:00:00Z' }),
      ],
      {
        entities: [ANNA, { entity: 'calendar.cora', text_scale: 2 }, BEN],
        todo_lists: [{ entity: CHORES, link_calendar: 'calendar.cora' }, SHOPPING],
      },
    );
    expect(text($(card, '#month-item-2026-06-18-0 .month-line-title'))).toBe('Review');
    expect($(card, '#month-todo-2026-06-18-0')).toBeNull();
    expect($(card, '#month-item-2026-06-18-more')?.getAttribute('aria-label')).toContain(
      '3 to-dos',
    );
  });

  it('uses the first timed track without displacing a bar or changing its other day', async () => {
    calendarEvents = [
      ...EVENTS,
      {
        calendar: BEN,
        summary: 'Retreat',
        start: { date: '2026-06-18' },
        end: { date: '2026-06-20' },
      },
    ];
    const card = await month(3, [pushed('early', 'Water basil', { due: '2026-06-18T07:00:00Z' })]);
    const bar = $(card, '#month-item-2026-06-18-0')!;
    const todo = $(card, '#month-todo-2026-06-18-1')!;
    expect(text(bar)).toContain('Retreat');
    expect(bar.style.gridColumn).toBe('4 / span 2');
    expect(todo.style.gridRow).toBe('3');
    expect($(card, '#month-todo-2026-06-18-0')).toBeNull();
    expect(cell(card, '2026-06-18').getAttribute('aria-owns')?.split(' ')).toEqual([
      bar.id,
      todo.id,
      'month-item-2026-06-18-2',
      'month-item-2026-06-18-more',
    ]);
  });

  it('keeps the promoted line in place while its check-off can be canceled', async () => {
    const card = await month(3, [pushed('early', 'Water basil', { due: '2026-06-18T07:00:00Z' })]);
    const todo = () => $(card, '#month-todo-2026-06-18-0')!;
    const events = eventPlaces(card);
    pressLine(layOutLine(todo()), 'mouse', ON_RING);
    await play(card, 100);
    expect(todo()?.classList.contains('todo-completed')).toBe(true);
    expect(eventPlaces(card)).toEqual(events);
    pressLine(layOutLine(todo()), 'mouse', ON_RING);
    await play(card, 100);
    expect(todo()?.classList.contains('todo-completed')).toBe(false);
    expect(eventPlaces(card)).toEqual(events);
  });

  it('moves no event but one a day takes for its "+N more", counting it with its to-dos', async () => {
    for (const capacity of [4, 2, 1, 0]) {
      const busy = await month(capacity);
      const withTodos = eventPlaces(busy);
      const kept = $$(busy, '.month-more:not(.todo-cal)').map(
        (more) => `${more.id} ${more.getAttribute('aria-label')}`,
      );
      busy.remove();
      nothingOnDays();
      const plain = await mount({ view: 'month' }, 1200);
      (plain as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = capacity;
      plain.requestUpdate();
      await play(plain);
      const without = eventPlaces(plain);
      // Every event the to-dos leave drawn is drawn where it was; one is taken only where a day
      // with no line left for its to-dos keeps its last for "+N more", counting the two together. A
      // short grid's day keeps the event on that line, and ends it in the to-dos' count.
      expect(
        withTodos.filter((each) => !without.includes(each)),
        `capacity ${capacity}`,
      ).toEqual(PIECES[capacity] ?? []);
      expect(
        without.filter((each) => !withTodos.includes(each)),
        `capacity ${capacity}`,
      ).toEqual(TAKEN[capacity] ?? []);
      if (capacity === 4) {
        expect(kept).toContain(
          'month-item-2026-06-16-more +2 more, 1 event, 1 to-do, Tuesday, June 16, 1 of them ended',
        );
      }
      if (capacity === 1) {
        // Saturday's to-do has no line under Camp's bar, so the bar ends there in its count.
        expect(kept).toContain('month-item-2026-06-20-more +1 more, 1 to-do, Saturday, June 20');
      }
      plain.remove();
      lists = { [CHORES]: CHORE_ITEMS, [SHOPPING]: SHOPPING_ITEMS };
    }
  });
});

describe('a wide month’s date-row mark beside a week number', () => {
  /** Monday, June 15, today: its cell is its week's first, which the week number shares. */
  const MONDAY = new Date('2026-06-15T10:00:00Z');
  const monday = async (config: Record<string, unknown>) => {
    vi.setSystemTime(MONDAY);
    lists = {
      [CHORES]: [
        pushed('o1', 'Return the library books', { due: '2026-06-10' }),
        pushed('o2', 'Pay the plumber', { due: '2026-06-11' }),
        pushed('m1', 'Mow the lawn', { due: '2026-06-22' }),
        pushed('w1', 'Wash the car', { due: '2026-06-25' }),
      ],
      [SHOPPING]: [],
    };
    const card = await mount({ view: 'month', ...config }, 1200);
    // No free track under a date: today's overdue entry and each day's to-dos go to its mark.
    (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = 0;
    card.requestUpdate();
    await play(card);
    return card;
  };
  const markOf = (card: Card, key: string) => $(card, `.todo-month-mark[data-todo-day="${key}"]`)!;
  const weekNumberOf = (mark: HTMLElement) => {
    const number = mark.closest('.month-week')!.querySelector('.month-week-number')!;
    const drawn = number.cloneNode(true) as HTMLElement;
    // Not the copy of a 1st beside it, which is out of sight.
    drawn.querySelector('.week-number-room')?.remove();
    return text(drawn);
  };

  it('holds the week number it starts after in a week’s first cell, and nowhere else', async () => {
    const card = await monday({ show_week_numbers: 'iso' });
    // Today's overdue entry in its week's first cell; no other day draws a mark.
    const today = markOf(card, '2026-06-15');
    expect(today.querySelector('#month-todo-2026-06-15-mark')).not.toBeNull();
    expect(today.dataset.week).toBe('25');
    expect(weekNumberOf(today)).toBe('25');
    expect($$(card, '.todo-month-mark').map((mark) => mark.dataset.todoDay)).toEqual([
      '2026-06-15',
    ]);
    // Only a 1st leaves room for the month's name beside its date.
    expect(today.querySelector('.todo-mark-room-month')).toBeNull();
    expect(today.querySelector('.todo-mark-room-day')).not.toBeNull();
  });

  it('leaves room for the month’s name on a 1st, as the date draws it', async () => {
    vi.setSystemTime(new Date('2026-06-01T10:00:00Z'));
    for (const [config, name] of [
      [{}, 'Jun '],
      [{ language: 'pt' }, ' de jun.'],
      [{ show_month: false }, null],
    ] as const) {
      lists = {
        [CHORES]: [pushed('o1', 'Return the library books', { due: '2026-05-28' })],
        [SHOPPING]: [],
      };
      const card = await mount({ view: 'month', show_week_numbers: 'iso', ...config }, 1200);
      (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = 0;
      card.requestUpdate();
      await play(card);
      const mark = markOf(card, '2026-06-01');
      expect(mark.dataset.week).toBe('23');
      const room = mark.querySelector('.todo-mark-room-month');
      expect(room?.textContent ?? null, JSON.stringify(config)).toBe(name);
      // The date draws the same words.
      const date = $$(card, '.month-date-month').map((each) => each.textContent);
      if (name) expect(date).toContain(name);
      card.remove();
    }
  });

  it('holds none where the row draws no number', async () => {
    for (const config of [{}, { show_week_numbers: 'iso', show_current_week_number: false }]) {
      const card = await monday({ ...config, month: { start: 'week', weeks: 2 } });
      // Today's row is the first: without show_current_week_number it is not numbered.
      expect($$(card, '.month-week-number').map(text)).toEqual(
        'show_week_numbers' in config ? ['26'] : [],
      );
      expect(markOf(card, '2026-06-15').hasAttribute('data-week'), JSON.stringify(config)).toBe(
        false,
      );
      card.remove();
    }
  });
});

describe('a press on a wide month line', () => {
  /** A wide month, Saturday's one to-do's line laid out, its writes and dialogs watched. */
  const setUp = async (features = 127) => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'month' }, 1200);
    if (features !== 127) {
      const hass = card.hass as unknown as { states: Record<string, { attributes: object }> };
      const chores = hass.states[CHORES];
      card.hass = {
        ...card.hass,
        states: {
          ...hass.states,
          [CHORES]: {
            ...chores,
            attributes: { ...chores.attributes, supported_features: features },
          },
        },
      } as unknown as Types.Hass;
      await play(card);
    }
    const calls = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
    const shown: string[] = [];
    card.addEventListener('show-dialog', (ev) =>
      shown.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag),
    );
    const line = () => layOutLine($(card, '#month-todo-2026-06-20-1')!);
    const sent = () =>
      calls.mock.calls
        .map(([message]) => message as { service?: string })
        .filter((message) => message.service === 'update_item');
    return { card, line, sent, shown };
  };

  it.each(['Enter', ' '])(
    'opens the focused to-do line with %j without checking it off',
    async (key) => {
      const { card, line, sent, shown } = await setUp();
      const target = line();
      expect(target.tabIndex).toBe(-1);
      target.focus();
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      await play(card);
      expect(event.defaultPrevented).toBe(true);
      expect(shown).toEqual([EVENT_POPOVER_TAG]);
      expect(sent()).toEqual([]);
    },
  );

  it('previews the ring action only for a mouse over the actionable hit area', async () => {
    const { card, line, sent, shown } = await setUp();
    const target = line();
    const pointer = (type: string, pointerType: string, clientX: number) =>
      target.dispatchEvent(new PointerEvent(type, { pointerType, clientX, bubbles: true }));
    const hover = () => target.hasAttribute('data-ring-hover');

    pointer('pointermove', 'mouse', ON_RING.x);
    expect(hover()).toBe(true);
    pointer('pointermove', 'mouse', ON_TITLE.x);
    expect(hover()).toBe(false);
    pointer('pointermove', 'mouse', ON_RING.x);
    pointer('pointerleave', 'mouse', ON_RING.x);
    expect(hover()).toBe(false);
    for (const kind of ['touch', 'pen'] as const) {
      pointer('pointermove', kind, ON_RING.x);
      expect(hover()).toBe(false);
      pointer('pointermove', 'mouse', ON_RING.x);
      expect(hover()).toBe(true);
      pressLine(target, kind, ON_RING);
      expect(hover()).toBe(false);
      await play(card);
      document.body.querySelector(EVENT_POPOVER_TAG)?.remove();
    }
    expect(shown).toEqual([EVENT_POPOVER_TAG, EVENT_POPOVER_TAG]);
    expect(sent()).toEqual([]);
  });

  it('marks the ring from where a mouse presses, drawn under it with no move heard', async () => {
    // As when the line is drawn under a resting mouse: a list arriving, a page turning.
    const { line } = await setUp();
    const target = line();
    const down = (clientX: number) =>
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerType: 'mouse', clientX, bubbles: true }),
      );

    down(ON_RING.x);
    expect(target.hasAttribute('data-ring-hover')).toBe(true);
    down(ON_TITLE.x);
    expect(target.hasAttribute('data-ring-hover')).toBe(false);
  });

  it('checks it off from a mouse on its ring, sent once the cancel window ends', async () => {
    const { card, line, sent, shown } = await setUp();
    expect(line().classList.contains('todo-checkable')).toBe(true);
    pressLine(line(), 'mouse', ON_RING);
    await play(card, 100);
    expect(shown).toEqual([]);
    expect(line().classList.contains('todo-completed')).toBe(true);
    expect(line().querySelector('.todo-line-ring')!.classList.contains('done')).toBe(true);
    expect(sent()).toEqual([]);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toEqual([
      {
        type: 'call_service',
        domain: 'todo',
        service: 'update_item',
        target: { entity_id: CHORES },
        service_data: { item: 'sat', status: 'completed' },
      },
    ]);
  });

  it('takes its hover off its ring while its check-off is sent, as a press there then does nothing (backlog item 731)', async () => {
    const { card, line, sent } = await setUp();
    pressLine(line(), 'mouse', ON_RING);
    await play(card, 100);
    // Held, a second press takes it back, so its ring still answers.
    expect(line().classList.contains('todo-checkable')).toBe(true);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    // Sent, and Home Assistant has not answered: a press is ignored, and the ring says so.
    expect(sent()).toHaveLength(1);
    expect(line().classList.contains('todo-checkable')).toBe(false);
    pressLine(line(), 'mouse', ON_RING);
    await play(card, 100);
    expect(sent()).toHaveLength(1);
  });

  it('marks its line when its check-off is not saved, saying why in its name and tooltip (backlog item 584)', async () => {
    const { card, line } = await setUp();
    // Home Assistant refuses the check-off; it answers nothing else here.
    const callWS = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
    callWS.mockImplementation((message) =>
      (message as { type?: string }).type === 'call_service'
        ? Promise.reject({ code: 'service_validation_error', message: 'Locked' })
        : new Promise(() => {}),
    );
    pressLine(line(), 'mouse', ON_RING);
    await play(card, 100);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(line().className).toContain('todo-unsaved');
    expect(line().classList.contains('todo-completed')).toBe(false);
    expect(line().title).toBe('Not saved: Locked');
    expect(line().getAttribute('aria-label')).toMatch(/Not saved: Locked$/);
    // It clears as a row's line does.
    vi.advanceTimersByTime(SETTLED_CLEAR_MS);
    await play(card, 100);
    expect(line().classList.contains('todo-unsaved')).toBe(false);
    expect(line().hasAttribute('title')).toBe(false);
    expect(line().getAttribute('aria-label')).not.toContain('Not saved');
  });

  it('takes it back with a second click on its ring within the window', async () => {
    const { card, line, sent, shown } = await setUp();
    pressLine(line(), 'mouse', ON_RING);
    await play(card, 100);
    pressLine(line(), 'mouse', ON_RING);
    await play(card, 100);
    expect(line().classList.contains('todo-completed')).toBe(false);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toEqual([]);
    expect(shown).toEqual([]);
  });

  it('is not held by the line keeping focus as the keyboard takes over, as no checkbox was pressed', async () => {
    const { card, line, sent } = await setUp();
    pressLine(line(), 'mouse', ON_RING);
    // The click leaves the line focused, and the next key makes the keyboard the modality.
    line().focus();
    line().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, composed: true }),
    );
    expect(modality.keyboard).toBe(true);
    await play(card, 100);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toHaveLength(1);
  });

  it('opens its details from any other press: the title, a touch, a pen, a slide off the ring, another button or a key', async () => {
    const { card, line, sent, shown } = await setUp();
    const presses: Array<() => void> = [
      () => pressLine(line(), 'mouse', ON_TITLE),
      () => pressLine(line(), 'touch', ON_RING),
      () => pressLine(line(), 'pen', ON_RING),
      // Down on the ring and up on the title, as a press that slid off it.
      () => pressLine(line(), 'mouse', ON_RING, { up: ON_TITLE }),
      // Down on the ring with another button than the main one.
      () => pressLine(line(), 'mouse', ON_RING, { button: 1 }),
      // A mouse that went down on the ring and left it, then the line's Enter: a click with no
      // pointer behind it.
      () => {
        line().dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerType: 'mouse',
            clientX: ON_RING.x,
            clientY: ON_RING.y,
            bubbles: true,
            composed: true,
          }),
        );
        line().click();
      },
    ];
    for (const [at, press] of presses.entries()) {
      press();
      await play(card, 100);
      expect(shown, `press ${at}`).toHaveLength(at + 1);
      expect(line().classList.contains('todo-completed'), `press ${at}`).toBe(false);
      document.body.querySelector(EVENT_POPOVER_TAG)?.remove();
    }
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toEqual([]);
    expect(new Set(shown)).toEqual(new Set([EVENT_POPOVER_TAG]));
  });

  it('opens its details from a mouse on its ring where its list cannot check it', async () => {
    // Create, delete and dates, without update.
    const { card, line, sent, shown } = await setUp(1 | 2 | 16);
    expect(line().classList.contains('todo-checkable')).toBe(false);
    pressLine(line(), 'mouse', ON_RING);
    await play(card, 100);
    expect(shown).toEqual([EVENT_POPOVER_TAG]);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toEqual([]);
  });
});

describe('a wide month’s lines as a status changes', () => {
  /** A day's lines, entry and a kept track's strut, each as `title@row`, from the top. */
  const linesOn = (card: Card, day: string) =>
    // The only strut in these cards is today's, and a strut is drawn before the day's lines.
    $$(card, `.todo-month-strut, .month-line.todo-line[data-todo-day="${day}"]`).map((line) =>
      line.classList.contains('todo-month-strut')
        ? `${line.getAttribute('aria-hidden') === 'true' ? 'strut' : 'shown strut'}@${line.style.gridRow}`
        : `${text(line.querySelector('.month-line-title'))}@${line.style.gridRow}`,
    );
  /** Today's lines, as {@link linesOn} reads them. */
  const today = (card: Card) => linesOn(card, '2026-06-17');
  const lineOf = (card: Card, title: string) =>
    layOutLine(
      $$(card, '.month-line.todo-line').find(
        (line) => text(line.querySelector('.month-line-title')) === title,
      )!,
    );
  /** A wide month with room on today for its entry and both its to-dos, its sidebar closed. */
  const setUp = async (items: unknown[]) => {
    lists = { [CHORES]: items, [SHOPPING]: [] };
    const card = await mount({ view: 'month', todos: { sidebar: 'closed' } }, 1200);
    (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = 7;
    card.requestUpdate();
    await play(card);
    return card;
  };
  // Yesterday's, so the entry on today counts it. Its line is Tuesday's.
  const FEED = pushed('x', 'Feed the cat', { due: '2026-06-16T09:00:00Z' });
  /** Pushes a snapshot and lets the card draw it, within a window still open. */
  const pushNow = async (card: Card, items: unknown[]) => {
    subscribers.get(CHORES)!({ items: structuredClone(items) });
    await play(card, 100);
  };
  const WALK = pushed('y', 'Walk the dog', { due: '2026-06-17T15:00:00Z' });

  it('starts a to-do’s title beside its ring, not at the end of its line', async () => {
    // A to-do's title reads its own direction (`dir="auto"`). Month's end-aligning rule is for an
    // event title the card names a direction for, so it must not reach this one: it pushed every
    // short to-do title to the far end of its line, away from its ring.
    const card = await setUp([FEED, WALK]);
    const title = lineOf(card, 'Walk the dog').querySelector('.month-line-title')!;
    expect(title.getAttribute('dir')).toBe('auto');
    const ending = [cardStyles, todoSeamStyles, todoStyles(css)]
      .flatMap((sheet) => cssDeclarations(sheet.cssText))
      .filter(({ property, value }) => property === 'text-align' && value === 'end')
      .flatMap(({ selectors }) => selectors);
    // The same title with a direction the card names does take the rule, so a miss below is the
    // selector's doing and not a selector this DOM cannot match.
    const named = title.cloneNode(true) as Element;
    named.setAttribute('dir', 'ltr');
    expect(ending.filter((selector) => named.matches(selector))).toHaveLength(1);
    expect(ending.filter((selector) => title.matches(selector))).toEqual([]);
  });

  it('keeps every line where it is as the last overdue one is checked off, and back', async () => {
    const card = await setUp([FEED, WALK]);
    const before = today(card);
    expect(before).toEqual(['1 overdue@5', 'Walk the dog@6']);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    // The entry's track stays, held unseen, so nothing on today moves for a press taken back.
    expect(today(card)).toEqual(['strut@5', 'Walk the dog@6']);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    expect(today(card)).toEqual(before);
  });

  it('holds the entry’s track until Home Assistant confirms the check-off, then gives it up', async () => {
    const card = await setUp([FEED, WALK]);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    // Another device dates a to-do on another day within the window: the track is still held.
    await push(card, CHORES, [FEED, WALK, pushed('z', 'Oil the hinges', { due: '2026-06-24' })]);
    expect(today(card)).toEqual(['strut@5', 'Walk the dog@6']);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(today(card)).toEqual(['strut@5', 'Walk the dog@6']);
    await push(card, CHORES, [
      { ...FEED, status: 'completed' },
      WALK,
      pushed('z', 'Oil the hinges', { due: '2026-06-24' }),
    ]);
    expect(today(card)).toEqual(['Walk the dog@5']);
  });

  it('holds it while another check-off’s to-do leaves its day within the window', async () => {
    // Where completed to-dos leave the days, one sent leaves its day: no line on today moves.
    lists = {
      [CHORES]: [pushed('a', 'Oil the hinges', { due: '2026-06-16' }), FEED, WALK],
      [SHOPPING]: [],
    };
    const card = await mount(
      { view: 'month', todos: { sidebar: 'closed', show_completed: false } },
      1200,
    );
    (card as unknown as { _month: { monthCapacity: number } })._month.monthCapacity = 7;
    card.requestUpdate();
    await play(card);
    expect(today(card)).toEqual(['2 overdue@5', 'Walk the dog@6']);
    pressLine(lineOf(card, 'Oil the hinges'), 'mouse', ON_RING);
    await play(card, 1000);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    expect(today(card)).toEqual(['strut@5', 'Walk the dog@6']);
    // The first window ends: its to-do leaves Tuesday, and today keeps every line.
    vi.advanceTimersByTime(TODO_GRACE_MS - 1000);
    await play(card, 100);
    expect($$(card, '.month-line.todo-line').map((line) => text(line))).not.toContain(
      'Oil the hinges',
    );
    expect(today(card)).toEqual(['strut@5', 'Walk the dog@6']);
    // So a second click takes Feed the cat back, and nothing of it is sent.
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    expect(lineOf(card, 'Feed the cat').classList.contains('todo-completed')).toBe(false);
  });

  it('moves no line for a confirmation that comes within another press’s window', async () => {
    const PLAY = pushed('p', 'Play the piano', { due: '2026-06-17T17:00:00Z' });
    const card = await setUp([FEED, WALK, PLAY]);
    expect(today(card)).toEqual(['1 overdue@5', 'Walk the dog@6', 'Play the piano@7']);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 1000);
    pressLine(lineOf(card, 'Walk the dog'), 'mouse', ON_RING);
    await play(card, 100);
    // Feed the cat's window ends and Home Assistant confirms it, within Walk the dog's.
    vi.advanceTimersByTime(TODO_GRACE_MS - 1000);
    await pushNow(card, [{ ...FEED, status: 'completed' }, WALK, PLAY]);
    const held = ['strut@5', 'Walk the dog@6', 'Play the piano@7'];
    expect(today(card)).toEqual(held);
    // So a click at the same spot takes Walk the dog back, and Play the piano is left alone.
    pressLine(lineOf(card, 'Walk the dog'), 'mouse', ON_RING);
    await play(card, 100);
    expect(lineOf(card, 'Walk the dog').classList.contains('todo-completed')).toBe(false);
    expect(lineOf(card, 'Play the piano').classList.contains('todo-completed')).toBe(false);
    // With no check-off left to take back, the place follows Home Assistant again.
    expect(today(card)).toEqual(['Walk the dog@5', 'Play the piano@6']);
  });

  it('moves no line for a reopen confirmed within another press’s window', async () => {
    const PLAY = pushed('p', 'Play the piano', { due: '2026-06-17T17:00:00Z' });
    const card = await setUp([{ ...FEED, status: 'completed' }, WALK, PLAY]);
    const before = ['Walk the dog@5', 'Play the piano@6'];
    expect(today(card)).toEqual(before);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 1000);
    pressLine(lineOf(card, 'Walk the dog'), 'mouse', ON_RING);
    await play(card, 100);
    vi.advanceTimersByTime(TODO_GRACE_MS - 1000);
    await pushNow(card, [FEED, WALK, PLAY]);
    expect(today(card)).toEqual(before);
    vi.advanceTimersByTime(1500);
    await play(card, 100);
    expect(today(card)).toEqual([
      '1 overdue@5',
      ...before.map((line) => line.replace(/@(\d)/, (_, row) => `@${Number(row) + 1}`)),
    ]);
  });

  it('counts an entry a reopen brings in the date row, moving no line, until it is confirmed', async () => {
    const card = await setUp([{ ...FEED, status: 'completed' }, WALK]);
    const before = today(card);
    expect(before).toEqual(['Walk the dog@5']);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    expect(today(card)).toEqual(before);
    expect(text($(card, '#month-todo-2026-06-17-mark'))).toBe('1');
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(today(card)).toEqual(before);
    await push(card, CHORES, [FEED, WALK]);
    expect(today(card)).toEqual(['1 overdue@5', 'Walk the dog@6']);
  });

  it('leaves nothing behind from a reopen taken back', async () => {
    const card = await setUp([{ ...FEED, status: 'completed' }, WALK]);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    pressLine(lineOf(card, 'Feed the cat'), 'mouse', ON_RING);
    await play(card, 100);
    expect($(card, '#month-todo-2026-06-17-mark')).toBeNull();
    // An entry that comes now takes its track: nothing the take-back left holds its place empty.
    await push(card, SHOPPING, [pushed('s1', 'Milk', { due: '2026-06-15' })]);
    expect(today(card)).toEqual(['1 overdue@5', 'Walk the dog@6']);
  });

  it('keeps no track for an entry gone with a list off the days', async () => {
    // Shopping counts toward the entry and draws nothing on the days.
    const card = await setUp([WALK]);
    await push(card, SHOPPING, [pushed('s1', 'Milk', { due: '2026-06-15' })]);
    expect(today(card)).toEqual(['1 overdue@5', 'Walk the dog@6']);
    await push(card, SHOPPING, []);
    expect(today(card)).toEqual(['Walk the dog@5']);
  });

  it('gives the entry midnight brings a track, as time’s always has (559)', async () => {
    // Both the date-only and the timed to-do become overdue at the start of the next day.
    vi.setSystemTime(new Date('2026-06-17T23:00:00Z'));
    const card = await setUp([pushed('x', 'Feed the cat', { due: '2026-06-17' }), WALK]);
    expect(today(card)).toEqual(['Feed the cat@5', 'Walk the dog@6']);
    expect(linesOn(card, '2026-06-18')).toEqual([]);
    vi.advanceTimersByTime(90 * 60_000);
    await play(card);
    expect(linesOn(card, '2026-06-18')).toEqual(['2 overdue@7']);
  });

  it('adds its wording at 9:00, and no clock, without moving the line or changing any count (A33)', async () => {
    vi.setSystemTime(new Date('2026-06-17T08:59:00Z'));
    const card = await setUp([pushed('x', 'Feed the cat', { due: '2026-06-17T09:00:00Z' }), WALK]);
    expect(today(card)).toEqual(['Feed the cat@5', 'Walk the dog@6']);
    expect(lineOf(card, 'Feed the cat').querySelector('.todo-line-clock')).toBeNull();
    expect($(card, '.todos-button.overdue')).toBeNull();
    await vi.advanceTimersByTimeAsync(new Date('2026-06-17T09:00:00Z').getTime() - Date.now());
    await play(card);
    expect(today(card)).toEqual(['Feed the cat@5', 'Walk the dog@6']);
    const line = lineOf(card, 'Feed the cat');
    // Its time after its title says when; a status mark before it would be a third circle.
    expect(line.querySelector('svg')).toBeNull();
    expect(text(line.querySelector('.month-line-time'))).toBe('9:00');
    expect(line.getAttribute('aria-label')).toContain('9:00 has passed');
    expect(line.classList.contains('todo-overdue')).toBe(false);
    expect($(card, '.todos-button.overdue')).toBeNull();
  });
});

describe('an empty today as its last overdue to-do is checked off', () => {
  it('keeps List’s "No events" where Grid alone would hold the entry’s place', async () => {
    // Monday the 22nd, no event or to-do on it; Chores' one to-do overdue since the 17th.
    vi.setSystemTime(new Date('2026-06-22T10:00:00Z'));
    lists = { [CHORES]: [pushed('c1', 'Call the dentist', { due: '2026-06-17' })], [SHOPPING]: [] };
    const card = await mount({ view: 'list', days_to_show: 2, todos: { sidebar: 'open' } }, 1200);
    const today = () => dayOf(card, '2026-06-22')!;
    expect(text(today())).toContain('1 overdue');
    // The entry is on the date, so the day keeps its "No events" beside it.
    expect(datedEntryOf(today())).not.toBeNull();
    expect(today().querySelector('.empty-day-title')).not.toBeNull();
    $$<HTMLInputElement>(card, '.todo-sb input[type="checkbox"]')[0]!.click();
    await play(card, 100);
    expect(text(today())).not.toContain('overdue');
    expect(today().querySelector('.empty-day-title')).not.toBeNull();
  });
});

describe('every layout’s events', () => {
  it.each([
    ['list', 400, {}],
    ['list', 400, { event_order: 'latest_first' }],
    ['column', 900, COLUMNS],
    ['column', 1200, { ...COLUMNS, show_empty_days: false, days_to_show: 7 }],
    ['list', 900, { lanes: true }],
  ])('stay where they are in %s at %i px (%o)', async (view, width, extra) => {
    lists[CHORES] = BUSY;
    const busy = await mount({ view, days_to_show: 4, ...extra }, width);
    expect(drewColumns(busy)).toBe(view === 'column');
    const withTodos = eventPlaces(busy);
    busy.remove();
    nothingOnDays();
    const plain = await mount({ view, days_to_show: 4, ...extra }, width);
    expect(withTodos.length).toBeGreaterThan(0);
    expect(withTodos).toEqual(eventPlaces(plain));
  });
});

describe('a narrow month’s Day List', () => {
  const titles = (card: Card) =>
    $$(card, '.month-day-list-rows .event, .month-day-list-rows .todo-cell').map((row) =>
      row.classList.contains('todo-cell')
        ? `○ ${text(row.querySelector('.todo-title'))}`
        : text(row.querySelector('.event-title')),
    );

  it('fits its events first, then its to-dos, under one "+N more"', async () => {
    unlayOut();
    // Room for three rows and "+N more": two events, then the disclosure.
    unlayOut = layOutMonthList({ room: 132 });
    const card = await mount({ view: 'month' }, 375);
    expect(titles(card)).toEqual(['Standup', 'Dentist']);
    expect(text($(card, '.month-day-list-rows .month-day-list-more'))).toBe('+4 more');
    expect($(card, '.month-day-list-rows .month-day-list-more')!.getAttribute('aria-label')).toBe(
      '+4 more, 1 event, 3 to-dos, Wednesday, June 17',
    );
  });

  it('lets a taller disclosure displace more than one row, an event never by a to-do', async () => {
    unlayOut();
    // Room for two rows and "+N more"; a disclosure 90px tall leaves room for one.
    unlayOut = layOutMonthList({ room: 140, more: 90 });
    const card = await mount({ view: 'month' }, 375);
    expect(titles(card)).toEqual(['Standup']);
    expect(text($(card, '.month-day-list-rows .month-day-list-more'))).toBe('+5 more');
  });

  it('lists every row where the room holds them, the entry beside the day', async () => {
    const card = await mount({ view: 'month' }, 375);
    expect(titles(card)).toEqual([
      '○ Call the dentist',
      'Standup',
      '○ Empty the dishwasher',
      'Dentist',
      'Football',
      '○ Take out the recycling',
    ]);
    // Beside the header, after it and outside it, the header the list's own child.
    const beside = $(card, '.month-day-list > .todo-dl-after')!;
    expect(beside.previousElementSibling?.matches('.month-day-list-header')).toBe(true);
    expect($(card, '.month-day-list-header .todo-entry')).toBeNull();
    expect(text(beside.querySelector('.todo-entry .todo-entry-words'))).toBe('2 overdue');
    // The to-dos in each day's name, its overdue among them.
    expect($(card, '.month-day.today')!.getAttribute('aria-label')).toBe(
      'Wednesday, June 17, 2026, 3 events, 3 to-dos, 2 overdue, ' +
        'Anna: Standup, Dentist, Ben: Football, Chores: Call the dentist, Empty the dishwasher, Take out the recycling',
    );
  });

  it('draws each to-do a segment of its day’s capsule in its list’s color, as a calendar’s event', async () => {
    const card = await mount(
      {
        view: 'month',
        entities: [
          { entity: ANNA, accent_color: 'rgb(10, 20, 30)' },
          { entity: BEN, accent_color: 'rgb(40, 50, 60)' },
        ],
        todo_lists: [{ entity: CHORES, color: 'rgb(200, 0, 0)' }, LISTS[1]],
      },
      375,
    );
    const [anna, ben, chores] = ['rgb(10, 20, 30)', 'rgb(40, 50, 60)', 'rgb(200, 0, 0)'];
    const segments = (day: string) =>
      $$(card, '.month-day')
        .find((each) => each.getAttribute('aria-label')?.startsWith(day))!
        .querySelectorAll<HTMLElement>('.month-narrow-marks > .month-narrow-mark');
    const colors = (day: string) => [...segments(day)].map((each) => each.style.backgroundColor);
    // Today: the Day List's order, the completed to-do too, while completed ones show.
    expect(colors('Wednesday, June 17')).toEqual([chores, anna, chores, anna, ben, chores]);
    // A day of events alone, of a to-do alone, and the overdue to-do on its own day, not today's.
    expect(colors('Monday, June 15')).toEqual([ben]);
    expect(colors('Tuesday, June 16')).toEqual([chores, anna, ben, anna, ben]);
    expect(colors('Tuesday, June 23')).toEqual([chores]);
    // Shopping does not show on calendar days: Saturday's Bread draws nothing but Camp.
    expect(colors('Saturday, June 20')).toEqual([ben]);
    expect($$(card, '.todo-narrow-row, .todo-narrow-ring')).toEqual([]);
    // Where completed ones are hidden, the completed to-do draws none, as the Day List lists none.
    const hidden = await mount({ view: 'month', todos: { show_completed: false } }, 375);
    const today = $$(hidden, '.month-day.today .month-narrow-mark');
    expect(today).toHaveLength(5);
  });

  it('caps the capsule at its segments, events and to-dos together', async () => {
    lists = {
      [CHORES]: Array.from({ length: Constants.UI.MONTH_NARROW_MARKS + 4 }, (_, each) =>
        pushed(`x${each}`, `Chore ${each}`, { due: '2026-06-24' }),
      ),
      [SHOPPING]: [],
    };
    const card = await mount({ view: 'month' }, 375);
    const day = $$(card, '.month-day').find((each) =>
      each.getAttribute('aria-label')?.startsWith('Wednesday, June 24'),
    )!;
    expect(day.querySelectorAll('.month-narrow-mark')).toHaveLength(
      Constants.UI.MONTH_NARROW_MARKS,
    );
    expect(day.getAttribute('aria-label')).toContain(
      `Wednesday, June 24, 2026, 1 event, ${Constants.UI.MONTH_NARROW_MARKS + 4} to-dos, Anna: `,
    );
  });

  it('keeps today’s entry one press away while another day is selected', async () => {
    const card = await mount({ view: 'month' }, 375);
    const friday = $$(card, '.month-day').find((each) =>
      each.getAttribute('aria-label')?.startsWith('Friday, June 19'),
    )!;
    friday.click();
    await play(card);
    expect(text($(card, '.todo-dl-today-word'))).toBe('Today ·');
    expect(text($(card, '.todo-dl-today .todo-entry-words'))).toBe('2 overdue');
    expect($(card, '.todo-dl-today .todo-entry')!.localName).toBe('button');
  });
});

describe('the overdue entry', () => {
  const press = async (card: Card, selector = '.todo-entry') => {
    $(card, selector)!.click();
    await play(card);
  };

  it('opens Overdue’s peek in place, the sidebar and the To-dos view left as they were (602)', async () => {
    const card = await mount(
      { view: 'list', days_to_show: 7, toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    const shown = dialogsShown(card);
    const choice = localStorage.getItem('calendar_card_pro_card_memory');
    const entry = $(card, '.todo-entry')!;
    expect(entry.getAttribute('aria-haspopup')).toBe('dialog');
    await press(card);
    expect(shown).toEqual([DAY_PANEL_TAG]);
    expect(text(panelRoot()!.querySelector('#day-panel-day'))).toBe('Overdue');
    // Every overdue to-do, oldest first, Shopping's too, though it shows on no day.
    expect(peekRows()).toEqual(['Milk', 'Water the plants']);
    expect($(card, '.todo-sb')).toBeNull();
    expect($(card, '.todo-view')).toBeNull();
    expect(localStorage.getItem('calendar_card_pro_card_memory')).toBe(choice);
    // Closed, it hands focus back to the entry it opened from. A press, after which the panel
    // gives focus back itself, as a browser's modal does after a key.
    await pressClose();
    expect(card.shadowRoot!.activeElement).toBe(entry);
  });

  it('counts only earlier days, as Overdue means on every to-do surface (559)', async () => {
    lists = {
      [CHORES]: [pushed('c8', 'Feed the cat', { due: '2026-06-17T08:00:00Z' })],
      [SHOPPING]: [],
    };
    const card = await mount(
      { view: 'list', days_to_show: 7, toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    expect($(card, '.todo-entry')).toBeNull();
    expect(text($(card, '.todo-cell .todo-meta'))).toContain('8:00 has passed');
    expect($(card, '.todo-cell .todo-row.todo-overdue')).toBeNull();
    expect($(card, '.todos-button.overdue')).toBeNull();
    // Earlier days bring the badge back, and it opens exactly the two rows it counts.
    await push(card, CHORES, [
      pushed('c8', 'Feed the cat', { due: '2026-06-17T08:00:00Z' }),
      pushed('c4', 'Water the plants', { due: '2026-06-16' }),
      pushed('c5', 'Return the books', { due: '2026-06-16T18:00:00Z' }),
      pushed('c9', 'Pick up Ben', { due: '2026-06-17T15:00:00Z' }),
    ]);
    expect(text($(card, '.todo-entry-words'))).toBe('2 overdue');
    expect($(card, '.todos-button')?.getAttribute('aria-label')).toContain('2 overdue');
    await press(card);
    expect(peekRows()).toEqual(['Water the plants', 'Return the books']);
    expect(text(panelRoot()!.querySelector('#day-panel-day'))).toBe('Overdue');
    expect(text(panelRoot()!.querySelector('.todo-visually-hidden'))).toContain('2 to-dos');
  });

  it('opens the same peek from Month’s mark and the Day List’s entry (602)', async () => {
    for (const [width, selector] of [
      [1200, '#month-todo-2026-06-17-mark'],
      [400, '.todo-entry'],
    ] as const) {
      const card = await mount({ view: 'month' }, width);
      const shown = dialogsShown(card);
      const entry = $(card, selector)!;
      expect(entry.getAttribute('aria-haspopup')).toBe('dialog');
      entry.click();
      await play(card);
      expect(shown).toEqual([DAY_PANEL_TAG]);
      expect(text(panelRoot()!.querySelector('#day-panel-day'))).toBe('Overdue');
      expect(peekRows()).toEqual(['Milk', 'Water the plants']);
      card.remove();
      document.body.replaceChildren();
    }
  });

  it('keeps the badge at two while its peek still holds a checked row', async () => {
    const card = await mount({ view: 'list', days_to_show: 7 }, 1200);
    vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS').mockImplementation(
      (message) =>
        (message as { service?: string }).service === 'update_item'
          ? Promise.resolve(null)
          : new Promise(() => {}),
    );
    await press(card);
    const count = () => text($(card, '.todo-entry-words'));
    const heading = () => text(panelRoot()!.querySelector('.todo-visually-hidden'));
    const ring = panelRoot()!.querySelector<HTMLInputElement>('.todo-peek input.todo-ring')!;
    expect([count(), heading()]).toEqual(['2 overdue', '2 to-dos']);

    ring.focus();
    ring.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true }));
    ring.click();
    await play(card);

    expect(ring.checked).toBe(true);
    expect(peekRows()).toEqual(['Milk', 'Water the plants']);
    expect([count(), heading()]).toEqual(['2 overdue', '2 to-dos']);

    ring.blur();
    await play(card, TODO_GRACE_MS + 100);
    await push(card, SHOPPING, [pushed('s1', 'Milk', { due: '2026-06-15', status: 'completed' })]);

    expect(peekRows()).toEqual(['Water the plants']);
    expect([count(), heading()]).toEqual(['1 overdue', '1 to-do']);
  });

  it.each([
    ['mark', 'open', 'Enter'],
    ['mark', 'open', ' '],
    ['entry', 'closed', 'Enter'],
    ['entry', 'closed', ' '],
  ] as const)(
    'opens a focused Month overdue %s with the sidebar %s and key %j',
    async (part, sidebar, key) => {
      // Free a track on today for the entry line rather than the overflow mark.
      deletedEvents = new Set(EVENTS.map((event) => event.summary));
      const card = await mount({ view: 'month', todos: { sidebar } }, 1200);
      const shown = dialogsShown(card);
      const control = $(card, `#month-todo-2026-06-17-${part}`)!;
      expect(control.tabIndex).toBe(-1);
      control.focus();
      for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
        const modified = new KeyboardEvent('keydown', {
          key,
          bubbles: true,
          composed: true,
          cancelable: true,
          [modifier]: true,
        });
        control.dispatchEvent(modified);
        expect(modified.defaultPrevented).toBe(false);
      }
      expect(shown).toEqual([]);
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      control.dispatchEvent(event);
      await play(card);
      expect(event.defaultPrevented).toBe(true);
      expect(shown).toEqual([DAY_PANEL_TAG]);
      expect(peekRows()).toEqual(['Milk', 'Water the plants']);
    },
  );

  it.each(['peek', 'details'])(
    'holds a keyboard check-off in the bare overdue %s beyond 3 seconds',
    async (surface) => {
      const card = await mount(
        {
          view: 'list',
          days_to_show: 7,
          todo_lists: [{ entity: CHORES, show_in_calendar: false }],
          todos: { sidebar: 'closed' },
          toolbar: { view_switcher_layouts: ['list', 'month'] },
        },
        1200,
      );
      expect($(card, '.todo-sb, .todo-view, .todo-cell')).toBeNull();
      const calls = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
      const sent = () =>
        calls.mock.calls.filter(
          ([message]) => (message as { service?: string }).service === 'update_item',
        );
      await press(card);
      expect(peekRows()).toEqual(['Water the plants']);
      if (surface === 'details') {
        panelRoot()!.querySelector<HTMLElement>('.todo-peek .todo-body')!.click();
        await play(card);
      }
      const scope =
        surface === 'peek'
          ? panelRoot()!
          : document.body.querySelector(EVENT_POPOVER_TAG)!.shadowRoot!;
      const ring = scope.querySelector<HTMLInputElement>('input.todo-ring')!;
      ring.focus();
      ring.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true }));
      ring.click();
      await play(card, TODO_GRACE_MS + 500);
      expect(ring.checked).toBe(true);
      expect(sent()).toHaveLength(0);
      ring.blur();
      await play(card, 100);
      expect(sent()).toHaveLength(1);
      await pressClose();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
      expect(modality.keyboard).toBe(false);
    },
  );

  it('opens it where neither the sidebar nor the To-dos view is offered, its title leading nowhere', async () => {
    const card = await mount(
      {
        view: 'list',
        days_to_show: 7,
        toolbar: { show: true, todos: false, view_switcher_layouts: ['list', 'month'] },
        todos: { sidebar: 'closed' },
      },
      1200,
    );
    expect($(card, '.todo-entry')!.localName).toBe('button');
    await press(card);
    expect(peekRows()).toEqual(['Milk', 'Water the plants']);
    expect(panelRoot()!.querySelector('.day-panel-add')).toBeNull();
  });

  it('opens the To-dos view on Today from its peek’s title, where it is reachable', async () => {
    const card = await mount(
      { view: 'list', days_to_show: 7, toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    await press(card);
    panelRoot()!.querySelector<HTMLElement>('.day-panel-add')!.click();
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
    expect($(card, '.todo-view')).not.toBeNull();
    expect(text($(card, '.todo-pane-title'))).toMatch(/^Today/);
  });

  it('opens Today’s Overdue unfolded from its peek’s title, as the sidebar’s Overdue does (595)', async () => {
    lists = {
      [CHORES]: [
        ...[10, 11, 12, 13, 14, 15].map((day) =>
          pushed(`o${day}`, `Overdue ${day}`, { due: `2026-06-${day}` }),
        ),
        pushed('a1', 'Water the plants', { due: '2026-06-17' }),
      ],
      [SHOPPING]: [],
    };
    const card = await mount(
      { view: 'list', days_to_show: 7, toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    await press(card);
    panelRoot()!.querySelector<HTMLElement>('.day-panel-add')!.click();
    await play(card);
    expect($$(card, '[data-section="overdue"] .todo-rows .todo-row')).toHaveLength(6);
    expect($(card, '.todo-overdue-toggle')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('stays drawn while its peek is open, through the last check-off, and leaves as it closes (602)', async () => {
    lists = { [CHORES]: [CHORE_ITEMS[3]], [SHOPPING]: [] };
    const card = await mount({ view: 'list', days_to_show: 7 }, 1200);
    // Home Assistant takes the write: a peek's row leaves once its list shows it done (backlog
    // item 611).
    vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS').mockImplementation(
      (message) =>
        (message as { service?: string }).service === 'update_item'
          ? Promise.resolve(null)
          : new Promise(() => {}),
    );
    await press(card);
    panelRoot()!.querySelector<HTMLInputElement>('.todo-peek input.todo-ring')!.click();
    await play(card, 100);
    vi.advanceTimersByTime(TODO_GRACE_MS + 100);
    await play(card);
    await push(card, CHORES, [
      pushed('c4', 'Water the plants', { due: '2026-06-16', status: 'completed' }),
    ]);
    // Its row has left the peek, which says so; the entry it opened from stays, at the count it
    // had, so the peek keeps its anchor and stays open.
    expect(peekRows()).toEqual([]);
    expect(text(panelRoot()!.querySelector('.todo-peek .todo-empty'))).toBe('All done');
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    expect(text($(card, '.todo-entry-count'))).toBe('1');
    // Closed, focus goes back to it, and on down the chain as it leaves (spec §13.3): to today.
    await pressClose();
    expect($(card, '.todo-entry')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(
      $(card, '#calendar-card-day-2026-06-17')!.closest('.day-add-button'),
    );
  });
});

describe('the overdue entry under the filter (670)', () => {
  it('takes a list the filter hides out of its open peek, and closes the peek with the last', async () => {
    const card = await mount(
      { view: 'list', days_to_show: 7, toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    const hide = async (id: string) => {
      (
        card as unknown as {
          _calendarFilter: { showCalendars(ids: string[], shown: boolean): void };
        }
      )._calendarFilter.showCalendars([id], false);
      await play(card);
    };
    $(card, '.todo-entry')!.click();
    await play(card);
    expect(peekRows()).toEqual(['Milk', 'Water the plants']);

    await hide(SHOPPING);
    expect(peekRows()).toEqual(['Water the plants']);
    expect(text($(card, '.todo-entry-count'))).toBe('1');

    // Nothing left it may show: the peek closes, and its entry holds no count for it.
    await hide(CHORES);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
    expect($(card, '.todo-entry')).toBeNull();
  });

  it('turns a peek drawn as a page over a day back to the day once the filter empties it', async () => {
    const card = await mount(
      { view: 'month', toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    const today = $$(card, '.month-day').find((each) => each.classList.contains('today'))!;
    today.focus();
    pressSpace(today);
    await play(card);
    const root = document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!.shadowRoot!;
    const day = text(root.querySelector('#day-panel-day'));
    root.querySelector<HTMLElement>('.day-panel-head .todo-entry')!.click();
    await play(card);
    expect(text(root.querySelector('#day-panel-day'))).toBe('Overdue');
    (
      card as unknown as { _calendarFilter: { showCalendars(ids: string[], shown: boolean): void } }
    )._calendarFilter.showCalendars([CHORES, SHOPPING], false);
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    expect(text(root.querySelector('#day-panel-day'))).toBe(day);
    expect(root.querySelector('.day-panel-back')).toBeNull();
  });

  it('turns a page peek back to the day once the viewer’s conditions hide every row it held (671)', async () => {
    const anna = [{ condition: 'user', users: ['u-anna'] }];
    const card = await mount(
      {
        view: 'month',
        toolbar: { show: true },
        todos: { sidebar: 'closed' },
        todo_lists: [
          { entity: CHORES, visibility: anna },
          { entity: SHOPPING, show_in_calendar: false, visibility: anna },
        ],
      },
      1200,
    );
    const today = $$(card, '.month-day').find((each) => each.classList.contains('today'))!;
    today.focus();
    pressSpace(today);
    await play(card);
    const root = document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!.shadowRoot!;
    const day = text(root.querySelector('#day-panel-day'));
    root.querySelector<HTMLElement>('.day-panel-head .todo-entry')!.click();
    await play(card);
    expect(text(root.querySelector('#day-panel-day'))).toBe('Overdue');
    // Someone else signs in, for whom neither list shows: not "All done", but the day again.
    card.hass = { ...card.hass, user: { id: 'u-ben', is_admin: false } } as never;
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    expect(text(root.querySelector('#day-panel-day'))).toBe(day);
    expect(root.querySelector('.day-panel-back')).toBeNull();
  });

  it('closes the peek from Month’s mark once the filter hides every row it held', async () => {
    const card = await mount({ view: 'month', toolbar: { show: true } }, 1200);
    $(card, '#month-todo-2026-06-17-mark')!.click();
    await play(card);
    expect(peekRows()).toEqual(['Milk', 'Water the plants']);
    (
      card as unknown as { _calendarFilter: { showCalendars(ids: string[], shown: boolean): void } }
    )._calendarFilter.showCalendars([CHORES, SHOPPING], false);
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
    expect($(card, '#month-todo-2026-06-17-mark')).toBeNull();
  });
});

describe('the Day Panel', () => {
  it.each(['day fade', 'peek fade', 'peek back'] as const)(
    'announces a refused check-off in the accessible region after %s',
    async (transition) => {
      const card = await mount({ view: 'month' }, 1200);
      await openToday(card);
      const root = panelRoot()!;
      if (transition !== 'day fade') {
        root.querySelector<HTMLElement>('.day-panel-head .todo-entry')!.click();
        await play(card);
        expect(text(root.querySelector('#day-panel-day'))).toBe('Overdue');
      }
      let refuse: ((reason: unknown) => void) | undefined;
      vi.spyOn(
        card.hass as unknown as { callWS(m: unknown): unknown },
        'callWS',
      ).mockImplementation((message) =>
        (message as { type?: string }).type === 'call_service'
          ? new Promise((_resolve, reject) => (refuse = reject))
          : new Promise(() => {}),
      );
      const ring = root.querySelector<HTMLInputElement>('input.todo-ring')!;
      const title = text(ring.closest('[data-key]')!.querySelector('.todo-title'));
      ring.click();
      await play(card, TODO_GRACE_MS + 500);
      expect(refuse).toBeDefined();
      const message = `${title}: Not saved: Locked`;
      const cardStatus = () => text($(card, '.todo-status'));
      const panelStatus = () => [...root.querySelectorAll('[role="status"]')].map(text);

      if (transition === 'peek back') {
        root.querySelector<HTMLElement>('.day-panel-back')!.click();
        await play(card, 50);
        refuse!({ code: 'service_validation_error', message: 'Locked' });
        await play(card, 50);
        expect(root.querySelector('dialog')?.open).toBe(true);
        expect(panelStatus()).toContain(message);
        expect(cardStatus()).toBe('');
        return;
      }

      const panel = root.querySelector<HTMLElement>('.panel')!;
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => (finish = resolve));
      panel.animate = () => ({ finished, cancel() {} }) as unknown as Animation;
      root.querySelector<HTMLElement>('.day-panel-close')!.click();
      await play(card, 50);
      expect(panel.hasAttribute('inert')).toBe(true);
      refuse!({ code: 'service_validation_error', message: 'Locked' });
      await play(card, 50);
      expect(cardStatus()).toBe('');
      expect(panelStatus()).not.toContain(message);
      finish();
      await play(card);
      expect(root.querySelector('dialog')?.open).not.toBe(true);
      expect(cardStatus()).toBe(message);
    },
  );

  it.each(['a day', 'a peek'] as const)(
    'says in the card a check-off refused once %s it was pressed in has closed',
    async (from) => {
      lists[CHORES] = BUSY;
      const card = await mount(
        from === 'a day'
          ? { view: 'month' }
          : {
              view: 'list',
              days_to_show: 7,
              toolbar: { show: true },
              todos: { sidebar: 'closed' },
            },
        1200,
      );
      // Home Assistant answers the check-off only once the panel has gone, refusing it.
      let refuse: ((reason: unknown) => void) | undefined;
      vi.spyOn(
        card.hass as unknown as { callWS(m: unknown): unknown },
        'callWS',
      ).mockImplementation((message) =>
        (message as { type?: string }).type === 'call_service'
          ? new Promise((_resolve, reject) => (refuse = reject))
          : new Promise(() => {}),
      );
      if (from === 'a day') {
        await openPanelOn(card, '2026-06-18');
      } else {
        $(card, '.todo-entry')!.click();
        await play(card);
      }
      const ring = panelRoot()!.querySelector<HTMLInputElement>(
        from === 'a day' ? '.day-panel-rows input.todo-ring' : '.todo-peek input.todo-ring',
      )!;
      const title = text(ring.closest('[data-key]')!.querySelector('.todo-title'));
      ring.click();
      await play(card, 100);
      vi.advanceTimersByTime(TODO_GRACE_MS + 500);
      await play(card, 100);
      expect(refuse).toBeDefined();
      (card as unknown as { _dayPanel: { close(): void } })._dayPanel.close();
      await play(card);
      expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();

      refuse!({ code: 'service_validation_error', message: 'Locked' });
      await play(card, 100);
      expect(text($(card, '.todo-status'))).toBe(`${title}: Not saved: Locked`);
    },
  );

  it('opens from a wide month’s "+N more" of to-dos, and closes with the layout it came from', async () => {
    lists[CHORES] = BUSY_TUESDAY;
    const card = await mount(
      { view: 'month', toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    todoMoreOf(card, '2026-06-23')!.click();
    await play(card);
    const panel = document.body.querySelector<HTMLElement & { _params?: unknown }>(DAY_PANEL_TAG)!;
    expect(panel.shadowRoot!.querySelector('.day-panel')).not.toBeNull();
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA, BEN],
      todo_lists: LISTS,
      view: 'list',
      days_to_show: 4,
      toolbar: { show: true },
      todos: { sidebar: 'closed' },
    });
    await play(card);
    expect(dayOf(card, '2026-06-17')).not.toBeNull();
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
  });

  it('hands focus down its peek as details close whose row left meanwhile (backlog item 643)', async () => {
    const card = await mount(
      { view: 'list', days_to_show: 7, toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    $(card, '.todo-entry')!.click();
    await play(card);
    expect(peekRows()).toEqual(['Milk', 'Water the plants']);
    const milk = [...panelRoot()!.querySelectorAll<HTMLElement>('.todo-peek .todo-body')][0];
    milk.focus();
    milk.click();
    await play(card);
    const shell = document.body.querySelector<HTMLElement>(EVENT_POPOVER_TAG)!;
    await push(card, SHOPPING, SHOPPING_ITEMS.slice(1));
    expect(peekRows()).toEqual(['Water the plants']);
    shell
      .shadowRoot!.querySelector('dialog')!
      .dispatchEvent(new Event('cancel', { cancelable: true }));
    await play(card, 500);
    const active = panelRoot()!.activeElement as HTMLElement | null;
    expect(text(active?.querySelector('.todo-title'))).toBe('Water the plants');
  });

  it('checks a to-do off in place, and stacks its details above it', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'month' }, 1200);
    const panel = await openPanelOn(card, '2026-06-18');
    const box = panel.shadowRoot!.querySelector<HTMLInputElement>(
      '.day-panel-rows input.todo-ring',
    )!;
    box.click();
    await play(card, 100);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    expect(
      panel.shadowRoot!.querySelector<HTMLInputElement>('.day-panel-rows input.todo-ring')!.checked,
    ).toBe(true);
    vi.advanceTimersByTime(TODO_GRACE_MS + 100);
    const shown: string[] = [];
    card.addEventListener('show-dialog', (ev) =>
      shown.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag),
    );
    panel.shadowRoot!.querySelector<HTMLElement>('.day-panel-rows .todo-body')!.click();
    await play(card);
    expect(shown).toEqual([EVENT_POPOVER_TAG]);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    // The panel takes its stacked details with it.
    const popover = document.body.querySelector<HTMLElement & { _params?: unknown }>(
      EVENT_POPOVER_TAG,
    )!;
    expect(popover._params).toBeDefined();
    (card as unknown as { _dayPanel: { close(): void } })._dayPanel.close();
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
    expect(popover._params).toBeUndefined();
  });

  it('hands focus down its keyed rows when a row leaves after its details have closed (604)', async () => {
    // On a card with lists the panel keeps its rows by their event, so the row deleted leaves with
    // focus in it, whenever its refresh is drawn: here a second after its details closed.
    const card = await mount({ view: 'month', event_tap_action: { action: 'details' } }, 1200);
    const panel = await openPanelOn(card, '2026-06-18');
    const root = panel.shadowRoot!;
    const eventRow = (title: string) =>
      [...root.querySelectorAll<HTMLElement>('.day-panel-rows .event-button')].find((row) =>
        drawnText(row).startsWith(title),
      );
    const deepFocus = () => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active;
    };
    fetchDelay = 1000;
    const deleteFrom = async (title: string) => {
      const row = eventRow(title)!;
      row.focus();
      row.click();
      await play(card, 100);
      const popover = document.body.querySelector<HTMLElement & { _params?: PopoverParams }>(
        EVENT_POPOVER_TAG,
      )!;
      const params = popover._params!;
      expect(params.entry?.summary).toBe(title);
      deletedEvents.add(title);
      params.updated(params.calendarId);
      popover
        .shadowRoot!.querySelector('dialog')!
        .dispatchEvent(new Event('cancel', { cancelable: true }));
      await play(card, 500);
      // Home Assistant puts focus back on the row it opened from, which is still drawn, and the
      // card draws as the refresh begins, rebuilding every row's event.
      row.focus();
      await play(card, 100);
      card.requestUpdate();
      await play(card, 100);
      expect(eventRow(title)).toBe(row);
      expect(deepFocus()).toBe(row);
      await play(card, fetchDelay + 500);
      expect(row.isConnected).toBe(false);
      expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
      return text(deepFocus());
    };
    // The row in its place, then the one before it where it was the last.
    expect(await deleteFrom('Lunch with David')).toMatch(/^\u2068Ben\u2069, Swimming/);
    expect(await deleteFrom('Book club')).toMatch(/^\u2068Ben\u2069, Piano/);
  });

  /** Opens today's Day Panel from a wide month's cell, as Space on it does. */
  const openToday = async (card: Card) => {
    const today = $$(card, '.month-day').find((each) => each.classList.contains('today'))!;
    today.focus();
    pressSpace(today);
    await play(card);
    return document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!;
  };

  it('draws today’s entry in its head, between the title and the close button, and none in its rows (553)', async () => {
    const card = await mount({ view: 'month' }, 1200);
    const root = (await openToday(card)).shadowRoot!;
    const head = root.querySelector('.day-panel-head')!;
    expect([...head.children].map((child) => child.className)).toEqual([
      'day-panel-title',
      'todo-entry todo-entry-date todo-cal todo-target',
      'day-panel-close',
    ]);
    // "⊙ N", its words out of sight and in its name.
    const entry = head.querySelector('.todo-entry')!;
    expect(text(entry.querySelector('.todo-entry-count'))).toBe('2');
    expect(entry.getAttribute('aria-label')).toMatch(/^2 overdue/);
    expect(root.querySelector('.day-panel-rows .todo-entry')).toBeNull();
    card.remove();
    document.body.replaceChildren();
    // Another day's head holds its title and its close button alone.
    lists[CHORES] = BUSY;
    const other = await mount({ view: 'month' }, 1200);
    const thursday = (await openPanelOn(other, '2026-06-18')).shadowRoot!;
    expect(
      [...thursday.querySelector('.day-panel-head')!.children].map((child) => child.className),
    ).toEqual(['day-panel-title', 'day-panel-close']);
  });

  it('turns its entry’s peek as a page of the same panel, its arrow returning to the day (602)', async () => {
    const card = await mount(
      { view: 'month', toolbar: { show: true }, todos: { sidebar: 'closed' } },
      1200,
    );
    const panel = (await openToday(card)) as HTMLElement & { closeDialog(): boolean };
    const root = panel.shadowRoot!;
    const shown = dialogsShown(card);
    const title = () => text(root.querySelector('#day-panel-day'));
    const day = title();
    const entry = () => root.querySelector<HTMLElement>('.day-panel-head .todo-entry')!;
    const turn = async () => {
      entry().click();
      await play(card);
      expect(title()).toBe('Overdue');
    };
    const turnedBack = () => {
      expect(title()).toBe(day);
      expect(root.querySelector('.day-panel-back')).toBeNull();
      expect(root.activeElement).toBe(entry());
      expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    };
    await turn();
    // The same panel, its body the overdue list, its way back named for the day.
    expect(shown).toEqual([]);
    expect(peekRows()).toEqual(['Milk', 'Water the plants']);
    const back = root.querySelector<HTMLElement>('.day-panel-back')!;
    expect(back.getAttribute('aria-label')).toBe('Back, Wed, Jun 17');
    expect(root.activeElement).toBe(back);
    // Its back button and Escape each turn it back, the panel open.
    back.click();
    await play(card);
    turnedBack();
    await turn();
    root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await play(card);
    turnedBack();
    // Close, from the page, closes the panel.
    await turn();
    root.querySelector<HTMLElement>('.day-panel-close')!.click();
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
    expect(shown).toEqual([]);
    // A page navigated to doesn't wait for it, as a Back does (`dialog-back.test.ts`).
    await openToday(card);
    await turn();
    expect(panel.closeDialog()).toBe(true);
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).toBeNull();
  });

  it('opens the sidebar on a Month of 800 px, which narrows beside it and fades in (backlog item 607)', async () => {
    // Every animation asked for, each over at once.
    const asked: Array<{ target: Element; keyframes: Keyframe[] }> = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, keyframes: unknown) {
      asked.push({ target: this, keyframes: keyframes as Keyframe[] });
      return { finished: Promise.resolve(), cancel: () => {} } as unknown as Animation;
    };
    try {
      const card = await mount(
        { view: 'month', toolbar: { show: true }, todos: { sidebar: 'closed' } },
        800,
      );
      expect($(card, '.todos-button')?.getAttribute('aria-expanded')).toBe('false');
      expect($(card, '.month-container.month-narrow')).toBeNull();
      asked.length = 0;
      $(card, '.todos-button')!.click();
      await play(card);
      expect($(card, '.todo-sb')).not.toBeNull();
      expect($(card, '.month-container.month-narrow')).not.toBeNull();
      const calendar = $(card, '.content-container');
      expect(
        asked
          .filter((each) => each.target === calendar)
          .filter((each) => !each.keyframes.some((frame) => 'transform' in frame))
          .map((each) => each.keyframes),
      ).toEqual([[{ opacity: Constants.UI.ARRIVAL_OPACITY }, { opacity: 1 }]]);
    } finally {
      Element.prototype.animate = animate;
    }
  });
});

describe('where details open, an event’s and a to-do’s alike (backlog item 624)', () => {
  /** The row's box, and the box of what is pressed in it: a button inside its accent bar or ring. */
  const ROW = { left: 400, top: 300, right: 720, bottom: 330 };
  const PRESSED = { left: 424, top: 300, right: 720, bottom: 330 };

  /** Where the words end in every row: well before its far edge. */
  const WORDS = 600;

  /**
   * Where details were handed for a press: the row and what is pressed in it given boxes of their
   * own, and its words their line boxes, as happy-dom lays nothing out; then the details closed. A
   * to-do's cell on a day is given a box of its own as well, narrower than its row, which reaches
   * past it with its ring and its wash.
   */
  const anchorFor = async (card: Card, pressed: HTMLElement, row: HTMLElement, dx = 0) => {
    row.getBoundingClientRect = () => new DOMRect(400 + dx, 300, 320, 30);
    if (pressed !== row) {
      pressed.getBoundingClientRect = () => new DOMRect(424 + dx, 300, 296, 30);
    }
    const cell = row.closest<HTMLElement>('.todo-cell');
    if (cell && cell !== row)
      cell.getBoundingClientRect = () => new DOMRect(412 + dx, 300, 308, 30);
    const asked: PopoverParams[] = [];
    const listen = (ev: Event) => {
      const { dialogTag, dialogParams } = (ev as CustomEvent).detail;
      if (dialogTag === EVENT_POPOVER_TAG) asked.push(dialogParams as PopoverParams);
    };
    const real = document.createRange.bind(document);
    const ranges = vi.spyOn(document, 'createRange').mockImplementation(() => {
      const range = real();
      let text = '';
      const select = range.selectNodeContents.bind(range);
      range.selectNodeContents = (node: Node) => {
        text = node.nodeValue?.trim() ?? '';
        select(node);
      };
      range.getClientRects = () =>
        (text ? [new DOMRect(424, 300, WORDS - 424, 30)] : []) as unknown as DOMRectList;
      return range;
    });
    document.addEventListener('show-dialog', listen, true);
    try {
      pressed.click();
      await play(card, 100);
    } finally {
      document.removeEventListener('show-dialog', listen, true);
      ranges.mockRestore();
    }
    document.body
      .querySelector(EVENT_POPOVER_TAG)
      ?.shadowRoot?.querySelector('dialog')
      ?.dispatchEvent(new Event('cancel', { cancelable: true }));
    await play(card, 500);
    expect(asked).toHaveLength(1);
    const { rect, words } = asked[0].anchor ?? {};
    return { rect, words };
  };
  /** Beside the whole row, and beside its words, start to end, where nothing fits beside it. */
  const WHOLE = { rect: ROW, words: { ...ROW, left: 424, right: WORDS } };
  const DETAILS = { event_tap_action: { action: 'details' } };

  it('opens both beside the whole row in the Day Panel, accent bar and ring included', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'month', ...DETAILS }, 1200);
    const root = (await openPanelOn(card, '2026-06-18')).shadowRoot!;
    const event = root.querySelector<HTMLElement>('.day-panel-rows .event-button')!;
    const todo = root.querySelector<HTMLElement>('.day-panel-rows .todo-body')!;
    expect(await anchorFor(card, event, event.closest('td')!)).toEqual(WHOLE);
    expect(await anchorFor(card, todo, todo.closest('.todo-row')!)).toEqual(WHOLE);
  });

  it('opens both beside the whole row in a narrow month’s Day List', async () => {
    const card = await mount({ view: 'month', ...DETAILS }, 375);
    const event = $(card, '.month-day-list-rows .event-button')!;
    const todo = $(card, '.month-day-list-rows .todo-cell .todo-body')!;
    expect(await anchorFor(card, event, event.closest('td')!)).toEqual(WHOLE);
    expect(await anchorFor(card, todo, todo.closest('.todo-row')!)).toEqual(WHOLE);
  });

  it('opens both beside the whole row in Columns', async () => {
    const card = await mount({ view: 'column', days_to_show: 4, ...DETAILS }, 1200);
    const event = $(card, '.event[role="button"]')!;
    const todo = $(card, '.todo-cell .todo-body')!;
    expect(await anchorFor(card, event, event)).toEqual(WHOLE);
    expect(await anchorFor(card, todo, todo.closest<HTMLElement>('.todo-row')!)).toEqual(WHOLE);
  });

  it('opens both centered, beside nothing, where none of the row is in sight', async () => {
    const card = await mount({ view: 'column', days_to_show: 4, ...DETAILS }, 1200);
    const event = $(card, '.event[role="button"]')!;
    const todo = $(card, '.todo-cell .todo-body')!;
    // Past the window's right edge, as a row scrolled out of a list that scrolls sideways is.
    const gone = window.innerWidth;
    expect(await anchorFor(card, event, event, gone)).toEqual({
      rect: undefined,
      words: undefined,
    });
    expect(await anchorFor(card, todo, todo.closest<HTMLElement>('.todo-row')!, gone)).toEqual({
      rect: undefined,
      words: undefined,
    });
  });

  it('opens both beside the whole line in a wide month', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'month', ...DETAILS }, 1200);
    const event = $$(card, '.month-line[role="button"]').find(
      (line) => !line.classList.contains('todo-line') && !line.classList.contains('month-bar'),
    )!;
    const todo = $(card, '#month-todo-2026-06-20-1')!;
    expect(await anchorFor(card, event, event)).toEqual(WHOLE);
    expect(await anchorFor(card, todo, todo)).toEqual(WHOLE);
  });

  it('opens both in List as its events always opened: beside their words, or their tinted box', async () => {
    for (const [tint, rect] of [
      [0, { ...PRESSED, right: WORDS }],
      [20, PRESSED],
    ] as const) {
      const card = await mount(
        { view: 'list', days_to_show: 7, event_background_opacity: tint, ...DETAILS },
        1200,
      );
      const event = $(card, '.day-table .event-button')!;
      const todo = $(card, '.day-table .todo-cell .todo-body')!;
      // happy-dom computes no tint from the card's properties: the event's cell is painted as a
      // browser paints it. A to-do's row is never tinted, and follows the layout's events.
      if (tint) event.closest('td')!.style.backgroundColor = 'rgba(0, 154, 199, 0.2)';
      expect(await anchorFor(card, event, event.closest('td')!)).toEqual({
        rect,
        words: undefined,
      });
      expect(await anchorFor(card, todo, todo.closest('.todo-row')!)).toEqual({
        rect,
        words: undefined,
      });
      card.remove();
    }
  });
});

describe('what stays drawn as a day’s to-dos come and go', () => {
  it.each([
    ['Columns', { ...COLUMNS, days_to_show: 4 }, 900, '.column-day-header .day-opens-apart'],
    ['List', { view: 'list', days_to_show: 4 }, 400, '.date-column .day-opens-apart'],
  ])(
    'keeps today’s focused date as the overdue count comes and goes (%s)',
    async (_name, config, width, selector) => {
      // Nothing on today, nothing overdue: today draws no to-do part at all.
      lists = { [CHORES]: [CHORE_ITEMS[4]], [SHOPPING]: [] };
      const card = await mount({ ...config, day_tap_action: { action: 'add-event' } }, width);
      const today = () =>
        $(card, '#calendar-card-day-2026-06-17')!.closest<HTMLElement>('.day-column, .day-table')!;
      const add = today().querySelector<HTMLElement>(selector)!;
      add.focus();
      expect(card.shadowRoot!.activeElement).toBe(add);
      // Water the plants, due yesterday, is the first overdue to-do: the count comes onto today.
      await push(card, CHORES, [CHORE_ITEMS[4], CHORE_ITEMS[3]]);
      expect(datedEntryOf(today())).not.toBeNull();
      expect(today().querySelector(selector)).toBe(add);
      expect(card.shadowRoot!.activeElement).toBe(add);
      // And goes with it.
      await push(card, CHORES, [CHORE_ITEMS[4]]);
      expect(datedEntryOf(today())).toBeNull();
      expect(today().querySelector(selector)).toBe(add);
      expect(card.shadowRoot!.activeElement).toBe(add);
    },
  );

  // List keeps its focusable parts too, the add button above and its cell; only the box its date's
  // id moves into comes and goes with the count, so the count is not read with each event.
  it('keeps today’s Columns header as the overdue count comes and goes', async () => {
    lists = { [CHORES]: [CHORE_ITEMS[4]], [SHOPPING]: [] };
    const card = await mount({ ...COLUMNS, days_to_show: 4 }, 900);
    const header = () =>
      $(card, '#calendar-card-day-2026-06-17')!.closest<HTMLElement>('.column-day-header')!;
    const before = header();
    const number = before.querySelector('.day');
    await push(card, CHORES, [CHORE_ITEMS[4], CHORE_ITEMS[3]]);
    expect(datedEntryOf(before.closest('.day-column'))).not.toBeNull();
    expect(header()).toBe(before);
    expect(header().querySelector('.day')).toBe(number);
    await push(card, CHORES, [CHORE_ITEMS[4]]);
    expect(datedEntryOf(before.closest('.day-column'))).toBeNull();
    expect(header()).toBe(before);
  });

  // Backlog item 507: the Day List's header was wrapped beside the count while there was one, so
  // its coming and going replaced the header, a focused add button with it.
  it.each([
    ['today', undefined],
    ['another day, today’s count beside it', 'Friday, June 19'],
  ])(
    'keeps a narrow month’s focused Day List header as the overdue count comes and goes (%s)',
    async (_name, selected) => {
      lists = { [CHORES]: [CHORE_ITEMS[4]], [SHOPPING]: [] };
      const card = await mount({ view: 'month', day_tap_action: { action: 'add-event' } }, 375);
      if (selected) {
        $$(card, '.month-day')
          .find((each) => each.getAttribute('aria-label')?.startsWith(selected))!
          .click();
        await play(card);
      }
      const header = () => $(card, '.month-day-list-header > .day-opens-apart')!;
      const count = () => $(card, '.month-day-list .todo-entry');
      const add = header();
      const name = add.querySelector('.month-day-list-date');
      expect(count()).toBeNull();
      add.focus();
      expect(card.shadowRoot!.activeElement).toBe(add);
      // Water the plants, due yesterday, is the first overdue to-do: the count comes beside the day.
      await push(card, CHORES, [CHORE_ITEMS[4], CHORE_ITEMS[3]]);
      expect(text(count()?.querySelector('.todo-entry-words'))).toBe('1 overdue');
      expect(header()).toBe(add);
      expect(add.querySelector('.month-day-list-date')).toBe(name);
      expect(card.shadowRoot!.activeElement).toBe(add);
      // After the header, outside it, before the rows, and read in that order.
      expect(add.contains(count())).toBe(false);
      expect(add.compareDocumentPosition(count()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(
        count()!.compareDocumentPosition($(card, '.month-day-list-rows')!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // Checked off, it goes, and the header stays.
      await push(card, CHORES, [CHORE_ITEMS[4], { ...CHORE_ITEMS[3], status: 'completed' }]);
      expect(count()).toBeNull();
      expect(header()).toBe(add);
      expect(card.shadowRoot!.activeElement).toBe(add);
      // And it comes back, the header still the one focused.
      await push(card, CHORES, [CHORE_ITEMS[4], CHORE_ITEMS[3]]);
      expect(count()).not.toBeNull();
      expect(header()).toBe(add);
      expect(card.shadowRoot!.activeElement).toBe(add);
    },
  );

  const without = (...uids: string[]) =>
    CHORE_ITEMS.filter((item) => !uids.includes((item as { uid: string }).uid));
  const marketDue = pushed('m1', 'Buy flowers', { due: '2026-06-24T12:00:00Z' });

  it('keeps a wide month’s cell, its focus and the Day Panel opened from it', async () => {
    const card = await mount({ view: 'month' }, 1200);
    const cell = () =>
      $$(card, '.month-day').find((each) =>
        each.getAttribute('aria-label')?.startsWith('Tuesday, June 23'),
      )!;
    const before = cell();
    expect(before.getAttribute('aria-label')).toContain('1 to-do');
    before.focus();
    pressSpace(before);
    await play(card);
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
    await push(card, CHORES, without('c7'));
    card.requestUpdate();
    await play(card);
    expect(cell()).toBe(before);
    expect(before.getAttribute('aria-label')).not.toContain('to-do');
    expect((card as unknown as { _dayPanel: unknown })._dayPanel).not.toBeNull();
  });

  it('keeps a focused wide month cell focused as its day gains a to-do', async () => {
    const card = await mount({ view: 'month' }, 1200);
    const cell = $$(card, '.month-day').find((each) =>
      each.getAttribute('aria-label')?.startsWith('Wednesday, June 24'),
    )!;
    cell.focus();
    await push(card, CHORES, [...CHORE_ITEMS, marketDue]);
    expect(cell.isConnected).toBe(true);
    expect(card.shadowRoot!.activeElement).toBe(cell);
  });

  it('keeps a List day’s event rows as the day gains and loses a to-do', async () => {
    const card = await mount({ view: 'list', days_to_show: 14 });
    const market = () =>
      $$(card, 'td.event').find((row) => text(row.querySelector('.event-title')) === 'Market')!;
    const before = market();
    await push(card, CHORES, [...CHORE_ITEMS, marketDue]);
    expect(rowsOf(dayOf(card, '2026-06-24')!)).toEqual(['Market', '○ Buy flowers']);
    expect(market()).toBe(before);
    await push(card, CHORES, CHORE_ITEMS);
    expect(market()).toBe(before);
  });

  it('keeps a Columns day’s event rows as the day gains a to-do', async () => {
    const card = await mount({ ...COLUMNS, days_to_show: 4 }, 900);
    // Friday holds Camp and no to-do.
    const camp = () =>
      $$(card, '.event').find((row) => text(row.querySelector('.event-title')) === 'Camp')!;
    const before = camp();
    await push(card, CHORES, [
      ...CHORE_ITEMS,
      pushed('m2', 'Pack the tent', { due: '2026-06-19' }),
    ]);
    expect(rowsOf(dayOf(card, '2026-06-19')!)).toEqual(['Camp', '○ Pack the tent']);
    expect(camp()).toBe(before);
  });

  it('keeps the Day List’s event rows as the day gains a to-do', async () => {
    // Nothing overdue, so a day with no to-do of its own carries none of today's either.
    lists = { [CHORES]: [CHORE_ITEMS[6]], [SHOPPING]: [] };
    const card = await mount({ view: 'month' }, 375);
    $$(card, '.month-day')
      .find((each) => each.getAttribute('aria-label')?.startsWith('Wednesday, June 24'))!
      .click();
    await play(card);
    const listed = () =>
      $$(card, '.month-day-list-rows td.event').find(
        (row) => text(row.querySelector('.event-title')) === 'Market',
      )!;
    const before = listed();
    expect(before).toBeDefined();
    expect($(card, '.month-day-list-rows .todo-cell')).toBeNull();
    await push(card, CHORES, [CHORE_ITEMS[6], marketDue]);
    expect(text($(card, '.month-day-list-rows .todo-cell .todo-title'))).toBe('Buy flowers');
    expect(listed()).toBe(before);
  });
});

describe('a card without lists, as it drew before them', () => {
  /** Renames an event, refreshes the card's events, and puts the name back after. */
  async function renamed(card: Card, from: string, run: () => Promise<void>): Promise<void> {
    const event = EVENTS.find((each) => each.summary === from)!;
    event.summary = `${from} (moved)`;
    try {
      await (card as unknown as { updateEvents(force?: boolean): Promise<void> }).updateEvents(
        true,
      );
      await play(card);
      await run();
    } finally {
      event.summary = from;
    }
  }

  /** An event's own tap target among rows, by its title. */
  const target = (root: ParentNode, title: string) => {
    const row = [...root.querySelectorAll<HTMLElement>('.event')].find((each) =>
      text(each.querySelector('.event-title')).startsWith(title),
    )!;
    return row.matches('[tabindex]') ? row : row.querySelector<HTMLElement>('[tabindex]')!;
  };

  it('keeps the Day List’s rows by their place, focus with them', async () => {
    const card = await mount({ view: 'month', todo_lists: undefined }, 375);
    const list = () => $(card, '.month-day-list-rows')!;
    const dentist = target(list(), 'Dentist');
    dentist.focus();
    await renamed(card, 'Dentist', async () => {
      expect(target(list(), 'Dentist (moved)')).toBe(dentist);
      expect(card.shadowRoot!.activeElement).toBe(dentist);
    });
  });

  it('keeps the Day Panel’s rows by their place', async () => {
    const card = await mount({ view: 'month', todo_lists: undefined }, 1200);
    const today = $$(card, '.month-day').find((each) => each.classList.contains('today'))!;
    today.focus();
    pressSpace(today);
    await play(card);
    const rows = () =>
      document.body
        .querySelector<HTMLElement>(DAY_PANEL_TAG)!
        .shadowRoot!.querySelector('.day-panel-rows')!;
    const dentist = target(rows(), 'Dentist');
    await renamed(card, 'Dentist', async () => {
      expect(target(rows(), 'Dentist (moved)')).toBe(dentist);
    });
  });

  it.each([
    ['List', { view: 'list', days_to_show: 4, todo_lists: undefined }, 400],
    ['Columns', { ...COLUMNS, days_to_show: 4, todo_lists: undefined }, 900],
  ])(
    'keeps %s’s rows by their calendar, title and place, as before',
    async (_name, config, width) => {
      const card = await mount(config, width);
      const root = card.shadowRoot!;
      const dentist = target(root, 'Dentist');
      const football = target(root, 'Football');
      await renamed(card, 'Dentist', async () => {
        // Keyed by the title as well, a renamed row is drawn anew; another keeps its element.
        expect(target(root, 'Dentist (moved)')).not.toBe(dentist);
        expect(target(root, 'Football')).toBe(football);
      });
    },
  );

  it('keeps an empty day’s notice under List’s lanes by its place as its words change', async () => {
    const config = {
      view: 'list',
      days_to_show: 7,
      lanes: true,
      show_empty_days: true,
      todo_lists: undefined,
    };
    const card = await mount(config, 1200);
    const notice = () => $(card, '.lane-across tr');
    const before = notice();
    expect(before).not.toBeNull();
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA, BEN],
      ...config,
      empty_day_text: 'Nothing on',
    });
    await play(card);
    expect(text(notice())).toContain('Nothing on');
    expect(notice()).toBe(before);
  });
});

describe('the card’s words among a day’s to-dos', () => {
  const LRM = '\u200e';
  const RLM = '\u200f';
  const raw = (card: Card, selector: string) =>
    ($(card, selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const english = { language: 'en' };

  it('keep an English card’s order on a right-to-left dashboard', async () => {
    lists[CHORES] = BUSY;
    const he = { language: 'he', isRTL: true };
    const list = await mount({ ...english, view: 'list', days_to_show: 3 }, 400, he);
    expect(raw(list, '.todo-entry-words')).toBe(`${LRM}2 overdue${LRM}`);
    const recycling = detailsOf(list, 'Take out the recycling');
    expect(recycling.querySelector('.todo-title')!.getAttribute('dir')).toBe('auto');
    expect(recycling.querySelector('.todo-meta')?.textContent).toBe(`${LRM}18:00${LRM}`);
    list.remove();
    const wide = await mount({ ...english, view: 'month' }, 1200, he);
    expect(raw(wide, '.month-more.todo-cal')).toMatch(new RegExp(`^${LRM}\\+\\d+ more${LRM}$`));
    wide.remove();
    const narrow = await mount({ ...english, view: 'month' }, 375, he);
    $$(narrow, '.month-day')
      .find((each) => each.getAttribute('aria-label')?.startsWith('Friday, June 19'))!
      .click();
    await play(narrow);
    expect(raw(narrow, '.todo-dl-today-word')).toBe(`${LRM}Today${LRM} ·`);
  });

  it('keep a Hebrew card’s order on a left-to-right dashboard', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ language: 'he', view: 'list', days_to_show: 3 }, 400, {
      language: 'en',
      isRTL: false,
    });
    const words = raw(card, '.todo-entry-words');
    expect(words.startsWith(RLM) && words.endsWith(RLM)).toBe(true);
    card.remove();
    const wide = await mount({ language: 'he', view: 'month' }, 1200, {
      language: 'en',
      isRTL: false,
    });
    expect(raw(wide, '.month-more.todo-cal')).toMatch(new RegExp(`^${RLM}עוד \\+\\d+${RLM}$`));
  });

  it('carry no mark where the dashboard runs the card’s way', async () => {
    const card = await mount({ ...english, view: 'list', days_to_show: 3 }, 400, {
      language: 'en',
      isRTL: false,
    });
    expect(raw(card, '.todo-entry-words')).toBe('2 overdue');
  });
});

describe('a to-do’s 12-hour time on a right-to-left dashboard', () => {
  // On a right-to-left line "9:00 AM" after a right-to-left word read "AM 9:00": the digits and
  // the day period went to opposite sides of the space between them. Each reading is laid out as
  // an event row's is (`isolateClockReadings`), its space a no-break one, in an isolate. Hebrew
  // writes AM and PM, the reproduction; Arabic writes its own period, ص and م.
  const READING = /\d{1,2}:\d{2}[ \u00a0](?:AM|PM|ص|م)/g;
  /** Every drawn text node in the card's to-dos, a hidden description or label left out. */
  const drawnTexts = (card: Card) => {
    const texts: string[] = [];
    const walker = document.createTreeWalker(card.shadowRoot!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent?.closest('[class*="todo"]')) continue;
      if (parent.closest('[hidden], .todo-visually-hidden')) continue;
      texts.push(node.textContent ?? '');
    }
    return texts;
  };

  // A case per layout: five cards in one came within its time limit on a slow runner.
  it.each(
    ['he', 'ar'].flatMap((language) =>
      ['list', 'column', 'grid', 'month', 'todos'].map((view) => [language, view]),
    ),
  )('reads whole in %s, in %s', async (language, view) => {
    lists[CHORES] = BUSY;
    const card = await mount({ language, view, time_24h: false, days_to_show: 3 }, 1200, {
      language,
      isRTL: true,
    });
    let found = 0;
    for (const text of drawnTexts(card)) {
      for (const match of text.matchAll(READING)) {
        expect(match[0]).toContain('\u00a0');
        expect(text[match.index! - 1], match[0]).toBe('\u2068');
        found++;
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('what a card without dated to-dos draws', () => {
  it('draws every layout as it does without lists', async () => {
    nothingOnDays();
    const card = await mount({ view: 'list', days_to_show: 7 });
    expect($$(card, '.todo-cal, .todo-cell')).toEqual([]);
  });
});

describe('the day line (backlog item 493)', () => {
  const card$ = (card: Card) => $(card, 'ha-card')!;
  const drawsLine = (card: Card) => card$(card).classList.contains('day-line');

  /** A card's setup with these lists, as `setConfig` resolves it. */
  const setupOf = (todoLists?: unknown) =>
    TodoConfig.resolveTodoSetup({}, {
      ...Config.DEFAULT_CONFIG,
      entities: [ANNA],
      todo_lists: todoLists,
    } as unknown as Types.Config);

  it('is drawn per card in List and Columns where a list shows on days, and only with lists', () => {
    const on = setupOf([CHORES, { entity: SHOPPING, show_in_calendar: false }]);
    const off = setupOf([{ entity: CHORES, show_in_calendar: false }]);
    const none = setupOf(undefined);
    const draws = (raw: Record<string, unknown>, view: Types.EffectiveView, setup = on) =>
      DayLine.drawsDayLine(raw, view, setup);
    expect(VIEWS_DRAWN(draws, {})).toEqual(['list', 'column']);
    // `auto` reads whether any list shows on days; `true` draws it whatever they say.
    expect(VIEWS_DRAWN((raw, view) => draws(raw, view, off), {})).toEqual([]);
    expect(VIEWS_DRAWN((raw, view) => draws(raw, view, off), { day_line: true })).toEqual([
      'list',
      'column',
    ]);
    expect(VIEWS_DRAWN(draws, { day_line: false })).toEqual([]);
    // A card without lists never draws it, whatever it writes.
    expect(VIEWS_DRAWN((raw, view) => draws(raw, view, none), { day_line: true })).toEqual([]);
    // A layout's own value wins over the top level's; a value the card does not read is unwritten.
    expect(VIEWS_DRAWN(draws, { day_line: false, list: { day_line: true } })).toEqual(['list']);
    expect(VIEWS_DRAWN(draws, { day_line: true, column: { day_line: false } })).toEqual(['list']);
    expect(VIEWS_DRAWN(draws, { day_line: false, column: { day_line: 'yes' } })).toEqual([]);
    expect(VIEWS_DRAWN((raw, view) => draws(raw, view, off), { day_line: 'on' })).toEqual([]);
  });

  it('draws on a day of events alone too, and not with day_line: false', async () => {
    const card = await mount({ view: 'list', days_to_show: 7 });
    expect(drawsLine(card)).toBe(true);
    // Friday holds Camp alone: its date is a heading as every day's is, with the line or without.
    const friday = dayOf(card, '2026-06-19')!;
    expect(rowsOf(friday)).toEqual(['Camp']);
    expect(friday.querySelector('.day-heading')).not.toBeNull();
    expect($$(card, '.day-heading')).toHaveLength($$(card, '.day-table').length);
    card.remove();
    const off = await mount({ view: 'list', days_to_show: 7, day_line: false });
    expect(drawsLine(off)).toBe(false);
    expect($$(off, '.day-heading')).toHaveLength($$(off, '.day-table').length);
    const grid = await mount({ view: 'grid', days_to_show: 3 }, 900);
    expect(drawsLine(grid)).toBe(false);
  });

  it('draws a line whose layout tints its events in its stem form, at the top level or its own (539, 553)', async () => {
    /** The card's classes for the line, after mounting with these options. */
    const marks = async (config: Record<string, unknown>, width?: number) => {
      const card = await mount({ days_to_show: 3, ...config }, width);
      const classes = [...card$(card).classList].filter((each) =>
        ['day-line', 'day-stems', 'events-tinted'].includes(each),
      );
      card.remove();
      return classes;
    };
    expect(await marks({ view: 'list', event_background_opacity: 20 })).toEqual([
      'day-line',
      'day-stems',
      'events-tinted',
    ]);
    expect(await marks({ view: 'column', column: { event_background_opacity: 20 } }, 1200)).toEqual(
      ['day-line', 'day-stems', 'events-tinted'],
    );
    // Another layout's tint is not this one's.
    expect(await marks({ view: 'list', column: { event_background_opacity: 20 } })).toEqual([
      'day-line',
    ]);
    expect(await marks({ view: 'list' })).toEqual(['day-line']);
    // Without the line only the tint is marked, as on every card whose List or Columns events
    // are tinted (backlog item 870); a layout that draws neither marks nothing.
    expect(await marks({ view: 'list', day_line: false, event_background_opacity: 20 })).toEqual([
      'events-tinted',
    ]);
    expect(await marks({ view: 'grid', event_background_opacity: 20 }, 900)).toEqual([]);
  });

  it('brings the date to the top and the indicator by the date, where neither is written', async () => {
    const style = (card: Card) =>
      card$(card).style.getPropertyValue('--calendar-card-date-column-vertical-alignment');
    const anchor = (card: Card) =>
      $(card, '.date-column > .day-anchor > .today-indicator-container');
    const plain = await mount({ view: 'list', days_to_show: 3, today_indicator: 'dot' });
    expect(style(plain)).toBe('top');
    expect(anchor(plain)).not.toBeNull();
    // The date stays a heading inside the box, the indicator after it.
    expect($(plain, '.day-anchor > .day-heading')).not.toBeNull();
    plain.remove();
    // Written, either is drawn as written; in a layout's block as well.
    const written = await mount({
      view: 'list',
      days_to_show: 3,
      today_indicator: 'dot',
      today_indicator_position: '15% 50%',
      list: { date_vertical_alignment: 'middle' },
    });
    expect(style(written)).toBe('middle');
    expect(anchor(written)).toBeNull();
    expect($(written, '.date-column > .today-indicator-container')).not.toBeNull();
    written.remove();
    const top = await mount({ view: 'list', days_to_show: 3, date_vertical_alignment: 'middle' });
    expect(style(top)).toBe('middle');
    top.remove();
    const without = await mount({
      view: 'list',
      days_to_show: 3,
      today_indicator: 'dot',
      day_line: false,
    });
    expect(style(without)).toBe('middle');
    expect(anchor(without)).toBeNull();
  });

  it('leaves room beside the paired date only where the Day Line anchors the top-aligned dot', async () => {
    const config = {
      view: 'list',
      days_to_show: 3,
      today_indicator: 'dot',
      secondary_calendar: 'hebrew',
    };
    const anchored = await mount(config);
    expect($(anchored, '.day-anchor .list-date-line.paired-marker')).not.toBeNull();
    expect($(anchored, '.day-anchor ha-icon.today-indicator')?.getAttribute('style')).toContain(
      'inset-inline-start:15%',
    );
    expect($$(anchored, '.list-date-line.paired-marker')).toHaveLength(1);
    anchored.remove();

    const unanchored = await mount({ ...config, today_indicator_position: '15% 50%' });
    expect($(unanchored, '.list-date-line .secondary-date')).not.toBeNull();
    expect($(unanchored, '.list-date-line.paired-marker')).toBeNull();
  });

  it('lets the anchored marker shift inside the lane date cell only where a date pair is drawn', async () => {
    const config = {
      view: 'list',
      list: { lanes: true },
      days_to_show: 3,
      today_indicator: 'dot',
      today_indicator_size: '10px',
    };
    const laneDate = '.lane-matrix > .lane-day > .date-column';
    const anchor = `${laneDate} > .day-anchor`;
    const icon = `${anchor} > .today-indicator-container > .today-indicator`;
    const rules = cssDeclarations(cardStyles.cssText);
    const shift = rules
      .filter(
        ({ property, value }) =>
          property === 'margin-inline-start' && value.includes('--date-marker-edge'),
      )
      .flatMap(({ selectors }) => selectors)
      .join(', ');
    expect(shift).not.toBe('');
    const declared = (selector: string, key: string) =>
      rules.find(({ selectors, property }) => selectors.includes(selector) && property === key)
        ?.value;
    expect(declared(laneDate, '--date-pad-start')).toBe('16px');
    expect(declared(laneDate, '--date-anchor-edge')).toBe(
      'calc(var(--day-anchor-start, 8px) - var(--date-pad-start))',
    );
    expect(declared(anchor, '--date-marker-edge')).toBe('var(--date-anchor-edge)');
    const paired = await mount({ ...config, secondary_calendar: 'hebrew' });
    expect($(paired, icon)?.matches(shift)).toBe(true);
    paired.remove();

    const unpaired = await mount(config);
    expect($(unpaired, icon)?.matches(shift)).toBe(false);
  });

  it('gives tinted events a 4px gap where event_gap is unwritten, to-dos with them', async () => {
    const gap = (card: Card) => card$(card).style.getPropertyValue('--calendar-card-event-gap');
    const tinted = await mount({ view: 'list', days_to_show: 3, event_background_opacity: 20 });
    expect(gap(tinted)).toBe('4px');
    const today = dayOf(tinted, '2026-06-17')!;
    expect(today.classList.contains('with-event-gap')).toBe(true);
    // A gap row between every two rows, a to-do's included.
    expect(today.querySelectorAll('.event-gap-row')).toHaveLength(rowsOf(today).length - 1);
    tinted.remove();
    for (const config of [
      { event_background_opacity: 20, event_gap: '0px' },
      { event_background_opacity: 20, column: { event_gap: '0px' }, view: 'column' },
      { event_background_opacity: 0 },
      { event_background_opacity: 20, day_line: false },
    ]) {
      const card = await mount({ view: 'list', days_to_show: 3, ...config }, 900);
      expect(gap(card)).toBe('');
      expect($$(card, '.with-event-gap')).toEqual([]);
      card.remove();
    }
  });

  it('ends a run of events at a to-do, as a day’s edge does', async () => {
    for (const config of [{ view: 'list' }, COLUMNS]) {
      const card = await mount({ ...config, days_to_show: 3 }, 900);
      const today = dayOf(card, '2026-06-17')!;
      expect(rowsOf(today)).toEqual([
        '○ Call the dentist',
        '○ Empty the dishwasher',
        'Dentist',
        'Football',
        '○ Take out the recycling',
      ]);
      const run = (title: string) => {
        const event = [...today.querySelectorAll('.event:not(.todo-cell)')].find(
          (each) => text(each.querySelector('.event-title')) === title,
        )!;
        return ['event-run-start', 'event-run-end'].filter((name) =>
          event.classList.contains(name),
        );
      };
      expect(run('Dentist')).toEqual(['event-run-start']);
      expect(run('Football')).toEqual(['event-run-end']);
      // The line ends at the day's last item.
      expect(
        [...today.querySelectorAll('.todo-item-last')].map((each) =>
          text(each.querySelector('.todo-title')),
        ),
      ).toEqual(['Take out the recycling']);
      card.remove();
    }
  });

  it('ends at a busy day’s last to-do, every one of them drawn', async () => {
    // Saturday: ten to-dos, all drawn (backlog item 524).
    lists[CHORES] = Array.from({ length: 10 }, (_, at) =>
      pushed(`s${at}`, `Errand ${at + 1}`, { due: '2026-06-20' }),
    );
    const card = await mount({ view: 'list', days_to_show: 4 });
    const saturday = dayOf(card, '2026-06-20')!;
    const rows = rowsOf(saturday);
    expect(rows.filter((row) => row.startsWith('○'))).toHaveLength(10);
    const ends = [...saturday.querySelectorAll('.todo-item-last')];
    expect(ends).toHaveLength(1);
    expect(`○ ${text(ends[0].querySelector('.todo-title'))}`).toBe(rows[rows.length - 1]);
  });

  it('makes each List date and each Columns date a heading naming its day', async () => {
    const list = await mount({ view: 'list', days_to_show: 3 });
    const date = $(list, '#calendar-card-day-2026-06-17')!;
    expect(text(date)).toBe('Wed 17 Jun');
    // The heading is named by the whole date, and the button in it by what it does.
    const heading = date.closest<HTMLElement>('.day-heading')!;
    expect(heading.getAttribute('role')).toBe('heading');
    expect(heading.getAttribute('aria-level')).toBe('2');
    expect(heading.getAttribute('aria-label')).toBe('Wednesday, June 17');
    expect(heading.hasAttribute('aria-labelledby')).toBe(false);
    expect(heading.hasAttribute('id')).toBe(false);
    const button = heading.querySelector('[role="button"]')!;
    expect(button.contains(date)).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Open Day, Wednesday, June 17, 2026');
    // The overdue count stays out of the heading, after it in the date cell.
    expect(heading.closest('td')!.querySelector('.todo-entry-date')).not.toBeNull();
    expect(heading.querySelector('.todo-entry-date')).toBeNull();
    list.remove();
    const columns = await mount({ ...COLUMNS, days_to_show: 3 }, 900);
    const days = $$(columns, '.day-column');
    expect(days.length).toBeGreaterThan(1);
    for (const day of days) {
      const headings = day.querySelectorAll('[role="heading"]');
      expect(headings).toHaveLength(1);
      expect(headings[0].getAttribute('aria-level')).toBe('2');
      expect(headings[0].getAttribute('aria-label')).toMatch(/^\w+day, June \d+$/);
      const opens = headings[0].querySelector('[role="button"]')!;
      expect(opens.getAttribute('aria-label')).toMatch(/^Open Day, /);
    }
    // It has no box of its own, so the header is laid out as the day's own child.
    const rules = columns
      .shadowRoot!.adoptedStyleSheets.flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[])
      .filter((rule) => rule.selectorText === '.column-day-heading');
    expect(rules.map((rule) => rule.style.display)).toEqual(['contents']);
  });

  it.each([
    ['no button', 'none'],
    ['a button in the day’s own', 'add-event'],
  ])('keeps them headings where a date is %s', async (_name, action) => {
    const over = { days_to_show: 3, day_tap_action: { action } };
    const list = await mount({ view: 'list', ...over });
    expect($$(list, '.day-heading[role="heading"]')).toHaveLength($$(list, '.day-table').length);
    list.remove();
    const columns = await mount({ ...COLUMNS, ...over }, 900);
    const headings = $$(columns, '.day-column [role="heading"][aria-level="2"]');
    expect(headings).toHaveLength($$(columns, '.day-column').length);
    for (const each of headings) {
      expect(each.querySelector('[role="button"]') !== null).toBe(action !== 'none');
      expect(each.getAttribute('aria-label')).toMatch(/^\w+day, June \d+$/);
      // With no button in it, it says the weather beside the date too, and names itself first.
      const by = each.getAttribute('aria-labelledby');
      expect(by).toBe(action === 'none' ? `${each.id} ${each.id}-weather` : null);
    }
  });
});

/** The layouts in which a rule draws the line for a configuration as written. */
function VIEWS_DRAWN(
  draws: (raw: Record<string, unknown>, view: Types.EffectiveView) => boolean,
  raw: Record<string, unknown>,
): Types.EffectiveView[] {
  return (['list', 'column', 'grid', 'month'] as const).filter((view) => draws(raw, view));
}

describe('the records of each layout', () => {
  it.each([
    ['list', { view: 'list', days_to_show: 7 }, 400],
    ['list-latest-first', { view: 'list', days_to_show: 7, event_order: 'latest_first' }, 400],
    ['columns', { ...COLUMNS, days_to_show: 4 }, 900],
    ['list-lanes', { view: 'list', days_to_show: 4, lanes: true }, 900],
    ['columns-lanes', { ...COLUMNS, days_to_show: 3, lanes: true }, 1200],
    ['month-wide', { view: 'month' }, 1200],
    ['month-narrow-day-list', { view: 'month' }, 375],
  ])('records %s', async (name, config, width) => {
    lists[CHORES] = BUSY;
    const card = await mount(config, width);
    await expect(`# ${name}\n${region(card)}\n`).toMatchFileSnapshot(
      `./__snapshots__/todo-projection/${name}.txt`,
    );
  });

  it('records the Day Panel', async () => {
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'month' }, 1200);
    const panel = await openPanelOn(card, '2026-06-18');
    await expect(
      `# day-panel\n${declarations(serializeNodes([panel.shadowRoot!.querySelector('.day-panel')!]))}\n`,
    ).toMatchFileSnapshot('./__snapshots__/todo-projection/day-panel.txt');
  });
});

describe('what the to-do stylesheet keeps', () => {
  const titleClamp = '.todo-cell .todo-title:where(:not(.todo-title-split))';
  /**
   * The to-do stylesheet's rules, each with the at-rules it sits in and its declarations as
   * written: happy-dom computes no container query and no line clamp, so these are read by value.
   */
  const rules = (sheet: string = todoStyles(css).cssText) => {
    const source = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    const out: Array<{ at: string; selector: string; declarations: string[] }> = [];
    const within: string[] = [];
    let start = 0;
    for (let at = 0; at < source.length; at += 1) {
      if (source[at] === '}') {
        within.pop();
        start = at + 1;
      } else if (source[at] === '{') {
        const prelude = source.slice(start, at).trim().replace(/\s+/g, ' ');
        if (prelude.startsWith('@')) {
          within.push(prelude);
          start = at + 1;
          continue;
        }
        const end = source.indexOf('}', at);
        const declarations = source
          .slice(at + 1, end)
          .split(';')
          .map((each) => each.trim().replace(/\s+/g, ' '))
          .filter(Boolean);
        for (const selector of prelude.split(',')) {
          out.push({ at: within.join(' '), selector: selector.trim(), declarations });
        }
        at = end;
        start = end + 1;
      }
    }
    return out;
  };

  it('marks an overdue to-do by its title’s ink alone, and a completed one as done, on every surface (A33)', () => {
    const all = rules();
    const of = (selector: string, at = '') =>
      all
        .filter((rule) => rule.selector === selector && rule.at === at)
        .map((rule) => rule.declarations);
    // No mark is drawn, so nothing styles one, and no row lays a mark out alone.
    expect(
      all.filter((rule) =>
        /todo-overdue-glyph|todo-mark-only|todo-line-bang|todo-line-clock/.test(rule.selector),
      ),
    ).toEqual([]);
    // An open to-do on a past day: its title in the overdue ink in every layout, its time not.
    const overdueInk = ['color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink))'];
    for (const title of [
      '.day-table td.todo-cell .todo-overdue .todo-title',
      '.month-day-table td.todo-cell .todo-overdue .todo-title',
      '.column-events > .todo-cell .todo-overdue .todo-title',
      '.todo-line.todo-overdue .month-line-title',
      '.todo-grid-pill.todo-overdue .todo-grid-title',
      '.todo-grid-marker.todo-overdue .todo-grid-title',
    ]) {
      expect(of(title)).toEqual([overdueInk]);
    }
    expect(
      all.filter((rule) => /todo-cell.*todo-overdue.*(todo-meta|\.time)/.test(rule.selector)),
    ).toEqual([]);
    // A completed one's title in the done ink, the secondary ink at 60%, wherever it is drawn:
    // the To-dos view and the sidebar (the first) as the calendar's days.
    const doneInk = ['color: var(--calendar-card-todo-completed-ink, var(--todo-done-ink))'];
    for (const title of [
      '.todo-completed .todo-title',
      '.day-table td.todo-cell .todo-completed .todo-title',
      '.todo-line.todo-completed .month-line-title',
      '.todo-grid-pill.todo-completed',
    ]) {
      expect(of(title)).toEqual([doneInk]);
    }
    for (const surface of ['.todo-surface', '.todo-panel', '.todo-cal']) {
      expect(of(surface).flat()).toContain(
        '--todo-done-ink: color-mix(in srgb, var(--secondary-text-color) 60%, transparent)',
      );
      expect(of(surface, '@supports not (color: color-mix(in srgb, red, blue))').flat()).toContain(
        '--todo-done-ink: var(--secondary-text-color)',
      );
    }
    // Its ring and check half its owner's color, half gray, taken where the row sets its color;
    // plain where the browser cannot mix, and the system's own colors in forced colors.
    expect(of('.todo-completed')).toEqual([
      [
        '--todo-done-ring: color-mix( in srgb, var(--calendar-card-todo-ring, var(--primary-color)) 50%, var(--secondary-text-color) )',
      ],
    ]);
    // A Columns row too narrow for its check draws the ring itself, in the same mix.
    expect(
      all
        .filter(
          (rule) =>
            rule.selector === '.todo-cell .todo-completed .todo-body::before' &&
            rule.at === '@container todo-cell (width < 140px)',
        )
        .flatMap((rule) => rule.declarations),
    ).toContain(
      'background: var(--todo-done-ring, var(--calendar-card-todo-ring, var(--primary-color)))',
    );
    expect(of('.todo-completed', '@supports not (color: color-mix(in srgb, red, blue))')).toEqual([
      ['--todo-done-ring: var(--calendar-card-todo-ring, var(--primary-color))'],
    ]);
    for (const ring of ['.todo-completed .todo-ring', '.todo-completed .todo-line-ring']) {
      expect(of(ring)).toEqual([['border-color: var(--todo-done-ring)']]);
    }
    const checks = [
      '.todo-completed input.todo-ring::before',
      '.todo-completed .todo-ring.done::before',
      '.todo-completed .todo-line-ring.done::before',
    ];
    for (const check of checks) {
      expect(of(check)).toEqual([['background: var(--todo-done-ring)']]);
      expect(of(check, '@media (forced-colors: active)')).toEqual([
        ['forced-color-adjust: none', 'background: Highlight'],
      ]);
    }
    // Its avatar and faces as a hidden chip's face; a stack fades as one.
    for (const face of [
      '.todo-completed .ccp-avatar',
      '.todo-completed .todo-face',
      '.todo-completed .todo-slot-stack',
      '.todo-completed .todo-faces-stack',
    ]) {
      expect(of(face)).toEqual([['filter: grayscale(1)', 'opacity: 0.6']]);
    }
    for (const face of [
      '.todo-completed .todo-slot-stack > .ccp-avatar',
      '.todo-completed .todo-faces-stack > .todo-face',
    ]) {
      expect(of(face)).toEqual([['filter: none', 'opacity: 1']]);
    }
  });

  it('backs a ring on a panel’s glass with the glass as it shows over the card (backlog item 513)', () => {
    const all = rules();
    const of = (selector: string, at = '') =>
      all
        .filter((rule) => rule.selector === selector && rule.at === at)
        .flatMap((rule) => rule.declarations);
    const layers = [
      'var(--todo-ring-tint, transparent)',
      'var(--pop-bg)',
      'var(--todo-ring-dim)',
      'var(--todo-ring-ground)',
    ];
    for (const palette of ['light', 'dark']) {
      // Inside and for 2px around, the cell's tint over the glass over a sheet's dim over the card,
      // and Canvas under all of it, so the backing is opaque whatever the theme's card is.
      expect(of(`dialog.${palette} .todo-ring`)).toEqual([
        `background: ${layers.map((layer) => `linear-gradient(${layer} 0 0)`).join(', ')} Canvas`,
        `box-shadow: ${[...layers, 'Canvas'].map((layer) => `0 0 0 2px ${layer}`).join(', ')}`,
      ]);
      expect(of(`dialog.${palette}`)).toEqual([
        '--todo-ring-dim: transparent',
        '--todo-ring-ground: var(--ha-card-background, var(--card-background-color, Canvas))',
      ]);
      expect(of(`dialog.${palette} .cell`)).toEqual(['--todo-ring-tint: var(--cell)']);
      // Under a real pointer only, as the cell's own hover is (backlog item 558).
      expect(of(`dialog.${palette} .cell:hover`, '@media (hover: hover)')).toEqual([
        '--todo-ring-tint: var(--cell-hover)',
      ]);
      expect(of(`dialog.sheet.${palette}`)).toEqual([
        `--todo-ring-dim: ${/dialog\.sheet::backdrop\s*\{\s*background:\s*([^;]+);/.exec(shellStyles.cssText)![1]}`,
      ]);
      // The system's colors replace the glass in forced colors, where the ring needs none.
      expect(of(`dialog.${palette} .todo-ring`, '@media (forced-colors: active)')).toEqual([
        'background: none',
      ]);
      // What it layers is the shell's own glass and cells, in each palette.
      const block = new RegExp(`\\.${palette}\\s*\\{([^}]*)\\}`).exec(
        shellStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, ''),
      )![1];
      for (const name of ['pop-bg', 'cell', 'cell-hover']) {
        expect(block, `${palette} --${name}`).toMatch(new RegExp(`--${name}:\\s*rgba\\(`));
      }
    }
  });

  it('draws the day line in segments on the bar’s axis, at its width, meeting every ring', () => {
    const all = rules();
    const of = (selector: string) =>
      all
        .filter((rule) => rule.selector === selector && rule.at === '')
        .map((rule) => rule.declarations);
    // List's days, the Day Panel's and the Day List's table (backlog item 519), Columns' days.
    const tables = ['.day-line .day-table td', '.day-line .month-day-table td'];
    const segments = [
      ...tables.map((table) => `${table}.event:not(.todo-cell):not(.event-first)::before`),
      '.day-line .column-events > .event:not(.event-first)::before',
      ...tables.map((table) => `${table}.todo-cell-todo:not(.event-first)::before`),
      '.day-line .column-events > .todo-cell-todo:not(.event-first)::before',
      ...tables.map((table) => `${table}.todo-cell-todo:not(.todo-item-last)::after`),
      '.day-line .column-events > .todo-cell-todo:not(.todo-item-last)::after',
    ];
    for (const selector of segments) {
      // Where the bar is, as wide, in the line's color, never in the pointer's way.
      expect(of(selector)[0]).toEqual([
        "content: ''",
        'position: absolute',
        'inset-inline-start: var(--calendar-card-event-accent-bar-inset, 0px)',
        'inline-size: 0',
        'border-inline-start: var(--calendar-card-line-width-vertical) solid var(--day-line-color)',
        'font-size: var(--calendar-card-font-size-event, inherit)',
        'pointer-events: none',
      ]);
    }
    for (const selector of segments.slice(0, 3)) {
      // Above an event, only across the gap before it: its bar is the line on its own height.
      expect(of(selector)[1]).toEqual([
        'inset-block-start: calc(-1 * var(--day-line-gap, 0px))',
        'block-size: var(--day-line-gap, 0px)',
      ]);
    }
    // Beside a to-do, from the gap before it down to the ring's own top, and from its own bottom
    // (backlog item 521), less and plus the gap at the ring: the ring is the segments' anchor, so
    // they meet it alike whatever the font. Where anchors are not read, the ring's box in the
    // event's font stands in.
    for (const selector of segments.slice(3, 6)) {
      expect(of(selector)[1]).toEqual([
        'position-anchor: --todo-day-ring',
        'inset-block: calc(-1 * var(--day-line-gap, 0px)) calc(100% - var(--day-line-ring-top) + var(--day-line-ring-gap))',
        'inset-block-end: calc( anchor(top, calc(100% - var(--day-line-ring-top))) + var(--day-line-ring-gap) )',
      ]);
    }
    for (const selector of segments.slice(6)) {
      expect(of(selector)[1]).toEqual([
        'position-anchor: --todo-day-ring',
        'inset-block: calc(var(--day-line-ring-end) + var(--day-line-ring-gap)) 0',
        'inset-block-start: calc(anchor(bottom, var(--day-line-ring-end)) + var(--day-line-ring-gap))',
      ]);
    }
    // Every ring a day line passes is that anchor, a narrow Columns row's drawn ring too.
    for (const selector of [
      ...tables.map((table) => `${table}.todo-cell .todo-ring`),
      '.day-line .column-events > .todo-cell .todo-ring',
    ]) {
      expect(of(selector)).toEqual([
        ['anchor-name: var(--calendar-card-moving-anchor, --todo-day-ring)'],
      ]);
    }
    expect(
      all.find(
        (rule) =>
          rule.at === '@container todo-cell (width < 140px)' &&
          rule.selector === '.day-line .todo-cell .todo-body::before' &&
          rule.declarations.includes(
            'anchor-name: var(--calendar-card-moving-anchor, --todo-day-ring)',
          ),
      ),
    ).toBeDefined();
    // That ring is smaller, and so is the box that stands in for it, or the line would jump there as its
    // day begins to move (backlog item 1168).
    for (const end of ['::before', '::after']) {
      const narrow = all.find(
        (rule) =>
          rule.at === '@container todo-cell (width < 140px)' &&
          rule.selector === `.day-line .todo-cell${end}`,
      );
      expect(narrow?.declarations).toEqual([
        '--day-line-ring-top: calc( var(--calendar-card-event-spacing, 4px) + 0.34em - var(--todo-ink-shift, 0em) )',
        '--day-line-ring-end: calc( var(--calendar-card-event-spacing, 4px) + 1.19em - var(--todo-ink-shift, 0em) )',
      ]);
    }
    // It meets the ring, above and below (backlog item 553); the stand-in box is the ring's:
    // 1.15em from 0.225em down, raised with its text by the row's ink shift (backlog item 561).
    // The line is 20% of the text color (backlog item 538), and a gray at a third without
    // color-mix().
    expect(of('.day-line')[0]).toEqual([
      '--day-line-color: var( --calendar-card-day-line-color, color-mix(in srgb, var(--primary-text-color) 20%, transparent) )',
      '--day-line-ring-gap: 0px',
    ]);
    // It steps back clear of the focus ring's outline while that shows, round at that end; where
    // that leaves the segment above a ring no length, the row before's ends round in its place.
    expect(of('.day-line .todo-cell-todo:has(.todo-ring:focus-visible)')).toEqual([
      ['--day-line-ring-gap: 5px'],
    ]);
    expect(of('.day-line .todo-cell-todo:has(.todo-ring:focus-visible)::before')).toEqual([
      ['border-end-start-radius: 999px', 'border-end-end-radius: 999px'],
    ]);
    expect(of('.day-line .todo-cell-todo:has(.todo-ring:focus-visible)::after')).toEqual([
      ['border-start-start-radius: 999px', 'border-start-end-radius: 999px'],
    ]);
    for (const selector of [
      ...tables.map(
        (table) =>
          `${table.slice(0, -3)} tr:has(+ tr > td.todo-cell-todo .todo-ring:focus-visible) > td.todo-cell-todo::after`,
      ),
      '.day-line .column-events > .todo-cell-todo:has(+ .todo-cell-todo .todo-ring:focus-visible)::after',
    ]) {
      expect(of(selector)).toEqual([
        ['border-end-start-radius: 999px', 'border-end-end-radius: 999px'],
      ]);
    }
    // Lifted over the row only in the Day Panel's and the Day List's table, where a ring's 2px
    // backing in the panel would cover its end; elsewhere it stays under the row and the lanes'
    // pinned dates.
    expect(
      all.filter(
        (rule) =>
          rule.selector.startsWith('.day-line') &&
          rule.declarations.some((each) => each.startsWith('z-index')),
      ),
    ).toEqual([
      {
        at: '',
        selector: '.day-line .month-day-table td.todo-cell-todo::before',
        declarations: ['z-index: 1'],
      },
    ]);
    expect(of('.day-line .todo-cell')).toEqual([
      [
        '--day-line-ring-top: calc( var(--calendar-card-event-spacing, 4px) + 0.225em - var(--todo-ink-shift, 0em) )',
        '--day-line-ring-end: calc( var(--calendar-card-event-spacing, 4px) + 1.375em - var(--todo-ink-shift, 0em) )',
      ],
    ]);
    expect(
      all.find(
        (rule) =>
          rule.at === '@supports not (color: color-mix(in srgb, red, blue))' &&
          rule.selector === '.day-line',
      )?.declarations,
    ).toEqual(['--day-line-color: var(--calendar-card-day-line-color, rgba(128, 128, 128, 0.33))']);
    // The ring's check target centered on the bar: its inset plus half its width, less half the
    // 26px target, as the row's overhang before the day's content, which its margin takes back.
    // The Day Panel's and the Day List's rows have an axis of their own.
    expect(of('.day-line .month-day-table td.todo-cell > .todo-row')).toEqual([]);
    for (const table of tables.slice(0, 1)) {
      expect(of(`${table}.todo-cell > .todo-row`)).toEqual([
        [
          '--todo-row-overhang: calc( 13px - var(--calendar-card-event-accent-bar-inset, 0px) - var( --calendar-card-line-width-vertical ) / 2 )',
        ],
      ]);
    }
    // The gap a segment crosses is only ever one the day draws.
    for (const table of ['.day-line .day-table', '.day-line .month-day-table']) {
      expect(of(`${table}.with-event-gap`)).toEqual([
        ['--day-line-gap: var(--calendar-card-event-gap, 0px)'],
      ]);
    }
  });

  it('draws the line’s stem form, tinted List and Columns’ and every Month day’s, as each ring’s stem (539, 553)', () => {
    const all = rules();
    const tinted = all.filter((rule) => rule.selector.startsWith('.day-line.day-stems'));
    const of = (selector: string) =>
      tinted.filter((rule) => rule.selector === selector).map((rule) => rule.declarations);
    const T = '.day-line.day-stems';
    const tables = [`${T} .day-table`, `${T} .month-day-table`];
    // Keyed on the form, never on a tint (events-tinted only says the events are tinted, which
    // only the untinted washes of List's and Columns' days read).
    expect(
      all.filter(
        (rule) =>
          rule.selector.includes('events-tinted') &&
          !/\.todo-days:not\(\.events-tinted\)/.test(rule.selector),
      ),
    ).toEqual([]);
    // Nothing in the gap above an event, or above a to-do unless a to-do comes before it.
    const above = [
      ...tables.map((table) => `${table} td.event:not(.todo-cell)::before`),
      `${T} .column-events > .event::before`,
      ...tables.map((table) => `${table} td.todo-cell-todo::before`),
      `${T} .column-events > .todo-cell-todo::before`,
    ];
    expect(above.map((selector) => of(selector)[0])).toEqual(above.map(() => ['content: none']));
    const joined = [
      ...tables.flatMap((table) => [
        `${table} tr:has(> td.todo-cell-todo) + tr > td.todo-cell-todo::before`,
        `${table} tr:has(> td.todo-cell-todo) + .event-gap-row + tr > td.todo-cell-todo::before`,
      ]),
      `${T} .column-events > .todo-cell-todo + .todo-cell-todo::before`,
    ];
    expect(joined.map(of)).toEqual(joined.map(() => [["content: ''"]]));
    // Below every ring, the last one's too: a stem with a round end, from the ring's own bottom to
    // the bar's inset above its row's end, beside the row's last line, timed or not (backlog item
    // 561). A text ending within half an em of its ring pushes that end past the ring and leaves
    // the ring bare; without anchors, under 1.875em of text in the row does the same.
    const stems = [
      ...tables.map((table) => `${table} td.todo-cell-todo::after`),
      `${T} .column-events > .todo-cell-todo::after`,
    ];
    for (const selector of stems) {
      expect(of(selector)).toEqual([
        [
          "content: ''",
          'position: absolute',
          'inset-inline-start: var(--calendar-card-event-accent-bar-inset, 0px)',
          'inline-size: 0',
          'border-inline-start: var(--calendar-card-line-width-vertical) solid var(--day-line-color)',
          'font-size: var(--calendar-card-font-size-event, inherit)',
          'pointer-events: none',
          'position-anchor: --todo-day-ring',
          'inset-block: calc(var(--day-line-ring-end) + var(--day-line-ring-gap)) max( var(--calendar-card-event-accent-bar-inset, 4px), (1.875em + 2 * var(--calendar-card-event-spacing, 4px) - 100%) * 1000 )',
          'inset-block-start: calc(anchor(bottom, var(--day-line-ring-end)) + var(--day-line-ring-gap))',
          'inset-block-end: max( var(--calendar-card-event-accent-bar-inset, 4px), ( anchor( --todo-day-text bottom, calc(1.375em + 2 * var(--calendar-card-event-spacing, 4px) - 100%) ) + 0.5em - anchor(--todo-day-ring bottom, 0px) ) * 1000 )',
          'border-end-start-radius: 999px',
          'border-end-end-radius: 999px',
        ],
      ]);
    }
    for (const selector of [
      ...tables.map((table) => `${table} td.todo-cell .todo-text`),
      `${T} .column-events > .todo-cell .todo-text`,
    ]) {
      expect(of(selector)).toEqual([
        ['anchor-name: var(--calendar-card-moving-anchor, --todo-day-text)'],
      ]);
    }
    // Under a time line, the bar's inset above the row's end, as a bar ends in its box, however
    // large the title, whose text could otherwise end within half an em of its ring.
    const timed = [
      ...tables.map(
        (table) =>
          `${table} td.todo-cell-todo:where(:not(.todo-time-beside):has(.todo-meta))::after`,
      ),
      `${T} .column-events > .todo-cell-todo:where(:not(.todo-time-beside):has(.todo-meta))::after`,
    ];
    expect(timed.map(of)).toEqual(
      timed.map(() => [['inset-block-end: var(--calendar-card-event-accent-bar-inset, 4px)']]),
    );
    // Into the next to-do's line where one follows, the seam square.
    const onward = [
      ...tables.flatMap((table) => [
        `${table} tr:has(+ tr > td.todo-cell-todo) > td.todo-cell-todo::after`,
        `${table} tr:has(+ .event-gap-row + tr > td.todo-cell-todo) > td.todo-cell-todo::after`,
      ]),
      `${T} .column-events > .todo-cell-todo:has(+ .todo-cell-todo)::after`,
    ];
    expect(onward.map(of)).toEqual(
      onward.map(() => [
        ['inset-block-end: 0', 'border-end-start-radius: 0', 'border-end-end-radius: 0'],
      ]),
    );
    // Its gap at the ring and its step back for the focus ring are the line's own (above).
    expect(
      tinted.filter(
        (rule) =>
          rule.selector.includes('focus-visible') ||
          rule.declarations.some((each) => /^(z-index|--day-line-ring-gap)/.test(each)),
      ),
    ).toEqual([]);

    // Whatever event_gap says, a stem ends at the same place in its own row: no rule below a
    // ring reads the gap between items, so it never reaches into one the events keep.
    const below = tinted.filter((rule) => rule.selector.endsWith('::after'));
    expect(below.length).toBe(stems.length + timed.length + onward.length);
    for (const rule of below) {
      for (const declaration of rule.declarations) {
        expect(declaration, rule.selector).not.toMatch(/--day-line-gap|--calendar-card-event-gap/);
      }
    }
    // Forced colors hide every segment by the base selectors, which these pseudo-elements also
    // match, so no rule here may show one again; and a ring keeps its backing (backlog item 513).
    for (const rule of tinted) {
      for (const declaration of rule.declarations) {
        expect(declaration, rule.selector).not.toMatch(/^(display|box-shadow|background)\b/);
      }
      if (rule.declarations.includes("content: ''")) {
        expect(rule.selector).toMatch(/(td\.todo-cell-todo|\.todo-cell-todo)::(before|after)$/);
      }
    }
    const hidden = all
      .filter((rule) => rule.at === '@media (forced-colors: active)')
      .map((rule) => rule.selector);
    for (const selector of [
      '.day-line .day-table td.todo-cell-todo::before',
      '.day-line .month-day-table td.todo-cell-todo::before',
      '.day-line .column-events > .todo-cell-todo::before',
      '.day-line .day-table td.todo-cell-todo::after',
      '.day-line .month-day-table td.todo-cell-todo::after',
      '.day-line .column-events > .todo-cell-todo::after',
    ]) {
      expect(hidden).toContain(selector);
    }
  });

  it('keeps the day line in logical properties, out of forced colors, and a run’s ends round', () => {
    const all = rules();
    const ours = all.filter((rule) => /day-line|day-anchor|event-run/.test(rule.selector));
    expect(ours.length).toBeGreaterThan(10);
    for (const rule of ours) {
      for (const declaration of rule.declarations) {
        expect(declaration).not.toMatch(
          /^(left|right|top|bottom|margin-(left|right)|padding-(left|right)|border-(left|right))\b/,
        );
      }
    }
    // Every segment the line draws, its conditions aside, is hidden in forced colors.
    const segments = all
      .filter((rule) => rule.at === '' && /^\.day-line .*::(before|after)$/.test(rule.selector))
      .filter((rule) => rule.declarations.includes("content: ''"))
      .map((rule) => rule.selector.replace(/:not\([^)]*\)/g, ''));
    expect(segments).toHaveLength(9);
    // A date that adds an event outlines its press there instead of a wash (backlog item 732),
    // pinned with every hover and press in hover-harmony.test.ts.
    const outlines = (rule: { declarations: string[] }) =>
      rule.declarations.some((declaration) => declaration.startsWith('outline'));
    expect(
      all.filter(
        (rule) =>
          rule.at === '@media (forced-colors: active)' &&
          rule.selector.startsWith('.day-line') &&
          !outlines(rule),
      ),
    ).toEqual(
      segments.map((selector) => ({
        at: '@media (forced-colors: active)',
        selector,
        declarations: ['display: none'],
      })),
    );
    expect(
      all
        .filter((rule) => rule.at.includes('forced-colors') && outlines(rule))
        .filter((rule) => rule.selector.startsWith('.day-line'))
        .every((rule) => /^\.day-line \.date-column:has\(/.test(rule.selector)),
    ).toBe(true);
    // A date that is the day's button inside its heading takes the card's own pointer and wash,
    // whose :has() reaches the button at any depth (THE DAY'S WASH), so nothing here restates them.
    expect(all.filter((rule) => rule.selector.includes('.day-add-button'))).toEqual([]);
    // Columns' body opens 12px for a ring on the bar and its focus ring, outranking the 8px a day
    // of to-dos gets without the line: the same selector and one class more.
    const inset = ['margin-inline-start: -12px', 'padding-inline-start: 12px'];
    const opening =
      '.calendar-card-pro.column-view .content-container:has(.column-events > .todo-cell)';
    expect(all.find((rule) => rule.selector === opening)?.declarations).toEqual([
      'margin-inline-start: -8px',
      'padding-inline-start: 8px',
    ]);
    expect(
      all.find(
        (rule) =>
          rule.selector === opening.replace('.calendar-card-pro', '.calendar-card-pro.day-line'),
      )?.declarations,
    ).toEqual(inset);
    // A run of events that a to-do ends rounds its corners there, under a tint, as a day's edge.
    const of = (selector: string) =>
      all.filter((rule) => rule.selector === selector).map((rule) => rule.declarations);
    expect(of('.event-run-start')).toEqual([
      [
        'border-start-start-radius: var(--calendar-card-event-accent-side-radius, 0px)',
        'border-start-end-radius: var(--calendar-card-event-border-radius)',
      ],
    ]);
    expect(of('.event-run-end > .event-accent-bar')).toEqual([
      [
        'inset-block-end: max( var(--calendar-card-event-accent-bar-inset, 0px), calc(var(--calendar-card-event-accent-side-radius, 0px) - 4px) )',
      ],
    ]);
  });

  it('keeps tinted event text on the to-do rail without moving text into a larger ring', () => {
    const all = rules();
    for (const selector of [
      '.day-line .day-table td.event:not(.todo-cell)',
      '.day-line .column-events > .event',
    ]) {
      expect(all.filter((rule) => rule.selector === selector)).toEqual([
        {
          at: '',
          selector,
          declarations: [
            'padding-inline-start: calc( 12px + var(--calendar-card-line-width-vertical) + var(--calendar-card-event-accent-bar-inset, 0px) )',
          ],
        },
      ]);
    }
  });

  it('cuts a to-do’s title at the card’s title_max_lines, with room for marks above and below', async () => {
    const all = rules();
    const spacing = ['padding-block: 0.375em 0.2em', 'margin-block: -0.375em -0.2em'];
    for (const selector of [titleClamp, '.todo-cell .todo-title-text']) {
      expect(
        all.filter((rule) => rule.selector === selector).map((rule) => rule.declarations),
      ).toEqual([
        [
          'display: -webkit-box',
          '-webkit-box-orient: vertical',
          '-webkit-line-clamp: var(--calendar-card-title-max-lines, none)',
          'overflow: hidden',
        ],
        ...(selector === titleClamp ? [] : [spacing]),
      ]);
    }
    expect(
      all
        .filter((rule) => rule.selector === '.todo-cell .todo-title')
        .map((rule) => rule.declarations),
    ).toEqual([spacing, ['white-space: normal', 'overflow-wrap: anywhere']]);
    // The property it reads is the one the card writes from title_max_lines, above its to-dos.
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'list', days_to_show: 3, title_max_lines: 2 });
    const title = detailsOf(card, 'Pack the swim bag').querySelector('.todo-title')!;
    const writer = [...card.shadowRoot!.querySelectorAll<HTMLElement>('[style]')].find(
      (element) => element.style.getPropertyValue('--calendar-card-title-max-lines') === '2',
    );
    expect(writer?.contains(title)).toBe(true);
  });

  it('starts a wide month’s mark after the week number it shares a cell with, short of the date', () => {
    const all = rules();
    const of = (selector: string) =>
      all.filter((rule) => rule.selector === selector).map((rule) => rule.declarations);
    // The number's own text, unseen, in the number's size and from where the number starts:
    // `.month-week-number` sets 8.5px of start padding, 5px of it the mark's own margin.
    expect(of('.todo-month-mark[data-week]::before')).toEqual([
      [
        'content: attr(data-week)',
        'flex: none',
        'padding-inline-start: 3.5px',
        'font-size: var(--calendar-card-week-number-font-size)',
        'line-height: 1.2',
        'visibility: hidden',
      ],
    ]);
    // It spans its cell and ends before an unseen copy of the date's room, each part of it in the
    // size the date's own part takes, so any unit the card sets reserves what the date draws. Where the
    // two don't fit the copy wraps onto a line on top, and the mark falls below what shows.
    const mark = of('.todo-month-mark')[0];
    expect(mark).toEqual(
      expect.arrayContaining([
        'justify-self: stretch',
        'align-self: stretch',
        'padding-inline: 5px 11.5px',
        'flex-wrap: wrap-reverse',
        'align-content: flex-end',
        'overflow: hidden',
        'contain: size',
      ]),
    );
    expect(mark.filter((declaration) => declaration.startsWith('font-size'))).toEqual([]);
    expect(of('.todo-mark-room')).toEqual([
      [
        'display: flex',
        'flex: none',
        'order: 2',
        'block-size: 100%',
        'margin-inline-start: auto',
        'visibility: hidden',
      ],
    ]);
    // But for the keyboard, which has to see where it is.
    expect(of('.todo-month-mark:focus-within')).toEqual([
      ['flex-wrap: nowrap', 'overflow: visible'],
    ]);
    expect(of('.todo-mark-room-month')).toEqual([
      ['font-size: var(--calendar-card-font-size-month)', 'font-weight: 1000', 'white-space: pre'],
    ]);
    expect(of('.todo-mark-room-day')).toEqual([
      [
        'inline-size: calc(0.15em + max(1.5em, 1.45 * var(--calendar-card-text-em, 1em)))',
        'font-size: var(--calendar-card-font-size-day)',
      ],
    ]);
    // Before that the overdue entry wraps its number away, down to its glyph.
    expect(of('.todo-mark-overdue')[0]).toEqual(
      expect.arrayContaining([
        'flex: 1 1 auto',
        'flex-wrap: wrap',
        'inline-size: 1.1em',
        'min-inline-size: 0',
        'max-inline-size: max-content',
        'block-size: max(24px, 1.1em)',
        'overflow: hidden',
        'font-size: var(--calendar-card-font-size-time, 0.8em)',
      ]),
    );
    expect(of('.todo-mark-overdue-n')).toEqual([
      ['min-inline-size: calc(max(24px, 1.1em) - 1.1em - 2px)', 'line-height: 1'],
    ]);
  });

  it('holds the overdue entry’s kept place, in Month and in Grid’s mark, unseen and taking no press', () => {
    // The strut carries the entry line's own classes, so its box is the entry's; only this hides it.
    expect(rules().filter((rule) => rule.selector === '.todo-month-strut')).toEqual([
      { at: '', selector: '.todo-month-strut', declarations: ['visibility: hidden'] },
    ]);
    // So is the overdue part of Grid's mark, held where it was.
    expect(rules().filter((rule) => rule.selector === '.todo-grid-held')).toEqual([
      { at: '', selector: '.todo-grid-held', declarations: ['visibility: hidden'] },
    ]);
  });

  it('reserves room after a scaled day ring in both wrapping and scrolling rows', () => {
    const of = (selector: string, at = '') =>
      rules()
        .filter((rule) => rule.selector === selector && rule.at === at)
        .flatMap((rule) => rule.declarations);
    const checkCells = [
      '.day-table td.todo-cell .todo-check',
      '.month-day-table td.todo-cell .todo-check',
      '.column-events > .todo-cell .todo-check',
    ];
    for (const selector of checkCells) {
      expect(of(selector)).toEqual([
        '--todo-ring-size: var(--todo-row-ring-size)',
        'inline-size: 26px',
      ]);
    }
    expect(of('.todo-cell')).toEqual(
      expect.arrayContaining(['--todo-check-slot: 26px', '--todo-row-ring-size: 1.15em']),
    );
    // No layout here, so the row is worked out from the rules that place it. The ring is an
    // inline box centered in its slot, from the slot's start once it is wider. From the row's start:
    // the check target ends where its ::before does, details start where the strip after it does
    // and end at the title, and the title starts past the slot and the check cell's margin.
    const value = (selector: string, property: string) => {
      const found = of(selector)
        .filter((declaration) => declaration.startsWith(`${property}: `))
        .pop();
      expect(found, `${selector} { ${property} }`).toBeDefined();
      return found!.slice(property.length + 2);
    };
    const vars = Object.fromEntries(
      of('.todo-cell')
        .filter((declaration) => declaration.startsWith('--'))
        .map((declaration) => {
          const colon = declaration.indexOf(':');
          return [declaration.slice(0, colon), declaration.slice(colon + 1).trim()];
        }),
    );
    const strip = '.todo-cell .todo-row > .todo-body:not(.todo-body-whole)::after';
    expect(of(strip)).toContain('position: absolute');
    for (const font of [...Array.from({ length: 77 }, (_, at) => 10 + at / 2), 14 * 2.15]) {
      const px = (written: string) => cssPixels(written, vars, font);
      const slot = px('var(--todo-check-slot)');
      const inset = px('var(--todo-check-inset, 0px)');
      const ring = px('var(--todo-row-ring-size)');
      const ringEnd = inset + (ring <= slot ? (slot + ring) / 2 : ring);
      const checkEnd = px(value('.todo-cell .todo-row > label.todo-check::before', 'inline-size'));
      const titleStart =
        inset + slot + px(value('.todo-cell .todo-row .todo-check', 'margin-inline-end'));
      const detailsStart = px(value(strip, 'inset-inline-start'));
      const detailsEnd = detailsStart + px(value(strip, 'inline-size'));
      const at = `at ${font}px, a ${ring}px ring in a ${slot}px slot`;
      expect(titleStart - ringEnd, at).toBeGreaterThanOrEqual(4 - 1e-9);
      expect(Math.max(checkEnd, inset + slot), at).toBeGreaterThanOrEqual(ringEnd - 1e-9);
      expect(detailsStart, at).toBeCloseTo(Math.max(ringEnd, inset + slot), 9);
      expect(detailsStart, at).toBeLessThanOrEqual(Math.max(checkEnd, inset + slot) + 1e-9);
      expect(detailsEnd, at).toBeCloseTo(titleStart, 9);
    }
    // The ring answers presses itself, so all of it checks the item even where it leaves its cell.
    expect(
      rules().filter(
        (rule) =>
          /label\.todo-check > input/.test(rule.selector) &&
          rule.declarations.includes('pointer-events: none'),
      ),
    ).toEqual([]);
    const viewport = '.todo-cell.todo-scrolls .todo-title';
    expect(of(`${viewport} > .todo-title-text.title-overflowing`)).toEqual([
      'padding-inline-start: 0',
      'margin-inline-start: 0',
    ]);
    for (const [row, title] of [
      ['rtl', 'ltr'],
      ['ltr', 'rtl'],
    ]) {
      expect(
        of(`${viewport}:dir(${row}) > .todo-title-text.title-overflowing[dir='${title}']`),
      ).toEqual([
        'padding-inline: var(--calendar-card-title-inline-room) 0',
        'margin-inline: calc(-1 * var(--calendar-card-title-inline-room)) 0',
      ]);
    }
  });

  it('draws a List or Columns to-do row in an event row’s rhythm, its target at least 24px', () => {
    const of = (selector: string) =>
      rules()
        .filter((rule) => rule.selector === selector && rule.at === '')
        .flatMap((rule) => rule.declarations);
    // List's and Columns' days, and the Day Panel's and the Day List's rows, List's rows too
    // (backlog item 519).
    for (const cell of [
      '.day-table td.todo-cell',
      '.month-day-table td.todo-cell',
      '.column-events > .todo-cell',
    ]) {
      expect(of(`${cell} > .todo-row`)).toEqual([
        // 8px before the day's content, which its margin takes back.
        '--todo-row-overhang: 8px',
        // At least 24px tall, so a check target never reaches into the next row.
        'min-block-size: 24px',
        'margin-inline-start: calc(-1 * var(--todo-row-overhang))',
        // Its hover and press wash a pill from the content's edge (backlog item 525, RV3 19).
        'border-radius: var(--calendar-card-event-border-radius, 5px)',
        'isolation: isolate',
      ]);
      expect(of(`${cell} .todo-body`)).toEqual([
        'align-items: flex-start',
        'min-block-size: 0',
        'padding-block: var(--calendar-card-event-spacing, 4px)',
      ]);
      expect(of(`${cell} .todo-title`)).toEqual([
        'margin-block-start: calc(-0.175em - var(--todo-ink-shift, 0em))',
        'font-weight: var(--calendar-card-font-weight-event, 500)',
        'line-height: 1.2',
        'color: var(--calendar-card-color-event, var(--primary-text-color))',
      ]);
      expect(of(`${cell} .todo-completed .todo-title`)).toEqual([
        'color: var(--calendar-card-todo-completed-ink, var(--todo-done-ink))',
      ]);
      // The time line is the event's own time row, which the card's rules lay out: the box around
      // it is an event's .time-location, and nothing here sets the clock, its size, the text's line
      // height or its clamp (backlog item 520).
      expect(of(`${cell} .todo-meta`)).toEqual([
        'display: flex',
        'flex-direction: column',
        'margin-block-start: 3px',
        'overflow: visible',
        'white-space: normal',
      ]);
      expect(of(`${cell} .todo-meta > .time`)).toEqual(['margin-top: 0']);
      expect(
        rules().filter(
          (rule) =>
            rule.selector.startsWith(cell) &&
            /\.time-actual(?![\w-])|ha-icon|line-height/.test(
              `${rule.selector} ${rule.declarations.join(';')}`,
            ) &&
            !rule.selector.includes('.todo-time-beside') &&
            !rule.selector.endsWith(' .todo-title'),
        ),
      ).toEqual([]);
      // Beside the title, the card's rules for an event's time there, ending 12px short of the row.
      expect(of(`${cell}.todo-time-beside .todo-meta > .time`)).toEqual([
        'width: auto',
        'margin-inline-end: 4px',
        'padding-inline-start: 0',
        'flex-wrap: nowrap',
        'justify-content: flex-end',
        'align-items: baseline',
        'column-gap: 0',
        'text-align: end',
      ]);
      expect(of(`${cell}.todo-time-beside .todo-meta > .time > .time-actual`)).toEqual([
        'margin-inline-start: 0',
        'justify-content: flex-end',
      ]);
      // A wrapped title hangs under its first line's text after a glyph label, as an event's.
      expect(
        of(`${cell} .todo-title:not(.todo-title-split):has(> .todo-label > .label-icon)`),
      ).toEqual(['text-indent: calc(-1 * (1em + 4px))', 'padding-inline-start: calc(1em + 4px)']);
    }
    // Beside the title the time's text sets the line's baseline, the title's.
    expect(of('.todo-cell.todo-time-beside .todo-meta .time-actual > span')).toEqual([
      'align-self: baseline',
    ]);
    // The clips at the Day List's and the Day Panel's start open for the ring's target, which
    // has no gutter there, alike now both draw it on one axis, so nothing inside them moves.
    expect(
      of('.calendar-card-pro.month-view .content-container:has(.month-day-table td.todo-cell)'),
    ).toEqual(['margin-inline-start: -8px', 'padding-inline-start: 8px']);
    expect(of('.day-panel-rows:has(.month-day-table td.todo-cell)')).toEqual([
      'margin-inline-start: -8px',
      'padding-inline-start: 8px',
    ]);
    expect(of('.month-day-list-rows.scrolls:has(td.todo-cell)')).toEqual([
      'margin-inline-start: -8px',
      'padding-inline-start: 8px',
    ]);
    // The Day List keeps a row to one line, as its events: the time stays on the title's line, and
    // the title gives way; its staged copy, which the list's fit measures, the same.
    for (const list of ['.month-day-list', '.month-day-list-probe']) {
      const beside = `${list} td.todo-cell.todo-time-beside`;
      expect(of(`${beside} .todo-text`)).toEqual(['flex-wrap: nowrap']);
      expect(of(`${beside} .todo-title`)).toEqual([
        'flex: 1 1 auto',
        'min-inline-size: 0',
        'margin-block-end: -0.05em',
      ]);
      expect(of(`${beside} .todo-meta`)).toEqual(['flex: none']);
    }
  });

  it('centers a List, Columns or Month to-do row’s wash on its content, a one-line row 0.15em farther apart (525, 526)', () => {
    const all = rules();
    const of = (selector: string) =>
      all
        .filter((rule) => rule.selector === selector && rule.at === '')
        .flatMap((rule) => rule.declarations);
    const ems = (declarations: string[], property: string) =>
      declarations
        .filter((declaration) => declaration.startsWith(`${property}:`))
        .flatMap((declaration) => [...declaration.matchAll(/(-?[\d.]+)em/g)].map((m) => +m[1]));
    for (const cell of [
      '.day-table td.todo-cell',
      '.month-day-table td.todo-cell',
      '.column-events > .todo-cell',
    ]) {
      // The title keeps 0.2em above its first line, the room above an event's title...
      const title = [...of('.todo-cell .todo-title'), ...of(`${cell} .todo-title`)];
      const [paddingTop] = ems(title, 'padding-block');
      const [marginTop] = ems(title, 'margin-block-start');
      expect(+(paddingTop + marginTop).toFixed(3)).toBe(0.2);
      // ...and its ring, 1.15em on a 1.2em line, stands 0.05em short of the line's foot, so the
      // row ends 0.15em of the title's size under its last line, whatever that line is: the wash
      // then holds as much above the ring as below the row's content.
      const [ring] = ems(of('.todo-cell'), '--todo-row-ring-size');
      const lineHeight = Number(title.find((d) => d.startsWith('line-height:'))!.split(':')[1]);
      expect(of(`${cell} .todo-text::after`)).toEqual([
        "content: ''",
        'flex: none',
        'block-size: 0.15em',
        'font-size: var(--calendar-card-font-size-event, inherit)',
      ]);
      expect(+(0.2 - (lineHeight - ring)).toFixed(3)).toBe(0.15);
      // Beside the title, the time leaves the room a line of its own; under it, the time row
      // ends with the room it needs, and the foot holds only what the ink shift moved there.
      expect(of(`${cell}.todo-time-beside .todo-text::after`)).toEqual([
        'flex-basis: 100%',
        'margin-block-start: -2px',
      ]);
      // ...without the row gap the lines there keep, which it cancels.
      expect(of(`${cell}.todo-time-beside .todo-text`)).toContain('gap: 2px 12px');
      expect(
        of(`${cell}:not(.todo-time-beside) .todo-text:has(> .todo-meta:last-child)::after`),
      ).toEqual(['block-size: var(--todo-ink-shift)']);
    }
    // The Day List's one-line row, which cannot wrap the room to a line of its own, takes it at
    // the title's foot instead: its -0.2em margin, which keeps the clamp's marks, less 0.15em.
    for (const list of ['.month-day-list', '.month-day-list-probe']) {
      const beside = `${list} td.todo-cell.todo-time-beside`;
      expect(of(`${beside} .todo-text::after`)).toEqual(['display: none']);
    }
  });

  it('matches event wash corners on a tinted card as before, and rounds them up to the reach on an untinted one (864)', () => {
    const all = rules();
    const corners = (selector: string) =>
      all
        .filter((rule) => rule.selector === selector && rule.at === '')
        .flatMap((rule) => rule.declarations)
        .filter((declaration) => /^border-(start|end)-start-radius:/.test(declaration))
        .map((declaration) => declaration.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')'));
    for (const selector of [
      '.day-table td.todo-cell > .todo-row::before',
      '.column-events > .todo-cell > .todo-row::before',
    ]) {
      expect(corners(selector)).toEqual([
        'border-start-start-radius: var(--calendar-card-event-accent-side-radius, 0px)',
        'border-end-start-radius: var(--calendar-card-event-accent-side-radius, 0px)',
      ]);
    }
    for (const selector of [
      '.lane-matrix .lane-cell td.todo-cell > .todo-row::before',
      '.column-grid.with-lanes .lane-cell .column-events > .todo-cell > .todo-row::before',
    ]) {
      expect(corners(selector)).toEqual([
        'border-start-start-radius: inherit',
        'border-end-start-radius: inherit',
      ]);
    }
    for (const selector of [
      '.todo-days:not(.events-tinted) .day-table td.todo-cell > .todo-row::before',
      '.todo-days:not(.events-tinted) .column-events > .todo-cell > .todo-row::before',
    ]) {
      expect(corners(selector)).toEqual([
        'border-start-start-radius: var(--todo-day-todo-start-radius, var(--todo-day-wash-start-radius))',
        'border-end-start-radius: var(--todo-day-todo-start-radius, var(--todo-day-wash-start-radius))',
      ]);
    }
    expect(corners('.month-day-table td.todo-cell > .todo-row::before')).toEqual([]);
  });

  it('draws the Day Panel’s and the Day List’s rows on one axis, with the line or without it (553)', () => {
    const all = rules();
    const of = (selector: string) =>
      all
        .filter((rule) => rule.selector === selector && rule.at === '')
        .flatMap((rule) => rule.declarations);
    // The axis is a ring's center with its start edge on the rows' start edge: half the ring, in
    // the event font, on whatever carries the card's day-axis class: the Day Panel's rows, the
    // Day List and its staged copy, which the fit measures, so it measures what it draws.
    // The event size as a length the card writes on the rows (`DayLine.eventSizeLength`), never
    // the option as written, which a percentage or a keyword can be (tests/font-size-fold.test.ts).
    expect(of('.day-axis')).toEqual([
      '--todo-day-axis: calc(0.575 * var(--todo-day-event-size, 14px))',
    ]);
    const on = 'calc(var(--todo-day-axis) - var(--calendar-card-line-width-vertical) / 2)';
    // An event's bar on it, its title 13px past it, half a check target, as a to-do's is. The
    // bar is inside the row there, so the row's start corners round as its end corners do, and
    // the hover wash and focus ring that take them do not square off beside the bar (752).
    expect(of('.day-axis .month-day-table td.event:not(.todo-cell)')).toEqual([
      '--calendar-card-event-accent-side-radius: var(--calendar-card-event-border-radius)',
      'padding-inline-start: calc(var(--todo-day-axis) + 13px)',
    ]);
    // The bar's ends keep the insets the card's own corner gives them, not the row's new corner.
    expect(of('.day-axis .month-day-table')).toEqual([
      '--todo-day-bar-side-radius: var(--calendar-card-event-accent-side-radius, 0px)',
    ]);
    expect(of('.day-axis .month-day-table td.event:not(.todo-cell) > .event-accent-bar')).toEqual([
      '--calendar-card-event-accent-side-radius: var(--todo-day-bar-side-radius)',
      `inset-inline-start: ${on}`,
    ]);
    // A to-do's check target centered on it, a one-line row as tall as a one-line event's.
    expect(of('.day-axis .month-day-table td.todo-cell > .todo-row')).toEqual([
      '--todo-row-overhang: calc(13px - var(--todo-day-axis))',
    ]);
    expect(of('.day-axis .month-day-table td.todo-cell-todo > .todo-row')).toEqual([
      'min-block-size: calc( 2 * var(--calendar-card-event-spacing, 4px) + 1.6 * var(--todo-day-event-size, 14px) )',
    ]);
    expect(of('.day-axis .month-day-list-more')).toEqual([
      'padding-inline-start: calc(var(--todo-day-axis) + 13px)',
    ]);
    // Its stems, where the line is drawn, at half their own em: a custom property's em is the
    // font of what reads it, and a stem is in the event font, as the ring is, where the boxes
    // above are in the rows' own. With the axis's em there, an event font in em put them 2px off.
    for (const pseudo of ['::before', '::after']) {
      expect(of(`.day-axis.day-line .month-day-table td.todo-cell-todo${pseudo}`)).toEqual([
        'inset-inline-start: calc(0.575em - var(--calendar-card-line-width-vertical) / 2)',
      ]);
    }
    expect(
      of('.day-line .month-day-table td.todo-cell-todo:not(.todo-item-last)::after'),
    ).toContain('font-size: var(--calendar-card-font-size-event, inherit)');
    expect(of('.month-day-table td.todo-cell .todo-check')).toContain('inline-size: 26px');
    expect(of('.todo-check')).toContain('font-size: var(--calendar-card-font-size-event, inherit)');
    // Nothing draws on the axis but under day-axis, which a card adds only where it has lists:
    // the Day Panel's element is every card's, and keeps the to-do stylesheet once one with lists
    // has attached it. Only the stems wait for the line: under day_line: false the axis stays.
    const axisRules = all.filter((rule) =>
      rule.declarations.some((each) => /--todo-day-axis|0\.575em/.test(each)),
    );
    expect(axisRules.length).toBe(7);
    for (const rule of axisRules) expect(rule.selector).toMatch(/^\.day-axis(?![\w-])/);
    expect(
      axisRules.filter((rule) => rule.selector.includes('day-line')).map((rule) => rule.selector),
    ).toEqual([
      '.day-axis.day-line .month-day-table td.todo-cell-todo::before',
      '.day-axis.day-line .month-day-table td.todo-cell-todo::after',
    ]);
    // What else names the panel's rows reaches a panel without to-dos no further than custom
    // properties only a to-do's row reads.
    const panelRules = all.filter((rule) => /\.day-panel-rows(?![\w-])/.test(rule.selector));
    expect(panelRules.length).toBeGreaterThan(1);
    for (const rule of panelRules) {
      if (rule.selector.includes('td.todo-cell')) continue;
      expect(
        rule.declarations.every((each) => each.startsWith('--todo-')),
        rule.selector,
      ).toBe(true);
    }
  });

  it('writes the event size on the rows on the to-do axis as a length, a percentage or keyword too (553)', async () => {
    /** The size the Day List, its staged copy and the Day Panel's rows carry, by the option. */
    const sizesOf = async (event_font_size?: string) => {
      const sized = event_font_size ? { event_font_size } : {};
      const narrow = await mount({ view: 'month', ...sized }, 375);
      const lists = ['.month-day-list', '.month-day-list-probe'].map((selector) =>
        $(narrow, selector)!.style.getPropertyValue('--todo-day-event-size'),
      );
      narrow.remove();
      document.body.replaceChildren();
      const wide = await mount({ view: 'month', ...sized }, 1200);
      const rows = (await openPanelOn(wide, '2026-06-18')).shadowRoot!.querySelector<HTMLElement>(
        '.day-panel-rows',
      )!;
      const panel = rows.style.getPropertyValue('--todo-day-event-size');
      wide.remove();
      document.body.replaceChildren();
      return [...lists, panel];
    };
    expect(await sizesOf()).toEqual(['14px', '14px', '14px']);
    expect(await sizesOf('150%')).toEqual(['1.5em', '1.5em', '1.5em']);
    expect(await sizesOf('large')).toEqual(['1.125rem', '1.125rem', '1.125rem']);
    expect(await sizesOf('1.2em')).toEqual(['1.2em', '1.2em', '1.2em']);
  });

  it('draws a Day Panel on the to-do axis while the lists put to-dos on days, whatever its day holds (553)', async () => {
    // A card whose lists put nothing on a day draws as one without them: see
    // tests/todo-projection-goldens.test.ts, whose records hold no day-axis.
    const card = await mount({ view: 'month' }, 1200);
    // Friday, June 19, holds no to-do: the axis is drawn by the to-do stylesheet all the same.
    const panel = (await openPanelOn(card, '2026-06-19')).shadowRoot!;
    expect(panel.querySelector('td.todo-cell')).toBeNull();
    expect(panel.querySelector('td.event')).not.toBeNull();
    expect([...panel.querySelector('.day-panel-rows')!.classList]).toContain('day-axis');
    const sheets = panel.adoptedStyleSheets.flatMap((sheet) => [...sheet.cssRules]);
    expect(sheets.some((rule) => 'selectorText' in rule && rule.selectorText === '.day-axis')).toBe(
      true,
    );
  });

  it('moves a timed to-do’s room above its title under its time line, as an event does (561)', () => {
    const all = rules();
    const of = (selector: string) =>
      all
        .filter((rule) => rule.selector === selector && rule.at === '')
        .flatMap((rule) => rule.declarations);
    const cells = [
      '.day-table td.todo-cell',
      '.month-day-table td.todo-cell',
      '.column-events > .todo-cell',
    ];
    // The card's own ink shift, read from its sheet, so a to-do's text sits in its row as an
    // event's sits in its box and the two cannot drift apart.
    const eventShift = new Set(
      rules(cardStyles.cssText)
        .flatMap((rule) => rule.declarations)
        .filter((declaration) => declaration.startsWith('--calendar-card-event-ink-shift:')),
    );
    expect([...eventShift]).toEqual(['--calendar-card-event-ink-shift: 0.13em']);
    const shift = [...eventShift][0].split(': ')[1];
    // Only where a time line under the title ends the row: never beside it, never above a
    // check-off's status, never a title alone. At most half the row's padding, so a row without
    // any keeps the room above its ring.
    expect(
      all
        .filter((rule) => rule.declarations.some((each) => each.startsWith('--todo-ink-shift:')))
        .map((rule) => [rule.at, rule.selector, rule.declarations]),
    ).toEqual(
      cells.map((cell) => [
        '',
        `${cell}:not(.todo-time-beside):has(.todo-text > .todo-meta:last-child)`,
        [`--todo-ink-shift: min(${shift}, var(--calendar-card-event-spacing, 4px) / 2)`],
      ]),
    );
    // Taken from above the title, given back under the time line, so the row keeps its height,
    // and taken from the stand-in for the ring's box without anchors. Nothing else reads it.
    const readers = all
      .filter((rule) => rule.declarations.some((each) => each.includes('var(--todo-ink-shift')))
      .map((rule) => rule.selector);
    expect(readers).toEqual([
      ...cells.map((cell) => `${cell} .todo-title`),
      ...cells.map(
        (cell) => `${cell}:not(.todo-time-beside) .todo-text:has(> .todo-meta:last-child)::after`,
      ),
      '.day-line .todo-cell',
      // The narrow ring's own box.
      '.day-line .todo-cell::before',
      '.day-line .todo-cell::after',
    ]);
    for (const cell of cells) {
      expect(of(`${cell} .todo-title`)).toContain(
        'margin-block-start: calc(-0.175em - var(--todo-ink-shift, 0em))',
      );
    }
    expect(of('.day-line .todo-cell')).toEqual([
      '--day-line-ring-top: calc( var(--calendar-card-event-spacing, 4px) + 0.225em - var(--todo-ink-shift, 0em) )',
      '--day-line-ring-end: calc( var(--calendar-card-event-spacing, 4px) + 1.375em - var(--todo-ink-shift, 0em) )',
    ]);

    // A stem tells one line from more by the row's own measures: a title of one line ends its
    // text 0.2em past its ring, two lines 1.4em; a row of one line holds 1.55em of text, of two
    // 2.75em. Its thresholds, half an em with anchors and 1.875em without, fall between.
    const ems = (text: string) => [...text.matchAll(/(-?[\d.]+)em/g)].map((m) => +m[1]);
    const cell = '.day-table td.todo-cell';
    const title = [...of('.todo-cell .todo-title'), ...of(`${cell} .todo-title`)];
    const room =
      ems(title.find((d) => d.startsWith('padding-block:'))!)[0] +
      ems(title.find((d) => d.startsWith('margin-block-start:'))!)[0];
    const lineHeight = Number(title.find((d) => d.startsWith('line-height:'))!.split(':')[1]);
    const foot = ems(of(`${cell} .todo-text::after`).find((d) => d.startsWith('block-size:'))!)[0];
    const ring = ems(of('.todo-cell').find((d) => d.startsWith('--todo-row-ring-size:'))!)[0];
    const stem = of('.day-line.day-stems .day-table td.todo-cell-todo::after');
    const [withAnchors] = ems(stem.find((d) => d.startsWith('inset-block-end:'))!);
    const [withoutAnchors] = ems(stem.find((d) => d.startsWith('inset-block:'))!).slice(-1);
    const reach = (lines: number) => +(lines * lineHeight + foot - ring).toFixed(3);
    const text = (lines: number) => +(room + lines * lineHeight + foot).toFixed(3);
    expect([reach(1), reach(2), text(1), text(2)]).toEqual([0.2, 1.4, 1.55, 2.75]);
    expect(withAnchors).toBeGreaterThan(reach(1));
    expect(withAnchors).toBeLessThan(reach(2));
    expect(withoutAnchors).toBeGreaterThan(text(1));
    expect(withoutAnchors).toBeLessThan(text(2));
  });

  it('draws the sidebar’s mode as tabs in its heading, under the view switcher’s size (559)', () => {
    // Each custom property a rule declares, by selector and at-rule, from a sheet.
    const declared = (sheet: string, selector: string, property: string) =>
      rules(sheet)
        .filter((rule) => rule.selector === selector)
        .flatMap((rule) => rule.declarations)
        .filter((declaration) => declaration.startsWith(`${property}:`));
    const of = (selector: string) =>
      rules()
        .filter((rule) => rule.selector === selector && !rule.at)
        .flatMap((rule) => rule.declarations);
    // No fill and no track: the shown mode is underlined in the chosen ink, the other secondary.
    expect(of(".todo-sb-segment[aria-pressed='true']")).toEqual([
      'color: var(--primary-text-color)',
      'text-decoration: underline solid var(--todo-chosen-ink) 2px',
      'text-underline-offset: 0.35em',
      'text-decoration-skip-ink: none',
    ]);
    const segment = of('.todo-sb-segment');
    expect(segment).toContain('background: none');
    expect(segment).toContain('color: var(--secondary-text-color)');
    expect(of('.todo-sb-mode').some((each) => each.startsWith('background'))).toBe(false);
    // A step under the view switcher's words, so it never reads as a second switcher.
    const size = (each: string) => Number(/(\d+)px\)?$/.exec(each)![1]);
    const switcher = rules(cardStyles.cssText)
      .filter((rule) => rule.selector === '.view-switcher-segment' && !rule.at)
      .flatMap((rule) => rule.declarations)
      .filter((declaration) => declaration.startsWith('font-size:'));
    expect(switcher).toEqual(['font-size: var(--ha-font-size-m, 14px)']);
    // At its density's size (backlog item 605): 13px, or 12px in compact.
    expect(segment).toContain('font-size: var(--todo-sb-tab-size)');
    const tabs = ['.todo-sb.todo-surface', '.todo-sb.todo-surface.density-compact'].map(
      (selector) => of(selector).filter((each) => each.startsWith('--todo-sb-tab-size:')),
    );
    expect(tabs).toEqual([['--todo-sb-tab-size: 13px'], ['--todo-sb-tab-size: 12px']]);
    for (const [tab] of tabs) expect(size(tab)).toBeLessThan(size(switcher[0]));
    // The raised segment's color and shadow are no longer handed to the surface.
    const seams = todoSeamStyles.cssText;
    expect(declared(seams, '.todo-surface', '--calendar-card-toolbar-selected')).toEqual([]);
    expect(declared(seams, '.todo-surface', '--todo-selected-shadow')).toEqual([]);
  });

  it('centers a sidebar heading in its targets, at its density’s height, inside its card (529, 559, 605)', () => {
    const of = (selector: string) =>
      rules()
        .filter((rule) => rule.selector === selector && !rule.at)
        .map((rule) => rule.declarations);
    // The heading row keeps its density's height (32px, growing with the room the fill leaves) and
    // takes no margin, so no row reaches into its targets, which take that height too.
    expect(of('.todo-sb-head')).toEqual([
      ['display: flex', 'align-items: center', 'min-block-size: var(--todo-sb-head)'],
    ]);
    expect(of('.todo-sb-head .todo-route').flat()).toContain('min-block-size: var(--todo-sb-head)');
    expect(of('.todo-sb-head .todo-add-to').flat()).toContain(
      'min-block-size: var(--todo-sb-head)',
    );
    // The board's headings keep their 44px.
    expect(of('.todo-route')[0]).toContain('min-block-size: 44px');
    expect(of('.todo-add-to')[0]).toContain('block-size: 44px');
    // A card frames its rows now, so its heading no longer sits low to read as their block's.
    expect(of('.todo-sb-head .todo-route').flat()).toContain('flex: 0 1 auto');
    expect(of('.todo-sb-head .todo-counts').flat()).not.toContainEqual(
      expect.stringMatching(/^(margin|padding|align-self)/),
    );
    // Its pill keeps its 24px, centered in whatever height the heading grows to.
    expect(of('.todo-sb-head button.todo-route::before').flat()).toContain(
      'inset-block: calc(50% - 12px)',
    );
    expect(of('.todo-sb-head button.todo-route::before').flat()).not.toContain(
      'inset-block: 11px 7px',
    );
  });

  it('hides the overdue entry’s words from sight only, so assistive technology still reads them', async () => {
    const hidden = [
      'position: absolute',
      'inline-size: 1px',
      'block-size: 1px',
      'overflow: hidden',
      'clip-path: inset(50%)',
      'white-space: nowrap',
    ];
    // Always its count alone, wherever it is drawn (backlog item 553): one rule, whatever the width.
    expect(
      rules()
        .filter((rule) =>
          / \.todo-entry-(words|count)$|^\.todo-entry-(words|count)$/.test(rule.selector),
        )
        .map(({ at, selector, declarations }) => [at, selector, declarations]),
    ).toEqual([['', '.todo-entry-words', hidden]]);
    // Its words are what it reads, and its name: its count and glyph are hidden.
    const card = await mount({ view: 'list', days_to_show: 7 }, 1200);
    const entry = $(card, 'button.todo-entry')!;
    expect(entry.getAttribute('aria-label')).toBe('2 overdue');
    expect(text(entry.querySelector('.todo-entry-words'))).toBe('2 overdue');
    expect(entry.querySelector('.todo-entry-count')?.getAttribute('aria-hidden')).toBe('true');
    expect(entry.querySelector('.todo-entry-glyph')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('one weight for every title in a layout (backlog item 680)', () => {
  /** The computed weight of each title an event and a to-do draws in a root. */
  const weights = (root: ParentNode) => {
    const of = (selector: string) =>
      [...root.querySelectorAll<HTMLElement>(selector)].map(
        (each) => getComputedStyle(each).fontWeight,
      );
    return {
      events: of('.event-title, .grid-banner-title, .month-line:not(.todo-line) .month-line-title'),
      todos: of(
        '.todo-cell .todo-title, .todo-grid-title, .todo-line .month-line-title, .todo-grid-entry',
      ),
    };
  };
  /** Events and to-dos are both drawn there, every one at `weight`. */
  const allAt = (root: ParentNode, weight: string, where: string) => {
    const { events, todos } = weights(root);
    expect(events.length, `${where}: events`).toBeGreaterThan(0);
    expect(todos.length, `${where}: to-dos`).toBeGreaterThan(0);
    expect([...new Set([...events, ...todos])], where).toEqual([weight]);
  };

  it.each([
    ['list', 1200, '500'],
    ['column', 1200, '500'],
    ['grid', 1200, '500'],
    ['month', 1200, '400'],
  ] as const)(
    'draws %s’s titles at one weight, events’ and to-dos’ alike',
    async (view, width, weight) => {
      lists[CHORES] = BUSY;
      const card = await mount({ view, todos: { sidebar: 'closed' } }, width);
      allAt(card.shadowRoot!, weight, view);
      if (view === 'month') {
        // A wide month's bars are its titles too, at its lines' weight, where Grid's are 500.
        expect(weights(card.shadowRoot!).events.length).toBeGreaterThan(
          card.shadowRoot!.querySelectorAll('.month-line:not(.todo-line) .month-line-title').length,
        );
      }
    },
  );

  it('draws the Day Panel’s and the Day List’s titles at one weight', async () => {
    lists[CHORES] = BUSY;
    const wide = await mount({ view: 'month', todos: { sidebar: 'closed' } }, 1200);
    allAt((await openPanelOn(wide, '2026-06-18')).shadowRoot!, '500', 'Day Panel');
    wide.remove();
    document.body.replaceChildren();
    const narrow = await mount({ view: 'month' }, 375);
    allAt($(narrow, '.month-day-list')!, '500', 'Day List');
  });

  it.each(['grid', 'list'])(
    'moves every title of %s together with --calendar-card-font-weight-event',
    async (view) => {
      lists[CHORES] = BUSY;
      const card = await mount({ view, todos: { sidebar: 'closed' } }, 1200);
      card.style.setProperty('--calendar-card-font-weight-event', '600');
      allAt(card.shadowRoot!, '600', view);
    },
  );

  it('sets a wide month to-do’s time as far from its title as an event’s, at an event time’s size', () => {
    // Measured in a browser, a to-do's time stood 6.2px past its title where an event's stood 2px:
    // the line's gap came before it as well as its own margin. The line's gap is a fixed length,
    // so the time takes it back exactly whatever size it is drawn at, and it keeps the times' own
    // size and box, which a rule on an event's time reaches as well.
    const card = cssDeclarations(cardStyles.cssText).filter(({ at }) => !at.length);
    const todo = cssDeclarations(todoStyles(css).cssText).filter(({ at }) => !at.length);
    const value = (rules: typeof card, selector: string, property: string) =>
      rules.find((each) => each.selectors.includes(selector) && each.property === property)?.value;
    const eventMargin = value(card, '.month-line-time', 'margin-inline-start');
    expect(eventMargin).toBe('4px');
    expect(value(todo, '.todo-line', 'gap')).toBe('var(--todo-line-gap)');
    expect(value(todo, '.todo-line', '--todo-line-gap')).toMatch(/^\d+(\.\d+)?px$/);
    const time = '.todo-line > .month-line-time';
    expect(
      todo
        .filter(({ selectors }) => selectors.some((each) => each.startsWith(time)))
        .map(
          ({ selectors, property, value: written }) =>
            `${selectors.join(', ')} ${property}: ${written}`,
        ),
    ).toEqual([`${time} margin-inline-start: calc(${eventMargin} - var(--todo-line-gap))`]);
  });

  it('lets a card-mod rule size a wide month to-do’s time as it sizes an event’s', async () => {
    // A size the to-do time sets for itself fails here. A size set on its ::first-line, as the
    // digits once took, does not, since happy-dom draws no ::first-line; the test above fails on
    // that, as it pins the time's rules to its margin alone.
    lists[CHORES] = [pushed('p1', 'Call the plumber', { due: '2026-06-24T09:00:00Z' })];
    const card = await mount({ view: 'month', todos: { sidebar: 'closed' } }, 1200);
    const style = document.createElement('style');
    style.textContent = '.month-line .month-line-time { font-size: 8px; }';
    card.shadowRoot!.prepend(style);
    const sizes = (selector: string) => [
      ...new Set(
        [...card.shadowRoot!.querySelectorAll<HTMLElement>(selector)].map(
          (each) => getComputedStyle(each).fontSize,
        ),
      ),
    ];
    expect(sizes('.month-line:not(.todo-line) .month-line-time')).toEqual(['8px']);
    expect(sizes('.todo-line:not(.todo-entry-line) .month-line-time')).toEqual(['8px']);
  });

  it('lets a card-mod rule on a Grid pill set its title’s weight, as before the property', async () => {
    // The pill and the marker declared no weight before they read the property, so a rule naming
    // either reached the title inside it.
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'grid', todos: { sidebar: 'closed' } }, 1200);
    const style = document.createElement('style');
    style.textContent = '.todo-grid-pill, .todo-grid-marker { font-weight: 700; }';
    card.shadowRoot!.prepend(style);
    const titles = [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>(
        ':is(.todo-grid-pill, .todo-grid-marker):not(.todo-grid-entry) .todo-grid-title',
      ),
    ];
    expect(titles.length).toBeGreaterThan(0);
    expect([...new Set(titles.map((title) => getComputedStyle(title).fontWeight))]).toEqual([
      '700',
    ]);
  });

  it('lets a card-mod rule on a Grid to-do’s title set its weight, as before the property', async () => {
    // The title declared no weight before it read the property, so a rule naming its class won;
    // the to-do sheet, adopted after card-mod's style, must still lose to it.
    lists[CHORES] = BUSY;
    const card = await mount({ view: 'grid', todos: { sidebar: 'closed' } }, 1200);
    const style = document.createElement('style');
    style.textContent = '.todo-grid-title { font-weight: 700; }';
    card.shadowRoot!.prepend(style);
    const titles = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.todo-grid-title')];
    expect(titles.length).toBeGreaterThan(0);
    expect([...new Set(titles.map((title) => getComputedStyle(title).fontWeight))]).toEqual([
      '700',
    ]);
  });

  it('reads the weight from the one property in every title rule, both stylesheets', () => {
    // A title rule that sets a weight of its own, or none, falls out of step with the rest the
    // moment a layout or a theme sets the property. List's all-day title pill stands apart on
    // purpose, a step lighter beside its border and color. The overdue entry's words read it too,
    // so they stand at the weight of the titles beside them.
    const TITLES =
      /\.(event-title|grid-banner-title|grid-banner-duration|month-line-title|todo-title|todo-grid-title)$/;
    const SHARED = 'var(--calendar-card-font-weight-event, 500)';
    // Grid's to-do title takes its weight from what holds it, as the words after it do.
    const GRID = ['.todo-grid-pill', '.todo-grid-marker', '.todo-grid-strut', '.todo-grid-entry'];
    // A rule held at no specificity, `:where(…)`, counts as its selector: it reads the property
    // all the same.
    const bare = (selector: string) => selector.replace(/^:where\((.*)\)$/, '$1');
    const rules = [
      ...cssDeclarations(cardStyles.cssText),
      ...cssDeclarations(todoStyles(css).cssText),
    ].filter(({ property }) => property === 'font-weight');
    const titled = rules.flatMap(({ selectors, value }) =>
      selectors
        .map(bare)
        .filter((selector) => TITLES.test(selector) || GRID.includes(selector))
        .map((selector) => `${selector}: ${value}`),
    );
    expect(titled.filter((each) => !each.endsWith(`: ${SHARED}`))).toEqual([]);
    for (const selector of [
      '.event-title',
      '.grid-banner-title',
      '.grid-banner-duration',
      '.month-line-title',
      '.todo-grid-pill',
      '.todo-grid-marker',
      '.todo-grid-strut',
      '.day-table td.todo-cell .todo-title',
      '.month-day-table td.todo-cell .todo-title',
      '.column-events > .todo-cell .todo-title',
      '.todo-entry-line .month-line-title',
      '.todo-grid-entry',
    ]) {
      expect(titled, selector).toContain(`${selector}: ${SHARED}`);
    }
  });
});

describe('a linked list’s to-dos at its calendar’s text_scale (backlog item 680)', () => {
  const SIZE = '--calendar-card-font-size-event';
  /** Anna's events at 1.5, Chores linked to her, Shopping linked to no calendar. */
  const scaled = {
    entities: [{ entity: ANNA, text_scale: 1.5 }, BEN],
    todo_lists: [{ entity: CHORES, link_calendar: ANNA }, SHOPPING],
    todos: { sidebar: 'closed' },
  };
  const ofList = (elements: HTMLElement[], list: string) =>
    elements.filter((each) =>
      (each.closest('[data-key]')?.getAttribute('data-key') ?? '').includes(`\n${list}\n`),
    );
  /**
   * Each to-do element of Chores writes the size Anna's events write there; each of Shopping's
   * writes none, as Ben's events write none.
   */
  const matches = (root: ParentNode, todoSelector: string, where: string) => {
    const events = [...root.querySelectorAll<HTMLElement>('.event-text-scaled')].map((each) =>
      each.style.getPropertyValue(SIZE),
    );
    expect(events.length, `${where}: Anna's events`).toBeGreaterThan(0);
    const [size] = new Set(events);
    expect(size, where).not.toBe('');
    expect(new Set(events).size, where).toBe(1);
    const todos = [...root.querySelectorAll<HTMLElement>(todoSelector)];
    const chores = ofList(todos, CHORES);
    const shopping = ofList(todos, SHOPPING);
    expect(chores.length, `${where}: Chores`).toBeGreaterThan(0);
    expect(shopping.length, `${where}: Shopping`).toBeGreaterThan(0);
    expect([...new Set(chores.map((each) => each.style.getPropertyValue(SIZE)))], where).toEqual([
      size,
    ]);
    expect(
      shopping.map((each) => each.getAttribute('style') ?? ''),
      where,
    ).not.toContainEqual(expect.stringContaining(SIZE));
  };

  beforeEach(() => {
    lists[CHORES] = CHORE_ITEMS;
    lists[SHOPPING] = [
      ...SHOPPING_ITEMS,
      pushed('s3', 'Stamps', { due: '2026-06-17' }),
      pushed('s4', 'Batteries', { due: '2026-06-17T12:00:00Z' }),
    ];
  });

  it.each([
    ['list', '.todo-cell-todo'],
    ['column', '.todo-cell-todo'],
    ['grid', '.todo-grid-pill:not(.todo-grid-entry), .todo-grid-marker, .todo-grid-probe-box'],
    ['month', '.todo-line:not(.todo-entry-line)'],
  ] as const)('draws %s’s to-dos of a linked list at the calendar’s scale', async (view, todos) => {
    const card = await mount({ ...scaled, view, days_to_show: 7 }, 1200);
    matches(card.shadowRoot!, todos, view);
  });

  it.each([
    ['List', {}],
    ['List with lanes', { lanes: true }],
  ])('sizes the room over a %s’s date by the row beside it, whoever’s it is', async (_, extra) => {
    // Its date is level with that row's title (backlog item 1021), an event's or a to-do's.
    const begun: string[] = [];
    for (const items of [CHORE_ITEMS, []]) {
      lists[CHORES] = items;
      if (!items.length) lists[SHOPPING] = [];
      const top = { date_vertical_alignment: 'top', view: 'list', days_to_show: 7 };
      const card = await mount({ ...scaled, ...extra, ...top }, 1200);
      for (const over of card.shadowRoot!.querySelectorAll<HTMLElement>('.date-level')) {
        // What the lanes share stands above them, wherever it is in the markup.
        const day = over.closest('table, .lane-day')!;
        const row =
          day.querySelector<HTMLElement>('.lane-shared td.event') ??
          day.querySelector<HTMLElement>('td.event')!;
        const size = over.style.getPropertyValue(SIZE);
        expect(size).toBe(row.style.getPropertyValue(SIZE));
        begun.push(`${row.matches('.todo-cell') ? 'to-do' : 'event'} ${size}`);
      }
      card.remove();
    }
    expect(new Set(begun)).toEqual(new Set(['event 21px', 'event ', 'to-do 21px', 'to-do ']));
  });

  it.each([
    ['a calendar at its own size', { shared: BEN, larger: ANNA }, 'event '],
    ['a calendar drawn larger', { shared: ANNA, larger: ANNA }, 'event 21px'],
    ['a list drawn larger', { shared: CHORES, larger: CHORES }, 'to-do 21px'],
  ])('sizes it by the row the lanes share, above them: %s', async (_, of, first) => {
    const profile = (entity: string) => ({
      name: entity,
      ...(of.shared === entity && { lane: false }),
      [entity === CHORES ? 'todo_lists' : 'calendars']: [
        { entity, ...(of.larger === entity && { text_scale: 1.5 }) },
      ],
    });
    const card = await mount(
      {
        config_version: 8,
        entities: undefined,
        todo_lists: undefined,
        profiles: [ANNA, BEN, ...(of.shared === CHORES ? [CHORES] : [])].map(profile),
        todos: { sidebar: 'closed' },
        view: 'agenda',
        agenda: { mode: 'list', lanes: true, date_vertical_alignment: 'top' },
        days_to_show: 7,
      },
      1200,
    );
    // Every day with a shared row and another size in a lane below it.
    const begun = [...card.shadowRoot!.querySelectorAll('.lane-day')].flatMap((day) => {
      const size = (row: HTMLElement) => row.style.getPropertyValue(SIZE);
      const [top] = day.querySelectorAll<HTMLElement>('.lane-shared td.event');
      const below = [...day.querySelectorAll<HTMLElement>('.lane-cell:not(.lane-across) td.event')];
      if (!top || !below.some((row) => size(row) !== size(top))) return [];
      expect(size(day.querySelector<HTMLElement>('.date-level')!)).toBe(size(top));
      return `${top.matches('.todo-cell') ? 'to-do' : 'event'} ${size(top)}`;
    });
    expect(new Set(begun)).toEqual(new Set([first]));
  });

  it('draws the Day Panel’s and the Day List’s at it too', async () => {
    const wide = await mount({ ...scaled, view: 'month' }, 1200);
    matches((await openPanelOn(wide, '2026-06-17')).shadowRoot!, '.todo-cell-todo', 'Day Panel');
    wide.remove();
    document.body.replaceChildren();
    const narrow = await mount({ ...scaled, view: 'month' }, 375);
    matches($(narrow, '.month-day-list')!, '.todo-cell-todo', 'Day List');
  });

  it('gives a wide month’s scaled line the tracks an event at that scale takes, under a bar too', async () => {
    // Saturday under Ben's Camp: five Chores to-dos at Anna's 1.5, and Shopping's Bread.
    lists[CHORES] = [1, 2, 3, 4, 5].map((n) =>
      pushed(`z${n}`, `Sweep ${n}`, { due: '2026-06-20' }),
    );
    const card = await mount({ ...scaled, view: 'month' }, 1200);
    const root = card.shadowRoot!;
    /** The first track or column and how many a `grid-row` or `grid-column` holds. */
    const span = (value: string) => {
      const [start, count] = /^(\d+)(?: \/ span (\d+))?$/.exec(value.trim())!.slice(1).map(Number);
      return { start, count: count || 1 };
    };
    // No cell of a week is held twice, by a line, a bar or a "+N more", columns and tracks
    // spanned alike.
    let parts = 0;
    for (const week of root.querySelectorAll('.month-week')) {
      const held = new Map<string, string>();
      for (const part of week.querySelectorAll<HTMLElement>(
        '.month-line, .month-bar, .month-more',
      )) {
        parts += 1;
        const columns = span(part.style.gridColumn);
        const rows = span(part.style.gridRow);
        for (let column = columns.start; column < columns.start + columns.count; column += 1) {
          for (let track = rows.start; track < rows.start + rows.count; track += 1) {
            const at = `${column}:${track}`;
            const name = part.textContent?.replace(/\s+/g, ' ').trim() ?? '';
            expect(held.get(at), `${at} ${name}`).toBeUndefined();
            held.set(at, name);
          }
        }
      }
    }
    expect(parts).toBeGreaterThan(10);
    const event = span(
      root.querySelector<HTMLElement>('.month-line.event-text-scaled')!.style.gridRow,
    );
    expect(event.count).toBeGreaterThan(1);
    const saturday = [...root.querySelectorAll<HTMLElement>('.todo-line')].filter(
      (each) => each.dataset.todoDay === '2026-06-20',
    );
    // The bar holds the first track; Sweep 1 takes the next two as Anna's events do, and the
    // last is the day's "+N more", for the four Sweeps and Bread with no room left.
    expect(saturday.map((each) => [each.textContent?.trim(), span(each.style.gridRow)])).toEqual([
      ['Sweep 1', { start: 3, count: event.count }],
    ]);
    const more = root.querySelector<HTMLElement>(
      '.month-more.todo-cal[data-todo-day="2026-06-20"]',
    );
    expect(more?.textContent?.replace(/\s+/g, ' ').trim()).toBe('+5 more');
  });
});
