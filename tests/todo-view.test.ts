/**
 * The To-dos view in a card, with the real `todos.js` behind the card's own loader (spec §3.6,
 * §7, §8.5, §13.1): where it opens and what it remembers, its counts, a check-off kept in place
 * and folded once quiet, a card's held check-offs sent when it goes, quick add's pending row, the
 * To-dos body's toolbar, the height held across the swap, and a to-do-only card that loads no
 * events. Only Home Assistant is a fake.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { choiceAt, choose } from './helpers/choice';
import { declarations } from './helpers/css-declarations';
import { CHOICES_KEY, storedChoices } from './helpers/device-choice';
import { openEventDatePicker, pickEventDate } from './helpers/event-date-picker';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import { sidebarWidth } from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import type { PopoverParams } from '../src/interaction/popover-model';
import { TODO_GRACE_MS, modality } from '../src/todos/checkoff';
import { ringColor } from '../src/todos/colors';
import { CONFIRM_TIMEOUT, SEND_TIMEOUT } from '../src/todos/ops';
import { grow, oneLine, startTime } from '../src/todos/popover';
import { LINGER } from '../src/todos/store';
import { todoStyles } from '../src/todos/styles';
import { FOLD_IDLE_MS, MOVED_GUARD_MS } from '../src/todos/view';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Chores keeps dates, times and notes; Shopping keeps none. */
const LISTS = {
  [CHORES]: { state: '4', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '2', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
};

const CHORE_ITEMS = [
  pushed('w1', 'Water the plants', { due: '2026-11-19' }),
  pushed('b1', 'Bins out', { due: '2026-11-20' }),
  pushed('v1', 'Vacuum', { due: '2026-11-24' }),
  pushed('d1', 'Dust the shelves'),
  pushed('c1', 'Clean the windows', { status: 'completed' }),
];
const SHOPPING_ITEMS = [pushed('m1', 'Milk'), pushed('e1', 'Eggs')];

/** Home Assistant with two lists and one calendar, which records every event fetch. */
function home(
  extra: NonNullable<Parameters<typeof fakeTodoHass>[0]>['lists'] = {},
  refuse?: NonNullable<Parameters<typeof fakeTodoHass>[0]>['refuse'],
) {
  const fake = fakeTodoHass({ lists: { ...LISTS, ...extra }, refuse });
  const fetched: string[] = [];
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
    callApi: (_method: string, path: string) => {
      fetched.push(path);
      return Promise.resolve([]);
    },
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass, fetched };
}

type Home = ReturnType<typeof home>;

const LIST_CARD = { todo_lists: [CHORES, SHOPPING], view: 'month', toolbar: { show: true } };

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
  // A clock put away keeps what waits on it, and that its card.
  vi.clearAllTimers();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Waits for every load of `todos.js` so far, and what the card does once it lands. */
async function loaded(card: Card): Promise<void> {
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
}

