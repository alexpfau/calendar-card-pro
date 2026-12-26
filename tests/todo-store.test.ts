/**
 * The to-do store (spec §3.1) against a fake Home Assistant: leases shared between cards and the
 * overlay, both payload shapes, the uid diff, malformed snapshots, availability, the reconnect
 * watchdog, the silent reload, the classified failures, the fallback read, superseded
 * subscriptions and a replaced connection.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeTodoHass, listState, pushed } from './helpers/todo-fakes';
import { CACHE, VERSION } from '../src/config/constants';
import { CACHE as TODO_CACHE, todoCacheKey } from '../src/todos/cache';
import { NO_DUE, placeholderInstant } from '../src/todos/due';
import {
  FALLBACK_READ,
  LINGER,
  RECONNECT_TIMEOUT,
  RELOAD_WINDOW,
  type TodoChange,
  createTodoStore,
  diffItems,
  normalizeItems,
} from '../src/todos/store';
import { editWrite } from '../src/todos/writes';
import { useZone } from '../src/todos/zone';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';

const Logger = { warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

/** Lets pending promises settle without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  Logger.warn.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  // Each test is a page of its own: none starts from the snapshots another kept (`cache.ts`).
  localStorage.clear();
});

/** A store with one card holding the given lists. */
function setup(lists: Record<string, string> = { [CHORES]: '1' }, options = {}) {
  const fake = fakeTodoHass({ lists, ...options });
  const store = createTodoStore(Logger);
  const changes: TodoChange[] = [];
  const card = store.consume((change) => changes.push(change));
  card.update(fake.hass, Object.keys(lists));
  return { fake, store, card, changes };
}

describe('snapshots', () => {
  it('reads both payload shapes alike: pushes with nulls, a read without the keys', () => {
    const push = normalizeItems(CHORES, { items: [pushed('a', 'Water the plants')] }, 1);
    const read = normalizeItems(
      CHORES,
      { items: [{ uid: 'a', summary: 'Water the plants', status: 'needs_action' }] },
      1,
    );
    expect(read).toEqual(push);
    expect(push?.[0]).toMatchObject({ uid: 'a', state: 'open', noStatus: false, due: NO_DUE });
  });

  it('reads an empty description as none, no status as open, and a completion time', () => {
    const [none, blank, done] = normalizeItems(
      CHORES,
      {
        items: [
          pushed('a', 'Sort the post', { status: null, description: '' }),
          pushed('b', 'Feed the cat', { status: 'unknown_state' }),
          pushed('c', 'Bake bread', {
            status: 'completed',
            completed: '2026-11-19T18:00:00+00:00',
          }),
        ],
      },
      1,
    )!;
    expect(none).toMatchObject({ state: 'open', noStatus: true, description: null });
    expect(blank).toMatchObject({ state: 'open', noStatus: true });
    expect(done).toMatchObject({ state: 'completed', noStatus: false });
    expect(done.completedAt).toBe(Date.UTC(2026, 10, 19, 18));
  });

  it('reads an item without a title as an empty one, the rest of its list as ever', () => {
    // Home Assistant's TodoItem.summary is optional, and a push sends every field, null included.
    const items = normalizeItems(
      CHORES,
      { items: [pushed('a', 'Water the plants'), pushed('b', null as unknown as string)] },
      1,
    );
    expect(items?.map((item) => [item.uid, item.summary])).toEqual([
      ['a', 'Water the plants'],
      ['b', ''],
    ]);
    // A read leaves the key out where it is null.
    expect(
      normalizeItems(CHORES, { items: [{ uid: 'c', status: 'needs_action' }] }, 1)?.[0],
    ).toMatchObject({ uid: 'c', summary: '' });
  });

  it('gives an item no identity where its uid is missing, empty or repeated', () => {
    const items = normalizeItems(
      CHORES,
      {
        items: [
          pushed(null, 'One'),
          pushed('', 'Two'),
          pushed('x', 'Three'),
          pushed('x', 'Four'),
          pushed('y', 'Five'),
        ],
      },
      1,
    )!;
    expect(items.map((item) => [item.uid, item.identity, item.providerIndex])).toEqual([
      [null, false, 0],
      [null, false, 1],
      ['x', false, 2],
      ['x', false, 3],
      ['y', true, 4],
    ]);
  });

  it('diffs by uid into added, changed and removed, leaving items without identity out', () => {
    const before = normalizeItems(
      CHORES,
      { items: [pushed('a', 'One'), pushed('b', 'Two'), pushed('c', 'Three'), pushed(null, 'N')] },
      1,
    )!;
    const after = normalizeItems(
      CHORES,
      {
        items: [
          pushed('c', 'Three'),
          pushed('b', 'Two', { status: 'completed' }),
          pushed('d', 'Four'),
          pushed(null, 'M'),
        ],
      },
      2,
    )!;
    expect(diffItems(before, after)).toEqual({ added: ['d'], changed: ['b'], removed: ['a'] });
  });

  it('ignores a malformed snapshot with a warning, keeping the last good one', async () => {
    const { fake, card } = setup();
    await settle();
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    for (const bad of [{ items: 'no' }, { items: ['b'] }, null]) {
      fake.live(CHORES)[0].push(bad);
    }
    expect(Logger.warn).toHaveBeenCalledTimes(3);
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', seq: 1 });
    expect(card.list(CHORES)?.items.map((item) => item.summary)).toEqual(['Water the plants']);
  });

  it('numbers each accepted snapshot, and tells the card what changed', async () => {
    const { fake, card, changes } = setup();
    await settle();
    changes.length = 0;
    fake.push(CHORES, [pushed('a', 'One')]);
    fake.push(CHORES, [pushed('a', 'One'), pushed('b', 'Two')]);
    expect(card.list(CHORES)?.seq).toBe(2);
    expect(changes).toEqual([
      { listId: CHORES, added: ['a'], changed: [], removed: [] },
      { listId: CHORES, added: ['b'], changed: [], removed: [] },
    ]);
  });
});

