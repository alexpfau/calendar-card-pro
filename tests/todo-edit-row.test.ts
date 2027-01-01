/**
 * Editing a to-do in place in the To-dos view (backlog item 755): a press on an open to-do's row
 * opens it as the add row's own block, its ring its checkbox, its fields the to-do's, offering only
 * what the list keeps; leaving it saves only what changed, in one `update_item`; Escape discards; a
 * cleared title keeps the title it had; the (i) hands what it holds to the details, unsaved; and
 * once closed the row says how the write went. Completed rows, read-only lists and a locked card
 * open the details, as before; All's list cards draw a to-do's notes in a line or two and edit in
 * place as a list's page does. Only Home Assistant is a fake.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { pickDatePickerDay, readDatePicker } from './helpers/event-date-picker';
import { type FakeCall, fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { PRESS_CLICK_WAIT, SAVING_SHOW_MS } from '../src/todos/add-row';
import { editChange, pressedPart } from '../src/todos/edit';
import { caretOffset } from '../src/todos/field-text';
import { draftOf } from '../src/todos/popover';
import { todoStyles } from '../src/todos/styles';
import { titleDirection } from '../src/utils/title-words';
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
const LOCKED = 'todo.locked';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Chores keeps everything (127); Shopping titles alone (15); Locked takes no changes (1). */
const LISTS = {
  [CHORES]: { state: '3', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '1', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
  [LOCKED]: { state: '1', attributes: { supported_features: 1, friendly_name: 'Locked' } },
};

function home() {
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
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

let recorder: Recorder;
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  recorder.uninstall();
});

const CHORE_ITEMS = [
  pushed('w1', 'Water the plants', { due: '2026-11-21' }),
  pushed('p1', 'Call the plumber', { description: 'Kitchen sink\nAsk about Tuesday' }),
  pushed('d1', 'Dust the shelves'),
  pushed('c1', 'Clean the windows', { status: 'completed' }),
];

/** A card on the To-dos view, on a destination, every list delivered. */
async function onTodos(
  at: Home,
  destination = `list:${CHORES}`,
  config: Record<string, unknown> = {},
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    todo_lists: Object.keys(LISTS),
    view: 'todos',
    toolbar: { show: true },
    ...config,
  });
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
  at.fake.push(SHOPPING, [pushed('m1', 'Milk')]);
  at.fake.push(LOCKED, [pushed('l1', 'Read the meter')]);
  await settle([card]);
  $(card, `.todo-rail [data-at="${destination}"]`)!.click();
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

const rowKey = (list: string, uid: string) => `uid\n${list}\n${uid}`;
const row = (card: Card, list: string, uid: string) =>
  $(card, `[data-key="${CSS.escape(rowKey(list, uid))}"]`);
const editRow = (card: Card) => $(card, '.todo-edit-row');
const title = (card: Card) => $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!;
const notesField = (card: Card) => $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-notes');

/** A pointer's click on a part of a row, as a finger or the mouse makes it. */
async function tap(card: Card, target: Element): Promise<void> {
  target.dispatchEvent(
    new PointerEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1 }),
  );
  await settle([card]);
}

async function openInlineDatePicker(card: Card) {
  await tap(card, $(card, '.todo-edit-row .todo-picker[data-picker="date"]')!);
  const option = $$(card, '.todo-edit-row dialog[data-menu="date"] .layout-menu-row').find(
    (each) => text(each.querySelector('.layout-menu-label')) === 'Pick a Date…',
  )!;
  await tap(card, option);
  return readDatePicker(card.shadowRoot!);
}

/** Types into a field of the open row. */
async function type(card: Card, box: HTMLTextAreaElement, words: string) {
  box.value = words;
  box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await settle([card]);
}

/** Presses a key in an element; returns the event. */
async function key(card: Card, target: Element, name: string, init: KeyboardEventInit = {}) {
  const ev = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(ev);
  await settle([card]);
  return ev;
}

/**
 * A press somewhere outside the open row, as a pointer makes one: down, focus leaving, up, its
 * click, then the task after, when the press has ended.
 */
async function pressOutside(card: Card, target: Element): Promise<void> {
  const init = { bubbles: true, composed: true, pointerId: 7, isPrimary: true };
  target.dispatchEvent(new PointerEvent('pointerdown', init));
  (card.shadowRoot!.activeElement as HTMLElement | null)?.blur();
  await settle([card]);
  target.dispatchEvent(new PointerEvent('pointerup', init));
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  await vi.advanceTimersByTimeAsync(0);
  await settle([card]);
}

/** The `update_item` calls sent, their service data. */
const updates = (at: Home) =>
  at.fake.calls
    .filter((call: FakeCall) => call.message.service === 'update_item')
    .map((call: FakeCall) => call.message.service_data);

