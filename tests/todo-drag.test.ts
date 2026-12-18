/**
 * Drag and drop for to-dos (backlog item 460): where a drop lands in a list's own order, the
 * reorder write through `todo/item/move`, the keyboard's grab, a pointer's drag within a run and
 * onto another list, a finger's hold, and what a list without bit 8 offers. The order and the
 * write against the real store and coordinator; the rest on a real card, with a fake Home
 * Assistant that records every `todo/item/move`.
 */

import { type MockInstance, afterEach, describe, expect, it, vi } from 'vitest';

import { choiceAt } from './helpers/choice';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import {
  $,
  CHORES,
  type Card,
  type Home,
  INBOX,
  LIST_CARD,
  MILK,
  REPAIRS,
  SHOPPING,
  adds,
  home,
  key,
  mount,
  removes,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import { HOLD_MS, attachDrag } from '../src/todos/drag';
import { type ListModel, type RowModel, buildModel, openRows } from '../src/todos/model';
import { CONFIRM_TIMEOUT } from '../src/todos/ops';
import {
  applyMoves,
  canReorder,
  inOrder,
  losslessPayload,
  previousFor,
  reorders,
} from '../src/todos/reorder';
import { createTodoStore } from '../src/todos/store';
import { reorderWrite } from '../src/todos/writes';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

/**
 * A list's model as the card builds it, from items pushed through a store.
 *
 * @param items - The items, as Home Assistant pushes them
 * @param mask - The list's feature bits
 * @param lock - The `todos:` lock
 * @returns The list and its open rows
 */
async function listOf(
  items: unknown[],
  mask = 127,
  lock: { allow_edit?: boolean } = {},
): Promise<{ list: ListModel; rows: RowModel[] }> {
  const fake = fakeTodoHass({
    lists: { [CHORES]: { state: '1', attributes: { supported_features: mask } } },
  });
  const consumer = createTodoStore({ warn: vi.fn(), error: vi.fn(), debug: vi.fn() }).consume(
    () => {},
  );
  consumer.update(fake.hass, [CHORES]);
  await vi.advanceTimersByTimeAsync(0);
  fake.push(CHORES, items);
  const model = buildModel({
    lists: [{ entity: CHORES, show_in_calendar: true } as never],
    todos: { allow_edit: true, allow_delete: true, ...lock } as never,
    consumer,
    hass: fake.hass,
    now: Date.now(),
    calendarColors: [],
  });
  const list = model.lists[0];
  return { list, rows: openRows(list, new Map()) };
}

describe('where a drop lands', () => {
  // The list's own order: an undated one, a dated one, two more undated, a completed one.
  const ORDER = ['u1', 't1', 'u2', 'c1', 'u3'];
  const RUN = ['u1', 'u2', 'u3'];

  it('lands after the last of the others, or right before the row it is dropped above', () => {
    // Dropped last: after the last undated row.
    expect(previousFor(ORDER, 'u1', RUN, 2)).toBe('u3');
    // Dropped above u3: after what precedes u3 in the list, the completed one included.
    expect(previousFor(ORDER, 'u1', RUN, 1)).toBe('c1');
    // Dropped above u1, which leads the list: first.
    expect(previousFor(ORDER, 'u3', RUN, 0)).toBeNull();
    // Dropped above u2: after the dated one, which the run never draws.
    expect(previousFor(ORDER, 'u3', RUN, 1)).toBe('t1');
  });

  it('sends nothing where it lands where it is, or the run is it alone', () => {
    expect(previousFor(ORDER, 'u2', RUN, 1)).toBeUndefined();
    expect(previousFor(ORDER, 'u1', RUN, 0)).toBeUndefined();
    expect(previousFor(ORDER, 'u1', ['u1'], 0)).toBeUndefined();
    expect(previousFor(ORDER, 'gone', RUN, 0)).toBeUndefined();
  });

  it('applies moves as Home Assistant does, in the order sent', () => {
    expect(applyMoves(ORDER, [{ uid: 'u3', previous: null }])).toEqual([
      'u3',
      'u1',
      't1',
      'u2',
      'c1',
    ]);
    expect(
      applyMoves(ORDER, [
        { uid: 'u3', previous: null },
        { uid: 'u1', previous: 'c1' },
      ]),
    ).toEqual(['u3', 't1', 'u2', 'c1', 'u1']);
    // A move naming an item no longer there changes nothing.
    expect(applyMoves(ORDER, [{ uid: 'u1', previous: 'gone' }])).toEqual(ORDER);
  });

  it('draws a pending order on the undated rows only, the dated ones leading as they did', async () => {
    const { rows } = await listOf([
      pushed('u1', 'Dust'),
      pushed('t1', 'Bins out', { due: '2026-11-22' }),
      pushed('u2', 'Vacuum'),
      pushed('u3', 'Laundry'),
    ]);
    expect(rows.map((row) => row.item.uid)).toEqual(['t1', 'u1', 'u2', 'u3']);
    expect(inOrder(rows, ['u3', 't1', 'u1', 'u2']).map((row) => row.item.uid)).toEqual([
      't1',
      'u3',
      'u1',
      'u2',
    ]);
  });
});

describe('which rows reorder', () => {
  const ITEMS = [
    pushed('u1', 'Dust'),
    pushed('t1', 'Bins out', { due: '2026-11-22' }),
    pushed('u2', 'Vacuum'),
  ];

  it('an undated open row of a writable list with bit 8, the lock allowing edits', async () => {
    const { list, rows } = await listOf(ITEMS);
    expect(rows.map((row) => [row.item.uid, canReorder(list, row, { allow_edit: true })])).toEqual([
      ['t1', false],
      ['u1', true],
      ['u2', true],
    ]);
    expect(reorders(list, { allow_edit: false })).toBe(false);
  });

  it('none without bit 8, nor where an item has no uid of its own, nor one a title repeats', async () => {
    expect(reorders((await listOf(ITEMS, 127 - 8)).list, { allow_edit: true })).toBe(false);
    expect(
      reorders((await listOf([...ITEMS, pushed(null, 'No uid')])).list, { allow_edit: true }),
    ).toBe(false);
    const titled = await listOf([...ITEMS, pushed('x1', 'u2')]);
    const u2 = titled.rows.find((row) => row.item.uid === 'u2')!;
    expect(canReorder(titled.list, u2, { allow_edit: true })).toBe(false);
  });
});

describe('a drop onto a list moving at once', () => {
  it('only where the list keeps everything the to-do holds', async () => {
    const { rows } = await listOf([
      pushed('a', 'Plain'),
      pushed('b', 'Dated', { due: '2026-11-22' }),
      pushed('c', 'Timed', { due: '2026-11-22T18:30:00+00:00' }),
      pushed('d', 'Noted', { description: 'Twice a week' }),
    ]);
    const target = (mask: number) => ({ mask }) as ListModel;
    const keeps = (mask: number) =>
      rows
        .slice()
        .sort((x, y) => x.item.summary.localeCompare(y.item.summary))
        .map((row) => [row.item.summary, !!losslessPayload(row, target(mask))]);
    // Everything.
    expect(keeps(127)).toEqual([
      ['Dated', true],
      ['Noted', true],
      ['Plain', true],
      ['Timed', true],
    ]);
    // Titles alone (Shopping, 15).
    expect(keeps(15)).toEqual([
      ['Dated', false],
      ['Noted', false],
      ['Plain', true],
      ['Timed', false],
    ]);
    // Dates and notes without times (95); a time required (103).
    expect(keeps(95)).toEqual([
      ['Dated', true],
      ['Noted', true],
      ['Plain', true],
      ['Timed', false],
    ]);
    expect(keeps(103)).toEqual([
      ['Dated', false],
      ['Noted', true],
      ['Plain', true],
      ['Timed', true],
    ]);
  });
});

describe('the reorder write', () => {
  /** A card's store holding Chores, delivered, through `callWS` or the connection. */
  async function store(mask = 127, callWS = true) {
    const fake = fakeTodoHass({
      lists: { [CHORES]: { state: '3', attributes: { supported_features: mask } } },
      callWS,
    });
    const card = createTodoStore({ warn: vi.fn(), error: vi.fn(), debug: vi.fn() }).consume(
      () => {},
    );
    card.update(fake.hass, [CHORES]);
    await vi.advanceTimersByTimeAsync(0);
    const items = [pushed('u1', 'Dust'), pushed('u2', 'Vacuum'), pushed('u3', 'Laundry')];
    fake.push(CHORES, items);
    const read = () => card.list(CHORES)?.items ?? [];
    return { fake, ops: card.ops!, items, read };
  }

  it('sends todo/item/move with the uid it follows, or none for first', async () => {
    for (const callWS of [true, false]) {
      const { fake, ops, items, read } = await store(127, callWS);
      ops.start(reorderWrite(CHORES, 'u3', 'u1', read, () => null));
      await vi.advanceTimersByTimeAsync(0);
      expect(fake.calls[0].message).toEqual({
        type: 'todo/item/move',
        entity_id: CHORES,
        uid: 'u3',
        previous_uid: 'u1',
      });
      fake.calls[0].resolve();
      fake.push(CHORES, [items[0], items[2], items[1]]);
      await vi.advanceTimersByTimeAsync(0);
      ops.start(reorderWrite(CHORES, 'u2', null, read, () => null));
      await vi.advanceTimersByTimeAsync(0);
      expect(fake.calls[1].message).toEqual({
        type: 'todo/item/move',
        entity_id: CHORES,
        uid: 'u2',
      });
    }
  });

  it('is confirmed only by a snapshot with the item right after the one it follows', async () => {
    const { fake, ops, items, read } = await store();
    const op = ops.start(reorderWrite(CHORES, 'u3', 'u1', read, () => null));
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[0].resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(op.outcome).toBe('acknowledged');
    // A snapshot where nothing moved confirms nothing.
    fake.push(CHORES, items);
    await vi.advanceTimersByTimeAsync(0);
    expect(op.outcome).toBe('acknowledged');
    fake.push(CHORES, [items[0], items[2], items[1]]);
    await vi.advanceTimersByTimeAsync(0);
    expect(op.outcome).toBe('confirmed');
    // First: confirmed with it at the top, and not otherwise.
    const first = ops.start(reorderWrite(CHORES, 'u2', null, read, () => null));
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[1].resolve();
    fake.push(CHORES, [items[1], items[0], items[2]]);
    await vi.advanceTimersByTimeAsync(0);
    expect(first.outcome).toBe('confirmed');
    // Unconfirmed once the wait for a snapshot runs out.
    const late = ops.start(reorderWrite(CHORES, 'u1', 'u3', read, () => null));
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[2].resolve();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(late.outcome).toBe('unconfirmed');
  });

  it('sends one reorder of a list at a time, from any card, the next once it settles', async () => {
    const { fake, ops, items, read } = await store();
    const first = ops.start(reorderWrite(CHORES, 'u3', null, read, () => null));
    // Another item, as another card on the page would move it meanwhile.
    const second = ops.start(reorderWrite(CHORES, 'u2', null, read, () => null));
    expect(second.outcome).toBe('busy');
    expect(ops.reordering(CHORES)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.calls).toHaveLength(1);
    fake.calls[0].resolve();
    fake.push(CHORES, [items[2], items[0], items[1]]);
    await vi.advanceTimersByTimeAsync(0);
    expect(first.outcome).toBe('confirmed');
    expect(ops.reordering(CHORES)).toBe(false);
    ops.start(reorderWrite(CHORES, 'u2', null, read, () => null));
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.calls.map((call) => call.message.uid)).toEqual(['u3', 'u2']);
    // A refusal lets the list go too, and so does a write that could not start.
    fake.calls[1].reject({ code: 'failed', message: 'No' });
    await vi.advanceTimersByTimeAsync(0);
    expect(ops.reordering(CHORES)).toBe(false);
    ops.start(reorderWrite(CHORES, 'u1', 'gone', read, () => null));
    expect(ops.reordering(CHORES)).toBe(false);
  });

  it('sends nothing without bit 8, nor after an item it follows that has gone', async () => {
    const without = await store(127 - 8);
    const op = without.ops.start(reorderWrite(CHORES, 'u3', 'u1', without.read, () => null));
    expect([op.outcome, op.reason]).toEqual(['blocked', 'unsupported']);
    const gone = await store();
    const missing = gone.ops.start(reorderWrite(CHORES, 'u3', 'zz', gone.read, () => null));
    expect([missing.outcome, missing.reason]).toEqual(['blocked', 'missing']);
    // The card's own gate, as its lock withholding edits.
    const locked = gone.ops.start(reorderWrite(CHORES, 'u3', 'u1', gone.read, () => 'locked'));
    expect([locked.outcome, locked.reason]).toEqual(['blocked', 'locked']);
    await vi.advanceTimersByTimeAsync(0);
    expect([...without.fake.calls, ...gone.fake.calls]).toEqual([]);
  });
});

