/**
 * The to-do store (spec §3.1): one per page, holding what every card with lists shares, keyed by
 * connection, list and item. Raw snapshots in provider order, availability, freshness and the
 * write coordinator ({@link TodoOps}); everything per card (order, names, colors, filter) is
 * derived by each card from these, so two cards ordering the same lists differently never
 * disagree.
 *
 * A card holds a {@link TodoConsumer} and calls `update` whenever its lists, its `hass` or its
 * connection may have changed, and `release` when it disconnects. Leases follow: a list is
 * subscribed while some consumer holds it, and unsubscribed 5 s after the last lets go. A list new
 * to the page starts from the snapshot this browser kept of it (`cache.ts`), ready but not fresh,
 * until its subscription delivers.
 *
 * Four generations decide what a snapshot or a result may prove (spec §3.1): the connection's,
 * which moves when `hass.connection` is replaced or comes back; a list's lease, which moves each
 * time it is subscribed afresh, so a resubscription's first snapshot is a baseline; a list's
 * snapshot sequence, in order of receipt; and each write's operation id ({@link TodoOps}).
 */

import { readTodoCache, removeTodoCache, writeTodoCache } from './cache';
import { Checkoffs } from './checkoff';
import { type Due, NO_DUE, nextBoundary, parseDue, placeholderInstant } from './due';
import type { TodoKit } from './kit';
import { REPEATING_PLATFORMS } from './move';
import { AddLedger, type OpsHost, TodoOps } from './ops';
import { READS_FROM, atLeast, parseVersion } from './version';
import { FEATURE } from './writes';
import { Zone } from './zone';
import type { Hass, HassEntity } from '../config/types';

type Connection = NonNullable<Hass['connection']>;

/** A to-do as the store holds it, shared by every card (spec §3.2's `TodoItemState`). */
export interface TodoItem {
  readonly listId: string;
  /** The provider's id; null where it sent none or an empty one. */
  readonly uid: string | null;
  /**
   * Whether the item can be written to: its uid is present and appears once in the list. One
   * without is drawn read-only, under a key of its place (`list:#n`).
   */
  readonly identity: boolean;
  /** Its place in the provider's order. */
  readonly providerIndex: number;
  readonly summary: string;
  /** Notes; an empty string reads as none. */
  readonly description: string | null;
  /** `needs_action` and "no status" are open; only `completed` is completed. */
  readonly state: 'open' | 'completed';
  /** Home Assistant sent no status: open everywhere but Move, which needs a known one. */
  readonly noStatus: boolean;
  readonly due: Due;
  /** When it was completed, where the provider says (Home Assistant 2025.12 and later). */
  readonly completedAt?: number;
  /** The sequence of the snapshot it arrived in. */
  readonly seq: number;
}

/** Why a list shows no items, or that it does. */
export type TodoListStatus =
  'loading' | 'ready' | 'unavailable' | 'notFound' | 'needsVersion' | 'notSetUp' | 'failed';

/** A list as one card reads it. */
export interface TodoList {
  readonly listId: string;
  readonly status: TodoListStatus;
  /** The last good snapshot, in provider order; empty before the first. */
  readonly items: readonly TodoItem[];
  /** The sequence of that snapshot; 0 before the first. */
  readonly seq: number;
  /** Whether the current subscription has delivered since it began. */
  readonly fresh: boolean;
  /** The lease generation of the current subscription. */
  readonly lease: number;
  /** Whether a list that failed is being asked for again (`retry`), which it says while it waits. */
  readonly retrying?: boolean;
  /** How often it has failed since it last answered. */
  readonly failures?: number;
}

/** What changed, told to every consumer holding the list, or to all on a day boundary. */
export interface TodoChange {
  /** The list, or undefined when every list's due flags may have moved. */
  readonly listId?: string;
  /** Uids added, changed and removed by a snapshot, among items with an identity. */
  readonly added: readonly string[];
  readonly changed: readonly string[];
  readonly removed: readonly string[];
}

/** One card's hold on the store. */
export interface TodoConsumer {
  /**
   * Reconciles this card's leases with its lists and `hass`: on connecting, on each change of its
   * lists, on every `hass`, and when `todos.js` arrives. A replaced `hass.connection` moves every
   * lease to the new one.
   */
  update(hass: Hass | undefined, listIds: readonly string[]): void;
  /** A list this card holds, as the store has it now. */
  list(listId: string): TodoList | undefined;
  /** Subscribes every list this card holds afresh (Refresh). */
  refresh(): void;
  /**
   * Subscribes one list that failed afresh (Retry): still failed until Home Assistant answers, and
   * not asked again meanwhile.
   */
  retry(listId: string): void;
  /**
   * One `todo/item/list` for a list, independent of the subscription. Home Assistant's
   * in-memory list, not the provider's revision. Only Move uses it.
   */
  readFresh(listId: string): Promise<TodoItem[]>;
  /** The write coordinator of this card's connection; undefined without one. */
  readonly ops: TodoOps | undefined;
  /** The check-offs of this card's connection; undefined without one. */
  readonly checkoffs: Checkoffs | undefined;
  /** Lets go of every list: on disconnecting. */
  release(): void;
}