describe('a press on an open to-do in the To-dos view', () => {
  it('opens its row in place, as the add row’s block, and opens no details', async () => {
    const card = await onTodos(home());
    await tap(card, row(card, CHORES, 'p1')!.querySelector('.todo-title')!);
    expect(requests).toEqual([]);
    const open = editRow(card)!;
    expect(open.classList.contains('todo-add-row')).toBe(true);
    expect(open.dataset.key).toBe(rowKey(CHORES, 'p1'));
    expect(open.getAttribute('role')).toBe('group');
    expect(open.getAttribute('aria-label')).toBe('Edit item, Call the plumber');
    expect(title(card).value).toBe('Call the plumber');
    expect(notesField(card)?.value).toBe('Kitchen sink\nAsk about Tuesday');
    // Its ring is the to-do's own checkbox, its (i) the details'.
    expect(open.querySelector('input.todo-ring')).not.toBeNull();
    expect(open.querySelector('.todo-add-info')?.getAttribute('aria-label')).toBe('More options');
    expect(text(open.querySelector('.todo-picker[data-picker="date"]'))).toBe('Add Date');
    // No Cancel and no Add; Done only on a touch screen.
    expect(open.querySelector('.todo-add-cancel, .todo-add-send, .todo-edit-done')).toBeNull();
    // The caret lands in its title, at the end where the press had no point in its words.
    expect(card.shadowRoot!.activeElement).toBe(title(card));
  });

  it('keeps every check’s target in its own row, the one being edited too', async () => {
    const card = await onTodos(home());
    await tap(card, row(card, CHORES, 'p1')!.querySelector('.todo-title')!);
    const sheet = declarations(todoStyles(css).cssText);
    // The target reaches from top to bottom of whatever places it, which must be the row: placed by
    // the card, it lay over the toolbar, and a tap on Calendar Filter checked the to-do off.
    expect(
      sheet
        .filter((each) => each.selectors.includes('label.todo-check::before'))
        .map((each) => `${each.property}: ${each.value}`),
    ).toEqual(expect.arrayContaining(['position: absolute', 'inset-block: 0']));
    const placing = sheet
      .filter((each) => !each.at.length && each.property === 'position' && each.value !== 'static')
      .flatMap((each) => each.selectors)
      .filter((selector) => !selector.includes('::'));
    const placer = (check: Element) => {
      let at = check as Element | null;
      while (at && !placing.some((selector) => at!.matches(selector))) at = at.parentElement;
      return at;
    };
    const checks = $$(card, 'label.todo-check').filter((each) => each.closest('[data-key]'));
    expect(checks.some((each) => each.closest('.todo-edit-row'))).toBe(true);
    expect(checks.length).toBeGreaterThan(2);
    for (const check of checks) expect(placer(check)).toBe(check.closest('[data-key]'));
  });

  it('opens one row at a time, and a key on a row’s body opens it too', async () => {
    const card = await onTodos(home());
    row(card, CHORES, 'd1')!.querySelector<HTMLElement>('.todo-body')!.click();
    await settle([card]);
    expect(editRow(card)?.dataset.key).toBe(rowKey(CHORES, 'd1'));
    await tap(card, row(card, CHORES, 'w1')!.querySelector('.todo-title')!);
    expect($$(card, '.todo-edit-row').map((each) => each.dataset.key)).toEqual([
      rowKey(CHORES, 'w1'),
    ]);
  });

  it('offers only what the list keeps: a shopping list its title alone', async () => {
    const card = await onTodos(home(), `list:${SHOPPING}`);
    await tap(card, row(card, SHOPPING, 'm1')!.querySelector('.todo-title')!);
    expect(title(card).value).toBe('Milk');
    expect(notesField(card)).toBeNull();
    expect(editRow(card)!.querySelector('.todo-picker, .todo-add-controls')).toBeNull();
  });

  it('opens the date menu for a press on the due line', async () => {
    const card = await onTodos(home());
    await tap(card, row(card, CHORES, 'w1')!.querySelector('.todo-meta')!);
    await settle([card]);
    expect($<HTMLDialogElement>(card, '.todo-edit-row dialog[data-menu="date"]')?.open).toBe(true);
  });

  it('draws Done at the date line’s end on a touch screen, which saves and closes', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    const done = $(card, '.todo-edit-row .todo-add-controls > .todo-add-actions > .todo-edit-done');
    expect(text(done)).toBe('Done');
    await type(card, title(card), 'Dust every shelf');
    done!.click();
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([{ item: 'd1', rename: 'Dust every shelf' }]);
  });

  it('keeps opening the details of a completed to-do, a read-only list’s and a locked card’s', async () => {
    const at = home();
    let card = await onTodos(at, 'completed');
    row(card, CHORES, 'c1')!.querySelector<HTMLElement>('.todo-body')!.click();
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(requests).toHaveLength(1);
    document.body.replaceChildren();
    card = await onTodos(home(), `list:${LOCKED}`);
    row(card, LOCKED, 'l1')!.querySelector<HTMLElement>('.todo-body')!.click();
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(requests).toHaveLength(2);
    document.body.replaceChildren();
    card = await onTodos(home(), `list:${CHORES}`, { todos: { allow_edit: false } });
    row(card, CHORES, 'd1')!.querySelector<HTMLElement>('.todo-body')!.click();
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(requests).toHaveLength(3);
  });
});

