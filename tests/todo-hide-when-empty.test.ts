/**
 * `hide_when_empty` on a to-do list (#1365), with the real `todos.js` behind the card's own loader:
 * a list that sets it and holds no open to-do in its loaded snapshot leaves every display, the
 * To-dos view's All, its lists and Completed, the sidebar, search, calendar days and a lane of its
 * own, and stays in +'s list picker and in the filter; its first to-do's snapshot brings it back.
 * A list loading, failed or unavailable is not empty, a check-off held or kept in place keeps it,
 * and a list its visibility conditions hide stays off the card, + included. Only Home Assistant is
 * a fake.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import type { TodoHost, TodoRuntime } from '../src/todos/kit';
import { FOLD_IDLE_MS } from '../src/todos/view';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const GROCERIES = 'todo.groceries';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Every list keeps dates, times and notes. */
const LISTS = {
  [GROCERIES]: { state: '0', attributes: { supported_features: 127, friendly_name: 'Groceries' } },
  [CHORES]: { state: '2', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '0', attributes: { supported_features: 127, friendly_name: 'Shopping' } },
};

/** Groceries holds only what was bought, one of it due today. */
const BOUGHT = [
  pushed('g1', 'Milk', {
    status: 'completed',
    due: '2026-11-20',
    completed: '2026-11-19T09:00:00+00:00',
  }),
];
const CHORE_ITEMS = [
  pushed('c1', 'Water the plants', { due: '2026-11-20' }),
  pushed('c2', 'Dust the shelves'),
  pushed('c3', 'Clean the windows', {
    status: 'completed',
    due: '2026-11-20',
    completed: '2026-11-19T10:00:00+00:00',
  }),
];

/** Groceries hides while empty; Chores and Shopping, empty too, are as every list is. */
const HIDING = { entity: GROCERIES, hide_when_empty: true };
const LIST_CARD = {
  todo_lists: [HIDING, CHORES, SHOPPING],
  view: 'list',
  toolbar: { show: true, legend: 'menu' },
};