//-----------------------------------------------------------------------------
// ON A CARD
//-----------------------------------------------------------------------------

/** Chores: an undated one, a dated one, two more undated, then a completed one. */
const DUST = pushed('u1', 'Dust');
const BINS = pushed('t1', 'Bins out', { due: '2026-11-22' });
const VACUUM = pushed('u2', 'Vacuum');
const LAUNDRY = pushed('u3', 'Laundry');
const WINDOWS = pushed('c1', 'Clean the windows', { status: 'completed' });
const CHORES_NOW = [DUST, BINS, VACUUM, WINDOWS, LAUNDRY];
/** Inbox, which adds and deletes to-dos and has no bit 8. */
const INBOX_NOW = [pushed('i1', 'Post the letter'), pushed('i2', 'Call the plumber')];

/**
 * A card in the To-dos view on a destination, every popover it asks for recorded.
 *
 * @param destination - Where the pane is
 * @param config - Its configuration beside its lists
 * @returns The card, its Home Assistant, the popovers asked for, and a way to draw
 */
async function onTodos(destination: string, config: Record<string, unknown> = {}) {
  const at = home();
  const card = await mount({ ...LIST_CARD, ...config }, at, CHORES_NOW, INBOX_NOW);
  const dialogs: unknown[] = [];
  card.addEventListener('show-dialog', (ev) => dialogs.push((ev as CustomEvent).detail));
  $(card, '[data-view="todos"]')!.click();
  await settle([card]);
  $(card, `.todo-rail [data-at="${destination}"]`)?.click();
  await settle([card]);
  return { at, card, dialogs, draw: () => settle([card]) };
}

