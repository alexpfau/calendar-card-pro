import { vi } from 'vitest';

import type * as Types from '../../src/config/types';

type Push = Types.RenderTemplateResult | Types.RenderTemplateError;
type Connection = NonNullable<Types.Hass['connection']>;

/** A websocket fake that captures template requests, delegating other requests if given a fake. */
export function templateConnection(base?: Connection) {
  const ready = new Set<() => void>();
  const requests: Array<{
    template: string;
    push: (message: Push) => void;
    close: ReturnType<typeof vi.fn>;
    options?: { resubscribe?: boolean };
  }> = [];
  const connection: Connection = {
    subscribeEvents: async () => () => undefined,
    ...base,
    connected: true,
    async subscribeMessage<T>(
      callback: (message: T) => void,
      message: Types.SubscribeMessageOptions,
      options?: { resubscribe?: boolean },
    ) {
      if (message.type !== 'render_template' || typeof message.template !== 'string') {
        if (base) return base.subscribeMessage(callback, message, options);
        throw { code: 'unknown_command' };
      }
      const close = vi.fn();
      requests.push({
        template: message.template,
        push: (push) => callback(push as T),
        close,
        options,
      });
      return close;
    },
    addEventListener(type, listener) {
      if (type === 'ready') ready.add(listener);
      base?.addEventListener?.(type, listener);
    },
  };
  return {
    connection,
    requests,
    reconnect() {
      connection.connected = true;
      for (const listener of ready) listener();
    },
  };
}