describe('leases', () => {
  it('subscribes once for two cards, and lets go 5 s after the last of them', async () => {
    const { fake, store, card } = setup();
    const other = store.consume(() => {});
    other.update(fake.hass, [CHORES]);
    await settle();
    expect(fake.of(CHORES)).toHaveLength(1);

    fake.push(CHORES, [pushed('a', 'One')]);
    expect(other.list(CHORES)?.items).toBe(card.list(CHORES)?.items);

    card.release();
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(fake.live(CHORES)).toHaveLength(1);
    other.release();
    await vi.advanceTimersByTimeAsync(LINGER - 1);
    expect(fake.live(CHORES)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.live(CHORES)).toHaveLength(0);
  });

  it('keeps the subscription for the overlay opened and closed within the linger', async () => {
    const { fake, store } = setup();
    await settle();
    const overlay = store.consume(() => {});
    overlay.update(fake.hass, [CHORES]);
    overlay.release();
    const again = store.consume(() => {});
    await vi.advanceTimersByTimeAsync(LINGER - 1);
    again.update(fake.hass, [CHORES]);
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(fake.of(CHORES)).toHaveLength(1);
  });

  it('subscribes a list added to a card, and lets go of one taken away', async () => {
    const { fake, card } = setup({ [CHORES]: '1', [SHOPPING]: '2' });
    await settle();
    card.update(fake.hass, [SHOPPING]);
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(fake.live(CHORES)).toHaveLength(0);
    expect(card.list(CHORES)).toBeUndefined();
    expect(fake.live(SHOPPING)).toHaveLength(1);
  });

  it('unsubscribes a subscription that resolves after its lease is gone', async () => {
    const fake = fakeTodoHass({ lists: { [CHORES]: '1' } });
    let resolve!: (unsubscribe: () => void) => void;
    const unsubscribe = vi.fn();
    fake.connection.subscribeMessage = vi.fn(
      () => new Promise<() => void>((done) => (resolve = done)),
    );
    const card = createTodoStore(Logger).consume(() => {});
    card.update(fake.hass, [CHORES]);
    card.release();
    await vi.advanceTimersByTimeAsync(LINGER);
    resolve(unsubscribe);
    await settle();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('handles a rejected unsubscribe when the last lease expires', async () => {
    const fake = fakeTodoHass({ lists: { [CHORES]: '1' } });
    const failure = new Error('Subscription already ended');
    const unsubscribe = vi.fn(async () => {
      throw failure;
    });
    fake.connection.subscribeMessage = vi.fn(async () => unsubscribe);
    const card = createTodoStore(Logger).consume(() => {});
    card.update(fake.hass, [CHORES]);
    card.release();
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(Logger.warn).toHaveBeenCalledWith(expect.stringContaining('unsubscribe'), failure);
  });

  it('holds an unsubscribe made after a reconnect, or offline, until the next push', async () => {
    const { fake, card } = setup({ [CHORES]: '1', [SHOPPING]: '0' });
    await settle();
    fake.emit('disconnected');
    card.update(fake.hass, [CHORES]);
    await vi.advanceTimersByTimeAsync(LINGER);
    fake.emit('ready');
    card.update(fake.hass, []);
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(fake.live(CHORES)).toHaveLength(1);
    expect(fake.live(SHOPPING)).toHaveLength(1);
    fake.push(CHORES, []);
    fake.push(SHOPPING, []);
    await settle();
    expect(fake.live(CHORES)).toHaveLength(0);
    expect(fake.live(SHOPPING)).toHaveLength(0);
  });

  it('ignores a superseded subscription, and subscribes every list afresh on Refresh', async () => {
    const { fake, card } = setup();
    await settle();
    const first = fake.live(CHORES)[0];
    fake.push(CHORES, [pushed('a', 'One')]);
    const lease = card.list(CHORES)?.lease;
    card.refresh();
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'loading', fresh: false });
    expect(card.list(CHORES)?.lease).toBeGreaterThan(lease!);
    first.deliver({ items: [pushed('z', 'Old')] });
    expect(card.list(CHORES)?.items.map((item) => item.uid)).toEqual(['a']);
    fake.push(CHORES, [pushed('b', 'Two')]);
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', seq: 2 });
  });

  it('moves every lease to a replaced connection', async () => {
    const { fake, card } = setup();
    await settle();
    const next = fakeTodoHass({ lists: { [CHORES]: '1' } });
    card.update(next.hass, [CHORES]);
    await vi.advanceTimersByTimeAsync(LINGER);
    expect(fake.live(CHORES)).toHaveLength(0);
    expect(next.live(CHORES)).toHaveLength(1);
    expect(card.ops).toBeDefined();
  });
});

