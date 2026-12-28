/**
 * The cards of the no-change proof for to-dos (`tests/todo-zero-impact.test.ts`): every case, every
 * variant it is mounted in, how one is recorded, and the control that compares the cards of one
 * build. The cases run in files of their own (`cardsShard`), since the records of all of them at once
 * filled a test process's heap.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { shardIndices, shardOf } from './file-shards';
import { type CardRecord, difference, todoWork } from './no-list-control';
import {
  type Activity,
  Recorder,
  deliverWidth,
  serializeDocument,
  serializeNodes,
  settle,
} from './zero-impact';
import * as Constants from '../../src/config/constants';
import type * as Types from '../../src/config/types';
import { dayHistory } from '../../src/interaction/day-history';
import { adoptTodoSeams } from '../../src/rendering/todo-styles';
import * as EventUtils from '../../src/utils/events';
import { LIVE_SUPPORT_STORAGE_KEY } from '../../src/utils/live-calendars';
import * as Loader from '../../src/utils/todos-loader';
import { configFingerprint } from '../../src/utils/view-choice';
import '../../src/calendar-card-pro';

export const NOW = new Date('2026-06-17T10:00:00Z');
export const ANNA = 'calendar.anna';
export const BEN = 'calendar.ben';
const FAMILY = 'calendar.family';

interface RawEvent {
  calendar: string;
  summary: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  location?: string;
}

const timed = (calendar: string, summary: string, date: string, from: string, to: string) => ({
  calendar,
  summary,
  start: { dateTime: `${date}T${from}:00Z` },
  end: { dateTime: `${date}T${to}:00Z` },
});

/** Two calendars, a busy Thursday for Month's "+N more", and an all-day stretch. */
const EVENTS: RawEvent[] = [
  timed(ANNA, 'Standup', '2026-06-17', '08:00', '08:15'),
  { ...timed(ANNA, 'Dentist', '2026-06-17', '15:00', '16:00'), location: 'Main Street 1' },
  timed(BEN, 'Football', '2026-06-17', '18:00', '19:30'),
  timed(ANNA, 'Review', '2026-06-18', '09:00', '10:00'),
  timed(ANNA, 'Lunch with David', '2026-06-18', '12:00', '13:00'),
  timed(BEN, 'Swimming', '2026-06-18', '16:00', '17:00'),
  timed(BEN, 'Piano', '2026-06-18', '17:30', '18:15'),
  timed(ANNA, 'Book club', '2026-06-18', '19:00', '21:00'),
  { calendar: BEN, summary: 'Camp', start: { date: '2026-06-19' }, end: { date: '2026-06-22' } },
  timed(ANNA, 'Haircut', '2026-06-24', '11:00', '11:30'),
];

/** The words the card borrows from Home Assistant; anything else falls back to its own. */
export const STRINGS: Record<string, string> = {
  'ui.common.reset': 'Reset',
  'ui.common.refresh': 'Refresh',
  'ui.common.previous': 'Previous',
  'ui.common.next': 'Next',
  'ui.common.close': 'Close',
  'ui.components.calendar.my_calendars': 'My calendars',
  'ui.components.calendar.event.add': 'Add event',
};

/** What listens to the fake connection, by event, so a case can lose it and get it back. */
const onConnection = new Map<string, Set<() => void>>();

/**
 * A Home Assistant for the card, every call and message written to the recorder. The connection
 * refuses the calendar subscription as Home Assistant before 2026.5 does, so the card polls
 * (AGENTS.md), and refuses `todo/item/subscribe` the same way: no case here is about to-dos.
 */
export function fakeHass(recorder: Recorder): Types.Hass {
  const state = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { friendly_name: name, supported_features: 7 },
    last_changed: '2026-06-17T08:00:00Z',
    last_updated: '2026-06-17T08:00:00Z',
  });
  const send = (label: string, message: unknown) =>
    recorder.message(`${label} ${JSON.stringify(message)}`);
  return recorder.recordHass({
    states: {
      [ANNA]: state(ANNA, 'Anna'),
      [BEN]: state(BEN, 'Ben'),
      [FAMILY]: state(FAMILY, 'Family'),
      'todo.chores': { ...state('todo.chores', 'Chores'), state: '2' },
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
      subscribeMessage: (_callback: unknown, message: { type: string }) => {
        send('subscribeMessage', message);
        return message.type === 'calendar/event/subscribe' || message.type === 'todo/item/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => send('unsubscribe', message));
      },
      subscribeEvents: (_callback: unknown, type: string) => {
        send('subscribeEvents', type);
        return Promise.resolve(() => send('unsubscribeEvents', type));
      },
      sendMessagePromise: (message: unknown) => {
        send('sendMessagePromise', message);
        return Promise.resolve({});
      },
      addEventListener: (type: string, listener: () => void) => {
        send('connection.addEventListener', type);
        onConnection.set(type, (onConnection.get(type) ?? new Set()).add(listener));
      },
      removeEventListener: (type: string, listener: () => void) => {
        send('connection.removeEventListener', type);
        onConnection.get(type)?.delete(listener);
      },
    },
    callWS: (message: unknown) => {
      send('callWS', message);
      return Promise.resolve({});
    },
    callService: (domain: string, service: string, data: unknown) => {
      send('callService', [domain, service, data]);
      return Promise.resolve({});
    },
    callApi: (method: string, path: string) => {
      send('callApi', [method, path]);
      const [, id, query] = /^calendars\/([^?]+)\?(.*)$/.exec(path) ?? [];
      if (!id) return Promise.resolve([]);
      const params = new URLSearchParams(query);
      const from = Date.parse(params.get('start')!);
      const to = Date.parse(params.get('end')!);
      const at = (when: { dateTime?: string; date?: string }) =>
        Date.parse(when.dateTime ?? `${when.date}T00:00:00Z`);
      return Promise.resolve(
        EVENTS.filter(
          (event) => event.calendar === id && at(event.start) < to && at(event.end) > from,
        ).map(({ calendar: _calendar, ...event }) => structuredClone(event)),
      );
    },
    localize: (key: string) => STRINGS[key] ?? '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  }) as unknown as Types.Hass;
}

/** One case: a card, the width it is laid out at, and what is done to it once drawn. */
export interface Case {
  readonly name: string;
  readonly config: Record<string, unknown>;
  readonly width: number;
  /** Lays the card out as a browser would where happy-dom cannot; returns its undoing. */
  readonly layout?: (width: number) => () => void;
  /**
   * What a viewer does once it is drawn. Each step notes what it pressed, or that nothing
   * matched, which is a variant's honest answer where it draws another layout (`view: todos`).
   */
  readonly act?: (card: CardUnderTest, notes: string[]) => Promise<void>;
  /**
   * A card with a to-do list mounted, drawn and removed before this one, unrecorded, with ten
   * seconds after it for whatever it leaves running to finish.
   */
  readonly afterListCard?: boolean;
  /** The configuration this card is mounted with first, unrecorded, before its own replaces it. */
  readonly reconfiguredFrom?: Record<string, unknown>;
  /** What storage holds beyond the full legacy map. */
  readonly storage?: Record<string, string>;
  /** When it is mounted, where that is not {@link NOW}. */
  readonly from?: Date;
  /** How often it walks every state of `hass` for calendars; the control takes any other as to-dos'. */
  readonly walks?: number;
}

export interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
}