describe('leaving the open row', () => {
  it.each([
    ['rename alone', '', { rename: 'Check the porch again' }],
    ['change the date', 'Today', { due_date: '2026-11-20' }],
    ['clear the date', 'No date', { due_date: null }],
  ])('opens an end-of-day due without a time and can %s', async (_case, choice, change) => {
    const at = home();
    const card = await onTodos(at);
    at.fake.push(CHORES, [pushed('s1', 'Check the porch', { due: '2026-11-21T23:59:59Z' })]);
    await settle([card]);
    await tap(card, row(card, CHORES, 's1')!.querySelector('.todo-title')!);
    // No time: the pill is its icon alone, named by what it offers (backlog item 847).
    const time = $(card, '.todo-edit-row .todo-picker[data-picker="time"]');
    expect([
      time?.classList.contains('todo-picker-bare'),
      time?.getAttribute('aria-label'),
    ]).toEqual([true, 'Add Time']);

    if (choice) {
      $(card, '.todo-edit-row .todo-picker[data-picker="date"]')!.click();
      await settle([card]);
      const option = $$(card, '.todo-edit-row dialog[data-menu="date"] .layout-menu-row').find(
        (each) => text(each.querySelector('.layout-menu-label')) === choice,
      )!;
      await tap(card, option);
    } else await type(card, title(card), 'Check the porch again');

    await key(card, title(card), 'Enter');
    expect(updates(at)).toEqual([{ item: 's1', ...change }]);
  });

  it('saves only what changed, once, on Return in the title, focus back on the row', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'p1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Call the plumber today');
    await key(card, title(card), 'Enter');
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([{ item: 'p1', rename: 'Call the plumber today' }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(card.shadowRoot!.activeElement).toBe(
      row(card, CHORES, 'p1')!.querySelector('.todo-body'),
    );
  });

  it('saves the notes and a date, and starts a line on Return in the notes', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    const box = notesField(card)!;
    const ev = await key(card, box, 'Enter');
    expect(ev.defaultPrevented).toBe(false);
    expect(editRow(card)).not.toBeNull();
    await type(card, box, 'Top shelf first');
    $(card, '.todo-edit-row .todo-picker[data-picker="date"]')!.click();
    await settle([card]);
    const tomorrow = [...$$(card, '.todo-edit-row dialog[data-menu="date"] .layout-menu-row')].find(
      (each) => text(each.querySelector('.layout-menu-label')) === 'Tomorrow',
    )!;
    tomorrow.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
    await key(card, title(card), 'Enter', { ctrlKey: true });
    expect(updates(at)).toEqual([
      { item: 'd1', description: 'Top shelf first', due_date: '2026-11-21' },
    ]);
  });

  it('saves once a press elsewhere has ended, never before, and nothing where nothing changed', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await pressOutside(card, $(card, '.todo-pane-title')!);
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([]);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Dust the top shelves');
    const init = { bubbles: true, composed: true, pointerId: 8, isPrimary: true };
    const elsewhere = $(card, '.todo-pane-title')!;
    elsewhere.dispatchEvent(new PointerEvent('pointerdown', init));
    title(card).blur();
    await settle([card]);
    // Still open while the press lasts, so nothing moves under it.
    expect(editRow(card)).not.toBeNull();
    expect(updates(at)).toEqual([]);
    elsewhere.dispatchEvent(new PointerEvent('pointerup', init));
    await vi.advanceTimersByTimeAsync(PRESS_CLICK_WAIT);
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([{ item: 'd1', rename: 'Dust the top shelves' }]);
  });

  it('saves the open row as another opens, and as the destination changes', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Dust');
    await tap(card, row(card, CHORES, 'w1')!.querySelector('.todo-title')!);
    expect(updates(at)).toEqual([{ item: 'd1', rename: 'Dust' }]);
    await type(card, title(card), 'Water');
    $(card, '.todo-rail [data-at="all"]')!.click();
    await settle([card]);
    expect(updates(at)).toEqual([
      { item: 'd1', rename: 'Dust' },
      { item: 'w1', rename: 'Water' },
    ]);
  });

  it('lets the date picker borrow focus without committing an inline edit', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Something else');
    const field = $(card, '.todo-edit-row .todo-picker[data-picker="date"]')!;
    const canceled = await openInlineDatePicker(card);
    const cancel =
      canceled.shadowRoot!.querySelector<HTMLButtonElement>('.foot button:last-child')!;
    field.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: canceled }),
    );
    await pressOutside(card, cancel);
    await tap(card, cancel);
    expect([
      canceled.isConnected,
      card.shadowRoot!.activeElement,
      title(card).value,
      updates(at),
    ]).toEqual([false, field, 'Something else', []]);

    await vi.advanceTimersByTimeAsync(350);
    await tap(card, field);
    expect($(card, '.todo-edit-row dialog[data-menu="date"][open]')).toBeNull();
    expect(updates(at)).toEqual([]);
    await vi.advanceTimersByTimeAsync(150);
    await pickDatePickerDay(await openInlineDatePicker(card), '2026-11-25');
    await settle([card]);
    expect(updates(at)).toEqual([]);
    await key(card, title(card), 'Enter');
    expect(updates(at)).toEqual([{ item: 'd1', rename: 'Something else', due_date: '2026-11-25' }]);
  });

  it('discards the picker immediately when the edit is closed', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    const picker = await openInlineDatePicker(card);
    title(card).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(picker.isConnected).toBe(false);
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([]);
  });

  it('discards the picker when the server removes the to-do', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    const picker = await openInlineDatePicker(card);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'd1'),
    );
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(picker.isConnected).toBe(false);
    expect(updates(at)).toEqual([]);
  });

  it('returns focus to the replacement date pill when the server moves the edited row', async () => {
    const at = home();
    const card = await onTodos(at, 'today');
    const snapshot = (due: string) => [
      pushed('w1', 'Water the plants', { due }),
      ...CHORE_ITEMS.slice(1),
    ];
    at.fake.push(CHORES, snapshot('2026-11-20'));
    await settle([card]);
    await tap(card, row(card, CHORES, 'w1')!.querySelector('.todo-title')!);
    const old = $(card, '.todo-edit-row .todo-picker[data-picker="date"]')!;
    const picker = await openInlineDatePicker(card);
    const section = old.closest('[data-section]');
    expect(section?.getAttribute('data-section')).toBe('anyTime');

    at.fake.push(CHORES, snapshot('2026-11-19'));
    await settle([card]);
    const replacement = $(card, '.todo-edit-row .todo-picker[data-picker="date"]');
    expect(replacement?.closest('[data-section]')?.getAttribute('data-section')).toBe('overdue');
    expect(replacement?.closest('[data-section]')).not.toBe(section);
    expect(old.isConnected).toBe(false);
    expect(picker.isConnected).toBe(false);
    expect(card.shadowRoot!.activeElement).toBe(replacement);
    expect(updates(at)).toEqual([]);
  });

  it('discards everything on Escape from the row', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Something else');
    const ev = await key(card, title(card), 'Escape');
    expect(ev.defaultPrevented).toBe(true);
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([]);
    expect(text(row(card, CHORES, 'd1')!.querySelector('.todo-title'))).toBe('Dust the shelves');
  });

  it('keeps the title it had when the title was cleared, saves the rest, and says so', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'p1')!.querySelector('.todo-title')!);
    await type(card, title(card), '   ');
    await type(card, notesField(card)!, 'Kitchen sink');
    await key(card, title(card), 'Enter');
    expect(updates(at)).toEqual([{ item: 'p1', description: 'Kitchen sink' }]);
    expect(text($(card, '.todo-status'))).toBe(
      'A to-do needs a title, so Call the plumber kept its own.',
    );
  });

  it('saves its edits before the ring checks it off', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Dust it all');
    $(card, '.todo-edit-row input.todo-ring')!.click();
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([{ item: 'd1', rename: 'Dust it all' }]);
    // Not checked off while the edit holds the to-do.
    expect(
      row(card, CHORES, 'd1')!.querySelector<HTMLInputElement>('input.todo-ring')!.checked,
    ).toBe(false);
    at.fake.calls[0].resolve({ context: {} });
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((each) => (each.uid === 'd1' ? { ...each, summary: 'Dust it all' } : each)),
    );
    await vi.advanceTimersByTimeAsync(5_000);
    await settle([card]);
    expect(updates(at)).toEqual([
      { item: 'd1', rename: 'Dust it all' },
      { item: 'd1', status: 'completed' },
    ]);
  });

  it('checks it off once confirmed even where the snapshot moved its row first', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    $(card, '.todo-edit-row .todo-picker[data-picker="date"]')!.click();
    await settle([card]);
    const today = [...$$(card, '.todo-edit-row dialog[data-menu="date"] .layout-menu-row')].find(
      (each) => text(each.querySelector('.layout-menu-label')) === 'Today',
    )!;
    today.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
    $(card, '.todo-edit-row input.todo-ring')!.click();
    await settle([card]);
    expect(updates(at)).toEqual([{ item: 'd1', due_date: '2026-11-20' }]);
    // The item's push comes before the call's answer, as Home Assistant's own lists send them: the
    // row moves to the top of the list a moment before the edit is confirmed.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((each) => (each.uid === 'd1' ? { ...each, due: '2026-11-20' } : each)),
    );
    await settle([card]);
    at.fake.calls[0].resolve({ context: {} });
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(5_000);
    await settle([card]);
    expect(updates(at)).toEqual([
      { item: 'd1', due_date: '2026-11-20' },
      { item: 'd1', status: 'completed' },
    ]);
  });

  it('keeps focus on the ring a key checked off', async () => {
    const card = await onTodos(home());
    row(card, CHORES, 'd1')!.querySelector<HTMLElement>('.todo-body')!.click();
    await settle([card]);
    const ring = $<HTMLInputElement>(card, '.todo-edit-row input.todo-ring')!;
    ring.focus();
    ring.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }));
    await settle([card]);
    await vi.advanceTimersByTimeAsync(0);
    expect(editRow(card)).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(
      row(card, CHORES, 'd1')!.querySelector('input.todo-ring'),
    );
  });

  it('hands what it holds to the details through its (i), unsaved', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Dust the bookcase');
    $(card, '.todo-edit-row .todo-add-info')!.click();
    await settle([card]);
    expect(editRow(card)).toBeNull();
    expect(updates(at)).toEqual([]);
    expect(requests).toHaveLength(1);
    const element = document.createElement(requests[0].dialogTag) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(requests[0].dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    expect(
      element.shadowRoot!.querySelector<HTMLTextAreaElement>('textarea.cell.title')?.value,
    ).toBe('Dust the bookcase');
  });

  it.each([
    ['keydown', true],
    ['pointerdown', false],
  ])(
    'after a %s on its (i), leaves focus on the row the details close over: %s',
    async (event, held) => {
      const card = await onTodos(home());
      row(card, CHORES, 'd1')!.querySelector<HTMLElement>('.todo-body')!.click();
      await settle([card]);
      const more = $(card, '.todo-edit-row .todo-add-info')!;
      more.focus();
      more.dispatchEvent(new Event(event, { bubbles: true, composed: true }));
      more.click();
      await settle([card]);
      expect(requests).toHaveLength(1);
      // What has focus as the popover opens is what gets it back (`PopoverShell._returnFocus`).
      const body = row(card, CHORES, 'd1')!.querySelector('.todo-body');
      expect(card.shadowRoot!.activeElement === body).toBe(held);
    },
  );
});