/** Mounts a card at a width, measured, `todos.js` in, both lists delivered. */
async function mount(config: Record<string, unknown>, at: Home, width = 1200): Promise<Card> {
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
  await loaded(card);
  at.fake.push(CHORES, CHORE_ITEMS);
  at.fake.push(SHOPPING, SHOPPING_ITEMS);
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

/** Presses something and lets the card draw. */
async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/**
 * Opens the add form from a board tile's add row, through the (i) its draft carries to the form
 * (backlog item 848): the way a list adds in its own tile under All.
 *
 * @param card - The card, on All
 * @param list - The tile's list
 */
async function boardAddForm(card: Card, list: string): Promise<void> {
  const row = `[data-group="board:${list}"] .todo-add-row`;
  const field = $(card, `${row} .todo-add-field`);
  expect(field, row).not.toBeNull();
  field!.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
  await settle([card]);
  await press(card, `${row} .todo-add-info`);
}

/** Shows the last popover asked for, as Home Assistant does, and returns its root. */
async function popover(card: Card, at: Home): Promise<ShadowRoot> {
  return (await shown(card, at)).shadowRoot!;
}

/** Shows the last popover asked for, as Home Assistant does. */
async function shown(card: Card, at: Home): Promise<Card> {
  const request = requests[requests.length - 1];
  const element = document.createElement(request.dialogTag) as Card & {
    showDialog(params: unknown): void;
  };
  element.hass = at.hass;
  element.showDialog(request.dialogParams);
  document.body.appendChild(element);
  await settle([element, card]);
  return element;
}

/** The popover's button whose text is `words`. */
const button = (root: ShadowRoot, words: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find((each) => text(each) === words);

/** Where the pane is, as the rail marks it. */
const selected = (card: Card) => $(card, '.todo-rail [aria-current="true"]')?.dataset.at;

/** Every card's entry in what the device stores for to-dos. */
function choices(): Record<string, unknown>[] {
  return storedChoices();
}

/** A row's key, as the view writes it. */
const key = (listId: string, uid: string) => `uid\n${listId}\n${uid}`;

/** The uids of the rows drawn in a group. */
const uids = (card: Card, group: string) =>
  $$(card, `[data-group="${group}"] [data-key]`).map((row) => row.dataset.key!.split('\n')[2]);

/** The classes of the elements after one, in order. */
/** An element's children, each as its tag and class. */
const children = (element: Element | null | undefined): string[] =>
  [...(element?.children ?? [])].map((each) => `${each.tagName} ${each.className}`);

function following(element: Element): string[] {
  const after: string[] = [];
  for (let at = element.nextElementSibling; at; at = at.nextElementSibling) {
    // A choice's menu sits closed beside its row (choice-menu.ts), no row of its own.
    if (at.matches('dialog.choice-menu')) continue;
    // A picker row is named by what it picks, so a swap or a second one shows.
    const pick = at.getAttribute('data-pick');
    after.push(pick ? `${at.className} ${pick}` : at.className);
  }
  return after;
}

/** The text of the element, its whitespace collapsed. */
const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

describe('the To-dos view', () => {
  it('switches Today to columns at 60rem of pane width, not of card width', () => {
    const rules = declarations(todoStyles(css).cssText).filter(
      (rule) => rule.selectors.includes('.todo-today-columns') && rule.property === 'display',
    );
    expect(rules.map(({ at, value }) => [at, value])).toEqual([
      [[], 'flex'],
      [['@container todo-today (width >= 60rem)'], 'grid'],
    ]);
  });

  it('shows a failed list above healthy Today sections and omits its rail count', async () => {
    const card = await mount(
      { view: 'todos', todo_lists: [CHORES, SHOPPING] },
      home({}, { [SHOPPING]: 'home_assistant_error' }),
    );
    await press(card, '.todo-tile[data-at="today"]');
    const notice = $(card, '.todo-today > .todo-load-error');
    expect(text(notice)).toBe("Couldn't load: Shopping Retry");
    expect(notice?.nextElementSibling?.textContent).toContain('Bins out');
    const failed = $(card, `[data-at="list:${SHOPPING}"]`)!;
    expect(failed.querySelector('.todo-count')).toBeNull();
    expect(failed.getAttribute('aria-label')).toContain("Couldn't load: Shopping");
    expect($(card, `[data-at="list:${CHORES}"] .todo-count`)?.textContent?.trim()).toBe('4');
  });

  it('asks for a failed list again with Retry, on its own page and on its card in All (942)', async () => {
    const at = home({}, { [SHOPPING]: 'home_assistant_error' });
    const card = await mount({ view: 'todos', todo_lists: [CHORES, SHOPPING] }, at);
    const line = () => $(card, '.todo-pane .todo-load-error');
    await press(card, '.todo-tile[data-at="all"]');
    expect(text(line())).toBe("Couldn't load: Shopping Retry");
    await press(card, `.todo-rail [data-at="list:${SHOPPING}"]`);
    expect(text(line())).toBe("Couldn't load: Shopping Retry");
    delete at.fake.refuse[SHOPPING];
    await press(card, '.todo-pane .fetch-error-retry');
    expect(text(line())).toBe("Couldn't load: Shopping Retry");
    at.fake.push(SHOPPING, [pushed('m1', 'Oat milk')]);
    await settle([card]);
    expect(line()).toBeNull();
    expect($(card, '.todo-pane')!.textContent).toContain('Oat milk');
  });

  it('opens on All the first time, then where this card was last on this device', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    expect($(card, '.todo-view-surface')).not.toBeNull();
    expect(selected(card)).toBe('all');
    expect($$(card, '.todo-board-card').map((list) => list.getAttribute('aria-label'))).toEqual([
      'Chores',
      'Shopping',
    ]);

    await press(card, '.todo-tile[data-at="today"]');
    expect(selected(card)).toBe('today');
    card.remove();
    await settle([card]);

    const again = await mount(LIST_CARD, at);
    expect($(again, '.todo-view-surface')).not.toBeNull();
    expect(selected(again)).toBe('today');
  });

  it('opens a list from its board card, focus on the pane’s title', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    await press(card, `[data-group="board:${SHOPPING}"] .todo-route`);
    expect(selected(card)).toBe(`list:${SHOPPING}`);
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');

    await press(card, '[aria-controls="todo-rail"]');
    await press(card, '.todo-tile[data-at="all"]');
    expect(text($(card, '.todo-title-menu'))).toContain('All');
    // The month's button, its caret right after the words, under a heading pulled back for it.
    const menu = $(card, '.todo-title-menu')!;
    // The card's first stop leads past the toolbar to it (backlog item 784).
    const skip = $(card, 'button')!;
    expect(text(skip)).toBe('Skip to to-dos');
    skip.click();
    expect(card.shadowRoot!.activeElement).toBe(menu);
    expect([...menu.classList]).toEqual(['todo-title-menu', 'toolbar-month-button']);
    expect([...menu.children].map((child) => child.getAttribute('class'))).toEqual([
      'todo-title-words',
      'toolbar-month-icon',
    ]);
    expect(menu.parentElement?.className).toBe('todo-pane-heading with-menu');
    // On All the menu passes on no list's color, so it washes in the card's accent; on a list, the
    // list's, as the name in it is drawn (backlog item 756).
    expect(menu.hasAttribute('style')).toBe(false);
    await press(card, `[data-group="board:${CHORES}"] .todo-route`);
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-title-menu')).toBe(true);
    const listed = $(card, '.todo-title-menu')!;
    const ring = (el: Element | null) =>
      (el as HTMLElement).style.getPropertyValue('--calendar-card-todo-ring');
    expect(ring(listed)).not.toBe('');
    expect(ring(listed)).toBe(ring(listed.querySelector('.todo-pane-name')));
  });

  it('remembers each list’s picked sort without changing the board, completed rows, or Home Assistant', async () => {
    const at = home({ [SHOPPING]: { state: '2', attributes: { supported_features: 7 } } });
    const config = { ...LIST_CARD, todos: { default_sort: 'custom' } };
    const chores = `[data-group="list:${CHORES}"]`;
    const shopping = `[data-group="list:${SHOPPING}"]`;
    const order = (card: Card, group: string) =>
      $$(card, `${group} .todo-title`).map((title) => text(title));
    const card = await mount(config, at);
    at.fake.push(CHORES, [
      pushed('z1', 'Task 10'),
      CHORE_ITEMS[1],
      pushed('z2', 'Task 2'),
      CHORE_ITEMS[4],
      pushed('z3', ''),
    ]);
    await press(card, '[data-view="todos"]');
    const board = `[data-group="board:${CHORES}"]`;
    const dueOrder = order(card, board);
    await press(card, `.todo-rail [data-at="list:${CHORES}"]`);
    expect(order(card, chores).slice(0, 3)).toEqual(['Task 10', 'Bins out', 'Task 2']);
    const chooseSort = async (label: string) => {
      await press(card, '.todo-sort');
      const options = $$(card, '.todo-sort-menu button');
      options.find((button) => text(button) === label)!.click();
      await settle([card]);
    };
    expect($(card, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Custom order');
    await chooseSort('Alphabetical');
    expect(order(card, chores).slice(0, 3)).toEqual(['Bins out', 'Task 2', 'Task 10']);
    await press(card, '.todo-fold');
    expect(order(card, `[data-group="fold:${CHORES}"]`)).toEqual(['Clean the windows']);
    await press(card, `.todo-rail [data-at="list:${SHOPPING}"]`);
    expect($(card, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Due date');
    expect($$(card, '.todo-sort-menu button').map(text)).toEqual(['Due date', 'Alphabetical']);
    expect(order(card, shopping)).toEqual(['Milk', 'Eggs']);
    await chooseSort('Alphabetical');
    expect(order(card, shopping)).toEqual(['Eggs', 'Milk']);
    await press(card, '.todo-rail [data-at="all"]');
    expect($(card, '.todo-sort')).toBeNull();
    expect(order(card, board)).toEqual(dueOrder);
    expect(at.fake.calls.map(({ message }) => message.type)).not.toContain('todo/item/move');
    card.remove();
    const again = await mount(config, at);
    await press(again, `.todo-rail [data-at="list:${CHORES}"]`);
    expect($(again, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Alphabetical');
    await press(again, `.todo-rail [data-at="list:${SHOPPING}"]`);
    expect(order(again, shopping)).toEqual(['Eggs', 'Milk']);
  });

  it('lists the sort choices as Due date, Alphabetical, Custom order, Custom order only where the list can be reordered', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail [data-at="list:${CHORES}"]`);
    await press(card, '.todo-sort');
    expect($$(card, '.todo-sort-menu button').map(text)).toEqual([
      'Due date',
      'Alphabetical',
      'Custom order',
    ]);
  });

  it('lists the sort choices as options, the active one selected, the arrows moving between them', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail [data-at="list:${CHORES}"]`);
    await press(card, '.todo-sort');
    const list = $(card, '.todo-sort-menu .layout-menu-list')!;
    expect([list.getAttribute('role'), list.getAttribute('aria-label')]).toEqual([
      'listbox',
      'Sort by',
    ]);
    const options = $$(card, '.todo-sort-menu button');
    expect(
      options.map((option) => [
        text(option),
        option.getAttribute('role'),
        option.getAttribute('aria-selected'),
        option.hasAttribute('aria-pressed'),
      ]),
    ).toEqual([
      ['Due date', 'option', 'true', false],
      ['Alphabetical', 'option', 'false', false],
      ['Custom order', 'option', 'false', false],
    ]);
    const key = (key: string) => {
      const ev = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      (card.shadowRoot!.activeElement as HTMLElement).dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    const focused = () => options.indexOf(card.shadowRoot!.activeElement as HTMLElement);
    options[0].focus();
    expect(key('ArrowDown')).toBe(true);
    expect(focused()).toBe(1);
    key('End');
    expect(focused()).toBe(2);
    key('ArrowDown');
    expect(focused()).toBe(0);
    key('ArrowUp');
    expect(focused()).toBe(2);
    key('Home');
    expect(focused()).toBe(0);
    expect(key('a')).toBe(false);
  });

  it('resets the mounted list sort as well as its stored choice on a card with only lists', async () => {
    const card = await mount(
      { ...LIST_CARD, entities: [], view: 'todos', toolbar: { show: true, reset: true } },
      home(),
    );
    await press(card, `[data-group="board:${CHORES}"] .todo-route`);
    await press(card, '.todo-sort');
    $$(card, '.todo-sort-menu button')
      .find((button) => text(button) === 'Alphabetical')!
      .click();
    await settle([card]);
    expect($(card, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Alphabetical');
    expect(localStorage.getItem(CHOICES_KEY)).toContain(`"listSorts.${CHORES}"`);
    await press(card, '.reset-button');
    expect($(card, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Due date');
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
  });

  it('keeps the rail one Tab stop after the arrows moved it and a board card chose a list', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const stops = () =>
      $$(card, '#todo-rail .todo-tile, #todo-rail .todo-rail-row')
        .filter((item) => item.tabIndex === 0)
        .map((item) => item.dataset.at);
    expect(stops()).toEqual(['all']);
    const all = $(card, '#todo-rail .todo-tile[data-at="all"]')!;
    all.focus();
    all.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, composed: true }));
    await settle([card]);
    expect(stops()).toEqual(['today']);
    expect(card.shadowRoot!.activeElement?.getAttribute('data-at')).toBe('today');
    expect(selected(card)).toBe('all');

    await press(card, `[data-group="board:${SHOPPING}"] .todo-route`);
    expect(stops()).toEqual([`list:${SHOPPING}`]);
    await press(card, '#todo-rail .todo-tile[data-at="completed"]');
    expect(stops()).toEqual(['completed']);
  });

  it('puts each tile’s color on the tile, which its disc, its hover and its selection read (756)', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const tiles = $$(card, '#todo-rail .todo-tile');
    expect(
      Object.fromEntries(
        tiles.map((tile) => [tile.dataset.at, tile.style.getPropertyValue('--todo-disc')]),
      ),
    ).toEqual({
      today: 'var(--primary-color)',
      scheduled: 'var(--red-color, #f44336)',
      // en-us-ignore: Home Assistant theme variable.
      all: 'var(--blue-grey-color, #607d8b)',
      // en-us-ignore: Home Assistant theme variable.
      completed: 'var(--grey-color, #9e9e9e)',
    });
    expect(
      tiles.every((tile) => !tile.querySelector('.todo-tile-disc')!.hasAttribute('style')),
    ).toBe(true);
  });

  it('names each row’s list and describes its due, so two of one title can be told apart', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [pushed('k1', 'Milk', { due: '2026-11-20' })]);
    at.fake.push(SHOPPING, [pushed('k2', 'Milk', { due: '2026-11-20' }), pushed('k3', 'Eggs')]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="today"]');
    const described = (control: Element) =>
      control
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => text(card.shadowRoot!.getElementById(id)));
    const row = (listId: string, uid: string) =>
      $(card, `[data-key="${CSS.escape(key(listId, uid))}"]`)!;
    const named = (control: Element) => control.getAttribute('aria-label');
    const milk = row(CHORES, 'k1').querySelector('input.todo-ring')!;
    expect(named(milk)).toBe('Milk, Chores, not assigned');
    expect(described(milk)).toEqual(['Today']);
    const other = row(SHOPPING, 'k2').querySelector('input.todo-ring')!;
    expect(named(other)).toBe('Milk, Shopping, not assigned');
    expect(described(other)).toEqual(['Today']);
    expect(described(row(SHOPPING, 'k2').querySelector('.todo-body')!)).toEqual([
      'Edit item',
      'Today',
    ]);

    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const eggs = row(SHOPPING, 'k3').querySelector('.todo-body')!;
    expect(named(eggs)).toBe('Eggs, Shopping, not assigned');
    expect(described(eggs)).toEqual(['Edit item']);
  });

  it('gives each row its own description, whatever characters its uid holds', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const DUE = { due: '2026-11-20' };
    at.fake.push(SHOPPING, [
      pushed('u:1', 'Milk', DUE),
      pushed('u/1', 'Eggs', DUE),
      pushed('u_3a_1', 'Tea', DUE),
    ]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const ids = ['u:1', 'u/1', 'u_3a_1'].map((uid) => {
      const row = $(card, `[data-key="${CSS.escape(key(SHOPPING, uid))}"]`)!;
      const id = row.querySelector('input.todo-ring')!.getAttribute('aria-describedby')!;
      expect(card.shadowRoot!.getElementById(id)?.closest('[data-key]')).toBe(row);
      return id;
    });
    expect(new Set(ids).size).toBe(3);
  });

  it('draws All for a Today the card no longer offers, and keeps what was chosen', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, todo_lists: [SHOPPING] }, at);
    at.fake.push(SHOPPING, [pushed('m1', 'Milk', { due: '2026-11-20' })]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="today"]');
    expect(selected(card)).toBe('today');

    at.fake.push(SHOPPING, SHOPPING_ITEMS);
    await settle([card]);
    expect($(card, '.todo-tile[data-at="today"]')).toBeNull();
    expect(selected(card)).toBe('all');
    expect(choices()).toEqual([expect.objectContaining({ destination: 'today' })]);
  });

  it('gives the rail the docked sidebar’s width, so the left column keeps it (559)', async () => {
    // The sidebar's own figure, 29% of the card, clamped: 29% of the view, which is narrower than
    // the card, drew the rail 9 px narrower than the sidebar beside the calendar.
    for (const width of [960, 1200]) {
      const card = await mount(LIST_CARD, home(), width);
      await press(card, '[data-view="todos"]');
      const haCard = $(card, 'ha-card') as HTMLElement;
      expect(haCard.style.getPropertyValue('--todo-rail-size')).toBe(`${sidebarWidth(width)}px`);
      card.remove();
    }
    expect([sidebarWidth(960), sidebarWidth(1200)]).toEqual([278, 320]);
    const rail = declarations(todoStyles(css).cssText).filter(
      (decl) =>
        !decl.at.length && decl.selectors.includes('.todo-rail') && decl.property === 'inline-size',
    );
    expect(rail.map((decl) => decl.value)).toEqual([
      'var(--todo-rail-size, clamp(256px, 29%, 320px))',
    ]);
  });

  it('shares one preferred width between the calendar sidebar and the To-dos rail', async () => {
    const card = await mount(
      { ...LIST_CARD, todos: { sidebar_width: 340, sidebar: 'open' } },
      home(),
    );
    const separator = () => $(card, '.todo-resize')!;
    const key = async (name: string) => {
      separator().dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true }));
      await settle([card]);
    };
    expect($(card, '.todo-sidebar')?.style.inlineSize).toBe('340px');
    await key('End');
    await press(card, '[data-view="todos"]');
    expect(separator().getAttribute('aria-controls')).toBe('todo-rail');
    expect(separator().getAttribute('aria-valuenow')).toBe('440');
    expect($(card, 'ha-card')?.style.getPropertyValue('--todo-rail-size')).toBe('440px');
    await key('ArrowLeft');
    await press(card, '[data-view="month"]');
    expect($(card, '.todo-sidebar')?.style.inlineSize).toBe('424px');
    card.remove();
    localStorage.clear();
  });

  const railTileDeclarations = () =>
    declarations(todoStyles(css).cssText)
      .filter((decl) => !decl.at.length && decl.selectors.includes('.todo-rail .todo-tiles'))
      .map((decl) => [decl.property, decl.value]);

  it('shares the whole rail between two tile columns, including at full size (733)', () => {
    expect(railTileDeclarations()).toContainEqual([
      'grid-template-columns',
      'repeat( auto-fit, minmax(min(100%, max(7.8em, calc((100% - 6px) / 2))), 1fr) )',
    ]);
    expect(railTileDeclarations()).toContainEqual(['gap', '6px']);

    const padding = declarations(todoStyles(css).cssText).filter(
      (decl) =>
        !decl.at.length &&
        decl.selectors.includes('.todo-rail-scroll') &&
        decl.property === 'padding',
    );
    const inset = parseFloat(padding[padding.length - 1]!.value);
    // The 7.8em floor must still fit twice at the narrowest rail with a 17px classic scrollbar.
    expect(2 * 7.8 * 14 + 6 + 17 + 2 * inset).toBeLessThanOrEqual(sidebarWidth(0));
  });

  it('keeps tile rows level without inheriting the card or overlay line height (707)', () => {
    expect(railTileDeclarations()).toEqual(
      expect.arrayContaining([
        ['grid-auto-rows', '1fr'],
        ['font-size', '14px'],
        ['line-height', '1.6'],
      ]),
    );
  });

  it('names each list in its own ink on the rail and the board, with its overdue badge (573)', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    const row = $(card, `.todo-rail-row[data-at="list:${CHORES}"]`) as HTMLElement;
    const head = $$(card, '.todo-card-head .todo-route').find((each) =>
      (text(each) ?? '').includes('Chores'),
    ) as HTMLElement;
    for (const named of [row, head]) {
      // The ring's color on the name's line, which the heading ink is mixed from, as the sidebar's.
      expect(named.style.getPropertyValue('--calendar-card-todo-ring')).not.toBe('');
      expect(named.querySelector('.todo-list-name')?.classList).toContain('todo-list-heading');
    }
    expect(row.style.getPropertyValue('--calendar-card-todo-ring')).toBe(
      head.style.getPropertyValue('--calendar-card-todo-ring'),
    );
    expect(head.querySelector('.todo-chevron')?.classList).toContain('todo-list-heading');
    // The board's add row takes the ring its rows take (backlog item 848).
    const add = $(card, `[data-group="board:${CHORES}"] .todo-add-row`) as HTMLElement;
    expect(add.style.getPropertyValue('--calendar-card-todo-ring')).not.toBe('');
    expect(add.style.getPropertyValue('--calendar-card-todo-ring')).toBe(
      $(card, `[data-group="board:${CHORES}"] .todo-row`)!.style.getPropertyValue(
        '--calendar-card-todo-ring',
      ),
    );
    // Its overdue badge, as the sidebar's header draws it, and both counts in its name.
    expect(text(row.querySelector('.todo-counts .todo-badge'))).toBe('⊙ 1');
    expect(row.getAttribute('aria-label')).toBe('Chores, 4, 1 overdue');
  });

  it('counts open to-dos on the rail, overdue and due today together', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const tile = (destination: string) =>
      text($(card, `.todo-tile[data-at="${destination}"] .todo-tile-count`));
    // "Has overdue" is a dot on Today's icon, so "⊙ N" always counts overdue to-dos where it shows
    // (backlog item 559); a tile with none overdue draws no dot.
    expect(tile('today')).toBe('2');
    expect($(card, '.todo-tile[data-at="today"] .todo-tile-disc > .todo-tile-dot')).not.toBeNull();
    expect($$(card, '.todo-tile-dot')).toHaveLength(1);
    expect(tile('scheduled')).toBe('3');
    expect(tile('all')).toBe('6');
    expect(tile('completed')).toBe('');
    expect($$(card, '.todo-rail-row .todo-count').map(text)).toEqual(['4', '2']);
    // A row with an overdue count puts a dot between the two (backlog item 627).
    expect($$(card, '.todo-rail-row .todo-counts').map(text)).toEqual(['⊙ 1·4', '2']);
    await press(card, '.todo-tile[data-at="today"]');
    expect(uids(card, 'today:overdue')).toEqual(['w1']);
    expect(uids(card, 'today:anyTime')).toEqual(['b1']);
  });

  it('keeps a checked row in place, sends it after the cancel window, and folds it once quiet', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const group = `list:${CHORES}`;
    expect(uids(card, group)).toEqual(['w1', 'b1', 'v1', 'd1']);

    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] input`);
    expect(uids(card, group)).toEqual(['w1', 'b1', 'v1', 'd1']);
    expect(
      $<HTMLInputElement>(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] input`)?.checked,
    ).toBe(true);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS - 1);
    expect(at.fake.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'd1', status: 'completed' },
    ]);

    at.fake.calls[0].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) => (item.uid === 'd1' ? { ...item, status: 'completed' } : item)),
    );
    await settle([card]);
    expect(uids(card, group)).toEqual(['w1', 'b1', 'v1', 'd1']);

    await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS);
    await settle([card]);
    expect(uids(card, group)).toEqual(['w1', 'b1', 'v1']);
    expect($(card, '.todo-fold')?.getAttribute('aria-label')).toBe('Completed, 2');
  });

  it.each([`list:${CHORES}`, 'today'])(
    'keeps a checked overdue row where it was in %s until it folds',
    async (destination) => {
      const at = home();
      const card = await mount(LIST_CARD, at);
      const items = [pushed('o1', 'Oil the hinges', { due: '2026-11-16' }), ...CHORE_ITEMS];
      at.fake.push(CHORES, items);
      await press(card, '[data-view="todos"]');
      await press(card, `.todo-rail [data-at="${destination}"]`);
      const order = $$(card, '.todo-pane-body [data-key]').map((row) => row.dataset.key);
      expect(order.slice(0, 2)).toEqual([key(CHORES, 'o1'), key(CHORES, 'w1')]);

      await press(card, `[data-key="${CSS.escape(key(CHORES, 'o1'))}"] input`);
      const drawn = () => $$(card, '.todo-pane-body [data-key]').map((row) => row.dataset.key);
      expect(drawn()).toEqual(order);
      await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
      at.fake.calls[0].resolve();
      at.fake.push(
        CHORES,
        items.map((item) => (item.uid === 'o1' ? { ...item, status: 'completed' } : item)),
      );
      await settle([card]);
      expect(drawn()).toEqual(order);

      await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS);
      await settle([card]);
      expect(drawn()).toEqual(order.filter((each) => each !== key(CHORES, 'o1')));
    },
  );

  it('keeps a reopened row where it was in Completed until it folds', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const done = (uid: string, summary: string, completed: string) =>
      pushed(uid, summary, { status: 'completed', completed });
    const items = [
      ...CHORE_ITEMS.filter((item) => item.status !== 'completed'),
      done('x1', 'Mow the lawn', '2026-11-20T09:00:00Z'),
      done('x2', 'Fix the gate', '2026-11-19T09:00:00Z'),
      done('x3', 'Wash the car', '2026-11-18T09:00:00Z'),
    ];
    at.fake.push(CHORES, items);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="completed"]');
    const drawn = () => $$(card, '.todo-pane-body [data-key]').map((row) => row.dataset.key);
    const order = drawn();
    expect(order).toEqual(['x1', 'x2', 'x3'].map((uid) => key(CHORES, uid)));

    await press(card, `[data-key="${CSS.escape(key(CHORES, 'x2'))}"] input`);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    at.fake.calls[0].resolve();
    at.fake.push(
      CHORES,
      items.map((item) =>
        item.uid === 'x2' ? { ...item, status: 'needs_action', completed: null } : item,
      ),
    );
    await settle([card]);
    expect(drawn()).toEqual(order);
  });

  it('ignores a press on a row that shifted a moment ago, and takes one after', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    at.fake.push(CHORES, [pushed('a0', 'Air the beds'), ...CHORE_ITEMS]);
    await settle([card]);
    const box = `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] input`;
    await press(card, box);
    expect($<HTMLInputElement>(card, box)?.checked).toBe(false);
    await vi.advanceTimersByTimeAsync(MOVED_GUARD_MS);
    await settle([card]);
    await press(card, box);
    expect($<HTMLInputElement>(card, box)?.checked).toBe(true);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'd1', status: 'completed' },
    ]);
  });

  it('sends a card’s held check-off at once when the card goes', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    await press(card, `[data-key="${CSS.escape(key(SHOPPING, 'm1'))}"] input`);
    expect(at.fake.calls).toEqual([]);
    card.remove();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'm1', status: 'completed' },
    ]);
  });

  it('adds from a list’s add row, with a pending row until the item lands', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    field.value = 'Bread';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(field.value).toBe('');
    expect(
      $$(card, '.todo-pending-row').map((row) => text(row.querySelector('.todo-title'))),
    ).toEqual(['Bread']);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([{ item: 'Bread' }]);

    at.fake.calls[0].resolve();
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('n1', 'Bread')]);
    await settle([card]);
    expect($$(card, '.todo-pending-row')).toEqual([]);
    expect(uids(card, `list:${SHOPPING}`)).toEqual(['m1', 'e1', 'n1']);
  });

  it('sends a second quick add while the first is pending, each with its own pending row', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    for (const title of ['Bread', 'Butter']) {
      field.value = title;
      field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await settle([card]);
    }
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'Bread' },
      { item: 'Butter' },
    ]);
    expect(
      $$(card, '.todo-pending-row').map((row) => text(row.querySelector('.todo-title'))),
    ).toEqual(['Bread', 'Butter']);
    for (const call of at.fake.calls) call.resolve();
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('n1', 'Bread'), pushed('n2', 'Butter')]);
    await settle([card]);
    expect($$(card, '.todo-pending-row')).toEqual([]);
  });

  it('draws an add row as its field, which opens on typing: Enter adds, Escape clears', async () => {
    // Backlog item 501 took the row's Add with details away; backlog item 502 opened the row into
    // notes and a date, and backlog item 543 puts the date in a menu, then Cancel, Add and the
    // draft's (i), which opens the full form.
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const row = $(card, '.todo-add-row')!;
    /** The row's controls in focus order; a menu's are reached only once it opens. */
    const controls = () =>
      [...row.querySelectorAll<HTMLElement>('button, input, textarea, [tabindex]')]
        .filter((each) => !each.closest('dialog'))
        .map((each) => each.className);
    expect(controls()).toEqual(['todo-add-field']);
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    const type = async (value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await settle([card]);
    };
    const open = [
      'todo-add-field',
      'todo-add-notes',
      'todo-picker',
      // Priority and Assigned to, each its icon alone until something is picked (backlog item 847).
      'todo-picker todo-picker-priority todo-picker-bare',
      'todo-picker todo-picker-assignees todo-picker-bare',
      'todo-add-cancel',
      'todo-add-send',
      'todo-add-info',
    ];
    await type('Bins in');
    expect(controls()).toEqual(open);
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle([card]);
    expect([field.value, controls()]).toEqual(['', open]);
    await type('Bins in');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([{ item: 'Bins in' }]);
  });

  it('keeps a quick add refused at once as a row that says why', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    at.fake.emit('disconnected');
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    field.value = 'Bread';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
    expect($$(card, '.todo-pending-row.todo-failed').map(text)).toEqual([
      'Bread Not saved: The connection to Home Assistant was lost.',
    ]);
  });

  it('draws the toolbar’s filter and search as the magnifier, and ◧ folds the rail to a menu', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    // The filter hides lists here too, so its button is drawn rather than a room (backlog item 670).
    expect($(card, '.toolbar-start .legend-button')).not.toBeNull();
    expect($(card, '.toolbar-start .todos-slot')).toBeNull();
    // Search finds the to-dos there (backlog item 530).
    expect($$(card, '.toolbar-end > *').map((each) => each.className.split(' ')[1])).toEqual([
      'refresh-button',
      'search-button',
    ]);
    expect($(card, '.todo-rail')).not.toBeNull();
    const rail = $(card, '[aria-controls="todo-rail"]');
    expect(rail?.getAttribute('aria-expanded')).toBe('true');

    await press(card, '[aria-controls="todo-rail"]');
    expect($(card, '.todo-rail')).toBeNull();
    expect($(card, '.todo-title-menu')).not.toBeNull();
    expect($(card, '[aria-controls="todo-rail"]')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('draws ◧, the filter, then + in both bodies, so nothing moves on a switch (670)', async () => {
    const start = (card: Card) =>
      $$(card, '.toolbar-start > *').map((each) =>
        each.classList.contains('todos-slot')
          ? 'room'
          : ([...each.classList].find(
              (cls) => /-(button|menu)$/.test(cls) && cls !== 'toolbar-button',
            ) ?? each.className),
      );
    const wide = await mount(LIST_CARD, home());
    const narrow = await mount(LIST_CARD, home(), 600);
    const calendar = start(wide);
    expect(calendar).toEqual(['todos-button', 'legend-button', 'legend-menu', 'add-event-button']);
    expect(start(narrow)).toEqual(['legend-button', 'legend-menu', 'add-event-button']);
    await press(wide, '[data-view="todos"]');
    expect(start(wide)).toEqual(calendar);
    await press(narrow, '[data-view="todos"]');
    expect(start(narrow)).toEqual(['legend-button', 'legend-menu', 'add-event-button']);

    // A button of the configuration's own follows +.
    const own = await mount(
      {
        ...LIST_CARD,
        toolbar: {
          show: true,
          buttons: [{ icon: 'mdi:lightbulb', name: 'Hall', entity: 'light.hall' }],
        },
      },
      home(),
    );
    await press(own, '[data-view="todos"]');
    expect(start(own)).toEqual([
      'todos-button',
      'legend-button',
      'legend-menu',
      'add-event-button',
      'custom-button',
    ]);
  });

  /** A card whose filter is chips, which a test presses to hide a list. */
  const CHIPS_CARD = { ...LIST_CARD, toolbar: { show: true, legend: 'chips' } };
  /** The filter's key for a list: its profile's, a profile of its own here, by its object id. */
  const unit = (id: string) => `profile:${id.slice(id.indexOf('.') + 1)}`;
  const chip = (id: string) => `.legend-chip[data-calendar="${unit(id)}"]`;
  /**
   * Shows or hides a calendar or list through the filter's menu, the To-dos view's form (708):
   * opened by its button, as a viewer opens it, and closed again.
   */
  const toggleInMenu = async (card: Card, id: string) => {
    await press(card, '.toolbar-start .legend-button');
    const dialog = $<HTMLDialogElement>(card, '.toolbar-start dialog.legend-menu')!;
    expect(dialog.open).toBe(true);
    // A profile holding one list alone is drawn as that list, by the list's id.
    const check = dialog.querySelector<HTMLInputElement>(
      `.legend-menu-row[data-calendar="${id}"] .legend-menu-check`,
    )!;
    check.click();
    await settle([card]);
    dialog.close();
    await settle([card]);
  };
  const boardCards = (card: Card) =>
    $$(card, '.todo-board-card').map((list) => list.getAttribute('aria-label'));
  const tileCount = (card: Card, at: string) =>
    text($(card, `.todo-tile[data-at="${at}"] .todo-tile-count`));

  it('hides a list the filter hides from the To-dos view too, and its button acts there (670, 708)', async () => {
    const card = await mount(CHIPS_CARD, home(), 1400);
    await press(card, chip(SHOPPING));
    await press(card, '[data-view="todos"]');
    expect(boardCards(card)).toEqual(['Chores']);
    expect($$(card, '.todo-rail-row').map((row) => row.dataset.at)).toEqual([`list:${CHORES}`]);
    expect(tileCount(card, 'all')).toBe('4');
    await press(card, '.todo-tile[data-at="completed"]');
    expect([
      ...new Set($$(card, '[data-group^="completed:"]').map((group) => group.dataset.group)),
    ]).toEqual([`completed:${CHORES}`]);

    // The To-dos view draws the filter's button alone, never the chips, and its menu acts there.
    expect($(card, '.legend-chip')).toBeNull();
    await toggleInMenu(card, SHOPPING);
    await press(card, '.todo-tile[data-at="all"]');
    expect(boardCards(card)).toEqual(['Chores', 'Shopping']);
    expect(tileCount(card, 'all')).toBe('6');
  });

  it('counts nothing of a hidden list on any tile, Today and Scheduled kept (670)', async () => {
    const card = await mount(CHIPS_CARD, home(), 1400);
    await press(card, '[data-view="todos"]');
    expect([
      tileCount(card, 'today'),
      tileCount(card, 'scheduled'),
      tileCount(card, 'all'),
    ]).toEqual(['2', '3', '6']);
    // Chores holds every dated to-do: hidden, Today and Scheduled stay, and count none of it.
    await toggleInMenu(card, CHORES);
    expect([
      tileCount(card, 'today'),
      tileCount(card, 'scheduled'),
      tileCount(card, 'all'),
    ]).toEqual(['0', '0', '2']);
    await press(card, '.todo-tile[data-at="today"]');
    expect($$(card, '.todo-pane-body [data-key]')).toEqual([]);
  });

  it('draws All for a list the filter hides, and keeps the destination remembered (670)', async () => {
    const card = await mount(CHIPS_CARD, home(), 1400);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    expect(selected(card)).toBe(`list:${SHOPPING}`);
    await toggleInMenu(card, SHOPPING);
    expect(selected(card)).toBe('all');
    expect(choices()).toEqual([expect.objectContaining({ destination: `list:${SHOPPING}` })]);
  });

  it('says every list is hidden, with Show Lists, rather than a blank view, and draws no + (670)', async () => {
    const card = await mount(CHIPS_CARD, home(), 1400);
    await press(card, chip(CHORES));
    await press(card, chip(SHOPPING));
    await press(card, '[data-view="todos"]');
    expect(text($(card, '.todo-pane-body .todo-sb-hidden p'))).toBe(
      'Every to-do list is hidden by the filter.',
    );
    expect($(card, '.todo-rail-heading')).toBeNull();
    // +'s room is kept, so the switcher does not move.
    expect($(card, '.toolbar-start .add-event-button')).toBeNull();
    expect($(card, '.toolbar-start .todos-slot')).not.toBeNull();

    await press(card, '.todo-pane-body .todo-sb-hidden button');
    expect(boardCards(card)).toEqual(['Chores', 'Shopping']);
    expect($(card, '.toolbar-start .add-event-button')).not.toBeNull();
  });

  it('ends a confirmation once the filter hides every list, rather than bring it back', async () => {
    const at = home();
    const card = await mount(CHIPS_CARD, at, 1400);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="completed"]');
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    expect($(card, '.todo-confirm')).not.toBeNull();
    // Shopping first, which leaves Chores' confirmation drawn, then Chores: every list hidden.
    await toggleInMenu(card, SHOPPING);
    expect($(card, '.todo-confirm')).not.toBeNull();
    await toggleInMenu(card, CHORES);
    expect($(card, '.todo-pane-body .todo-sb-hidden')).not.toBeNull();
    await press(card, '.todo-pane-body .todo-sb-hidden button');
    expect($(card, `.todo-clear[data-list="${CHORES}"]`)).not.toBeNull();
    expect($(card, '.todo-confirm')).toBeNull();
    expect(at.fake.calls).toEqual([]);
  });

  it('hands a confirmation’s focus to the title when another card hides its list', async () => {
    const at = home();
    const card = await mount(CHIPS_CARD, at, 1400);
    const other = await mount(CHIPS_CARD, at, 1400);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, '.todo-clear');
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-confirm-cancel')).toBe(true);
    await press(other, chip(CHORES));
    await settle([card]);
    expect(selected(card)).toBe('all');
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');
  });

  it('tells an open add form a list another card hid, keeping a choice made before (670)', async () => {
    const at = home();
    const card = await mount(CHIPS_CARD, at, 1400);
    const other = await mount(CHIPS_CARD, at, 1400);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    await boardAddForm(card, CHORES);
    const root = await popover(card, at);
    const list = () => choiceAt(root, '.cell.calendar')!;
    expect(list().keys).toEqual([CHORES, SHOPPING]);
    // The menu open as the list is hidden: its option for Shopping is pressed after.
    list().trigger.click();
    const stale = list().options[1];

    await press(other, chip(SHOPPING));
    await settle([card]);
    expect(list().keys).toEqual([CHORES]);
    // A pick of the list hidden since is not taken.
    stale.click();
    await settle([card]);
    expect(list().value).toBe(CHORES);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Bins in';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.target)).toEqual([{ entity_id: CHORES }]);
  });

  it('keeps a list chosen in the add form before another card hid it (670)', async () => {
    const at = home();
    const card = await mount(CHIPS_CARD, at, 1400);
    const other = await mount(CHIPS_CARD, at, 1400);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    await boardAddForm(card, CHORES);
    const root = await popover(card, at);
    choose(root, '.cell.calendar', SHOPPING);
    await settle([card]);
    await press(other, chip(SHOPPING));
    await settle([card]);
    expect(choiceAt(root, '.cell.calendar')!.value).toBe(SHOPPING);
  });

  it('tells open details a list another card hid, which Move then does not offer (670)', async () => {
    const at = home();
    const card = await mount(CHIPS_CARD, at, 1400);
    const other = await mount(CHIPS_CARD, at, 1400);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-info`);
    const root = await popover(card, at);
    expect(choiceAt(root, '.cell.calendar')!.keys).toEqual([CHORES, SHOPPING]);
    await press(other, chip(SHOPPING));
    await settle([card]);
    expect(choiceAt(root, '.cell.calendar')).toBeNull();
  });

  it('draws the filter as its button alone in the To-dos view, where the calendar draws it too (708)', async () => {
    const card = await mount(CHIPS_CARD, home(), 1400);
    const start = () =>
      [...$(card, '.toolbar-start')!.children]
        .filter((child) => child.localName !== 'dialog')
        .map((child) =>
          child.classList.contains('todos-slot')
            ? 'room'
            : child.classList.contains('legend-button')
              ? 'filter'
              : child.classList.contains('add-event-button')
                ? 'add'
                : child.localName,
        );
    // A card with lists and two or more profiles offers Only, whose choices live in the filter's
    // menu (RD3 §8): the calendar draws the chips and the filter's button, before +, so it keeps
    // no room for the button.
    expect($$(card, '.toolbar-heading .legend-chip').length).toBeGreaterThan(0);
    const calendar = start();
    expect(calendar.filter((kind) => kind === 'filter')).toHaveLength(1);
    expect(calendar).not.toContain('room');
    expect(calendar.indexOf('filter')).toBe(calendar.indexOf('add') - 1);

    // The To-dos view draws no chips, and its start group is the calendar's, in the same places.
    await press(card, '[data-view="todos"]');
    expect($(card, '.legend-chip')).toBeNull();
    expect($(card, '.toolbar-heading')?.classList.contains('chips-shown') ?? false).toBe(false);
    expect(start()).toEqual(calendar);

    // Back on the calendar, the chips again, beside the same button.
    await press(card, '[data-view="agenda"]');
    expect($$(card, '.toolbar-heading .legend-chip').length).toBeGreaterThan(0);
    expect(start()).toEqual(calendar);
  });

  it('keeps focus on the filter’s button when the calendar’s chips fold (708)', async () => {
    const card = await mount(CHIPS_CARD, home(), 1400);
    await press(card, '[data-view="todos"]');
    const before = $(card, '.toolbar-start .legend-button')!;
    before.focus();
    // The calendar's chips fold, as a change of its calendars can make them. The button already
    // has its own place, before +, so it stays there and keeps focus.
    const internal = card as unknown as {
      _calendarFilter: {
        filterLegend(): unknown;
        legendSignature(items: unknown): string;
        legendFold: { signature: string; unfoldAtPx: number } | null;
      };
      requestUpdate(): void;
    };
    const { legendItems } = await import('../src/rendering/legend');
    const filter = internal._calendarFilter;
    filter.legendFold = {
      signature: filter.legendSignature(legendItems(filter.filterLegend() as never)),
      unfoldAtPx: 100000,
    };
    internal.requestUpdate();
    await settle([card]);
    const after = $(card, '.toolbar-start .legend-button')!;
    expect(after).toBe(before);
    expect(card.shadowRoot!.activeElement).toBe(after);
  });

  it('names each tile in the card’s language, and breaks a name too long for its tile (707)', async () => {
    const card = await mount({ ...CHIPS_CARD, language: 'de' }, home(), 1400);
    await press(card, '[data-view="todos"]');
    const names = $$(card, '.todo-rail .todo-tile-name');
    expect(names.length).toBeGreaterThan(0);
    expect(names.map((name) => name.getAttribute('lang'))).toEqual(names.map(() => 'de'));
    const sheet = declarations(todoStyles(css).cssText).filter(
      (decl) => !decl.at.length && decl.selectors.includes('.todo-tile-name'),
    );
    expect(sheet.map((decl) => [decl.property, decl.value])).toEqual(
      expect.arrayContaining([
        ['hyphens', 'auto'],
        ['overflow-wrap', 'anywhere'],
      ]),
    );
  });

  it('keeps no room for the filter where the calendar draws its button anyway (708)', async () => {
    // A menu draws its button in both bodies; so do chips that fold, or that hold a person's.
    const menu = await mount(
      { ...LIST_CARD, toolbar: { show: true, legend: 'menu' } },
      home(),
      1400,
    );
    expect($(menu, '.toolbar-start .legend-button')).not.toBeNull();
    expect($$(menu, '.toolbar-start .todos-slot')).toHaveLength(0);
    // A card without the To-dos view in reach keeps none either.
    const unreachable = await mount(
      {
        ...CHIPS_CARD,
        toolbar: { ...CHIPS_CARD.toolbar, view_switcher_layouts: ['list', 'month'] },
      },
      home(),
      1400,
    );
    expect($$(unreachable, '.toolbar-heading .legend-chip').length).toBeGreaterThan(0);
    expect($$(unreachable, '.toolbar-start .todos-slot')).toHaveLength(0);
  });

  it('keeps an unconfirmed quick add through another card’s filter change (670)', async () => {
    const at = home();
    const card = await mount(CHIPS_CARD, at, 1400);
    const other = await mount(CHIPS_CARD, at, 1400);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    field.value = 'Bread';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    await settle([card]);
    const pending = () =>
      $$(card, '.todo-pending-row').map((row) => text(row.querySelector('.todo-title')));
    expect(pending()).toEqual(['Bread']);
    expect(text($(card, '.todo-status'))).toBe('Bread: Not confirmed yet');
    // Hiding another list says nothing of Shopping's data: the row waits for Home Assistant.
    for (let toggle = 0; toggle < 3; toggle += 1) {
      await press(other, chip(CHORES));
      await settle([card]);
    }
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle([card]);
    expect(pending()).toEqual(['Bread']);
  });

  it('hands focus to the filter’s button when the filter takes + away from under it (670)', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const other = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    $(card, '.toolbar-start .add-event-button')!.focus();
    (
      other as unknown as {
        _calendarFilter: { showCalendars(ids: string[], shown: boolean): void };
      }
    )._calendarFilter.showCalendars([CHORES, SHOPPING], false);
    await settle([card, other]);
    expect($(card, '.toolbar-start .add-event-button')).toBeNull();
    expect(card.shadowRoot!.activeElement?.classList.contains('legend-button')).toBe(true);
  });

  it('offers only the lists the filter shows in the add form (670)', async () => {
    const at = home();
    const card = await mount(CHIPS_CARD, at, 1400);
    await press(card, '[data-view="todos"]');
    await press(card, '.toolbar-start .add-event-button');
    const before = await popover(card, at);
    expect(choiceAt(before, '.cell.calendar')!.labels).toEqual(['Chores', 'Shopping']);
    document.querySelector(requests[requests.length - 1].dialogTag)?.remove();

    await toggleInMenu(card, CHORES);
    await press(card, '.toolbar-start .add-event-button');
    const after = await popover(card, at);
    expect(choiceAt(after, '.cell.calendar')).toBeNull();
    expect(text(after.querySelector('.cell.calendar .field-value'))).toBe('Shopping');
  });

  it('draws one pane or two for the body’s height in the next frame, never inside the observer’s delivery', async () => {
    // Drawing inside it changed the card's own height, which the card watches above the body,
    // and the browser ended the load with a "ResizeObserver loop" error (backlog item 533).
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const body = $(card, '.todo-view-surface')!.parentElement!;
    let height = 0;
    body.getBoundingClientRect = () => ({ height }) as DOMRect;
    const lit = card as Card & { isUpdatePending: boolean; requestUpdate(): void };
    const pending = () => lit.isUpdatePending;
    expect($(card, '.todo-rail')).not.toBeNull();

    for (const [to, rail] of [
      [200, false],
      [500, true],
    ] as const) {
      height = to;
      expect(deliverWidth(body, 936, to), `${to}px`).toBe(1);
      expect(pending(), `${to}px`).toBe(false);
      await settle([card]);
      expect($(card, '.todo-rail') !== null, `${to}px, before the frame`).toBe(!rail);
      vi.advanceTimersToNextFrame();
      await settle([card]);
      expect($(card, '.todo-rail') !== null, `${to}px, after the frame`).toBe(rail);
    }

    // A draw for any other reason before the frame draws the panes, and the frame asks no more.
    height = 200;
    deliverWidth(body, 936, 200);
    lit.requestUpdate();
    await settle([card]);
    expect($(card, '.todo-rail')).toBeNull();
    vi.advanceTimersToNextFrame();
    expect(pending()).toBe(false);
  });

  it('keeps the rail and sidebar toggle when the card is transformed to a smaller visual box', async () => {
    // Full Size scales its dialog frame in from 0.1 to 1, so getBoundingClientRect().height is
    // one tenth of the layout height while the observer's first report arrives (backlog item 741).
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const body = $(card, '.todo-view-surface')!.parentElement!;
    body.getBoundingClientRect = () => ({ height: 91.2 }) as DOMRect;
    expect($(card, '.todo-rail')).not.toBeNull();
    expect($(card, '.todos-button')).not.toBeNull();
    expect($(card, '.todo-menu')).toBeNull();

    expect(deliverWidth(body, 1600, 912)).toBe(1);
    vi.advanceTimersToNextFrame();
    await settle([card]);
    expect($(card, '.todo-rail')).not.toBeNull();
    expect($(card, '.todos-button')).not.toBeNull();
    expect($(card, '.todo-menu')).toBeNull();

    // Collapsing for a genuinely short body and recovering while still transformed works too.
    expect(deliverWidth(body, 1600, 200)).toBe(1);
    vi.advanceTimersToNextFrame();
    await settle([card]);
    expect($(card, '.todo-rail')).toBeNull();
    expect($(card, '.todos-button')).toBeNull();
    expect($(card, '.todo-menu')).not.toBeNull();

    expect(deliverWidth(body, 1600, 912)).toBe(1);
    vi.advanceTimersToNextFrame();
    await settle([card]);
    expect($(card, '.todo-rail')).not.toBeNull();
    expect($(card, '.todos-button')).not.toBeNull();
    expect($(card, '.todo-menu')).toBeNull();
  });

  it('fills a Sections slot rather than growing it, and leaves a card of its own height alone', async () => {
    const flex = (card: Card) =>
      $(card, 'ha-card')!.style.getPropertyValue('--calendar-card-content-flex');
    const at = home();
    const slot = document.createElement('calendar-card-pro-dev') as Card & { layout?: string };
    slot.layout = 'grid';
    slot.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      ...LIST_CARD,
      grid_options: { rows: 8, columns: 12 },
    });
    slot.hass = at.hass;
    document.body.appendChild(slot);
    await settle([slot]);
    deliverWidth(slot, 380);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await loaded(slot);
    expect(flex(slot)).toBe('');
    await press(slot, '[data-view="todos"]');
    expect(flex(slot)).toBe('1 1 0');
    await press(slot, '[data-view="month"]');
    expect(flex(slot)).toBe('');

    document.body.replaceChildren();
    const own = await mount({ ...LIST_CARD, view: 'list' }, home());
    await press(own, '[data-view="todos"]');
    expect(flex(own)).toBe('');
  });

  it('hands focus back to the title menu after a pick from it, ringed only after a key', async () => {
    // A press's pick says the button is not to ring: in WebKit the menu's own focus counts as the
    // keyboard's, and a plain focus after a press rang the title.
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    await press(card, '[aria-controls="todo-rail"]');
    const button = $(card, '.todo-title-menu')!;
    const moves: Array<FocusOptions | undefined> = [];
    const focus = button.focus.bind(button);
    button.focus = (options?: FocusOptions) => {
      moves.push(options);
      focus(options);
    };
    const click = (target: HTMLElement, detail: number) =>
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));
    for (const [detail, list, moved] of [
      [1, SHOPPING, { preventScroll: true, focusVisible: false }],
      [0, CHORES, { preventScroll: true }],
    ] as const) {
      moves.length = 0;
      click(button, detail);
      await settle([card]);
      click($(card, `.todo-menu .todo-rail-row[data-at="list:${list}"]`)!, detail);
      await settle([card]);
      expect($(card, '.todo-menu [aria-current="true"]')?.dataset.at, `detail ${detail}`).toBe(
        `list:${list}`,
      );
      expect(moves, `detail ${detail}`).toEqual([moved]);
      expect($(card, '.todo-title-menu'), `detail ${detail}`).toBe(button);
    }
  });

  it.each([
    ['.todo-tile[data-at="all"]', 'keydown', [{ preventScroll: true }]],
    ['.todo-resize', 'keydown', [{ preventScroll: true }]],
    // A divider somebody dragged showed no ring, so what takes focus from it shows none.
    ['.todo-resize', 'pointerdown', [{ preventScroll: true, focusVisible: false }]],
  ])(
    'hands focus from %s to the title menu when the rail goes, after a %s',
    async (held, input, asked) => {
      const card = await mount(LIST_CARD, home());
      await press(card, '[data-view="todos"]');
      document.dispatchEvent(new Event(input));
      $(card, held)!.focus();
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      deliverWidth(card, 600);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle([card]);
      expect($(card, '.todo-rail')).toBeNull();
      expect(card.shadowRoot!.activeElement?.classList.contains('todo-title-menu')).toBe(true);
      expect(focus.mock.calls).toEqual([asked]);
      focus.mockRestore();
    },
  );

  it.each([
    ['a key', true],
    ['a press', false],
  ])(
    'after %s, gives the rail back focus on its stop as it returns: %s',
    async (_how, keyboard) => {
      const card = await mount(LIST_CARD, home());
      await press(card, '[data-view="todos"]');
      document.dispatchEvent(new Event(keyboard ? 'keydown' : 'pointerdown'));
      $(card, '.todo-tile[data-at="all"]')!.focus();
      for (const width of [600, 1200]) {
        deliverWidth(card, width);
        vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
        await settle([card]);
      }
      expect($(card, '.todo-title-menu')).toBeNull();
      expect(card.shadowRoot!.activeElement === $(card, '.todo-tile[data-at="all"]')).toBe(
        keyboard,
      );
    },
  );

  it('keeps the filter’s button, and focus on it, when widening the card adds ◧ before it (675)', async () => {
    const card = await mount(LIST_CARD, home(), 600);
    await press(card, '[data-view="todos"]');
    const start = () => $$(card, '.toolbar-start > *').map((each) => each.classList[1]);
    expect(start()).not.toContain('todos-button');
    const button = $(card, '.toolbar-start > .legend-button')!;
    button.focus();
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect(start()[0]).toBe('todos-button');
    // The button is the one drawn before, not a new one, so focus stays on it.
    expect($(card, '.toolbar-start > .legend-button')).toBe(button);
    expect(card.shadowRoot!.activeElement).toBe(button);
  });

  it('keeps a button of the configuration’s own where it is when + turns into its room and back (678)', async () => {
    // One button after + is the case a list drawn by key moves: the button and + swap places with
    // the room, and a moved element loses focus in a browser.
    const card = await mount(
      { ...LIST_CARD, toolbar: { show: true, buttons: [{ icon: 'mdi:lightbulb', name: 'Hall' }] } },
      home(),
    );
    await press(card, '[data-view="todos"]');
    const own = $(card, '.toolbar-start > .custom-button')!;
    expect($(card, '.toolbar-start > .add-event-button')).not.toBeNull();
    own.focus();
    // No list takes a to-do: the To-dos body keeps +'s room at the group's end.
    let takes = false;
    Object.defineProperty(card, '_listsTakeTodos', { get: () => takes, configurable: true });
    for (const [drawn, room] of [
      [false, true],
      [true, false],
    ]) {
      takes = drawn;
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle([card]);
      expect(!!$(card, '.toolbar-start > .add-event-button')).toBe(drawn);
      expect(!!$(card, '.toolbar-start > .todos-slot')).toBe(room);
      expect($(card, '.toolbar-start > .custom-button')).toBe(own);
      expect(card.shadowRoot!.activeElement).toBe(own);
    }
  });

  it('hands focus to the title menu’s button when the last focused row leaves in one pane', async () => {
    // In one pane the heading wraps the title menu's button, so a selector list naming both found
    // the heading first, and the tabindex written on it sent later handoffs there too.
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    await press(card, '[aria-controls="todo-rail"]');
    expect($(card, '.todo-rail')).toBeNull();
    $(card, `[data-key="${CSS.escape(key(SHOPPING, 'm1'))}"] .todo-body`)!.focus();

    at.fake.push(SHOPPING, []);
    await settle([card]);
    expect($(card, '[data-key]')).toBeNull();
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-title-menu')).toBe(true);
    expect($(card, '#todo-pane-title')?.hasAttribute('tabindex')).toBe(false);

    // In two panes the heading is the title, and takes focus as it did.
    await press(card, '[aria-controls="todo-rail"]');
    at.fake.push(SHOPPING, SHOPPING_ITEMS);
    await settle([card]);
    $(card, `[data-key="${CSS.escape(key(SHOPPING, 'm1'))}"] .todo-body`)!.focus();
    at.fake.push(SHOPPING, []);
    await settle([card]);
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');
  });

  it('hands focus to a neighbor’s details when a focused row leaves', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    $(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-body`)!.focus();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'd1'),
    );
    await settle([card]);
    const active = card.shadowRoot!.activeElement;
    expect(active?.classList.contains('todo-body')).toBe(true);
    expect(active?.closest<HTMLElement>('[data-key]')?.dataset.key).toBe(key(CHORES, 'v1'));
  });

  it.each([
    ['a key', 'keydown', 1],
    ['a press', 'pointerdown', 0],
  ])(
    'shows the neighbor it hands focus to where %s led to the row, whatever came after',
    async (_how, input, shown) => {
      const at = home();
      const card = await mount(LIST_CARD, at);
      await press(card, '[data-view="todos"]');
      await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
      document.dispatchEvent(new Event(input));
      $(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-body`)!.focus();
      const reveal = vi.fn();
      $(card, `[data-key="${CSS.escape(key(CHORES, 'v1'))}"] .todo-body`)!.scrollIntoView = reveal;
      // As a press outside the details that a key opened, which closes them.
      document.dispatchEvent(new Event('pointerdown'));
      at.fake.push(
        CHORES,
        CHORE_ITEMS.filter((item) => item.uid !== 'd1'),
      );
      await settle([card]);
      expect(reveal).toHaveBeenCalledTimes(shown);
    },
  );

  it('opens the overlay where its opener is, and sends nothing early when it closes', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    (card as unknown as { _openOverlay(): void })._openOverlay();
    const params = requests[requests.length - 1].dialogParams as { todos: unknown };
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos: params.todos };
    inner.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], view: 'month' });
    inner.hass = at.hass;
    document.body.appendChild(inner);
    await settle([inner]);
    deliverWidth(inner, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await loaded(inner);
    expect(selected(inner)).toBe(`list:${SHOPPING}`);
    await press(inner, `[data-key="${CSS.escape(key(SHOPPING, 'm1'))}"] input`);
    inner.remove();
    await settle([inner, card]);
    expect(at.fake.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'm1', status: 'completed' },
    ]);
  });

  it('holds the card’s height across the swap, and lets it go on the way back', async () => {
    // Month here holds a card height of its own, which holds nothing; List is the content's.
    const card = await mount({ ...LIST_CARD, view: 'list' }, home());
    const haCard = $(card, 'ha-card')!;
    vi.spyOn(haCard, 'getBoundingClientRect').mockReturnValue({ height: 480 } as DOMRect);
    await press(card, '[data-view="todos"]');
    expect($(card, 'ha-card')?.style.height).toBe('480px');
    // happy-dom writes the `style.height = null` Lit clears a height with as the text "null", and
    // keeps the height (the zero-impact suite's HAPPY_DOM_IN_PLACE), so the clear is read where
    // Lit makes it.
    const writes: Array<[string, unknown]> = [];
    const style = haCard.style;
    Object.defineProperty(haCard, 'style', {
      configurable: true,
      value: new Proxy(style, {
        set: (target, name, value) => {
          writes.push([String(name), value]);
          return Reflect.set(target, name, value);
        },
      }),
    });
    await press(card, '[data-view="agenda"]');
    expect($(card, '.todo-view')).toBeNull();
    expect(writes.filter(([name]) => name === 'height')).toEqual([['height', null]]);
  });
});

describe('a write keeps to the connection and the lock it started under', () => {
  const services = (at: Home) =>
    at.fake.calls.map((call) => [call.message.service, call.message.service_data]);
  const COMPLETED = [
    pushed('x1', 'Wash up', { status: 'completed' }),
    pushed('x2', 'Sweep', { status: 'completed' }),
  ];

  /** A card on To-dos, on a list. */
  async function onList(card: Card, listId: string): Promise<void> {
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${listId}"]`);
  }

  /** The card's own configuration with its to-do options replaced, as an edit of its YAML. */
  const locked = (card: Card, todos: Record<string, unknown>) =>
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...LIST_CARD, todos });

  /** Starts Remove Completed Items on Chores, two of three completed items left after the first. */
  async function clearing(card: Card, at: Home): Promise<void> {
    at.fake.push(CHORES, [...CHORE_ITEMS, ...COMPLETED]);
    await settle([card]);
    await onList(card, CHORES);
    await press(card, '.todo-fold');
    await press(card, '.todo-clear');
    await press(card, '.todo-danger');
    expect(services(at)).toEqual([['remove_item', { item: 'c1' }]]);
  }

  it('ends a card’s held check-off unsent when the card moves to another connection', async () => {
    const a = home();
    const first = await mount(LIST_CARD, a);
    const second = await mount(LIST_CARD, a);
    for (const card of [first, second]) await onList(card, SHOPPING);
    await press(first, `[data-key="${CSS.escape(key(SHOPPING, 'm1'))}"] input`);
    // Milk left the second card's open rows, so Eggs moved up there: a press waits out the guard.
    await vi.advanceTimersByTimeAsync(MOVED_GUARD_MS);
    await press(second, `[data-key="${CSS.escape(key(SHOPPING, 'e1'))}"] input`);
    // The other card on the connection draws the held check-off as done.
    expect(uids(second, `list:${SHOPPING}`)).toEqual(['e1']);

    const b = home();
    first.hass = b.hass;
    await settle([first, second]);
    // Gone from the connection it was pressed on at once, and said where it was pressed.
    expect(uids(second, `list:${SHOPPING}`)).toEqual(['m1', 'e1']);
    expect(text($(first, '.todo-status'))).toBe(
      'Milk: Not saved: The connection to Home Assistant was lost.',
    );
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(services(a)).toEqual([['update_item', { item: 'e1', status: 'completed' }]]);
    expect(b.fake.calls).toEqual([]);
  });

  /** The opener's overlay, drawn as Home Assistant would, on the opener's destination. */
  async function overlayOf(card: Card, at: Home): Promise<Card> {
    (card as unknown as { _openOverlay(): void })._openOverlay();
    const params = requests[requests.length - 1].dialogParams as { todos: unknown };
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos: params.todos };
    inner.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], view: 'month' });
    inner.hass = at.hass;
    document.body.appendChild(inner);
    await settle([inner]);
    deliverWidth(inner, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await loaded(inner);
    return inner;
  }

  /** Milk checked off in the opener's overlay, the overlay closed in the window, another card by. */
  async function closedOverlayCheck() {
    const a = home();
    const opener = await mount(LIST_CARD, a);
    const other = await mount(LIST_CARD, a);
    for (const card of [opener, other]) await onList(card, SHOPPING);
    const inner = await overlayOf(opener, a);
    await press(inner, `[data-key="${CSS.escape(key(SHOPPING, 'm1'))}"] input`);
    inner.remove();
    await settle([inner, opener, other]);
    expect(uids(other, `list:${SHOPPING}`)).toEqual(['e1']);
    expect(a.fake.calls).toEqual([]);
    return { a, opener, other };
  }

  it('ends a closed overlay’s held check-off unsent when its opener moves to another connection', async () => {
    const { a, opener, other } = await closedOverlayCheck();
    const b = home();
    opener.hass = b.hass;
    await settle([opener, other]);
    expect(uids(other, `list:${SHOPPING}`)).toEqual(['m1', 'e1']);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(a.fake.calls).toEqual([]);
    expect(b.fake.calls).toEqual([]);
  });

  it('sends nothing for a closed overlay’s held check-off once its opener lost its lists', async () => {
    const { a, opener } = await closedOverlayCheck();
    opener.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA] });
    await settle([opener]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(a.fake.calls).toEqual([]);
  });

  it('still sends a closed overlay’s held check-off at once when its opener goes', async () => {
    const { a, opener } = await closedOverlayCheck();
    opener.remove();
    await settle([opener]);
    expect(services(a)).toEqual([['update_item', { item: 'm1', status: 'completed' }]]);
  });

  it('sends no more of a Remove Completed Items run once its card moved to another connection', async () => {
    const a = home();
    const first = await mount(LIST_CARD, a);
    await mount(LIST_CARD, a);
    await clearing(first, a);
    const b = home();
    first.hass = b.hass;
    await settle([first]);
    b.fake.push(CHORES, [...CHORE_ITEMS, ...COMPLETED]);
    a.fake.calls[0].resolve();
    await settle([first]);
    await settle([first]);
    expect(services(a)).toEqual([['remove_item', { item: 'c1' }]]);
    expect(b.fake.calls).toEqual([]);
  });

  it('sends no rename once the card is locked, from a title edited before', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await onList(card, CHORES);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-info`);
    const root = await popover(card, at);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Dust the bookshelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    const save = button(root, 'Save')!;
    locked(card, { allow_edit: false });
    await settle([card]);
    save.click();
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
  });

  it('deletes nothing once the card is locked, from a confirmation shown before', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await onList(card, CHORES);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-info`);
    const root = await popover(card, at);
    button(root, 'Delete')!.click();
    await settle([card]);
    const confirm = root.querySelector<HTMLButtonElement>('.ask .btn.danger')!;
    locked(card, { allow_delete: false });
    await settle([card]);
    confirm.click();
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
  });

  it('removes no more completed items once the card is locked mid-run', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await clearing(card, at);
    locked(card, { allow_delete: false });
    await settle([card]);
    at.fake.calls[0].resolve();
    await settle([card]);
    await settle([card]);
    expect(services(at)).toEqual([['remove_item', { item: 'c1' }]]);
  });

  it('still checks off and adds on a locked card', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, todos: { allow_edit: false, allow_delete: false } },
      at,
    );
    await onList(card, SHOPPING);
    await press(card, `[data-key="${CSS.escape(key(SHOPPING, 'm1'))}"] input`);
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    field.value = 'Bread';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(services(at)).toEqual([
      ['add_item', { item: 'Bread' }],
      ['update_item', { item: 'm1', status: 'completed' }],
    ]);
  });
});

