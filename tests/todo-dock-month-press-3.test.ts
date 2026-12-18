/**
 * The ◧ press sweep of `todo-dock-month.test.ts`, at the widths this file's name gives. The four
 * files are identical, so that they run side by side (`helpers/dock-month.ts` › `pressShard`);
 * `todo-dock-month.test.ts` checks that each has its file and that together they take every width.
 */
import { vi } from 'vitest';

import { pressShard } from './helpers/dock-month';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

pressShard(import.meta.url);
