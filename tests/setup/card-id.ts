/**
 * Leaves out the id the editor writes with its first change to a card
 * (`src/rendering/editor/card-id.ts`).
 *
 * It is random, and it is one line in everything the editor saves, while the tests compare what is
 * saved whole. `tests/card-id.test.ts` takes this away to test the id itself.
 */

import { vi } from 'vitest';

vi.mock('../../src/rendering/editor/card-id', () => ({
  withCardId: (config: Record<string, unknown>) => config,
}));
