/**
 * The deferred check-off (spec §13.1) against the real store, its coordinator and a fake Home
 * Assistant, under fake timers: the cancel window and what holds it, the shifted states, the flush
 * when the card that made the check-off goes, and the reservation that keeps every competing write
 * off the item meanwhile.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import {
  type Press,
  SETTLED_CLEAR_MS,
  TODO_GRACE_MAX_MS,
  TODO_GRACE_MS,
  modality,
  trackModality,
} from '../src/todos/checkoff';
import type { TodoHost, TodoKit } from '../src/todos/kit';
import { CONFIRM_TIMEOUT, SEND_TIMEOUT } from '../src/todos/ops';
import { Session } from '../src/todos/session';
import { createTodoStore } from '../src/todos/store';
import { deleteWrite, editWrite } from '../src/todos/writes';

const CHORES = 'todo.chores';
const Logger = { warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const settle = () => vi.advanceTimersByTimeAsync(0);

let stopModality: () => void;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  stopModality = trackModality();
});

afterEach(() => {
  stopModality();
  document.body.replaceChildren();
  vi.useRealTimers();
});

const ITEMS = [pushed('a', 'Water the plants'), pushed('b', 'Sort the post')];

/** Two cards holding one delivered list on one connection, and a checkbox focused in the first. */
async function setup() {
  const fake = fakeTodoHass({ lists: { [CHORES]: '2' } });
  const store = createTodoStore(Logger);
  const card = store.consume(() => {});
  const other = store.consume(() => {});
  card.update(fake.hass, [CHORES]);
  other.update(fake.hass, [CHORES]);
  await settle();
  fake.push(CHORES, ITEMS);
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  document.body.appendChild(checkbox);
  const press = (extra: Partial<Press> = {}) =>
    card.checkoffs!.press({
      listId: CHORES,
      uid: 'a',
      current: 'open',
      cardId: 'card-1',
      checkbox,
      ...extra,
    });
  return { fake, store, card, other, checkbox, press, checkoffs: card.checkoffs! };
}

/** A key pressed on the page, as the keyboard leaves its modality. */
const key = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
/** A pointer pressed on the page. */
const tap = () => document.dispatchEvent(new Event('pointerdown', { bubbles: true }));

const done = (uid: string) =>
  ITEMS.map((item) => (item.uid === uid ? { ...item, status: 'completed' } : item));

describe('the cancel window', () => {
  it('holds a press for 3 s, then sends the status alone', async () => {
    const { fake, press, checkoffs } = await setup();
    tap();
    expect(press()).toBe('held');
    expect(checkoffs.of(CHORES, 'a')?.state).toBe('held');
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS - 1);
    expect(fake.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.calls.map((call) => call.message.service_data)).toEqual([
      { status: 'completed', item: 'a' },
    ]);
    expect(checkoffs.of(CHORES, 'a')?.state).toBe('sending');
  });

  it('cancels on a second press within it, and sends nothing', async () => {
    const { fake, press, checkoffs } = await setup();
    expect(press()).toBe('held');
    expect(press()).toBe('canceled');
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MAX_MS);
    expect(fake.calls).toEqual([]);
    // A third press is a new intent, never a second write on the first.
    expect(press()).toBe('held');
  });

  it('stays open while the checkbox keeps keyboard focus, up to 30 s', async () => {
    const { fake, checkbox, press } = await setup();
    checkbox.focus();
    key();
    press();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MAX_MS - 1);
    expect(fake.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.calls).toHaveLength(1);
  });

  it('ends when the checkbox loses keyboard focus after 3 s, and not before 3 s', async () => {
    const { fake, checkbox, press } = await setup();
    checkbox.focus();
    key();
    press();
    checkbox.blur();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS - 1);
    expect(fake.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.calls).toHaveLength(1);
  });

  it('ends at 3 s after a keyboard press once focus leaves later', async () => {
    const { fake, checkbox, press } = await setup();
    checkbox.focus();
    key();
    press();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fake.calls).toEqual([]);
    checkbox.blur();
    await settle();
    expect(fake.calls).toHaveLength(1);
  });

  it('is never held by the focus a tap leaves', async () => {
    const { fake, checkbox, press } = await setup();
    checkbox.focus();
    tap();
    press();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(modality.keyboard).toBe(false);
    expect(fake.calls).toHaveLength(1);
  });

  it('ends once a pointer press follows the key, focus still on the checkbox', async () => {
    const { fake, checkbox, press } = await setup();
    checkbox.focus();
    key();
    press();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fake.calls).toEqual([]);
    tap();
    await settle();
    expect(fake.calls).toHaveLength(1);
  });
});

