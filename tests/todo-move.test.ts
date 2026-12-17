/**
 * Moving a to-do (spec §12) against the real store and coordinator and a fake Home Assistant: one
 * case per outcome of §12.4, the claim on the target (§3.4), the unresolved-add gate, the source's
 * and the copy's reservations, and the hazards earlier writes had: an old connection, a lock read
 * only at the start, a card that went away, and an item that was there before the send taken as
 * the copy.
 *
 * Every case asserts what was removed: nothing, unless the move reached its delete.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type FakeCall, fakeTodoHass, pushed } from './helpers/todo-fakes';
import type { Hass } from '../src/config/types';
import { resolveTodos } from '../src/todos/config';
import type { TodoHost, TodoKit } from '../src/todos/kit';
import { buildModel } from '../src/todos/model';
import {
  COPY_TIMEOUT,
  type MoveDraft,
  type MoveOperation,
  type MoveRequest,
  READ_TIMEOUT,
  freezePayload,
  moveOffer,
  moveTargets,
  moveText,
  repeats,
  startMove,
} from '../src/todos/move';
import {
  type AddOperation,
  type AddRequest,
  CLAIM_TIMEOUT,
  CONFIRM_TIMEOUT,
  SEND_TIMEOUT,
} from '../src/todos/ops';
import { Session } from '../src/todos/session';
import { LINGER, RECONNECT_TIMEOUT, createTodoStore } from '../src/todos/store';
import { todoStrings } from '../src/todos/strings';
import { clearCompleted, editWrite } from '../src/todos/writes';

const CHORES = 'todo.chores';
const GROCERIES = 'todo.groceries';
const Logger = { warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
});

afterEach(() => vi.useRealTimers());

const FERNS = pushed('a', 'Water the ferns');
const MILK = pushed('g0', 'Oat milk');
/** The copy, as Groceries shows it once it lands. */
const COPY = pushed('c1', 'Water the ferns');

const service = (name: string) => (fake: { calls: FakeCall[] }) =>
  fake.calls.filter((call) => call.message.service === name);
const adds = service('add_item');
const removes = service('remove_item');
const data = (call: FakeCall) => call.message.service_data as Record<string, unknown>;

/**
 * A fake Home Assistant holding Chores and Groceries.
 *
 * @param masks - Each list's features
 * @param url - The URL its frontend signed in to: its own by default, null for none
 * @returns The fake
 */
function home(masks: { chores?: number; groceries?: number } = {}, url?: string | null) {
  return fakeTodoHass({
    lists: {
      [CHORES]: { state: '1', attributes: { supported_features: masks.chores ?? 127 } },
      [GROCERIES]: { state: '1', attributes: { supported_features: masks.groceries ?? 127 } },
    },
    url,
  });
}

/** A card holding Chores and Groceries, both delivered. */
async function setup(
  options: {
    chores?: unknown[];
    groceries?: unknown[];
    masks?: { chores?: number; groceries?: number };
    url?: string | null;
  } = {},
) {
  const fake = home(options.masks, options.url);
  const store = createTodoStore(Logger);
  const card = store.consume(() => {});
  card.update(fake.hass, [CHORES, GROCERIES]);
  await settle();
  fake.push(CHORES, options.chores ?? [FERNS]);
  fake.push(GROCERIES, options.groceries ?? [MILK]);
  return { fake, store, card, ops: card.ops! };
}

type World = Awaited<ReturnType<typeof setup>>;

/**
 * Starts moving an item from Chores to Groceries, its draft the item as Chores holds it.
 *
 * @param world - The card
 * @param extra - What the request changes
 * @returns The move
 */
function move(world: World, extra: Partial<MoveRequest> = {}): MoveOperation {
  const uid = extra.uid ?? 'a';
  const item = world.card.list(CHORES)!.items.find((each) => each.uid === uid);
  const draft: MoveDraft = item
    ? { summary: item.summary, due: item.due, description: item.description }
    : { summary: 'Water the ferns', due: { kind: 'none' }, description: null };
  return startMove({
    ops: world.ops,
    source: CHORES,
    uid,
    target: GROCERIES,
    draft,
    readFresh: (listId) => world.card.readFresh(listId),
    gate: () => null,
    ...extra,
  });
}

/** Answers the copy's add, then shows it in Groceries: the result before the snapshot. */
async function confirmCopy(world: World, groceries: unknown[] = [MILK, COPY]): Promise<void> {
  adds(world.fake)[0].resolve();
  await settle();
  world.fake.push(GROCERIES, groceries);
  await settle();
}

/** Answers the fresh read of Chores. */
async function answerRead(world: World, items: unknown[] = [FERNS]): Promise<void> {
  world.fake.reads[world.fake.reads.length - 1].resolve({ items });
  await settle();
}

/** Answers the delete, then shows Chores without the item: the result before the snapshot. */
async function confirmRemoval(world: World): Promise<void> {
  removes(world.fake)[0].resolve();
  await settle();
  world.fake.push(CHORES, []);
  await settle();
}

/**
 * Waits for a move to end, and checks it let go of everything it held: the item, the copy and
 * the claim on Groceries.
 *
 * @param world - The card
 * @param moving - The move
 * @returns How it ended
 */
async function ended(world: World, moving: MoveOperation): Promise<MoveOperation> {
  const end = await moving.settled;
  expect(world.ops.busy(CHORES, moving.uid)).toBe(false);
  if (end.copy) expect(world.ops.busy(GROCERIES, end.copy)).toBe(false);
  expect(world.ops.claimed(GROCERIES)).toBe(false);
  return end;
}

describe('a move that succeeds', () => {
  it('adds the copy, confirms it, reads the source twice and removes the one uid', async () => {
    const world = await setup();
    const moving = move(world);
    expect([moving.outcome, moving.step]).toEqual(['moving', 'claiming']);
    await settle();
    expect(adds(world.fake).map((call) => call.message)).toEqual([
      {
        type: 'call_service',
        domain: 'todo',
        service: 'add_item',
        target: { entity_id: GROCERIES },
        service_data: { item: 'Water the ferns' },
      },
    ]);
    expect(world.ops.busy(CHORES, 'a')).toBe(true);
    await confirmCopy(world);
    expect(moving.step).toBe('checking');
    expect(world.fake.reads.map((read) => read.listId)).toEqual([CHORES]);
    expect(world.ops.busy(GROCERIES, 'c1')).toBe(true);
    await answerRead(world);
    expect(removes(world.fake).map(data)).toEqual([{ item: 'a' }]);
    await confirmRemoval(world);
    const end = await ended(world, moving);
    expect([end.outcome, end.step, end.copy]).toEqual(['moved', 'done', 'c1']);
    // Every reservation ends with it.
    expect([world.ops.busy(CHORES, 'a'), world.ops.busy(GROCERIES, 'c1')]).toEqual([false, false]);
  });

  it('takes the copy from a snapshot that beats the add’s result', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    world.fake.push(GROCERIES, [MILK, COPY]);
    await settle();
    expect(moving.step).toBe('confirming');
    adds(world.fake)[0].resolve();
    await settle();
    await answerRead(world);
    await confirmRemoval(world);
    expect((await ended(world, moving)).outcome).toBe('moved');
  });

  it('takes the removal from a snapshot that beats the delete’s result', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    await answerRead(world);
    world.fake.push(CHORES, []);
    await settle();
    expect(moving.outcome).toBe('moving');
    removes(world.fake)[0].resolve();
    expect((await ended(world, moving)).outcome).toBe('moved');
  });

  it('matches a title after Unicode normalization, and settles its add for the next move', async () => {
    const world = await setup({
      chores: [pushed('a', 'Cafe\u0301 beans'), pushed('b', 'Sweep the hall')],
    });
    const moving = move(world);
    await settle();
    expect(data(adds(world.fake)[0]).item).toBe('Cafe\u0301 beans');
    await confirmCopy(world, [MILK, pushed('c1', 'Caf\u00e9 beans')]);
    await answerRead(world, [pushed('a', 'Cafe\u0301 beans'), pushed('b', 'Sweep the hall')]);
    removes(world.fake)[0].resolve();
    world.fake.push(CHORES, [pushed('b', 'Sweep the hall')]);
    expect((await ended(world, moving)).outcome).toBe('moved');
    expect(world.ops.unresolved(GROCERIES)).toBe(0);
    move(world, { uid: 'b' });
    await settle();
    expect(adds(world.fake)).toHaveLength(2);
  });

  it('carries the draft’s title, due and notes, edits included, never updating the source', async () => {
    const world = await setup({
      chores: [pushed('a', 'Water the ferns', { description: 'Twice a week' })],
    });
    const moving = move(world, {
      draft: {
        summary: '  Water the big ferns ',
        due: { kind: 'date', y: 2026, m: 11, d: 22 },
        description: 'Twice a week',
      },
    });
    await settle();
    expect(adds(world.fake).map(data)).toEqual([
      { item: 'Water the big ferns', due_date: '2026-11-22', description: 'Twice a week' },
    ]);
    expect(world.fake.calls.map((call) => call.message.service)).toEqual(['add_item']);
    await confirmCopy(world, [
      MILK,
      pushed('c1', 'Water the big ferns', { due: '2026-11-22', description: 'Twice a week' }),
    ]);
    await answerRead(world, [pushed('a', 'Water the ferns', { description: 'Twice a week' })]);
    await confirmRemoval(world);
    expect((await ended(world, moving)).outcome).toBe('moved');
  });

  it('moves an end-of-day placeholder as a date to a list that keeps dates', async () => {
    const source = pushed('a', 'Water the ferns', { due: '2026-11-22T23:59:59Z' });
    const world = await setup({ chores: [source] });
    const moving = move(world);
    await settle();
    expect(adds(world.fake).map(data)).toEqual([
      { item: 'Water the ferns', due_date: '2026-11-22' },
    ]);
    await confirmCopy(world, [MILK, pushed('c1', 'Water the ferns', { due: '2026-11-22' })]);
    await answerRead(world, [source]);
    await confirmRemoval(world);
    expect((await ended(world, moving)).outcome).toBe('moved');
  });

  it('moves an early-offset placeholder to a datetime-only list at the same instant', async () => {
    const source = pushed('a', 'Water the ferns', { due: '2026-11-23T00:59:59+01:00' });
    const world = await setup({ chores: [source], masks: { groceries: 103 } });
    const moving = move(world);
    await settle();
    expect(adds(world.fake).map(data)).toEqual([
      { item: 'Water the ferns', due_datetime: '2026-11-22T23:59:59+00:00' },
    ]);
    await confirmCopy(world, [MILK, pushed('c1', 'Water the ferns', { due: source.due })]);
    await answerRead(world, [source]);
    await confirmRemoval(world);
    expect((await ended(world, moving)).outcome).toBe('moved');
  });

  it('keeps the original when a datetime-only copy loses the placeholder’s seconds', async () => {
    const source = pushed('a', 'Water the ferns', { due: '2026-11-22T23:59:59Z' });
    const world = await setup({ chores: [source], masks: { groceries: 103 } });
    const moving = move(world);
    await settle();
    expect(adds(world.fake)).toHaveLength(1);
    await confirmCopy(world, [MILK, pushed('c1', 'Water the ferns', { due: '2026-11-22T23:59Z' })]);
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('notConfirmed');
    expect(world.fake.reads).toEqual([]);
    expect(removes(world.fake)).toEqual([]);
  });

  it('takes an identical item that was there before the send for what it is, never the copy', async () => {
    const before = pushed('x', 'Water the ferns');
    const world = await setup({ groceries: [MILK, before] });
    const moving = move(world);
    await settle();
    await confirmCopy(world, [MILK, before, COPY]);
    await answerRead(world);
    await confirmRemoval(world);
    expect((await ended(world, moving)).copy).toBe('c1');
  });

  it('takes a same-title item added elsewhere before the baseline as part of it', async () => {
    const world = await setup();
    const moving = move(world);
    // Another tab adds the same title while the claim is taken, before the send.
    world.fake.push(GROCERIES, [MILK, pushed('x', 'Water the ferns')]);
    await settle();
    await confirmCopy(world, [MILK, pushed('x', 'Water the ferns'), COPY]);
    await answerRead(world);
    await confirmRemoval(world);
    expect([(await ended(world, moving)).outcome, moving.copy]).toEqual(['moved', 'c1']);
  });

  it('matches a timed due to the minute, the finest the card writes', async () => {
    const at = new Date(2026, 10, 22, 18, 30, 45).getTime();
    const world = await setup({
      chores: [pushed('a', 'Water the ferns', { due: '2026-11-22T18:30:45+00:00' })],
    });
    const moving = move(world, {
      draft: { summary: 'Water the ferns', due: { kind: 'datetime', at }, description: null },
    });
    await settle();
    expect(data(adds(world.fake)[0]).due_datetime).toBe('2026-11-22T18:30:45+00:00');
    await confirmCopy(world, [
      MILK,
      pushed('c1', 'Water the ferns', { due: '2026-11-22T18:30:00+00:00' }),
    ]);
    await answerRead(world, [pushed('a', 'Water the ferns', { due: '2026-11-22T18:30:45+00:00' })]);
    await confirmRemoval(world);
    expect((await ended(world, moving)).outcome).toBe('moved');
  });
});