/** The titles a group draws, in the order shown. */
const drawn = (card: Card, group: string) =>
  [
    ...card.shadowRoot!.querySelectorAll<HTMLElement>(
      `.todo-rows[data-group="${group}"] > [data-key]`,
    ),
  ]
    .sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0))
    .map((row) => text(row.querySelector('.todo-title')));

/** A row's details button. */
const body = (card: Card, listId: string, uid: string) =>
  $(card, `[data-key="${CSS.escape(key(listId, uid))}"] > .todo-body`)!;

/** Presses a key on an element, as the keyboard does. */
const press = (element: Element, keyName: string, init: KeyboardEventInit = {}) => {
  const ev = new KeyboardEvent('keydown', {
    key: keyName,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init,
  });
  element.dispatchEvent(ev);
  return ev;
};

/** The moves the fake received. */
const moves = (at: Home) => at.fake.calls.filter((call) => call.message.type === 'todo/item/move');

describe('the keyboard', () => {
  it('reorders a dated row in Custom order against the full provider order and rolls it back on refusal', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`, {
      todos: { default_sort: 'custom' },
    });
    const group = `list:${CHORES}`;
    const bins = body(card, CHORES, 't1');
    expect(drawn(card, group)).toEqual(['Dust', 'Bins out', 'Vacuum', 'Laundry']);
    bins.focus();
    expect(press(bins, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(true);
    press(bins, 'Enter');
    await draw();
    expect(moves(at).map(({ message }) => message)).toEqual([
      { type: 'todo/item/move', entity_id: CHORES, uid: 't1', previous_uid: 'c1' },
    ]);
    expect(drawn(card, group)).toEqual(['Dust', 'Vacuum', 'Bins out', 'Laundry']);
    moves(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect(drawn(card, group)).toEqual(['Dust', 'Bins out', 'Vacuum', 'Laundry']);
    expect(card.shadowRoot!.activeElement).toBe(body(card, CHORES, 't1'));
  });

  it('does not offer a same-list keyboard reorder in Alphabetical', async () => {
    const { at, card } = await onTodos(`list:${CHORES}`, {
      todos: { default_sort: 'alphabetical' },
    });
    const dust = body(card, CHORES, 'u1');
    expect(dust.hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(press(dust, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(false);
    expect(moves(at)).toEqual([]);
  });

  it('names Alt+Arrow on the undated rows of a list with bit 8, and on no other', async () => {
    const { card } = await onTodos(`list:${CHORES}`);
    expect(
      [...card.shadowRoot!.querySelectorAll('.todo-rows > [data-key] > .todo-body')].map((each) => [
        text(each.querySelector('.todo-title')),
        each.getAttribute('aria-keyshortcuts'),
      ]),
    ).toEqual([
      ['Bins out', null],
      ['Dust', 'Alt+ArrowUp Alt+ArrowDown'],
      ['Vacuum', 'Alt+ArrowUp Alt+ArrowDown'],
      ['Laundry', 'Alt+ArrowUp Alt+ArrowDown'],
    ]);
    // Inbox has no bit 8, and Today orders by due.
    const inbox = await onTodos(`list:${INBOX}`);
    expect(inbox.card.shadowRoot!.querySelectorAll('.todo-body[aria-keyshortcuts]')).toHaveLength(
      0,
    );
    const scheduled = await onTodos('scheduled');
    expect(
      scheduled.card.shadowRoot!.querySelectorAll('.todo-body[aria-keyshortcuts]'),
    ).toHaveLength(0);
  });

  it('picks a row up, moves it, and drops it with one write, drawn before a snapshot shows it', async () => {
    const { at, card, dialogs, draw } = await onTodos(`list:${CHORES}`);
    const dust = body(card, CHORES, 'u1');
    dust.focus();
    expect(press(dust, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(true);
    await draw();
    expect(text($(card, '.todo-status'))).toBe(
      'Dust, position 3 of 4. Arrow keys move it, Space drops it, Escape puts it back.',
    );
    // Shown by CSS order, the focused button never taken out of the DOM.
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Dust', 'Laundry']);
    expect(card.shadowRoot!.activeElement).toBe(dust);
    expect($(card, '[data-grabbed] .todo-title')?.textContent).toBe('Dust');
    press(dust, 'ArrowDown');
    await draw();
    expect(text($(card, '.todo-status'))).toBe('Dust, position 4 of 4.');
    // Past the end it stays.
    press(dust, 'ArrowDown');
    expect(moves(at)).toEqual([]);
    press(dust, ' ');
    dust.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, composed: true }));
    dust.click();
    await draw();
    expect(moves(at).map((call) => call.message)).toEqual([
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u1', previous_uid: 'u3' },
    ]);
    // Drawn there at once, its button focused, and Space's release opened nothing.
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Laundry', 'Dust']);
    expect(card.shadowRoot!.activeElement).toBe(body(card, CHORES, 'u1'));
    expect(dialogs).toEqual([]);
    expect($(card, '[data-grabbed]')).toBeNull();
    // Home Assistant takes it, and its snapshot keeps it there.
    moves(at)[0].resolve();
    at.fake.push(CHORES, [BINS, VACUUM, WINDOWS, LAUNDRY, DUST]);
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Laundry', 'Dust']);
    expect($(card, '.todo-drop-notice')).toBeNull();
  });

  it('takes one reorder of a list at a time, and draws the list as Home Assistant answers it', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    const dust = body(card, CHORES, 'u1');
    dust.focus();
    press(dust, 'ArrowDown', { altKey: true });
    press(dust, 'Enter');
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Dust', 'Laundry']);
    // A second while the first is on its way goes back, unsent: worked out from the order the
    // first drew, it would land by an order Home Assistant may not have.
    const laundry = body(card, CHORES, 'u3');
    laundry.focus();
    press(laundry, 'ArrowUp', { altKey: true });
    press(laundry, 'Enter');
    await draw();
    expect(moves(at)).toHaveLength(1);
    expect(text($(card, '.todo-status'))).toBe('Laundry put back, position 4 of 4.');
    // Answered, and then a snapshot that does not show it, as another device moving Vacuum
    // meanwhile would: the list is drawn as Home Assistant has it, not as the card guessed.
    moves(at)[0].resolve();
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Dust', 'Laundry']);
    at.fake.push(CHORES, [VACUUM, DUST, BINS, WINDOWS, LAUNDRY]);
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Dust', 'Laundry']);
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Laundry', 'Dust', 'Vacuum']);
    // Until it settles no other reorder goes; once it has, one does.
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    await draw();
    expect(text($(card, '.todo-drop-notice'))).toBe('Dust: Not confirmed yet');
    const vacuum = body(card, CHORES, 'u2');
    vacuum.focus();
    press(vacuum, 'ArrowUp', { altKey: true });
    press(vacuum, 'Enter');
    await draw();
    expect(moves(at).map((call) => call.message)).toEqual([
      // Above Laundry: after the completed one that precedes it in the list.
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u1', previous_uid: 'c1' },
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u2', previous_uid: 'u3' },
    ]);
  });

  it('takes one reorder of a list at a time across two cards showing it', async () => {
    const at = home();
    const first = await mount(LIST_CARD, at, CHORES_NOW, INBOX_NOW);
    const second = await mount(LIST_CARD, at, CHORES_NOW, INBOX_NOW);
    for (const card of [first, second]) {
      $(card, '[data-view="todos"]')!.click();
      await settle([card]);
      $(card, `.todo-rail [data-at="list:${CHORES}"]`)!.click();
      await settle([card]);
    }
    const laundry = body(first, CHORES, 'u3');
    laundry.focus();
    press(laundry, 'ArrowUp', { altKey: true });
    press(laundry, 'Home');
    press(laundry, 'Enter');
    await settle([first, second]);
    const vacuum = body(second, CHORES, 'u2');
    vacuum.focus();
    press(vacuum, 'ArrowUp', { altKey: true });
    press(vacuum, 'Enter');
    await settle([first, second]);
    expect(moves(at).map((call) => call.message.uid)).toEqual(['u3']);
    expect(text($(second, '.todo-status'))).toBe('Vacuum put back, position 3 of 4.');
    moves(at)[0].resolve();
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    await settle([first, second]);
    expect(drawn(first, `list:${CHORES}`)).toEqual(['Bins out', 'Laundry', 'Dust', 'Vacuum']);
    expect(drawn(second, `list:${CHORES}`)).toEqual(['Bins out', 'Laundry', 'Dust', 'Vacuum']);
    vacuum.focus();
    press(vacuum, 'ArrowUp', { altKey: true });
    press(vacuum, 'Enter');
    await settle([first, second]);
    expect(moves(at).map((call) => call.message.uid)).toEqual(['u3', 'u2']);
  });

  it('puts a row back on Escape, or once focus leaves it, writing nothing', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    const laundry = body(card, CHORES, 'u3');
    laundry.focus();
    press(laundry, 'ArrowUp', { altKey: true });
    press(laundry, 'Home');
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Laundry', 'Dust', 'Vacuum']);
    const escape = press(laundry, 'Escape');
    await draw();
    expect(escape.defaultPrevented).toBe(true);
    expect(text($(card, '.todo-status'))).toBe('Laundry put back, position 4 of 4.');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
    expect(
      [...card.shadowRoot!.querySelectorAll<HTMLElement>('[data-key]')].map(
        (row) => row.style.order,
      ),
    ).toEqual(['', '', '', '']);
    press(laundry, 'ArrowUp', { altKey: true });
    await draw();
    expect($(card, '[data-grabbed]')).not.toBeNull();
    laundry.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }),
    );
    await draw();
    expect($(card, '[data-grabbed]')).toBeNull();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
    expect(moves(at)).toEqual([]);
  });

  it('keeps focus on a row a refusal moves back, and leaves it where the viewer took it', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    // Laundry, last, to first: drawn there, then back, each a move of its row in the DOM.
    const laundry = body(card, CHORES, 'u3');
    laundry.focus();
    press(laundry, 'ArrowUp', { altKey: true });
    press(laundry, 'Home');
    press(laundry, 'Enter');
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Laundry', 'Dust', 'Vacuum']);
    expect(card.shadowRoot!.activeElement).toBe(laundry);
    moves(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
    expect(card.shadowRoot!.activeElement).toBe(laundry);
    // Again, the viewer on Dust by the time Home Assistant refuses: focus stays there.
    press(laundry, 'ArrowUp', { altKey: true });
    press(laundry, 'Home');
    press(laundry, 'Enter');
    await draw();
    const dust = body(card, CHORES, 'u1');
    dust.focus();
    moves(at)[1].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect(card.shadowRoot!.activeElement).toBe(dust);
  });

  it('keeps focus on the control of a row a refusal moves back, its checkbox too (backlog item 643)', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    const laundry = body(card, CHORES, 'u3');
    laundry.focus();
    press(laundry, 'ArrowUp', { altKey: true });
    press(laundry, 'Home');
    press(laundry, 'Enter');
    await draw();
    const check = $(card, `[data-key="${CSS.escape(key(CHORES, 'u3'))}"] input.todo-ring`)!;
    check.focus();
    moves(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
    expect(card.shadowRoot!.activeElement).toBe(check);
  });

  it('puts a held row back once focus moves to its own checkbox (backlog item 643)', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    const laundry = body(card, CHORES, 'u3');
    laundry.focus();
    press(laundry, 'ArrowUp', { altKey: true });
    await draw();
    expect($(card, '[data-grabbed]')).not.toBeNull();
    const check = $(card, `[data-key="${CSS.escape(key(CHORES, 'u3'))}"] input.todo-ring`)!;
    laundry.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: check }),
    );
    check.focus();
    await draw();
    expect($(card, '[data-grabbed]')).toBeNull();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
    expect(moves(at)).toEqual([]);
  });

  it('puts the row back and says so where Home Assistant refuses', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    const dust = body(card, CHORES, 'u1');
    dust.focus();
    press(dust, 'ArrowDown', { altKey: true });
    press(dust, 'Enter');
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Dust', 'Laundry']);
    moves(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
    expect(text($(card, '.todo-drop-notice'))).toBe('Dust: Not saved: Refused');
    expect(text($(card, '.todo-status'))).toBe('Dust: Not saved: Refused');
    // The next press in the card takes the line away.
    $(card, '.todo-pane-body')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    await draw();
    expect($(card, '.todo-drop-notice')).toBeNull();
  });

  it('does nothing on a dated row, in a list without bit 8, or under a lock that withholds edits', async () => {
    const { at, card } = await onTodos(`list:${CHORES}`);
    expect(press(body(card, CHORES, 't1'), 'ArrowDown', { altKey: true }).defaultPrevented).toBe(
      false,
    );
    const inbox = await onTodos(`list:${INBOX}`);
    const letter = body(inbox.card, INBOX, 'i1');
    expect(press(letter, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(false);
    const locked = await onTodos(`list:${CHORES}`, { todos: { allow_edit: false } });
    expect(
      press(body(locked.card, CHORES, 'u1'), 'ArrowDown', { altKey: true }).defaultPrevented,
    ).toBe(false);
    expect(locked.card.shadowRoot!.querySelectorAll('.todo-body[aria-keyshortcuts]')).toHaveLength(
      0,
    );
    expect([...moves(at), ...moves(inbox.at), ...moves(locked.at)]).toEqual([]);
    expect(card.shadowRoot!.querySelector('[data-grabbed]')).toBeNull();
  });

  it('reorders a board card’s own rows', async () => {
    const { at, card, draw } = await onTodos('all');
    const vacuum = $(
      card,
      `.todo-rows[data-group="board:${CHORES}"] [data-key="${CSS.escape(key(CHORES, 'u2'))}"] > .todo-body`,
    )!;
    vacuum.focus();
    press(vacuum, 'ArrowUp', { altKey: true });
    press(vacuum, ' ');
    await draw();
    // First among the undated, and Dust leads the list: first.
    expect(moves(at).map((call) => call.message)).toEqual([
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u2' },
    ]);
    expect(drawn(card, `board:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Dust', 'Laundry']);
  });
});

