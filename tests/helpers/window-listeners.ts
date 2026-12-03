import { vi } from 'vitest';

/**
 * Which window listeners are live, by function: records every `addEventListener` and
 * `removeEventListener` on `window` from now on, calling through. Restore with
 * `vi.restoreAllMocks()`.
 *
 * @returns What a listener is registered for, as `type` names
 */
export function trackWindowListeners(): (listener: unknown) => string[] {
  const live = new Map<unknown, Set<string>>();
  const add = window.addEventListener.bind(window);
  const remove = window.removeEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(
    (type: string, listener: unknown, options?: unknown) => {
      (live.get(listener) ?? live.set(listener, new Set()).get(listener)!).add(type);
      add(type, listener as EventListener, options as AddEventListenerOptions);
    },
  );
  vi.spyOn(window, 'removeEventListener').mockImplementation(
    (type: string, listener: unknown, options?: unknown) => {
      live.get(listener)?.delete(type);
      remove(type, listener as EventListener, options as AddEventListenerOptions);
    },
  );
  return (listener) => [...(live.get(listener) ?? [])].sort();
}