/** The store `install` hands every card. */
export interface TodoStore {
  /**
   * A consumer for one card, told of changes to the lists it holds; `owner` names the dashboard
   * card whose check-offs it owns, for a card that owns them.
   */
  consume(onChange: (change: TodoChange) => void, owner?: () => string | undefined): TodoConsumer;
  /**
   * Sends every check-off a card made and still holds, at once, once: the card went away
   * (spec §13.1), whatever other cards still lease its lists.
   *
   * @param cardId - The card
   */
  flush(cardId: string): void;
}

/** Integrations that drop an item once it is completed, which then confirms a completion. */
const DROPS_COMPLETED = new Set(['todoist', 'vikunja', 'grocy']);

/** How long a list stays subscribed after its last consumer lets go. */
export const LINGER = 5_000;
/** How long after the connection comes back a list may stay silent before it is subscribed afresh. */
export const RECONNECT_TIMEOUT = 30_000;
/** How close a push must be to a moved `last_changed` for the subscription to count as alive. */
export const RELOAD_WINDOW = 1_500;
/** How long an available list may wait for its first snapshot before it is read once. */
export const FALLBACK_READ = 8_000;

interface Subscription {
  readonly lease: number;
  closed: boolean;
  /** Silent since the connection came back: an unsubscribe waits for its next push. */
  quiet: boolean;
  /** Whether its unsubscribe was sent. */
  dropped: boolean;
  /** Whether a push or fallback read has supplied a baseline for this subscription. */
  hasBaseline: boolean;
  unsubscribe: Promise<(() => void | Promise<void>) | null>;
}

interface Entry {
  readonly listId: string;
  readonly holders: Set<Consumer>;
  sub: Subscription | null;
  items: TodoItem[];
  /**
   * The snapshot `items` were read from, and the card's zone they were read in (`Zone.key`): a
   * due's date-only placeholder is read in that zone, so a change of zone reads them again
   * (`inZone`) without subscribing again, which would end the writes the list has under way.
   */
  raw?: unknown;
  zone?: string;
  seq: number;
  fresh: boolean;
  /**
   * Its items are the snapshot this browser kept from an earlier page (`cache.ts`), and its
   * subscription has not delivered yet: drawn as ready, never fresh, so no write is sent on them.
   */
  cached: boolean;
  /**
   * Its subscription was sent again on a reconnect and has not answered: the items may predate
   * changes made while the connection was down, so adds to it wait (`OpsHost.list`).
   */
  behind: boolean;
  failure: 'needsVersion' | 'notSetUp' | 'notFound' | 'failed' | null;
  /** Whether it is asked for again while it still says it failed (`TodoConsumer.retry`). */
  retrying?: boolean;
  /** How often it has failed since it last answered. */
  failures?: number;
  /** The state object as last seen; undefined when Home Assistant has none. */
  state: HassEntity | undefined;
  seenState: boolean;
  pushedAt: number;
  linger?: ReturnType<typeof setTimeout>;
  watchdog?: ReturnType<typeof setTimeout>;
  reload?: ReturnType<typeof setTimeout>;
  fallback?: ReturnType<typeof setTimeout>;
}

interface Registry {
  /**
   * Whose snapshots the to-do cache keeps for this connection: the Home Assistant it reaches, by
   * the URL its frontend signed in to, and the user signed in (`cache.ts`).
   */
  readonly scope: string;
  readonly connection: Connection;
  generation: number;
  hass: Hass | undefined;
  readonly lists: Map<string, Entry>;
  readonly ops: TodoOps;
  readonly checkoffs: Checkoffs;
  /** Its `ready` and `disconnected` listeners while it is in use, else null (`retire`). */
  listeners: { ready: () => void; disconnected: () => void } | null;
  /** A card left it for another connection: once nothing uses it, its coordinator is detached. */
  replaced: boolean;
}

interface Consumer {
  readonly notify: (change: TodoChange) => void;
  registry: Registry | null;
  lists: Set<string>;
}

const NO_CHANGE: Omit<TodoChange, 'listId'> = Object.freeze({
  added: [],
  changed: [],
  removed: [],
});

/**
 * The items of a payload, normalized from either shape: pushes carry all six keys with `null`,
 * `todo/item/list` omits absent ones.
 *
 * @param listId - The list
 * @param payload - `{ items }` as Home Assistant sent it
 * @param seq - The sequence the items will carry
 * @param mask - The list's feature bits
 * @returns The items, or null when the payload is malformed
 */
