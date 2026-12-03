/**
 * The write coordinator (spec §3.4) against the real store and a fake Home Assistant:
 * reservations taken before any wait and competing writes rejected, the gates run at the start,
 * after the wait and before the send, the message sent, and the four outcomes.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeTodoHass, listState, pushed } from './helpers/todo-fakes';
import { CONFIRM_TIMEOUT, type Operation, SEND_TIMEOUT, type WriteRequest } from '../src/todos/ops';
import {
  FALLBACK_READ,
  LINGER,
  type TodoItem,
  createTodoStore,
  normalizeItems,
} from '../src/todos/store';
import { canWrite, parseVersion } from '../src/todos/version';
import { deleteWrite } from '../src/todos/writes';

const CHORES = 'todo.chores';
const Logger = { warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
});

afterEach(() => vi.useRealTimers());

const ITEMS = [pushed('a', 'Water the plants'), pushed('b', 'Sort the post')];

/** A card holding one delivered list, and its coordinator. */
async function setup(options: Parameters<typeof fakeTodoHass>[0] = {}) {
  const fake = fakeTodoHass({ lists: { [CHORES]: '2' }, ...options });
  const card = createTodoStore(Logger).consume(() => {});
  card.update(fake.hass, [CHORES]);
  await settle();
  fake.push(CHORES, ITEMS);
  return { fake, card, ops: card.ops! };
}

/** Checking off an item, as slice 2's check-off will send it. */
function checkOff(uid = 'a', extra: Partial<WriteRequest> = {}): WriteRequest {
  return {
    listId: CHORES,
    uid,
    service: 'update_item',
    data: { status: 'completed' },
    bits: 4,
    confirms: (items: readonly TodoItem[]) =>
      items.some((item) => item.uid === uid && item.state === 'completed'),
    ...extra,
  };
}

const normalize = (items: unknown[]) => normalizeItems(CHORES, { items }, 0)!;

const done = (uid: string) =>
  ITEMS.map((item) => (item.uid === uid ? { ...item, status: 'completed' } : item));

describe('the message', () => {
  it('sends only what changed, through call_service, with the item by uid', async () => {
    const { fake, ops } = await setup();
    ops.start(checkOff());
    await settle();
    expect(fake.calls.map((call) => call.message)).toEqual([
      {
        type: 'call_service',
        domain: 'todo',
        service: 'update_item',
        target: { entity_id: CHORES },
        service_data: { status: 'completed', item: 'a' },
      },
    ]);
  });

  it('goes through the connection where hass has no callWS', async () => {
    const { fake, ops } = await setup({ callWS: false });
    expect(ops.start(checkOff()).outcome).toBe('sending');
    await settle();
    expect(fake.calls).toHaveLength(1);
  });

  it('numbers every operation apart', async () => {
    const { ops } = await setup();
    const ids = ['a', 'b', 'a'].map((uid) => ops.start(checkOff(uid)).id);
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBeGreaterThan(ids[0]);
  });
});

describe('reservations', () => {
  it('rejects a competing write on a reserved item at once, and lets other items through', async () => {
    const { fake, ops } = await setup();
    const first = ops.start(checkOff());
    const second = ops.start(checkOff('a', { data: { rename: 'Water the ferns' } }));
    const other = ops.start(checkOff('b'));
    expect(second.outcome).toBe('busy');
    expect(ops.holder(CHORES, 'a')).toBe(first);
    await settle();
    expect(fake.calls.map((call) => call.message.service_data)).toEqual([
      { status: 'completed', item: 'a' },
      { status: 'completed', item: 'b' },
    ]);
    expect(other.outcome).toBe('sending');
  });

  it('takes the reservation before the wait, and frees it when the wait is canceled', async () => {
    const { fake, ops } = await setup();
    let release!: () => void;
    const held = ops.start(checkOff('a', { wait: () => new Promise((go) => (release = go)) }));
    expect(ops.start(checkOff()).outcome).toBe('busy');
    held.cancel();
    expect(held.outcome).toBe('canceled');
    expect(ops.holder(CHORES, 'a')).toBeUndefined();
    release();
    await settle();
    expect(fake.calls).toHaveLength(0);
    expect(ops.start(checkOff()).outcome).toBe('sending');
  });

  it('holds the item until the write is final', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.calls[0].resolve(null);
    await settle();
    expect(write.outcome).toBe('acknowledged');
    expect(ops.start(checkOff()).outcome).toBe('busy');
    fake.push(CHORES, done('a'));
    expect(write.outcome).toBe('confirmed');
    expect(ops.holder(CHORES, 'a')).toBeUndefined();
  });
});

