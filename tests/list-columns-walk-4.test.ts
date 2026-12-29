/** One shard of the walk through List's columns by chance (`helpers/columns-walk.ts`), by this file's name. */
import { vi } from 'vitest';

import { setUpColumns } from './helpers/columns-lab';
import { size } from './helpers/columns-layout';
import { COLUMNS_WALK, walkColumns } from './helpers/columns-walk';
import { shardOf } from './helpers/file-shards';

vi.mock('../src/config/view', async (load) => ({
  ...(await load<typeof import('../src/config/view')>()),
  columnListWidth: () => size.column,
}));

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

setUpColumns();
walkColumns(shardOf(import.meta.url, COLUMNS_WALK.prefix, COLUMNS_WALK.count));
