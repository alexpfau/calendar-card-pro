/**
 * A fake Home Assistant for to-do tests: a connection that subscribes to `todo/item/subscribe`
 * and lets a test push snapshots, answer `todo/item/list`, and answer each `call_service` and
 * `todo/item/move` as it likes, with `ready` and `disconnected` fired on demand and the listeners
 * for them in view.
 *
 * It refuses `calendar/event/subscribe` with `unknown_command`, as every fake here must unless
 * the test is about live calendars (AGENTS.md), and resolves nothing it does not know.
 */

import type { Hass, HassEntity } from '../../src/config/types';

/** One `todo/item/subscribe` the fake received. */
export interface FakeSubscription {
  readonly listId: string;
  push(payload: unknown): void;
  /** Calls the callback even after an unsubscribe, as a push already on the wire would. */
  deliver(payload: unknown): void;
  unsubscribed: boolean;
}

/** A `call_service` or a `todo/item/move` the fake received, with a way to answer it. */
export interface FakeCall {
  readonly message: Record<string, unknown>;
  resolve(value?: unknown): void;
  /** Home Assistant's error, or what the websocket library fails a command with on a lost connection. */
  reject(
    error: { code?: string; message?: string } | { error: { code: number; message: string } },
  ): void;
}

/** Options for {@link fakeTodoHass}. */
export interface FakeOptions {
  /** States by list id: a state string, or a full object. */
  lists?: Record<string, string | Partial<HassEntity>>;
  /** `hass.config.version`. */
  version?: string;
  /** Whether `hass.callWS` exists; without it writes go through `sendMessagePromise`. */
  callWS?: boolean;
  /** Codes `todo/item/subscribe` is refused with, by list id. */
  refuse?: Record<string, string>;
  /**
   * The URL its frontend signed in to, which tells a store's connections to one Home Assistant
   * apart from another's; null for none. Each fake is a Home Assistant of its own by default.
   */
  url?: string | null;
  /** The id of the user signed in, `hass.user.id`; none by default. */
  user?: string;
}

let fakes = 0;

/** A list item as Home Assistant pushes it, with all six keys. */
export function pushed(uid: string | null, summary: string, extra: Record<string, unknown> = {}) {
  return {
    uid,
    summary,
    status: 'needs_action',
    due: null,
    description: null,
    completed: null,
    ...extra,
  };
}

/**
 * A list entity's state.
 *
 * @param listId - The list
 * @param state - Its state, the count of open items
 * @param extra - More of the object
 * @returns The state object
 */
export function listState(
  listId: string,
  state: string,
  extra: Partial<HassEntity> = {},
): HassEntity {
  return {
    entity_id: listId,
    state,
    attributes: { supported_features: 127, friendly_name: listId },
    last_changed: '2026-11-20T08:00:00+00:00',
    ...extra,
  };
}

/**
 * Builds the fake.
 *
 * @param options - What Home Assistant holds and how it answers
 * @returns The `hass`, and handles to drive it
 */
export function fakeTodoHass(options: FakeOptions = {}) {
  const subscriptions: FakeSubscription[] = [];
  const calls: FakeCall[] = [];
  const reads: { listId: string; resolve(payload: unknown): void; reject(e: unknown): void }[] = [];
  const listeners = { ready: new Set<() => void>(), disconnected: new Set<() => void>() };
  const refuse = { ...options.refuse };

  const states: Record<string, HassEntity> = {};
  for (const [listId, state] of Object.entries(options.lists ?? {})) {
    states[listId] =
      typeof state === 'string' ? listState(listId, state) : listState(listId, '0', state);
  }

  const send = (message: Record<string, unknown>): Promise<unknown> => {
    if (message.type === 'todo/item/list') {
      return new Promise((resolve, reject) =>
        reads.push({ listId: message.entity_id as string, resolve, reject }),
      );
    }
    if (message.type === 'call_service' || message.type === 'todo/item/move') {
      return new Promise((resolve, reject) => calls.push({ message, resolve, reject }));
    }
    return Promise.reject({ code: 'unknown_command' });
  };

  const connection = {
    connected: true,
    subscribeEvents: () => Promise.resolve(() => {}),
    subscribeMessage: (callback: (message: unknown) => void, message: Record<string, unknown>) => {
      if (message.type !== 'todo/item/subscribe')
        return Promise.reject({ code: 'unknown_command' });
      const listId = message.entity_id as string;
      if (refuse[listId]) return Promise.reject({ code: refuse[listId] });
      const subscription: FakeSubscription = {
        listId,
        unsubscribed: false,
        push: (payload) => {
          if (!subscription.unsubscribed) callback(payload);
        },
        deliver: (payload) => callback(payload),
      };
      subscriptions.push(subscription);
      return Promise.resolve(() => {
        subscription.unsubscribed = true;
      });
    },
    sendMessagePromise: send,
    addEventListener: (type: 'ready' | 'disconnected', listener: () => void) => {
      listeners[type].add(listener);
    },
    removeEventListener: (type: 'ready' | 'disconnected', listener: () => void) => {
      listeners[type].delete(listener);
    },
  };

  const url = options.url === undefined ? `http://fake-${(fakes += 1)}.local:8123` : options.url;
  const hass = {
    states,
    config: { version: options.version ?? '2026.11.0' },
    ...(url === null ? {} : { auth: { data: { hassUrl: url } } }),
    ...(options.user === undefined ? {} : { user: { id: options.user } }),
    connection,
    callApi: () => Promise.reject(new Error('callApi')),
    callService: () => {},
    ...(options.callWS === false ? {} : { callWS: send }),
  } as unknown as Hass;

  return {
    hass,
    connection,
    subscriptions,
    calls,
    reads,
    refuse,
    /** The `ready` and `disconnected` listeners the connection holds now. */
    listeners,
    /** The live subscriptions of a list, oldest first. */
    live: (listId: string) =>
      subscriptions.filter((sub) => sub.listId === listId && !sub.unsubscribed),
    /** Every subscription a list was given. */
    of: (listId: string) => subscriptions.filter((sub) => sub.listId === listId),
    /** Pushes a snapshot through a list's newest live subscription. */
    push(listId: string, items: unknown[]) {
      const live = subscriptions.filter((sub) => sub.listId === listId && !sub.unsubscribed);
      live[live.length - 1]?.push({ items });
    },
    /** A new `hass` with one list's state replaced, as Home Assistant hands a card one. */
    withState(listId: string, state: HassEntity | undefined): Hass {
      const next = { ...hass.states };
      if (state) next[listId] = state;
      else delete next[listId];
      Object.assign(hass, { states: next });
      return { ...hass, states: next } as Hass;
    },
    emit(type: 'ready' | 'disconnected') {
      connection.connected = type === 'ready';
      for (const listener of [...listeners[type]]) listener();
    },
  };
}