describe('the gates', () => {
  /** Starts a write that waits, runs `during` while it waits, and returns how it ended. */
  async function across(during: (context: Awaited<ReturnType<typeof setup>>) => void) {
    const context = await setup();
    let release!: () => void;
    const write = context.ops.start(
      checkOff('a', { wait: () => new Promise((go) => (release = go)) }),
    );
    during(context);
    release();
    await settle();
    return { write, sent: context.fake.calls.length };
  }

  it('runs again after the wait: an item gone sends nothing', async () => {
    const { write, sent } = await across(({ fake }) => fake.push(CHORES, [ITEMS[1]]));
    expect([write.outcome, write.reason, sent]).toEqual(['blocked', 'missing', 0]);
  });

  it('runs again after the wait: a list gone unavailable sends nothing', async () => {
    const { write, sent } = await across(({ fake, card }) =>
      card.update(fake.withState(CHORES, listState(CHORES, 'unavailable')), [CHORES]),
    );
    expect([write.outcome, write.reason, sent]).toEqual(['blocked', 'unavailable', 0]);
  });

  it('runs again after the wait: the starter’s own gate is asked last', async () => {
    let allowed = true;
    const { fake, ops } = await setup();
    let release!: () => void;
    const write = ops.start(
      checkOff('a', {
        wait: () => new Promise((go) => (release = go)),
        gate: () => (allowed ? null : 'locked'),
      }),
    );
    allowed = false;
    release();
    await settle();
    expect([write.outcome, write.reason, fake.calls.length]).toEqual(['blocked', 'locked', 0]);
  });

  it('cancels a write still waiting when the connection comes back', async () => {
    const { write, sent } = await across(({ fake }) => {
      fake.emit('disconnected');
      fake.emit('ready');
    });
    expect([write.outcome, write.reason, sent]).toEqual(['canceled', 'connection', 0]);
  });

  it('cancels a write still waiting when its list is subscribed afresh', async () => {
    const { write, sent } = await across(({ card }) => card.refresh());
    expect([write.outcome, write.reason, sent]).toEqual(['canceled', 'lease', 0]);
  });

  it('runs before a wait too, so a refused write never waits and holds nothing', async () => {
    const { fake, ops } = await setup();
    fake.emit('disconnected');
    const wait = vi.fn(() => Promise.resolve());
    expect(ops.start(checkOff('a', { wait }))).toMatchObject({ outcome: 'blocked' });
    expect(wait).not.toHaveBeenCalled();
    expect(ops.holder(CHORES, 'a')).toBeUndefined();
  });

  it('ends every write of a connection no card uses any more', async () => {
    const { ops, card } = await setup();
    const write = ops.start(checkOff('a', { wait: () => new Promise(() => {}) }));
    card.update(fakeTodoHass({ lists: { [CHORES]: '2' } }).hass, [CHORES]);
    expect(write).toMatchObject({ outcome: 'canceled', reason: 'connection' });
  });

  it('blocks a write while the connection is down', async () => {
    const { fake, ops } = await setup();
    fake.emit('disconnected');
    expect(ops.start(checkOff())).toMatchObject({ outcome: 'blocked', reason: 'offline' });
  });

  it('blocks an item whose uid another item has as its title, since Core matches either', async () => {
    const { fake, ops } = await setup();
    fake.push(CHORES, [...ITEMS, pushed('c', 'a')]);
    expect(ops.start(checkOff())).toMatchObject({ outcome: 'blocked', reason: 'ambiguous' });
  });

  it('blocks a write the list lacks a bit for', async () => {
    const { fake, ops, card } = await setup();
    card.update(
      fake.withState(
        CHORES,
        listState(CHORES, '2', { attributes: { supported_features: 4 | 2 | 1 } }),
      ),
      [CHORES],
    );
    expect(ops.start(checkOff('a', { bits: 4 | 64 }))).toMatchObject({
      outcome: 'blocked',
      reason: 'unsupported',
    });
    expect(ops.start(checkOff('b', { bits: 4 })).outcome).toBe('sending');
  });

  it.each([['2023.12.4'], ['unknown'], [undefined]])(
    'blocks every write on Home Assistant %s, which reads but never writes',
    async (version) => {
      const { ops } = await setup();
      const fake = fakeTodoHass({ lists: { [CHORES]: '2' }, version: version as string });
      if (version === undefined) delete (fake.hass.config as { version?: string }).version;
      const card = createTodoStore(Logger).consume(() => {});
      card.update(fake.hass, [CHORES]);
      await settle();
      fake.push(CHORES, ITEMS);
      expect(card.ops!.start(checkOff())).toMatchObject({ outcome: 'blocked', reason: 'version' });
      expect(ops).not.toBe(card.ops);
    },
  );

  it('blocks a write with no way to send it', async () => {
    const { fake, ops } = await setup({ callWS: false });
    delete (fake.connection as { sendMessagePromise?: unknown }).sendMessagePromise;
    expect(ops.start(checkOff())).toMatchObject({ outcome: 'blocked', reason: 'version' });
  });
});