describe('a list another consumer holds already', () => {
  it('is told to a consumer taking it up, which has nothing new to wait for', async () => {
    const { fake, store } = setup();
    await settle();
    fake.push(CHORES, [pushed('a', 'Water the plants')]);

    const told: TodoChange[] = [];
    const later = store.consume((change) => told.push(change));
    later.update(fake.hass, [CHORES]);
    expect(told).toEqual([{ listId: CHORES, added: [], changed: [], removed: [] }]);
    expect(later.list(CHORES)).toMatchObject({ status: 'ready', fresh: true });
    // Held already, it is not told again.
    later.update(fake.hass, [CHORES]);
    expect(told).toHaveLength(1);
  });
});

describe('availability and freshness', () => {
  it('is loading until the subscription delivers, and a fresh [] is ready and empty', async () => {
    const { fake, card } = setup();
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'loading', items: [] });
    fake.push(CHORES, []);
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', items: [], fresh: true });
  });

  it('reads unavailable and unknown states as unavailable, keeping the subscription', async () => {
    const { fake, card } = setup();
    await settle();
    fake.push(CHORES, [pushed('a', 'One')]);
    for (const state of ['unavailable', 'unknown']) {
      card.update(fake.withState(CHORES, listState(CHORES, state)), [CHORES]);
      expect(card.list(CHORES)?.status).toBe('unavailable');
    }
    expect(fake.of(CHORES)).toHaveLength(1);
  });

  it('reads a list with no state as not found, and subscribes once its state appears', async () => {
    const { fake, card } = setup({});
    card.update(fake.hass, [CHORES]);
    await settle();
    expect(card.list(CHORES)?.status).toBe('notFound');
    expect(fake.of(CHORES)).toHaveLength(0);
    card.update(fake.withState(CHORES, listState(CHORES, '0')), [CHORES]);
    await settle();
    expect(fake.of(CHORES)).toHaveLength(1);
  });
});