describe('the ways in', () => {
  /** Presses a control the keyboard is on, and says whether it still is once the card drew. */
  async function keepsFocus(card: Card, selector: string): Promise<boolean> {
    const control = $(card, selector)!;
    control.focus();
    control.click();
    await settle([card]);
    return card.shadowRoot!.activeElement === $(card, selector);
  }

  it('keeps focus on the switcher’s segment both ways', async () => {
    const card = await mount(LIST_CARD, home());
    expect(await keepsFocus(card, '[data-view="todos"]')).toBe(true);
    expect($(card, '.todo-view-surface')).not.toBeNull();
    expect(await keepsFocus(card, '[data-view="month"]')).toBe(true);
    expect($(card, '.todo-view-surface')).toBeNull();
  });

  it('keeps focus on To-dos beside the collapsed pill', async () => {
    const card = await mount(LIST_CARD, home(), 300);
    expect(await keepsFocus(card, '.view-switcher.split > [data-view="todos"]')).toBe(true);
    expect($(card, '.todo-view-surface')).not.toBeNull();
  });

  it('keeps focus on the minimal switcher’s segments both ways, in the toolbar and the title row', async () => {
    for (const toolbar of [{ show: true, view_switcher: false }, { show: false }]) {
      const card = await mount({ ...LIST_CARD, toolbar }, home());
      expect(await keepsFocus(card, '[data-view="todos"]')).toBe(true);
      expect($(card, '.todo-view-surface')).not.toBeNull();
      expect(await keepsFocus(card, '[data-view="month"]')).toBe(true);
      expect($(card, '.todo-view-surface')).toBeNull();
      card.remove();
    }
  });

  it('keeps focus on the pill when its first press returns to the layout', async () => {
    const card = await mount(LIST_CARD, home(), 300);
    await press(card, '.view-switcher.split > [data-view="todos"]');
    expect(await keepsFocus(card, '.view-switcher-pill')).toBe(true);
    expect($(card, '.todo-view-surface')).toBeNull();
    expect($<HTMLDialogElement>(card, '.layout-menu')!.open).toBe(false);
  });

  it('swipes the split switcher through layouts and To-dos, without opening the menu', async () => {
    const card = await mount(
      {
        ...LIST_CARD,
        view: 'list',
        toolbar: { show: true, view_switcher_layouts: ['list', 'month', 'todos'] },
      },
      home(),
      270,
    );
    const pill = '.view-switcher.split .view-switcher-pill';
    const todos = '.view-switcher.split .todos-entry';
    const swipe = async (selector: string, dx: number) => {
      const target = $(card, selector)!;
      for (const [type, x] of [
        ['pointerdown', 150],
        ['pointerup', 150 + dx],
      ] as const) {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            composed: true,
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            clientX: x,
            clientY: 120,
          }),
        );
      }
      await settle([card]);
      expect($<HTMLDialogElement>(card, '.layout-menu')!.open).toBe(false);
    };
    expect($(card, pill)?.dataset.view).toBe('agenda');
    await swipe(pill, -65);
    expect($(card, pill)?.dataset.view).toBe('month');
    await swipe(pill, -65);
    expect($(card, '.todo-view-surface')).not.toBeNull();
    await swipe(todos, 65);
    expect($(card, '.todo-view-surface')).toBeNull();
    expect($(card, pill)?.dataset.view).toBe('month');

    await swipe(pill, 65);
    await press(card, todos);
    expect($(card, pill)?.dataset.view).toBe('agenda');
    await swipe(todos, 65);
    expect($(card, '.todo-view-surface')).toBeNull();
    expect($(card, pill)?.dataset.view).toBe('month'); // The prior offered entry, not the pill.
  });
});

