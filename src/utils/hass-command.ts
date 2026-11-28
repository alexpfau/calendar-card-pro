/**
 * One-shot WebSocket requests to Home Assistant.
 */

import type * as Types from '../config/types';

/**
 * Send a WebSocket command and wait for its answer, through `hass.callWS` where the `hass`
 * object has it, else through its connection. Not every custom-card `hass` carries `callWS`.
 *
 * @param hass - Home Assistant
 * @param message - The command
 * @returns The answer, or undefined where `hass` can send neither way
 */
export function sendCommand<T>(
  hass: Types.Hass,
  message: Types.WebSocketMessage,
): Promise<T> | undefined {
  if (typeof hass.callWS === 'function') {
    return hass.callWS<T>(message);
  }

  const connection = hass.connection;
  if (connection && typeof connection.sendMessagePromise === 'function') {
    return connection.sendMessagePromise<T>(message);
  }

  return undefined;
}