describe('outcomes', () => {
  it('is acknowledged by the result, then confirmed by a later snapshot', async () => {
    const { fake, ops } = await setup();
    const states: string[] = [];
    const write = ops.start(checkOff('a', { onChange: (op) => states.push(op.outcome) }));
    await settle();
    fake.calls[0].resolve(null);
    await settle();
    fake.push(CHORES, done('a'));
    expect(states).toEqual(['sending', 'acknowledged', 'confirmed']);
    expect(await write.settled).toBe(write);
  });

  it('is confirmed when the snapshot beats the result', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.push(CHORES, done('a'));
    expect(write.outcome).toBe('sending');
    fake.calls[0].resolve(null);
    await settle();
    expect(write.outcome).toBe('confirmed');
  });

  it('is not confirmed by a snapshot that does not show the write', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.push(CHORES, ITEMS);
    fake.calls[0].resolve(null);
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT - 1);
    expect(write.outcome).toBe('acknowledged');
    await vi.advanceTimersByTimeAsync(1);
    expect(write).toMatchObject({ outcome: 'unconfirmed', reason: 'timeout' });
  });

  it('is not confirmed by a snapshot from before the send', async () => {
    const { fake, ops } = await setup();
    let release!: () => void;
    fake.push(CHORES, done('a'));
    const write = ops.start(
      checkOff('a', {
        wait: () => new Promise((go) => (release = go)),
        confirms: (items) => items.some((item) => item.uid === 'a' && item.state === 'open'),
        data: { status: 'needs_action' },
      }),
    );
    release();
    await settle();
    fake.calls[0].resolve(null);
    await settle();
    expect(write.outcome).toBe('acknowledged');
  });

  it('is not confirmed by the first snapshot of a new lease, which is a baseline', async () => {
    const { fake, ops, card } = await setup();
    const write = ops.start(checkOff());
    await settle();
    card.refresh();
    await settle();
    fake.push(CHORES, done('a'));
    fake.calls[0].resolve(null);
    await settle();
    expect(write).toMatchObject({ outcome: 'unknown', reason: 'lease' });
  });

  it('sends nothing while its list waits for a new lease’s first snapshot', async () => {
    const { fake, ops, card } = await setup();
    card.refresh();
    await settle();
    expect(card.list(CHORES)?.fresh).toBe(false);
    const write = ops.start(checkOff());
    await settle();
    expect(write).toMatchObject({ outcome: 'blocked', reason: 'lease' });
    expect(fake.calls).toHaveLength(0);
  });

  it('is not confirmed by a lease’s first push after a read made the list fresh', async () => {
    const { fake, ops, card } = await setup();
    card.refresh();
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.reads[0].resolve({ items: ITEMS });
    await settle();
    expect(card.list(CHORES)?.fresh).toBe(true);
    const write = ops.start(checkOff());
    await settle();
    fake.calls[0].resolve(null);
    await settle();
    // The subscription's first push answers a request sent before the write: a baseline.
    fake.push(CHORES, done('a'));
    expect(write.outcome).toBe('acknowledged');
    fake.push(CHORES, done('a'));
    expect(write.outcome).toBe('confirmed');
  });

  it('sends nothing while its list waits for its first push since the connection came back (backlog item 584)', async () => {
    const { fake, ops } = await setup();
    fake.emit('disconnected');
    fake.emit('ready');
    expect(ops.list(CHORES)).toMatchObject({ fresh: true, behind: true });
    // Its items predate the reconnect: a write sent now could undo a change made meanwhile, and the
    // push that answers the subscription is a baseline, which confirms nothing sent before it.
    expect(ops.start(checkOff())).toMatchObject({ outcome: 'blocked', reason: 'lease' });
    expect(ops.start(deleteWrite(CHORES, 'b'))).toMatchObject({
      outcome: 'blocked',
      reason: 'lease',
    });
    await settle();
    expect(fake.calls).toHaveLength(0);
    // The library sent the subscription again before ready; its first push answers it.
    fake.push(CHORES, ITEMS);
    const write = ops.start(checkOff());
    await settle();
    fake.calls[0].resolve(null);
    await settle();
    expect(write.outcome).toBe('acknowledged');
    fake.push(CHORES, done('a'));
    expect(write.outcome).toBe('confirmed');
  });

  it('takes confirmation only from a later snapshot under the lease it was sent in', async () => {
    const { fake, ops, card } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.calls[0].resolve(null);
    await settle();
    const { seq, lease } = card.list(CHORES)!;
    const shown = normalize(done('a'));
    ops.snapshot(CHORES, shown, seq, lease);
    ops.snapshot(CHORES, shown, seq + 1, lease + 1);
    ops.snapshot('todo.other', shown, seq + 1, lease);
    expect(write.outcome).toBe('acknowledged');
    ops.snapshot(CHORES, shown, seq + 1, lease);
    expect(write.outcome).toBe('confirmed');
  });

  it('is unknown, not refused, when its connection was lost before the answer (backlog item 648)', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.calls[0].reject({ error: { code: 3, message: 'Connection lost' } });
    await settle();
    expect(write).toMatchObject({ outcome: 'unknown', reason: 'connection' });
  });

  it('is rejected with Home Assistant’s error', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.calls[0].reject({ code: 'item_not_found', message: 'Unable to find to-do list item' });
    await settle();
    expect(write).toMatchObject({
      outcome: 'rejected',
      code: 'item_not_found',
      reason: 'Unable to find to-do list item',
    });
    expect(ops.holder(CHORES, 'a')).toBeUndefined();
  });

  it('is unknown with no result in 15 s, and a late result changes nothing', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    expect(write).toMatchObject({ outcome: 'unknown', reason: 'timeout' });
    fake.calls[0].resolve(null);
    fake.push(CHORES, done('a'));
    await settle();
    expect(write.outcome).toBe('unknown');
  });

  it('is unknown when the connection drops while waiting, and its result is dropped', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.emit('disconnected');
    expect(write).toMatchObject({ outcome: 'unknown', reason: 'connection' });
    fake.emit('ready');
    fake.calls[0].resolve(null);
    await settle();
    expect(write.outcome).toBe('unknown');
  });

  it('ends an acknowledged write unconfirmed when the connection comes back', async () => {
    const { fake, ops } = await setup();
    const write = ops.start(checkOff());
    await settle();
    fake.calls[0].resolve(null);
    await settle();
    fake.emit('disconnected');
    fake.emit('ready');
    expect(write).toMatchObject({ outcome: 'unconfirmed', reason: 'connection' });
  });

  it('ends what touches a list when every card lets go of it', async () => {
    const { ops, card } = await setup();
    const write: Operation = ops.start(checkOff());
    card.release();
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(write).toMatchObject({ outcome: 'unknown', reason: 'lease' });
  });
});

describe('the version floor', () => {
  it('reads versions by number, never as text', () => {
    expect(parseVersion('2024.10.2')).toEqual([2024, 10, 2]);
    expect(parseVersion('2026.11.0b3')).toEqual([2026, 11, 0]);
    expect(parseVersion('2025.12.0.dev20251101')).toEqual([2025, 12, 0]);
    expect(parseVersion('2024.1')).toEqual([2024, 1, 0]);
    for (const bad of ['', 'dev', '2024.13.0', '24.1.0', 2024, undefined]) {
      expect(parseVersion(bad)).toBeNull();
    }
  });

  it('writes from 2024.1 with a transport, and never on an unknown version', () => {
    const hass = (version: unknown, transport = true) =>
      ({
        config: { version },
        ...(transport ? { callWS: () => Promise.resolve() } : {}),
      }) as never;
    expect(canWrite(hass('2024.1.0'))).toBe(true);
    expect(canWrite(hass('2024.10.0'))).toBe(true);
    expect(canWrite(hass('2023.12.4'))).toBe(false);
    expect(canWrite(hass('2024.9.0', false))).toBe(false);
    expect(canWrite(hass(undefined))).toBe(false);
    expect(canWrite(undefined)).toBe(false);
  });
});
