/**
 * The walks of `view-motion.test.ts` that this file's name gives. The six files are identical, so that
 * they run side by side (`helpers/view-motion.ts` › `walkShard`); `view-motion.test.ts` checks that each
 * has its file and that together they take every walk.
 */
import { vi } from 'vitest';

import { walkShard } from './helpers/view-motion';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));
vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

walkShard(import.meta.url);