describe('a move that never starts: moveNotStarted, nothing sent', () => {
  it('when anything holds the item: a held check-off', async () => {
    const world = await setup();
    world.card.checkoffs!.press({ listId: CHORES, uid: 'a', current: 'open', cardId: 'card' });
    const end = await move(world).settled;
    expect([end.outcome, end.reason]).toEqual(['notStarted', 'busy']);
    expect(world.fake.calls).toEqual([]);
  });

  it('when the same item is moved twice: the second', async () => {
    const world = await setup();
    const first = move(world);
    const second = await move(world).settled;
    expect([second.outcome, second.reason]).toEqual(['notStarted', 'busy']);
    await settle();
    expect(adds(world.fake)).toHaveLength(1);
    expect(first.outcome).toBe('moving');
  });

  it('when the claim is not won in time', async () => {
    const world = await setup({ chores: [FERNS, pushed('b', 'Sweep the hall')] });
    // A first move holds Groceries' claim past the second's wait: its add answers at 10 s, and
    // its copy may confirm until 25 s.
    const first = move(world);
    await settle();
    await vi.advanceTimersByTimeAsync(500);
    const second = move(world, { uid: 'b' });
    await vi.advanceTimersByTimeAsync(9_500);
    adds(world.fake)[0].resolve();
    await vi.advanceTimersByTimeAsync(CLAIM_TIMEOUT - 9_500);
    expect([second.outcome, second.reason]).toEqual(['notStarted', 'claim']);
    expect(adds(world.fake)).toHaveLength(1);
    expect(first.outcome).toBe('moving');
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    expect(first.outcome).toBe('notConfirmed');
    expect(removes(world.fake)).toEqual([]);
  });

  it('when an add to the target is unresolved, whatever its title, until a snapshot attributes it', async () => {
    const world = await setup();
    const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
    adds(world.fake)[0].resolve();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    // Timed out long ago, and of another title: it may still land, so nothing moves to Groceries.
    expect([bread.outcome, bread.unresolved]).toEqual(['unconfirmed', true]);
    await vi.advanceTimersByTimeAsync(60_000);
    const blocked = await ended(world, move(world));
    expect([blocked.outcome, blocked.reason]).toEqual(['notStarted', 'unresolved']);
    expect(adds(world.fake)).toHaveLength(1);
    // A snapshot attributes it: the next move goes.
    world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
    await settle();
    expect(bread.unresolved).toBe(false);
    move(world);
    await settle();
    expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Bread', 'Water the ferns']);
  });

  it('when an earlier add to the target was given an item only by the single-uid fallback', async () => {
    const world = await setup({ chores: [pushed('t', 'Task')] });
    const earlier = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
    adds(world.fake)[0].resolve();
    await settle();
    // An unrelated to-do lands: the fallback shows it as the add's, which proves nothing about
    // where the add's own "Task" is, so a "Task" landing later could be taken for a move's copy.
    world.fake.push(GROCERIES, [MILK, pushed('x1', 'Paper towels')]);
    await settle();
    expect([earlier.outcome, earlier.uid, earlier.fallback, earlier.unresolved]).toEqual([
      'confirmed',
      'x1',
      true,
      true,
    ]);
    const blocked = await ended(world, move(world, { uid: 't' }));
    expect([blocked.outcome, blocked.reason]).toEqual(['notStarted', 'unresolved']);
    expect(adds(world.fake)).toHaveLength(1);
    // Its own "Task" lands, matched by its title: resolved, and the next move goes.
    world.fake.push(GROCERIES, [MILK, pushed('x1', 'Paper towels'), pushed('t1', 'Task')]);
    await settle();
    expect([earlier.uid, earlier.fallback, earlier.unresolved]).toEqual(['t1', false, false]);
    move(world, { uid: 't' });
    await settle();
    expect(adds(world.fake)).toHaveLength(2);
    expect(removes(world.fake)).toEqual([]);
  });

  describe('when an earlier add to the target may still land, wherever the card now reads it', () => {
    const TASK = pushed('t', 'Task');
    const TOWELS = pushed('x1', 'Paper towels');
    const TOLD = { onChange: () => {}, gate: () => null };

    /**
     * Adds "Task" to Groceries and shows an unrelated item, which the fallback shows as the add's:
     * the add's own "Task" may still land.
     *
     * @param world - The card
     * @returns The add
     */
    async function earlierTask(world: World): Promise<AddOperation> {
      // A few snapshots first: a subscription taken again counts its own from the start.
      world.fake.push(GROCERIES, [MILK]);
      world.fake.push(GROCERIES, [MILK]);
      await settle();
      const task = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1, onChange: () => {} });
      adds(world.fake)[0].resolve();
      await settle();
      world.fake.push(GROCERIES, [MILK, TOWELS]);
      await settle();
      return task;
    }

    it('after Groceries is let go and taken again', async () => {
      const world = await setup({ chores: [TASK] });
      await earlierTask(world);
      world.card.update(world.fake.hass, [CHORES]);
      await vi.advanceTimersByTimeAsync(LINGER);
      expect(world.fake.live(GROCERIES)).toEqual([]);
      world.card.update(world.fake.hass, [CHORES, GROCERIES]);
      await settle();
      world.fake.push(GROCERIES, [MILK, TOWELS]);
      await settle();
      const moving = move(world, { uid: 't' });
      await settle();
      expect(adds(world.fake)).toHaveLength(1);
      const end = await ended(world, moving);
      expect([end.outcome, end.reason]).toEqual(['notStarted', 'unresolved']);
      // Its own "Task" lands, shown through the new subscription: resolved.
      world.fake.push(GROCERIES, [MILK, TOWELS, pushed('t1', 'Task')]);
      await settle();
      expect(world.ops.unresolved(GROCERIES)).toBe(0);
      expect(removes(world.fake)).toEqual([]);
    });

    it('after Groceries is let go, from the first snapshot it is taken again with', async () => {
      const world = await setup({ chores: [TASK] });
      await earlierTask(world);
      world.card.update(world.fake.hass, [CHORES]);
      await vi.advanceTimersByTimeAsync(LINGER);
      world.card.update(world.fake.hass, [CHORES, GROCERIES]);
      await settle();
      // It landed while no card showed Groceries: the new subscription's first snapshot holds it.
      world.fake.push(GROCERIES, [MILK, TOWELS, pushed('t1', 'Task')]);
      await settle();
      expect(world.ops.unresolved(GROCERIES)).toBe(0);
      move(world, { uid: 't' });
      await settle();
      expect(adds(world.fake)).toHaveLength(2);
    });

    const HA = 'http://ha.local:8123';
    it.each([
      ['to the same Home Assistant', HA, HA],
      ['where neither names its Home Assistant', null, null],
      ['naming its Home Assistant, from one that did not', null, HA],
      ['naming no Home Assistant, from one that did', HA, null],
    ] as const)(
      'after the connection is replaced by another %s, until the page reloads',
      async (_, url, nextUrl) => {
        const world = await setup({ chores: [TASK], url });
        const task = await earlierTask(world);
        // And one that has shown nothing, whose starter would still be told.
        const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1, ...TOLD });
        const next = home({}, nextUrl);
        world.card.update(next.hass, [CHORES, GROCERIES]);
        await settle();
        next.push(CHORES, [TASK]);
        next.push(GROCERIES, [MILK, TOWELS]);
        const ops = world.card.ops!;
        expect(ops).not.toBe(world.ops);
        const moving = startMove({
          ops,
          source: CHORES,
          uid: 't',
          target: GROCERIES,
          draft: { summary: 'Task', due: { kind: 'none' }, description: null },
          readFresh: (listId) => world.card.readFresh(listId),
          gate: () => null,
        });
        await settle();
        expect([adds(world.fake), adds(next)].map((sent) => sent.length)).toEqual([2, 0]);
        const end = await moving.settled;
        expect([end.outcome, end.reason]).toEqual(['notStarted', 'unresolved']);
        // Its own "Task" lands, shown on the new connection, whose view of the list is not the one it
        // was sent against: it stays, and holds nothing of the old connection or its starter.
        next.push(GROCERIES, [MILK, TOWELS, pushed('t1', 'Task')]);
        await settle();
        expect(ops.unresolved(GROCERIES)).toBe(2);
        for (const add of [task, bread]) {
          const kept = add as unknown as { owner: unknown; request: AddRequest };
          expect([kept.owner, kept.request.onChange, kept.request.gate]).toEqual([
            null,
            undefined,
            undefined,
          ]);
        }
        expect([removes(world.fake), removes(next)]).toEqual([[], []]);
      },
    );

    it('keeps its adds once a card has had no connection a moment and has it back', async () => {
      const world = await setup({ chores: [TASK], url: HA });
      const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1, ...TOLD });
      world.card.update({ ...world.fake.hass, connection: undefined } as unknown as Hass, [
        CHORES,
        GROCERIES,
      ]);
      world.card.update(world.fake.hass, [CHORES, GROCERIES]);
      await settle();
      expect(world.card.ops).toBe(world.ops);
      world.fake.push(GROCERIES, [MILK]);
      world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
      await settle();
      expect([bread.uid, bread.unresolved]).toEqual(['b1', false]);
    });

    it('keeps the adds of a connection a card came back to when it lacks one a moment', async () => {
      const world = await setup({ url: HA });
      world.card.update(home({}, HA).hass, [CHORES, GROCERIES]);
      world.card.update(world.fake.hass, [CHORES, GROCERIES]);
      await settle();
      expect(world.card.ops).toBe(world.ops);
      const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
      adds(world.fake)[0].resolve();
      await settle();
      world.card.update({ ...world.fake.hass, connection: undefined } as unknown as Hass, [
        CHORES,
        GROCERIES,
      ]);
      world.card.update(world.fake.hass, [CHORES, GROCERIES]);
      await settle();
      world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
      await settle();
      expect([bread.uid, bread.unresolved]).toEqual(['b1', false]);
    });

    it('gives an item to one add only, across connections naming and not naming Home Assistant', async () => {
      const world = await setup({ url: null });
      const next = home({}, HA);
      const other = world.store.consume(() => {});
      other.update(next.hass, [CHORES, GROCERIES]);
      await settle();
      next.push(CHORES, [FERNS]);
      next.push(GROCERIES, [MILK]);
      await settle();
      const mine = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      const theirs = other.ops!.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      world.fake.push(GROCERIES, [MILK, pushed('t1', 'Task')]);
      next.push(GROCERIES, [MILK, pushed('t1', 'Task')]);
      await settle();
      expect([mine.uid, theirs.uid, theirs.unresolved]).toEqual(['t1', undefined, true]);
    });

    it('gives an item to one add only, even as an attribution’s callback shows it elsewhere', async () => {
      const world = await setup({ url: null });
      const next = home({}, HA);
      const other = world.store.consume(() => {});
      other.update(next.hass, [CHORES, GROCERIES]);
      await settle();
      next.push(CHORES, [FERNS]);
      next.push(GROCERIES, [MILK]);
      await settle();
      const SHOWN = [MILK, pushed('b1', 'Bread'), pushed('bt', 'Task')];
      let told = false;
      world.ops.add({
        listId: GROCERIES,
        title: 'Bread',
        bits: 1,
        onChange: (add) => {
          if (add.uid === undefined || told) return;
          told = true;
          // Shown, as it is told, to the other connection too.
          next.push(GROCERIES, SHOWN);
        },
      });
      const mine = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      const theirs = other.ops!.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      for (const call of [...adds(world.fake), ...adds(next)]) call.resolve();
      await settle();
      world.fake.push(GROCERIES, SHOWN);
      await settle();
      expect(told).toBe(true);
      expect([theirs.uid, mine.uid, mine.unresolved]).toEqual(['bt', undefined, true]);
    });

    it('gives an item to one add only, even as a callback within one title shows it elsewhere', async () => {
      const world = await setup({ url: null });
      const next = home({}, HA);
      const other = world.store.consume(() => {});
      other.update(next.hass, [CHORES, GROCERIES]);
      await settle();
      next.push(CHORES, [FERNS]);
      next.push(GROCERIES, [MILK]);
      await settle();
      const SHOWN = [MILK, pushed('t1', 'Task'), pushed('t2', 'Task')];
      let told = false;
      const first = world.ops.add({
        listId: GROCERIES,
        title: 'Task',
        bits: 1,
        onChange: (add) => {
          if (add.uid === undefined || told) return;
          told = true;
          next.push(GROCERIES, SHOWN);
        },
      });
      const second = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      const theirs = other.ops!.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      for (const call of [...adds(world.fake), ...adds(next)]) call.resolve();
      await settle();
      world.fake.push(GROCERIES, SHOWN);
      await settle();
      expect(told).toBe(true);
      expect([first.uid, theirs.uid, second.uid, second.unresolved]).toEqual([
        't1',
        't2',
        undefined,
        true,
      ]);
    });

    it('lets a replaced connection go once the last to use it does, such as a move’s own lease', async () => {
      const world = await setup({ chores: [TASK], url: HA });
      const lease = world.store.consume(() => {});
      lease.update(world.fake.hass, [CHORES, GROCERIES]);
      await settle();
      const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1, ...TOLD });
      world.card.update(home({}, HA).hass, [CHORES, GROCERIES]);
      await settle();
      const kept = bread as unknown as { owner: unknown; request: AddRequest };
      expect(kept.owner).toBe(world.ops);
      lease.release();
      expect([kept.owner, kept.request.onChange]).toEqual([null, undefined]);
      expect(world.card.ops!.unresolved(GROCERIES)).toBe(1);
    });

    it('while the target may predate a reconnect: an add waits for it, a move’s copy never goes', async () => {
      const world = await setup({ chores: [TASK] });
      world.fake.emit('disconnected');
      world.fake.emit('ready');
      // While the connection was down, another device added a "Task".
      const moving = move(world, { uid: 't' });
      await settle();
      expect([moving.outcome, moving.reason]).toEqual(['notStarted', 'lease']);
      const task = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      expect([task.outcome, adds(world.fake)]).toEqual(['waiting', []]);
      world.fake.push(GROCERIES, [MILK, pushed('old', 'Task')]);
      await settle();
      // Sent once Groceries answers, against it as it is now.
      expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Task']);
      adds(world.fake)[0].resolve();
      world.fake.push(GROCERIES, [MILK, pushed('old', 'Task')]);
      await settle();
      expect([task.uid, task.unresolved]).toEqual([undefined, true]);
      world.fake.push(GROCERIES, [MILK, pushed('old', 'Task'), pushed('t1', 'Task')]);
      await settle();
      expect([task.uid, task.unresolved]).toEqual(['t1', false]);
      expect(removes(world.fake)).toEqual([]);
    });

    it('stays behind a reconnect through a malformed push, which answers nothing', async () => {
      const world = await setup();
      world.fake.emit('disconnected');
      world.fake.emit('ready');
      world.fake.push(GROCERIES, [null]);
      await settle();
      const moving = move(world);
      await settle();
      expect([moving.outcome, moving.reason]).toEqual(['notStarted', 'lease']);
      const task = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      expect([task.outcome, adds(world.fake)]).toEqual(['waiting', []]);
      world.fake.push(GROCERIES, [MILK]);
      await settle();
      expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Task']);
    });

    it('keeps a reconnect that something told of a push starts', async () => {
      const world = await setup();
      world.fake.emit('disconnected');
      world.fake.emit('ready');
      let again = false;
      world.ops.add({
        listId: GROCERIES,
        title: 'Bread',
        bits: 1,
        onChange: (add) => {
          if (add.outcome !== 'sending' || again) return;
          again = true;
          world.fake.emit('disconnected');
          world.fake.emit('ready');
        },
      });
      // Answering the first reconnect lets Bread go, and its going starts a second one.
      world.fake.push(GROCERIES, [MILK]);
      await settle();
      expect(again).toBe(true);
      const task = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      expect(task.outcome).toBe('waiting');
      world.fake.push(GROCERIES, [MILK]);
      await settle();
      expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Task']);
    });

    it('holds back an add a callback starts as a reconnect ends the waits', async () => {
      const world = await setup();
      let second: AddOperation | undefined;
      world.ops.add({
        listId: GROCERIES,
        title: 'Bread',
        bits: 1,
        onChange: (add) => {
          if (add.outcome !== 'unconfirmed' || second) return;
          second = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
        },
      });
      adds(world.fake)[0].resolve();
      await settle();
      world.fake.emit('disconnected');
      world.fake.emit('ready');
      expect(second?.outcome).toBe('blocked');
      expect(adds(world.fake)).toHaveLength(1);
    });

    it('ends an add that waited for a reconnect once the list’s subscription is refused', async () => {
      const world = await setup();
      world.fake.emit('disconnected');
      world.fake.emit('ready');
      const task = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
      world.fake.refuse[GROCERIES] = 'unknown_error';
      await vi.advanceTimersByTimeAsync(RECONNECT_TIMEOUT);
      expect([task, bread].map((add) => [add.outcome, add.reason])).toEqual([
        ['blocked', 'unavailable'],
        ['blocked', 'unavailable'],
      ]);
      expect(adds(world.fake)).toEqual([]);
    });

    it('never takes another connection’s view of the list for the one it was sent against', async () => {
      const url = HA;
      const world = await setup({ url });
      const next = home({}, url);
      const other = world.store.consume(() => {});
      other.update(next.hass, [CHORES, GROCERIES]);
      await settle();
      // The second connection already shows a "Task" the first hasn't seen.
      next.push(CHORES, [FERNS]);
      next.push(GROCERIES, [MILK, pushed('old', 'Task')]);
      await settle();
      const task = world.ops.add({ listId: GROCERIES, title: 'Task', bits: 1 });
      adds(world.fake)[0].resolve();
      await settle();
      next.push(GROCERIES, [MILK, pushed('old', 'Task')]);
      await settle();
      expect([task.uid, task.unresolved]).toEqual([undefined, true]);
    });

    it.each([
      ['to the same Home Assistant', HA, HA],
      ['naming its Home Assistant, beside one that does not', null, HA],
    ] as const)(
      'never lets an add through another connection %s past a claim, waiting or held',
      async (_, url, nextUrl) => {
        const world = await setup({ chores: [TASK], url });
        const next = home({}, nextUrl);
        const other = world.store.consume(() => {});
        other.update(next.hass, [CHORES, GROCERIES]);
        await settle();
        next.push(CHORES, [TASK]);
        next.push(GROCERIES, [MILK]);
        await settle();
        const elsewhere = () => other.ops!.add({ listId: GROCERIES, title: 'Task', bits: 1 });
        // The claim waits behind an add of its own connection, then is held for the copy.
        world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
        const moving = move(world, { uid: 't' });
        await settle();
        expect(moving.step).toBe('claiming');
        expect([elsewhere().outcome, elsewhere().reason]).toEqual(['blocked', 'busy']);
        adds(world.fake)[0].resolve();
        world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
        await settle();
        expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Bread', 'Task']);
        expect([elsewhere().outcome, elsewhere().reason]).toEqual(['blocked', 'busy']);
        expect(adds(next)).toEqual([]);
        adds(world.fake)[1].resolve();
        await settle();
        world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread'), pushed('c1', 'Task')]);
        await settle();
        await answerRead(world, [TASK]);
        await confirmRemoval(world);
        const end = await ended(world, moving);
        expect([end.outcome, end.copy]).toEqual(['moved', 'c1']);
        // Once the claim has gone, it adds as before.
        elsewhere();
        expect(adds(next)).toHaveLength(1);
      },
    );

    it('while another connection to the same Home Assistant still sends it, at once', async () => {
      const url = 'http://ha.local:8123';
      const world = await setup({ chores: [TASK], url });
      const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
      // A second card on another connection: the add in flight on the first is not its own to
      // wait for or to end, and it may land.
      const next = home({}, url);
      const other = world.store.consume(() => {});
      other.update(next.hass, [CHORES, GROCERIES]);
      await settle();
      next.push(CHORES, [TASK]);
      next.push(GROCERIES, [MILK]);
      const moving = startMove({
        ops: other.ops!,
        source: CHORES,
        uid: 't',
        target: GROCERIES,
        draft: { summary: 'Task', due: { kind: 'none' }, description: null },
        readFresh: (listId) => other.readFresh(listId),
        gate: () => null,
      });
      await settle();
      expect([moving.outcome, moving.reason]).toEqual(['notStarted', 'unresolved']);
      expect([adds(world.fake), adds(next)].map((sent) => sent.length)).toEqual([1, 0]);
      expect(bread.outcome).toBe('sending');
    });
  });

  it('when the to-do changes while the claim waits, by title, notes or due: the draft is never sent', async () => {
    for (const edited of [
      pushed('a', 'Water the palms'),
      pushed('a', 'Water the ferns', { description: 'Rain' }),
      pushed('a', 'Water the ferns', { due: '2026-11-22' }),
    ]) {
      const world = await setup();
      // An earlier add to Groceries keeps the claim waiting.
      world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
      const moving = move(world);
      await settle();
      expect(moving.step).toBe('claiming');
      // Edited elsewhere meanwhile: the draft is the to-do as Save saw it.
      world.fake.push(CHORES, [edited]);
      await settle();
      adds(world.fake)[0].resolve();
      await settle();
      world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
      await settle();
      expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Bread']);
      const end = await ended(world, moving);
      expect([end.outcome, end.reason]).toEqual(['notStarted', 'changed']);
      expect(removes(world.fake)).toEqual([]);
    }
  });

  it('when an add to the target is still in flight and never resolves', async () => {
    const world = await setup();
    world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
    const moving = move(world);
    await settle();
    // The claim waits for it to land, and it never does.
    expect(moving.step).toBe('claiming');
    expect(adds(world.fake)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    const end = await ended(world, moving);
    expect(end.outcome).toBe('notStarted');
    expect(adds(world.fake)).toHaveLength(1);
  });

  it('when the move’s own earlier copy never confirmed: that is an unresolved add too', async () => {
    const world = await setup({ chores: [FERNS, pushed('b', 'Sweep the hall')] });
    const first = move(world);
    await settle();
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    expect((await first.settled).outcome).toBe('notConfirmed');
    const second = await move(world, { uid: 'b' }).settled;
    expect([second.outcome, second.reason]).toEqual(['notStarted', 'unresolved']);
    expect(adds(world.fake)).toHaveLength(1);
  });

  it('when the lock closes while the claim waits', async () => {
    const world = await setup();
    world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
    let lock: string | null = null;
    const moving = move(world, { gate: () => lock });
    await settle();
    lock = 'locked';
    adds(world.fake)[0].resolve();
    world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
    const end = await ended(world, moving);
    expect([end.outcome, end.reason]).toEqual(['notStarted', 'locked']);
    expect(adds(world.fake)).toHaveLength(1);
  });

  it('when the target cannot keep the due: a date on a list that requires a time', async () => {
    const world = await setup({
      chores: [pushed('a', 'Water the ferns', { due: '2026-11-22' })],
      masks: { groceries: 103 },
    });
    const end = await ended(world, move(world));
    expect([end.outcome, end.reason]).toEqual(['notStarted', 'unsupported']);
    expect(world.fake.calls).toEqual([]);
  });

  it('when the item has no status, or is completed', async () => {
    for (const status of [null, 'completed']) {
      const world = await setup({ chores: [pushed('a', 'Water the ferns', { status })] });
      const end = await ended(world, move(world));
      expect([end.outcome, end.reason]).toEqual(['notStarted', 'status']);
      expect(world.fake.calls).toEqual([]);
    }
  });

  it('when an item of the source is titled with the uid, since Core removes by either', async () => {
    const world = await setup({ chores: [FERNS, pushed('b', 'a')] });
    const end = await ended(world, move(world));
    expect([end.outcome, end.reason]).toEqual(['notStarted', 'ambiguous']);
    expect(world.fake.calls).toEqual([]);
  });

  it('when the source cannot delete or the target cannot create', async () => {
    for (const masks of [{ chores: 127 - 2 }, { groceries: 127 - 1 }]) {
      const world = await setup({ masks });
      const end = await ended(world, move(world));
      expect([end.outcome, end.reason]).toEqual(['notStarted', 'unsupported']);
      expect(world.fake.calls).toEqual([]);
    }
  });

  it('when the connection is replaced while the claim waits, through neither connection', async () => {
    const world = await setup();
    world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
    const moving = move(world);
    await settle();
    const next = fakeTodoHass({ lists: { [CHORES]: '1', [GROCERIES]: '1' } });
    world.card.update(next.hass, [CHORES, GROCERIES]);
    const end = await ended(world, moving);
    expect(end.outcome).toBe('notStarted');
    adds(world.fake)[0].resolve();
    await settle();
    expect(adds(world.fake)).toHaveLength(1);
    expect(next.calls).toEqual([]);
  });

  it('when Home Assistant refuses the add, with its error', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    adds(world.fake)[0].reject({ code: 'service_validation_error', message: 'No such list' });
    const end = await ended(world, moving);
    expect([end.outcome, end.reason, end.error]).toEqual([
      'notStarted',
      'service_validation_error',
      'No such list',
    ]);
    expect(removes(world.fake)).toEqual([]);
  });
});

