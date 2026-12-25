/**
 * The cases this file's name gives of the no-change proof for to-dos, each held to its record and to
 * the control. The four files are identical, so that no test process holds every record at once
 * (`helpers/zero-impact-cards.ts` › `cardsShard`); `todo-zero-impact.test.ts` checks that each has its
 * file and that together they take every case once, and says what each record differed in, and why.
 * Never run `vitest -u` on this file.
 */
import { vi } from 'vitest';

import { cardsShard } from './helpers/zero-impact-cards';

// The card's import of todos.js goes through the real loader to the real module; only the fetch
// is replaced, by the module the build would have written.
vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

cardsShard(import.meta.url);