describe('the snapshots an earlier page kept', () => {
  /** One Home Assistant and one user, across the pages of a test. */
  const HOME = { url: 'http://home.local:8123', user: 'anna' };
  const SCOPE = `${HOME.url}|${HOME.user}`;

  /** A page of that Home Assistant holding the list, its options laid over it. */
  const page = (options: Record<string, unknown> = {}) =>
    setup({ [CHORES]: '1' }, { ...HOME, ...options });

  /** A page that holds the list long enough for its subscription to deliver once. */
  async function earlierPage(items: unknown[]) {
    const { fake, card } = page();
    await settle();
    fake.push(CHORES, items);
    card.release();
  }

  it('draws a list at once from the last snapshot, ready but never fresh', async () => {
    await earlierPage([pushed('a', 'Water the plants'), pushed('b', 'Feed the cat')]);

    const { fake, card } = page();
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', fresh: false, seq: 0 });
    expect(card.list(CHORES)?.items.map((item) => item.summary)).toEqual([
      'Water the plants',
      'Feed the cat',
    ]);
    // Nothing is written on the kept items: a write waits for the subscription to deliver.
    expect(card.ops?.listGate(CHORES, 0)).toBe('lease');
    expect(card.ops?.itemGate(CHORES, 'a', 0)).toBe('lease');
    await settle();
    expect(fake.of(CHORES)).toHaveLength(1);
  });

  it('reads a cached placeholder with the list’s current due capabilities', async () => {
    const due = '2026-11-22T23:59:59Z';
    await earlierPage([pushed('a', 'Water the plants', { due })]);
    const timed = page({
      lists: { [CHORES]: { state: '1', attributes: { supported_features: 103 } } },
    });
    const dated = page({
      lists: { [CHORES]: { state: '1', attributes: { supported_features: 127 } } },
    });
    expect(timed.card.list(CHORES)?.items[0]?.due).toEqual({
      kind: 'datetime',
      at: Date.parse(due),
    });
    expect(dated.card.list(CHORES)?.items[0]?.due).toMatchObject({ kind: 'date', d: 22 });
  });

  it('tells only what changed meanwhile once the subscription delivers', async () => {
    await earlierPage([pushed('a', 'Water the plants'), pushed('b', 'Feed the cat')]);

    const { fake, card, changes } = page();
    await settle();
    changes.length = 0;
    fake.push(CHORES, [pushed('a', 'Water the plants'), pushed('b', 'Feed the cat')]);
    expect(changes).toEqual([{ listId: CHORES, added: [], changed: [], removed: [] }]);
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', fresh: true, seq: 1 });

    fake.push(CHORES, [pushed('a', 'Water the plants'), pushed('c', 'Bake bread')]);
    expect(changes[changes.length - 1]).toEqual({
      listId: CHORES,
      added: ['c'],
      changed: [],
      removed: ['b'],
    });
  });

  it('keeps the newest snapshot, an empty one included', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    await earlierPage([]);

    const { card } = page();
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', items: [] });
  });

  it('keeps the event cache’s rules, which todos.js holds a copy of', () => {
    expect(TODO_CACHE).toEqual({
      TODO_CACHE_KEY_PREFIX: CACHE.TODO_CACHE_KEY_PREFIX,
      MAX_STALE_HOURS: CACHE.MAX_STALE_HOURS,
    });
    expect(todoCacheKey(SCOPE, CHORES)).toBe(
      `${CACHE.TODO_CACHE_KEY_PREFIX}${SCOPE}|${CHORES}_${VERSION.CURRENT}`,
    );
  });

  it('draws nothing kept by another version, too old or malformed, and removes the last two', () => {
    const key = todoCacheKey(SCOPE, CHORES);
    const day = 24 * 60 * 60 * 1000;
    const entry = (timestamp: number, items: unknown) => JSON.stringify({ timestamp, items });
    const entries = [
      [entry(Date.now() - day, [pushed('a', 'Old')]), null],
      [entry(Date.now(), 'not a list'), null],
      [entry(Date.now(), [7]), null],
      ['{', null],
    ] as const;
    for (const [stored, after] of entries) {
      localStorage.setItem(key, stored);
      const { card } = page();
      expect(card.list(CHORES)?.status).toBe('loading');
      expect(localStorage.getItem(key)).toBe(after);
      card.release();
    }
    localStorage.setItem(
      key.replace(VERSION.CURRENT, 'v0.0.1'),
      entry(Date.now(), [pushed('a', 'x')]),
    );
    expect(page().card.list(CHORES)?.status).toBe('loading');
  });

  it('forgets the snapshot before one storage refuses, rather than draw it next time', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    const { fake, card } = page();
    await settle();
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    fake.push(CHORES, [pushed('b', 'Feed the cat')]);
    setItem.mockRestore();
    card.release();

    expect(localStorage.getItem(todoCacheKey(SCOPE, CHORES))).toBeNull();
    expect(page().card.list(CHORES)?.status).toBe('loading');
  });

  it('clears a check-off refused on a kept row once the list loads, unchanged', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    const { fake, card } = page();
    await settle();
    const press = { listId: CHORES, uid: 'a', current: 'open', cardId: 'card' } as const;
    expect(card.checkoffs?.press(press)).toBe('blocked');
    expect(card.checkoffs?.of(CHORES, 'a')).toMatchObject({ state: 'failed', reason: 'lease' });

    // Its first snapshot says nothing changed, and the row no longer says it is loading.
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    expect(card.checkoffs?.of(CHORES, 'a')).toBeUndefined();
    expect(card.checkoffs?.press(press)).toBe('held');
  });

  it('draws nothing another Home Assistant or another user kept', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    expect(page({ url: 'http://cabin.local:8123' }).card.list(CHORES)?.status).toBe('loading');
    expect(page({ user: 'ben' }).card.list(CHORES)?.status).toBe('loading');
    expect(page().card.list(CHORES)?.status).toBe('ready');
  });

  it('forgets the snapshot before one storage drops without a word', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    const { fake, card } = page();
    await settle();
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => undefined);
    fake.push(CHORES, [pushed('b', 'Feed the cat')]);
    setItem.mockRestore();
    card.release();

    expect(localStorage.getItem(todoCacheKey(SCOPE, CHORES))).toBeNull();
  });

  it('reads as loading once subscribed afresh after its first push, not as kept', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    const { fake, card } = page();
    await settle();
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    card.refresh();
    expect(card.list(CHORES)?.status).toBe('loading');
  });

  it('forgets a list a page finds with no state, so one made again starts afresh', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    // A page that finds the list gone: notFound, and nothing kept.
    const gone = setup({}, HOME);
    gone.card.update(gone.fake.hass, [CHORES]);
    expect(gone.card.list(CHORES)).toMatchObject({ status: 'notFound', items: [] });
    expect(localStorage.getItem(todoCacheKey(SCOPE, CHORES))).toBeNull();
    // Made again under the same id: loading, never the removed list's items.
    gone.card.update(gone.fake.withState(CHORES, listState(CHORES, '0')), [CHORES]);
    expect(gone.card.list(CHORES)).toMatchObject({ status: 'loading', items: [] });
  });

  it('forgets a list whose state goes while the page shows it', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    const { fake, card } = page();
    await settle();
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    card.update(fake.withState(CHORES, undefined), [CHORES]);
    expect(card.list(CHORES)).toMatchObject({ status: 'notFound', items: [] });
    expect(localStorage.getItem(todoCacheKey(SCOPE, CHORES))).toBeNull();
    card.update(fake.withState(CHORES, listState(CHORES, '0')), [CHORES]);
    expect(card.list(CHORES)).toMatchObject({ status: 'loading', items: [] });
  });

  it('forgets a list Home Assistant no longer has', async () => {
    await earlierPage([pushed('a', 'Water the plants')]);
    const { card } = page({ refuse: { [CHORES]: 'not_found' } });
    await settle();
    expect(card.list(CHORES)?.status).toBe('notFound');
    expect(localStorage.getItem(todoCacheKey(SCOPE, CHORES))).toBeNull();
  });
});