describe('a copy that is not confirmed: moveNotConfirmed, nothing deleted', () => {
  it('when the add’s result never comes', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    world.fake.push(GROCERIES, [MILK, COPY]);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('notConfirmed');
    expect(removes(world.fake)).toEqual([]);
    expect(world.fake.reads).toEqual([]);
  });

  it('when no snapshot shows the copy within 15 s of the result', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    adds(world.fake)[0].resolve();
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT - 1);
    expect(moving.outcome).toBe('moving');
    await vi.advanceTimersByTimeAsync(1);
    const end = await ended(world, moving);
    expect([end.outcome, end.reason]).toEqual(['notConfirmed', 'timeout']);
    // The copy landing later deletes nothing.
    world.fake.push(GROCERIES, [MILK, COPY]);
    await settle();
    expect(removes(world.fake)).toEqual([]);
  });

  it('when two matching items appear, in one snapshot or across two', async () => {
    for (const split of [false, true]) {
      const world = await setup();
      const moving = move(world);
      await settle();
      const twin = pushed('x', 'Water the ferns');
      if (split) {
        world.fake.push(GROCERIES, [MILK, twin]);
        world.fake.push(GROCERIES, [MILK, COPY]);
      } else world.fake.push(GROCERIES, [MILK, COPY, twin]);
      adds(world.fake)[0].resolve();
      const end = await ended(world, moving);
      expect([end.outcome, end.reason]).toEqual(['notConfirmed', 'ambiguous']);
      expect(removes(world.fake)).toEqual([]);
    }
  });

  it('when only an item that is not the payload appears, the single-uid fallback never used', async () => {
    for (const shown of [
      pushed('c1', 'water the ferns'),
      pushed('c1', 'Water the ferns', { description: 'Twice' }),
      pushed('c1', 'Water the ferns', { status: 'completed' }),
      pushed('c1', 'Water the ferns', { due: '2026-11-22' }),
    ]) {
      const world = await setup();
      const moving = move(world);
      await settle();
      await confirmCopy(world, [MILK, shown]);
      await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
      expect((await ended(world, moving)).outcome).toBe('notConfirmed');
      expect(removes(world.fake)).toEqual([]);
    }
  });

  it('when only another title appears: the copy’s add stays unresolved, the fallback never used', async () => {
    const world = await setup({ chores: [FERNS, pushed('b', 'Sweep the hall')] });
    const moving = move(world);
    await settle();
    await confirmCopy(world, [MILK, pushed('c1', 'Water the palms')]);
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('notConfirmed');
    // It may still land, so the next move to Groceries cannot start.
    expect(world.ops.unresolved(GROCERIES)).toBe(1);
    expect((await move(world, { uid: 'b' }).settled).reason).toBe('unresolved');
    expect(removes(world.fake)).toEqual([]);
  });

  it('when a matching item shows only in a snapshot pushed before the send', async () => {
    const world = await setup();
    let pushedEarly = false;
    const moving = move(world, {
      onChange: (each) => {
        // Whatever runs while the move says it is adding happens before its baseline.
        if (each.step === 'adding' && !pushedEarly) {
          pushedEarly = true;
          world.fake.push(GROCERIES, [MILK, COPY]);
        }
      },
    });
    await settle();
    expect(pushedEarly).toBe(true);
    adds(world.fake)[0].resolve();
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('notConfirmed');
    expect(world.fake.reads).toEqual([]);
    expect(removes(world.fake)).toEqual([]);
  });

  it('when a new matching uid appears twice, beside a baseline item with no uid', async () => {
    const world = await setup({ groceries: [MILK, pushed(null, 'Water the ferns')] });
    const moving = move(world);
    await settle();
    await confirmCopy(world, [
      MILK,
      COPY,
      pushed('x', 'Water the ferns'),
      pushed('x', 'Water the palms'),
    ]);
    const end = await ended(world, moving);
    expect([end.outcome, end.reason]).toEqual(['notConfirmed', 'ambiguous']);
    expect(removes(world.fake)).toEqual([]);
  });

  it('when the connection comes back between the result and the copy’s snapshot', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    adds(world.fake)[0].resolve();
    // The result is handled first, then this, then the move looks for its copy.
    await Promise.resolve();
    world.fake.emit('disconnected');
    world.fake.emit('ready');
    world.fake.push(GROCERIES, [MILK]);
    world.fake.push(GROCERIES, [MILK, COPY]);
    const end = await ended(world, moving);
    expect([end.outcome, end.copy]).toEqual(['notConfirmed', undefined]);
    expect(removes(world.fake)).toEqual([]);
  });

  it('when the copy is held by another write as it appears', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    const other = world.ops.reserve(GROCERIES, ['c1'], {});
    await confirmCopy(world);
    const end = await ended(world, moving);
    expect([end.outcome, end.reason]).toEqual(['targetConflict', 'busy']);
    other.release();
    expect(removes(world.fake)).toEqual([]);
  });

  it('when only a same-title item with other notes appears: the add stays unresolved until its copy lands', async () => {
    const world = await setup({ chores: [FERNS, pushed('b', 'Water the ferns')] });
    const moving = move(world);
    await settle();
    await confirmCopy(world, [MILK, pushed('x', 'Water the ferns', { description: 'Other' })]);
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('notConfirmed');
    // A title alone settles nothing: a move of the other "Water the ferns" could take this one's
    // late copy for its own.
    expect(world.ops.unresolved(GROCERIES)).toBe(1);
    expect((await move(world, { uid: 'b' }).settled).reason).toBe('unresolved');
    // Its exact copy, landing late, does.
    world.fake.push(GROCERIES, [
      MILK,
      pushed('x', 'Water the ferns', { description: 'Other' }),
      COPY,
    ]);
    await settle();
    expect(world.ops.unresolved(GROCERIES)).toBe(0);
    expect(removes(world.fake)).toEqual([]);
  });

  it('when a matching item has no uid of its own', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world, [MILK, COPY, pushed(null, 'Water the ferns')]);
    expect([(await ended(world, moving)).outcome, moving.reason]).toEqual([
      'notConfirmed',
      'ambiguous',
    ]);
    expect(removes(world.fake)).toEqual([]);
  });

  it('when the lists are subscribed afresh before the copy shows', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    world.card.refresh();
    adds(world.fake)[0].resolve();
    world.fake.push(GROCERIES, [MILK, COPY]);
    const end = await ended(world, moving);
    expect(end.outcome).toBe('notConfirmed');
    expect(removes(world.fake)).toEqual([]);
  });
});

