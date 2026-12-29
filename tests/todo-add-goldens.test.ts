/**
 * The add form as every way into it opens it, before to-dos reach it (spec §10, §21): the goldens
 * the shared Event | To-do add is held to.
 *
 * Each case mounts the real card, presses one way in to adding an event, and records what the
 * card handed the popover (functions and elements named, nothing else changed) and the popover as
 * it draws, one node to a line with Lit's marker numbers masked. It records twice: a card with no
 * to-do list, and a card whose one list cannot take a new to-do, which loads the real `todos.js`.
 * Both must open exactly today's form: the switch is for a card that can
 * add both kinds (spec §10.1).
 *
 * The records were written on the tree before the shared add landed. One that differs is a stop,
 * not something to update. Never run `vitest -u` on this file, and never delete a record to make it
 * pass. Intentional changes to the dialog contract added `minuteStep` and `unconfirmed` to its
 * parameters. Neither change altered the recorded markup. The event's fields in a to-do's order
 * (backlog item 827) then changed every record the same way, and nothing else in them: the title
 * and the notes share one tile beside the bar, named Title and Notes where Home Assistant's
 * Summary and Description stood, the heading included; the time follows in a tile of its own,
 * without the dim Repeat an event that does not repeat showed under it; and the location moved
 * from before the calendar to after it. The card's one dropdown (backlog item 843) then changed
 * every record the same way again, and nothing else in them: the calendar row is a button opening
 * a listbox menu beside it, its options the same calendars in the same order, the one held
 * checked, where a label laid an invisible select over itself. The event date picker added
 * the card's calendar conventions to the parameters without changing the closed form. The time row
 * then took a to-do's words for its day (backlog item 932): in every record "Today," and
 * "10:00 – 11:00" stand where the full date and the start did, or "Tomorrow," on the next day, and
 * the parameters gained `twoDigitHours`, which its times now follow. The one fade (backlog item 765)
 * then put everything in the popover into one box, `.panel-body`, which scrolls inside its frame, and
 * changed nothing else in any record.
 * A pressed day that opens inside the card (backlog item 772) then moved two openings: a date opens
 * its day even where a day's tap adds, so List and Columns are pressed beside it, and their anchor is
 * the pointer's place rather than a button's box. The narrow month's date, once an opening of its
 * own, opens the day now and has no record.
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pressDaySpace } from './helpers/day-space';
import { Recorder, deliverWidth, serializeNodes, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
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

/** Enough on Thursday for a month's "+N more", and an all-day day for Grid's band. */
const EVENTS = [
  timed(ANNA, 'Standup', '2026-06-17', '08:00', '08:15'),
  timed(ANNA, 'Dentist', '2026-06-17', '15:00', '16:00'),
  timed(ANNA, 'Review', '2026-06-18', '09:00', '10:00'),
  timed(ANNA, 'Lunch with David', '2026-06-18', '12:00', '13:00'),
  timed(BEN, 'Swimming', '2026-06-18', '16:00', '17:00'),
  timed(BEN, 'Piano', '2026-06-18', '17:30', '18:15'),
  timed(ANNA, 'Book club', '2026-06-18', '19:00', '21:00'),
  { calendar: BEN, summary: 'Camp', start: { date: '2026-06-19' }, end: { date: '2026-06-21' } },
];

/** A list that can neither take a new to-do nor anything else (supported_features 0). */
const LISTS = { todo_lists: [CHORES], todos: { sidebar: 'closed' } };

const STRINGS: Record<string, string> = {
  'ui.common.close': 'Close',
  'ui.components.calendar.event.add': 'Add event',
};

function fakeHass(lists: boolean): Types.Hass {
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
      ...(lists ? { [CHORES]: state(CHORES, 'Chores', '1', 0) } : {}),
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
        setTimeout(
          () => callback({ items: [{ uid: 'c1', summary: 'Dust', status: 'needs_action' }] }),
          0,
        );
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
        EVENTS.filter(
          (event) => event.calendar === id && at(event.start) < to && at(event.end) > from,
        ).map(({ calendar: _calendar, ...event }) => structuredClone(event)),
      );
    },
    localize: (key: string) => STRINGS[key] ?? '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
}

/** How a case reaches the form once its card is drawn. */
type Open = (card: CardUnderTest) => Promise<void> | void;

interface Case {
  readonly name: string;
  readonly config: Record<string, unknown>;
  readonly width: number;
  readonly open: Open;
}

const ADD = { day_tap_action: { action: 'add-event' } } as const;

const shadow = (card: CardUnderTest) => card.shadowRoot!;

/** Presses the first element matching a selector, which must exist. */
const pressing =
  (selector: string): Open =>
  (card) => {
    const element = shadow(card).querySelector<HTMLElement>(selector);
    expect(element, selector).not.toBeNull();
    element!.click();
  };

/** Stubs an element's box, as the browser would lay it out. */
function placeAt(
  element: Element,
  rect: { left: number; top: number; width: number; height: number },
) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    ...rect,
    x: rect.left,
    y: rect.top,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    toJSON: () => rect,
  } as DOMRect);
}

function pointer(target: EventTarget, type: string, x: number, y: number): void {
  const ev = new Event(type, { bubbles: true, composed: true, cancelable: true });
  target.dispatchEvent(
    Object.assign(ev, {
      pointerId: 1,
      button: 0,
      isPrimary: true,
      pointerType: 'touch',
      clientX: x,
      clientY: y,
    }),
  );
}