describe('failures', () => {
  it.each([
    ['unknown_command', '2023.11.3', 'needsVersion'],
    ['unknown_command', '2026.11.0', 'notSetUp'],
    ['invalid_entity_id', '2026.11.0', 'notFound'],
    ['not_found', '2026.11.0', 'notFound'],
    ['home_assistant_error', '2026.11.0', 'failed'],
  ])('reads %s on %s as %s', async (code, version, status) => {
    const { card } = setup({ [CHORES]: '1' }, { refuse: { [CHORES]: code }, version });
    await settle();
    expect(card.list(CHORES)?.status).toBe(status);
  });

  it('asks no second time for a list whose Retry is on its way, and ends it with the list (942)', async () => {
    const refuse = { [CHORES]: 'home_assistant_error' };
    const { fake, card } = setup({ [CHORES]: '1' }, { refuse });
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'failed' });
    delete fake.refuse[CHORES];
    card.retry(CHORES);
    const asked = fake.subscriptions.length;
    const busy = { status: 'failed', retrying: true };

    // Its entity moves for a reason of its own.
    card.update(fake.withState(CHORES, listState(CHORES, '1')), [CHORES]);
    await settle();
    expect(fake.subscriptions).toHaveLength(asked);
    expect(card.list(CHORES)).toMatchObject(busy);
    // Connected again, it is asked anew, and says the same meanwhile.
    fake.emit('disconnected');
    fake.emit('ready');
    await settle();
    expect(fake.subscriptions).toHaveLength(asked + 1);
    expect(card.list(CHORES)).toMatchObject(busy);
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    expect(card.list(CHORES)).toMatchObject({ status: 'ready' });

    // Gone from Home Assistant while it waits.
    fake.refuse[CHORES] = 'home_assistant_error';
    card.refresh();
    await settle();
    delete fake.refuse[CHORES];
    card.retry(CHORES);
    expect(card.list(CHORES)).toMatchObject(busy);
    card.update(fake.withState(CHORES, undefined), [CHORES]);
    expect(card.list(CHORES)).toMatchObject({ status: 'notFound' });
    expect(card.list(CHORES)?.retrying).toBeUndefined();
  });

  it('says so when a Retry ends as its list is unavailable (942)', async () => {
    const refuse = { [CHORES]: 'home_assistant_error' };
    const { fake, card, changes } = setup({ [CHORES]: '1' }, { refuse });
    await settle();
    delete fake.refuse[CHORES];
    card.retry(CHORES);
    card.update(fake.withState(CHORES, listState(CHORES, 'unavailable')), [CHORES]);
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'failed', retrying: true });
    changes.length = 0;
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    expect(card.list(CHORES)).toMatchObject({ status: 'unavailable' });
    expect(card.list(CHORES)?.retrying).toBeUndefined();
    expect(changes.map((change) => change.listId)).toContain(CHORES);
  });

  it('asks for one failed list again, which stays failed until it answers (942)', async () => {
    const { fake, card } = setup(
      { [CHORES]: '1', [SHOPPING]: '1' },
      { refuse: { [CHORES]: 'home_assistant_error', [SHOPPING]: 'home_assistant_error' } },
    );
    card.update(fake.hass, [CHORES, SHOPPING]);
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'failed', failures: 1 });
    card.retry(CHORES);
    expect(card.list(CHORES)).toMatchObject({ status: 'failed', retrying: true });
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'failed', failures: 2 });
    expect(card.list(CHORES)?.retrying).toBeUndefined();

    delete fake.refuse[CHORES];
    card.retry(CHORES);
    card.retry(CHORES);
    await settle();
    // Asked once, and the other list not at all.
    expect(fake.subscriptions.map((each) => each.listId)).toEqual([CHORES]);
    // Nothing pushed: read once, as any list is, and failed again where that fails too.
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.reads[0].reject(new Error('Read failed'));
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'failed', failures: 3 });
    expect(card.list(CHORES)?.retrying).toBeUndefined();

    card.retry(CHORES);
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.reads[1].resolve({ items: [pushed('a', 'Water the plants')] });
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'ready' });
    expect(card.list(CHORES)?.failures).toBeUndefined();
    // Nothing to ask of a list that works.
    const asked = fake.subscriptions.length;
    card.retry(CHORES);
    expect(fake.subscriptions).toHaveLength(asked);
  });

  it('retries a failed list on its next state change, and every failure on ready', async () => {
    const { fake, card } = setup({ [CHORES]: '1' }, { refuse: { [CHORES]: 'oops' } });
    await settle();
    delete fake.refuse[CHORES];
    card.update(fake.withState(CHORES, listState(CHORES, '2')), [CHORES]);
    await settle();
    expect(card.list(CHORES)?.status).toBe('loading');

    fake.refuse[CHORES] = 'unknown_command';
    card.refresh();
    await settle();
    expect(card.list(CHORES)?.status).toBe('notSetUp');
    delete fake.refuse[CHORES];
    fake.emit('disconnected');
    fake.emit('ready');
    await settle();
    expect(card.list(CHORES)?.status).toBe('loading');
  });
});