describe('a target that changes before the delete: moveTargetConflict, nothing deleted', () => {
  for (const [name, groceries] of [
    ['a second matching item appears', [MILK, COPY, pushed('x', 'Water the ferns')]],
    ['the copy is renamed', [MILK, pushed('c1', 'Water the ferns twice')]],
    ['the copy goes', [MILK]],
    ['the copy is checked off', [MILK, pushed('c1', 'Water the ferns', { status: 'completed' })]],
    ['the copy is given a due', [MILK, pushed('c1', 'Water the ferns', { due: '2026-11-22' })]],
    ['the copy is given notes', [MILK, pushed('c1', 'Water the ferns', { description: 'Rain' })]],
  ] as const) {
    it(`when ${name}`, async () => {
      const world = await setup();
      const moving = move(world);
      await settle();
      await confirmCopy(world);
      world.fake.push(GROCERIES, [...groceries]);
      await answerRead(world);
      const end = await ended(world, moving);
      expect(end.outcome).toBe('targetConflict');
      expect(removes(world.fake)).toEqual([]);
    });
  }
});

describe('a source that changes before the delete: moveSourceChanged, nothing deleted', () => {
  for (const [name, latest, read] of [
    [
      'it is renamed in both reads',
      [pushed('a', 'Water the palms')],
      [pushed('a', 'Water the palms')],
    ],
    ['the fresh read disagrees with the subscription', [FERNS], [pushed('a', 'Water the palms')]],
    ['the subscription disagrees with the fresh read', [pushed('a', 'Water the palms')], [FERNS]],
    ['it is checked off', [pushed('a', 'Water the ferns', { status: 'completed' })], [FERNS]],
    ['it is given notes', [FERNS], [pushed('a', 'Water the ferns', { description: 'Rain' })]],
    ['it is given a due', [FERNS], [pushed('a', 'Water the ferns', { due: '2026-11-22' })]],
    ['an item is titled with its uid', [FERNS, pushed('z', 'a')], [FERNS]],
    ['an item is titled with its uid, in the fresh read only', [FERNS], [FERNS, pushed('z', 'a')]],
    ['it is gone from one read only', [], [FERNS]],
  ] as const) {
    it(`when ${name}`, async () => {
      const world = await setup();
      const moving = move(world);
      await settle();
      await confirmCopy(world);
      world.fake.push(CHORES, [...latest]);
      await answerRead(world, [...read]);
      const end = await ended(world, moving);
      expect([end.outcome, end.copy]).toEqual(['sourceChanged', 'c1']);
      expect(removes(world.fake)).toEqual([]);
    });
  }
});