const root = (card: CardUnderTest): ShadowRoot => card.shadowRoot!;

/** Every element the card drew whose text includes `words`, among those taking a press. */
function pressable(card: CardUnderTest, words: string): HTMLElement[] {
  return [...root(card).querySelectorAll<HTMLElement>('[role="button"], button')].filter(
    (element) => element.textContent?.includes(words),
  );
}

/** Lets a step's renders, frames and short timers run, the way a second of real time would. */
export async function play(card: CardUnderTest | null, ms = 1000): Promise<void> {
  const elements = [
    card,
    ...document.body.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>('*'),
  ];
  await settle(elements);
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle(elements, 1);
  }
  await settle(elements);
}

/** Opens the first event button showing `summary`, as a mouse does. */
async function openEvent(card: CardUnderTest, summary: string, notes: string[]): Promise<void> {
  const button = pressable(card, summary)[0];
  notes.push(button ? `pressed the event ${summary}` : `no event showing ${summary}`);
  button?.click();
  await play(card);
}

export const TOOLBAR = { show: true };

/** Own toolbar buttons, enough to fold some away on a narrow card. */
const OWN_BUTTONS = [
  { icon: 'mdi:arrow-left', name: 'Back', tap_action: { action: 'back' } },
  {
    icon: 'mdi:view-dashboard-outline',
    name: 'Main dashboard',
    tap_action: { action: 'navigate', navigation_path: '/lovelace/0' },
  },
  { icon: 'mdi:lamp', name: 'Hall lamp', entity: 'light.hall', tap_action: { action: 'toggle' } },
  { icon: 'mdi:weather-partly-cloudy', tap_action: { action: 'more-info' } },
];

/** Presses the first element matching `selector` in the card. */
async function press(card: CardUnderTest, selector: string, notes: string[]): Promise<void> {
  const element = root(card).querySelector<HTMLElement>(selector);
  notes.push(element ? `pressed ${selector}` : `nothing matched ${selector}`);
  element?.click();
  await play(card);
}

/**
 * A heading row whose legend chips need 500px of the room it leaves them, as the browser would
 * lay it out; every other element measures as happy-dom measures it, nothing.
 *
 * @returns Removes the stand-in
 */
function chipsTooWide(width: number): () => void {
  const real = HTMLElement.prototype.getBoundingClientRect;
  const box = (left: number, right: number) =>
    ({
      x: left,
      y: 0,
      left,
      top: 0,
      right,
      bottom: 40,
      width: right - left,
      height: 40,
    }) as DOMRect;
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.localName === 'calendar-card-pro-dev') return box(0, width);
    if (!this.closest('.toolbar-heading')) return real.call(this);
    const classes = this.classList;
    if (classes.contains('toolbar-heading')) return box(0, width);
    if (classes.contains('toolbar-month') || classes.contains('toolbar-month-probe')) {
      return box(0, 20);
    }
    if (classes.contains('toolbar-legend')) return box(20, width);
    if (classes.contains('legend-chips')) return box(20, 520);
    return real.call(this);
  });
  return () => spy.mockRestore();
}

/**
 * A heading row whose five legend chips, 80px each and 5px apart, need 420px of the 344px it leaves
 * chips that fit, while the strip's 324px holds three of them and their gaps, 250px: the one card
 * whose chips scroll rather than fold since v7.2. Laid out as `chipsTooWide`, with each chip
 * measured and the stylesheet's gaps, as the browser would.
 *
 * @returns Removes the stand-in
 */
function chipsScroll(width: number): () => void {
  const real = HTMLElement.prototype.getBoundingClientRect;
  const box = (left: number, right: number) =>
    ({
      x: left,
      y: 0,
      left,
      top: 0,
      right,
      bottom: 40,
      width: right - left,
      height: 40,
    }) as DOMRect;
  const rect = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      if (this.localName === 'calendar-card-pro-dev') return box(0, width);
      if (!this.closest('.toolbar-heading')) return real.call(this);
      const classes = this.classList;
      if (classes.contains('toolbar-heading')) return box(0, width);
      if (classes.contains('toolbar-month') || classes.contains('toolbar-month-probe')) {
        return box(0, 20);
      }
      if (classes.contains('toolbar-legend')) return box(20, width);
      if (classes.contains('legend-chips')) return box(20, 440);
      if (classes.contains('legend-chip')) return box(0, 80);
      return real.call(this);
    });
  const realStyle = window.getComputedStyle.bind(window);
  const style = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const computed = realStyle(element, pseudo);
    const classes = (element as HTMLElement).classList;
    if (classes?.contains('toolbar-heading')) {
      const gap = classes.contains('chips-scroll') ? '16px' : '8px';
      return { ...computed, columnGap: gap } as CSSStyleDeclaration;
    }
    if (classes?.contains('legend-chips')) {
      return { ...computed, columnGap: '5px' } as CSSStyleDeclaration;
    }
    if (classes?.contains('toolbar-legend')) {
      const strip = classes.contains('scrolls');
      return {
        ...computed,
        paddingLeft: '4px',
        paddingRight: '4px',
        marginLeft: '-4px',
        marginRight: strip ? '0px' : '-4px',
      } as CSSStyleDeclaration;
    }
    return computed;
  });
  return () => {
    rect.mockRestore();
    style.mockRestore();
  };
}