describe('a row once it closed', () => {
  it('shows what it was edited to, says Saving… only once the write is slow, and settles', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Dust the hall');
    await key(card, title(card), 'Enter');
    const dust = () => row(card, CHORES, 'd1')!;
    expect(text(dust().querySelector('.todo-title'))).toBe('Dust the hall');
    expect(dust().querySelector('.todo-line-status')).toBeNull();
    await vi.advanceTimersByTimeAsync(SAVING_SHOW_MS);
    await settle([card]);
    const saving = dust().querySelector('.todo-line-status')!;
    expect(text(saving)).toBe('Saving…');
    expect(saving.classList.contains('todo-line-quiet')).toBe(true);
    at.fake.calls[0].resolve({ context: {} });
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((each) => (each.uid === 'd1' ? { ...each, summary: 'Dust the hall' } : each)),
    );
    await settle([card]);
    expect(dust().querySelector('.todo-line-status')).toBeNull();
  });

  it('says why a write was refused, and opens on what was sent when pressed', async () => {
    const at = home();
    const card = await onTodos(at);
    await tap(card, row(card, CHORES, 'd1')!.querySelector('.todo-title')!);
    await type(card, title(card), 'Dust the hall');
    await key(card, title(card), 'Enter');
    at.fake.calls[0].reject({ code: 'home_assistant_error', message: 'Nope' });
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    const dust = row(card, CHORES, 'd1')!;
    expect(text(dust.querySelector('.todo-title'))).toBe('Dust the shelves');
    const status = dust.querySelector('.todo-line-status')!;
    expect(text(status)).toBe('Not saved: Nope');
    expect(status.classList.contains('todo-line-quiet')).toBe(false);
    await tap(card, dust.querySelector('.todo-title')!);
    expect(title(card).value).toBe('Dust the hall');
  });
});

describe('All’s list cards', () => {
  it('draw a to-do’s notes in two lines at most, each cut, and edit in place', async () => {
    const at = home();
    const card = await onTodos(at, 'all');
    at.fake.push(CHORES, [
      ...CHORE_ITEMS,
      pushed('n1', 'Cover the roses', {
        description: 'Frost Thursday\n\nFleece in the shed\nAsk Ben',
      }),
    ]);
    await settle([card]);
    const roses = row(card, CHORES, 'n1')!;
    const notes = roses.querySelector('.todo-notes')!;
    expect(notes.classList.contains('todo-note-lines')).toBe(true);
    expect(
      [...notes.querySelectorAll<HTMLElement>('.todo-note-line')].map((line) => [
        line.textContent,
        line.dataset.at,
      ]),
    ).toEqual([
      ['Frost Thursday', '0'],
      ['Fleece in the shed …', '16'],
    ]);
    // Read whole, as notes that wrap are.
    expect(text(notes.querySelector('.todo-visually-hidden'))).toBe(
      'Frost Thursday Fleece in the shed Ask Ben',
    );
    await tap(card, roses.querySelector('.todo-title')!);
    expect(editRow(card)?.closest('.todo-board-card')).not.toBeNull();
    expect(notesField(card)?.value).toBe('Frost Thursday\n\nFleece in the shed\nAsk Ben');
  });

  it('cut every line to one in the stylesheet', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    expect(sheet).toContain(
      '.todo-note-line { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }',
    );
  });
});

describe('the inline editor’s look (backlog item 755)', () => {
  it('draws an open row, adding or editing, as a shade with no border and no outline', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    expect(sheet).toContain(
      '.todo-add-row.open { margin-block-end: 6px; background: var(--todo-editor-shade); }',
    );
    expect(sheet).not.toMatch(/\.todo-add-row\.open:focus-within \{ box-shadow/);
    expect(sheet).toContain(
      '--todo-editor-shade: color-mix(in srgb, var(--primary-text-color) 6%, transparent);',
    );
  });
});