describe('reconnecting', () => {
  it('subscribes afresh a list silent 30 s after ready, and leaves one that pushed', async () => {
    const { fake, card } = setup({ [CHORES]: '1', [SHOPPING]: '0' });
    await settle();
    fake.emit('disconnected');
    fake.emit('ready');
    await vi.advanceTimersByTimeAsync(RECONNECT_TIMEOUT - 1);
    fake.push(SHOPPING, []);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.of(CHORES)).toHaveLength(2);
    expect(fake.of(SHOPPING)).toHaveLength(1);
    expect(card.list(CHORES)?.status).toBe('loading');
  });
});

describe('a silent reload', () => {
  /** A `hass` whose list state moved `last_changed`, as an integration reload does. */
  const moved = (fake: ReturnType<typeof fakeTodoHass>, at: string) =>
    fake.withState(CHORES, listState(CHORES, '1', { last_changed: at }));

  it('resubscribes once when last_changed moves with no push within 1.5 s', async () => {
    const { fake, card } = setup();
    await settle();
    fake.push(CHORES, [pushed('a', 'One')]);
    await vi.advanceTimersByTimeAsync(5_000);
    card.update(moved(fake, '2026-11-20T10:00:05+00:00'), [CHORES]);
    await vi.advanceTimersByTimeAsync(10);
    card.update(fake.withState(CHORES, listState(CHORES, 'unavailable')), [CHORES]);
    card.update(moved(fake, '2026-11-20T10:00:06+00:00'), [CHORES]);
    await vi.advanceTimersByTimeAsync(RELOAD_WINDOW);
    expect(fake.of(CHORES)).toHaveLength(2);
  });

  it('does not when a push arrives within the window, before or after', async () => {
    const { fake, card } = setup();
    await settle();
    await vi.advanceTimersByTimeAsync(5_000);
    fake.push(CHORES, [pushed('a', 'One')]);
    await vi.advanceTimersByTimeAsync(RELOAD_WINDOW - 100);
    card.update(moved(fake, '2026-11-20T10:00:05+00:00'), [CHORES]);
    await vi.advanceTimersByTimeAsync(5_000);
    card.update(moved(fake, '2026-11-20T10:00:10+00:00'), [CHORES]);
    await vi.advanceTimersByTimeAsync(RELOAD_WINDOW - 1);
    fake.push(CHORES, [pushed('a', 'One', { status: 'completed' })]);
    await vi.advanceTimersByTimeAsync(RELOAD_WINDOW);
    expect(fake.of(CHORES)).toHaveLength(1);
  });
});