/**
 * Home Assistant's dialog manager, as far as `show-dialog` goes: each dialog made once, handed
 * `hass` and shown, and attached to the document so the record holds it.
 */
export function dialogManager(recorder: Recorder): () => void {
  const made = new Map<string, HTMLElement & { hass?: unknown; showDialog(p: unknown): void }>();
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: unknown }>).detail;
    recorder.message(`show-dialog ${detail.dialogTag}`);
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

/** Every card the proof is taken on. */
export const CASES: ReadonlyArray<Case> = [
  { name: 'list-toolbar-off', config: { view: 'list', days_to_show: 3 }, width: 400 },
  {
    name: 'list-toolbar-default',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
  },
  { name: 'columns', config: { view: 'column', days_to_show: 3, toolbar: TOOLBAR }, width: 900 },
  { name: 'list-lanes', config: { view: 'list', days_to_show: 3, lanes: true }, width: 800 },
  { name: 'column-lanes', config: { view: 'column', days_to_show: 3, lanes: true }, width: 900 },
  { name: 'grid', config: { view: 'grid', days_to_show: 3, toolbar: TOOLBAR }, width: 900 },
  { name: 'month-wide', config: { view: 'month', toolbar: TOOLBAR }, width: 900 },
  { name: 'month-narrow-day-list', config: { view: 'month', toolbar: TOOLBAR }, width: 360 },
  {
    name: 'day-panel-open',
    config: { view: 'month', toolbar: TOOLBAR },
    width: 900,
    act: (card, notes) => press(card, '.month-more', notes),
  },
  {
    name: 'event-popover-open',
    config: {
      view: 'list',
      days_to_show: 3,
      toolbar: TOOLBAR,
      event_tap_action: { action: 'details' },
    },
    width: 800,
    act: (card, notes) => openEvent(card, 'Dentist', notes),
    // For the calendars it can write to (`event-map.ts`).
    walks: 1,
  },
  {
    name: 'overlay-open',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, overlay: true } },
    width: 800,
    act: (card, notes) => press(card, '.overlay-button', notes),
  },
  {
    name: 'toolbar-folded-own-buttons',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, buttons: OWN_BUTTONS } },
    width: 378,
  },
  {
    name: 'switcher-collapsed',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 300,
  },
  {
    name: 'legend-menu-open',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, legend: 'menu' } },
    width: 800,
    act: (card, notes) => press(card, '.legend-button', notes),
  },
  {
    name: 'legend-chips',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, legend: 'chips' } },
    width: 900,
  },
  {
    name: 'legend-chips-folded',
    config: {
      view: 'list',
      days_to_show: 3,
      title: 'Family',
      toolbar: {
        show: true,
        legend: 'chips',
        refresh: true,
        navigation: false,
        reset: false,
        view_switcher: false,
      },
    },
    width: 380,
    layout: chipsTooWide,
  },
  {
    // Chips that do not all fit while three do: they scroll beside the filter button.
    name: 'legend-chips-scrolling',
    config: {
      view: 'list',
      days_to_show: 3,
      title: 'Family',
      entities: [ANNA, BEN, FAMILY, 'calendar.leo', 'calendar.mia'],
      toolbar: {
        show: true,
        legend: 'chips',
        refresh: true,
        navigation: false,
        reset: false,
        view_switcher: false,
      },
    },
    width: 380,
    layout: chipsScroll,
  },
  {
    // A viewer's choices, then Reset: what is stored, and that the legacy map keeps its bytes.
    name: 'choices-then-reset',
    config: {
      view: 'list',
      days_to_show: 3,
      toolbar: { show: true, legend: 'chips', reset: true },
    },
    width: 900,
    act: async (card, notes) => {
      await press(card, '.view-switcher [data-view="month"]', notes);
      await press(card, '.legend-chips [data-calendar="profile:ben"]', notes);
      await press(card, '.reset-button', notes);
    },
  },
  {
    // Whatever a card with lists leaves on the page, this card neither sees nor shares.
    name: 'after-a-list-card',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
    afterListCard: true,
  },
  {
    // A card that had a list and lost it in an edit is a card without lists from then on.
    name: 'reconfigured-from-a-list',
    config: { view: 'month', toolbar: TOOLBAR },
    width: 900,
    reconfiguredFrom: {
      view: 'month',
      toolbar: TOOLBAR,
      todo_lists: ['todo.chores'],
      todos: { sidebar: 'open' },
    },
  },
  {
    name: 'detached-and-reattached',
    config: { view: 'grid', days_to_show: 3, toolbar: TOOLBAR },
    width: 900,
    act: async (card, notes) => {
      const parent = card.parentNode!;
      card.remove();
      await play(null);
      parent.appendChild(card);
      deliverWidth(card, 900);
      await play(card);
      notes.push('detached and reattached');
    },
  },
  {
    // A to-do card on this device stored choices under the to-do key; this card never reads it.
    name: 'todo-key-stored',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, legend: 'chips' } },
    width: 900,
    storage: {
      calendar_card_pro_todo_choice: JSON.stringify({
        version: 1,
        choices: { abc123: { surface: 'todos', sidebarOpen: true, hiddenLists: ['todo.chores'] } },
      }),
    },
    act: (card, notes) => press(card, '.legend-chips [data-calendar="profile:ben"]', notes),
  },
];

/**
 * Every configuration without a valid to-do list (spec §21). Each is laid over the case's own,
 * a toolbar member into the case's toolbar.
 */
export const VARIANTS: ReadonlyArray<
  readonly [string, (config: Record<string, unknown>) => Record<string, unknown>]