describe('+ in the To-dos view', () => {
  it('takes the place the toolbar keeps for it where no calendar can be written', async () => {
    // Anna's calendar takes no new events here, so + adds to-dos alone, in the calendar too: it
    // fills the room kept for it there, and opens the to-do form with no switch (spec §10.1).
    const at = home();
    const card = await mount({ ...LIST_CARD, toolbar: { show: true, legend: false } }, at);
    const start = () => $$(card, '.toolbar-start > *').map((each) => each.className);
    // ◧, then +.
    expect(start()).toEqual([
      'toolbar-button todos-button pressed',
      'toolbar-button add-event-button',
    ]);
    const calendarAdd = $(card, '.toolbar-start .add-event-button');
    expect(calendarAdd?.getAttribute('aria-label')).toBe('Add to-do');
    calendarAdd!.click();
    await settle([card]);
    const form = await popover(card, at);
    expect(form.querySelector('.todo-add-switch')).toBeNull();
    expect(form.querySelector('textarea.cell.title')).not.toBeNull();
    // Headed as the item's details: the list's bar beside the title and the notes in one tile, a
    // hairline between them, and no ring.
    const head = form.querySelector('.group.todo-pop-head')!;
    expect([...head.children].map((each) => each.className)).toEqual(['bar', 'stack']);
    expect(children(head.querySelector('.stack'))).toEqual(['DIV cell todo-joined']);
    expect(children(head.querySelector('.todo-joined'))).toEqual([
      'TEXTAREA cell title todo-grow',
      'DIV todo-joined-rule',
      'TEXTAREA cell notes todo-grow',
    ]);
    expect(head.querySelector('.todo-check, .todo-ring')).toBeNull();
    // Then the date and time, the list, its priority and whom it is for, each a tile of its own,
    // as Reminders orders them; the card's profiles are its assignees and Chores keeps notes.
    expect(following(head)).toEqual([
      'cell todo-due open',
      'cell calendar popup field',
      'todo-pick priority',
      'todo-pick assignees',
    ]);
    // Cancel waits for a title, as Add does.
    expect(form.querySelector('.foot')).toBeNull();
    const title = form.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Bins out';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card, ...document.body.querySelectorAll<Card>('*')]);
    form.querySelector<HTMLButtonElement>('.foot .btn.end')!.click();
    await settle([card]);
    await press(card, '[data-view="todos"]');
    expect(start()).toEqual([
      'toolbar-button todos-button pressed',
      'toolbar-button add-event-button',
    ]);
    const add = $(card, '.toolbar-start .add-event-button');
    expect(add?.getAttribute('aria-label')).toBe('Add to-do');
    expect($(card, '.todo-pane-add')).toBeNull();
    add!.click();
    await settle([card]);
    const root = await popover(card, at);
    expect(root.querySelector('textarea.cell.title')).not.toBeNull();
  });

  it('is not drawn without a toolbar, in the To-dos view or the calendar (#1352)', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, toolbar: { show: false }, title: 'Family' }, at);
    const end = () => $$(card, '.todo-title-end > *').map((each) => each.className);
    expect(end()).toEqual(['view-switcher']);
    await press(card, '[data-view="todos"]');
    expect(end()).toEqual(['view-switcher']);
    expect($(card, '.todo-pane-add')).toBeNull();
    // Each list still adds from its own card under All.
    await press(card, '.todo-tile[data-at="all"]');
    expect($$(card, '.todo-board-card .todo-add-row')).toHaveLength(2);
    await press(card, '[data-view="month"]');
    expect(end()).toEqual(['view-switcher']);

    // Nor once no list takes a new to-do.
    const states = { ...at.hass.states };
    for (const id of [CHORES, SHOPPING]) {
      states[id] = {
        ...states[id],
        attributes: { ...states[id].attributes, supported_features: 0 },
      };
    }
    card.hass = { ...at.hass, states } as Types.Hass;
    await settle([card]);
    expect($$(card, '.todo-title-end > *').map((each) => each.className)).toEqual([
      'view-switcher',
    ]);
    await press(card, '[data-view="todos"]');
    expect($$(card, '.todo-title-end > *').map((each) => each.className)).toEqual([
      'view-switcher',
    ]);
  });
});

describe('the To-dos view kept for the full-size card (backlog item 464)', () => {
  /** The card the overlay holds, opened from a card as Home Assistant would draw it. */
  async function fullSize(card: Card, at: Home): Promise<Card> {
    (card as unknown as { _openOverlay(): void })._openOverlay();
    const params = requests[requests.length - 1].dialogParams as {
      config: Record<string, unknown>;
      todos: unknown;
    };
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos: params.todos };
    inner.setConfig(params.config);
    inner.hass = at.hass;
    document.body.appendChild(inner);
    await settle([inner]);
    deliverWidth(inner, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await loaded(inner);
    return inner;
  }

  it('starts Full Size with the opener’s list sort and leaves its saved choice alone', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const selectSort = async (target: Card, label: string) => {
      await press(target, '.todo-sort');
      $$(target, '.todo-sort-menu button')
        .find((button) => text(button) === label)!
        .click();
      await settle([target]);
    };
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await selectSort(card, 'Alphabetical');
    const saved = localStorage.getItem(CHOICES_KEY);
    const inner = await fullSize(card, at);
    expect($(inner, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Alphabetical');
    await selectSort(inner, 'Due date');
    expect($(inner, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Due date');
    expect($(card, '.todo-sort')?.getAttribute('aria-label')).toBe('Sort by: Alphabetical');
    expect(localStorage.getItem(CHOICES_KEY)).toBe(saved);
  });

  it('offers no To-dos on the card, with a switcher, a minimal one or none, and offers it full size', async () => {
    for (const toolbar of [{ show: true }, { show: true, view_switcher: false }, { show: false }]) {
      const at = home();
      // The control: without the option the same card offers To-dos.
      const plain = await mount({ ...LIST_CARD, toolbar }, at);
      expect($(plain, '[data-view="todos"]'), JSON.stringify(toolbar)).not.toBeNull();
      plain.remove();
      const card = await mount({ ...LIST_CARD, toolbar, todos: { view_in: 'full_size' } }, at);
      expect($(card, '[data-view="todos"]'), JSON.stringify(toolbar)).toBeNull();
      // Its to-dos stay on its days and in its sidebar, whose headers route nowhere on the card,
      // and to the view on the full-size card, the sidebar's only routes (backlog item 559).
      expect($(card, '.todo-sb')).not.toBeNull();
      const routes = '.todo-sb-block[data-block-key] .todo-sb-head button.todo-route';
      expect($(card, '.todo-sb-block[data-block-key]')).not.toBeNull();
      expect($(card, routes)).toBeNull();
      const inner = await fullSize(card, at);
      expect($(inner, routes)).not.toBeNull();
      await press(inner, '[data-view="todos"]');
      expect($(inner, '.todo-view-surface')).not.toBeNull();
      inner.remove();
      card.remove();
    }
  });

  it('never starts the card on To-dos, and leaves the full-size card to its own switcher', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, view: 'todos', todos: { view_in: 'full_size' } }, at);
    expect($(card, '.todo-view-surface')).toBeNull();
    expect($(card, '[data-view="todos"]')).toBeNull();
    card.remove();
    // A switcher the `overlay:` block writes without To-dos keeps it out full size too.
    const written = await mount(
      {
        ...LIST_CARD,
        todos: { view_in: 'full_size' },
        overlay: { toolbar: { view_switcher_layouts: ['grid', 'month'] } },
      },
      at,
    );
    const inner = await fullSize(written, at);
    expect($(inner, '[data-view="todos"]')).toBeNull();
    // And with the card's own switcher written without To-dos, the full-size card still offers it.
    const own = await mount(
      {
        ...LIST_CARD,
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
        todos: { view_in: 'full_size' },
      },
      at,
    );
    expect($(own, '[data-view="todos"]')).toBeNull();
    expect($(await fullSize(own, at), '[data-view="todos"]')).not.toBeNull();
  });
});

describe('an overlay drawn without a toolbar', () => {
  it.each([
    ['titled', 'Family'],
    ['untitled', undefined],
  ])('keeps the switcher and Close in its title row, and no +, %s', async (_name, title) => {
    const at = home();
    const card = await mount({ ...LIST_CARD, title, overlay: { toolbar: { show: false } } }, at);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="today"]');
    (card as unknown as { _openOverlay(): void })._openOverlay();
    const params = requests[requests.length - 1].dialogParams as {
      config: Record<string, unknown>;
      todos: unknown;
    };
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos: params.todos };
    inner.setConfig(params.config);
    inner.hass = at.hass;
    inner.addEventListener('show-dialog', (ev) =>
      requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
    );
    document.body.appendChild(inner);
    await settle([inner]);
    deliverWidth(inner, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await loaded(inner);
    expect(selected(inner)).toBe('today');
    expect($(inner, '.toolbar-actions, .toolbar-heading')).toBeNull();
    expect($$(inner, '.todo-title-end > *').map((each) => each.className)).toEqual([
      'view-switcher',
      'toolbar-button close-button',
    ]);
    // Back on the calendar, the overlay's own layout, Grid by default: Close stays last.
    await press(inner, '.todo-title-end [data-view="time_grid"]');
    expect($$(inner, '.todo-title-end > *').map((each) => each.className)).toEqual([
      'view-switcher',
      'toolbar-button close-button',
    ]);
  });
});

