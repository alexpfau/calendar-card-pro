/**
 * Moving a to-do from its details (spec §12.1, §12.2, §12.4): the List row as a select where the
 * to-do can move, the draft re-gated by the list chosen, the lines before Save, "Moving…" with
 * Close alone, and how each end shows: the popover closed and the card saying so, editable again
 * where nothing was sent, and read-only otherwise. Drawn on a real card with a fake Home
 * Assistant; the protocol itself is `todo-move.test.ts`'s.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { COPY_TIMEOUT } from '../src/todos/move';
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
const ERRANDS = 'todo.errands';
const REPAIRS = 'todo.repairs';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Chores keeps everything; Shopping titles; Errands dates and notes; Repairs needs a time. */
const LISTS = {
  [CHORES]: { state: '3', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '1', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
  [ERRANDS]: { state: '0', attributes: { supported_features: 95, friendly_name: 'Errands' } },
  [REPAIRS]: { state: '0', attributes: { supported_features: 103, friendly_name: 'Repairs' } },
};

const PLANTS = pushed('w1', 'Water the plants', {
  due: '2026-11-21T18:30:00+00:00',
  description: 'Twice a week',
});
const DUST = pushed('d1', 'Dust the shelves');
const BINS = pushed('b1', 'Bins out', { due: '2026-11-22' });
const WINDOWS = pushed('c1', 'Clean the windows', { status: 'completed' });
const SHELF = pushed('n1', 'Fix the shelf', { status: null });
const CHORE_ITEMS = [PLANTS, DUST, BINS, WINDOWS, SHELF];
const MILK = pushed('m1', 'Milk');

/** Home Assistant with four lists and one calendar. */
function home(entities: Record<string, unknown> = {}) {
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

type Home = ReturnType<typeof home>;

const LIST_CARD = {
  todo_lists: [CHORES, SHOPPING, ERRANDS, REPAIRS],
  view: 'month',
  toolbar: { show: true },
};

let recorder: Recorder;
let requests: Array<{ dialogTag: string; dialogParams: unknown }>;
const SHIPPED = [...TodoConfig.TODO_SURFACES];

beforeEach(() => {
  requests = [];
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
  TodoConfig.TODO_SURFACES.clear();
  TodoConfig.TODO_SURFACES.add('view');
  TodoConfig.TODO_SURFACES.add('move');
});

afterEach(() => {
  document.body.replaceChildren();
  TodoConfig.TODO_SURFACES.clear();
  for (const surface of SHIPPED) TodoConfig.TODO_SURFACES.add(surface);
  vi.useRealTimers();
  recorder.uninstall();
});

/** Mounts a card, `todos.js` in, every list delivered. */
async function mount(config: Record<string, unknown>, at: Home): Promise<Card> {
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
  at.fake.push(CHORES, CHORE_ITEMS);
  at.fake.push(SHOPPING, [MILK]);
  at.fake.push(ERRANDS, []);
  at.fake.push(REPAIRS, []);
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);

/** The text of the element, its whitespace collapsed. */
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

const key = (listId: string, uid: string) => `uid\n${listId}\n${uid}`;

const service = (name: string) => (at: Home) =>
  at.fake.calls.filter((call) => call.message.service === name);
const adds = service('add_item');
const removes = service('remove_item');

/**
 * A card on Chores in the To-dos view, with an item's details open.
 *
 * @param uid - The item
 * @param options - The card's configuration beside its lists, and Home Assistant's registry
 * @returns The card, its Home Assistant, the popover and its root
 */
async function details(
  uid: string,
  options: {
    config?: Record<string, unknown>;
    entities?: Record<string, unknown>;
    destination?: string;
  } = {},
) {
  const at = home(options.entities);
  const card = await mount({ ...LIST_CARD, ...options.config }, at);
  $(card, '[data-view="todos"]')!.click();
  await settle([card]);
  $(card, `.todo-rail [data-at="${options.destination ?? `list:${CHORES}`}"]`)!.click();
  await settle([card]);
  $(card, `[data-key="${CSS.escape(key(CHORES, uid))}"] .todo-body`)!.click();
  await settle([card]);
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
    const select = root.querySelector<HTMLSelectElement>('.cell.calendar select')!;
    select.value = listId;
    select.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    await draw();
  };
  const press = async (words: string) => {
    const button = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
      (each) => text(each) === words,
    );
    expect(button, words).toBeDefined();
    button!.click();
    await draw();
  };
  return { at, card, element, root, draw, pick, press };
}