describe('a source that is gone before the delete: moveSourceMissing, nothing deleted', () => {
  it('when both reads no longer hold the uid', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    world.fake.push(CHORES, []);
    await answerRead(world, []);
    expect((await ended(world, moving)).outcome).toBe('sourceMissing');
    expect(removes(world.fake)).toEqual([]);
  });
});

describe('a copy added and nothing deleted: moveNotDeleted', () => {
  it('when the fresh read fails', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    world.fake.reads[0].reject({ code: 'unknown_error' });
    expect((await ended(world, moving)).outcome).toBe('notDeleted');
    expect(removes(world.fake)).toEqual([]);
  });

  it('when the fresh read never answers', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT);
    expect([(await ended(world, moving)).outcome, moving.reason]).toEqual(['notDeleted', 'read']);
    world.fake.reads[0].resolve({ items: [FERNS] });
    await settle();
    expect(removes(world.fake)).toEqual([]);
  });

  it('tells nothing between its last check and the delete', async () => {
    const world = await setup();
    const told: Array<[string, number]> = [];
    const moving = move(world, {
      onChange: (each) => told.push([each.step, removes(world.fake).length]),
    });
    await settle();
    await confirmCopy(world);
    await answerRead(world);
    await confirmRemoval(world);
    await ended(world, moving);
    // Told it is removing only once the delete has gone.
    expect(told.filter(([step]) => step === 'removing')).toEqual([['removing', 1]]);
  });

  it('asks the delete’s own gate for the evidence again, right before it goes', async () => {
    for (const [name, change, outcome] of [
      [
        'source renamed',
        () => ({ list: CHORES, items: [pushed('a', 'Water the palms')] }),
        'changed',
      ],
      ['copy gone', () => ({ list: GROCERIES, items: [MILK] }), 'changed'],
    ] as const) {
      const world = await setup();
      let moving: MoveOperation | undefined = undefined;
      moving = move(world, {
        // A card gate that, when asked for the delete, lets something change first.
        gate: () => {
          if (moving?.step === 'removing') {
            const { list, items } = change();
            world.fake.push(list, items);
          }
          return null;
        },
      });
      await settle();
      await confirmCopy(world);
      await answerRead(world);
      const end = await ended(world, moving);
      expect([name, end.outcome, end.reason]).toEqual([name, 'notDeleted', outcome]);
      expect(removes(world.fake)).toEqual([]);
    }
  });

  it('when the lock closes before the delete, read at the send', async () => {
    const world = await setup();
    let lock: string | null = null;
    const moving = move(world, { gate: () => lock });
    await settle();
    await confirmCopy(world);
    lock = 'locked';
    await answerRead(world);
    expect([(await ended(world, moving)).outcome, moving.reason]).toEqual(['notDeleted', 'locked']);
    expect(removes(world.fake)).toEqual([]);
  });

  it('when its read comes from a card that let go of its lists', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    world.card.release();
    await answerRead(world);
    expect((await ended(world, moving)).outcome).toBe('notDeleted');
    expect(removes(world.fake)).toEqual([]);
  });

  it('when the connection is replaced before the delete, through neither connection', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    const next = fakeTodoHass({ lists: { [CHORES]: '1', [GROCERIES]: '1' } });
    world.card.update(next.hass, [CHORES, GROCERIES]);
    await answerRead(world);
    expect([(await ended(world, moving)).outcome, moving.reason]).toEqual([
      'notDeleted',
      'connection',
    ]);
    expect(removes(world.fake)).toEqual([]);
    expect(next.calls).toEqual([]);
  });

  it('when the connection drops and comes back before the delete', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    world.fake.emit('disconnected');
    world.fake.emit('ready');
    await answerRead(world);
    expect((await ended(world, moving)).outcome).toBe('notDeleted');
    expect(removes(world.fake)).toEqual([]);
  });

  it('when the source is subscribed afresh before the delete', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    world.card.refresh();
    world.fake.push(CHORES, [FERNS]);
    world.fake.push(GROCERIES, [MILK, COPY]);
    await answerRead(world);
    expect([(await ended(world, moving)).outcome, moving.reason]).toEqual(['notDeleted', 'lease']);
    expect(removes(world.fake)).toEqual([]);
  });

  it('when Home Assistant refuses the delete, with its error', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    await answerRead(world);
    removes(world.fake)[0].reject({ code: 'item_not_found', message: 'Not found' });
    const end = await ended(world, moving);
    expect([end.outcome, end.reason, end.error]).toEqual([
      'notDeleted',
      'item_not_found',
      'Not found',
    ]);
    expect(removes(world.fake)).toHaveLength(1);
  });
});

describe('a removal that is not confirmed: removeNotConfirmed', () => {
  it('when the delete’s result never comes', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    await answerRead(world);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('removeNotConfirmed');
    expect(removes(world.fake)).toHaveLength(1);
  });

  it('when the item is gone but the delete’s result never comes', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    await answerRead(world);
    world.fake.push(CHORES, []);
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('removeNotConfirmed');
  });

  it('when no snapshot shows the item gone', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    await answerRead(world);
    removes(world.fake)[0].resolve();
    await settle();
    // Acknowledged, it may still land: the item stays held, and the move waits on.
    expect([moving.outcome, world.ops.busy(CHORES, 'a')]).toEqual(['moving', true]);
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect((await ended(world, moving)).outcome).toBe('removeNotConfirmed');
    expect(world.ops.busy(CHORES, 'a')).toBe(false);
  });
});

