/**
 * Freezes everything `memoizeByIdentity` remembers, for every test.
 *
 * `resolveEffectiveConfig` remembers its answer per configuration object and view
 * (`src/config/view.ts`), which is right only while two promises hold: a configuration is never
 * changed once it has been resolved, and what it returns is never changed by whoever receives it.
 * A broken promise does not fail anything by itself; it hands a later caller an answer for a
 * configuration that no longer exists, and the card draws it.
 *
 * So the whole suite runs with both sides of every remembered pair frozen, the configuration and
 * the view blocks it holds as well as the answer, and any code that changes one throws where it
 * does, under every test that reaches it. `tests/effective-config-cache.test.ts` checks this file
 * is still in force.
 */

import { vi } from 'vitest';

vi.mock('../../src/utils/helpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/utils/helpers')>();
  const BLOCKS = ['list', 'column', 'time_grid', 'month'];

  const freeze = (value: unknown): void => {
    if (value === null || typeof value !== 'object') return;
    Object.freeze(value);
    for (const key of BLOCKS) {
      const block = (value as Record<string, unknown>)[key];
      if (block !== null && typeof block === 'object') Object.freeze(block);
    }
  };

  return {
    ...actual,
    memoizeByIdentity: <O extends object, K, R>(fn: (object: O, key: K) => R) =>
      actual.memoizeByIdentity((object: O, key: K): R => {
        freeze(object);
        const result = fn(object, key);
        freeze(result);
        return result;
      }),
  };
});