/** The lines under the List row. */
const lines = (root: ShadowRoot) => text(root.querySelector('.todo-move-line'));

describe('the List row', () => {
  it('is a select of every other list that can take it, its own first, where the to-do can move', async () => {
    const { root } = await details('d1');
    const select = root.querySelector<HTMLSelectElement>('.cell.calendar select')!;
    expect(select.getAttribute('aria-label')).toBe('To-do list');
    expect([...select.options].map((option) => [option.value, option.selected])).toEqual([
      [CHORES, true],
      [SHOPPING, false],
      [ERRANDS, false],
      [REPAIRS, false],
    ]);
    expect(root.querySelector('.todo-move-line')).toBeNull();
  });

  it('asks to reopen a completed to-do first, and stays plain for one with no status', async () => {
    const completed = await details('c1', { destination: 'completed' });
    expect(completed.root.querySelector('.cell.calendar select')).toBeNull();
    expect(lines(completed.root)).toBe('Reopen it to move it to another list.');
    document.body.replaceChildren();
    const none = await details('n1');
    expect(none.root.querySelector('.cell.calendar select')).toBeNull();
    expect(none.root.querySelector('.todo-move-line')).toBeNull();
  });

  it('stays plain, with no line, under either lock', async () => {
    for (const todos of [{ allow_edit: false }, { allow_delete: false }]) {
      const { root } = await details('d1', { config: { todos } });
      expect(root.querySelector('.cell.calendar select')).toBeNull();
      expect(text(root.querySelector('.cell.calendar'))).toBe('Chores');
      expect(root.querySelector('.todo-move-line')).toBeNull();
      document.body.replaceChildren();
    }
  });
});

describe('before Save', () => {
  it('says what the list chosen cannot keep, and what a move is, hiding what it drops', async () => {
    const { root, pick } = await details('w1');
    expect(root.querySelector('textarea.notes')).not.toBeNull();
    await pick(SHOPPING);
    expect(lines(root)).toBe(
      "Shopping doesn't keep notes. Shopping doesn't keep dates. Moves it as a new to-do. " +
        "Details Home Assistant doesn't show, such as subtasks or priority, may not carry over.",
    );
    expect(root.querySelector('textarea.notes')).toBeNull();
    expect(root.querySelector('.todo-due-summary')).toBeNull();
    expect(root.querySelector('select')!.getAttribute('aria-describedby')).toBe('todo-move-lines');
    // Back to its own list, everything returns as it was.
    await pick(CHORES);
    expect(root.querySelector('.todo-move-line')).toBeNull();
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe('Twice a week');
  });

  it('keeps a timed due’s day on a list of dates', async () => {
    const { root, pick } = await details('w1');
    await pick(ERRANDS);
    expect(lines(root)).toMatch(/^Errands doesn't keep times\. Moves it as a new to-do\./);
    expect(text(root.querySelector('.todo-due-summary'))).not.toMatch(/18:30/);
  });

  it('asks for the time a list requires, Save waiting for it', async () => {
    const { root, pick } = await details('b1');
    await pick(REPAIRS);
    const time = root.querySelector<HTMLInputElement>('input[type="time"]')!;
    expect(time.getAttribute('aria-required')).toBe('true');
    const save = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
      (each) => text(each) === 'Save',
    )!;
    expect(save.disabled).toBe(true);
  });

  it('warns a repeating to-do may stop repeating, on Todoist alone here', async () => {
    const todoist = await details('d1', { entities: { [CHORES]: { platform: 'todoist' } } });
    await todoist.pick(SHOPPING);
    expect(lines(todoist.root)).toMatch(/Chores may stop repeating it\.$/);
    document.body.replaceChildren();
    const local = await details('d1', { entities: { [CHORES]: { platform: 'local_todo' } } });
    await local.pick(SHOPPING);
    expect(lines(local.root)).not.toMatch(/repeating/);
  });
});