describe('the title in the To-dos view', () => {
  it('sits over the pane’s heading, beside the rail or alone, as it sits over the calendar', async () => {
    const card = await mount({ ...LIST_CARD, title: 'Family' }, home());
    const heading = () => $(card, '.toolbar-heading')!;
    expect($(card, '.todo-sidebar')?.style.inlineSize).toBe('320px');
    expect(heading().closest('.todo-calendar')).not.toBeNull();
    expect(heading().classList.contains('no-month')).toBe(false);

    await press(card, '[data-view="todos"]');
    expect($(card, '.todo-rail')).not.toBeNull();
    expect([...heading().classList]).toEqual(['card-toolbar', 'toolbar-heading', 'todos-body']);
    // In the pane, over its heading, so it moves with the pane when the rail goes or comes.
    expect(heading().parentElement?.classList.contains('todo-pane')).toBe(true);
    expect(heading().nextElementSibling?.classList.contains('todo-pane-title')).toBe(true);
    expect($(card, '.header-container .toolbar-heading')).toBeNull();
    expect(text($(card, '.toolbar-heading > .toolbar-identity > .card-header'))).toBe('Family');

    await press(card, '[aria-controls="todo-rail"]');
    expect($(card, '.todo-rail')).toBeNull();
    expect(heading().parentElement?.classList.contains('todo-pane')).toBe(true);

    await press(card, '[data-view="month"]');
    expect(heading().closest('.header-container')).not.toBeNull();
    expect($(card, '.todo-sidebar')).toBeNull();
  });

  it('opens and closes the sidebar and the rail as one, from ◧ in either body', async () => {
    const card = await mount({ ...LIST_CARD, title: 'Family' }, home());
    expect($(card, '.todo-sidebar')).not.toBeNull();
    await press(card, '[aria-controls="todo-sidebar"]');
    expect($(card, '.todo-sidebar')).toBeNull();
    expect(choices()).toEqual([expect.objectContaining({ sidebarOpen: false })]);

    await press(card, '[data-view="todos"]');
    expect($(card, '.todo-rail')).toBeNull();
    expect($(card, '.todo-title-menu')).not.toBeNull();
    await press(card, '[aria-controls="todo-rail"]');
    expect($(card, '.todo-rail')).not.toBeNull();
    expect(choices()).toEqual([expect.objectContaining({ sidebarOpen: true })]);
    expect(choices()[0]).not.toHaveProperty('railOpen');

    await press(card, '[data-view="month"]');
    expect($(card, '.todo-sidebar')).not.toBeNull();
  });

  it('starts the rail as the sidebar starts, and open on a card of lists alone', async () => {
    const closed = await mount(
      { ...LIST_CARD, title: 'Family', todos: { sidebar: 'closed' } },
      home(),
    );
    expect($(closed, '.todo-sidebar')).toBeNull();
    await press(closed, '[data-view="todos"]');
    expect($(closed, '.todo-rail')).toBeNull();
    expect($(closed, '.todo-title-menu')).not.toBeNull();

    // A card of lists alone has no sidebar, and the editor offers no Sidebar setting for it: its
    // rail starts open whatever the YAML says, and its button closes it.
    const bare = await mount(
      {
        entities: [],
        todo_lists: [CHORES, SHOPPING],
        toolbar: { show: true },
        todos: { sidebar: 'closed' },
      },
      home(),
    );
    expect((bare as unknown as { _todoSetup: { kind: string } })._todoSetup.kind).toBe('todo-only');
    expect($(bare, '.todo-view-surface')).not.toBeNull();
    expect($(bare, '.todo-rail')).not.toBeNull();
    await press(bare, '[aria-controls="todo-rail"]');
    expect($(bare, '.todo-rail')).toBeNull();
  });

  it('keeps the title live while the card is edited, every to-do control inert', async () => {
    const card = await mount({ ...LIST_CARD, title: 'Family', view: 'todos' }, home());
    Object.assign(card, { editMode: true });
    await settle([card]);
    expect($(card, '.todo-view-surface')).not.toBeNull();
    // Out of every inert subtree, so Pick From Preview and assistive technology still reach it.
    expect($(card, '.toolbar-heading')!.closest('[inert]')).toBeNull();
    for (const part of ['.todo-pane-title', '.todo-pane-body']) {
      expect($(card, part)!.closest('[inert]'), part).not.toBeNull();
    }
    expect($$(card, '.todo-view-surface input, .todo-view-surface button').length).toBeGreaterThan(
      0,
    );
    for (const control of $$(card, '.todo-view-surface input, .todo-view-surface button')) {
      expect(control.closest('[inert]')).not.toBeNull();
    }
  });

  it('lets a press on the title reach the card, and keeps every other press in the view', async () => {
    const card = await mount({ ...LIST_CARD, title: 'Family' }, home());
    await press(card, '[data-view="todos"]');
    const reached: string[] = [];
    $(card, 'ha-card')!.addEventListener('click', (ev) =>
      reached.push((ev.target as HTMLElement).className),
    );
    $(card, '.toolbar-heading .card-header')!.click();
    $(card, '.todo-pane-heading')!.click();
    expect(reached).toEqual(['card-header']);
  });

  it('is not drawn without a title, where the heading row would hold nothing', async () => {
    const card = await mount(LIST_CARD, home(), 300);
    await press(card, '[data-view="todos"]');
    expect($(card, '.toolbar-heading')).toBeNull();
  });
});