describe('an open row answers in its list’s color (backlog item 758)', () => {
  const all = () => declarations(todoStyles(css).cssText);
  const RING = 'var(--calendar-card-todo-ring, var(--primary-color))';
  const find = (selector: string, property: string, at?: (rules: readonly string[]) => boolean) =>
    all().filter(
      (decl) =>
        decl.selectors.includes(selector) &&
        decl.property === property &&
        (at ? at(decl.at) : true),
    );
  const supports = (needle: string) => (rules: readonly string[]) =>
    rules.some((rule) => rule.includes(needle));
  const FREE = '.todo-add-row .todo-picker:not(.is-set):not(.is-error):not(.todo-overdue)';
  const SET = '.todo-add-row .todo-picker.is-set:not(.is-error):not(.todo-overdue)';

  it('sets its ⓘ’s wash from the list color, in the group a closed row is in', () => {
    const state = all().find(
      (decl) =>
        decl.at.length === 0 &&
        decl.property === '--calendar-card-state-color' &&
        decl.selectors.includes('.todo-row'),
    );
    expect(state?.selectors).toContain('.todo-add-row');
    expect(state?.value).toBe('var(--calendar-card-todo-ring, var(--ha-ripple-hover-color))');
    const plain = all().find(
      (decl) =>
        decl.at.some((rule) => rule.startsWith('@supports not')) &&
        decl.property === '--calendar-card-wash-hover' &&
        decl.selectors.includes('.todo-row'),
    );
    expect(plain?.selectors).toContain('.todo-add-row');
  });

  it('steps its date and time buttons over the toolbar fill by that wash', () => {
    for (const [property, wash] of [
      ['--calendar-card-toolbar-step-hover', 'var(--calendar-card-wash-hover)'],
      ['--calendar-card-toolbar-step-pressed', 'var(--calendar-card-wash-pressed)'],
    ]) {
      const own = find('.todo-add-row .todo-picker', property);
      expect(
        own.map((decl) => decl.value),
        property,
      ).toEqual([wash]);
      // Before the overdue group's own step at the same specificity, so a past date keeps its color.
      const overdue = find('.todo-picker.todo-overdue', property);
      expect(overdue.length, property).toBe(1);
      expect(own[0].index, property).toBeLessThan(overdue[0].index);
    }
  });

  it('tints a button with nothing chosen at 14% and a chosen one at 16%, never an error or a past date', () => {
    const tight = (value: string) => value.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
    const mix = (share: number) =>
      `color-mix(in srgb, ${RING} ${share}%, var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.12)))`;
    const free = find(FREE, 'background-color', supports('color-mix(in srgb'));
    expect(free.map((decl) => tight(decl.value))).toEqual([mix(14)]);
    const set = find(SET, '--todo-selected', supports('color-mix(in srgb'));
    expect(set.map((decl) => tight(decl.value))).toEqual([mix(16)]);
  });

  it('inks a chosen button from the color’s hue, and rings an open menu in the color', () => {
    const ink = find(SET, '--todo-chosen-ink');
    expect(ink.length).toBe(2);
    for (const decl of ink) expect(decl.value).toContain(RING);
    const ring = find(
      '.todo-add-row .todo-picker[aria-expanded="true"]'.replace(/"/g, "'"),
      'box-shadow',
    );
    expect(ring.map((decl) => decl.value)).toEqual([`inset 0 0 0 1.5px ${RING}`]);
  });

  it('gives a past date its overdue fill rather than inheriting the primary-blue selected fill', () => {
    const fill = find('.todo-picker.todo-overdue', '--todo-selected');
    expect(fill).toHaveLength(1);
    expect(fill[0].at).toEqual(['@supports (color: color-mix(in srgb, red, blue))']);
    expect(fill[0].value.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')).toBe(
      'color-mix(in srgb, var(--calendar-card-state-color) 16%, var(--calendar-card-toolbar-fill, transparent))',
    );
    expect(find('.todo-picker.todo-overdue', 'color').map((decl) => decl.value)).toEqual([
      'var(--calendar-card-todo-overdue, var(--todo-overdue-ink))',
    ]);
  });

  it('rings a past date’s open menu in its overdue accent after the list-colored ring', () => {
    const ring = find(".todo-picker.todo-overdue[aria-expanded='true']", 'box-shadow');
    expect(ring.map((decl) => decl.value)).toEqual([
      'inset 0 0 0 1.5px var(--calendar-card-state-color)',
    ]);
    const ordinary = find(".todo-add-row .todo-picker[aria-expanded='true']", 'box-shadow');
    expect(ring[0].index).toBeGreaterThan(ordinary[0].index);
  });
});

describe('Remove completed in a red pill (backlog item 758)', () => {
  const all = () => declarations(todoStyles(css).cssText);
  const rule = (selector: string, property: string) =>
    all()
      .filter((decl) => decl.selectors.includes(selector) && decl.property === property)
      .map((decl) => decl.value);

  it('is white on #c62828, 5.62:1, whatever the theme’s error color is', () => {
    expect(rule('.todo-button.todo-danger', 'background')).toEqual(['#c62828']);
    expect(rule('.todo-button.todo-danger', 'color')).toEqual(['#fff']);
    // Darker under the pointer and a press: a lighter step would fall under 4.5:1 with white.
    expect(rule('.todo-button.todo-danger:not([disabled]):hover', 'background')).toEqual([
      '#b22424',
    ]);
    expect(rule('.todo-button.todo-danger:not([disabled]):active', 'background')).toEqual([
      '#9e2020',
    ]);
    const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = (hex: string) =>
      [1, 3, 5]
        .map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    for (const background of ['#c62828', '#b22424', '#9e2020']) {
      expect(1.05 / (lum(background) + 0.05), background).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Cancel in words (backlog item 757)', () => {
  // Worked out from the stylesheet's own mixes, over Home Assistant's default themes: Cancel's ink
  // on the open row's shade and on the Clear question's tint, each over the card.
  const all = () => declarations(todoStyles(css).cssText);
  const base = (property: string) =>
    all().find(
      (decl) =>
        decl.at.length === 0 &&
        decl.selectors.includes('.todo-surface') &&
        decl.property === property,
    )?.value;
  const hex = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = (rgb: number[]) =>
    rgb.reduce((sum, c, i) => sum + lin(c / 255) * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: number[], b: number[]) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  const mix = (a: number[], share: number, b: number[]) =>
    a.map((c, i) => c * share + b[i] * (1 - share));
  const THEMES = {
    light: { secondary: '#727272', text: '#212121', card: '#ffffff' },
    dark: { secondary: '#9b9b9b', text: '#e1e1e1', card: '#1c1c1c' },
  };

  it('draws the add row’s Cancel and the Clear question’s Cancel in one ink, words alone', () => {
    const color = (selector: string) =>
      all().filter((decl) => decl.selectors.includes(selector) && decl.property === 'color');
    expect(color('.todo-add-cancel').map((decl) => decl.value)).toEqual(['var(--todo-cancel-ink)']);
    const confirm = all().filter((decl) =>
      decl.selectors.includes('.todo-button.todo-confirm-cancel'),
    );
    expect(confirm.map((decl) => `${decl.property}: ${decl.value}`)).toEqual([
      'background: transparent',
      'margin-inline-start: -12px',
      'color: var(--todo-cancel-ink)',
    ]);
    // No fill under the pointer or a press, which a filled button's state rules would give it, so
    // its dimmer words keep their contrast; the add row's Cancel has none to begin with.
    const states = all().filter(
      (decl) =>
        decl.property.startsWith('background') &&
        decl.selectors.some((selector) =>
          /todo-(?:confirm|add)-cancel.*:(?:hover|active)/.test(selector),
        ),
    );
    expect(states.map((decl) => decl.value)).toEqual(['transparent']);
    expect(states[0].selectors).toEqual([
      '.todo-button.todo-confirm-cancel',
      '.todo-button.todo-confirm-cancel:not([disabled]):hover',
      '.todo-button.todo-confirm-cancel:not([disabled]):active',
    ]);
  });

  it('reads at 4.5:1 on the shade and the tint, where the secondary ink alone read 4.3:1', () => {
    const ink =
      /^color-mix\(\s*in srgb, var\(--secondary-text-color\) (\d+)%, var\(--primary-text-color\)\s*\)$/.exec(
        base('--todo-cancel-ink') ?? '',
      );
    const shade = /^color-mix\(\s*in srgb, var\(--primary-text-color\) (\d+)%, transparent\s*\)$/;
    const editor = shade.exec(base('--todo-editor-shade') ?? '');
    const tint = shade.exec(base('--todo-tint') ?? '');
    expect([ink, editor, tint].every(Boolean)).toBe(true);
    for (const theme of Object.values(THEMES)) {
      const [secondary, text, card] = [theme.secondary, theme.text, theme.card].map(hex);
      const cancel = mix(secondary, Number(ink![1]) / 100, text);
      for (const ground of [editor, tint].map((found) =>
        mix(text, Number(found![1]) / 100, card),
      )) {
        expect(ratio(cancel, ground)).toBeGreaterThanOrEqual(4.5);
        // Still a step back from the text, so it reads as the quieter choice.
        expect(ratio(cancel, ground)).toBeLessThan(ratio(text, ground));
      }
    }
  });
});

describe('Done, on a touch screen’s open row', () => {
  it('is Clear’s word, drawn by Clear’s own rules: font, size, weight, ink and pill', () => {
    const all = declarations(todoStyles(css).cssText);
    const clear = all.filter((decl) =>
      decl.selectors.some((selector) => /\.todo-clear(?![-\w])/.test(selector)),
    );
    expect(clear.length).toBeGreaterThan(10);
    // Every rule that draws Clear, save its disabled state, draws Done in the same declaration.
    for (const decl of clear) {
      for (const selector of decl.selectors) {
        if (
          !/\.todo-clear(?![-\w])/.test(selector) ||
          /^\.todo-clear\[disabled\]$/.test(selector)
        ) {
          continue;
        }
        expect(decl.selectors, `${selector} { ${decl.property} }`).toContain(
          selector.replace(/\.todo-clear(?![-\w])/, '.todo-edit-done'),
        );
      }
    }
    // And nothing draws Done that does not draw Clear, but less room either side of its word.
    const own = all.filter(
      (decl) =>
        decl.selectors.some((selector) => selector.includes('.todo-edit-done')) &&
        !decl.selectors.some((selector) => /\.todo-clear(?![-\w])/.test(selector)),
    );
    expect(
      own.map((decl) => `${decl.selectors.join(', ')} { ${decl.property}: ${decl.value} }`),
    ).toEqual(['.todo-edit-done { padding-inline: 4px }']);
    const font = (selector: string, property: string) =>
      all.find((decl) => decl.selectors.includes(selector) && decl.property === property)?.value;
    for (const property of ['font', 'font-weight', 'color', 'min-block-size']) {
      expect(font('.todo-edit-done', property), property).toBe(font('.todo-clear', property));
    }
  });
});

describe('what an edit sends (`edit.ts`)', () => {
  const opened = {
    title: 'Call the plumber',
    notes: 'Kitchen sink',
    due: draftOf({ kind: 'none' }, new Date()),
  };

  it('sends only what differs from the to-do as the row opened', () => {
    expect(editChange(opened, { ...opened }, undefined, { kind: 'none' }, true)).toEqual({
      change: {},
      titleKept: false,
    });
    expect(
      editChange(opened, { ...opened, title: ' Call Ben ' }, undefined, { kind: 'none' }, true),
    ).toEqual({ change: { summary: 'Call Ben' }, titleKept: false });
    // Notes a list does not keep are never sent; cleared ones go as null.
    expect(
      editChange(opened, { ...opened, notes: '' }, undefined, { kind: 'none' }, false),
    ).toEqual({
      change: {},
      titleKept: false,
    });
    expect(
      editChange(opened, { ...opened, notes: ' ' }, undefined, { kind: 'none' }, true),
    ).toEqual({
      change: { description: null },
      titleKept: false,
    });
  });

  it('keeps a cleared title and a due the list cannot keep as they were', () => {
    expect(
      editChange(opened, { ...opened, title: '', notes: 'Bathroom' }, null, { kind: 'none' }, true),
    ).toEqual({ change: { description: 'Bathroom' }, titleKept: true });
  });

  it('reads a key’s press as the title’s end', () => {
    expect(pressedPart(new MouseEvent('click', { detail: 0 }), true, titleDirection)).toEqual({
      kind: 'end',
    });
    expect(pressedPart(undefined, true, titleDirection)).toEqual({ kind: 'end' });
  });
});

describe('a web address in a to-do’s notes', () => {
  const HREF = 'https://example.org/tap?size=1&kind=2';
  const NOTES = `Ask first.\nSee ${HREF}, then call`;

  /** The To-dos view with the address in the plumber's notes, and in a done and a locked one's. */
  async function linked(destination?: string) {
    const at = home();
    const card = await onTodos(at, destination);
    // Followed, a link would load the page it names here.
    const stay = (ev: Event) =>
      (ev.composedPath()[0] as Element).closest('a') && ev.preventDefault();
    card.addEventListener('click', stay, { capture: true });
    at.fake.push(CHORES, [
      CHORE_ITEMS[0],
      pushed('p1', 'Call the plumber', { description: NOTES }),
      pushed('d1', 'Dust the shelves'),
      pushed('c1', 'Clean the windows', { status: 'completed', description: NOTES }),
    ]);
    at.fake.push(LOCKED, [pushed('l1', 'Read the meter', { description: NOTES })]);
    await settle([card]);
    return { at, card };
  }

  const linksIn = (element: Element | null) => [
    ...element!.querySelectorAll<HTMLAnchorElement>('.todo-notes a'),
  ];

  it('is a link of its own on every page that draws the notes, whose words stay as written', async () => {
    for (const [destination, list, uid] of [
      [`list:${CHORES}`, CHORES, 'p1'],
      ['completed', CHORES, 'c1'],
      [`list:${LOCKED}`, LOCKED, 'l1'],
      ['all', CHORES, 'p1'],
    ]) {
      const { card } = await linked(destination);
      const drawn = row(card, list, uid)!;
      const [link, ...more] = linksIn(drawn);
      expect(more, destination).toEqual([]);
      expect(link.textContent, destination).toBe(HREF);
      expect(['href', 'target', 'rel', 'draggable'].map((name) => link.getAttribute(name))).toEqual(
        [HREF, '_blank', 'noopener noreferrer', 'false'],
      );
      // No link stands in a button, where neither the keyboard nor a screen reader finds it; and
      // the button before it still opens the row.
      expect(link.closest('button'), destination).toBeNull();
      const button = drawn.querySelector('button.todo-press')!;
      expect(button.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(button.getAttribute('aria-label'), destination).toContain(
        drawn.querySelector('.todo-title')!.textContent!.trim(),
      );
      // The notes are read once as its description, wherever their lines are cut.
      const root = drawn.getRootNode() as ShadowRoot;
      const said = button
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => root.getElementById(id)!.textContent);
      expect(
        said.filter((each) => each === NOTES),
        destination,
      ).toHaveLength(1);
      card.remove();
    }
  });

  it('leaves a row without one the button it is', async () => {
    const { card } = await linked();
    const plain = row(card, CHORES, 'd1')!;
    expect(plain.querySelector('.todo-press')).toBeNull();
    expect(plain.querySelector('.todo-body')!.localName).toBe('button');
  });

  it('fades beside the (i) on its title’s line alone, wherever that moves under the focus', async () => {
    const { at, card } = await linked();
    const media = vi.spyOn(window, 'matchMedia');
    media.mockReturnValue({ matches: true } as MediaQueryList);
    const told = new Map<Element, () => void>();
    const Real = window.ResizeObserver;
    window.ResizeObserver = class {
      constructor(private readonly _told: () => void) {}
      observe(element: Element) {
        told.set(element, this._told);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    let end = 0;
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    rects.mockImplementation(function (this: Element) {
      return new DOMRect(0, 0, 100, this.matches('.todo-title') ? end : 44);
    });
    onTestFinished(() => {
      media.mockRestore();
      rects.mockRestore();
      window.ResizeObserver = Real;
    });
    const body = (uid: string) =>
      row(card, CHORES, uid)!.querySelector<HTMLElement>('.todo-body, .todo-press')!;
    const laidOut = (uid: string, at: number) => {
      end = at;
      told.get(row(card, CHORES, uid)!.querySelector('.todo-title')!)?.();
      return row(card, CHORES, uid)!
        .querySelector<HTMLElement>('.todo-body')!
        .style.getPropertyValue('--todo-fade-until');
    };
    // One without notes gets them, then a link among them, the focus resting on it.
    body('d1').focus();
    expect(laidOut('d1', 30)).toBe('30px');
    for (const [description, height] of [
      ['Use the side entrance', 23],
      [`See ${HREF}`, 24],
    ] as const) {
      at.fake.push(CHORES, [pushed('d1', 'Dust the shelves', { description })]);
      await settle([card]);
      expect(laidOut('d1', height), description).toBe(`${height}px`);
    }
    // Escape gives the focus back while the row still closes, and its title moves on.
    at.fake.push(CHORES, [pushed('d1', 'Dust the shelves')]);
    await settle([card]);
    await tap(card, body('d1'));
    await key(card, editRow(card)!.querySelector('textarea')!, 'Escape');
    expect(card.shadowRoot!.activeElement).toBe(body('d1'));
    expect(laidOut('d1', 20)).toBe('20px');
    expect(laidOut('d1', 30)).toBe('30px');
  });

  it('takes a press for itself, while one beside it edits the row, its notes as text', async () => {
    const { at, card } = await linked();
    const drawn = () => row(card, CHORES, 'p1')!;
    await tap(card, linksIn(drawn())[0]);
    expect([editRow(card), requests, updates(at)]).toEqual([null, [], []]);
    await tap(card, drawn().querySelector('.todo-notes')!);
    expect(editRow(card)?.dataset.key).toBe(rowKey(CHORES, 'p1'));
    expect(notesField(card)!.value).toBe(NOTES);
    expect(editRow(card)!.querySelector('a')).toBeNull();
    // Closed, focus is on the row's button again.
    await key(card, notesField(card)!, 'Escape');
    expect(card.shadowRoot!.activeElement).toBe(drawn().querySelector('.todo-press'));
  });

  it('opens the details from beside it where the row is not edited in place', async () => {
    const { card } = await linked(`list:${LOCKED}`);
    const locked = row(card, LOCKED, 'l1')!;
    await tap(card, linksIn(locked)[0]);
    expect(requests).toEqual([]);
    await tap(card, locked.querySelector('.todo-title')!);
    expect(requests).toHaveLength(1);
  });

  it('lifts no row and moves none from the keyboard', async () => {
    const { at, card } = await linked();
    const link = linksIn(row(card, CHORES, 'p1'))[0];
    const init = { bubbles: true, composed: true, pointerId: 3, isPrimary: true, button: 0 };
    link.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 10 }));
    link.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 10, clientY: 60 }));
    await vi.advanceTimersByTimeAsync(1000);
    await settle([card]);
    expect($(card, '[data-dragging], .todo-drag-ghost')).toBeNull();
    link.dispatchEvent(new PointerEvent('pointerup', init));
    link.focus();
    await key(card, link, 'ArrowUp', { altKey: true });
    await key(card, link, ' ');
    expect(at.fake.calls).toEqual([]);
  });

  it('keeps its focus as the row is drawn anew', async () => {
    const { at, card } = await linked();
    linksIn(row(card, CHORES, 'p1'))[0].focus();
    at.fake.push(CHORES, [
      pushed('p1', 'Call the plumber', { description: NOTES }),
      CHORE_ITEMS[0],
    ]);
    await settle([card]);
    expect(card.shadowRoot!.activeElement).toBe(linksIn(row(card, CHORES, 'p1'))[0]);
  });

  it('keeps its focus on the same address, whatever comes before it', async () => {
    const { at, card } = await linked();
    const [a, b, c] = ['a', 'b', 'c'].map((name) => `https://example.org/${name}`);
    const drawn = () => row(card, CHORES, 'p1')!;
    const held = () => card.shadowRoot!.activeElement;
    const push = async (description: string, first = false) => {
      const plumber = pushed('p1', 'Call the plumber', { description });
      at.fake.push(CHORES, first ? [plumber, CHORE_ITEMS[0]] : [CHORE_ITEMS[0], plumber]);
      await settle([card]);
    };
    await push(`See ${a} and ${b}, or ${a}`);
    linksIn(drawn())[1].focus();
    await push(`See ${a} and ${b}, or ${a}`, true);
    expect([held()?.getAttribute('href'), held()]).toEqual([b, linksIn(drawn())[1]]);
    // One put in before it takes its place in the notes, and with it the link it was.
    await push(`Not ${c}: see ${a} and ${b}, or ${a}`, true);
    expect([held()?.getAttribute('href'), held()]).toEqual([b, linksIn(drawn())[2]]);
    // Of two links to one address, the one it was on.
    linksIn(drawn())[3].focus();
    await push(`See ${a} and ${b}, or ${a}`);
    expect(held()).toBe(linksIn(drawn())[2]);
    // Gone, the row has it, as a row with a link and as one without.
    await push(`See ${b}`);
    expect(held()).toBe(drawn().querySelector('.todo-press'));
    linksIn(drawn())[0].focus();
    await push('Nothing to see');
    expect(held()).toBe(drawn().querySelector('button.todo-body'));
  });

  it('leaves room around it for the keyboard’s ring', () => {
    // Each box around a link cuts what stands out of it, the body by its mask.
    const all = declarations(todoStyles(css).cssText);
    const set = (selector: string, property: string) =>
      all.find((each) => each.selectors.includes(selector) && each.property === property)?.value;
    const on = '.event-link:focus-visible';
    expect(set(`.todo-notes:has(${on})`, 'overflow')).toBe('visible');
    expect(set(`.todo-note-line:has(> ${on})`, 'overflow')).toBe('visible');
    const body = `div.todo-body:has(${on})`;
    const [out, back] = ['margin-inline-start', 'padding-inline-start'].map((property) =>
      parseFloat(set(body, property)!),
    );
    expect(out).toBeLessThanOrEqual(-2);
    expect(out + back).toBe(0);
  });

  it('gives notes of more lines than are drawn the row’s width in WebKit, and no others', async () => {
    const { at, card } = await linked();
    const wide = async (lines: number, last = HREF) => {
      const description = [...Array(lines - 1).fill('Short'), last].join('\n');
      at.fake.push(CHORES, [pushed('p1', 'Call the plumber', { description })]);
      await settle([card]);
      return row(card, CHORES, 'p1')!.querySelector('.todo-text > .todo-notes-more') !== null;
    };
    expect([await wide(8), await wide(9), await wide(9, 'No address')]).toEqual([
      false,
      true,
      false,
    ]);
    const grown = declarations(todoStyles(css).cssText).filter((each) =>
      each.selectors.some((selector) => selector.includes('.todo-notes-more')),
    );
    expect(grown.map((each) => [each.at.join(), each.property, each.value])).toEqual([
      ['@supports (font: -apple-system-body)', 'flex-grow', '1'],
    ]);
  });

  it('gives the row no press that began or ended on it', async () => {
    for (const [list, uid] of [
      [CHORES, 'p1'],
      [LOCKED, 'l1'],
    ]) {
      const { card } = await linked(`list:${list}`);
      const drawn = row(card, list, uid)!;
      const link = linksIn(drawn)[0];
      const [title, notes] = ['.todo-title', '.todo-notes'].map((part) =>
        drawn.querySelector(part)!,
      );
      // A browser clicks what holds both ends of the press.
      const press = async (from: Element, to: Element, on: Element) => {
        const init = { bubbles: true, composed: true, pointerId: 4, isPrimary: true, button: 0 };
        from.dispatchEvent(new PointerEvent('pointerdown', init));
        to.dispatchEvent(new PointerEvent('pointerup', init));
        on.dispatchEvent(new MouseEvent('click', { ...init, detail: 1 }));
        await settle([card]);
        return editRow(card) !== null || requests.length > 0;
      };
      expect(await press(link, notes, notes), list).toBe(false);
      expect(await press(link, title, drawn.querySelector('.todo-body')!), list).toBe(false);
      expect(await press(notes, link, notes), list).toBe(false);
      // A press the browser took back clicks nothing, and leaves the next one, or a key's, alone.
      link.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      expect(await press(notes, notes, notes), list).toBe(true);
      card.remove();
      requests.length = 0;
    }
  });
});