describe('after the window', () => {
  it('is confirmed by a later snapshot showing the target, and the intent goes', async () => {
    const { fake, press, checkoffs } = await setup();
    press();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.calls[0].resolve();
    await settle();
    expect(checkoffs.of(CHORES, 'a')?.state).toBe('acknowledged');
    fake.push(CHORES, done('a'));
    await settle();
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
  });

  it('says why when Home Assistant refuses, then clears after 15 s', async () => {
    const { fake, press, checkoffs } = await setup();
    const settled = vi.fn();
    press({ settled });
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.calls[0].reject({ code: 'service_validation_error', message: 'No such item' });
    await settle();
    expect(checkoffs.of(CHORES, 'a')).toMatchObject({ state: 'failed', reason: 'No such item' });
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ state: 'failed' }));
    await vi.advanceTimersByTimeAsync(SETTLED_CLEAR_MS);
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
  });

  it('is unknown with no answer in 15 s, and unconfirmed with no snapshot 15 s after one', async () => {
    const { fake, press, checkoffs } = await setup();
    press();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + SEND_TIMEOUT);
    expect(checkoffs.of(CHORES, 'a')?.state).toBe('unknown');
    await vi.advanceTimersByTimeAsync(SETTLED_CLEAR_MS);
    press({ uid: 'b' });
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.calls[1].resolve();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(checkoffs.of(CHORES, 'b')?.state).toBe('unconfirmed');
  });

  it('confirms a completion a dropping provider took off the list while sending, once acknowledged', async () => {
    const { fake, press, checkoffs } = await setup();
    (fake.hass as { entities?: unknown }).entities = { [CHORES]: { platform: 'todoist' } };
    const settled = vi.fn();
    press({ settled });
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.push(CHORES, [ITEMS[1]]);
    await settle();
    expect(checkoffs.of(CHORES, 'a')?.state).toBe('sending');
    fake.calls[0].resolve();
    await settle();
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(settled).not.toHaveBeenCalled();
  });

  it('confirms a completion a repeating provider answered by moving the due date on (backlog item 642)', async () => {
    const { fake, card, checkbox } = await setup();
    (fake.hass as { entities?: unknown }).entities = { [CHORES]: { platform: 'todoist' } };
    const daily = [pushed('a', 'Water the plants', { due: '2026-11-20' }), ITEMS[1]];
    fake.push(CHORES, daily);
    await settle();
    const settled = vi.fn();
    card.checkoffs!.press({
      listId: CHORES,
      uid: 'a',
      current: 'open',
      cardId: 'card-1',
      checkbox,
      settled,
    });
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.calls[0].resolve();
    await settle();
    // Todoist closes a recurring task by moving it to its next date, open, under the same uid.
    fake.push(CHORES, [{ ...daily[0], due: '2026-11-21' }, ITEMS[1]]);
    await settle();
    expect(card.checkoffs!.of(CHORES, 'a')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(settled).not.toHaveBeenCalled();
  });

  it('confirms nothing from a due date cleared or moved back, before the send or after (backlog item 642)', async () => {
    for (const [edited, pushedDue] of [
      // Cleared in the window: still open, with no due.
      [null, null],
      // Cleared after the send.
      ['2026-11-20', null],
      // Moved back after the send, a day earlier.
      ['2026-11-20', '2026-11-19'],
      // Moved back in the window, shown as it was.
      ['2026-11-19', '2026-11-19'],
    ] as const) {
      const { fake, card, checkbox } = await setup();
      (fake.hass as { entities?: unknown }).entities = { [CHORES]: { platform: 'todoist' } };
      fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-20' }), ITEMS[1]]);
      await settle();
      card.checkoffs!.press({
        listId: CHORES,
        uid: 'a',
        current: 'open',
        cardId: 'card-1',
        checkbox,
      });
      // Edited elsewhere during the window, then sent.
      fake.push(CHORES, [pushed('a', 'Water the plants', { due: edited }), ITEMS[1]]);
      await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
      fake.calls[0].resolve();
      await settle();
      fake.push(CHORES, [pushed('a', 'Water the plants', { due: pushedDue }), ITEMS[1]]);
      await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
      expect(card.checkoffs!.of(CHORES, 'a')?.state).toBe('unconfirmed');
      document.body.replaceChildren();
    }
  });

  it('confirms a rollover from the due date at the send, not the press (backlog item 642)', async () => {
    const { fake, card, checkbox } = await setup();
    (fake.hass as { entities?: unknown }).entities = { [CHORES]: { platform: 'todoist' } };
    fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-20' }), ITEMS[1]]);
    await settle();
    card.checkoffs!.press({
      listId: CHORES,
      uid: 'a',
      current: 'open',
      cardId: 'card-1',
      checkbox,
    });
    fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-25' }), ITEMS[1]]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.calls[0].resolve();
    await settle();
    // The press saw the 20th, the send the 25th: only a date past the 25th is a rollover.
    fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-25' }), ITEMS[1]]);
    await settle();
    expect(card.checkoffs!.of(CHORES, 'a')?.state).toBe('acknowledged');
    fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-26' }), ITEMS[1]]);
    await settle();
    expect(card.checkoffs!.of(CHORES, 'a')).toBeUndefined();
  });

  it('confirms no completion from a moved due date on a list that does not repeat', async () => {
    const { fake, card, checkbox } = await setup();
    fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-20' }), ITEMS[1]]);
    await settle();
    card.checkoffs!.press({
      listId: CHORES,
      uid: 'a',
      current: 'open',
      cardId: 'card-1',
      checkbox,
    });
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.calls[0].resolve();
    await settle();
    fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-21' }), ITEMS[1]]);
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(card.checkoffs!.of(CHORES, 'a')?.state).toBe('unconfirmed');
  });

  it('is still refused when Home Assistant refuses a completion the list already dropped', async () => {
    const { fake, press, checkoffs } = await setup();
    (fake.hass as { entities?: unknown }).entities = { [CHORES]: { platform: 'todoist' } };
    press();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    fake.push(CHORES, [ITEMS[1]]);
    await settle();
    fake.calls[0].reject({ code: 'service_validation_error', message: 'No such item' });
    await settle();
    expect(checkoffs.of(CHORES, 'a')).toMatchObject({ state: 'failed', reason: 'No such item' });
  });

  it('ignores presses while sending', async () => {
    const { press } = await setup();
    press();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(press()).toBe('ignored');
  });

  it('ends quietly, nothing sent, when a snapshot shows the target while held', async () => {
    const { fake, press, checkoffs } = await setup();
    press();
    fake.push(CHORES, done('a'));
    await settle();
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MAX_MS);
    expect(fake.calls).toEqual([]);
  });

  it('ends quietly when the item vanishes while held', async () => {
    const { fake, press, checkoffs } = await setup();
    press();
    fake.push(CHORES, [ITEMS[1]]);
    await settle();
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MAX_MS);
    expect(fake.calls).toEqual([]);
  });

  it('watches no focus for a check-off that settled while held (backlog item 648)', async () => {
    const { fake, checkbox, press, checkoffs } = await setup();
    checkbox.focus();
    key();
    press();
    fake.emit('disconnected');
    fake.emit('ready');
    await settle();
    expect(checkoffs.of(CHORES, 'a')?.state).toBe('failed');
    const listen = vi.spyOn(checkbox, 'addEventListener');
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(listen).not.toHaveBeenCalled();
  });

  it('says it was not saved, sending nothing, when a reconnect or a reload ends it while held (backlog item 584)', async () => {
    type Context = Awaited<ReturnType<typeof setup>>;
    const cases: ReadonlyArray<readonly [(context: Context) => void, string]> = [
      [
        ({ fake }) => {
          fake.emit('disconnected');
          fake.emit('ready');
        },
        'connection',
      ],
      [({ card }) => card.refresh(), 'lease'],
    ];
    for (const [lose, reason] of cases) {
      const context = await setup();
      const settled = vi.fn();
      tap();
      expect(context.press({ settled })).toBe('held');
      lose(context);
      await settle();
      expect(context.checkoffs.of(CHORES, 'a')).toMatchObject({ state: 'failed', reason });
      expect(settled).toHaveBeenCalledWith(expect.objectContaining({ state: 'failed', reason }));
      await vi.advanceTimersByTimeAsync(SETTLED_CLEAR_MS);
      expect(context.checkoffs.of(CHORES, 'a')).toBeUndefined();
      await vi.advanceTimersByTimeAsync(TODO_GRACE_MAX_MS);
      expect(context.fake.calls).toEqual([]);
      document.body.replaceChildren();
    }

    // Control: canceled by its second press, it says nothing.
    const { press, checkoffs } = await setup();
    const settled = vi.fn();
    tap();
    press({ settled });
    expect(press({ settled })).toBe('canceled');
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
    expect(settled).not.toHaveBeenCalled();
  });

  it('reopens a completed item as needs_action', async () => {
    const { fake, press } = await setup();
    fake.push(CHORES, done('a'));
    await settle();
    press({ current: 'completed' });
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(fake.calls[0].message.service_data).toEqual({ status: 'needs_action', item: 'a' });
  });

  it('sends nothing for a press whose target the snapshot already shows', async () => {
    const { fake, press } = await setup();
    expect(press({ current: 'completed' })).toBe('ignored');
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MAX_MS);
    expect(fake.calls).toEqual([]);
  });
});