describe('the to-do popover', () => {
  /** A card on Chores, with Dust the shelves' details open. */
  async function details() {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-info`);
    expect(requests).toHaveLength(1);
    return { at, card, root: await popover(card, at) };
  }

  it('orders it as Reminders does: title and notes in one tile, then the due, list, priority and whom', async () => {
    const { root } = await details();
    // The list's bar beside one tile: the ring and the title on its first line, a hairline, the
    // notes.
    const head = root.querySelector('.group.todo-pop-head')!;
    expect([...head.children].map((each) => each.className)).toEqual(['bar', 'stack']);
    expect(children(head.querySelector('.stack'))).toEqual(['DIV cell todo-joined']);
    expect(children(head.querySelector('.todo-joined'))).toEqual([
      'DIV todo-joined-head',
      'DIV todo-joined-rule',
      'TEXTAREA cell notes todo-grow',
    ]);
    expect(children(head.querySelector('.todo-joined-head'))).toEqual([
      'LABEL todo-check',
      'TEXTAREA cell title todo-grow',
    ]);
    // Completed is the ring, named so.
    const ring = head.querySelector('.todo-joined-head input[type="checkbox"].todo-ring')!;
    expect(ring.getAttribute('aria-label')).toBe('Completed');
    // Then the due, the list, its priority and whom it is for, each a tile of its own. The list is
    // a picker, as an event's calendar is, since this to-do can move (spec §12.1).
    expect(following(head).slice(0, 4)).toEqual([
      'cell todo-due-summary field',
      'cell calendar popup field',
      'todo-pick priority',
      'todo-pick assignees',
    ]);
    expect(root.querySelector('.todo-done-row')).toBeNull();
  });

  it('leads a due’s row in Details with its day and time, and No date with its label', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [
      pushed('t1', 'Bins out', { due: '2026-11-18T09:00:00Z' }),
      pushed('t2', 'Sweep the attic'),
    ]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const row = async (uid: string) => {
      await press(card, `[data-key="${CSS.escape(key(CHORES, uid))}"] .todo-info`);
      return (await popover(card, at)).querySelector('.todo-due-summary')!;
    };
    const late = await row('t1');
    expect(late.classList.contains('time')).toBe(true);
    expect(late.querySelector('.field-label > .when.todo-overdue')?.textContent).toBe(
      'Wed, Nov 18, 9:00',
    );
    expect(late.querySelector('.key')).toBeNull();
    expect(late.getAttribute('aria-label')).toBe('Due date, Wed, Nov 18, 9:00');

    const none = await row('t2');
    expect(none.classList.contains('time')).toBe(false);
    expect(none.querySelector('.key')?.textContent).toBe('Due date');
    expect(none.querySelector('.field-value')?.textContent).toBe('No date');
    expect(none.querySelector('.when')).toBeNull();
    // Either row's chevron is mirrored right to left, by the popover's one rule for both.
    const mirrored = ':is(.cell.time, .todo-due-summary) > .field-end';
    const root = none.getRootNode() as ShadowRoot;
    expect(
      root.adoptedStyleSheets
        .flatMap((sheet) => Array.from(sheet.cssRules, ({ cssText }) => cssText))
        .filter((rule) => rule.includes(`${mirrored}:dir(rtl)`)),
    ).toHaveLength(1);
    for (const row of [late, none]) expect(row.querySelector('svg.field-end')).not.toBeNull();

    // Its label is that size open too, its fold under it, until the date is switched on.
    const undated = '.todo-due.open > label.row:first-child:has(> .switch:not(:checked)) > .key';
    (none as HTMLButtonElement).click();
    await settle([card]);
    expect(root.querySelector('.todo-due.open > .done')).not.toBeNull();
    expect(root.querySelector(undated)?.textContent).toBe('Due date');
    const toggle = root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!;
    await flip(card, toggle, true);
    expect(root.querySelector(undated)).toBeNull();
  });

  it('keeps Today in Details when the due time has passed', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [pushed('t1', 'Bins out', { due: '2026-11-20T09:00:00Z' })]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 't1'))}"] .todo-info`);
    const root = await popover(card, at);
    const due = root.querySelector('.todo-due-summary')!;
    // Drawn as an event's time is; that it has passed is said in the row's name.
    expect(due.querySelector('.when')!.textContent).toBe('Today, 9:00');
    expect(due.getAttribute('aria-label')).toBe('Due date, Today · 9:00 has passed');
    expect(due.querySelector('.todo-overdue')).toBeNull();
  });

  it('folds a due in Details from its foot, keeping the change for Save, and undated too', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [pushed('t1', 'Bins out', { due: '2026-11-21T09:00:00Z' })]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 't1'))}"] .todo-info`);
    const root = await popover(card, at);
    const row = () => root.querySelector<HTMLButtonElement>('button.todo-due-summary')!;
    const fold = () => root.querySelector<HTMLButtonElement>('.todo-due.open > button.done');
    row().click();
    await settle([card]);
    fold()!.click();
    await settle([card]);
    expect(root.activeElement).toBe(row());
    expect(button(root, 'Save')).toBeUndefined();

    row().click();
    await settle([card]);
    await typeIn(card, root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!, '');
    expect(fold()).toBeNull();
    await typeIn(
      card,
      root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!,
      '15:30',
    );
    fold()!.click();
    await settle([card]);
    expect(row().querySelector('.when')!.textContent).toBe('Tomorrow, 15:30');
    expect(button(root, 'Save')).toBeDefined();

    row().click();
    await settle([card]);
    await flip(
      card,
      root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!,
      false,
    );
    expect(fold()!.textContent!.trim()).toBe('No date');
    fold()!.click();
    await settle([card]);
    expect(row().querySelector('.field-value')!.textContent).toBe('No date');
    button(root, 'Save')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 't1', due_date: null },
    ]);
  });

  it('says a passed time in a read-only due’s name alone', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, todos: { allow_edit: false } }, at);
    at.fake.push(CHORES, [pushed('t1', 'Bins out', { due: '2026-11-20T09:00:00Z' })]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 't1'))}"] .todo-info`);
    const due = (await popover(card, at)).querySelector('.todo-due-summary')!;
    expect(due.localName).toBe('div');
    expect(due.querySelector('.visually-hidden')!.textContent).toBe(
      'Due date, Today · 9:00 has passed',
    );
    expect(due.querySelector('.when')!.getAttribute('aria-hidden')).toBe('true');
    expect(due.querySelector('.when')!.textContent).toBe('Today, 9:00');
  });

  it('leaves the Return that commits an input method candidate alone, as Safari sends it with keyCode 229', async () => {
    const { at, card, root } = await details();
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Dust the bookshelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);

    title.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true }),
    );
    await settle([card]);
    expect(at.fake.calls).toEqual([]);

    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'd1', rename: 'Dust the bookshelves' },
    ]);
  });

  it('keeps a title to one line of words that wraps, a pasted line break read as a space', async () => {
    const { at, card, root } = await details();
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    expect(title.getAttribute('rows')).toBe('1');
    title.value = 'Dust the\nbookshelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    expect(title.value).toBe('Dust the bookshelves');
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'd1', rename: 'Dust the bookshelves' },
    ]);
  });

  it('checks the to-do off from the ring beside its title, its whole check cell the target', async () => {
    const { at, card, root } = await details();
    const done = root.querySelector<HTMLLabelElement>('.todo-joined-head > label.todo-check')!;
    const box = done.querySelector<HTMLInputElement>('input[type="checkbox"].todo-ring')!;
    // Backlog item 513: its ring is the one the row it was opened from draws, which holds 3:1 on
    // the popover's cell as on the card (`todo-colors.test.ts`).
    const row = card.shadowRoot!.querySelector<HTMLElement>(
      `.todo-row[data-key="${CSS.escape(key(CHORES, 'd1'))}"]`,
    )!;
    const onCard = row.style.getPropertyValue('--calendar-card-todo-ring');
    expect(onCard).toBe(ringColor(onCard));
    expect(onCard).toMatch(/^color-mix\(/);
    expect(box.style.getPropertyValue('--calendar-card-todo-ring')).toBe(onCard);
    expect([box.getAttribute('aria-label'), box.checked]).toEqual(['Completed', false]);
    expect(box.closest('label')).toBe(done);
    // Open, it has no completion time, under its title or on its ring.
    expect(root.querySelector('.todo-done-line')).toBeNull();
    expect(done.hasAttribute('title')).toBe(false);
    done.click();
    await settle([card]);
    expect(box.checked).toBe(true);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'd1', status: 'completed' },
    ]);
  });

  it('grows a field to its text where the browser cannot, and leaves one not laid out alone', () => {
    const box = document.createElement('textarea');
    let sizes = false;
    vi.stubGlobal('CSS', { supports: () => sizes });
    Object.defineProperty(box, 'scrollHeight', { configurable: true, value: 84 });
    grow(box);
    expect(box.style.height).toBe('84px');
    Object.defineProperty(box, 'scrollHeight', { configurable: true, value: 0 });
    grow(box);
    expect(box.style.height).toBe('');
    // Where the browser sizes it (`field-sizing: content`), nothing is written.
    sizes = true;
    Object.defineProperty(box, 'scrollHeight', { configurable: true, value: 84 });
    grow(box);
    expect(box.style.height).toBe('');
    vi.unstubAllGlobals();
    box.value = 'Bins\r\nout';
    expect([oneLine(box), box.value]).toEqual(['Bins out', 'Bins out']);
  });

  it('says when a completed to-do was completed, in a line under its title and in the ring’s name', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [
      ...CHORE_ITEMS.filter((item) => item.uid !== 'c1'),
      pushed('c1', 'Clean the windows', {
        status: 'completed',
        completed: '2026-11-19T08:04:00Z',
      }),
    ]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="completed"]');
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'c1'))}"] .todo-info`);
    const root = await popover(card, at);
    const done = root.querySelector('.todo-joined-head > label.todo-check')!;
    expect(done.querySelector('input')!.getAttribute('aria-label')).toBe(
      'Completed yesterday, 8:04',
    );
    // Under the title and notes, where a touch screen reads it too; the ring's name already says it
    // to a screen reader, and pointing at the ring shows nothing more.
    const line = root.querySelector('.todo-pop-head + .todo-done-line')!;
    expect([line.textContent!.trim(), line.getAttribute('aria-hidden')]).toEqual([
      'Completed yesterday, 8:04',
      'true',
    ]);
    expect(done.hasAttribute('title')).toBe(false);
    expect(done.querySelector<HTMLInputElement>('input')!.checked).toBe(true);
    expect(root.querySelector('.todo-status-line')).toBeNull();
  });

  it('names the reopening checkbox plainly, and draws the line under its title laid out', async () => {
    // An Arabic 12-hour reading after Arabic words is drawn in an isolate where it is drawn; the
    // checkbox's name is announced, so it holds the words without the isolate.
    const at = home();
    const card = await mount({ ...LIST_CARD, language: 'ar', time_24h: false }, at);
    at.fake.push(CHORES, [
      ...CHORE_ITEMS.filter((item) => item.uid !== 'c1'),
      pushed('c1', 'Clean the windows', {
        status: 'completed',
        completed: '2026-11-19T08:04:00Z',
      }),
    ]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="completed"]');
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'c1'))}"] .todo-info`);
    const root = await popover(card, at);
    const done = root.querySelector('.todo-joined-head > label.todo-check')!;
    const name = done.querySelector('input')!.getAttribute('aria-label')!;
    expect(name).toMatch(/8:04 ص/);
    expect(name).not.toMatch(/[\u2066-\u2069\u200e\u200f]/);
    // The line under the title is drawn, so it lays the reading out as one unit.
    const line = root.querySelector('.todo-done-line')!.textContent!;
    expect(line).toMatch(/\u2068[^\u2069]*8:04[^\u2069]*\u2069/);
  });

  it('writes a to-do’s time as the layout on screen writes an event’s, on every surface (backlog item 594)', async () => {
    const t1 = CSS.escape(key(CHORES, 't1'));
    /** Bins in, due tomorrow at 8:05, as the sidebar, a Month day, the To-dos view and its details say it. */
    const said = async (config: Record<string, unknown>) => {
      const at = home();
      const card = await mount({ ...LIST_CARD, todos: { sidebar: 'open' }, ...config }, at);
      at.fake.push(CHORES, [
        ...CHORE_ITEMS,
        pushed('t1', 'Bins in', { due: '2026-11-21T08:05:00Z' }),
      ]);
      await settle([card]);
      const line = $(card, `.month-line[data-key="${t1}"]`);
      const words: unknown[] = [
        $$(card, '.todo-sb .todo-sb-due')
          .map((due) => text(due))
          .filter((due) => due?.startsWith('Tomorrow,')),
        text(line?.querySelector('.month-line-time') ?? null),
        line?.getAttribute('aria-label'),
      ];
      await press(card, '[data-view="todos"]');
      await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
      words.push(text($(card, `.todo-view [data-key="${t1}"]`)));
      await press(card, `.todo-view [data-key="${t1}"] .todo-info`);
      const root = await popover(card, at);
      words.push(root.querySelector('[aria-label^="Due date, "]')?.getAttribute('aria-label'));
      card.remove();
      return words;
    };
    // A reading drawn alone is isolated, as an event row's is, so it reads whole on a
    // right-to-left dashboard; one after a word joins that word's run, as a number does.
    const as = (time: string, alone = time) => [
      [`Tomorrow, ${time}`],
      alone,
      // Nobody has it, and the card offers Assigned To, so it says so (DESIGN §3).
      `To-do, Bins in, not assigned, ${time}, Chores`,
      `Bins in Tomorrow, ${time} Tomorrow, ${time}`,
      `Due date, Tomorrow, ${time}`,
    ];
    // The card's events write "8:05" by default, and so does every to-do surface.
    expect(await said({})).toEqual(as('8:05'));
    expect(await said({ time_two_digit_hours: true })).toEqual(as('08:05'));
    // The layout on screen's own value, which its events follow, whatever another layout says.
    expect(await said({ month: { time_two_digit_hours: true } })).toEqual(as('08:05'));
    expect(await said({ list: { time_two_digit_hours: true } })).toEqual(as('8:05'));
    expect(await said({ time_24h: false })).toEqual(as('8:05 AM', '\u20688:05 AM\u2069'));
  });

  it('sends only the rename when the title alone changed', async () => {
    const { at, card, root } = await details();
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    expect(title.value).toBe('Dust the shelves');
    expect(button(root, 'Save')).toBeUndefined();
    title.value = 'Dust the bookshelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    button(root, 'Save')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({
        service: 'update_item',
        service_data: { item: 'd1', rename: 'Dust the bookshelves' },
      }),
    ]);
  });

  /** Turns a switch in the due editor on or off, as a press does. */
  async function flip(card: Card, box: HTMLInputElement, on: boolean): Promise<void> {
    box.checked = on;
    box.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    await settle([card]);
  }

  /** Types into a time field as Safari reports it: `input` alone, no `change`. */
  async function typeIn(card: Card, field: HTMLInputElement, value: string): Promise<void> {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
  }

  it('starts a time added to a dated to-do at the next hour, and takes one typed as it is', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-info`);
    const root = await popover(card, at);
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await settle([card]);
    expect(button(root, 'Save')).toBeUndefined();
    const switches = root.querySelectorAll<HTMLInputElement>('.todo-due input[role="switch"]');
    await flip(card, switches[1], true);
    const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
    // Due today at 10:00, so the next full hour, shown at once and ready to save.
    expect([time.value, time.className]).toEqual(['11:00', 'clock-field']);
    expect(button(root, 'Save')).toBeDefined();
    // Cleared, it is blank and drawn so: Safari shows a blank time as "12:30 PM", in a set one's ink.
    await typeIn(card, time, '');
    expect(time.className).toBe('clock-field todo-blank');
    // Left blank, it stays blank, never read as midnight and no minute.
    time.dispatchEvent(new Event('blur'));
    await settle([card]);
    expect([time.value, time.className]).toEqual(['', 'clock-field todo-blank']);
    expect(root.querySelector<HTMLButtonElement>('.todo-due .date-field')!.value).toBe(
      '2026-11-20',
    );
    // Safari sends `change` only once the field is left, which a press outside does as it closes.
    await typeIn(card, time, '18:30');
    expect(time.className).toBe('clock-field');
    // Turned off and on again, the time typed comes back rather than the next hour.
    await flip(card, switches[1], false);
    await flip(card, switches[1], true);
    expect(root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!.value).toBe(
      '18:30',
    );
    button(root, 'Save')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'b1', due_datetime: '2026-11-20T18:30:00+00:00' },
    ]);
  });

  it('saves no due while Time is switched on and empty, and says it is required', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-info`);
    const root = await popover(card, at);
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await settle([card]);
    const required = () => {
      const line = root.querySelector('.todo-due .todo-required');
      return line ? `${text(line)}${line.classList.contains('todo-error') ? ' (error)' : ''}` : '';
    };
    await pickEventDate(
      root.querySelector<HTMLButtonElement>('.todo-due .date-field')!,
      '2026-11-24',
    );
    await settle([card]);
    expect(required()).toBe('');
    // The time emptied with Time on: the same, where it would have saved the date alone.
    await flip(
      card,
      root.querySelectorAll<HTMLInputElement>('.todo-due input[role="switch"]')[1],
      true,
    );
    await typeIn(card, root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!, '');
    button(root, 'Save')!.click();
    await settle([card]);
    expect([at.fake.calls.length, required()]).toEqual([0, 'Required (error)']);
    // Turned off, the date alone saves.
    await flip(
      card,
      root.querySelectorAll<HTMLInputElement>('.todo-due input[role="switch"]')[1],
      false,
    );
    button(root, 'Save')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'b1', due_date: '2026-11-24' },
    ]);
  });

  it('starts Time at the next full hour on the due day, otherwise at the current hour', () => {
    const at = (iso: string) => Date.parse(`${iso}Z`);
    expect(
      [
        ['2026-11-20', '2026-11-20T14:37'],
        ['2026-11-20', '2026-11-20T14:00'],
        // Due today late in the evening: the day stays, at the current hour.
        ['2026-11-20', '2026-11-20T23:30'],
        // Due tomorrow, late in the evening: the next full hour is on its day.
        ['2026-11-21', '2026-11-20T23:30'],
        ['2026-11-25', '2026-11-20T14:37'],
        ['2026-11-18', '2026-11-20T14:37'],
        ['', '2026-11-20T14:37'],
      ].map(([date, now]) => startTime(date, at(now))),
    ).toEqual(['15:00', '15:00', '23:00', '00:00', '14:00', '14:00', '']);
  });

  it('keeps the typed time when picking a different date in Details', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-info`);
    const root = await popover(card, at);
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await settle([card]);
    await flip(
      card,
      root.querySelectorAll<HTMLInputElement>('.todo-due input[role="switch"]')[1],
      true,
    );
    const date = root.querySelector<HTMLButtonElement>('.todo-due .date-field')!;
    const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
    for (const typed of ['09:03', '09:30']) {
      time.value = typed;
      time.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      time.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      await settle([card]);
      expect(time.value).toBe(typed);
    }
    const picker = await openEventDatePicker(date);
    picker
      .shadowRoot!.querySelector('dialog')!
      .dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle([card]);
    expect([picker.isConnected, root.activeElement, time.value, at.fake.calls.length]).toEqual([
      false,
      date,
      '09:30',
      0,
    ]);
    await pickEventDate(date, '2026-11-21');
    await settle([card]);
    button(root, 'Save')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'b1', due_datetime: '2026-11-21T09:30:00+00:00' },
    ]);
  });

  it('saves once however fast Enter is pressed', async () => {
    const { at, card, root } = await details();
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Dust the bookshelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    for (let press = 0; press < 2; press += 1) {
      title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }
    await settle([card]);
    expect(at.fake.calls).toHaveLength(1);
    expect(root.querySelector('.error')).toBeNull();
  });

  it('hands focus on as Due Date, Delete and its Cancel are swapped for what replaces them (backlog item 643)', async () => {
    const { card, root } = await details();
    const press = async (target: HTMLElement) => {
      target.focus();
      target.click();
      await settle([card]);
    };
    await press(button(root, 'Delete')!);
    // Cancel, drawn last as in the event's questions (backlog item 757), keeps the focus.
    const answers = root.querySelectorAll('.ask .btn');
    expect(root.activeElement).toBe(answers[answers.length - 1]);
    expect(text(root.activeElement as HTMLElement)).toBe('Cancel');
    await press(root.activeElement as HTMLElement);
    expect(root.activeElement).toBe(button(root, 'Delete'));
    await press(root.querySelector<HTMLButtonElement>('.todo-due-summary')!);
    expect(root.activeElement).toBe(root.querySelector('.todo-due.open input'));
  });

  it('hands focus from the delete ask to where the details start, as another device deletes the item', async () => {
    const { at, card, root } = await details();
    button(root, 'Delete')!.focus();
    button(root, 'Delete')!.click();
    await settle([card]);
    expect(text(root.activeElement as HTMLElement)).toBe('Cancel');
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'd1'),
    );
    await settle([card]);
    expect(root.querySelector('.ask')).toBeNull();
    expect(root.activeElement).toBe(root.querySelector('#popover-title'));
  });

  it('leaves focus that left the delete ask where it is, as the item goes', async () => {
    const { at, card, root } = await details();
    button(root, 'Delete')!.click();
    await settle([card]);
    const exit = root.querySelector<HTMLElement>('.details-exit')!;
    expect(exit).not.toBeNull();
    exit.focus();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'd1'),
    );
    await settle([card]);
    expect(root.querySelector('.ask')).toBeNull();
    expect(root.activeElement).toBe(exit);
  });

  it('asks before deleting, then removes the one item', async () => {
    const { at, card, root } = await details();
    button(root, 'Delete')!.click();
    await settle([card]);
    expect(root.querySelector('.ask')).not.toBeNull();
    expect(at.fake.calls).toEqual([]);
    root.querySelector<HTMLButtonElement>('.ask .btn.danger')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({ service: 'remove_item', service_data: { item: 'd1' } }),
    ]);
  });

  it('puts the Due date and Time switches on full-width rows, label first and switch last', () => {
    const rows = declarations(todoStyles(css).cssText)
      .filter((d) => d.at.length === 0 && d.selectors.some((x) => x.startsWith('.todo-due.open >')))
      .map((d) => [d.selectors.join(), d.property, d.value]);
    expect(rows).toEqual([
      // Its icon first, as every field row's (backlog item 827).
      ['.todo-due.open > .row', 'grid-template-columns', '20px minmax(0, 1fr) auto'],
      // Undated, its label is a closed row's 15px, with a fold under it in the details or without.
      [
        '.todo-due.open > label.row:first-child:has(> .switch:not(:checked)) > .key',
        'font-size',
        '15px',
      ],
      ['.todo-due.open > .row > .key:empty', 'display', 'none'],
      ['.todo-due.open > .row > .fields', 'grid-column', '2 / -1'],
      // Under the fields, which end where an event's do (backlog item 934).
      ['.todo-due.open > .todo-required', 'text-align', 'end'],
      // Its fold as far under Time as an event's is under Repeat.
      ['.todo-due.open > label.row + .done', 'margin-block-start', '2px'],
    ]);
  });

  it('sends nothing early when it closes on a held check-off; the window ends as usual', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-info`);
    const element = await shown(card, at);
    element
      .shadowRoot!.querySelector<HTMLInputElement>('.todo-joined-head input.todo-ring')!
      .click();
    await settle([element, card]);
    element.remove();
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'd1', status: 'completed' },
    ]);
  });

  it('says in the popover when its check-off is refused, and in the card once it closed', async () => {
    const { at, card, root } = await details();
    root.querySelector<HTMLInputElement>('.todo-joined-head input.todo-ring')!.click();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    at.fake.calls[0].reject({ code: 'service_validation_error', message: 'No such item' });
    await settle([card]);
    expect(text(root.querySelector('[role="alert"]'))).toBe('Not saved: No such item');

    (root.host as HTMLElement).remove();
    await settle([card]);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'v1'))}"] .todo-info`);
    const again = await popover(card, at);
    again.querySelector<HTMLInputElement>('.todo-joined-head input.todo-ring')!.click();
    await settle([card]);
    (again.host as HTMLElement).remove();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    at.fake.calls[1].reject({ code: 'service_validation_error', message: 'No such item' });
    await settle([card]);
    expect(text($(card, '.todo-status'))).toBe('Vacuum: Not saved: No such item');
  });

  /** Renames Dust the shelves in its open details, and saves. */
  async function rename(card: Card, root: ShadowRoot): Promise<void> {
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Dust the bookshelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    button(root, 'Save')!.click();
    await settle([card]);
  }

  it('says in the card what a save or a delete came to once it closed (backlog item 584)', async () => {
    // Closed on Home Assistant's result, a save no snapshot confirms says so in the card.
    let { at, card, root } = await details();
    await rename(card, root);
    at.fake.calls[0].resolve(null);
    await settle([card]);
    expect(text($(card, '.todo-status'))).not.toContain('Dust the shelves');
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(root.querySelector('dialog')?.open).toBe(false);
    expect(text($(card, '.todo-status'))).toBe('Dust the shelves: Not confirmed yet');

    // Closed by the viewer while it was sent, a refusal says so in the card.
    document.body.replaceChildren();
    requests = [];
    ({ at, card, root } = await details());
    await rename(card, root);
    (root.host as HTMLElement).remove();
    await settle([card]);
    at.fake.calls[0].reject({ code: 'service_validation_error', message: 'Locked' });
    await settle([card]);
    expect(text($(card, '.todo-status'))).toBe('Dust the shelves: Not saved: Locked');

    // A delete no snapshot confirms says so too.
    document.body.replaceChildren();
    requests = [];
    ({ at, card, root } = await details());
    button(root, 'Delete')!.click();
    await settle([card]);
    root.querySelector<HTMLButtonElement>('.ask .btn.danger')!.click();
    await settle([card]);
    at.fake.calls[0].resolve(null);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(root.querySelector('dialog')?.open).toBe(false);
    expect(text($(card, '.todo-status'))).toBe('Dust the shelves: Not confirmed yet');

    // Control: a save a snapshot confirms says nothing.
    document.body.replaceChildren();
    requests = [];
    ({ at, card, root } = await details());
    await rename(card, root);
    at.fake.calls[0].resolve(null);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        item.uid === 'd1' ? { ...item, summary: 'Dust the bookshelves' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(text($(card, '.todo-status'))).not.toContain('Dust the');
  });

  it.each(['Save', 'Delete'])(
    'says a synchronous refusal for %s only in Details',
    async (action) => {
      const { at, card, root } = await details();
      // A check-off held on the item: Save finds it busy.
      root.querySelector<HTMLInputElement>('.todo-joined-head input.todo-ring')!.click();
      await settle([card]);
      const previousStatus = text($(card, '.todo-status'));
      if (action === 'Save') {
        await rename(card, root);
      } else {
        button(root, 'Delete')!.click();
        await settle([card]);
        root.querySelector<HTMLButtonElement>('.ask .btn.danger')!.click();
      }
      await settle([card]);
      expect(text(root.querySelector('[role="alert"]'))).toBe(
        "Not saved: Another change to it isn't finished yet.",
      );
      expect(text($(card, '.todo-status'))).toBe(previousStatus);
      expect(at.fake.calls).toEqual([]);
    },
  );

  it('says the item is gone when a snapshot drops it, and offers no save', async () => {
    const { at, card, root } = await details();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'd1'),
    );
    await settle([card]);
    await settle([card]);
    expect(root.querySelector('.error[role="alert"]')).not.toBeNull();
    expect(button(root, 'Save')).toBeUndefined();
    expect(button(root, 'Delete')).toBeUndefined();
  });

  /** The add form from Chores' + on the board, a title typed into it. */
  async function addForm(at: Home, typed: string, lists = LIST_CARD.todo_lists) {
    const card = await mount({ ...LIST_CARD, todo_lists: lists }, at);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    await boardAddForm(card, CHORES);
    const root = await popover(card, at);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = typed;
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    const enter = () =>
      title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return { card, root, title, enter };
  }

  it('sends an add once however fast Enter is pressed, and not again once it is uncertain', async () => {
    const at = home();
    const { card, root, title, enter } = await addForm(at, 'Bins in');
    enter();
    enter();
    await settle([card]);
    expect(at.fake.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    await settle([card]);
    expect(text(root.querySelector('.foot'))).toContain('Not confirmed yet');
    expect(title.disabled).toBe(true);
    enter();
    await settle([card]);
    expect(at.fake.calls).toHaveLength(1);
  });

  it('sends nothing on the Return that commits an input method candidate in the add form’s title', async () => {
    const at = home();
    const { card, title, enter } = await addForm(at, 'Bins in');
    title.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true }),
    );
    await settle([card]);
    expect(at.fake.calls).toEqual([]);

    enter();
    await settle([card]);
    expect(at.fake.calls).toHaveLength(1);
  });

  it('says in the card when an add it closed on goes unconfirmed (backlog item 584)', async () => {
    const at = home();
    const { card, root, enter } = await addForm(at, 'Bins in');
    enter();
    await settle([card]);
    at.fake.calls[0].resolve(null);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(root.querySelector('dialog')?.open).toBe(false);
    expect(text($(card, '.todo-status'))).toBe('Bins in: Not confirmed yet');
  });

  it('says nothing more in the card when an add it showed as not confirmed lands later (backlog item 584)', async () => {
    const landed = [...CHORE_ITEMS, pushed('n1', 'Bins in')];
    // Closed after it said so in place, and left open: the push that shows the add says nothing.
    for (const close of [true, false]) {
      document.body.replaceChildren();
      requests = [];
      const at = home();
      const { card, root, enter } = await addForm(at, 'Bins in');
      enter();
      await settle([card]);
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
      await settle([card]);
      expect(text(root.querySelector('.foot')), `close ${close}`).toContain('Not confirmed yet');
      if (close) (root.host as HTMLElement).remove();
      await settle([card]);
      at.fake.push(CHORES, landed);
      await settle([card]);
      expect(text($(card, '.todo-status')) ?? '', `close ${close}`).not.toContain('Bins in');
    }
  });

  it.each([false, true])(
    'keeps its list while that list cannot take a to-do, and adds there once it can (picked: %s)',
    async (picked) => {
      const WORK = 'todo.work';
      const at = home({
        [WORK]: { state: '0', attributes: { supported_features: 15, friendly_name: 'Work' } },
      });
      const { card, root, enter } = await addForm(at, 'Bins in', [CHORES, SHOPPING, WORK]);
      const list = () => choiceAt(root, '.cell.calendar')!;
      const held = () => list().options.find((option) => option.dataset.key === list().value)!;
      const expected = picked ? SHOPPING : CHORES;
      const name = picked ? 'Shopping' : 'Chores';
      if (picked) {
        choose(root, '.cell.calendar', expected);
        await settle([card]);
      }
      const withList = (state: string) => ({
        ...at.hass,
        states: { ...at.hass.states, [expected]: { ...at.hass.states[expected], state } },
      });
      card.hass = withList('unavailable') as Types.Hass;
      await settle([card]);
      enter();
      await settle([card]);
      expect(at.fake.calls).toEqual([]);
      expect(list().value).toBe(expected);
      expect(held().dataset.label).toBe(`${name} · Unavailable`);
      expect(held().getAttribute('aria-disabled')).toBe('true');
      expect(button(root, 'Add')!.disabled).toBe(true);

      card.hass = withList('4') as Types.Hass;
      await settle([card]);
      expect(list().value).toBe(expected);
      expect(held().dataset.label).toBe(name);
      enter();
      await settle([card]);
      expect(at.fake.calls.map((call) => call.message)).toEqual([
        expect.objectContaining({
          service: 'add_item',
          target: { entity_id: expected },
          service_data: { item: 'Bins in' },
        }),
      ]);
    },
  );

  it('does not retarget an add when a list earlier in the picker becomes available', async () => {
    const ALPHA = 'todo.alpha';
    const at = home({
      [ALPHA]: {
        state: 'unavailable',
        attributes: { supported_features: 15, friendly_name: 'Alpha' },
      },
    });
    const { card, root, enter } = await addForm(at, 'Bins in', [ALPHA, CHORES, SHOPPING]);
    for (const target of [SHOPPING, CHORES]) {
      choose(root, '.cell.calendar', target);
      await settle([card]);
    }
    card.hass = {
      ...at.hass,
      states: { ...at.hass.states, [ALPHA]: { ...at.hass.states[ALPHA], state: '0' } },
    } as Types.Hass;
    await settle([card]);
    at.fake.push(ALPHA, []);
    await settle([card]);
    const list = choiceAt(root, '.cell.calendar')!;
    expect(list.keys).toEqual([ALPHA, CHORES, SHOPPING]);
    expect(list.value).toBe(CHORES);
    expect(text(list.trigger.querySelector('.field-value'))).toBe('Chores');
    enter();
    await settle([card]);
    expect(at.fake.calls[0]?.message.target).toEqual({ entity_id: CHORES });
  });

  it('keeps the list picker, and focus on it, when the one list left is chosen', async () => {
    const at = home();
    const { card, root } = await addForm(at, 'Bins in');
    card.hass = {
      ...at.hass,
      states: { ...at.hass.states, [CHORES]: { ...at.hass.states[CHORES], state: 'unavailable' } },
    } as Types.Hass;
    await settle([card]);
    const trigger = choiceAt(root, '.cell.calendar')!.trigger;
    trigger.focus();
    // From the keyboard: the menu opens on the list held, and Enter on Shopping picks it.
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    choiceAt(root, '.cell.calendar')!
      .options.find((o) => o.dataset.key === SHOPPING)!
      .click();
    await settle([card]);
    expect(choiceAt(root, '.cell.calendar')!.trigger).toBe(trigger);
    expect(root.activeElement).toBe(trigger);
    expect(text(trigger.querySelector('.field-value'))).toBe('Shopping');
    expect(button(root, 'Add')!.disabled).toBe(false);
  });

  it('adds the date picked and time typed without leaving the time field', async () => {
    const at = home();
    const { card, root, enter } = await addForm(at, 'Bins in');
    await flip(card, root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!, true);
    await pickEventDate(
      root.querySelector<HTMLButtonElement>('.todo-due .date-field')!,
      '2026-11-24',
    );
    await settle([card]);
    const switches = root.querySelectorAll<HTMLInputElement>('.todo-due input[role="switch"]');
    await flip(card, switches[1], true);
    await typeIn(
      card,
      root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!,
      '07:45',
    );
    enter();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'Bins in', due_datetime: '2026-11-24T07:45:00+00:00' },
    ]);
  });

  /**
   * Home Assistant with a list given other features, its state replaced rather than edited: the
   * attributes are the file's own `LISTS`, which every test shares.
   *
   * @param listId - The list
   * @param features - Its `supported_features`
   * @returns Home Assistant
   */
  function withFeatures(listId: string, features: number): Home {
    const at = home();
    const state = at.hass.states[listId];
    at.hass.states[listId] = {
      ...state,
      attributes: { ...state.attributes, supported_features: features },
    };
    return at;
  }

  /** Chores taking a due only with a time (mask 103), so it has no Time switch. */
  const timedChores = () => withFeatures(CHORES, 103);

  it('starts the time a list requires as its date turns on, at the next full hour today', async () => {
    const at = timedChores();
    const { card, root, enter } = await addForm(at, 'Bins in');
    expect(root.querySelector('.todo-due input[type="time"]')).toBeNull();
    await flip(card, root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!, true);
    const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
    expect([time.getAttribute('aria-required'), time.value]).toEqual(['true', '11:00']);
    expect(root.querySelector('.todo-required')).toBeNull();
    enter();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'Bins in', due_datetime: '2026-11-20T11:00:00+00:00' },
    ]);
  });

  it('starts the time a list requires as the add form switches to it', async () => {
    const at = withFeatures(SHOPPING, 103);
    const { card, root, enter } = await addForm(at, 'Bins in');
    await flip(card, root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!, true);
    expect(root.querySelector('.todo-due input[type="time"]')).toBeNull();
    choose(root, '.cell.calendar', SHOPPING);
    await settle([card]);
    const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
    expect([time.getAttribute('aria-required'), time.value]).toEqual(['true', '11:00']);
    enter();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'Bins in', due_datetime: '2026-11-20T11:00:00+00:00' },
    ]);
  });

  it('opens the add form on a list that requires a time with that time started', async () => {
    const at = timedChores();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="today"]');
    await press(card, '.toolbar-start .add-event-button');
    const root = await popover(card, at);
    const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
    expect([time.getAttribute('aria-required'), time.value]).toEqual(['true', '11:00']);
  });

  it('starts the time a list requires as a dated to-do’s due is opened', async () => {
    const at = timedChores();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-info`);
    const root = await popover(card, at);
    expect(button(root, 'Save')).toBeUndefined();
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await settle([card]);
    expect(root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!.value).toBe(
      '11:00',
    );
    button(root, 'Save')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'b1', due_datetime: '2026-11-20T11:00:00+00:00' },
    ]);
  });

  it('adds from the add row’s (i), its title carried and no day seeded', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    field.value = 'Bins in';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    await press(card, '.todo-add-info');
    const root = await popover(card, at);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.cell.title')?.value).toBe('Bins in');
    button(root, 'Add')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({ service: 'add_item', service_data: { item: 'Bins in' } }),
    ]);
  });
});

describe('row info while its details are open', () => {
  const row = (uid: string) => `[data-key="${CSS.escape(key(CHORES, uid))}"]`;

  it('keeps only the opener’s info visible through redraws, then releases it on close', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const info = `${row('d1')} .todo-info`;
    expect($(card, info)?.getAttribute('aria-expanded')).toBeNull();
    await press(card, info);
    const params = requests[requests.length - 1].dialogParams as PopoverParams;
    expect($(card, info)?.getAttribute('aria-expanded')).toBe('true');
    at.fake.push(CHORES, [...CHORE_ITEMS, pushed('extra', 'Wash brushes')]);
    await settle([card]);
    expect($$(card, '.todo-info[aria-expanded="true"]')).toEqual([$(card, info)]);
    params.todo!.dispose();
    await settle([card]);
    expect($(card, info)?.getAttribute('aria-expanded')).toBeNull();
  });

  it('anchors to the closed row’s info button and carries the inline draft without saving', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const original = Element.prototype.getBoundingClientRect;
    const animate = Element.prototype.animate;
    let gliding = false;
    const animation = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
      this: Element,
      ...args: Parameters<Element['animate']>
    ) {
      if (this.matches(`${row('d1')}.todo-row`)) gliding = true;
      return animate.apply(this, args);
    });
    const geometry = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.matches(`${row('d1')}.todo-row`))
          return new DOMRect(100, 120, 420, gliding ? 126 : 44);
        if (this.matches(`${row('d1')} > .todo-info`)) return new DOMRect(476, 120, 44, 44);
        if (this.matches(`${row('d1')} > .todo-body`)) return new DOMRect(140, 120, 336, 44);
        if (this.matches(`${row('d1')}.todo-edit-row`)) return new DOMRect(100, 120, 420, 126);
        return original.call(this);
      });
    try {
      await press(card, `${row('d1')} .todo-body`);
      const title = $<HTMLTextAreaElement>(card, `${row('d1')} .todo-add-field`)!;
      title.value = 'Dust the bookshelves';
      title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await press(card, `${row('d1')} .todo-add-info`);
      expect($(card, `${row('d1')}.todo-edit-row`)).toBeNull();
      expect(gliding).toBe(true);
      const { anchor } = requests[requests.length - 1].dialogParams as PopoverParams;
      expect(anchor).toMatchObject({
        x: 498,
        y: 142,
        rect: { left: 100, top: 120, right: 520, bottom: 164 },
      });
      const root = await popover(card, at);
      expect(root.querySelector<HTMLTextAreaElement>('textarea.cell.title')?.value).toBe(
        'Dust the bookshelves',
      );
      expect(at.fake.calls).toEqual([]);
    } finally {
      geometry.mockRestore();
      animation.mockRestore();
    }
  });
});

describe('a card removed before it drew', () => {
  it('makes no session for it, and holds none of its lists once the linger ends', async () => {
    const at = home();
    // todos.js in, and its first card gone, so the next card finds the runtime there at once.
    (await mount(LIST_CARD, at)).remove();
    await vi.advanceTimersByTimeAsync(LINGER + 1000);
    expect(at.fake.live(CHORES)).toEqual([]);

    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...LIST_CARD });
    card.hass = at.hass;
    document.body.appendChild(card);
    card.remove();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(LINGER + 1000);
    expect(at.fake.live(CHORES)).toEqual([]);
    expect(at.fake.live(SHOPPING)).toEqual([]);
  });
});

describe('a to-do-only card', () => {
  it('draws the To-dos view and fetches no events', async () => {
    const at = home();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({ type: 'custom:calendar-card-pro', todo_lists: [CHORES] });
    card.hass = at.hass;
    document.body.appendChild(card);
    await settle([card]);
    deliverWidth(card, 800);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await loaded(card);
    at.fake.push(CHORES, CHORE_ITEMS);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect($(card, '.todo-view-surface')).not.toBeNull();
    expect(at.fetched).toEqual([]);
    expect($(card, 'ha-card')?.classList.contains('todo-floor')).toBe(true);
  });

  it('keeps card_max_height at every width, in its floor’s cap from 720 px', async () => {
    const at = home();
    const sized = async (width: number) => {
      const card = document.createElement('calendar-card-pro-dev') as Card;
      card.setConfig({
        type: 'custom:calendar-card-pro',
        todo_lists: [CHORES],
        card_max_height: '400px',
      });
      card.hass = at.hass;
      document.body.appendChild(card);
      await settle([card]);
      deliverWidth(card, width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle([card]);
      await loaded(card);
      const box = $(card, 'ha-card')!;
      const read = [
        box.classList.contains('todo-floor'),
        box.style.maxHeight,
        box.style.getPropertyValue('--todo-cap'),
      ];
      card.remove();
      return read;
    };
    // Narrower than the floor, the card's own cap, as on any card.
    expect(await sized(500)).toEqual([false, '400px', '']);
    // From 720 px the floor's cap holds it with the viewport's, which an inline cap would override.
    expect(await sized(800)).toEqual([true, '', '400px']);
  });

  /** A finger flicking left from `target`, far enough and level enough to page a calendar. */
  function flick(target: Element): void {
    const at = (type: string, x: number) =>
      target.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, composed: true }), {
          pointerId: 1,
          pointerType: 'touch',
          button: 0,
          isPrimary: true,
          clientX: x,
          clientY: 300,
        }),
      );
    at('pointerdown', 600);
    for (const x of [570, 540, 510, 480]) at('pointermove', x);
    at('pointerup', 480);
  }

  it('is never hidden by hide_when_empty, nor is a card with lists beside its calendars (backlog item 582)', async () => {
    // Home Assistant sends no event, so only the lists are left to keep either card.
    const hidden = (card: Card) => [card.hidden, card.style.display];
    const only = await mount({ ...LIST_CARD, entities: [], hide_when_empty: true }, home());
    await vi.advanceTimersByTimeAsync(60_000);
    expect($(only, '.todo-view-surface')).not.toBeNull();
    expect(hidden(only)).toEqual([false, '']);

    document.body.replaceChildren();
    const mixed = await mount({ ...LIST_CARD, hide_when_empty: true }, home());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(hidden(mixed)).toEqual([false, '']);

    // Control: the same card without lists hides, and taking its lists away hides the mixed one.
    document.body.replaceChildren();
    const plain = await mount({ view: 'month', hide_when_empty: true }, home());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(hidden(plain)).toEqual([true, 'none']);
    document.body.appendChild(mixed);
    mixed.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      view: 'month',
      hide_when_empty: true,
    });
    await settle([mixed]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(hidden(mixed)).toEqual([true, 'none']);
  });

  const pageAskedFor = (card: Card) =>
    (card as unknown as { _pages: { pageRequested: string | null } })._pages.pageRequested;

  it('pages nothing on a flick, on the To-dos heading included', async () => {
    // A to-do-only card, and a card with a calendar showing To-dos: the heading lets a press
    // through to the card, and the calendar behind the To-dos view must stay where it was.
    for (const config of [
      { entities: [], title: 'Chores' },
      { title: 'Family', view: 'todos' },
    ]) {
      document.body.replaceChildren();
      const card = await mount({ ...LIST_CARD, ...config }, home());
      flick($(card, '.toolbar-heading')!);
      await settle([card]);
      expect(pageAskedFor(card)).toBeNull();
    }

    // Control: the same flick on the card's calendar turns its page.
    document.body.replaceChildren();
    const calendar = await mount({ ...LIST_CARD, title: 'Family' }, home());
    flick($(calendar, '.toolbar-heading')!);
    await settle([calendar]);
    expect(pageAskedFor(calendar)).not.toBeNull();
  });
});

/**
 * Clear (backlog item 516): Remove Completed Items as a text button at the end of the Completed
 * fold's row, and of each list's heading row on the Completed destination, never in the rows'
 * column where it read as one more to-do. It works while the fold is folded, opens the same
 * confirmation, whose confirming button carries the error ink, and Cancel hands focus back to it.
 */
describe('Clear, at the end of a Completed heading', () => {
  async function onChores() {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    return { at, card };
  }

  it('sits at the end of the fold’s row, folded or not, and nowhere among the rows', async () => {
    const { card } = await onChores();
    const group = $(card, `[data-group="fold:${CHORES}"]`)!;
    const row = group.querySelector('.todo-fold-row')!;
    expect([...row.children].map((child) => child.className)).toEqual(['todo-fold', 'todo-clear']);
    const clear = row.querySelector<HTMLElement>('.todo-clear')!;
    expect(text(clear)).toBe('Clear');
    expect(clear.getAttribute('aria-label')).toBe('Clear, Remove completed items');
    expect(group.querySelector('.todo-button')).toBeNull();

    await press(card, '.todo-fold');
    expect(uids(card, `fold:${CHORES}`)).toEqual(['c1']);
    expect([...group.children].map((child) => child.className)).toEqual([
      'todo-fold-row',
      'todo-rows',
    ]);
  });

  it('opens the confirmation while folded, and Cancel hands focus back to Clear', async () => {
    const { at, card } = await onChores();
    await press(card, '.todo-clear');
    const group = $(card, `[data-group="fold:${CHORES}"]`)!;
    expect([...group.children].map((child) => child.className)).toEqual([
      'todo-fold-row',
      'todo-confirm',
    ]);
    expect(text(group.querySelector('.todo-confirm .todo-danger'))).toBe('Remove completed items');
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-confirm-cancel')).toBe(true);

    await press(card, '.todo-confirm-cancel');
    expect(group.querySelector('.todo-confirm')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(group.querySelector('.todo-clear'));
    expect(at.fake.calls).toEqual([]);

    // Confirming takes the confirmation away and disables Clear while the run lasts, and the
    // group goes once it is done: focus goes to the pane's title, never to the page.
    await press(card, '.todo-clear');
    await press(card, '.todo-danger');
    expect(at.fake.calls.map((call) => call.message.service)).toEqual(['remove_item']);
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');
  });

  it('ends a confirmation whose Completed empties, focus to the title, and asks no more', async () => {
    const { at, card } = await onChores();
    await press(card, '.todo-clear');
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-confirm-cancel')).toBe(true);
    // Its completed to-do goes elsewhere, and Completed with it.
    at.fake.push(CHORES, CHORE_ITEMS.slice(0, 4));
    await settle([card]);
    expect($(card, `[data-group="fold:${CHORES}"]`)).toBeNull();
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');
    // A to-do completed there later brings back no confirmation of the old count.
    at.fake.push(CHORES, [
      ...CHORE_ITEMS.slice(0, 4),
      pushed('c2', 'Mop', { status: 'completed' }),
    ]);
    await settle([card]);
    expect($(card, `[data-group="fold:${CHORES}"]`)).not.toBeNull();
    expect($(card, '.todo-confirm')).toBeNull();
    expect(at.fake.calls).toEqual([]);
  });

  it('keeps a run’s line once it has emptied Completed', async () => {
    const { at, card } = await onChores();
    await press(card, '.todo-clear');
    await press(card, '.todo-danger');
    at.fake.calls[0].resolve(null);
    at.fake.push(CHORES, CHORE_ITEMS.slice(0, 4));
    await settle([card]);
    expect($(card, `[data-group="fold:${CHORES}"]`)).toBeNull();
    expect(text($(card, '.todo-progress'))).toBe('Removed 1 of 1');
  });

  it('keeps a Clear’s focus in its own card when another card’s list draws again', async () => {
    const { at, card } = await onChores();
    const other = await mount(LIST_CARD, at);
    await press(other, '[data-view="todos"]');
    await press(other, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, '.todo-clear');
    const cancel = $(card, '.todo-confirm-cancel');
    expect(card.shadowRoot!.activeElement).toBe(cancel);
    // A push both cards draw: the confirmation's list still holds its completed to-do.
    at.fake.push(CHORES, [...CHORE_ITEMS, pushed('n1', 'Feed the cat')]);
    await settle([card, other]);
    expect(document.activeElement).toBe(card);
    expect(card.shadowRoot!.activeElement).toBe(cancel);
  });

  it('says a removal no snapshot confirmed, in its line and in the card (backlog item 584)', async () => {
    const { at, card } = await onChores();
    await press(card, '.todo-clear');
    await press(card, '.todo-danger');
    at.fake.calls[0].resolve(null);
    await settle([card]);
    expect(text($(card, '.todo-progress'))).toBe('Removed 0 of 1');
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(text($(card, '.todo-progress'))).toBe('Removed 0 of 1 Not confirmed yet');
    expect(text($(card, '.todo-status'))).toBe('Removed 0 of 1 Not confirmed yet');
  });

  it('resets an unsubmitted confirmation and settled progress when leaving the destination', async () => {
    const { at, card } = await onChores();
    const chores = `.todo-rail-row[data-at="list:${CHORES}"]`;
    const leave = () => press(card, '.todo-tile[data-at="completed"]');
    await press(card, '.todo-clear');
    await leave();
    expect($(card, '.todo-confirm')).toBeNull();
    await press(card, chores);
    expect($(card, '.todo-confirm')).toBeNull();
    expect(at.fake.calls).toEqual([]);
    await press(card, '.todo-clear');
    await press(card, '.todo-danger');
    at.fake.calls[0].reject({ code: 'service_validation_error', message: 'Locked' });
    await settle([card]);
    expect(text($(card, '.todo-progress'))).toContain('Locked');
    await leave();
    await press(card, chores);
    expect($(card, '.todo-progress')).toBeNull();
  });

  it.each([false, true])(
    'keeps a running Clear disabled and shows the result only in view (away: %s)',
    async (away) => {
      const { at, card } = await onChores();
      const chores = `.todo-rail-row[data-at="list:${CHORES}"]`;
      const leave = () => press(card, '.todo-tile[data-at="all"]');
      await press(card, '.todo-clear');
      await press(card, '.todo-danger');
      await leave();
      await press(card, chores);
      expect($(card, '.todo-clear')?.hasAttribute('disabled')).toBe(true);
      expect(at.fake.calls).toHaveLength(1);
      if (away) await leave();
      at.fake.calls[0].reject({ code: 'service_validation_error', message: 'Locked' });
      await settle([card]);
      if (away) await press(card, chores);
      expect($(card, '.todo-clear')?.hasAttribute('disabled')).toBe(false);
      expect(text($(card, '.todo-progress'))).toBe(away ? undefined : 'Removed 0 of 1 Locked');
    },
  );

  it('says a refusal in words, Home Assistant’s message as it sent it (backlog item 584)', async () => {
    for (const [refusal, said] of [
      [{ code: 'service_validation_error' }, 'Removed 0 of 1 No reason was given.'],
      [{ code: 'service_validation_error', message: 'Locked' }, 'Removed 0 of 1 Locked'],
    ] as const) {
      document.body.replaceChildren();
      requests = [];
      const { at, card } = await onChores();
      await press(card, '.todo-clear');
      await press(card, '.todo-danger');
      at.fake.calls[0].reject(refusal);
      await settle([card]);
      expect(text($(card, '.todo-progress'))).toBe(said);
    }
  });

  it('hands focus to the title menu’s button after confirming in one pane, the heading left alone', async () => {
    const { at, card } = await onChores();
    await press(card, '[aria-controls="todo-rail"]');
    expect($(card, '.todo-rail')).toBeNull();
    await press(card, '.todo-clear');
    await press(card, '.todo-danger');
    expect(at.fake.calls.map((call) => call.message.service)).toEqual(['remove_item']);
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-title-menu')).toBe(true);
    expect($(card, '#todo-pane-title')?.hasAttribute('tabindex')).toBe(false);
  });

  it('sits at the end of each list’s heading row on the Completed destination', async () => {
    const at = home();
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('k1', 'Bread', { status: 'completed' })]);
    const card = await mount(LIST_CARD, at);
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('k1', 'Bread', { status: 'completed' })]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="completed"]');
    for (const [list, name] of [
      [CHORES, 'Chores'],
      [SHOPPING, 'Shopping'],
    ]) {
      const group = $(card, `[data-group="completed:${list}"]`)!;
      const head = group.querySelector('.todo-group-head')!;
      expect([...head.children].map((child) => child.tagName.toLowerCase())).toEqual([
        'h3',
        'button',
      ]);
      expect(head.querySelector('.todo-clear')?.getAttribute('aria-label')).toBe(
        `Clear, Remove completed items, ${name}`,
      );
      expect(group.querySelector('.todo-button')).toBeNull();
    }
  });

  it('paints the confirming button as a red pill, past the button’s own color, and gives the count room', () => {
    const sheet = declarations(todoStyles(css).cssText);
    const at = (selector: string, property: string) =>
      sheet
        .filter(
          (each) =>
            each.at.length === 0 && each.selectors.includes(selector) && each.property === property,
        )
        .map((each) => each.value);
    // A solid red pill with white text (backlog item 758), on two classes, so it outranks
    // .todo-button's color: inherit wherever the sheet puts either.
    expect(at('.todo-button.todo-danger', 'color')).toEqual(['#fff']);
    expect(at('.todo-button.todo-danger', 'background')).toEqual(['#c62828']);
    // The pill is inset 4px: 8px before the chevron, 12px after the count.
    expect(at('.todo-fold', 'padding-inline').pop()).toBe('12px 16px');
    expect(at('.todo-fold::before', 'inset-inline').pop()).toBe('4px');
    // A list that offers no Clear keeps the row's height, so every list's name sits alike.
    expect(at('.todo-group-head', 'min-block-size')).toEqual(['44px']);
    expect(at('.todo-group-head > .todo-group-heading', 'margin')).toEqual(['0']);
  });

  it('outlines Clear pressed where colors are forced, which drop its fill', () => {
    const forced = declarations(todoStyles(css).cssText).filter(
      (each) =>
        each.at.join('|') === '@media (forced-colors: active)' &&
        each.selectors.includes('.todo-clear:not([disabled]):active::before'),
    );
    expect(forced.map((each) => [each.property, each.value])).toEqual([
      ['outline', '1px solid Highlight'],
    ]);
  });
});

describe('All on a card with room (backlog item 545)', () => {
  const frames = { request: window.requestAnimationFrame, cancel: window.cancelAnimationFrame };

  beforeEach(() => {
    modality.keyboard = false;
    // A frame on the fake clock: happy-dom's runs on the real one, whenever Node gets to it.
    window.requestAnimationFrame = (callback) =>
      setTimeout(() => callback(Date.now()), 16) as unknown as number;
    window.cancelAnimationFrame = (id) => clearTimeout(id);
  });

  afterEach(() => {
    window.requestAnimationFrame = frames.request;
    window.cancelAnimationFrame = frames.cancel;
  });

  /** Twelve dated chores and ten undated groceries: both lists hold more than the floor. */
  async function many(config: Record<string, unknown>, at = home()): Promise<Card> {
    const card = await mount(config, at);
    at.fake.push(
      CHORES,
      Array.from({ length: 12 }, (_, n) =>
        pushed(`c${n}`, `Chore ${n}`, { due: `2026-11-${String(21 + n).padStart(2, '0')}` }),
      ),
    );
    at.fake.push(
      SHOPPING,
      Array.from({ length: 10 }, (_, n) => pushed(`s${n}`, `Item ${n}`)),
    );
    await settle([card]);
    return card;
  }

  /** Hands the board's observer the pane's size and its probes', and lets it commit them. */
  async function measure(card: Card, room = 600, width = 1100): Promise<void> {
    deliverWidth($(card, '.todo-pane-body')!, width, room);
    for (const [name, height] of [
      ['board-head', 56],
      ['board-row1', 44],
      ['board-row2', 49.6],
      ['board-row3', 70],
      ['board-row4', 86],
      ['board-row5', 102],
      ['board-add', 40],
      ['board-more', 44],
      ['board-state', 44],
    ] as const) {
      deliverWidth($(card, `[data-measure="${name}"]`)!, 280, height);
    }
    await vi.advanceTimersByTimeAsync(20);
    await settle([card]);
  }

  /** The rows each tile draws. */
  const drawn = (card: Card) =>
    $$(card, '.todo-board-card').map((tile) => tile.querySelectorAll('.todo-row').length);

  it('fills a card of fixed height, each list in a column of its own', async () => {
    const card = await many({ ...LIST_CARD, view: 'todos', card_height: '700px' });
    // Unmeasured, the floor and the stylesheet's columns.
    expect(drawn(card)).toEqual([5, 5]);
    expect($(card, '.todo-board')!.getAttribute('style')).toBeNull();
    await measure(card);
    // 600 px: nine chores, their add row and "+3 more", and every grocery under its add row (848).
    expect(drawn(card)).toEqual([9, 10]);
    expect(text($(card, '.todo-board-card .todo-more'))).toBe('+3 more');
    expect($(card, '.todo-board')!.getAttribute('style')).toBe(
      'grid-template-columns: repeat(2, minmax(0, 1fr))',
    );
    // The probes are drawn nowhere a viewer or a screen reader meets.
    const probes = $(card, '.todo-board-probes')!;
    expect(probes.getAttribute('aria-hidden')).toBe('true');
    expect(probes.hasAttribute('inert')).toBe(true);
  });

  it('plans a tile holding a draft with its add row as drawn, once the hold ends (848)', async () => {
    const card = await many({ ...LIST_CARD, view: 'todos', card_height: '700px' });
    await measure(card);
    expect(drawn(card)).toEqual([9, 10]);
    const row = $(card, `[data-group="board:${CHORES}"] .todo-add-row`)!;
    const field = row.querySelector<HTMLTextAreaElement>('.todo-add-field')!;
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    field.value = 'Bins in';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    // Left with its title kept, it stays open: 140 px of it where a closed row took 40.
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
    await settle([card]);
    const open = $(card, `[data-group="board:${CHORES}"] .todo-add-row`)!;
    expect(open.classList.contains('open')).toBe(true);
    Object.defineProperty(open, 'offsetHeight', { configurable: true, get: () => 140 });
    await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS + 100);
    await settle([card]);
    // 600 px less the header, the open row, its margin and "+N more": seven chores; the groceries
    // unchanged.
    expect(drawn(card)[0]).toBeLessThan(9);
    expect(drawn(card)).toEqual([7, 10]);
  });

  it('plans a tile again once a sent copy above its add row lands, with no other push (848)', async () => {
    const at = home();
    const card = await many({ ...LIST_CARD, view: 'todos', card_height: '700px' }, at);
    await measure(card);
    expect(drawn(card)).toEqual([9, 10]);
    const field = $<HTMLTextAreaElement>(card, `[data-group="board:${CHORES}"] .todo-add-field`)!;
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await settle([card]);
    field.value = 'Bins in';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle([card]);
    // Its sent copy, 100 px of it, stands above the row.
    const copies = $(card, `[data-group="board:${CHORES}"] .todo-pending`)!;
    expect(copies.children).toHaveLength(1);
    Object.defineProperty(copies.children[0], 'offsetHeight', { configurable: true, value: 100 });
    await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS + 100);
    await settle([card]);
    // 600 px less the header, the copy and "+N more": eight chores.
    expect(drawn(card)).toEqual([8, 10]);
    // Home Assistant takes it: the copy goes, and the plan follows in the same breath.
    at.fake.calls[0].resolve();
    at.fake.push(CHORES, [
      ...Array.from({ length: 12 }, (_, n) =>
        pushed(`c${n}`, `Chore ${n}`, { due: `2026-11-${String(21 + n).padStart(2, '0')}` }),
      ),
      pushed('b1', 'Bins in'),
    ]);
    await settle([card]);
    await settle([card]);
    expect(copies.children).toHaveLength(0);
    expect(drawn(card)).toEqual([9, 10]);
    // A copy on its way out, as motion puts it back to play, counts for nothing.
    const going = document.createElement('div');
    going.className = 'todo-pending-row';
    going.setAttribute('data-motion', 'leave');
    Object.defineProperty(going, 'offsetHeight', { configurable: true, value: 100 });
    copies.append(going);
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle([card]);
    expect(drawn(card)).toEqual([9, 10]);
    going.remove();
  });

  it('keeps the floor on a card whose height is its content', async () => {
    const card = await many({
      entities: [],
      todo_lists: [CHORES, SHOPPING],
      toolbar: { show: true },
    });
    await measure(card, 2000);
    expect(drawn(card)).toEqual([5, 5]);
  });

  it('draws todos.all_min_rows on a card whose height is its content (#1352)', async () => {
    const card = await many({
      entities: [],
      todo_lists: [CHORES, SHOPPING],
      todos: { all_min_rows: 3 },
    });
    expect(drawn(card)).toEqual([3, 3]);
    await measure(card, 2000);
    expect(drawn(card)).toEqual([3, 3]);
    expect($$(card, '.todo-board-card .todo-more').map(text)).toEqual(['+9 more', '+7 more']);
  });

  it('draws a list of one more than todos.all_min_rows whole, without "+1 more"', async () => {
    const at = home();
    const card = await mount(
      { entities: [], todo_lists: [CHORES, SHOPPING], todos: { all_min_rows: 3 } },
      at,
    );
    at.fake.push(
      CHORES,
      Array.from({ length: 4 }, (_, n) => pushed(`c${n}`, `Chore ${n}`)),
    );
    at.fake.push(
      SHOPPING,
      Array.from({ length: 5 }, (_, n) => pushed(`s${n}`, `Item ${n}`)),
    );
    await settle([card]);
    await measure(card, 2000);
    expect(drawn(card)).toEqual([4, 3]);
    expect($$(card, '.todo-board-card .todo-more').map(text)).toEqual(['+2 more']);
  });

  it('keeps todos.all_min_rows while the plan is held, drawing what a push adds', async () => {
    const at = home();
    const card = await mount(
      { entities: [], todo_lists: [CHORES, SHOPPING], todos: { all_min_rows: 7 } },
      at,
    );
    const six = Array.from({ length: 6 }, (_, n) => pushed(`c${n}`, `Chore ${n}`));
    at.fake.push(CHORES, six);
    at.fake.push(SHOPPING, [pushed('s0', 'Item 0')]);
    await settle([card]);
    await measure(card, 2000);
    expect(drawn(card)).toEqual([6, 1]);
    $(card, '.todo-board-card .todo-body')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    at.fake.push(CHORES, [...six, pushed('c6', 'Chore 6'), pushed('c7', 'Chore 7')]);
    await settle([card]);
    // Eight is one more than seven: all of it, at once, though the plan held six.
    expect(drawn(card)).toEqual([8, 1]);
    expect($(card, '.todo-board-card .todo-more')).toBeNull();
  });

  it('still fills a card of fixed height above todos.all_min_rows', async () => {
    const card = await many({
      ...LIST_CARD,
      view: 'todos',
      card_height: '700px',
      todos: { all_min_rows: 3 },
    });
    expect(drawn(card)).toEqual([3, 3]);
    await measure(card);
    expect(drawn(card)).toEqual([9, 10]);
  });

  it('keeps its plan while a pointer is down in the pane and for 5 s after', async () => {
    const card = await many({ ...LIST_CARD, view: 'todos', card_height: '700px' });
    await measure(card);
    expect(drawn(card)).toEqual([9, 10]);
    const row = $(card, '.todo-board-card .todo-body')!;
    row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    // The room shrinks under the press: nothing moves.
    await measure(card, 300);
    expect(drawn(card)).toEqual([9, 10]);
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS - 100);
    await settle([card]);
    expect(drawn(card)).toEqual([9, 10]);
    // Quiet for 5 s: made anew for the room there is.
    await vi.advanceTimersByTimeAsync(200);
    await settle([card]);
    expect(drawn(card)).toEqual([5, 5]);
  });

  it('draws a to-do added to an empty list while the plan is held', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, view: 'todos', card_height: '700px' }, at);
    at.fake.push(SHOPPING, []);
    await settle([card]);
    await measure(card);
    expect(text($$(card, '.todo-board-card')[1].querySelector('.todo-empty'))).toBe('All done');
    $(card, '.todo-board-card .todo-body')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    at.fake.push(SHOPPING, [pushed('m1', 'Milk')]);
    await settle([card]);
    const shopping = $$(card, '.todo-board-card')[1];
    expect(shopping.querySelector('.todo-empty')).toBeNull();
    expect(shopping.querySelectorAll('.todo-row')).toHaveLength(1);
  });

  it('makes its plan anew 5 s after the press that came back to All', async () => {
    const card = await many({ ...LIST_CARD, view: 'todos', card_height: '700px' });
    await measure(card);
    expect(drawn(card)).toEqual([9, 10]);
    /** A press on a destination, as a pointer makes it. */
    const choose = async (at: string) => {
      const target = $(card, `.todo-rail [data-at="${at}"]`)!;
      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      target.click();
      await settle([card]);
    };
    await choose('today');
    await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS + 100);
    await choose('all');
    // The room shrinks while the press still holds the plan.
    await measure(card, 300);
    expect(drawn(card)).toEqual([9, 10]);
    await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS);
    await settle([card]);
    expect(drawn(card)).toEqual([5, 5]);
  });

  it('fills the held height again on a return to To-dos, sizes unchanged', async () => {
    // List is the content's height, so the swap holds it (spec §7.9).
    const card = await many({ ...LIST_CARD, view: 'list' });
    const haCard = $(card, 'ha-card')!;
    vi.spyOn(haCard, 'getBoundingClientRect').mockReturnValue({ height: 700 } as DOMRect);
    await press(card, '[data-view="todos"]');
    await measure(card);
    expect(drawn(card)).toEqual([9, 10]);
    await press(card, '[data-view="agenda"]');
    expect($(card, '.todo-view')).toBeNull();
    await press(card, '[data-view="todos"]');
    expect($(card, 'ha-card')).toBe(haCard);
    // The board fills in the draw that swaps it in, where the card's flex basis is not yet
    // written; the new pane's first sizes then equal the last, which asks for nothing more.
    expect(drawn(card)).toEqual([9, 10]);
    await measure(card);
    expect(drawn(card)).toEqual([9, 10]);
  });
});

/**
 * A group on Scheduled and Completed is kept by what it is, not by its place: a group that comes
 * or goes leaves every other group's section, its rows and their list's picture where they are
 * (backlog item 547).
 */
describe('the To-dos view’s groups', () => {
  const LABELED = {
    ...LIST_CARD,
    todo_lists: [
      { entity: CHORES, label: '/local/anna.png' },
      { entity: SHOPPING, label: '/local/ben.png' },
    ],
  };

  it('keeps a Scheduled group, its rows and their pictures, as an earlier group leaves', async () => {
    {
      const at = home();
      const card = await mount(LABELED, at);
      await press(card, '[data-view="todos"]');
      await press(card, '.todo-tile[data-at="scheduled"]');
      const row = () => $(card, `[data-key="${CSS.escape(key(CHORES, 'v1'))}"]`)!;
      const before = {
        row: row(),
        section: row().closest('section')!,
        // Its profile's avatar, the picture its label held, leads its source (backlog item 821).
        picture: row().querySelector('.todo-source .ccp-avatar img')!,
      };
      expect(before.picture.getAttribute('src')).toBe('/local/anna.png');
      const sections = () => $$(card, '.todo-pane section.todo-group');
      // An earlier day's to-do under Overdue (backlog item 559), today's under Today, each near day
      // with its date beside it (backlog item 720).
      expect(sections().map((each) => text(each.querySelector('h3')))).toEqual([
        'Overdue',
        'Today Nov 20',
        'Tuesday Nov 24',
      ]);
      const place = sections().indexOf(before.section);
      expect(place).toBe(2);
      // Overdue and Today leave: their to-dos are gone.
      at.fake.push(
        CHORES,
        CHORE_ITEMS.filter((item) => item.uid !== 'w1' && item.uid !== 'b1'),
      );
      await settle([card]);
      expect(sections().map((each) => text(each.querySelector('h3')))).toEqual(['Tuesday Nov 24']);
      expect(sections().indexOf(row().closest('section')!)).toBe(0);
      expect(row().closest('section')).toBe(before.section);
      expect(row()).toBe(before.row);
      expect(row().querySelector('.todo-source .ccp-avatar img')).toBe(before.picture);
    }
  });

  it('keeps a list’s Completed group and its picture as an earlier list’s group leaves', async () => {
    const at = home();
    const shopping = [...SHOPPING_ITEMS, pushed('k1', 'Bread', { status: 'completed' })];
    const card = await mount(LABELED, at);
    at.fake.push(SHOPPING, shopping);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="completed"]');
    const group = () => $(card, `[data-group="completed:${SHOPPING}"]`);
    const picture = () => group()?.querySelector('.todo-group-heading .todo-head-label img');
    const before = { group: group()!, picture: picture()! };
    expect(before.picture.getAttribute('src')).toBe('/local/ben.png');
    expect($(card, `[data-group="completed:${CHORES}"]`)).not.toBeNull();
    // Chores' one completed to-do is gone, and its group with it.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'c1'),
    );
    await settle([card]);
    expect($(card, `[data-group="completed:${CHORES}"]`)).toBeNull();
    expect(group()).toBe(before.group);
    expect(picture()).toBe(before.picture);
    expect(picture()!.getAttribute('src')).toBe('/local/ben.png');
  });
});

describe('"+N more" in the To-dos view (backlog item 643)', () => {
  it('hands focus to the first row its last page brings, as the line goes', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(
      SHOPPING,
      Array.from({ length: 40 }, (_, n) => pushed(`p${n}`, `Item ${n + 1}`)),
    );
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const more = $(card, '.todo-more')!;
    expect(text(more)).toBe('+10 more');
    more.focus();
    more.click();
    await settle([card]);
    expect($(card, '.todo-more')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(
      $(card, `[data-key="${CSS.escape(key(SHOPPING, 'p30'))}"] .todo-body`),
    );
  });

  /** The pane's title, which takes focus where nothing nearer can: the menu's button, or the heading. */
  const paneTitle = (card: Card) =>
    $(card, '.todo-title-menu') ?? $(card, '#todo-pane-title[tabindex]');

  it('hands focus to the pane’s title where a push leaves a list page nothing more to show', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const items = Array.from({ length: 31 }, (_, n) => pushed(`p${n}`, `Item ${n + 1}`));
    at.fake.push(SHOPPING, items);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const more = $(card, '.todo-more')!;
    expect(text(more)).toBe('+1 more');
    more.focus();
    // Another device deletes one: the 30 left fit the page.
    at.fake.push(SHOPPING, items.slice(1));
    await settle([card]);
    expect($(card, '.todo-more')).toBeNull();
    expect(paneTitle(card)).not.toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(paneTitle(card));
  });

  it('hands focus to Overdue’s heading where a push leaves its fold toggle nothing to fold', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const overdue = [1, 2, 3, 4, 5].map((n) =>
      pushed(`o${n}`, `Overdue ${n}`, { due: `2026-11-1${n}` }),
    );
    const today = pushed('t1', 'Today one', { due: '2026-11-20' });
    at.fake.push(CHORES, [...overdue, today]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="today"]');
    const toggle = $(card, '.todo-overdue-toggle')!;
    expect(toggle).not.toBeNull();
    toggle.focus();
    at.fake.push(CHORES, [
      ...overdue.slice(0, 3),
      ...overdue.slice(3).map((item) => ({ ...item, status: 'completed' })),
      today,
    ]);
    await settle([card]);
    expect($(card, '.todo-overdue-toggle')).toBeNull();
    const heading = $(card, '[data-section="overdue"] > h3')!;
    expect(card.shadowRoot!.activeElement).toBe(heading);
    expect(heading.tabIndex).toBe(-1);
  });

  it('hands focus to a board card’s list where a push leaves its "+N more" nothing more', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const items = Array.from({ length: 12 }, (_, n) => pushed(`c${n}`, `Chore ${n}`));
    at.fake.push(CHORES, items);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    const board = `[data-group="board:${CHORES}"]`;
    const more = $(card, `${board} > .todo-more`)!;
    expect(more).not.toBeNull();
    more.focus();
    at.fake.push(CHORES, items.slice(0, 2));
    await settle([card]);
    expect($(card, `${board} > .todo-more`)).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe($(card, `${board} .todo-route`));
  });

  it('leaves focus that moved on where it is', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const items = Array.from({ length: 31 }, (_, n) => pushed(`p${n}`, `Item ${n + 1}`));
    at.fake.push(SHOPPING, items);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    $(card, '.todo-more')!.focus();
    const row = $(card, `[data-key="${CSS.escape(key(SHOPPING, 'p3'))}"] .todo-body`)!;
    row.focus();
    at.fake.push(SHOPPING, items.slice(1));
    await settle([card]);
    expect(card.shadowRoot!.activeElement).toBe(row);
  });

  it('leaves focus that moved to the toolbar where it is', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const items = Array.from({ length: 31 }, (_, n) => pushed(`p${n}`, `Item ${n + 1}`));
    at.fake.push(SHOPPING, items);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    $(card, '.todo-more')!.focus();
    // The toolbar's To-do Lists button, outside the view's own surface.
    const button = $(card, '.toolbar-actions .todos-button')!;
    expect(button).not.toBeNull();
    expect($(card, '.todo-view-surface')!.contains(button)).toBe(false);
    button.focus();
    expect(card.shadowRoot!.activeElement).toBe(button);
    at.fake.push(SHOPPING, items.slice(1));
    await settle([card]);
    expect($(card, '.todo-more')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(button);
  });
});

describe('todos.js refused (backlog item 646)', () => {
  const refuseOnce = () =>
    vi.mocked(Loader.loadTodos).mockImplementationOnce(() => Promise.reject(new Error('offline')));

  it('says so at the card’s foot where it draws neither the sidebar nor the To-dos view', async () => {
    refuseOnce();
    const card = await mount(
      {
        todo_lists: [CHORES],
        view: 'month',
        toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
      },
      home(),
      500,
    );
    expect([$(card, '.todo-sidebar'), $(card, '.todo-view')]).toEqual([null, null]);
    expect(text($(card, '.fetch-error-text'))).toBe("Couldn't load: To-do lists");
  });

  it('marks the sidebar no longer busy, and asks again when the card connects again', async () => {
    refuseOnce();
    const at = home();
    const card = await mount({ ...LIST_CARD, todos: { sidebar: 'open' } }, at);
    expect($(card, '.todo-sidebar')!.getAttribute('aria-busy')).toBe('false');
    expect($(card, '.todo-sidebar .todo-load-failed')).not.toBeNull();
    const asked = vi.mocked(Loader.loadTodos).mock.calls.length;
    card.remove();
    document.body.appendChild(card);
    await loaded(card);
    expect(vi.mocked(Loader.loadTodos).mock.calls.length).toBe(asked + 1);
    expect($(card, '.todo-sidebar .todo-load-failed')).toBeNull();
    expect($(card, '.todo-sidebar')!.getAttribute('aria-busy')).toBe('false');
  });
});

describe('search on a card whose lists were removed (backlog item 648)', () => {
  it('builds no to-do session, nor listens for the page’s visibility', async () => {
    const card = await mount(LIST_CARD, home());
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA] });
    await settle([card]);
    const listen = vi.spyOn(document, 'addEventListener');
    const found = (card as unknown as { _searchHost(): { todos(): unknown } })
      ._searchHost()
      .todos();
    expect(found).toBeUndefined();
    expect(listen.mock.calls.filter(([type]) => type === 'visibilitychange')).toEqual([]);
    listen.mockRestore();
  });
});

describe('the card’s to-do status region (backlog item 648)', () => {
  it('says the same words again as a change a screen reader hears', async () => {
    const card = await mount(LIST_CARD, home());
    const host = (card as unknown as { _todoHost: { announce(text: string): void } })._todoHost;
    const said = () =>
      [...$(card, '.todo-status')!.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent === 'Milk: Adding…',
      );
    host.announce('Milk: Adding…');
    await settle([card]);
    const first = said();
    expect(first).toBeDefined();
    host.announce('Milk: Adding…');
    await settle([card]);
    expect(said()).toBeDefined();
    expect(said()).not.toBe(first);
  });
});

describe('the rail’s tiles by arrow (backlog item 648)', () => {
  const down = (target: HTMLElement, key: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true }));

  it('steps a row of two, or of one where the tiles are laid out in one column', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const tiles = () => $$(card, '.todo-rail .todo-tile');
    expect(tiles().length).toBeGreaterThan(2);
    tiles()[0].focus();
    down(tiles()[0], 'ArrowDown');
    await settle([card]);
    expect(card.shadowRoot!.activeElement).toBe(tiles()[2]);
    // One column, as a larger font lays them out in the narrow rail.
    tiles().forEach((tile, at) => {
      tile.getBoundingClientRect = () =>
        ({
          top: at * 40,
          bottom: at * 40 + 40,
          height: 40,
          left: 0,
          right: 200,
          width: 200,
        }) as DOMRect;
    });
    tiles()[0].focus();
    down(tiles()[0], 'ArrowDown');
    await settle([card]);
    expect(card.shadowRoot!.activeElement).toBe(tiles()[1]);
  });
});

describe('list-accented row (i) and "+N more" (backlog items 838 and 839)', () => {
  it('draws row (i) icons in --calendar-card-todo-ring instead of plain primary blue', async () => {
    const sheet = declarations(todoStyles(css).cssText);
    const infoColors = sheet.filter(
      (each) =>
        each.at.length === 0 &&
        each.selectors.includes('.todo-info .todo-icon') &&
        each.property === 'color',
    );
    expect(infoColors.map((each) => each.value)).toEqual([
      'var(--calendar-card-todo-ring, var(--primary-color))',
    ]);
    const addInfoColors = sheet.filter(
      (each) =>
        each.at.length === 0 &&
        each.selectors.includes('.todo-add-info .todo-icon') &&
        each.property === 'color',
    );
    expect(addInfoColors.map((each) => each.value)).toEqual([
      'var(--calendar-card-todo-ring, var(--primary-color))',
    ]);

    // Checkable and read-only rows both supply --calendar-card-todo-ring on .todo-row.
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [pushed('c1', 'Mop floor')]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    const row = $(card, `[data-group="board:${CHORES}"] .todo-row`)!;
    expect(row.style.getPropertyValue('--calendar-card-todo-ring')).not.toBe('');
    expect(row.querySelector('.todo-info .todo-icon')).not.toBeNull();
  });

  it('draws "+N more" in its list’s accent on All, List and Completed, and leaves Today neutral', async () => {
    const sheet = declarations(todoStyles(css).cssText);
    const moreColors = sheet.filter(
      (each) =>
        each.at.length === 0 && each.selectors.includes('.todo-more') && each.property === 'color',
    );
    expect(moreColors.map((each) => each.value)).toEqual(['var(--todo-heading-ink)']);
    expect(
      sheet.some(
        (each) =>
          each.at.length === 0 &&
          each.property === '--todo-heading-ink' &&
          each.selectors.includes('.todo-more'),
      ),
    ).toBe(true);
    expect(
      sheet.some(
        (each) =>
          each.at.length === 0 &&
          each.property === '--calendar-card-state-color' &&
          each.selectors.includes('.todo-more'),
      ),
    ).toBe(true);

    const at = home();
    const card = await mount(LIST_CARD, at);
    const many = Array.from({ length: 35 }, (_, n) =>
      pushed(`c${n}`, `Chore ${n}`, { due: '2026-11-20' }),
    );
    const doneMany = Array.from({ length: 35 }, (_, n) =>
      pushed(`d${n}`, `Done ${n}`, { status: 'completed' }),
    );
    at.fake.push(CHORES, [...many, ...doneMany]);
    await settle([card]);
    await press(card, '[data-view="todos"]');

    // All board card "+N more" carries the list's color.
    const boardMore = $(card, `[data-group="board:${CHORES}"] > .todo-more`)!;
    expect(boardMore.style.getPropertyValue('--calendar-card-todo-ring')).toMatch(/purple/);

    // List page open and Completed fold "+N more" both carry the list's color.
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const listMore = $(card, `[data-group="list:${CHORES}"] > .todo-more`)!;
    expect(listMore.style.getPropertyValue('--calendar-card-todo-ring')).toMatch(/purple/);
    await press(card, '.todo-fold');
    const foldMore = $(card, `[data-group="fold:${CHORES}"] > .todo-more`)!;
    expect(foldMore.style.getPropertyValue('--calendar-card-todo-ring')).toMatch(/purple/);

    // Completed by list "+N more" carries the list's color.
    await press(card, '.todo-tile[data-at="completed"]');
    const completedMore = $(card, `[data-group="completed:${CHORES}"] > .todo-more`)!;
    expect(completedMore.style.getPropertyValue('--calendar-card-todo-ring')).toMatch(/purple/);

    // Today's Any Time "+N more" mixes lists and carries no list color.
    await press(card, '.todo-tile[data-at="today"]');
    const todayMore = $(card, '[data-group="today:anyTime"] > .todo-more')!;
    expect(todayMore.style.getPropertyValue('--calendar-card-todo-ring')).toBe('');
  });
});