describe('where a press puts the caret (`caretOffset`)', () => {
  it('counts on through a link in a line of its own, whose start says where it stands', () => {
    // A board card's second line, from the 11th character of the notes: "See ", a link, ", then".
    const element = document.createElement('span');
    element.innerHTML = '<span data-at="11">See <a>x.org</a>, then</span>';
    document.body.append(element);
    const texts = ['See ', 'x.org', ', then'];
    const starts = [0, 4, 9];
    const read = vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Range,
    ) {
      const at = starts[texts.indexOf((this.startContainer as Text).data)] + this.startOffset;
      return new DOMRect(at * 10, 0, 10, 20);
    });
    onTestFinished(() => read.mockRestore());
    const press = (x: number) => caretOffset(element, x, 10, titleDirection);
    expect([press(12), press(112), press(148)]).toEqual([12, 22, 26]);
  });

  /**
   * Lays a text out as a browser draws it, each character 10px wide and each line 20px tall. Every
   * line lists the places in the text it draws, from left to right.
   */
  function drawn(text: string, lines: number[][], breaks: Record<number, [number, number]> = {}) {
    const element = document.createElement('span');
    element.style.unicodeBidi = 'plaintext';
    element.textContent = text;
    document.body.append(element);
    const boxes = new Map<number, DOMRect>();
    lines.forEach((places, row) =>
      places.forEach((place, column) =>
        boxes.set(place, new DOMRect(column * 10, row * 20, 10, 20)),
      ),
    );
    for (const [place, [x, row]] of Object.entries(breaks)) {
      boxes.set(Number(place), new DOMRect(x, row * 20, 0, 20));
    }
    const read = vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Range,
    ) {
      return boxes.get(this.startOffset) ?? new DOMRect();
    });
    onTestFinished(() => read.mockRestore());
    return (x: number, row: number) => caretOffset(element, x, row * 20 + 10, titleDirection);
  }

  it('takes the side of a letter by the way its own words run, whatever the first line reads', () => {
    // "ab", then three Hebrew letters, drawn from the right.
    const press = drawn('ab\nאבג', [
      [0, 1],
      [5, 4, 3],
    ]);
    expect([press(2, 0), press(8, 0)]).toEqual([0, 1]);
    // The last letter, at the left: its left half is after it, its right half before it.
    expect([press(2, 1), press(8, 1), press(28, 1)]).toEqual([6, 5, 3]);
  });

  it('reads an English word in a Hebrew line from the left', () => {
    const press = drawn('אב cd', [[3, 4, 2, 1, 0]]);
    expect([press(2, 0), press(8, 0), press(18, 0)]).toEqual([3, 4, 5]);
    expect([press(32, 0), press(38, 0)]).toEqual([2, 1]);
  });

  it('reads a letter or a digit that stands alone in a Hebrew line from the left', () => {
    for (const alone of ['A', '5']) {
      const press = drawn(`אב ${alone} גד`, [[6, 5, 4, 3, 2, 1, 0]]);
      expect([press(32, 0), press(38, 0)], alone).toEqual([3, 4]);
    }
  });

  it('puts it at either side of an emoji or an accented letter, never inside', () => {
    // Every unit of one of these has the whole character's box, as a browser gives it.
    const bread = drawn('אב 🍞 גד', [[7, 6, 5, 3, 2, 1, 0]], { 4: [30, 0] });
    expect([bread(32, 0), bread(38, 0)]).toEqual([5, 3]);
    const plain = drawn('a 🍞 b', [[0, 1, 2, 4, 5]], { 3: [20, 0] });
    expect([plain(22, 0), plain(28, 0)]).toEqual([2, 4]);
    for (const one of ['👩‍👧', '👨‍👩‍👧', '🇩🇪', '👋🏽', '❤️', '1️⃣']) {
      const press = drawn(one, [[0]]);
      expect([press(2, 0), press(8, 0)], one).toEqual([0, one.length]);
    }
    expect(drawn('cafe\u0301', [[0, 1, 2, 3]], { 4: [40, 0] })(38, 0)).toBe(5);
  });

  it('means the start or the end of the line for a press beside it, by the way the line runs', () => {
    const press = drawn(
      'ab אב\nגד\nab',
      [
        [0, 1, 2, 4, 3],
        [7, 6],
        [9, 10],
      ],
      { 5: [50, 0], 8: [0, 1] },
    );
    expect(press(200, 0)).toBe(5);
    expect([press(200, 1), press(-5, 1)]).toEqual([6, 8]);
    expect([press(200, 2), press(-5, 2)]).toEqual([11, 9]);
  });

  it('stays on the line pressed: before its break, on a blank one, and before the space it wraps at', () => {
    // WebKit gives a line break a box at its line's end, where Chromium gives it none there.
    const press = drawn('ab\n\ncd ef', [[0, 1], [], [4, 5, 6], [7, 8]], { 2: [20, 0], 3: [0, 1] });
    expect(press(200, 0)).toBe(2);
    expect(press(200, 1)).toBe(3);
    expect([press(200, 2), press(28, 2)]).toEqual([6, 6]);
    expect(press(200, 3)).toBe(9);
    // On the pixel two lines share, too: the letter found first says which line it is.
    expect(press(200, 2.5)).toBe(6);
    // One that ends the notes has nothing after it.
    expect(drawn('ab\n', [[0, 1]], { 2: [20, 0] })(200, 0)).toBe(2);
  });
});