/** Home Assistant with the three lists and one calendar. */
function home(
  extra: NonNullable<Parameters<typeof fakeTodoHass>[0]>['lists'] = {},
  refuse?: NonNullable<Parameters<typeof fakeTodoHass>[0]>['refuse'],
) {
  const fake = fakeTodoHass({ lists: { ...LISTS, ...extra }, refuse });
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
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

let recorder: Recorder;
/** Each popover a card asked Home Assistant to show. */
let requests: Array<{ dialogTag: string; dialogParams: unknown }>;

beforeEach(() => {
  requests = [];
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.useRealTimers();
  recorder.uninstall();
});

/**
 * Mounts a card at a width, measured, `todos.js` in, the snapshots given delivered.
 *
 * @param config - The card's configuration, beside its calendar
 * @param at - Home Assistant
 * @param snapshots - What each list's first snapshot holds; a list left out stays loading
 * @param width - The card's width
 * @returns The card
 */
async function mount(
  config: Record<string, unknown>,
  at: Home,
  snapshots: Record<string, unknown[]> = {
    [GROCERIES]: BOUGHT,
    [CHORES]: CHORE_ITEMS,
    [SHOPPING]: [],
  },
  width = 1400,
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  for (const [listId, items] of Object.entries(snapshots)) at.fake.push(listId, items);
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

/** The text of an element, its whitespace collapsed. */
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

/** Presses something and lets the card draw. */
async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** Shows the last popover asked for, as Home Assistant does, and returns its root. */
async function popover(card: Card, at: Home): Promise<ShadowRoot> {
  const request = requests[requests.length - 1];
  const element = document.createElement(request.dialogTag) as Card & {
    showDialog(params: unknown): void;
  };
  element.hass = at.hass;
  element.showDialog(request.dialogParams);
  document.body.appendChild(element);
  await settle([element, card]);
  return element.shadowRoot!;
}

/** The lists the To-dos view's All draws a card for. */
const boardCards = (card: Card) =>
  $$(card, '.todo-board-card').map((each) => each.getAttribute('aria-label'));

/** The lists the To-dos view's rail names under My Lists. */
const railLists = (card: Card) =>
  $$(card, '.todo-rail-row[data-at^="list:"]').map((row) => row.dataset.at);

/** Hands Home Assistant a list's new open count, as its state says. */
async function count(card: Card, at: Home, listId: string, open: string): Promise<void> {
  at.hass = {
    ...at.hass,
    states: { ...at.hass.states, [listId]: { ...at.hass.states[listId], state: open } },
  } as Types.Hass;
  card.hass = at.hass;
  await settle([card]);
}

/** The card's own `todos.js` runtime and its host, as the search panel asks them. */
function runtime(card: Card): { todos: TodoRuntime; host: TodoHost } {
  const inner = card as unknown as { _todos: TodoRuntime; _todoHost: TodoHost };
  return { todos: inner._todos, host: inner._todoHost };
}

describe('a list that hides while empty (#1365)', () => {
  it('leaves All and the rail but stays in Completed, while an empty list without it stays', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    expect(boardCards(card)).toEqual(['Chores', 'Shopping']);
    expect(railLists(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
    await press(card, '.todo-tile[data-at="completed"]');
    const pane = text($(card, '.todo-pane-body'));
    expect(pane).toContain('Clean the windows');
    expect(pane).toContain('Milk');
    // Removing a hidden list's completed items still asks first.
    await press(card, '.todo-clear-menu .todo-fold');
    await press(card, `.todo-clear[data-list="${GROCERIES}"]`);
    expect($(card, '.todo-confirm')).not.toBeNull();
  });

  it('stays in + and in the filter, + preferring a list on show, and its first to-do brings it back', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    // The filter still lists it, so a manual exclusion stays visible and reversible: its
    // row, its profile holding it alone and so drawn as the list.
    await press(card, '.toolbar-start .legend-button');
    expect($(card, `.legend-menu-row[data-calendar="${GROCERIES}"]`)).not.toBeNull();
    $<HTMLDialogElement>(card, '.toolbar-start dialog.legend-menu')!.close();
    await settle([card]);

    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    await press(card, '.add-event-button');
    const root = await popover(card, at);
    const select = root.querySelector<HTMLSelectElement>('select')!;
    expect([...select.options].map((option) => option.value)).toEqual([
      GROCERIES,
      CHORES,
      SHOPPING,
    ]);
    // Groceries comes first in the configuration, but is off the display: + starts on Chores.
    expect(select.value).toBe(CHORES);
    select.value = GROCERIES;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle([card]);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Bread';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.target)).toEqual([{ entity_id: GROCERIES }]);
    expect(boardCards(card)).toEqual(['Chores', 'Shopping']);

    at.fake.calls[0].resolve();
    at.fake.push(GROCERIES, [...BOUGHT, pushed('g2', 'Bread')]);
    await settle([card]);
    expect(boardCards(card)).toEqual(['Groceries', 'Chores', 'Shopping']);
    expect(railLists(card)).toEqual([`list:${GROCERIES}`, `list:${CHORES}`, `list:${SHOPPING}`]);
  });

  it('says All done where every list hides empty, and + falls back to the first of them', async () => {
    const at = home();
    const done = CHORE_ITEMS.map((item) => ({ ...item, status: 'completed' }));
    const card = await mount(
      {
        ...LIST_CARD,
        view: 'month',
        todo_lists: [HIDING, { entity: CHORES, hide_when_empty: true }],
        todos: { sidebar: 'open' },
      },
      at,
      { [GROCERIES]: BOUGHT, [CHORES]: done },
    );
    expect(text($(card, '.todo-sb .todo-sb-hidden'))).toBe('All done');
    expect($(card, '.todo-sb .todo-sb-hidden button')).toBeNull();
    await press(card, '[data-view="todos"]');
    expect(text($(card, '.todo-pane-body .todo-sb-hidden'))).toBe('All done');
    expect($(card, '.todo-pane-body .todo-sb-hidden button')).toBeNull();
    // Completed is still on the rail and still lists what was checked off.
    await press(card, '.todo-tile[data-at="completed"]');
    expect(text($(card, '.todo-pane-body'))).toContain('Milk');
    expect($(card, '.todo-pane-body .todo-sb-hidden')).toBeNull();
    await press(card, '.add-event-button');
    const select = (await popover(card, at)).querySelector<HTMLSelectElement>('select')!;
    expect(select.value).toBe(GROCERIES);
  });

  it('leaves the sidebar’s Lists, and comes back there with an open to-do', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, view: 'month', todos: { sidebar: 'open' } }, at);
    const sidebar = () => text($(card, '.todo-sb .todo-sb-scroll'));
    expect(sidebar()).toContain('Chores');
    expect(sidebar()).toContain('Shopping');
    expect(sidebar()).not.toContain('Groceries');
    at.fake.push(GROCERIES, [...BOUGHT, pushed('g2', 'Bread')]);
    await settle([card]);
    expect(sidebar()).toContain('Groceries');
  });

  it('leaves calendar days and search, its checked to-dos with it', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, days_to_show: 3, todos: { show_completed: true } },
      at,
    );
    const onDays = () =>
      $$(card, '.content-container [data-key]').map((row) => row.dataset.key!.split('\n')[1]);
    expect(onDays()).toContain(CHORES);
    expect(onDays()).not.toContain(GROCERIES);
    const { todos, host } = runtime(card);
    const found = () => todos.searchTodos!(host).rows.map((row) => row.title);
    expect(found()).toContain('Clean the windows');
    expect(found()).not.toContain('Milk');

    at.fake.push(GROCERIES, [...BOUGHT, pushed('g2', 'Bread')]);
    await settle([card]);
    expect(onDays()).toContain(GROCERIES);
    expect(found()).toContain('Milk');
  });

  it('takes no lane of its own while empty, where an empty list without it keeps one', async () => {
    const at = home();
    const card = await mount(
      {
        ...LIST_CARD,
        view: 'column',
        days_to_show: 3,
        lanes: true,
        todo_lists: [{ ...HIDING, lane: 'Errands' }, CHORES, { entity: SHOPPING, lane: 'Pantry' }],
      },
      at,
    );
    const lanes = () => $$(card, '.lane-header').map((head) => head.dataset.lane);
    expect(lanes()).toContain('Pantry');
    expect(lanes()).not.toContain('Errands');
    at.fake.push(GROCERIES, [...BOUGHT, pushed('g2', 'Bread', { due: '2026-11-21' })]);
    await settle([card]);
    expect(lanes()).toContain('Errands');
  });

  it('counts a list loading, failed or unavailable as not empty', async () => {
    const FAILED = 'todo.failed';
    const GONE = 'todo.gone';
    const at = home(
      {
        [FAILED]: { state: '0', attributes: { supported_features: 127, friendly_name: 'Failed' } },
        [GONE]: {
          state: 'unavailable',
          attributes: { supported_features: 127, friendly_name: 'Gone' },
        },
      },
      { [FAILED]: 'home_assistant_error' },
    );
    const hiding = (entity: string) => ({ entity, hide_when_empty: true });
    const card = await mount(
      { ...LIST_CARD, todo_lists: [HIDING, hiding(FAILED), hiding(GONE), CHORES] },
      at,
      // Groceries never answers: it is loading.
      { [CHORES]: CHORE_ITEMS },
    );
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    expect(boardCards(card)).toEqual(['Groceries', 'Failed', 'Gone', 'Chores']);
    at.fake.push(GROCERIES, BOUGHT);
    await settle([card]);
    expect(boardCards(card)).toEqual(['Failed', 'Gone', 'Chores']);
  });

  it('stays while its last to-do’s check-off is held, and while the row is kept, until it folds', async () => {
    const at = home();
    const milk = pushed('g2', 'Bread');
    const card = await mount(LIST_CARD, at, {
      [GROCERIES]: [...BOUGHT, milk],
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [],
    });
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    expect(boardCards(card)).toEqual(['Groceries', 'Chores', 'Shopping']);
    await press(card, `[data-group="board:${GROCERIES}"] input.todo-ring`);
    expect(boardCards(card)).toEqual(['Groceries', 'Chores', 'Shopping']);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'g2', status: 'completed' },
    ]);
    at.fake.calls[0].resolve();
    at.fake.push(GROCERIES, [...BOUGHT, { ...milk, status: 'completed' }]);
    await settle([card]);
    // Empty now, but its row is kept in place until the pane folds it.
    expect(boardCards(card)).toEqual(['Groceries', 'Chores', 'Shopping']);
    await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS);
    await settle([card]);
    expect(boardCards(card)).toEqual(['Chores', 'Shopping']);
  });

  it('stays in the sidebar while its last to-do’s check-off is held, until Home Assistant says it is done', async () => {
    const at = home();
    const bread = pushed('g2', 'Bread');
    const card = await mount({ ...LIST_CARD, view: 'month', todos: { sidebar: 'open' } }, at, {
      [GROCERIES]: [...BOUGHT, bread],
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [],
    });
    const sidebar = () => text($(card, '.todo-sb .todo-sb-scroll'));
    expect(sidebar()).toContain('Groceries');
    await press(card, `.todo-sb [data-key="${CSS.escape(`uid\n${GROCERIES}\ng2`)}"] input`);
    expect(sidebar()).toContain('Groceries');
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    at.fake.calls[0].resolve();
    await settle([card]);
    expect(sidebar()).toContain('Groceries');
    at.fake.push(GROCERIES, [...BOUGHT, { ...bread, status: 'completed' }]);
    await settle([card]);
    expect(sidebar()).not.toContain('Groceries');
  });

  it('is not where + on a calendar layout starts, while a list on show can take the to-do', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const select = (await popover(card, at)).querySelector<HTMLSelectElement>('select')!;
    expect([...select.options].map((option) => option.value)).toEqual([
      GROCERIES,
      CHORES,
      SHOPPING,
    ]);
    expect(select.value).toBe(CHORES);
  });

  it('is not where + starts while an undated list on show can take the to-do', async () => {
    // Groceries keeps dates and Chores does not: a list on show still comes first.
    const undated = (name: string, state: string) => ({
      state,
      attributes: { supported_features: 15, friendly_name: name },
    });
    const at = home({ [CHORES]: undated('Chores', '2'), [SHOPPING]: undated('Shopping', '0') });
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const select = (await popover(card, at)).querySelector<HTMLSelectElement>('select')!;
    expect(select.value).toBe(CHORES);
  });

  it('gives a lane it shares no name, label or color while empty', async () => {
    const at = home();
    const card = await mount(
      {
        ...LIST_CARD,
        view: 'column',
        days_to_show: 3,
        lanes: true,
        todo_lists: [
          { ...HIDING, lane: 'Errands', label: '🛒', color: 'teal' },
          { entity: CHORES, lane: 'Errands' },
          SHOPPING,
        ],
      },
      at,
    );
    const head = () => $(card, '.lane-header[data-lane="Errands"]');
    expect(head()).not.toBeNull();
    expect(text(head())).not.toContain('🛒');
    // Each list is a profile of its own, so the lane is shared: it is named alone, and the hiding
    // list's label stays on its rows rather than heading the lane (backlog item 821, A12).
    at.fake.push(GROCERIES, [...BOUGHT, pushed('g2', 'Bread', { due: '2026-11-21' })]);
    await settle([card]);
    expect(text(head())).not.toContain('🛒');
    expect(text(head()?.querySelector('.lane-name'))).toBe('Errands');
  });

  it('makes no to-do session again for its lanes once the lists are taken off', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, view: 'column', days_to_show: 3, lanes: true }, at);
    const consume = vi.spyOn(runtime(card).todos.store, 'consume');
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      view: 'column',
      days_to_show: 3,
      lanes: true,
    });
    await settle([card]);
    card.hass = { ...at.hass } as Types.Hass;
    await settle([card]);
    // The card let go of its to-do session; drawing its lanes makes none again.
    expect(consume).not.toHaveBeenCalled();
  });

  it('stays off the card, + included, while its visibility conditions hide it', async () => {
    const at = home({
      [GROCERIES]: {
        state: '1',
        attributes: { supported_features: 127, friendly_name: 'Groceries' },
      },
    });
    const hidden = { ...HIDING, visibility: [{ condition: 'numeric_state', above: 0 }] };
    const card = await mount({ ...LIST_CARD, todo_lists: [hidden, CHORES, SHOPPING] }, at, {
      [GROCERIES]: [...BOUGHT, pushed('g2', 'Bread')],
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [],
    });
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    await press(card, '.add-event-button');
    const root = await popover(card, at);
    const select = root.querySelector<HTMLSelectElement>('select')!;
    expect([...select.options].map((option) => option.value)).toEqual([
      GROCERIES,
      CHORES,
      SHOPPING,
    ]);
    select.value = GROCERIES;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle([card]);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Eggs';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    // Its condition turns while the form is open: the add is judged again as it is sent.
    await count(card, at, GROCERIES, '0');
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls).toEqual([]);

    await press(card, '.add-event-button');
    const again = (await popover(card, at)).querySelector<HTMLSelectElement>('select')!;
    expect([...again.options].map((option) => option.value)).toEqual([CHORES, SHOPPING]);
  });
});