export function normalizeItems(
  listId: string,
  payload: unknown,
  seq: number,
  mask = 0,
): TodoItem[] | null {
  const raw = (payload as { items?: unknown } | null)?.items;
  if (!Array.isArray(raw)) return null;
  const counts = new Map<string, number>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const uid = item.uid;
    if (typeof uid === 'string' && uid) counts.set(uid, (counts.get(uid) ?? 0) + 1);
  }
  return raw.map((item: Record<string, unknown>, providerIndex): TodoItem => {
    const uid = typeof item.uid === 'string' && item.uid ? item.uid : null;
    const completedAt =
      typeof item.completed === 'string' ? Zone.parse(item.completed).getTime() : Number.NaN;
    return {
      listId,
      uid,
      identity: uid !== null && counts.get(uid) === 1,
      providerIndex,
      // Optional in Home Assistant, and pushed as null: an item without one is untitled, not a
      // reason to drop its whole list (RV1 finding 27).
      summary: typeof item.summary === 'string' ? item.summary : '',
      description:
        typeof item.description === 'string' && item.description ? item.description : null,
      state: item.status === 'completed' ? 'completed' : 'open',
      noStatus: item.status !== 'completed' && item.status !== 'needs_action',
      due: item.due == null ? NO_DUE : parseDue(item.due, (mask & FEATURE.date) !== 0),
      ...(Number.isNaN(completedAt) ? {} : { completedAt }),
      seq,
    };
  });
}

/**
 * Whether two items say the same thing, their place and sequence aside.
 *
 * @param a - An item
 * @param b - Another
 * @returns Whether their content is equal
 */
function sameContent(a: TodoItem, b: TodoItem): boolean {
  return (
    a.summary === b.summary &&
    a.description === b.description &&
    a.state === b.state &&
    a.noStatus === b.noStatus &&
    a.completedAt === b.completedAt &&
    JSON.stringify(a.due) === JSON.stringify(b.due) &&
    placeholderInstant(a.due) === placeholderInstant(b.due)
  );
}

/**
 * The uids a snapshot added, changed and removed, among items with an identity.
 *
 * @param before - The previous snapshot
 * @param after - The new one
 * @returns The three sets, in provider order
 */
export function diffItems(
  before: readonly TodoItem[],
  after: readonly TodoItem[],
): Omit<TodoChange, 'listId'> {
  const byUid = (items: readonly TodoItem[]) =>
    new Map(items.filter((item) => item.identity).map((item) => [item.uid as string, item]));
  const was = byUid(before);
  const now = byUid(after);
  const added: string[] = [];
  const changed: string[] = [];
  for (const [uid, item] of now) {
    const old = was.get(uid);
    if (!old) added.push(uid);
    else if (!sameContent(old, item)) changed.push(uid);
  }
  const removed = [...was.keys()].filter((uid) => !now.has(uid));
  return { added, changed, removed };
}

/**
 * The Home Assistant a `hass` belongs to, by the URL its frontend signed in to.
 *
 * @param hass - The `hass`
 * @returns The URL, if it names one
 */
function serverOf(hass: Hass): string | undefined {
  const url = (hass as { auth?: { data?: { hassUrl?: unknown } } }).auth?.data?.hassUrl;
  return typeof url === 'string' && url ? url : undefined;
}

/**
 * Builds the page's store.
 *
 * @param Logger - The card's logger, from the kit
 * @returns The store
 */