describe('the flush', () => {
  it('sends a card’s held check-offs at once, once, when that card goes, another holding the list', async () => {
    const { fake, store, card, checkbox, press } = await setup();
    checkbox.focus();
    key();
    press();
    press({ uid: 'b', cardId: 'card-2' });
    store.flush('card-1');
    card.release();
    await settle();
    expect(fake.calls.map((call) => call.message.service_data)).toEqual([
      { status: 'completed', item: 'a' },
    ]);
    store.flush('card-1');
    await settle();
    expect(fake.calls).toHaveLength(1);
  });

  it('flushes nothing for another card, and everything on pagehide', async () => {
    const { fake, store, press } = await setup();
    press();
    store.flush('card-2');
    await settle();
    expect(fake.calls).toEqual([]);
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(fake.calls).toHaveLength(1);
  });

  it('listens for pagehide only while something is held', async () => {
    const { press } = await setup();
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    press();
    expect(add.mock.calls.filter(([type]) => type === 'pagehide')).toHaveLength(1);
    press();
    expect(remove.mock.calls.filter(([type]) => type === 'pagehide')).toHaveLength(1);
  });
});

describe('the reservation', () => {
  it('rejects every competing write on a held item, and lets it go when canceled', async () => {
    const { card, press } = await setup();
    press();
    const ops = card.ops!;
    expect(ops.start(editWrite(CHORES, 'a', { summary: 'Water the ferns' }, 127)).outcome).toBe(
      'busy',
    );
    expect(ops.start(deleteWrite(CHORES, 'a')).outcome).toBe('busy');
    expect(press({ cardId: 'card-2', current: 'open', uid: 'a' })).toBe('canceled');
    expect(ops.start(deleteWrite(CHORES, 'a')).outcome).not.toBe('busy');
  });

  it('cannot start on an item another write holds', async () => {
    const { card, press, checkoffs } = await setup();
    card.ops!.start(editWrite(CHORES, 'a', { summary: 'Water the ferns' }, 127));
    expect(press()).toBe('busy');
    expect(checkoffs.of(CHORES, 'a')).toBeUndefined();
  });
});

