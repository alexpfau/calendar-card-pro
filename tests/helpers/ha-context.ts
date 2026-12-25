/**
 * Home Assistant's two ends of Lit's context protocol, as `@lit/context`'s `ContextProvider` and
 * Home Assistant's own `consume` write them, for tests of what passes between them.
 */

type ContextCallback = (value: unknown, unsubscribe?: () => void) => void;

interface Subscription {
  readonly unsubscribe: () => void;
  readonly consumer: EventTarget;
}

/** How many callbacks one replay may go through before it counts as endless. */
const REPLAY_LIMIT = 50;

function request(
  from: EventTarget,
  context: string,
  callback: ContextCallback,
  subscribe: boolean,
): void {
  from.dispatchEvent(
    Object.assign(new Event('context-request', { bubbles: true, composed: true }), {
      context,
      contextTarget: from,
      callback,
      subscribe,
    }),
  );
}

/**
 * A provider: it answers a request at once and again on every new value, tells subscriptions apart
 * by callback, and hands each the one `unsubscribe`. As another provider of the context announces
 * itself below, it sends each request it holds again from the element that made it, going through
 * its own subscriptions as they stand, so one added meanwhile is sent too.
 */
export function provider(host: EventTarget, context: string, first: unknown) {
  let value = first;
  const subscriptions = new Map<ContextCallback, Subscription>();
  host.addEventListener('context-request', (event) => {
    const asked = event as Event & {
      context: unknown;
      contextTarget?: EventTarget;
      callback: ContextCallback;
      subscribe?: boolean;
    };
    const consumer = asked.contextTarget ?? event.composedPath()[0];
    if (asked.context !== context || consumer === host) return;
    event.stopPropagation();
    const { callback } = asked;
    if (!asked.subscribe) return callback(value);
    if (!subscriptions.has(callback)) {
      subscriptions.set(callback, {
        unsubscribe: () => void subscriptions.delete(callback),
        consumer,
      });
    }
    callback(value, subscriptions.get(callback)!.unsubscribe);
  });
  host.addEventListener('context-provider', (event) => {
    const announced = event as Event & { context: unknown; contextTarget?: EventTarget };
    if (announced.context !== context || announced.contextTarget === host) return;
    let sent = 0;
    for (const [callback, { consumer }] of subscriptions) {
      if (++sent > REPLAY_LIMIT) throw new Error('the replay never ends');
      request(consumer, context, callback, true);
    }
    event.stopPropagation();
  });
  return {
    subscriptions,
    set(next: unknown) {
      value = next;
      for (const [callback, { unsubscribe }] of subscriptions) callback(value, unsubscribe);
    },
  };
}

/** Announces a provider of a context at an element, as one does while it is connected. */
export function announce(from: EventTarget, context: string): void {
  from.dispatchEvent(
    Object.assign(new Event('context-provider', { bubbles: true, composed: true }), {
      context,
      contextTarget: from,
    }),
  );
}

/**
 * A component that asks for a context, as Home Assistant's action editor does.
 *
 * @param host - The element asking
 * @param context - The context's key
 * @param subscribe - Whether it wants every later value too
 * @param heard - Called with each value, once the component holds it
 */
export function consumer(
  host: EventTarget,
  context: string,
  subscribe = true,
  heard: () => void = () => undefined,
) {
  const got: unknown[] = [];
  let current: (() => void) | undefined;
  const callback: ContextCallback = (value, unsubscribe) => {
    // Another provider's answer ends the subscription held, as Lit's consumers do.
    if (current && current !== unsubscribe) current();
    current = unsubscribe;
    got.push(value);
    heard();
  };
  const ask = (sent: ContextCallback = callback) => request(host, context, sent, subscribe);
  ask();
  return {
    got,
    ask,
    leave: () => {
      current?.();
      current = undefined;
    },
  };
}