describe('Save', () => {
  it('moves it with the draft’s edits, says Moving… with Close alone, then closes and says so', async () => {
    const { at, card, root, draw, pick, press } = await details('d1');
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.value = 'Dust the top shelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await pick(SHOPPING);
    await press('Save');
    expect(text(root.querySelector('.foot [role="status"]'))).toBe('Moving…');
    expect([...root.querySelectorAll('.foot button')].map((each) => text(each))).toEqual(['Close']);
    expect(root.querySelector('select, textarea')).toBeNull();
    // The edit goes to the copy; the source is never updated.
    expect(at.fake.calls.map((call) => [call.message.service, call.message.service_data])).toEqual([
      ['add_item', { item: 'Dust the top shelves' }],
    ]);
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the top shelves')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORE_ITEMS });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item !== DUST),
    );
    await draw();
    // Its own step, not a vanished to-do: no frozen line before it closed.
    expect(root.querySelector('[role="alert"]')).toBeNull();
    // It closes, playing its way out.
    await vi.advanceTimersByTimeAsync(1_000);
    await draw();
    expect(root.querySelector('dialog')!.open).toBe(false);
    expect(text($(card, '.todo-status'))).toBe('Moved to Shopping');
  });

  it('keeps going once closed, and says how it ended in the card', async () => {
    const { at, card, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    await press('Close');
    adds(at)[0].resolve();
    await draw();
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    await draw();
    expect(text($(card, '.todo-status'))).toBe(
      "Shopping didn't confirm a copy. Nothing was deleted from Chores.",
    );
    expect(removes(at)).toEqual([]);
  });

  it('settles read-only with Close where something was sent and nothing moved', async () => {
    const { at, root, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].resolve();
    await draw();
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe(
      "Shopping didn't confirm a copy. Nothing was deleted from Chores.",
    );
    expect([...root.querySelectorAll('.foot button')].map((each) => text(each))).toEqual(['Close']);
    expect(root.querySelector('select, textarea')).toBeNull();
  });

  it('is editable again where nothing was sent, with Home Assistant’s error', async () => {
    const { at, root, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].reject({ code: 'service_validation_error', message: 'Shopping is full' });
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe(
      "Couldn't move it. Nothing changed. Shopping is full",
    );
    const select = root.querySelector<HTMLSelectElement>('.cell.calendar select')!;
    expect(select.value).toBe(SHOPPING);
    expect(removes(at)).toEqual([]);
    // No longer moving it, the popover freezes as any does once its to-do leaves the list.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item !== DUST),
    );
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe('This to-do is no longer available.');
  });
});

describe('a vanished source (spec §11.3)', () => {
  it('does not freeze the popover moving it: the move’s own line says what happened', async () => {
    const { at, root, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the shelves')]);
    await draw();
    // Gone from Chores before the delete: the move ends without deleting.
    const without = CHORE_ITEMS.filter((item) => item !== DUST);
    at.fake.push(CHORES, without);
    at.fake.reads[0].resolve({ items: without });
    await draw();
    expect([...root.querySelectorAll('[role="alert"]')].map((each) => text(each))).toEqual([
      "It's no longer in Chores. A copy was added to Shopping.",
    ]);
    expect(removes(at)).toEqual([]);
  });
});