> = [
  ['no key', (config) => config],
  ['todo_lists: []', (config) => ({ ...config, todo_lists: [] })],
  ['todo_lists: null', (config) => ({ ...config, todo_lists: null })],
  ['todo_lists: [calendar.family]', (config) => ({ ...config, todo_lists: [FAMILY] })],
  ['todo_lists: [{ name }]', (config) => ({ ...config, todo_lists: [{ name: 'x' }] })],
  ['todos: block', (config) => ({ ...config, todos: { show_completed: false } })],
  [
    'toolbar.todos',
    (config) => ({ ...config, toolbar: { ...(config.toolbar as object), todos: true } }),
  ],
  ['overlay.todo_lists', (config) => ({ ...config, overlay: { todo_lists: ['todo.chores'] } })],
  ['overlay.todos', (config) => ({ ...config, overlay: { todos: { allow_delete: false } } })],
  ['overlay.toolbar.todos', (config) => ({ ...config, overlay: { toolbar: { todos: true } } })],
  ['view: todos', (config) => ({ ...config, view: 'todos' })],
  [
    'switcher names todos',
    // In v8's words: a list in v7's could name every layout but Year.
    (config) => ({ ...config, views: ['agenda', 'time_grid', 'month', 'year', 'todos'] }),
  ],
  [
    'todos: policy and lock',
    (config) => ({
      ...config,
      todos: { sidebar: 'open', sidebar_mode: 'today', allow_edit: false },
    }),
  ],
];

/** Storage as a device that has used fifty other cards finds it: the legacy map, full. */
export function seededStorage(): Record<string, string> {
  const choices: Record<string, unknown> = {};
  for (let at = 0; at < 50; at += 1) {
    const fingerprint = configFingerprint({
      type: 'custom:calendar-card-pro',
      entities: [`calendar.other_${at}`],
    });
    choices[fingerprint] = {
      view: at % 2 === 0 ? 'month' : 'list',
      hidden: at % 5 === 0 ? [`calendar.other_${at}`] : undefined,
    };
  }
  return { calendar_card_pro_view_choice: JSON.stringify({ version: 1, choices }) };
}

/**
 * Waits for every load of `todos.js` asked for so far, and what the card does once it lands, so a
 * card with lists mounted unrecorded is done with it before anything is recorded again; a slow
 * machine would otherwise land it inside the next record.
 */
export async function settleLoads(card: CardUnderTest | null): Promise<void> {
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await play(card, 0);
}

/**
 * Mounts one case under one variant, acts on it, removes it, and returns its record: the
 * document while drawn, then the activity from mounting to removal.
 */