describe('the card that owns a check-off', () => {
  it('refuses a write at send once its owner is on another connection or lost the list', async () => {
    const a = fakeTodoHass({ lists: { [CHORES]: '2' } });
    const b = fakeTodoHass({ lists: { [CHORES]: '2' } });
    let ownerHass = a.hass;
    let ownerLists = [CHORES];
    const host = (owns: boolean, hass: () => unknown, lists: () => string[]) =>
      ({
        cardId: 'card-1',
        ownsCheckoffs: owns,
        hass,
        setup: () => ({ lists: lists() }),
        inert: () => false,
        requestUpdate() {},
      }) as unknown as TodoHost;
    const owner = host(
      true,
      () => ownerHass,
      () => ownerLists,
    );
    // The owner's overlay, its lists the owner's frame at opening.
    const overlay = host(
      false,
      () => a.hass,
      () => [CHORES],
    );
    const store = createTodoStore(Logger);
    const owners = (cardId: string) => (cardId === owner.cardId ? owner : undefined);
    const [, inOverlay] = [owner, overlay].map((each) => {
      const session = new Session(each, {} as TodoKit, store, () => {}, owners);
      session.sync();
      return session;
    });
    await settle();
    const gate = inOverlay.gate(CHORES);
    expect(gate()).toBeNull();
    ownerHass = b.hass;
    expect(gate()).toBe('connection');
    ownerHass = a.hass;
    ownerLists = [];
    expect(gate()).toBe('unconfigured');
  });
});