//-----------------------------------------------------------------------------
// A POINTER
//-----------------------------------------------------------------------------

/** The layouts faked for the pointer, undone after each test. */
const spies: MockInstance[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

/**
 * Lays rows out for the pointer, which happy-dom does not: each row of a group 44 px below the
 * one before it, the group as tall as its rows, and the rail and board where a test puts them.
 *
 * @param card - The card
 * @param under - What the pointer is over, by height; null over nothing that takes a drop
 * @param pane - Where the pane that shows the rows starts and ends, by height
 * @param after - The group's room after its rows: its add row and "+N more"
 */
function layOut(
  card: Card,
  under: (y: number) => Element | null = () => null,
  pane: readonly [number, number] = [0, 600],
  after = 0,
) {
  const root = card.shadowRoot!;
  const rect = (top: number, height: number) =>
    ({
      top,
      bottom: top + height,
      left: 0,
      right: 600,
      width: 600,
      height,
      x: 0,
      y: top,
    }) as DOMRect;
  const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect');
  spies.push(spy);
  spy.mockImplementation(function (this: Element) {
    const rows = this.closest('.todo-rows');
    if (rows === this) {
      return rect(0, 44 * rows.querySelectorAll(':scope > [data-key]').length + after);
    }
    if (rows && this.matches('[data-key]')) {
      return rect(44 * [...rows.querySelectorAll(':scope > [data-key]')].indexOf(this), 44);
    }
    return this.matches('.todo-pane-body') ? rect(pane[0], pane[1] - pane[0]) : rect(0, 600);
  });
  Object.assign(root, { elementFromPoint: (_x: number, y: number) => under(y) ?? root.host });
}

/** A pointer's press, travel and release, in one go. */
async function pointer(
  card: Card,
  from: Element,
  to: { x: number; y: number },
  type: 'mouse' | 'touch' = 'mouse',
) {
  const init = {
    pointerId: 3,
    pointerType: type,
    isPrimary: true,
    button: 0,
    bubbles: true,
    composed: true,
  };
  from.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 22 }));
  if (type === 'touch') await vi.advanceTimersByTimeAsync(HOLD_MS);
  for (const step of [0.25, 0.5, 1]) {
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        ...init,
        clientX: 10 + (to.x - 10) * step,
        clientY: 22 + (to.y - 22) * step,
      }),
    );
  }
  window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: to.x, clientY: to.y }));
  from.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
  await settle([card]);
}