describe('the claim and the reservations', () => {
  it('makes a quick add to the target wait, and sends it once the copy is confirmed', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
    expect(bread.outcome).toBe('waiting');
    expect(adds(world.fake)).toHaveLength(1);
    await confirmCopy(world);
    expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Water the ferns', 'Bread']);
    // Sent after the claim went, it does not block the deletion.
    expect(world.ops.unresolved(GROCERIES)).toBe(1);
    await answerRead(world);
    expect(removes(world.fake)).toHaveLength(1);
    await confirmRemoval(world);
    expect((await ended(world, moving)).outcome).toBe('moved');
  });

  it('keeps adds in send order behind a claim that waits, and lets one to another list go', async () => {
    const world = await setup();
    world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
    move(world);
    const butter = world.ops.add({ listId: GROCERIES, title: 'Butter', bits: 1 });
    const sweep = world.ops.add({ listId: CHORES, title: 'Sweep', bits: 1 });
    await settle();
    expect([butter.outcome, sweep.outcome]).toEqual(['waiting', 'sending']);
    // Bread lands: the claim is held, the copy goes, and Butter still waits behind it.
    adds(world.fake)[0].resolve();
    world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
    await settle();
    expect(adds(world.fake).map((call) => data(call).item)).toEqual([
      'Bread',
      'Sweep',
      'Water the ferns',
    ]);
    expect(butter.outcome).toBe('waiting');
  });

  it('sends several adds waiting behind a claim in the order they were made', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    const waiting = ['Bread', 'Butter', 'Cheese'].map((title) =>
      world.ops.add({ listId: GROCERIES, title, bits: 1 }),
    );
    expect(waiting.map((add) => add.outcome)).toEqual(['waiting', 'waiting', 'waiting']);
    await confirmCopy(world);
    expect(adds(world.fake).map((call) => data(call).item)).toEqual([
      'Water the ferns',
      'Bread',
      'Butter',
      'Cheese',
    ]);
    await answerRead(world);
    await confirmRemoval(world);
    expect((await ended(world, moving)).outcome).toBe('moved');
  });

  it('never loses a line started while an add behind the old one was going out', async () => {
    const world = await setup();
    const claim = world.ops.claim(GROCERIES);
    await settle();
    let second: ReturnType<typeof world.ops.claim> | undefined;
    let butter: ReturnType<typeof world.ops.add> | undefined;
    world.ops.add({
      listId: GROCERIES,
      title: 'Bread',
      bits: 1,
      onChange: (add) => {
        if (add.outcome !== 'sending' || second) return;
        // Going out, it reconnects, and a new claim and add start on the list.
        world.fake.emit('disconnected');
        world.fake.emit('ready');
        second = world.ops.claim(GROCERIES);
        butter = world.ops.add({ listId: GROCERIES, title: 'Butter', bits: 1 });
      },
    });
    claim.release();
    await settle();
    expect(await second!.granted).toBe(true);
    expect(butter!.outcome).toBe('waiting');
    second!.release();
    // Groceries may predate the reconnect: it goes once its subscription answers.
    expect(butter!.outcome).toBe('waiting');
    world.fake.push(GROCERIES, [MILK]);
    await settle();
    expect(butter!.outcome).toBe('sending');
    expect(world.ops.claimed(GROCERIES)).toBe(false);
  });

  it('ends an add waiting behind a claim when the connection comes back, with nothing sent', async () => {
    const world = await setup();
    move(world);
    await settle();
    const bread = world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
    world.fake.emit('disconnected');
    world.fake.emit('ready');
    await settle();
    expect([bread.outcome, bread.reason]).toEqual(['blocked', 'connection']);
    expect(adds(world.fake)).toHaveLength(1);
  });

  it('rejects a check-off and an edit on the item while it moves', async () => {
    const world = await setup();
    move(world);
    await settle();
    const press = world.card.checkoffs!.press({
      listId: CHORES,
      uid: 'a',
      current: 'open',
      cardId: 'card',
    });
    const edit = world.ops.start(editWrite(CHORES, 'a', { summary: 'Water the palms' }, 127));
    expect([press, edit.outcome]).toEqual(['busy', 'busy']);
    // And on the copy, once one shows.
    await confirmCopy(world);
    expect(world.ops.start(editWrite(GROCERIES, 'c1', { summary: 'x' }, 127)).outcome).toBe('busy');
    expect(world.fake.calls.map((call) => call.message.service)).toEqual(['add_item']);
  });

  it('keeps Remove Completed Items off the item while it moves', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    // Completed elsewhere meanwhile; a Clear run then leaves it alone.
    const done = pushed('a', 'Water the ferns', { status: 'completed' });
    world.fake.push(CHORES, [done]);
    const run = await clearCompleted(
      world.ops,
      () => world.card.list(CHORES)!.items,
      CHORES,
      ['a'],
      () => null,
      () => {},
    );
    expect(run.total).toBe(0);
    await answerRead(world, [done]);
    expect((await ended(world, moving)).outcome).toBe('sourceChanged');
    expect(removes(world.fake)).toEqual([]);
  });
});

