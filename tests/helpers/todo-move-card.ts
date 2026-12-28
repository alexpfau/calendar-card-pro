/**
 * A card with five to-do lists and a fake Home Assistant, for moving a to-do from its details
 * (`todo-move-popover.test.ts` and its DST twin). A test file using it mocks
 * `../src/utils/todos-loader` as `todo-move-popover.test.ts` does, since a mock is hoisted only in
 * a test file, and calls {@link useMoveCard} at its top level.
 */

import { afterEach, beforeEach, expect, vi } from 'vitest';

import '../../src/calendar-card-pro';
import { choose } from './choice';
import { fakeTodoHass, pushed } from './todo-fakes';
import { Recorder, deliverWidth, settle } from './zero-impact';
import * as Constants from '../../src/config/constants';
import type * as Types from '../../src/config/types';
import * as Loader from '../../src/utils/todos-loader';

export const ANNA = 'calendar.anna';
export const CHORES = 'todo.chores';
export const SHOPPING = 'todo.shopping';
export const ERRANDS = 'todo.errands';
export const REPAIRS = 'todo.repairs';
export const INBOX = 'todo.inbox';

export type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/**
 * Chores keeps everything; Shopping titles; Errands dates and notes; Repairs needs a time; Inbox
 * takes and deletes to-dos and updates none.
 */
