/**
 * Core's answers to the visibility conditions only it can judge (`src/utils/core-conditions.ts`).
 *
 * A fake connection stands in for Home Assistant's: it records every `subscribe_condition`, lets
 * a test push answers and errors, refuse the command as an older Home Assistant does, drop and
 * restore the connection, and counts unsubscribes. Pinned here: one subscription per question
 * however often it is asked; answers reported only when they change; an error read as `error`;
 * a refused command read as no answer, said once and asked again when the connection is back;
 * and a new subscription per socket, whose own result can replace the last answer.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Types from '../src/config/types';
import { CoreConditions } from '../src/utils/core-conditions';
import * as Logger from '../src/utils/logger';

interface Subscription {
  readonly message: { type: string; condition: unknown };
  readonly push: (payload: unknown) => void;
  unsubscribed: number;
}

/** A connection that answers `subscribe_condition` as a test tells it to. */
function fakeConnection() {
  const subscriptions: Subscription[] = [];
  const ready: Array<() => void> = [];
  let refusal: unknown;
  let hold = false;
  const pending: Array<() => void> = [];
  const connection = {
    connected: true,
    subscribeEvents: vi.fn(),
    subscribeMessage: vi.fn(
      (push: (payload: unknown) => void, message: Subscription['message'], _options?: unknown) => {
        const subscription: Subscription = { message, push, unsubscribed: 0 };
        subscriptions.push(subscription);
        if (refusal) return Promise.reject(refusal);
        const unsubscribe = () => {
          subscription.unsubscribed += 1;
        };
        if (hold)
          return new Promise<() => void>((resolve) => pending.push(() => resolve(unsubscribe)));
        return Promise.resolve(unsubscribe);
      },
    ),
    addEventListener: vi.fn((type: string, listener: () => void) => {
      if (type === 'ready') ready.push(listener);
    }),
  };
  return {
    connection,
    subscriptions,
    hass: { states: {}, connection } as unknown as Types.Hass,
    refuse: (code: string | undefined) => {
      refusal = code === undefined ? undefined : { code, message: 'refused' };
    },
    loseConnection: () => {
      refusal = 3;
    },
    hold: () => {
      hold = true;
    },
    accept: () => {
      pending.shift()?.();
    },
    /** The connection drops and comes back, as Home Assistant restarting does. */
    reconnect: () => {
      for (const listener of ready) listener();
    },
  };
}

const TEMPLATE = { condition: 'template', value_template: '{{ true }}' };
const SUN = { condition: 'sun', after: 'sunset' };

const wanted = (...entries: Array<[string, object]>) =>
  new Map<string, Record<string, unknown>>(entries as Array<[string, Record<string, unknown>]>);

