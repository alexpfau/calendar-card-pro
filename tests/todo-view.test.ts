/**
 * The To-dos view in a card, with the real `todos.js` behind the card's own loader (spec §3.6,
 * §7, §8.5, §13.1): where it opens and what it remembers, its counts, a check-off kept in place
 * and folded once quiet, a card's held check-offs sent when it goes, quick add's pending row, the
 * To-dos body's toolbar, the height held across the swap, and a to-do-only card that loads no
 * events. Only Home Assistant is a fake.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import { FOLD_IDLE_MS, MOVED_GUARD_MS } from '../src/todos/view';
import { TODO_CHOICE_STORAGE_KEY } from '../src/utils/todo-choice';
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
function home() {
  const fake = fakeTodoHass({ lists: LISTS });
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
  TodoConfig.TODO_SURFACES.add('view');
});

afterEach(() => {
  document.body.replaceChildren();
  TodoConfig.TODO_SURFACES.clear();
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
  const stored = JSON.parse(localStorage.getItem(TODO_CHOICE_STORAGE_KEY) ?? '{}') as object;
  return Object.values(
    Object.values(stored).find((member) => typeof member === 'object') ?? {},
  ) as Record<string, unknown>[];
}

/** A row's key, as the view writes it. */
const key = (listId: string, uid: string) => `uid\n${listId}\n${uid}`;

/** The uids of the rows drawn in a group. */
const uids = (card: Card, group: string) =>
  $$(card, `[data-group="${group}"] [data-key]`).map((row) => row.dataset.key!.split('\n')[2]);

/** The text of the element, its whitespace collapsed. */
const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

describe('the To-dos view', () => {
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
    await press(card, `[data-group="board:${CHORES}"] .todo-route`);
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-title-menu')).toBe(true);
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

  it('counts open to-dos on the rail, overdue and due today together', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const tile = (destination: string) =>
      text($(card, `.todo-tile[data-at="${destination}"] .todo-tile-count`));
    expect(tile('today')).toBe('2 ⊙');
    expect(tile('scheduled')).toBe('3');
    expect(tile('all')).toBe('6');
    expect(tile('completed')).toBe('');
    expect($$(card, '.todo-rail-row .todo-count').map(text)).toEqual(['4', '2']);

    await press(card, '.todo-tile[data-at="today"]');
    expect(uids(card, 'today:overdue')).toEqual(['w1']);
    expect(uids(card, 'today:today')).toEqual(['b1']);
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

  it('draws the toolbar’s filter and search as empty slots, and ◧ folds the rail to a menu', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    const slots = $$(card, '.todos-slot');
    expect(slots.length).toBeGreaterThan(0);
    for (const slot of slots) {
      expect([slot.childElementCount, slot.getAttribute('aria-hidden')]).toEqual([0, 'true']);
    }
    expect($(card, '.todo-rail')).not.toBeNull();
    const rail = $(card, '[aria-controls="todo-rail"]');
    expect(rail?.getAttribute('aria-expanded')).toBe('true');

    await press(card, '[aria-controls="todo-rail"]');
    expect($(card, '.todo-rail')).toBeNull();
    expect($(card, '.todo-title-menu')).not.toBeNull();
    expect($(card, '[aria-controls="todo-rail"]')?.getAttribute('aria-expanded')).toBe('false');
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

  it('hands focus to the title menu when the rail goes from under it', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="todos"]');
    $(card, '.todo-tile[data-at="all"]')!.focus();
    deliverWidth(card, 600);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect($(card, '.todo-rail')).toBeNull();
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-title-menu')).toBe(true);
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

  it('sends nothing early when the overlay closes on a held check-off', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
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
    await press(inner, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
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
    await press(card, '[data-view="list"]');
    expect($(card, '.todo-view')).toBeNull();
    expect(writes.filter(([name]) => name === 'height')).toEqual([['height', null]]);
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

  it('keeps focus on the capsule both ways', async () => {
    const card = await mount(
      { ...LIST_CARD, toolbar: { show: true, view_switcher: false } },
      home(),
    );
    const status = () => text($(card, '[role="status"].todo-status, .todo-status'));
    expect(await keepsFocus(card, '.todo-capsule')).toBe(true);
    expect($(card, '.todo-view-surface')).not.toBeNull();
    expect(status()).toBe('To-dos');
    expect(await keepsFocus(card, '.todo-capsule')).toBe(true);
    expect($(card, '.todo-view-surface')).toBeNull();
    expect(status()).toBe('Calendar');
  });
});

describe('the to-do popover', () => {
  /** A card on Chores, with Dust the shelves' details open. */
  async function details() {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-body`);
    expect(requests).toHaveLength(1);
    return { at, card, root: await popover(card, at) };
  }

  it('sends only the rename when the title alone changed', async () => {
    const { at, card, root } = await details();
    const title = root.querySelector<HTMLInputElement>('input.cell.title')!;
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

  it('sends nothing early when it closes on a held check-off; the window ends as usual', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-body`);
    const element = await shown(card, at);
    element.shadowRoot!.querySelector<HTMLInputElement>('.todo-pop-head input.todo-ring')!.click();
    await settle([element, card]);
    element.remove();
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'd1', status: 'completed' },
    ]);
  });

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

  it('adds with details from the add row, its title carried and today seeded', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    const field = $<HTMLInputElement>(card, '.todo-add-field')!;
    field.value = 'Bins in';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    await press(card, '.todo-add-row .todo-icon-button');
    const root = await popover(card, at);
    expect(root.querySelector<HTMLInputElement>('input.cell.title')?.value).toBe('Bins in');
    button(root, 'Add')!.click();
    await settle([card]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({
        service: 'add_item',
        service_data: { item: 'Bins in', due_date: '2026-11-20' },
      }),
    ]);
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
});