describe('the fallback read', () => {
  it('lets the first push after a fallback snapshot confirm a write', async () => {
    const { fake, card } = setup();
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.reads[0].resolve({ items: [pushed('a', 'Water the plants')] });
    await settle();

    const edit = card.ops!.start(editWrite(CHORES, 'a', { summary: 'Water the ferns' }, 127));
    await settle();
    fake.calls[0].resolve();
    await settle();
    expect(edit.outcome).toBe('acknowledged');

    fake.push(CHORES, [pushed('a', 'Water the ferns')]);
    expect(edit.outcome).toBe('confirmed');
  });

  it.each(['retry', 'late push'])('shows a read failure and recovers by %s', async (recovery) => {
    const { fake, card } = setup();
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.reads[0].reject(new Error('Read failed'));
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'failed', fresh: false });

    if (recovery === 'retry') {
      card.refresh();
      expect(fake.of(CHORES)).toHaveLength(2);
      expect(card.list(CHORES)?.status).toBe('loading');
    }
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', fresh: true });
  });

  it('reads an available list once when no snapshot arrives within 8 s', async () => {
    const { fake, card } = setup();
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    expect(fake.reads).toHaveLength(1);
    fake.reads[0].resolve({ items: [{ uid: 'a', summary: 'One' }] });
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', seq: 1 });
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    expect(fake.reads).toHaveLength(1);
  });

  it('waits for the old subscription to push before dropping it after a failed read and reconnect', async () => {
    const { fake, card } = setup();
    const first = fake.of(CHORES)[0];
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.reads[0].reject(new Error('Read failed'));
    await settle();
    expect(card.list(CHORES)?.status).toBe('failed');

    fake.emit('disconnected');
    fake.emit('ready');
    await settle();
    expect(fake.of(CHORES)).toHaveLength(2);
    expect(first.unsubscribed).toBe(false);

    first.push({ items: [pushed('a', 'Old subscription')] });
    await settle();
    expect(first.unsubscribed).toBe(true);
    expect(card.list(CHORES)?.status).toBe('loading');
    fake.push(CHORES, [pushed('b', 'New subscription')]);
    expect(card.list(CHORES)?.status).toBe('ready');
  });

  it('never overwrites a snapshot that arrived after it was asked for', async () => {
    const { fake, card } = setup();
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.push(CHORES, [pushed('b', 'Pushed')]);
    fake.reads[0].resolve({ items: [{ uid: 'a', summary: 'Read' }] });
    await settle();
    expect(card.list(CHORES)?.items.map((item) => item.summary)).toEqual(['Pushed']);
  });

  it('does not replace a delivered snapshot with an error from the pending read', async () => {
    const { fake, card } = setup();
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    fake.reads[0].reject(new Error('Read failed'));
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'ready', fresh: true, seq: 1 });
  });

  it('drops the answer to a read asked before the connection came back', async () => {
    const { fake, card } = setup();
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    fake.emit('disconnected');
    fake.emit('ready');
    fake.reads[0].resolve({ items: [{ uid: 'a', summary: 'Read' }] });
    await settle();
    expect(card.list(CHORES)).toMatchObject({ status: 'loading', seq: 0 });
  });

  it('does not read a list that delivered, or one that is unavailable', async () => {
    const { fake, card } = setup({ [CHORES]: '1', [SHOPPING]: 'unavailable' });
    await settle();
    fake.push(CHORES, []);
    await vi.advanceTimersByTimeAsync(FALLBACK_READ);
    expect(fake.reads).toHaveLength(0);
    expect(card.list(SHOPPING)?.status).toBe('unavailable');
  });
});