export async function record(
  entry: Case,
  variant: (config: Record<string, unknown>) => Record<string, unknown>,
): Promise<CardRecord> {
  const recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(entry.from ?? NOW);
  EventUtils.clearPageStore();
  onConnection.clear();
  recorder.install({ ...seededStorage(), ...entry.storage });
  const stopDialogs = dialogManager(recorder);
  const stopLayout = entry.layout?.(entry.width);
  const full = (config: Record<string, unknown>) => ({
    type: 'custom:calendar-card-pro',
    entities: [ANNA, BEN],
    ...config,
  });
  try {
    if (entry.afterListCard) {
      recorder.pause();
      const sibling = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
      sibling.setConfig(full({ ...entry.config, todo_lists: ['todo.chores'] }));
      sibling.hass = fakeHass(recorder);
      document.body.appendChild(sibling);
      await play(sibling);
      await settleLoads(sibling);
      sibling.remove();
      await play(null, 10_000);
      document.body.replaceChildren();
      recorder.resume();
    }
    let loadsBefore = vi.mocked(Loader.loadTodos).mock.calls.length;
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    if (entry.reconfiguredFrom) {
      recorder.pause();
      card.setConfig(full(entry.reconfiguredFrom));
      card.hass = fakeHass(recorder);
      document.body.appendChild(card);
      await play(card, 0);
      deliverWidth(card, entry.width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await play(card);
      await settleLoads(card);
      recorder.resume();
      loadsBefore = vi.mocked(Loader.loadTodos).mock.calls.length;
      card.setConfig(full(variant(entry.config)));
      await play(card);
    } else {
      card.setConfig(full(variant(entry.config)));
      card.hass = fakeHass(recorder);
      document.body.appendChild(card);
      await play(card, 0);
      deliverWidth(card, entry.width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await play(card);
    }
    const notes: string[] = [];
    if (entry.act) await entry.act(card, notes);
    const dom = [...notes.map((note) => `#act ${note}`), serializeDocument()].join('\n');
    card.remove();
    await play(null);
    document.body.replaceChildren();
    await play(null, 0);
    const loads = vi.mocked(Loader.loadTodos).mock.calls.length - loadsBefore;
    return {
      dom,
      activity: withoutLiveSupport(recorder.activity()),
      loads,
      elementListeners: [...recorder.elementListeners],
      session: [...recorder.sessionCalls],
    };
  } finally {
    stopLayout?.();
    stopDialogs();
    document.body.replaceChildren();
    recorder.uninstall();
    vi.useRealTimers();
  }
}

/** Each case's records so far, by its variants' names, which its record and its control share. */
const taken = new Map<Case, Promise<Map<string, CardRecord>>>();

/**
 * What each variant of a case does, taken once.
 *
 * @param entry - The case
 * @returns The variants' records, in order
 */
function recordsOf(entry: Case): Promise<Map<string, CardRecord>> {
  const take = async () => {
    const records = new Map<string, CardRecord>();
    for (const [name, variant] of VARIANTS) records.set(name, await record(entry, variant));
    return records;
  };
  const records = taken.get(entry) ?? take();
  taken.set(entry, records);
  return records;
}

/**
 * Every variant's record for a case. Each distinct document and each distinct activity is
 * written once, and every variant names the two it produced.
 */
async function recordAll(entry: Case): Promise<string> {
  const doms: string[] = [];
  const activities: string[] = [];
  const index: string[] = [];
  const intern = (list: string[], text: string) => {
    const at = list.indexOf(text);
    if (at !== -1) return at + 1;
    list.push(text);
    return list.length;
  };
  for (const [name, { dom, activity: done }] of await recordsOf(entry)) {
    const activity = JSON.stringify(done, null, 2);
    // The case itself must reach what it acts on; only another layout may miss it.
    if (name === 'no key') expect(dom).not.toMatch(/^#act (nothing matched|no event)/m);
    index.push(`${name}: dom ${intern(doms, dom)}, activity ${intern(activities, activity)}`);
  }
  return [
    `# ${entry.name}`,
    ...index,
    ...doms.map((text, at) => `## dom ${at + 1}\n${text}`),
    ...activities.map((text, at) => `## activity ${at + 1}\n${text}`),
    '',
  ].join('\n');
}

/**
 * Mounts a first card before a file's tests, which warms what the module keeps for the page, so no
 * record depends on being first, and cleans up after each test.
 *
 * @returns What that first card did, which the control reads
 */
export function useCards(): () => CardRecord {
  let first: CardRecord;
  beforeAll(async () => {
    // Once per page, as its first dialog opens: which card's that is says nothing of to-dos.
    (dayHistory as unknown as { _guard(): void })._guard();
    first = await record(CASES[0], (config) => config);
  }, 120_000);

  beforeEach(() => {
    document.body.replaceChildren();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  return () => first;
}

/**
 * The one case allowed to differ: `reconfigured-from-a-list`, a card whose
 * lists really loaded before its configuration dropped them. A card with lists draws them in a
 * template of its own, so dropping the last list rebuilds the card's DOM once. That is approved,
 * and reversible should a later landing draw lists inside the plain template; every card that
 * never had lists stays byte for byte as recorded.
 *
 * Its record is compared, unchanged, after a rule that allows the rebuild and nothing more:
 *
 * 1. Each style attribute is read as its declarations, sorted. A fresh element writes its styles
 *    in Lit's order and spacing; one updated in place is written back by the CSSOM.
 * 2. Each resize observer is named by the functions that make and stop it rather than by number,
 *    and one stop, make and observe of the head-pin observer and of the month probes' observer
 *    is dropped: the rebuild stops the observers watching the old elements and makes new ones
 *    for the new elements.
 * 3. Each activity record may hold the card letting go of the lists it had, once each and nothing
 *    more, since a card that drops its lists must release their leases or leak their
 *    subscriptions: the list's 5 s linger timer (`releaseList`), the day-boundary timer stopped
 *    with the store's last consumer (`armBoundary`), and the store's `visibilitychange` listener
 *    removed with it. The timers after the linger's are numbered as though it were absent. That
 *    the release then finishes, with nothing of the lists left, is proved apart below.
 * 3a. Likewise, once each, the sidebar it drew letting go of what it held: its measuring observer
 *    disconnected (`sidebar.ts` › `dispose`), and the input-modality listeners it started removed
 *    (`Session.stopModality`). A card that drops its lists with the sidebar open must, or it leaks
 *    them. Activity records that are then byte for byte the same, once rules 2 and 3 have
 *    named each observer by its role, taken out the release and numbered the timers in order, are
 *    one record (`activitiesOnce`): `todos.js` arriving at another moment while the card was set
 *    up numbers the observers apart. Nothing else is ignored, and two records one line apart stay
 *    two, which fails.
 * 4. Three declarations may differ, each exactly once, because happy-dom's CSSOM gets the
 *    in-place path the record took wrong where a browser does not. Measured in this suite, and in
 *    Chromium and WebKit, where a card reconfigured in place, one rebuilt and a fresh one hold the
 *    same declarations and computed styles for all three:
 *    - Lit clears a property it never wrote with `style.opacity = null`, which happy-dom writes
 *      as `opacity: null`;
 *    - happy-dom keeps `height: 760px` when Lit clears it with `style.height = null`;
 *    - happy-dom drops a `color-mix()` background once it writes a style back in place.
 *
 * 5. The one fade's observers (`edge-fade.ts`) are left out: each scroller drawn has one of its own,
 *    so the rebuild makes them again with it. Every other record holds them line for line.
 *
 * Anything else, an element, a text node, a declaration or an observer, fails it.
 */
export const REBUILT_ONCE = 'reconfigured-from-a-list';

/** A resize observer's role, by the functions that make and stop it. */
const OBSERVER_ROLES: Readonly<Record<string, string>> = {
  syncHeadPin: 'head pin',
  stopHeadPinObserver: 'head pin',
  watchMonthProbes: 'month probes',
  stopMonthProbes: 'month probes',
};

/** The observers the rebuild makes again, once each. */
const REMADE = ['head pin', 'month probes'];

/** The card letting go of the lists it had: once each in every activity record. */
const RELEASE = [
  /^\s*"#\d+ setTimeout\(5000\) by releaseList @ src\/todos\/store\.ts",?$/,
  /^\s*"clearTimeout\((?:#\d+|unknown)\) by armBoundary @ src\/todos\/store\.ts",?$/,
  /^\s*"document remove visibilitychange by Object\.release @ src\/todos\/store\.ts",?$/,
  /^\s*"ResizeObserver #\d+ disconnect by Object\.dispose @ src\/todos\/sidebar\.ts",?$/,
  /^\s*"document remove keydown true by Session\.stopModality @ src\/todos\/checkoff\.ts",?$/,
  /^\s*"document remove pointerdown true by Session\.stopModality @ src\/todos\/checkoff\.ts",?$/,
];

/**
 * A record without the release's lines, once each in every activity record, its timers numbered
 * again in order of scheduling, and each line without the comma a removed neighbor leaves.
 *
 * @param text - A record
 * @returns The record, or why the release is not as the rule allows
 */
function withoutRelease(text: string): { lines: string[] } | { error: string } {
  const lines: string[] = [];
  let counts: number[] | undefined;
  const sections: number[][] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      counts = line.startsWith('## activity') ? RELEASE.map(() => 0) : undefined;
      if (counts) sections.push(counts);
    }
    const which = RELEASE.findIndex((pattern) => pattern.test(line));
    if (which === -1) {
      lines.push(line);
      continue;
    }
    if (!counts) return { error: `a release line outside an activity record: ${line}` };
    counts[which] += 1;
  }
  const off = sections.find((each) => each.some((count) => count !== 1));
  if (off) return { error: `release lines ${off}` };
  return { lines: renumberTimers(lines) };
}

/**
 * A record's lines with each activity record's timers numbered in order of scheduling, and no
 * closing comma on an activity line. The record's DOM is left exactly as it is.
 *
 * @param lines - The record's lines
 * @returns The lines
 */
function renumberTimers(lines: readonly string[]): string[] {
  let numbers: Map<string, number> | undefined;
  return lines.map((line) => {
    if (line.startsWith('## ')) numbers = line.startsWith('## activity') ? new Map() : undefined;
    if (!numbers) return line;
    const timer =
      /"(?:#(\d+) (?:setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\(|(?:clearTimeout|clearInterval|cancelAnimationFrame|cancelIdleCallback)\(#(\d+)\))/.exec(
        line,
      );
    const id = timer?.[1] ?? timer?.[2];
    let renamed = line;
    if (id !== undefined) {
      if (!numbers.has(id)) numbers.set(id, numbers.size);
      renamed = line.replace(`#${id}`, `#${numbers.get(id)}`);
    }
    return renamed.replace(/,$/, '');
  });
}

/** The declarations happy-dom's in-place path records otherwise: property, recorded, rebuilt. */
const HAPPY_DOM_IN_PLACE: ReadonlyArray<readonly [string, string | undefined, string | undefined]> =
  [
    ['opacity', 'null', undefined],
    ['height', '760px', undefined],
    // Ben's bar, in his Automatic color, the card's second profile's (DESIGN A22).
    ['background-color', undefined, 'color-mix(in srgb, var(--red-color) 20%, transparent)'],
  ];

const OBSERVER_LINE = /ResizeObserver #\d+ (?:created|observe|disconnect).* by \w+\.(\w+) @/;
const STYLE = / style="([^"]*)"/g;