describe('a pointer', () => {
  it('reorders an undated row among its run, and its release opens nothing', async () => {
    const { at, card, dialogs } = await onTodos(`list:${CHORES}`);
    layOut(card);
    // Laundry, the fourth row, dropped above Dust, the second.
    await pointer(card, body(card, CHORES, 'u3'), { x: 10, y: 50 });
    expect(moves(at).map((call) => call.message)).toEqual([
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u3' },
    ]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Laundry', 'Dust', 'Vacuum']);
    expect(dialogs).toEqual([]);
    expect(
      card.shadowRoot!.querySelector('.todo-drag-ghost, [data-drop], [data-dragging]'),
    ).toBeNull();
  });

  it('lands nothing dropped on the add row after the rows (backlog item 848)', async () => {
    const { at, card } = await onTodos(`list:${CHORES}`);
    const rows = card.shadowRoot!.querySelector(`.todo-rows[data-group="list:${CHORES}"]`)!;
    const count = rows.querySelectorAll(':scope > [data-key]').length;
    const add = rows.lastElementChild!;
    expect(add.classList.contains('todo-add-row')).toBe(true);
    // The group holds the add row too, 60 px of it after the rows, its field under the pointer
    // there.
    layOut(
      card,
      (y) => (y > 44 * count ? add.querySelector('.todo-add-field') : null),
      undefined,
      60,
    );
    const init = {
      pointerId: 3,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      bubbles: true,
      composed: true,
    };
    const dust = body(card, CHORES, 'u1');
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 66 }));
    // Over the last row's lower half: a place, after Laundry.
    window.dispatchEvent(
      new PointerEvent('pointermove', { ...init, clientX: 10, clientY: 44 * count - 10 }),
    );
    expect($(card, '[data-drop="after"] .todo-title')?.textContent).toBe('Laundry');
    // On the add row's top, inside the last row's half-row margin: nowhere to drop.
    const y = 44 * count + 8;
    window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 10, clientY: y }));
    expect($(card, '[data-drop]')).toBeNull();
    window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: 10, clientY: y }));
    dust.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle([card]);
    expect(moves(at)).toEqual([]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
  });

  it('puts a row back when its run changes under it, and lands nothing by the old order', async () => {
    const { at, card, dialogs } = await onTodos(`list:${CHORES}`);
    layOut(card);
    const init = {
      pointerId: 3,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      bubbles: true,
      composed: true,
    };
    const dust = body(card, CHORES, 'u1');
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 66 }));
    // Over Laundry's upper half: Dust would land between Vacuum and Laundry.
    window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 10, clientY: 120 }));
    expect($(card, '[data-drop="before"] .todo-title')?.textContent).toBe('Laundry');
    // Another device puts Laundry first meanwhile.
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    await settle([card]);
    window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: 10, clientY: 120 }));
    dust.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle([card]);
    expect(moves(at)).toEqual([]);
    expect(dialogs).toEqual([]);
    expect($(card, '.todo-drag-ghost')).toBeNull();
  });

  it('reorders nothing while a reorder of the list is on its way', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    layOut(card);
    await pointer(card, body(card, CHORES, 'u3'), { x: 10, y: 50 });
    expect(moves(at)).toHaveLength(1);
    // Vacuum dropped above Laundry, first now, before Home Assistant answers the first.
    await pointer(card, body(card, CHORES, 'u2'), { x: 10, y: 50 });
    expect(moves(at)).toHaveLength(1);
    moves(at)[0].resolve();
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    await draw();
    await pointer(card, body(card, CHORES, 'u2'), { x: 10, y: 50 });
    expect(moves(at).map((call) => call.message.uid)).toEqual(['u3', 'u2']);
  });

  it('puts a lifted row back, and says so, when another card reorders the list first', async () => {
    const at = home();
    const cards: Card[] = [];
    for (let i = 0; i < 2; i++) {
      const card = await mount(LIST_CARD, at, CHORES_NOW, INBOX_NOW);
      $(card, '[data-view="todos"]')!.click();
      await settle([card]);
      $(card, `.todo-rail [data-at="list:${CHORES}"]`)!.click();
      await settle([card]);
      cards.push(card);
    }
    const [first, second] = cards;
    layOut(second);
    const init = {
      pointerId: 3,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      bubbles: true,
      composed: true,
    };
    // The second card lifts Dust.
    const dust = body(second, CHORES, 'u1');
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 66 }));
    window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 10, clientY: 170 }));
    expect($(second, '.todo-drag-ghost')).not.toBeNull();
    // The first sends a reorder meanwhile.
    const laundry = body(first, CHORES, 'u3');
    laundry.focus();
    press(laundry, 'ArrowUp', { altKey: true });
    press(laundry, 'Enter');
    await settle([first, second]);
    window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: 10, clientY: 170 }));
    dust.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle([first, second]);
    expect(moves(at).map((call) => call.message.uid)).toEqual(['u3']);
    expect(drawn(second, `list:${CHORES}`)).toEqual(['Bins out', 'Dust', 'Vacuum', 'Laundry']);
    expect(text($(second, '.todo-status'))).toBe('Dust put back, position 2 of 4.');
  });

  it('lands nothing outside the pane, where its rows are scrolled out of sight', async () => {
    const { at, card } = await onTodos(`list:${CHORES}`);
    // The pane shows the first two rows; Dust dropped at the height of the fourth.
    layOut(card, () => null, [0, 88]);
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 160 });
    expect(moves(at)).toEqual([]);
    // And the last two: Laundry dropped at the height of the first, scrolled above it.
    layOut(card, () => null, [88, 600]);
    await pointer(card, body(card, CHORES, 'u3'), { x: 10, y: 4 });
    expect(moves(at)).toEqual([]);
    // Inside it, the same drag lands.
    layOut(card);
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 160 });
    expect(moves(at).map((call) => call.message.uid)).toEqual(['u1']);
  });

  it('opens nothing when Escape puts a row back and the button is let go afterward', async () => {
    const { at, card, dialogs } = await onTodos(`list:${CHORES}`);
    layOut(card);
    const init = {
      pointerId: 3,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      bubbles: true,
      composed: true,
    };
    const dust = body(card, CHORES, 'u1');
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 66 }));
    window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 10, clientY: 120 }));
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    window.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect($(card, '.todo-drag-ghost')).toBeNull();
    // Let go a while later, the click its release makes opens nothing.
    await vi.advanceTimersByTimeAsync(400);
    window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: 10, clientY: 120 }));
    dust.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle([card]);
    expect(dialogs).toEqual([]);
    expect($(card, '.todo-edit-row')).toBeNull();
    expect(moves(at)).toEqual([]);
    // The next click is the row's own again: it opens the row in place (backlog item 755).
    await vi.advanceTimersByTimeAsync(0);
    dust.click();
    await settle([card]);
    expect($(card, '.todo-edit-row')).not.toBeNull();
  });

  it('drags no row of Completed, one reopened there and kept in its place included', async () => {
    const { at, card, draw } = await onTodos('completed');
    const windows = $(card, `[data-key="${CSS.escape(key(CHORES, 'c1'))}"]`)!;
    windows.querySelector<HTMLInputElement>('input.todo-ring')!.click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    await draw();
    at.fake.calls[0].resolve();
    at.fake.push(CHORES, [DUST, BINS, VACUUM, { ...WINDOWS, status: 'needs_action' }, LAUNDRY]);
    await draw();
    const reopened = $(
      card,
      `.todo-rows[data-group^="completed:"] [data-key="${CSS.escape(key(CHORES, 'c1'))}"]`,
    );
    expect(reopened).not.toBeNull();
    const shopping = $(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`)!;
    layOut(card, (y) => (y > 400 ? shopping : null));
    await pointer(card, reopened!.querySelector<HTMLElement>('.todo-body')!, { x: 10, y: 500 });
    expect(adds(at)).toEqual([]);
    expect($(card, '.todo-drag-ghost')).toBeNull();
  });

  it('takes a dated row nowhere in its own list, and a list without bit 8 shows no place', async () => {
    const { at, card } = await onTodos(`list:${CHORES}`);
    layOut(card);
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 160 });
    const inbox = await onTodos(`list:${INBOX}`);
    layOut(inbox.card);
    await pointer(inbox.card, body(inbox.card, INBOX, 'i2'), { x: 10, y: 4 });
    expect([...moves(at), ...moves(inbox.at)]).toEqual([]);
  });

  it('moves a to-do onto a list in the rail at once where that list keeps all it holds', async () => {
    const { at, card, draw } = await onTodos(`list:${CHORES}`);
    const shopping = $(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`)!;
    layOut(card, (y) => (y > 400 ? shopping : null));
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect(at.fake.calls.map((call) => [call.message.service, call.message.service_data])).toEqual([
      ['add_item', { item: 'Dust' }],
    ]);
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORES_NOW.filter((item) => item !== DUST),
    );
    await draw();
    expect(text($(card, '.todo-status'))).toBe('Moved to Shopping');
    expect($(card, `[data-key="${CSS.escape(key(CHORES, 'u1'))}"]`)).toBeNull();
  });

  it('opens a dated to-do’s details with the list chosen where that list keeps no dates', async () => {
    const { at, card, dialogs } = await onTodos(`list:${CHORES}`);
    const shopping = $(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`)!;
    layOut(card, (y) => (y > 400 ? shopping : null));
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 500 });
    expect(at.fake.calls).toEqual([]);
    expect(dialogs).toHaveLength(1);
    const request = dialogs[0] as { dialogTag: string; dialogParams: unknown };
    const element = document.createElement(request.dialogTag) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(request.dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    const root = element.shadowRoot!;
    expect(choiceAt(root, '.cell.calendar')!.value).toBe(SHOPPING);
    expect(text(root.querySelector('.todo-move-line'))).toContain("Shopping doesn't keep dates.");
  });

  it('drops a placeholder directly onto a datetime-only list with its original time', async () => {
    const { at, card, dialogs, draw } = await onTodos(`list:${CHORES}`);
    const due = '2026-11-22T23:59:59+00:00';
    const item = pushed('t1', 'Bins out', { due });
    const source = CHORES_NOW.map((each) => (each === BINS ? item : each));
    at.fake.push(CHORES, source);
    await draw();
    const repairs = $(card, `.todo-rail-row[data-at="list:${REPAIRS}"]`)!;
    layOut(card, (y) => (y > 400 ? repairs : null));
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 500 });
    expect(adds(at).map((call) => call.message.service_data)).toEqual([
      { item: 'Bins out', due_datetime: due },
    ]);
    expect(dialogs).toEqual([]);
    adds(at)[0].resolve();
    await draw();
    at.fake.push(REPAIRS, [pushed('r1', 'Bins out', { due })]);
    await draw();
    at.fake.reads[0].resolve({ items: source });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      source.filter((each) => each !== item),
    );
    await draw();
    expect(text($(card, '.todo-status'))).toBe('Moved to Repairs');
  });

  it('starts the time a list requires when a date-only to-do is dropped on it, as choosing it does', async () => {
    const { at, card, dialogs } = await onTodos(`list:${CHORES}`);
    const repairs = $(card, `.todo-rail-row[data-at="list:${REPAIRS}"]`)!;
    layOut(card, (y) => (y > 400 ? repairs : null));
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 500 });
    expect(at.fake.calls).toEqual([]);
    expect(dialogs).toHaveLength(1);
    const request = dialogs[0] as { dialogTag: string; dialogParams: unknown };
    const element = document.createElement(request.dialogTag) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(request.dialogParams);
    document.body.appendChild(element);
    // Its first frame, before any redraw: the time is there, and Save ready.
    await element.updateComplete;
    const root = element.shadowRoot!;
    const first = root.querySelector<HTMLInputElement>('input[type="time"]');
    expect(first?.value).toBe('10:00');
    await settle([element, card]);
    expect(choiceAt(root, '.cell.calendar')!.value).toBe(REPAIRS);
    // Due on the 22nd, two days from now at 10:00: this hour, on its day, ready to save.
    expect(root.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('10:00');
    const save = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
      (each) => text(each) === 'Save',
    );
    expect(save?.disabled).toBe(false);
    save!.click();
    await settle([element, card]);
    expect(adds(at).map((call) => call.message.service_data)).toEqual([
      { item: 'Bins out', due_datetime: '2026-11-22T10:00:00+00:00' },
    ]);
  });

  it('reorders a board card’s own rows, its own card under the pointer', async () => {
    const { at, card } = await onTodos('all');
    const chores = $(card, `.todo-board-card[data-group="board:${CHORES}"]`)!;
    // Its own card is a list to drop others' rows on, never its own.
    layOut(card, () => chores);
    const laundry = $(
      card,
      `.todo-rows[data-group="board:${CHORES}"] [data-key="${CSS.escape(key(CHORES, 'u3'))}"] > .todo-body`,
    )!;
    await pointer(card, laundry, { x: 10, y: 50 });
    expect(moves(at).map((call) => call.message)).toEqual([
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u3' },
    ]);
    expect(drawn(card, `board:${CHORES}`)).toEqual(['Bins out', 'Laundry', 'Dust', 'Vacuum']);
  });

  it('moves a row from one board card onto another', async () => {
    const { at, card } = await onTodos('all');
    const inboxCard = $(card, `.todo-board-card[data-group="board:${INBOX}"]`)!;
    layOut(card, (y) => (y > 400 ? inboxCard : null));
    const dust = $(
      card,
      `.todo-rows[data-group="board:${CHORES}"] [data-key="${CSS.escape(key(CHORES, 'u1'))}"] > .todo-body`,
    )!;
    await pointer(card, dust, { x: 10, y: 500 });
    expect(at.fake.calls.map((call) => [call.message.service, call.message.target])).toEqual([
      ['add_item', { entity_id: INBOX }],
    ]);
    // Drawn on Inbox's card from the drop, busy until the move ends, and gone from Chores' (backlog
    // item 606).
    expect(drawn(card, `board:${CHORES}`)).toEqual(['Bins out', 'Vacuum', 'Laundry']);
    expect(drawn(card, `board:${INBOX}`)).toEqual(['Post the letter', 'Call the plumber', 'Dust']);
    const standIn = $(card, `.todo-rows[data-group="board:${INBOX}"] > [aria-busy="true"]`)!;
    expect(text(standIn.querySelector('.todo-title'))).toBe('Dust');
    // The copy arrives in the stand-in's own row: nothing is drawn away and in again.
    adds(at)[0].resolve();
    await settle([card]);
    at.fake.push(INBOX, [...INBOX_NOW, pushed('i9', 'Dust')]);
    await settle([card]);
    expect(drawn(card, `board:${INBOX}`)).toEqual(['Post the letter', 'Call the plumber', 'Dust']);
    expect($(card, `[data-key="${CSS.escape(key(INBOX, 'i9'))}"]`)).toBe(standIn);
  });
});

describe('a finger', () => {
  it('lifts a row only once held still, and then keeps the page from scrolling under it', async () => {
    const { card } = await onTodos(`list:${CHORES}`);
    layOut(card);
    const surface = $(card, '.todo-view-surface')!;
    const dust = body(card, CHORES, 'u1');
    const init = {
      pointerId: 5,
      pointerType: 'touch',
      isPrimary: true,
      bubbles: true,
      composed: true,
    };
    const scroll = () => {
      const ev = new Event('touchmove', { bubbles: true, cancelable: true });
      surface.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    // Moved before the hold: it scrolls, and nothing lifts.
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 22 }));
    window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 10, clientY: 40 }));
    await vi.advanceTimersByTimeAsync(HOLD_MS);
    expect($(card, '.todo-drag-ghost')).toBeNull();
    expect(scroll()).toBe(false);
    window.dispatchEvent(new PointerEvent('pointerup', { ...init }));
    // Held: not a moment before the hold ends.
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 10, clientY: 22 }));
    await vi.advanceTimersByTimeAsync(HOLD_MS - 1);
    expect($(card, '.todo-drag-ghost')).toBeNull();
    expect(scroll()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect($(card, '.todo-drag-ghost')).not.toBeNull();
    expect(scroll()).toBe(true);
    // A context menu a long press would open is kept back.
    const menu = new Event('contextmenu', { bubbles: true, cancelable: true });
    dust.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    window.dispatchEvent(new PointerEvent('pointercancel', { ...init }));
    expect($(card, '.todo-drag-ghost')).toBeNull();
    expect(scroll()).toBe(false);
  });
});

describe('the drag itself', () => {
  it('leaves no listener behind when its surface goes mid-drag', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const surface = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(surface);
    surface.innerHTML =
      '<div class="todo-rows" data-group="list:x"><div data-key="k"><button class="todo-body">A</button></div></div>';
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    spies.push(added, removed);
    const live = () => {
      const count = new Map<unknown, number>();
      for (const [, listener] of added.mock.calls)
        count.set(listener, (count.get(listener) ?? 0) + 1);
      for (const [, listener] of removed.mock.calls) {
        count.set(listener, (count.get(listener) ?? 0) - 1);
      }
      return [...count.values()].filter((each) => each > 0).length;
    };
    const init = {
      pointerId: 9,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      bubbles: true,
      composed: true,
    };
    const lift = (drag: ReturnType<typeof attachDrag>) => {
      surface
        .querySelector('.todo-body')!
        .dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 5, clientY: 5 }));
      window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 5, clientY: 40 }));
      expect(surface.querySelector('.todo-drag-ghost')).not.toBeNull();
      return drag;
    };
    const hooks = {
      source: () => ({ key: 'k', listId: 'x', lists: new Set<string>() }),
      drop: vi.fn(),
      targets: '.todo-rail-row',
      scroller: '.todo-pane-body',
    };
    // Lifted, then gone.
    lift(attachDrag(surface, hooks)).detach();
    expect(live()).toBe(0);
    // Put back by Escape, waiting for the release, then gone before it comes.
    const drag = lift(attachDrag(surface, hooks));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(live()).toBeGreaterThan(0);
    drag.detach();
    expect(live()).toBe(0);
    expect(surface.querySelector('.todo-drag-ghost')).toBeNull();
    host.remove();
  });

  it('lets Escape through while a row is pressed but not yet lifted (backlog item 643)', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const surface = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(surface);
    surface.innerHTML =
      '<div class="todo-rows" data-group="list:x"><div data-key="k"><button class="todo-body">A</button></div></div>';
    const drag = attachDrag(surface, {
      source: () => ({ key: 'k', listId: 'x', lists: new Set<string>() }),
      drop: vi.fn(),
      targets: '.todo-rail-row',
      scroller: '.todo-pane-body',
    });
    const init = { pointerId: 9, pointerType: 'mouse', isPrimary: true, button: 0 };
    surface
      .querySelector('.todo-body')!
      .dispatchEvent(
        new PointerEvent('pointerdown', { ...init, bubbles: true, composed: true, clientX: 5 }),
      );
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(escape);
    document.removeEventListener('keydown', heard);
    // The dialog or Day Panel around it hears it and closes, as it would with nothing pressed.
    expect([escape.defaultPrevented, heard.mock.calls.length]).toEqual([false, 1]);
    drag.detach();
    host.remove();
  });
});