describe('the connection’s listeners', () => {
  const held = (fake: ReturnType<typeof fakeTodoHass>) => [
    fake.listeners.ready.size,
    fake.listeners.disconnected.size,
  ];

  it('are let go once nothing uses the connection, after the linger, and taken again', async () => {
    const { fake, card } = setup();
    await settle();
    fake.push(CHORES, [pushed('a', 'Water the plants')]);
    expect(held(fake)).toEqual([1, 1]);
    const ops = card.ops!;
    card.release();
    await vi.advanceTimersByTimeAsync(LINGER - 1);
    expect(held(fake)).toEqual([1, 1]);
    await vi.advanceTimersByTimeAsync(1);
    expect(held(fake)).toEqual([0, 0]);
    // Nor does it keep the last `hass`: a write through it finds no Home Assistant at all.
    const write = ops.start({
      listId: CHORES,
      uid: 'a',
      service: 'update_item',
      bits: 0,
      confirms: () => true,
    });
    expect(write).toMatchObject({ outcome: 'blocked', reason: 'unavailable' });

    card.update(fake.hass, [CHORES]);
    await settle();
    expect(held(fake)).toEqual([1, 1]);
    // And they still work: a list silent since the connection came back is subscribed afresh.
    fake.emit('disconnected');
    fake.emit('ready');
    await vi.advanceTimersByTimeAsync(RECONNECT_TIMEOUT);
    expect(fake.of(CHORES)).toHaveLength(3);
  });

  it('are let go of a connection a card left for another, and at once where it held no list', async () => {
    const { fake, card } = setup();
    await settle();
    const other = fakeTodoHass({ lists: { [CHORES]: '1' } });
    card.update(other.hass, [CHORES]);
    await vi.advanceTimersByTimeAsync(LINGER);
    expect([held(fake), held(other)]).toEqual([
      [0, 0],
      [1, 1],
    ]);
    const empty = createTodoStore(Logger).consume(() => {});
    const third = fakeTodoHass();
    empty.update(third.hass, []);
    expect(held(third)).toEqual([1, 1]);
    empty.release();
    expect(held(third)).toEqual([0, 0]);
    // And a card with no list that moves to another connection lets the first one go at once.
    const moving = createTodoStore(Logger).consume(() => {});
    const fourth = fakeTodoHass();
    moving.update(fourth.hass, []);
    moving.update(fakeTodoHass().hass, []);
    expect(held(fourth)).toEqual([0, 0]);
  });
});

describe('readFresh', () => {
  it('reads a list once, apart from the subscription', async () => {
    const { fake, card } = setup();
    await settle();
    const fresh = card.readFresh(CHORES);
    expect(fake.reads.map((read) => read.listId)).toEqual([CHORES]);
    fake.reads[0].resolve({ items: [{ uid: 'a', summary: 'One', due: '2026-11-26' }] });
    expect((await fresh).map((item) => [item.uid, item.due])).toEqual([
      ['a', { kind: 'date', y: 2026, m: 11, d: 26 }],
    ]);
    expect(card.list(CHORES)?.status).toBe('loading');
  });

  it('rejects an answer from a connection the card no longer holds the list on', async () => {
    const answer = { items: [{ uid: 'a', summary: 'Old' }] };
    // A replaced connection.
    const replaced = setup();
    await settle();
    const first = replaced.card.readFresh(CHORES);
    replaced.card.update(fakeTodoHass({ lists: { [CHORES]: '1' } }).hass, [CHORES]);
    replaced.fake.reads[0].resolve(answer);
    await expect(first).rejects.toThrow(/stale/);
    // The connection came back while the read was out.
    const back = setup();
    await settle();
    const second = back.card.readFresh(CHORES);
    back.fake.emit('disconnected');
    back.fake.emit('ready');
    back.fake.reads[0].resolve(answer);
    await expect(second).rejects.toThrow(/stale/);
    // The card let go of the list.
    const left = setup();
    await settle();
    const third = left.card.readFresh(CHORES);
    left.card.update(left.fake.hass, []);
    left.fake.reads[0].resolve(answer);
    await expect(third).rejects.toThrow(/stale/);
    // Released.
    const gone = setup();
    await settle();
    const fourth = gone.card.readFresh(CHORES);
    gone.card.release();
    gone.fake.reads[0].resolve(answer);
    await expect(fourth).rejects.toThrow(/stale/);
  });
});

describe('a change of the time zone (backlog item 900)', () => {
  afterEach(() => {
    Zone.use(undefined);
    useZone(Zone);
  });

  it('reads a due again in the new zone, without subscribing again', async () => {
    // A list that stores dates sends a date-only due as 23:59:59 on that day: here 09:59:59 UTC,
    // which is 23:59:59 the day before in Honolulu, and a timed due in UTC.
    useZone(Zone);
    const { fake, card } = setup();
    await settle();
    fake.push(CHORES, [pushed('a', 'Water the plants', { due: '2026-11-26T09:59:59Z' })]);
    const [subscription] = fake.live(CHORES);
    const before = card.list(CHORES)!;
    expect(before.items[0].due).toEqual({
      kind: 'datetime',
      at: Date.UTC(2026, 10, 26, 9, 59, 59),
    });

    Zone.use(createZoneEngine('Pacific/Honolulu')!);
    const after = card.list(CHORES)!;
    expect(after.items[0].due).toEqual({ kind: 'date', y: 2026, m: 11, d: 25 });
    expect(placeholderInstant(after.items[0].due)).toBe(Date.UTC(2026, 10, 26, 9, 59, 59));
    expect(after.seq).toBe(before.seq);
    expect(fake.of(CHORES)).toEqual([subscription]);
    expect(subscription.unsubscribed).toBe(false);
    expect(fake.reads).toEqual([]);

    Zone.use(undefined);
    expect(card.list(CHORES)!.items[0].due).toEqual(before.items[0].due);
  });
});