describe('another writer at the same moment (spec §12.5)', () => {
  const PALMS = pushed('a', 'Water the palms');
  const HA = 'http://ha.local:8123';

  /** A second card on a second connection to the Home Assistant the first card uses. */
  async function second(world: World) {
    const next = home({}, HA);
    const other = world.store.consume(() => {});
    other.update(next.hass, [CHORES, GROCERIES]);
    await settle();
    next.push(CHORES, [FERNS]);
    next.push(GROCERIES, [MILK, COPY]);
    await settle();
    return { next, other, ops: other.ops! };
  }

  describe('a change to the source seen at any point before the delete is never forgotten', () => {
    for (const [name, between] of [
      ['it is renamed and renamed back', [PALMS]],
      ['it goes and comes back', []],
      ['an item is titled with its uid and renamed again', [FERNS, pushed('z', 'a')]],
    ] as const) {
      it(`when ${name} while the fresh read waits`, async () => {
        const world = await setup();
        const moving = move(world);
        await settle();
        await confirmCopy(world);
        world.fake.push(CHORES, [...between]);
        await settle();
        world.fake.push(CHORES, [FERNS]);
        await answerRead(world);
        const end = await ended(world, moving);
        expect([end.outcome, end.copy]).toEqual(['sourceChanged', 'c1']);
        expect(removes(world.fake)).toEqual([]);
      });
    }

    it('when it is renamed and renamed back while the claim waits: nothing is sent', async () => {
      const world = await setup();
      world.ops.add({ listId: GROCERIES, title: 'Bread', bits: 1 });
      const moving = move(world);
      await settle();
      world.fake.push(CHORES, [PALMS]);
      await settle();
      world.fake.push(CHORES, [FERNS]);
      await settle();
      adds(world.fake)[0].resolve();
      world.fake.push(GROCERIES, [MILK, pushed('b1', 'Bread')]);
      await settle();
      const end = await ended(world, moving);
      expect([end.outcome, end.reason]).toEqual(['notStarted', 'changed']);
      expect(adds(world.fake).map((call) => data(call).item)).toEqual(['Bread']);
    });
  });

  it('says the removal is not confirmed where the source holds the item again by its result', async () => {
    const world = await setup();
    const moving = move(world);
    await settle();
    await confirmCopy(world);
    await answerRead(world);
    // Shown gone, then back before Home Assistant answers the delete.
    world.fake.push(CHORES, []);
    await settle();
    world.fake.push(CHORES, [FERNS]);
    await settle();
    removes(world.fake)[0].resolve();
    await settle();
    const end = await ended(world, moving);
    expect([end.outcome, end.reason, end.copy]).toEqual(['removeNotConfirmed', 'restored', 'c1']);
    expect(removes(world.fake)).toHaveLength(1);
  });

  describe('through another connection to the same Home Assistant', () => {
    it('never moves the to-do a first move holds, once it has its copy', async () => {
      const world = await setup({ url: HA });
      const moving = move(world);
      await settle();
      await confirmCopy(world);
      const { next, other, ops } = await second(world);
      expect(ops).not.toBe(world.ops);
      const again = startMove({
        ops,
        source: CHORES,
        uid: 'a',
        target: GROCERIES,
        draft: { summary: 'Water the ferns', due: { kind: 'none' }, description: null },
        readFresh: (listId) => other.readFresh(listId),
        gate: () => null,
      });
      await settle();
      expect([again.outcome, again.reason]).toEqual(['notStarted', 'busy']);
      expect(adds(next)).toEqual([]);
      await answerRead(world);
      await confirmRemoval(world);
      expect((await ended(world, moving)).outcome).toBe('moved');
      // Let go with the move, through either connection.
      expect(ops.start(editWrite(GROCERIES, 'c1', { summary: 'x' }, 127)).outcome).toBe('sending');
    });

    it('refuses a write to the to-do or its copy while the move holds them', async () => {
      const world = await setup({ url: HA });
      move(world);
      await settle();
      await confirmCopy(world);
      const { next, ops } = await second(world);
      expect(ops.start(editWrite(CHORES, 'a', { summary: 'Water the palms' }, 127)).outcome).toBe(
        'busy',
      );
      expect(ops.start(editWrite(GROCERIES, 'c1', { summary: 'x' }, 127)).outcome).toBe('busy');
      expect(next.calls).toEqual([]);
    });
  });

  describe('a move again after its delete was refused', () => {
    const ERRANDS = 'todo.errands';

    /** A card holding Chores, Groceries and Errands, all delivered. */
    async function threeLists(): Promise<World> {
      const fake = fakeTodoHass({
        lists: Object.fromEntries(
          [CHORES, GROCERIES, ERRANDS].map((id) => [
            id,
            { attributes: { supported_features: 127 } },
          ]),
        ),
      });
      const store = createTodoStore(Logger);
      const card = store.consume(() => {});
      card.update(fake.hass, [CHORES, GROCERIES, ERRANDS]);
      await settle();
      fake.push(CHORES, [FERNS]);
      fake.push(GROCERIES, [MILK]);
      fake.push(ERRANDS, []);
      return { fake, store, card, ops: card.ops! };
    }

    /** A move whose copy was confirmed and whose delete Home Assistant refused. */
    async function refused(world: World, target = GROCERIES, copy = 'c1'): Promise<void> {
      const moving = move(world, { target });
      await settle();
      adds(world.fake)[adds(world.fake).length - 1].resolve();
      await settle();
      world.fake.push(
        target,
        target === GROCERIES ? [MILK, COPY] : [pushed(copy, 'Water the ferns')],
      );
      await settle();
      await answerRead(world);
      removes(world.fake)[removes(world.fake).length - 1].reject({
        code: 'item_not_found',
        message: 'Not found',
      });
      expect((await ended(world, moving)).outcome).toBe('notDeleted');
    }

    /** The source changed and changed back before the delete: the original kept. */
    async function changedBack(world: World): Promise<void> {
      const moving = move(world);
      await settle();
      await confirmCopy(world);
      world.fake.push(CHORES, [PALMS]);
      await settle();
      world.fake.push(CHORES, [FERNS]);
      await answerRead(world);
      expect((await ended(world, moving)).outcome).toBe('sourceChanged');
    }

    /** Shown gone, then back by the delete's result. */
    async function shownBack(world: World): Promise<void> {
      const moving = move(world);
      await settle();
      await confirmCopy(world);
      await answerRead(world);
      world.fake.push(CHORES, []);
      await settle();
      world.fake.push(CHORES, [FERNS]);
      await settle();
      removes(world.fake)[0].resolve();
      expect((await ended(world, moving)).outcome).toBe('removeNotConfirmed');
    }

    for (const [name, first] of [
      ['its delete was refused', refused],
      ['it changed meanwhile and changed back', changedBack],
      ['it was shown back by the delete’s result', shownBack],
    ] as const) {
      it(`uses the copy the first added where ${name}, adding nothing`, async () => {
        const world = await setup();
        await first(world);
        const sent = removes(world.fake).length;
        const again = move(world);
        await settle();
        expect(adds(world.fake)).toHaveLength(1);
        expect([again.step, world.ops.busy(GROCERIES, 'c1')]).toEqual(['checking', true]);
        // Groceries shows its copy again meanwhile: still the one copy, not a second.
        world.fake.push(GROCERIES, [MILK, COPY]);
        await answerRead(world);
        expect(removes(world.fake).slice(sent).map(data)).toEqual([{ item: 'a' }]);
        removes(world.fake)[sent].resolve();
        await settle();
        world.fake.push(CHORES, []);
        await settle();
        const end = await ended(world, again);
        expect([end.outcome, end.copy]).toEqual(['moved', 'c1']);
        // Forgotten once moved: nothing is left to use.
        expect(world.ops.rememberedCopy(CHORES, 'a', GROCERIES)).toBeUndefined();
      });
    }

    it('remembers a copy in each target it was left in', async () => {
      const world = await threeLists();
      await refused(world);
      await refused(world, ERRANDS, 'e1');
      const again = move(world);
      await settle();
      expect(adds(world.fake).map((call) => call.message.target)).toEqual([
        { entity_id: GROCERIES },
        { entity_id: ERRANDS },
      ]);
      expect([again.step, again.target]).toEqual(['checking', GROCERIES]);
      expect(world.ops.rememberedCopy(CHORES, 'a', ERRANDS)).toBe('e1');
    });

    it('forgets only the copy that can no longer be used', async () => {
      const world = await threeLists();
      await refused(world);
      await refused(world, ERRANDS, 'e1');
      world.fake.push(GROCERIES, [MILK]);
      await settle();
      move(world);
      await settle();
      expect(adds(world.fake)).toHaveLength(3);
      expect([GROCERIES, ERRANDS].map((id) => world.ops.rememberedCopy(CHORES, 'a', id))).toEqual([
        undefined,
        'e1',
      ]);
    });

    it('and still deletes nothing where a second matching item appears meanwhile', async () => {
      const world = await setup();
      await refused(world);
      const again = move(world);
      await settle();
      world.fake.push(GROCERIES, [MILK, COPY, pushed('x', 'Water the ferns')]);
      await answerRead(world);
      expect((await ended(world, again)).outcome).toBe('targetConflict');
      expect([adds(world.fake), removes(world.fake)].map((sent) => sent.length)).toEqual([1, 1]);
    });

    it('holds the copy it uses from another connection to the same Home Assistant', async () => {
      const world = await setup({ url: HA });
      await refused(world);
      move(world);
      await settle();
      const { next, ops } = await second(world);
      expect(ops.start(editWrite(GROCERIES, 'c1', { summary: 'x' }, 127)).outcome).toBe('busy');
      expect(next.calls).toEqual([]);
    });

    it('never uses it against a target that may predate a reconnect, and keeps it', async () => {
      const world = await setup();
      await refused(world);
      // The copy may have gone while the connection was down.
      world.fake.emit('disconnected');
      world.fake.emit('ready');
      world.fake.push(CHORES, [FERNS]);
      await settle();
      const blocked = move(world);
      await settle();
      expect([blocked.outcome, blocked.reason]).toEqual(['notStarted', 'lease']);
      await ended(world, blocked);
      expect([adds(world.fake), removes(world.fake)].map((sent) => sent.length)).toEqual([1, 1]);
      // Groceries answers, still holding it: the next move uses it.
      world.fake.push(GROCERIES, [MILK, COPY]);
      await settle();
      const again = move(world);
      await settle();
      expect([adds(world.fake).length, again.step]).toEqual([1, 'checking']);
    });

    it('keeps it while Groceries is let go and taken again', async () => {
      const world = await setup();
      await refused(world);
      world.card.update(world.fake.hass, [CHORES]);
      await vi.advanceTimersByTimeAsync(LINGER);
      expect(world.fake.live(GROCERIES)).toEqual([]);
      world.card.update(world.fake.hass, [CHORES, GROCERIES]);
      await settle();
      world.fake.push(GROCERIES, [MILK, COPY]);
      await settle();
      const again = move(world);
      await settle();
      expect([adds(world.fake).length, again.step]).toEqual([1, 'checking']);
    });

    for (const [name, url] of [
      ['naming another Home Assistant', 'http://elsewhere.local:8123'],
      ['naming none either', null],
    ] as const) {
      it(`never uses it through a connection that may reach another Home Assistant, ${name}`, async () => {
        // The first connection names no Home Assistant, so its ledger is counted with every other.
        const world = await setup({ url: null });
        await refused(world);
        const next = home({}, url);
        const other = world.store.consume(() => {});
        other.update(next.hass, [CHORES, GROCERIES]);
        await settle();
        next.push(CHORES, [FERNS]);
        next.push(GROCERIES, [MILK, COPY]);
        await settle();
        const again = startMove({
          ops: other.ops!,
          source: CHORES,
          uid: 'a',
          target: GROCERIES,
          draft: { summary: 'Water the ferns', due: { kind: 'none' }, description: null },
          readFresh: (listId) => other.readFresh(listId),
          gate: () => null,
        });
        await settle();
        expect([adds(next).length, again.step]).toEqual([1, 'confirming']);
      });
    }

    for (const [name, groceries] of [
      ['gone', [MILK]],
      ['renamed', [MILK, pushed('c1', 'Water the ferns twice')]],
    ] as const) {
      it(`adds a new copy where that one is ${name}, and forgets it`, async () => {
        const world = await setup();
        await refused(world);
        world.fake.push(GROCERIES, [...groceries]);
        await settle();
        const again = move(world);
        await settle();
        expect(adds(world.fake)).toHaveLength(2);
        expect([again.outcome, again.step]).toEqual(['moving', 'confirming']);
        expect(world.ops.rememberedCopy(CHORES, 'a', GROCERIES)).toBeUndefined();
      });
    }

    it('adds nothing while something else holds that copy', async () => {
      const world = await setup();
      await refused(world);
      expect(world.ops.start(editWrite(GROCERIES, 'c1', { summary: 'x' }, 127)).outcome).toBe(
        'sending',
      );
      const end = await ended(world, move(world));
      expect([end.outcome, end.reason]).toEqual(['notStarted', 'busy']);
      expect(adds(world.fake)).toHaveLength(1);
    });
  });
});

describe('the payload', () => {
  const draft = (
    due: MoveDraft['due'],
    description: string | null = 'Twice a week',
  ): MoveDraft => ({
    summary: ' Water the ferns ',
    due,
    description,
  });
  const date = { kind: 'date', y: 2026, m: 11, d: 22 } as const;
  const at = new Date(2026, 10, 22, 18, 30).getTime();
  const timed = { kind: 'datetime', at } as const;

  it('keeps what each mask keeps (spec §14’s Move column)', () => {
    const kept = (mask: number, due: MoveDraft['due']) => {
      const payload = freezePayload(draft(due), mask);
      return payload && { due: payload.due.kind, notes: payload.description, bits: payload.bits };
    };
    expect(kept(1, timed)).toEqual({ due: 'none', notes: null, bits: 1 });
    expect(kept(15, timed)).toEqual({ due: 'none', notes: null, bits: 1 });
    expect(kept(71, timed)).toEqual({ due: 'none', notes: 'Twice a week', bits: 65 });
    expect(kept(95, timed)).toEqual({ due: 'date', notes: 'Twice a week', bits: 81 });
    expect(kept(95, date)).toEqual({ due: 'date', notes: 'Twice a week', bits: 81 });
    expect(kept(103, timed)).toEqual({ due: 'datetime', notes: 'Twice a week', bits: 97 });
    expect(kept(103, date)).toBeNull();
    expect(kept(119, date)).toEqual({ due: 'date', notes: 'Twice a week', bits: 81 });
    expect(kept(127, timed)).toEqual({ due: 'datetime', notes: 'Twice a week', bits: 97 });
    expect(freezePayload(draft(date), 127)?.summary).toBe('Water the ferns');
    expect(freezePayload({ ...draft(date), summary: '  ' }, 127)).toBeNull();
  });
});