/** Lets the subscriptions' promises settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('asking', () => {
  it('asks each question once, however often it is wanted', async () => {
    const fake = fakeConnection();
    const watch = new CoreConditions(() => undefined);

    watch.sync(fake.hass, wanted(['t', TEMPLATE], ['s', SUN]));
    watch.sync(fake.hass, wanted(['t', TEMPLATE], ['s', SUN]));
    await settle();

    expect(fake.subscriptions.map(({ message }) => message)).toEqual([
      { type: 'subscribe_condition', condition: TEMPLATE },
      { type: 'subscribe_condition', condition: SUN },
    ]);
  });

  it('reports an answer only when it changes, and reads an error as one', async () => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const watch = new CoreConditions(changed);
    vi.spyOn(Logger, 'warn').mockImplementation(() => undefined);

    watch.sync(fake.hass, wanted(['t', TEMPLATE]));
    await settle();
    expect(watch.answer('t', fake.hass)).toBeUndefined();

    const [template] = fake.subscriptions;
    template.push({ result: true });
    template.push({ result: true });
    expect([watch.answer('t', fake.hass), changed.mock.calls.length]).toEqual([true, 1]);

    template.push({ result: false, template_errors: ['x is undefined'] });
    expect([watch.answer('t', fake.hass), changed.mock.calls.length]).toEqual([false, 2]);

    template.push({ error: 'In state: unknown entity' });
    expect([watch.answer('t', fake.hass), changed.mock.calls.length]).toEqual(['error', 3]);

    // Core's answer for a condition a templated enabled switched off, which passes an and.
    template.push({ result: null });
    expect([watch.answer('t', fake.hass), changed.mock.calls.length]).toEqual([null, 4]);

    // Anything else is no answer.
    template.push({ result: 'yes' });
    expect([watch.answer('t', fake.hass), changed.mock.calls.length]).toEqual([null, 4]);
  });

  it('reads a condition core cannot parse as an error, and says so', async () => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => undefined);
    fake.refuse('invalid_format');

    new CoreConditions(changed).sync(fake.hass, wanted(['t', TEMPLATE]));
    await settle();

    expect(changed).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('asks nothing, and listens to nothing, for a card with no question', () => {
    const fake = fakeConnection();

    new CoreConditions(() => undefined).sync(fake.hass, wanted());

    expect(fake.connection.subscribeMessage).not.toHaveBeenCalled();
    expect(fake.connection.addEventListener).not.toHaveBeenCalled();
  });
});

describe('an older Home Assistant', () => {
  it.each(['unknown_command', 'unauthorized'])(
    'gives no answer for %s, says so once, and asks again when the connection is back',
    async (code) => {
      const fake = fakeConnection();
      const changed = vi.fn();
      const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => undefined);
      const watch = new CoreConditions(changed);
      fake.refuse(code);

      watch.sync(fake.hass, wanted(['t', TEMPLATE]));
      await settle();
      watch.sync(fake.hass, wanted(['t', TEMPLATE], ['s', SUN]));
      await settle();

      // Refused once; the second question is not even sent.
      expect(fake.subscriptions).toHaveLength(1);
      expect([watch.answer('t', fake.hass), watch.answer('s', fake.hass)]).toEqual([
        undefined,
        undefined,
      ]);
      expect(changed).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain(code);

      // Upgraded meanwhile: both questions are sent again without a new sync.
      fake.refuse(undefined);
      fake.reconnect();
      await settle();
      expect(fake.subscriptions).toHaveLength(3);
    },
  );
});

describe('reconnecting', () => {
  it('keeps the previous answer through ready and a successful resubscribe', async () => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const watch = new CoreConditions(changed);
    watch.sync(fake.hass, wanted(['t', TEMPLATE]));
    fake.subscriptions[0].push({ result: true });
    await settle();
    changed.mockClear();

    fake.reconnect();
    expect(watch.answer('t', fake.hass)).toBe(true);
    expect(fake.connection.subscribeMessage.mock.lastCall?.[2]).toEqual({ resubscribe: false });
    await settle();
    expect(fake.subscriptions).toHaveLength(2);
    fake.subscriptions[1].push({ result: true });
    expect(changed).not.toHaveBeenCalled();

    fake.subscriptions[0].push({ result: false });
    expect(watch.answer('t', fake.hass)).toBe(true);
    fake.subscriptions[1].push({ result: false });
    expect(watch.answer('t', fake.hass)).toBe(false);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['unauthorized', undefined],
    ['invalid_format', 'error'],
  ] as const)('withdraws a previously true answer only after %s', async (code, answer) => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const watch = new CoreConditions(changed);
    watch.sync(fake.hass, wanted(['t', TEMPLATE]));
    fake.subscriptions[0].push({ result: true });
    await settle();
    changed.mockClear();
    fake.refuse(code);
    fake.reconnect();
    expect(watch.answer('t', fake.hass)).toBe(true);
    await settle();
    expect(watch.answer('t', fake.hass)).toBe(answer);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('does not withdraw an answer for another connection loss during resubscribe', async () => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const watch = new CoreConditions(changed);
    watch.sync(fake.hass, wanted(['t', TEMPLATE]));
    fake.subscriptions[0].push({ result: true });
    await settle();
    changed.mockClear();
    fake.loseConnection();
    fake.reconnect();
    await settle();
    expect(watch.answer('t', fake.hass)).toBe(true);
    expect(changed).not.toHaveBeenCalled();
  });
});

describe('unsubscribing', () => {
  it('unsubscribes a question no longer wanted once it has pushed', async () => {
    const fake = fakeConnection();
    const watch = new CoreConditions(() => undefined);

    watch.sync(fake.hass, wanted(['t', TEMPLATE], ['s', SUN]));
    await settle();
    fake.subscriptions[0].push({ result: true });
    watch.sync(fake.hass, wanted(['s', SUN]));
    await settle();

    expect(fake.subscriptions.map(({ unsubscribed }) => unsubscribed)).toEqual([1, 0]);
    expect(watch.answer('t', fake.hass)).toBeUndefined();
  });

  it('unsubscribes a removed question when its pending subscription is accepted, even without a push', async () => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const watch = new CoreConditions(changed);

    fake.hold();
    watch.sync(fake.hass, wanted(['t', TEMPLATE]));
    watch.sync(fake.hass, wanted());
    await settle();
    expect(fake.subscriptions[0].unsubscribed).toBe(0);

    fake.accept();
    await settle();
    expect(fake.subscriptions[0].unsubscribed).toBe(1);
    expect(changed).not.toHaveBeenCalled();
  });

  it('never sends an old unsubscribe on a new socket', async () => {
    const fake = fakeConnection();
    const watch = new CoreConditions(() => undefined);

    watch.sync(fake.hass, wanted(['t', TEMPLATE]));
    await settle();
    fake.subscriptions[0].push({ result: true });

    // Down: nothing is sent.
    fake.connection.connected = false;
    watch.sync(fake.hass, wanted());
    await settle();
    expect(fake.subscriptions[0].unsubscribed).toBe(0);

    // Back, but not yet resubscribed by the library: still nothing.
    fake.connection.connected = true;
    fake.reconnect();
    await settle();
    expect(fake.subscriptions[0].unsubscribed).toBe(0);

    fake.subscriptions[0].push({ result: true });
    await settle();
    expect(fake.subscriptions[0].unsubscribed).toBe(0);
    expect(fake.subscriptions).toHaveLength(1);
  });

  it('closes everything on stop, and reports nothing after', async () => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const watch = new CoreConditions(changed);

    watch.sync(fake.hass, wanted(['t', TEMPLATE], ['s', SUN]));
    await settle();
    fake.subscriptions[0].push({ result: true });
    changed.mockClear();
    watch.stop();
    fake.subscriptions[1].push({ result: true });
    await settle();

    expect(fake.subscriptions.map(({ unsubscribed }) => unsubscribed)).toEqual([1, 1]);
    expect(changed).not.toHaveBeenCalled();
    fake.reconnect();
    expect(changed).not.toHaveBeenCalled();
  });
});

describe('the connection', () => {
  it('asks a question again once a connection that was down comes back', async () => {
    const fake = fakeConnection();
    const changed = vi.fn();
    const watch = new CoreConditions(changed);

    fake.connection.connected = false;
    watch.sync(fake.hass, wanted(['t', TEMPLATE]));
    await settle();
    expect(fake.subscriptions).toHaveLength(0);

    fake.connection.connected = true;
    fake.reconnect();
    expect(changed).not.toHaveBeenCalled();
    expect(fake.subscriptions).toHaveLength(1);
  });

  it('asks everything again on a new connection, and closes the old', async () => {
    const first = fakeConnection();
    const second = fakeConnection();
    const watch = new CoreConditions(() => undefined);

    watch.sync(first.hass, wanted(['t', TEMPLATE]));
    await settle();
    first.subscriptions[0].push({ result: true });
    watch.sync(second.hass, wanted(['t', TEMPLATE]));
    await settle();

    expect(first.subscriptions[0].unsubscribed).toBe(1);
    expect(second.subscriptions).toHaveLength(1);
    expect(watch.answer('t', second.hass)).toBeUndefined();
  });

  it('gives no answer for a connection Home Assistant has replaced, before any sync', async () => {
    const first = fakeConnection();
    const second = fakeConnection();
    const watch = new CoreConditions(() => undefined);

    watch.sync(first.hass, wanted(['t', TEMPLATE]));
    await settle();
    first.subscriptions[0].push({ result: true });

    expect(watch.answer('t', first.hass)).toBe(true);
    expect(watch.answer('t', second.hass)).toBeUndefined();
  });
});