/**
 * A finger held on Thursday's 10:00 slot of a grid and lifted, with the days laid out 100 px wide
 * from x = 50 and a pixel a minute from 07:00 at y = 80, as `tests/grid-draw-add.test.ts` does.
 */
const holdingGridSlot: Open = async (card) => {
  for (const [index, header] of [...shadow(card).querySelectorAll('.grid-day-header')].entries()) {
    placeAt(header, { left: 50 + index * 100, top: 0, width: 100, height: 40 });
  }
  const bodies = [...shadow(card).querySelectorAll('.grid-day-body')];
  for (const [index, body] of bodies.entries()) {
    placeAt(body, { left: 50 + index * 100, top: 80, width: 100, height: 900 });
  }
  const plane = bodies[1].querySelector('.grid-day-plane')!;
  pointer(plane, 'pointerdown', 200, 80 + 3 * 60);
  vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
  pointer(plane, 'pointerup', 200, 80 + 3 * 60);
};

/** Opens Thursday's Day Panel from its "+N more", then presses the panel's day. */
const fromDayPanel: Open = async (card) => {
  pressing('.month-more')(card);
  await play(card);
  const panel = document.body.querySelector(DAY_PANEL_TAG);
  const add = panel?.shadowRoot?.querySelector<HTMLElement>('.day-panel-add');
  expect(add, 'the Day Panel’s day').toBeTruthy();
  add!.click();
};

/** The card's own tap, on its tap control where it hosts controls, else on the card. */
const tappingTheCard: Open = (card) => {
  const control = shadow(card).querySelector<HTMLElement>('.card-tap-control');
  (control ?? shadow(card).querySelector<HTMLElement>('ha-card')!).click();
};

const CASES: ReadonlyArray<Case> = [
  {
    name: 'toolbar-add',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true } },
    width: 800,
    open: pressing('.add-event-button'),
  },
  {
    name: 'list-day',
    config: { view: 'list', days_to_show: 3, ...ADD },
    width: 800,
    open: pressDaySpace,
  },
  {
    name: 'columns-day',
    config: { view: 'column', days_to_show: 3, ...ADD },
    width: 900,
    open: pressDaySpace,
  },
  { name: 'day-panel', config: { view: 'month', ...ADD }, width: 1200, open: fromDayPanel },
  {
    name: 'grid-slot',
    config: { view: 'grid', scroll: 'off', days_to_show: 3, show_empty_days: true, ...ADD },
    width: 900,
    open: holdingGridSlot,
  },
  {
    name: 'card-tap-action',
    config: { view: 'list', days_to_show: 3, tap_action: { action: 'add-event' } },
    width: 800,
    open: tappingTheCard,
  },
  {
    name: 'own-button',
    config: {
      view: 'list',
      days_to_show: 3,
      toolbar: {
        show: true,
        add_event: false,
        buttons: [{ icon: 'mdi:plus', name: 'New', tap_action: { action: 'add-event' } }],
      },
    },
    width: 800,
    open: pressing('.custom-button'),
  },
];

let recorder: Recorder;

/** What the card handed the popover: functions and elements named, dates as written. */
function describeParams(params: unknown): string {
  return JSON.stringify(
    params,
    function (key, value: unknown) {
      if (typeof value === 'function') return '[function]';
      if (value instanceof Element) return `[element ${value.localName}]`;
      const raw = (this as Record<string, unknown>)[key];
      if (raw instanceof Date) return `[date ${raw.toISOString()}]`;
      return value;
    },
    2,
  );
}

/** Home Assistant's dialog manager, as far as `show-dialog` goes; the popover's params kept. */
function dialogManager(opened: unknown[]): () => void {
  const made = new Map<string, HTMLElement & { hass?: unknown; showDialog(p: unknown): void }>();
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: unknown }>).detail;
    if (detail.dialogTag === EVENT_POPOVER_TAG) opened.push(detail.dialogParams);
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

/** Mounts a case's card, with or without its list, opens the form, and returns its record. */
async function record(entry: Case, lists: boolean): Promise<string> {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  const opened: unknown[] = [];
  const stopDialogs = dialogManager(opened);
  try {
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA, BEN],
      ...entry.config,
      ...(lists ? LISTS : {}),
    });
    card.hass = fakeHass(lists);
    document.body.appendChild(card);
    await play(card, 0);
    deliverWidth(card, entry.width);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await play(card);
    await Promise.allSettled(
      vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value),
    );
    await play(card);
    await entry.open(card);
    await play(card);
    expect(opened, 'the popover was opened').toHaveLength(1);
    const popover = document.body.querySelector(EVENT_POPOVER_TAG);
    const dialog = popover?.shadowRoot?.querySelector('dialog');
    expect(dialog, 'the popover drew').toBeTruthy();
    return ['## params', describeParams(opened[0]), '## popover', serializeNodes([dialog!])].join(
      '\n',
    );
  } finally {
    stopDialogs();
    document.body.replaceChildren();
    recorder.uninstall();
    vi.useRealTimers();
  }
}

beforeEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the add form before to-dos reach it', () => {
  for (const entry of CASES) {
    it(`records the same: ${entry.name}`, { timeout: 60_000 }, async () => {
      const plain = await record(entry, false);
      const lists = await record(entry, true);
      const text =
        plain === lists
          ? ['# no lists', plain, '# a list that cannot take a to-do: the same']
          : ['# no lists', plain, '# a list that cannot take a to-do', lists];
      await expect([`# ${entry.name}`, ...text, ''].join('\n')).toMatchFileSnapshot(
        `./__snapshots__/todo-add-goldens/${entry.name}.txt`,
      );
    });
  }
});