describe('where it is offered (spec §12.1)', () => {
  /** The model of a card holding Chores and Groceries, and its row for an item of Chores. */
  async function offer(
    options: Parameters<typeof setup>[0] & {
      lock?: unknown;
      busy?: boolean;
      inert?: boolean;
      uid?: string;
    } = {},
  ) {
    const world = await setup(options);
    const model = buildModel({
      lists: [
        { entity: CHORES, show_in_calendar: true },
        { entity: GROCERIES, show_in_calendar: true },
      ],
      todos: resolveTodos(options.lock),
      consumer: world.card,
      hass: world.fake.hass,
      now: Date.now(),
      calendarColors: [],
    });
    const row = model.lists[0].rows.find((each) => each.item.uid === (options.uid ?? 'a'))!;
    return moveOffer(model, row, resolveTodos(options.lock), {
      busy: options.busy ?? false,
      inert: options.inert ?? false,
    }).kind;
  }

  it('offers the move where every condition holds, whatever the integration', async () => {
    expect(await offer()).toBe('move');
  });

  it('asks to reopen a completed item that could otherwise move, and offers nothing without a status', async () => {
    expect(await offer({ chores: [pushed('a', 'Water the ferns', { status: 'completed' })] })).toBe(
      'reopen',
    );
    expect(await offer({ chores: [pushed('a', 'Water the ferns', { status: null })] })).toBe(
      'none',
    );
  });

  it('offers nothing under the lock, while busy, while edited, or without a way to delete or a target', async () => {
    expect(await offer({ lock: { allow_edit: false } })).toBe('none');
    expect(await offer({ lock: { allow_delete: false } })).toBe('none');
    expect(await offer({ busy: true })).toBe('none');
    expect(await offer({ inert: true })).toBe('none');
    expect(await offer({ masks: { chores: 127 - 2 } })).toBe('none');
    expect(await offer({ masks: { groceries: 127 - 1 } })).toBe('none');
    expect(await offer({ chores: [FERNS, pushed('b', 'a')] })).toBe('none');
    expect(await offer({ chores: [FERNS, FERNS] })).toBe('none');
  });

  it('moves from the masks that delete, to those that create (spec §14)', async () => {
    const from = await Promise.all(
      [0, 1, 15, 71, 92, 95, 103, 119, 127].map(
        async (chores) => [chores, await offer({ masks: { chores } })] as const,
      ),
    );
    expect(Object.fromEntries(from)).toEqual({
      0: 'none',
      1: 'none',
      15: 'move',
      71: 'move',
      92: 'none',
      95: 'move',
      103: 'move',
      119: 'move',
      127: 'move',
    });
    const to = await Promise.all(
      [0, 1, 15, 71, 92, 95, 103, 119, 127].map(
        async (groceries) => [groceries, await offer({ masks: { groceries } })] as const,
      ),
    );
    expect(Object.fromEntries(to)).toEqual({
      0: 'none',
      1: 'move',
      15: 'move',
      71: 'move',
      92: 'none',
      95: 'move',
      103: 'move',
      119: 'move',
      127: 'move',
    });
  });

  it('lists every other writable list that can create, in configuration order, hidden or not', async () => {
    const world = await setup();
    const third = 'todo.household';
    const hass = {
      ...world.fake.hass,
      states: {
        ...world.fake.hass.states,
        [third]: {
          entity_id: third,
          state: 'unavailable',
          attributes: { supported_features: 127 },
          last_changed: '',
        },
      },
    } as Hass;
    const model = buildModel({
      lists: [{ entity: GROCERIES }, { entity: third }, { entity: CHORES }].map((list) => ({
        ...list,
        show_in_calendar: true,
      })),
      todos: resolveTodos(undefined),
      consumer: world.card,
      hass,
      now: Date.now(),
      calendarColors: [],
    });
    expect(moveTargets(model, CHORES).map((list) => list.id)).toEqual([GROCERIES]);
    expect(moveTargets(model, GROCERIES).map((list) => list.id)).toEqual([CHORES]);
  });

  it('warns that a repeating to-do may stop repeating on Todoist and Habitica only', () => {
    const hass = (platform?: string) =>
      ({ entities: platform ? { [CHORES]: { platform } } : {} }) as unknown as Hass;
    expect(
      ['todoist', 'habitica', 'local_todo', 'caldav', 'unknown_one', undefined].map((platform) =>
        repeats(hass(platform), CHORES),
      ),
    ).toEqual([true, true, false, false, false, false]);
  });
});

describe('what it says (spec §12.4)', () => {
  it('names only what the card knows, in each outcome', () => {
    const strings = todoStrings('en');
    const names = { source: 'Chores', target: 'Groceries' };
    expect(
      (
        [
          'moving',
          'moved',
          'notStarted',
          'notConfirmed',
          'targetConflict',
          'sourceChanged',
          'sourceMissing',
          'notDeleted',
          'removeNotConfirmed',
        ] as const
      ).map((outcome) => moveText(outcome, strings, names)),
    ).toEqual([
      'Moving…',
      'Moved to Groceries',
      "Couldn't move it. Nothing changed.",
      "Groceries didn't confirm a copy. Nothing was deleted from Chores.",
      'Groceries changed during the move. Nothing was deleted from Chores.',
      "It changed in Chores during the move, so it wasn't deleted there. A copy was added to Groceries.",
      "It's no longer in Chores. A copy was added to Groceries.",
      'A copy was added to Groceries. Nothing was deleted from Chores.',
      "A copy was added to Groceries. Removing it from Chores wasn't confirmed.",
    ]);
  });
});

/**
 * A dashboard card and its overlay on one connection, both holding Chores and Groceries. The
 * overlay takes the lock it was opened with from its frame; the opener's connection, lock and
 * editing state can change, and both say what they announce.
 */
async function cards(lock: { allow_edit?: boolean; allow_delete?: boolean } = {}) {
  const fake = fakeTodoHass({ lists: { [CHORES]: '1', [GROCERIES]: '1' } });
  const store = createTodoStore(Logger);
  const onPage = new Map<string, TodoHost>();
  const opener = { hass: fake.hass, lock, inert: false };
  const overlayShown = { value: true };
  const said = { card: [] as string[], overlay: [] as string[] };
  const owner = {
    cardId: 'card-1',
    ownsCheckoffs: true,
    hass: () => opener.hass,
    setup: () => ({ lists: [CHORES, GROCERIES] }),
    config: () => ({ entities: [], todo_lists: [CHORES, GROCERIES], todos: opener.lock }),
    frame: () => undefined,
    inert: () => opener.inert,
    language: () => 'en',
    root: () => ({ host: { isConnected: true } }),
    announce: (text: string) => said.card.push(text),
    requestUpdate() {},
  } as unknown as TodoHost;
  const inOverlay = {
    cardId: 'card-1',
    ownsCheckoffs: false,
    hass: () => fake.hass,
    setup: () => ({ lists: [CHORES, GROCERIES] }),
    config: () => ({ entities: [], todo_lists: [CHORES, GROCERIES] }),
    frame: () => ({
      lists: [{ entity: CHORES }, { entity: GROCERIES }],
      todos: resolveTodos(lock),
    }),
    inert: () => false,
    language: () => 'en',
    root: () => ({ host: { isConnected: overlayShown.value } }),
    announce: (text: string) => said.overlay.push(text),
    requestUpdate() {},
  } as unknown as TodoHost;
  onPage.set('card-1', owner);
  const [card, overlay] = [owner, inOverlay].map((each) => {
    const session = new Session(
      each,
      { languageMark: () => '' } as unknown as TodoKit,
      store,
      () => {},
      (id) => onPage.get(id),
    );
    session.sync();
    return session;
  });
  await settle();
  fake.push(CHORES, [FERNS]);
  fake.push(GROCERIES, [MILK]);
  const draft: MoveDraft = {
    summary: 'Water the ferns',
    due: { kind: 'none' },
    description: null,
  };
  return { fake, store, onPage, card, overlay, draft, opener, overlayShown, said };
}

describe('a move a card starts (Session.move)', () => {
  it('runs on after the overlay that started it closes', async () => {
    const { fake, store, overlay, draft } = await cards();
    const moving = overlay.move(CHORES, 'a', GROCERIES, draft)!;
    await settle();
    overlay.release(store);
    adds(fake)[0].resolve();
    fake.push(GROCERIES, [MILK, COPY]);
    await settle();
    fake.reads[0].resolve({ items: [FERNS] });
    await settle();
    removes(fake)[0].resolve();
    fake.push(CHORES, []);
    expect((await moving.settled).outcome).toBe('moved');
  });

  it('deletes nothing once the card that owns it leaves the page', async () => {
    const { fake, store, onPage, card, overlay, draft } = await cards();
    const moving = overlay.move(CHORES, 'a', GROCERIES, draft)!;
    await settle();
    adds(fake)[0].resolve();
    fake.push(GROCERIES, [MILK, COPY]);
    await settle();
    onPage.delete('card-1');
    card.release(store);
    fake.reads[0].resolve({ items: [FERNS] });
    const end = await moving.settled;
    expect([end.outcome, end.reason]).toEqual(['notDeleted', 'released']);
    expect(removes(fake)).toEqual([]);
  });

  it('needs the lock open for an edit and a delete, read at each send', async () => {
    for (const lock of [{ allow_edit: false }, { allow_delete: false }]) {
      const { fake, card, draft } = await cards(lock);
      const end = await card.move(CHORES, 'a', GROCERIES, draft)!.settled;
      expect([end.outcome, end.reason]).toEqual(['notStarted', 'locked']);
      expect(fake.calls).toEqual([]);
    }
  });

  it('lets its own lease go when it ends', async () => {
    const { fake, store, card, overlay, draft } = await cards();
    const moving = card.move(CHORES, 'a', GROCERIES, draft)!;
    await settle();
    adds(fake)[0].reject({ code: 'invalid', message: 'No' });
    await moving.settled;
    card.release(store);
    overlay.release(store);
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(fake.live(CHORES)).toEqual([]);
    expect(fake.live(GROCERIES)).toEqual([]);
  });
});

describe('a move from the full-size card, against its opener as it is now', () => {
  it('sends nothing through a connection its opener has left', async () => {
    const { fake, overlay, draft, opener } = await cards();
    const elsewhere = fakeTodoHass({ lists: { [CHORES]: '1', [GROCERIES]: '1' } });
    opener.hass = elsewhere.hass;
    const end = await overlay.move(CHORES, 'a', GROCERIES, draft)!.settled;
    expect([end.outcome, end.reason]).toEqual(['notStarted', 'connection']);
    expect([fake.calls, elsewhere.calls]).toEqual([[], []]);
  });

  for (const [name, change, reason] of [
    [
      'its opener locks deletes',
      (opener: { lock: object }) => (opener.lock = { allow_delete: false }),
      'locked',
    ],
    [
      'its opener locks edits',
      (opener: { lock: object }) => (opener.lock = { allow_edit: false }),
      'locked',
    ],
    ['its opener is edited', (opener: { inert: boolean }) => (opener.inert = true), 'edited'],
  ] as const) {
    it(`deletes nothing once ${name}, with the overlay open or closed`, async () => {
      for (const closed of [false, true]) {
        const { fake, overlay, draft, opener, overlayShown } = await cards();
        const moving = overlay.move(CHORES, 'a', GROCERIES, draft)!;
        await settle();
        adds(fake)[0].resolve();
        await settle();
        fake.push(GROCERIES, [MILK, COPY]);
        await settle();
        overlayShown.value = !closed;
        change(opener as never);
        fake.reads[0].resolve({ items: [FERNS] });
        const end = await moving.settled;
        expect([closed, end.outcome, end.reason]).toEqual([closed, 'notDeleted', reason]);
        expect(removes(fake)).toEqual([]);
      }
    });
  }

  it('says what it has to say in the opener once the overlay has closed', async () => {
    const { overlay, overlayShown, said } = await cards();
    overlay.announce('Moved to Groceries');
    overlayShown.value = false;
    overlay.announce('Groceries changed during the move.');
    expect(said).toEqual({
      overlay: ['Moved to Groceries'],
      card: ['Groceries changed during the move.'],
    });
  });
});