export function createTodoStore(Logger: TodoKit['Logger']): TodoStore {
  const registries = new WeakMap<Connection, Registry>();
  /**
   * The adds that may still land and the claims that stand, by Home Assistant, as its URL names
   * it: every connection to it shares one, so neither a connection replaced nor a list let go
   * forgets an add (spec §3.4). Connections whose `hass` names no URL share one too.
   */
  const ledgers = new Map<string, AddLedger>();
  /** The registries in use, for a flush, which looks through every connection. */
  const inUse = new Set<Registry>();
  const consumers = new Set<Consumer>();
  let generations = 0;
  let leases = 0;
  let boundary: ReturnType<typeof setTimeout> | undefined;
  let boundaryAt = 0;

  const onVisible = () => {
    if (document.visibilityState === 'visible') tick();
  };

  /** Tells every consumer that due flags may have moved, and arms the next boundary. */
  function tick(): void {
    for (const consumer of [...consumers]) consumer.notify({ ...NO_CHANGE });
    armBoundary();
  }

  /**
   * Arms the one timer for the next midnight or due instant, while any consumer is left; kept as
   * it is when that moment has not moved, since every `hass` asks.
   */
  function armBoundary(): void {
    if (!consumers.size) {
      clearTimeout(boundary);
      boundary = undefined;
      return;
    }
    const dues: Due[] = [];
    const seen = new Set<Registry>();
    for (const consumer of consumers) {
      const registry = consumer.registry;
      if (!registry || seen.has(registry)) continue;
      seen.add(registry);
      for (const entry of registry.lists.values()) {
        for (const item of inZone(registry, entry)) if (item.state === 'open') dues.push(item.due);
      }
    }
    const now = Date.now();
    const delay = nextBoundary(dues, now);
    if (boundary !== undefined && boundaryAt === now + delay) return;
    clearTimeout(boundary);
    boundaryAt = now + delay;
    boundary = setTimeout(() => {
      boundary = undefined;
      tick();
    }, delay);
  }

  /**
   * Tells every consumer holding a list what changed.
   *
   * @param entry - The list
   * @param change - What changed
   */
  function notify(entry: Entry, change: Omit<TodoChange, 'listId'> = NO_CHANGE): void {
    for (const consumer of [...entry.holders]) {
      consumer.notify({ listId: entry.listId, ...change });
    }
  }

  /**
   * The registry of a connection, made on first use, with its `ready` and `disconnected`
   * listeners, which it takes again where they were let go (`retire`).
   *
   * @param connection - The connection
   * @param server - Its Home Assistant's URL, where the `hass` it came with names one, read only
   * the first time the connection is seen
   * @returns Its registry
   */
  function registryOf(
    connection: Connection,
    server: () => string | undefined,
    user: () => string | undefined,
  ): Registry {
    const known = registries.get(connection);
    if (known) {
      listen(known);
      return known;
    }
    const host: OpsHost = {
      hass: () => registry.hass,
      online: () => connection.connected !== false,
      list: (listId) => {
        const entry = registry.lists.get(listId);
        return (
          entry && {
            items: inZone(registry, entry),
            seq: entry.seq,
            lease: entry.sub?.lease ?? 0,
            fresh: entry.fresh,
            behind: entry.behind,
          }
        );
      },
      changed: (listId) => {
        const entry = registry.lists.get(listId);
        if (entry) notify(entry);
      },
    };
    // One without a URL shares the one ledger of every such connection: never less safe.
    const url = server() ?? '';
    let ledger = ledgers.get(url);
    if (!ledger) {
      ledger = new AddLedger();
      ledgers.set(url, ledger);
    }
    const own = ledger;
    // A connection with no URL may be to any Home Assistant, and one with a URL to the one a
    // connection without could be: each counts the other's adds and claims.
    const overlap = () =>
      url === ''
        ? [...ledgers.values()].filter((each) => each !== own)
        : [ledgers.get('')].filter((each): each is AddLedger => each !== undefined);
    const ops = new TodoOps(host, ledger, overlap);
    const registry: Registry = {
      scope: `${url}|${user() ?? ''}`,
      connection,
      generation: (generations += 1),
      hass: undefined,
      lists: new Map(),
      ops,
      checkoffs: new Checkoffs({
        ops,
        items: (listId) => registry.lists.get(listId)?.items,
        dropsCompleted: (listId) =>
          DROPS_COMPLETED.has(registry.hass?.entities?.[listId]?.platform ?? ''),
        repeats: (listId) =>
          REPEATING_PLATFORMS.includes(registry.hass?.entities?.[listId]?.platform ?? ''),
        changed: host.changed!,
      }),
      listeners: null,
      replaced: false,
    };
    registries.set(connection, registry);
    listen(registry);
    return registry;
  }

  /**
   * Adds a registry's `ready` and `disconnected` listeners, unless it holds them.
   *
   * @param registry - The registry
   */
  function listen(registry: Registry): void {
    inUse.add(registry);
    if (registry.listeners) return;
    const listeners = {
      disconnected: () => registry.ops.disconnected(),
      ready: () => {
        // A `ready` follows a disconnect: what was queued or in flight before it proves nothing.
        registry.generation = generations += 1;
        // Mark subscriptions before any callback can start a write or replace a subscription
        // whose new server id has not been seen yet.
        for (const entry of registry.lists.values()) {
          if (!entry.sub) continue;
          entry.sub.quiet = true;
          entry.sub.hasBaseline = false;
          if (!entry.failure) entry.behind = true;
        }
        registry.ops.invalidate();
        for (const entry of registry.lists.values()) {
          if (entry.failure) {
            open(registry, entry, entry.retrying);
            continue;
          }
          if (!entry.sub) continue;
          // The library sends every subscription again before `ready`; one silent 30 s later is
          // subscribed afresh, as `live-calendars.ts` does for calendars. A push clears the timer.
          clearTimeout(entry.watchdog);
          entry.watchdog = setTimeout(() => {
            Logger.warn(`No to-do update for ${entry.listId} since reconnecting`);
            open(registry, entry);
          }, RECONNECT_TIMEOUT);
        }
      },
    };
    registry.listeners = listeners;
    registry.connection.addEventListener?.('disconnected', listeners.disconnected);
    registry.connection.addEventListener?.('ready', listeners.ready);
  }

  /**
   * Lets a registry no card uses and no list lingers in go of its listeners and its last `hass`,
   * so the connection holds nothing of it; `registryOf` takes them again.
   *
   * @param registry - The registry
   */
  function retire(registry: Registry): void {
    const listeners = registry.listeners;
    if (!listeners || registry.lists.size) return;
    if ([...consumers].some((consumer) => consumer.registry === registry)) return;
    registry.listeners = null;
    registry.hass = undefined;
    inUse.delete(registry);
    registry.connection.removeEventListener?.('disconnected', listeners.disconnected);
    registry.connection.removeEventListener?.('ready', listeners.ready);
  }

  /**
   * Sends a subscription's unsubscribe, once.
   *
   * @param sub - The subscription
   */
  function drop(sub: Subscription): void {
    if (sub.dropped) return;
    sub.dropped = true;
    void sub.unsubscribe
      .then((unsubscribe) => unsubscribe?.())
      .catch((error) => Logger.warn('Could not unsubscribe from a to-do list', error));
  }

  /**
   * Ends a list's subscription. The websocket library sends an unsubscribe made while offline
   * nowhere, and one made after a reconnect but before the subscription pushed with its old id,
   * which may by then name another; so those wait for its next push (`receive`), as
   * `live-calendars.ts` does.
   *
   * @param registry - Its registry
   * @param entry - The list
   */
  function close(registry: Registry, entry: Entry): void {
    const sub = entry.sub;
    entry.sub = null;
    for (const timer of [entry.watchdog, entry.reload, entry.fallback]) clearTimeout(timer);
    entry.watchdog = entry.reload = entry.fallback = undefined;
    if (!sub || sub.closed) return;
    sub.closed = true;
    if (registry.connection.connected !== false && !sub.quiet) drop(sub);
  }

  /**
   * Subscribes a list afresh: a new lease, whose first snapshot is a baseline.
   *
   * @param registry - Its registry
   * @param entry - The list
   * @param retrying - Whether it goes on saying that it failed until it is answered
   */
  function open(registry: Registry, entry: Entry, retrying = false): void {
    close(registry, entry);
    registry.ops.endList(entry.listId);
    entry.retrying = retrying && !!entry.state;
    if (!entry.retrying) entry.failure = null;
    entry.fresh = false;
    entry.behind = false;
    if (!entry.state) {
      notify(entry);
      return;
    }
    const sub: Subscription = {
      lease: (leases += 1),
      closed: false,
      quiet: false,
      dropped: false,
      hasBaseline: false,
      unsubscribe: Promise.resolve(null),
    };
    entry.sub = sub;
    sub.unsubscribe = registry.connection
      .subscribeMessage<unknown>((message) => receive(registry, entry, sub, message), {
        type: 'todo/item/subscribe',
        entity_id: entry.listId,
      })
      .then(
        // A subscribe resolving after its lease is gone is dropped as it resolves (`close`).
        (unsubscribe) => unsubscribe,
        (failure: { code?: string }) => {
          if (entry.sub === sub) refuse(registry, entry, failure?.code);
          return null;
        },
      );
    entry.fallback = setTimeout(() => {
      if (entry.sub !== sub || entry.fresh) return;
      if (!available(entry)) {
        // Its state is what it says from here on, which nothing else tells whoever draws it.
        if (entry.retrying) {
          answered(entry);
          notify(entry);
        }
        return;
      }
      const asked = entry.seq;
      const generation = registry.generation;
      const current = () =>
        entry.sub === sub && entry.seq === asked && registry.generation === generation;
      const fail = () => {
        if (!entry.retrying && (entry.cached || !available(entry))) return;
        // Keep listening: a late push may still recover the list without a retry.
        failed(entry, 'failed');
        notify(entry);
      };
      void read(registry, entry.listId).then(
        (payload) => {
          // Never over a snapshot received after it was asked for.
          // Asked before any push: a baseline, as the subscription's first push is.
          if (!current()) return;
          if (
            !accept(registry, entry, payload, true, () => {
              // Home Assistant samples each push when it queues it on the same socket as the
              // read, so a later push is not an older baseline just because it is the first.
              // A reconnect still needs a push to show that its subscription is current.
              if (!entry.behind) sub.hasBaseline = true;
              if (entry.retrying) answered(entry);
            })
          ) {
            fail();
          }
        },
        (error) => {
          if (!current()) return;
          Logger.warn(`Could not read ${entry.listId} after waiting for its first push`, error);
          fail();
        },
      );
    }, FALLBACK_READ);
    notify(entry);
  }

  /** Notes that a list failed, which ends a Retry of it. */
  function failed(entry: Entry, failure: NonNullable<Entry['failure']>): void {
    entry.failure = failure;
    entry.retrying = false;
    entry.failures = (entry.failures ?? 0) + 1;
  }

  /** Notes that a list answered, a Retry of it or not. */
  function answered(entry: Entry): void {
    entry.failure = null;
    entry.retrying = false;
    entry.failures = 0;
  }

  /**
   * Records why Home Assistant refused a subscription (spec §3.1).
   *
   * @param registry - Its registry
   * @param entry - The list
   * @param code - Home Assistant's error code
   */
  function refuse(registry: Registry, entry: Entry, code: string | undefined): void {
    close(registry, entry);
    registry.ops.refused(entry.listId);
    const version = parseVersion(registry.hass?.config?.version);
    failed(
      entry,
      code === 'unknown_command'
        ? version && !atLeast(version, READS_FROM)
          ? 'needsVersion'
          : 'notSetUp'
        : code === 'invalid_entity_id' || code === 'not_found'
          ? 'notFound'
          : 'failed',
    );
    // A list Home Assistant no longer has is not drawn from the cache on the next page either.
    if (entry.failure === 'notFound') forget(registry, entry);
    notify(entry);
  }

  /**
   * A list's items as the card's zone reads them: read again from their snapshot, under the same
   * sequence number, where the zone changed since. Only a due's date-only placeholder can read
   * otherwise, so nothing a write waits on moves.
   *
   * @param registry - Its registry
   * @param entry - The list
   * @returns Its items
   */
  function inZone(registry: Registry, entry: Entry): TodoItem[] {
    if (entry.zone === Zone.key() || entry.raw === undefined) return entry.items;
    entry.zone = Zone.key();
    const items = normalizeItems(
      entry.listId,
      entry.raw,
      entry.seq,
      registry.ops.mask(entry.listId),
    );
    if (items) entry.items = items;
    return entry.items;
  }

  /**
   * Takes a snapshot pushed or read, unless it is malformed, and shows it to the coordinator. A
   * baseline, answering a request sent before any write it might show, confirms none of them.
   *
   * @param registry - Its registry
   * @param entry - The list
   * @param payload - `{ items }`
   * @param baseline - Whether it is a baseline
   * @param taken - Runs once it is known to be valid, before anything is told of it
   * @returns Whether it was taken
   */
  function accept(
    registry: Registry,
    entry: Entry,
    payload: unknown,
    baseline: boolean,
    taken?: () => void,
  ): boolean {
    const items = normalizeItems(
      entry.listId,
      payload,
      entry.seq + 1,
      registry.ops.mask(entry.listId),
    );
    if (!items) {
      Logger.warn(`Ignored a malformed snapshot of ${entry.listId}`, payload);
      return false;
    }
    taken?.();
    const change = diffItems(inZone(registry, entry), items);
    entry.seq += 1;
    entry.items = items;
    entry.raw = payload;
    entry.zone = Zone.key();
    entry.fresh = true;
    entry.cached = false;
    // Where storage refuses it, the snapshot before it is not left to be drawn next time.
    if (!writeTodoCache(registry.scope, entry.listId, (payload as { items: unknown[] }).items)) {
      removeTodoCache(registry.scope, entry.listId);
    }
    entry.pushedAt = Date.now();
    if (!baseline) registry.ops.snapshot(entry.listId, items, entry.seq, entry.sub?.lease ?? 0);
    else registry.ops.baseline(entry.listId, items);
    registry.checkoffs.snapshot(
      entry.listId,
      items,
      new Set([...change.added, ...change.changed, ...change.removed]),
    );
    notify(entry, change);
    armBoundary();
    return true;
  }

  /**
   * A push of a subscription: dropped when superseded, taken otherwise.
   *
   * @param registry - Its registry
   * @param entry - The list
   * @param sub - The subscription that pushed
   * @param message - The push
   */
  function receive(registry: Registry, entry: Entry, sub: Subscription, message: unknown): void {
    if (sub.closed) {
      // Closed before it could be unsubscribed safely; a push shows its id is current.
      drop(sub);
      return;
    }
    sub.quiet = false;
    // A malformed push answers nothing: the list stays behind a reconnect, its timers run on, and
    // the next push is still the baseline that sends what waited for it. A valid one answers before
    // anything is told of it, so a reconnect something it tells starts is not undone here.
    accept(registry, entry, message, !sub.hasBaseline, () => {
      sub.hasBaseline = true;
      answered(entry);
      entry.behind = false;
      clearTimeout(entry.watchdog);
      clearTimeout(entry.reload);
      entry.watchdog = entry.reload = undefined;
    });
  }

  /**
   * Sends one `todo/item/list`.
   *
   * @param registry - The connection's registry
   * @param listId - The list
   * @returns The payload
   */
  function read(registry: Registry, listId: string): Promise<unknown> {
    const message = { type: 'todo/item/list', entity_id: listId };
    const hass = registry.hass;
    if (typeof hass?.callWS === 'function' && hass.connection === registry.connection) {
      return hass.callWS(message);
    }
    if (typeof registry.connection.sendMessagePromise === 'function') {
      return registry.connection.sendMessagePromise(message);
    }
    return Promise.reject(new Error('No way to read the list'));
  }

  /**
   * Whether a list's entity is available.
   *
   * @param entry - The list
   * @returns Whether its state is neither `unavailable` nor `unknown`
   */
  function available(entry: Entry): boolean {
    return !!entry.state && entry.state.state !== 'unavailable' && entry.state.state !== 'unknown';
  }

  /**
   * Lets go of what a list Home Assistant does not have held: its items, and the snapshot kept for
   * the next page, so an entity made again under the same id never starts from the one removed.
   *
   * @param registry - Its registry
   * @param entry - The list
   */
  function forget(registry: Registry, entry: Entry): void {
    removeTodoCache(registry.scope, entry.listId);
    entry.cached = false;
    entry.items = [];
    entry.raw = undefined;
  }

  /**
   * Reads a list's state from a new `hass`: availability, a state appearing, and the reload rule.
   *
   * An integration reload silences the old subscription with no error, and its `unavailable`
   * flash may never reach a render, so a `last_changed` that moves with no push within
   * {@link RELOAD_WINDOW} before or after it resubscribes the list, once per reload.
   *
   * @param registry - Its registry
   * @param entry - The list
   * @param state - Its state object, if Home Assistant has one
   */
  function observe(registry: Registry, entry: Entry, state: HassEntity | undefined): void {
    const before = entry.state;
    entry.state = state;
    if (!entry.seenState) {
      entry.seenState = true;
      if (state && !entry.sub && !entry.failure) open(registry, entry);
      else if (!state) {
        forget(registry, entry);
        notify(entry);
      }
      return;
    }
    if (before === state) return;
    if (!state) {
      close(registry, entry);
      forget(registry, entry);
      // Gone from Home Assistant: what waited on it, a reconnect's first push among it, ends.
      registry.ops.endList(entry.listId);
      registry.ops.refused(entry.listId);
      entry.fresh = false;
      entry.behind = false;
      // Nor is there anything left to ask for again.
      if (entry.failure === 'failed') answered(entry);
      notify(entry);
      return;
    }
    // One asked for again already (`retry`) is not asked for twice.
    if (
      !before ||
      entry.failure === 'notFound' ||
      (entry.failure === 'failed' && !entry.retrying)
    ) {
      open(registry, entry);
      return;
    }
    if (before.state !== state.state) notify(entry);
    if (before.last_changed === state.last_changed || !entry.sub) return;
    if (Date.now() - entry.pushedAt <= RELOAD_WINDOW || entry.reload) return;
    entry.reload = setTimeout(() => {
      entry.reload = undefined;
      open(registry, entry, entry.retrying);
    }, RELOAD_WINDOW);
  }

  /**
   * Gives a consumer a list: a lease, kept or made.
   *
   * @param consumer - The consumer
   * @param registry - Its registry
   * @param listId - The list
   * @returns The list's entry
   */
  function acquire(consumer: Consumer, registry: Registry, listId: string): Entry {
    let entry = registry.lists.get(listId);
    if (!entry) {
      // The snapshot an earlier page kept, so the list draws at once; its subscription's first
      // push is a baseline over it, telling only what changed meanwhile (`accept`).
      const kept = readTodoCache(registry.scope, listId);
      const items = kept && normalizeItems(listId, kept, 0, registry.ops.mask(listId));
      if (kept && !items) removeTodoCache(registry.scope, listId);
      entry = {
        listId,
        holders: new Set(),
        sub: null,
        items: items ?? [],
        raw: items ? kept : undefined,
        zone: Zone.key(),
        seq: 0,
        fresh: false,
        cached: !!items,
        behind: false,
        failure: null,
        state: undefined,
        seenState: false,
        pushedAt: 0,
      };
      registry.lists.set(listId, entry);
    }
    clearTimeout(entry.linger);
    entry.linger = undefined;
    entry.holders.add(consumer);
    return entry;
  }

  /**
   * Takes a list from a consumer; the last to let go unsubscribes after {@link LINGER}.
   *
   * @param consumer - The consumer
   * @param registry - Its registry
   * @param listId - The list
   */
  function releaseList(consumer: Consumer, registry: Registry, listId: string): void {
    const entry = registry.lists.get(listId);
    if (!entry || !entry.holders.delete(consumer) || entry.holders.size) return;
    entry.linger = setTimeout(() => {
      if (entry.holders.size) return;
      close(registry, entry);
      registry.ops.endList(listId, true);
      registry.lists.delete(listId);
      retire(registry);
    }, LINGER);
  }

  /**
   * Lets a consumer go of every list it holds.
   *
   * @param consumer - The consumer
   */
  function releaseAll(consumer: Consumer): void {
    const registry = consumer.registry;
    if (registry) for (const listId of consumer.lists) releaseList(consumer, registry, listId);
    consumer.lists = new Set();
  }

  return {
    flush(cardId) {
      for (const registry of [...inUse]) registry.checkoffs.flush(cardId);
    },
    consume(onChange, owner) {
      const consumer: Consumer = { notify: onChange, registry: null, lists: new Set() };
      const api: TodoConsumer = {
        update(hass, listIds) {
          const connection = hass?.connection;
          const registry =
            connection && typeof connection.subscribeMessage === 'function'
              ? registryOf(
                  connection,
                  () => serverOf(hass),
                  () => hass.user?.id,
                )
              : null;
          const previous = consumer.registry;
          if (registry !== previous) {
            releaseAll(consumer);
            consumer.registry = registry;
            // What it, or its closed overlay, holds on the old connection is never sent through it
            // (spec §3.4).
            previous?.checkoffs.abandon(api, owner?.());
            // A replaced connection: what its writes would still prove, nothing will see.
            if (registry) registry.replaced = false;
            if (previous && registry) previous.replaced = true;
            if (previous && ![...consumers].some((other) => other.registry === previous)) {
              previous.ops.invalidate();
              if (previous.replaced) previous.ops.detach();
              retire(previous);
            }
          }
          if (!consumers.has(consumer)) {
            consumers.add(consumer);
            if (consumers.size === 1) document.addEventListener('visibilitychange', onVisible);
          }
          if (!registry) {
            consumer.lists = new Set();
            armBoundary();
            return;
          }
          registry.hass = hass;
          const wanted = new Set(listIds);
          const held = consumer.lists;
          for (const listId of held) {
            if (!wanted.has(listId)) releaseList(consumer, registry, listId);
          }
          consumer.lists = wanted;
          for (const listId of wanted) {
            // A list this card takes up that the page holds already, for another card or within
            // its linger, has nothing new to push: the card is told of it, or it would read the
            // list as loading until something about the list next changed.
            const known = !held.has(listId) && registry.lists.get(listId)?.seenState === true;
            observe(registry, acquire(consumer, registry, listId), hass?.states?.[listId]);
            if (known) onChange({ listId, ...NO_CHANGE });
          }
          armBoundary();
        },
        list(listId) {
          const entry = consumer.lists.has(listId)
            ? consumer.registry?.lists.get(listId)
            : undefined;
          if (!entry) return undefined;
          const status: TodoListStatus =
            entry.failure ??
            (!entry.state
              ? 'notFound'
              : !available(entry)
                ? 'unavailable'
                : entry.fresh || entry.cached
                  ? 'ready'
                  : 'loading');
          return {
            listId,
            status,
            items: inZone(consumer.registry!, entry),
            seq: entry.seq,
            fresh: entry.fresh,
            lease: entry.sub?.lease ?? 0,
            ...(entry.retrying && { retrying: true }),
            ...(entry.failures && { failures: entry.failures }),
          };
        },
        retry(listId) {
          const registry = consumer.registry;
          const entry = consumer.lists.has(listId) ? registry?.lists.get(listId) : undefined;
          if (registry && entry?.failure === 'failed' && !entry.retrying) {
            open(registry, entry, true);
          }
        },
        refresh() {
          const registry = consumer.registry;
          if (!registry) return;
          for (const listId of consumer.lists) {
            const entry = registry.lists.get(listId);
            if (entry) open(registry, entry);
          }
        },
        async readFresh(listId) {
          const registry = consumer.registry;
          if (!registry) throw new Error('No connection');
          const generation = registry.generation;
          const payload = await read(registry, listId);
          // An answer from a connection the card left, one that came back meanwhile, or a list
          // the card no longer holds, describes nothing it shows.
          if (
            consumer.registry !== registry ||
            registry.generation !== generation ||
            !consumer.lists.has(listId)
          ) {
            throw new Error(`A stale read of ${listId}`);
          }
          const items = normalizeItems(
            listId,
            payload,
            registry.lists.get(listId)?.seq ?? 0,
            registry.ops.mask(listId),
          );
          if (!items) throw new Error(`A malformed list of ${listId}`);
          return items;
        },
        get ops() {
          return consumer.registry?.ops;
        },
        get checkoffs() {
          return consumer.registry?.checkoffs;
        },
        release() {
          const registry = consumer.registry;
          releaseAll(consumer);
          consumer.registry = null;
          if (consumers.delete(consumer) && !consumers.size) {
            document.removeEventListener('visibilitychange', onVisible);
          }
          // The last to use a connection another card left, such as a move's own lease, lets it go.
          if (registry?.replaced && ![...consumers].some((other) => other.registry === registry)) {
            registry.ops.invalidate();
            registry.ops.detach();
          }
          if (registry) retire(registry);
          armBoundary();
        },
      };
      return api;
    },
  };
}