/**
 * A record's lines with each observer of a known role named by it, and without the fade's.
 *
 * @param text - A record
 * @returns Its lines
 */
const namedObservers = (text: string) =>
  text
    .split('\n')
    .filter((line) => !line.includes('@ src/rendering/edge-fade.ts'))
    .map((line) => {
      const role = OBSERVER_ROLES[OBSERVER_LINE.exec(line)?.[1] ?? ''];
      // The comma after a list's line, which the last has not, says nothing of the observer.
      const bare = line.includes('"ResizeObserver #') ? line.replace(/,$/, '') : line;
      return role ? bare.replace(/#\d+/, `[${role}]`) : bare;
    });

/**
 * A record's lines with each activity record written once: equal records merged, and every
 * variant's line naming the one it now has.
 *
 * @param lines - A record's lines
 * @returns Its lines
 */
function activitiesOnce(lines: readonly string[]): string[] {
  const sections: string[][] = [];
  const head: string[] = [];
  for (const line of lines) {
    if (line.startsWith('## ')) sections.push([line]);
    else if (sections.length) sections[sections.length - 1].push(line);
    else head.push(line);
  }
  const bodies: string[] = [];
  const number = new Map<string, number>();
  for (const section of sections) {
    const at = /^## activity (\d+)$/.exec(section[0])?.[1];
    if (at === undefined) continue;
    const body = section.slice(1).join('\n');
    if (!bodies.includes(body)) bodies.push(body);
    number.set(at, bodies.indexOf(body) + 1);
  }
  return [
    ...head.map((line) =>
      line.replace(/, activity (\d+)$/, (_whole, at: string) => `, activity ${number.get(at)}`),
    ),
    ...sections.filter((section) => !section[0].startsWith('## activity')).flat(),
    ...bodies.flatMap((body, at) => [`## activity ${at + 1}`, ...body.split('\n')]),
  ];
}

/**
 * A record with one variant pointed at a copy of its activity record in which one line other
 * than an observer's differs: a delay one millisecond longer.
 *
 * @param lines - A record's lines
 * @param variant - The variant
 * @returns The record's lines
 */
function apartByOneLine(lines: readonly string[], variant: string): string[] {
  const at = lines.findIndex((line) => line.startsWith(`${variant}: `));
  const number = /, activity (\d+)$/.exec(lines[at])![1];
  const start = lines.indexOf(`## activity ${number}`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  const section = lines.slice(start + 1, end === -1 ? undefined : end);
  const changed = section.findIndex((line) =>
    /"#\d+ setTimeout\((\d+)\) by CalendarCard/.test(line),
  );
  expect(changed).toBeGreaterThan(-1);
  const copy = section.map((line, index) =>
    index === changed
      ? line.replace(/setTimeout\((\d+)\)/, (_w, ms: string) => `setTimeout(${Number(ms) + 1})`)
      : line,
  );
  const last = Math.max(...lines.map((line) => Number(/^## activity (\d+)$/.exec(line)?.[1] ?? 0)));
  return [
    ...lines.map((line, index) =>
      index === at ? line.replace(/, activity \d+$/, `, activity ${last + 1}`) : line,
    ),
    `## activity ${last + 1}`,
    ...copy,
  ];
}

/**
 * A style attribute's declarations.
 *
 * @param css - Its text
 * @returns Each property's value
 */
function declarations(css: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const declaration of css.split(';')) {
    const at = declaration.indexOf(':');
    if (at > 0) found.set(declaration.slice(0, at).trim(), declaration.slice(at + 1).trim());
  }
  return found;
}

/**
 * How a rebuilt record differs from its record beyond the rebuild, as the rule above reads it.
 *
 * @param rebuilt - The record taken of the card that had lists
 * @param recorded - The record as written
 * @returns Where it differs beyond the rule, or null where it does not
 */
function beyondRebuild(rebuilt: string, recorded: string): string | null {
  const released = withoutRelease(rebuilt);
  if ('error' in released) return released.error;
  const ours = activitiesOnce(namedObservers(released.lines.join('\n')));
  const kept: string[] = [];
  const remade: string[] = [];
  for (let at = 0; at < ours.length; at += 1) {
    const role = /ResizeObserver \[([^\]]+)\] disconnect/.exec(ours[at])?.[1];
    if (role && ours[at + 1]?.includes(`ResizeObserver [${role}] created`)) {
      remade.push(role);
      at += 1;
      while (ours[at + 1]?.includes(`ResizeObserver [${role}] observe`)) at += 1;
      continue;
    }
    kept.push(ours[at]);
  }
  if ([...remade].sort().join() !== REMADE.join()) return `observers made again: ${remade}`;
  const theirs = namedObservers(renumberTimers(recorded.split('\n')).join('\n'));
  if (kept.length !== theirs.length) return `${kept.length} lines, not ${theirs.length}`;
  const used = HAPPY_DOM_IN_PLACE.map(() => 0);
  for (const [line, mine] of kept.entries()) {
    const written = theirs[line];
    if (mine === written) continue;
    if (mine.replace(STYLE, '') !== written.replace(STYLE, '')) return `line ${line + 1}`;
    const styles = [...mine.matchAll(STYLE)].map((match) => declarations(match[1]));
    const writtenStyles = [...written.matchAll(STYLE)].map((match) => declarations(match[1]));
    for (const [index, style] of styles.entries()) {
      const other = writtenStyles[index];
      for (const property of new Set([...style.keys(), ...other.keys()])) {
        if (style.get(property) === other.get(property)) continue;
        const quirk = HAPPY_DOM_IN_PLACE.findIndex(
          ([name, before, after]) =>
            name === property && before === other.get(property) && after === style.get(property),
        );
        if (quirk === -1) return `line ${line + 1}: ${property}`;
        used[quirk] += 1;
      }
    }
  }
  return used.every((count) => count === 1) ? null : `happy-dom differences used ${used}`;
}

/** What a case draws and does, held to its record. */
function recordsTheSame(entry: Case): void {
  // Thirteen mounts each, so a machine busy with other runs needs more than the default.
  it(`records the same: ${entry.name}`, { timeout: 120_000 }, async () => {
    const load = vi.mocked(Loader.loadTodos);
    const before = load.mock.results.length;
    const path = `./__snapshots__/todo-zero-impact/${entry.name}.txt`;
    const text = await recordAll(entry);
    if (entry.name === REBUILT_ONCE) {
      const recorded = readFileSync(join(process.cwd(), 'tests', path), 'utf8');
      expect(text, 'the rebuild is gone: compare this case strictly').not.toBe(recorded);
      expect(beyondRebuild(text, recorded)).toBeNull();
      // The rule rejects anything else: an element, a text node, a declaration, an observer.
      const lines = text.split('\n');
      const card = lines.findIndex((line) => line.includes('<ha-card'));
      const words = lines.findIndex((line, at) => at > card && /^\s+"[^"]+"$/.test(line));
      const planted = [
        [...lines.slice(0, card + 1), '<span class="planted"></span>', ...lines.slice(card + 1)],
        lines.map((line, at) => (at === words ? line.replace(/"$/, ' planted"') : line)),
        lines.map((line, at) =>
          at === card ? line.replace('style="', 'style="color:red;') : line,
        ),
        lines.flatMap((line) =>
          line.includes('ResizeObserver #0 disconnect')
            ? ['"ResizeObserver #9 created by ScrollController.syncHeadPin @ x",', line]
            : [line],
        ),
        // A second linger timer, where the release allows one per record.
        lines.flatMap((line) =>
          RELEASE[0].test(line) ? [line, line.replace(/#\d+/, '#99')] : [line],
        ),
        // A second removal of the sidebar's modality listener, where it is allowed once.
        lines.flatMap((line) => (RELEASE[4].test(line) ? [line, line] : [line])),
        // Two variants one line apart beyond their observers' numbers, which are never merged.
        apartByOneLine(lines, 'todo_lists: []'),
      ];
      for (const change of planted)
        expect(beyondRebuild(change.join('\n'), recorded)).not.toBeNull();
    } else {
      await expect(text).toMatchFileSnapshot(path);
    }
    const loaded = load.mock.results.slice(before);
    if (entry.afterListCard || entry.reconfiguredFrom) {
      // The card with lists before it really had the runtime, so its leaving is what is proved.
      expect(loaded.length).toBeGreaterThan(0);
      for (const result of loaded) await expect(result.value).resolves.toHaveProperty('store');
    } else {
      expect(loaded).toEqual([]);
    }
  });
}

export type Lay = (config: Record<string, unknown>) => Record<string, unknown>;

/** The laid-out times a wall display goes through with nobody at it, which no record above holds. */
export const UNATTENDED: ReadonlyArray<Case> = [
  {
    name: 'past-midnight',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
    from: new Date('2026-06-17T23:59:50Z'),
    act: async (card, notes) => {
      await play(card, 15_000);
      notes.push(`now ${new Date().toISOString()}`);
    },
  },
  {
    // An hour goes by, the tab is hidden and shown, and Home Assistant restarts.
    name: 'an-hour-later',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
    act: async (card, notes) => {
      for (let minute = 0; minute < 60; minute += 1) {
        vi.advanceTimersByTime(60_000);
        await settle([card], 1);
      }
      for (const state of ['hidden', 'visible']) {
        const tab = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state as never);
        const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(state === 'hidden');
        document.dispatchEvent(new Event('visibilitychange'));
        await play(card);
        tab.mockRestore();
        hidden.mockRestore();
      }
      for (const event of ['disconnected', 'ready']) {
        const listeners = [...(onConnection.get(event) ?? [])];
        for (const listener of listeners) listener();
        await play(card);
      }
      notes.push('an hour, a hidden tab and a restart');
    },
  },
];

/**
 * A variant's card without its to-do options, where that is not the case's own card: the two have to
 * differ in to-do options alone, or a default that changes tells them apart. A layout named `todos`
 * names none on a card without lists, which then opens in the default one or in List; a list of layouts
 * asks for each by itself; and an empty block is still a block.
 */
export const WITHOUT_TODOS: Readonly<Record<string, ReadonlyArray<Lay>>> = {
  'toolbar.todos': [(config) => ({ ...config, toolbar: { ...(config.toolbar as object) } })],
  'overlay.todo_lists': [(config) => ({ ...config, overlay: {} })],
  'overlay.todos': [(config) => ({ ...config, overlay: {} })],
  'overlay.toolbar.todos': [(config) => ({ ...config, overlay: { toolbar: {} } })],
  'view: todos': [
    ({ view: _view, ...config }) => config,
    (config) => ({ ...config, view: 'list' }),
  ],
  'switcher names todos': [
    (config) => ({ ...config, views: ['agenda', 'time_grid', 'month', 'year'] }),
  ],
};

/**
 * Every kind of to-do option a card with profiles takes, at once, and the same blocks without them.
 * Its lists stand in its profiles, so a `todo_lists:` of its own is an older card's key: it has the
 * card upgraded as it is read, which looks its choices up under the older name as well.
 */
const everyTodoOption: Lay = (config) => ({
  ...config,
  todos: { sidebar: 'open', sidebar_mode: 'today', show_completed: true, view_in: 'full_size' },
  toolbar: { ...(config.toolbar as object), todos: true },
  overlay: { todo_lists: ['todo.chores'], todos: { sidebar: 'open' }, toolbar: { todos: true } },
});
const everyBlockEmpty: Lay = (config) => ({
  ...config,
  toolbar: { ...(config.toolbar as object) },
  overlay: { toolbar: {} },
});

/** Shapes of a card without lists that hold its calendars and people as profiles. */
const PROFILES: ReadonlyArray<readonly [string, unknown[]]> = [
  ['one profile', [{ id: 'anna', name: 'Team TODO', calendars: [ANNA, BEN] }]],
  [
    'someone who holds nothing',
    [
      { id: 'anna', calendars: [ANNA, BEN] },
      { id: 'leo', person: 'person.leo' },
    ],
  ],
];
const inProfiles =
  (profiles: unknown[]): Lay =>
  (config) => ({ ...config, entities: undefined, config_version: 7, profiles });

/**
 * The control that outlives the records (`tests/helpers/no-list-control.ts`): once a release
 * changes how every card draws, the records say what changed, and this goes on saying that none of
 * it is to-do work. It compares the cards of one build with each other and stores nothing.
 */
export const seeded = new Set(
  Object.keys(
    (JSON.parse(seededStorage().calendar_card_pro_view_choice) as { choices: object }).choices,
  ),
);
/** The seams' style sheet, as a document's record names one. */
export const seams = () => {
  const host = document.body.appendChild(document.createElement('div'));
  adoptTodoSeams(host.attachShadow({ mode: 'open' }));
  const [, name] = /#adopted (.+)/.exec(serializeNodes([host]))!;
  host.remove();
  return name;
};
export const plain: Lay = (config) => config;

/**
 * What the control has against one case, in words: to-do work in any card, and a card that differs
 * from the one without its to-do options. That one is mounted only where the card differs from the
 * case's own as well, since a card that is the plain one reacted to nothing.
 */
export async function against(entry: Case, records: Map<string, CardRecord>): Promise<string[]> {
  const sheet = seams();
  const found: string[] = [];
  const work = (name: string, each: CardRecord) =>
    found.push(...todoWork(each, sheet, entry).map((line) => `${name}: ${line}`));
  const compare = async (
    name: string,
    own: CardRecord,
    each: CardRecord,
    without: ReadonlyArray<Lay> = [],
  ) => {
    work(name, each);
    let apart = difference(own, each, seeded);
    for (const like of without) {
      if (apart) apart = difference(await record(entry, like), each, seeded);
    }
    if (apart) found.push(`${name}: ${apart}`);
  };
  const card = records.get('no key')!;
  for (const [name, each] of records) await compare(name, card, each, WITHOUT_TODOS[name]);
  for (const [name, profiles] of PROFILES) {
    const own = inProfiles(profiles);
    const held = await record(entry, own);
    work(name, held);
    await compare(
      `${name}, every to-do option`,
      held,
      await record(entry, (config) => own(everyTodoOption(config))),
      [(config) => own(everyBlockEmpty(config))],
    );
  }
  return found;
}

/** The control's word on the case that had a list ({@link REBUILT_ONCE}). */
function letsGoOnly(): void {
  it(
    'does no more once its last list is gone than let go of it',
    { timeout: 120_000 },
    async () => {
      const records = await recordsOf(CASES.find(({ name }) => name === REBUILT_ONCE)!);
      const sheet = seams();
      for (const [name, each] of records) {
        const work = todoWork(each, sheet).map((line) => line.replace(/^an? \w+: (.*)$/, '"$1"'));
        // Each line of the release once, as the rule at its record allows, and nothing beside them.
        expect(
          work.filter((line) => !RELEASE.some((allowed) => allowed.test(line))),
          name,
        ).toEqual([]);
        expect(
          RELEASE.map((allowed) => work.filter((line) => allowed.test(line)).length),
          name,
        ).toEqual(RELEASE.map(() => 1));
      }
    },
  );
}

/**
 * A card's activity without what `live-calendars.ts` reads, once per connection, to find whether
 * this browser remembers that Home Assistant pushes calendar changes: `hass.auth` and
 * `hass.config.version` (one read of `config` with it), and one `getItem` of its key. Every card
 * reads them, with lists or without, and the records were taken before. Each is left out once and
 * only where it was read exactly once, so a second read, or a write of the key, still differs.
 *
 * @param activity - The record
 * @returns The record without those reads
 */
export function withoutLiveSupport(activity: Activity): Activity {
  const reads = { ...activity.hassReads };
  if (reads.auth === 1 && reads['config.version'] === 1 && reads.config > 0) {
    delete reads.auth;
    delete reads['config.version'];
    reads.config -= 1;
  }
  const storage = [...activity.storage];
  const read = `getItem ${LIVE_SUPPORT_STORAGE_KEY}`;
  if (storage.filter((call) => call === read).length === 1)
    storage.splice(storage.indexOf(read), 1);
  return { ...activity, hassReads: reads, storage };
}

/** What the shard files' names begin with. */
export const CARDS_PREFIX = 'todo-zero-impact-cards';

/** How many files the cases are split across. */
export const CARDS_SHARDS = 4;

/** Every card the proof mounts, the unattended ones, which have no record, last. */
const EVERY_CASE: ReadonlyArray<Case> = [...CASES, ...UNATTENDED];

/**
 * The cases a shard takes.
 *
 * @param shard - The shard, from 1
 * @returns Its cases
 */
export const casesOf = (shard: number): Case[] =>
  shardIndices(EVERY_CASE.length, shard, CARDS_SHARDS).map((at) => EVERY_CASE[at]);

/**
 * The proof for the cases this file's name gives: each one's record and its control, which share its
 * mounts. Called once by each `todo-zero-impact-cards-<n>.test.ts`, which hold every record a case
 * makes until they end; `todo-zero-impact.test.ts` checks that each has its file and that together
 * they take every case once.
 *
 * @param url - The calling file's `import.meta.url`
 */
export function cardsShard(url: string): void {
  const cases = casesOf(shardOf(url, CARDS_PREFIX, CARDS_SHARDS));
  useCards();

  describe('a card without a to-do list', () => {
    for (const entry of cases) if (CASES.includes(entry)) recordsTheSame(entry);
  });

  describe('a card without a to-do list, against the same build', () => {
    for (const each of cases) {
      if (each.name === REBUILT_ONCE) {
        letsGoOnly();
        continue;
      }
      it(`does no to-do work: ${each.name}`, { timeout: 120_000 }, async () => {
        expect(await against(each, await recordsOf(each))).toEqual([]);
      });
    }
  });
}