export const LISTS = {
  [CHORES]: { state: '3', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '1', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
  [ERRANDS]: { state: '0', attributes: { supported_features: 95, friendly_name: 'Errands' } },
  [REPAIRS]: { state: '0', attributes: { supported_features: 103, friendly_name: 'Repairs' } },
  [INBOX]: { state: '1', attributes: { supported_features: 3, friendly_name: 'Inbox' } },
};

export const PLANTS = pushed('w1', 'Water the plants', {
  due: '2026-11-21T18:30:00+00:00',
  description: 'Twice a week',
});
export const DUST = pushed('d1', 'Dust the shelves');
export const BINS = pushed('b1', 'Bins out', { due: '2026-11-22' });
export const WINDOWS = pushed('c1', 'Clean the windows', { status: 'completed' });
export const SHELF = pushed('n1', 'Fix the shelf', { status: null });
export const CHORE_ITEMS = [PLANTS, DUST, BINS, WINDOWS, SHELF];
export const MILK = pushed('m1', 'Milk');
export const LETTER = pushed('i1', 'Post the letter', { due: '2026-11-25' });

/**
 * Home Assistant with five lists and one calendar.
 *
 * @param entities - Its entity registry
 * @returns The fake and the `hass` a card gets
 */
export function home(entities: Record<string, unknown> = {}) {
  const fake = fakeTodoHass({ lists: LISTS });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities,
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

export type Home = ReturnType<typeof home>;

/** Two rows a list at the least, which the sidebar tests here were measured for. */
export const LIST_CARD = {
  todo_lists: [CHORES, SHOPPING, ERRANDS, REPAIRS, INBOX],
  view: 'month',
  toolbar: { show: true },
  todos: { sidebar_min_rows: 2 },
};

let recorder: Recorder;
let requests: Array<{ dialogTag: string; dialogParams: unknown }>;

/** Fake timers, the To-dos view and Move on, and every popover a card asks for recorded. */
export function useMoveCard(): void {
  beforeEach(() => {
    requests = [];
    recorder = new Recorder();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    recorder.install();
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    recorder.uninstall();
  });
}

/**
 * Mounts a card, `todos.js` in, every list delivered.
 *
 * @param config - Its configuration beside its type and calendar
 * @param at - Its Home Assistant
 * @param chores - What Chores holds
 * @param inbox - What Inbox holds
 * @param shopping - What Shopping holds
 * @param repairs - What Repairs holds
 * @returns The card
 */
export async function mount(
  config: Record<string, unknown>,
  at: Home,
  chores: unknown[] = CHORE_ITEMS,
  inbox: unknown[] = [LETTER],
  shopping: unknown[] = [MILK],
  repairs: unknown[] = [],
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  at.fake.push(CHORES, chores);
  at.fake.push(SHOPPING, shopping);
  at.fake.push(ERRANDS, []);
  at.fake.push(REPAIRS, repairs);
  at.fake.push(INBOX, inbox);
  await settle([card]);
  return card;
}

export const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);

/** The text of the element, its whitespace collapsed. */
export const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

export const key = (listId: string, uid: string) => `uid\n${listId}\n${uid}`;

const service = (name: string) => (at: Home) =>
  at.fake.calls.filter((call) => call.message.service === name);
export const adds = service('add_item');
export const removes = service('remove_item');

/**
 * A card in the To-dos view on an item's list, with the item's details open.
 *
 * @param uid - The item
 * @param options - Its list, the card's configuration beside its lists, Home Assistant's registry,
 *   the destination the pane opens on, what Chores, Inbox and Shopping hold, the row's key where it is not
 *   the uid's, and what happens before the popover first draws
 * @returns The card, its Home Assistant, the popover and its root, and ways to drive them
 */
export async function details(
  uid: string,
  options: {
    source?: string;
    config?: Record<string, unknown>;
    entities?: Record<string, unknown>;
    destination?: string;
    chores?: unknown[];
    inbox?: unknown[];
    shopping?: unknown[];
    repairs?: unknown[];
    /** Where its details button is, `.todo-sidebar` or a calendar day, rather than the To-dos view. */
    within?: string;
    /** The lists the filter's chips hide first. */
    hide?: readonly string[];
    /** The row's key where it is not the uid's, as for a to-do without a uid of its own. */
    rowKey?: string;
    /** What happens between the press and the popover first drawing. */
    beforeShow?: (at: Home) => void | Promise<void>;
  } = {},
) {
  const source = options.source ?? CHORES;
  const at = home(options.entities);
  const config = options.hide
    ? { ...options.config, toolbar: { show: true, legend: 'chips' } }
    : options.config;
  const card = await mount(
    { ...LIST_CARD, ...config },
    at,
    options.chores,
    options.inbox,
    options.shopping,
    options.repairs,
  );
  for (const id of options.hide ?? []) {
    $(card, `.legend-chip[data-calendar="${id}"]`)!.click();
    await settle([card]);
  }
  if (!options.within) {
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    $(card, `.todo-rail [data-at="${options.destination ?? `list:${source}`}"]`)!.click();
    await settle([card]);
  }
  // Pressed as a finger or the mouse does, taking focus first: in the To-dos view its (i), since a
  // press on the row there edits it in place (backlog item 755).
  const opener = $(
    card,
    `${options.within ?? ''} [data-key="${CSS.escape(options.rowKey ?? key(source, uid))}"] ${options.within ? '.todo-body' : '.todo-info'}`.trim(),
  )!;
  opener.focus();
  opener.click();
  await settle([card]);
  await options.beforeShow?.(at);
  const request = requests[requests.length - 1];
  const element = document.createElement(request.dialogTag) as Card & {
    showDialog(params: unknown): void;
  };
  element.hass = at.hass;
  element.showDialog(request.dialogParams);
  document.body.appendChild(element);
  await settle([element, card]);
  const root = element.shadowRoot!;
  const draw = () => settle([element, card]);
  const pick = async (listId: string) => {
    choose(root, '.cell.calendar', listId);
    await draw();
  };
  const button = (words: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((each) => text(each) === words);
  const press = async (words: string) => {
    expect(button(words), words).toBeDefined();
    button(words)!.click();
    await draw();
  };
  const type = async (selector: string, value: string) => {
    // Notes that are read become their field once pressed.
    if (selector === 'textarea.notes' && !root.querySelector(`${selector}:not([hidden])`)) {
      root.querySelector<HTMLElement>('.todo-notes-read')!.click();
      await draw();
    }
    const field = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    field.value = value;
    field.dispatchEvent(
      new Event(field.tagName === 'INPUT' && field.type !== 'text' ? 'change' : 'input', {
        bubbles: true,
        composed: true,
      }),
    );
    await draw();
  };
  /** Gives the card a `hass` with a list's state changed. */
  const listState = async (listId: string, state: string) => {
    const hass = card.hass!;
    card.hass = {
      ...hass,
      states: { ...hass.states, [listId]: { ...hass.states[listId], state } },
    } as Types.Hass;
    await draw();
  };
  return { at, card, element, root, draw, pick, press, button, type, listState };
}

/** What the card handed the last popover it asked for. */
export const lastPopoverParams = (): unknown => requests[requests.length - 1].dialogParams;

/** The details' notes, whether read as text or edited in their field; undefined where none show. */
export const notesIn = (root: ShadowRoot): string | undefined =>
  root.querySelector<HTMLTextAreaElement>('textarea.notes:not([hidden])')?.value ??
  root.querySelector('.cell.notes .lines')?.textContent ??
  undefined;

/** The lines under the List row. */
export const lines = (root: ShadowRoot) => text(root.querySelector('.todo-move-line'));
