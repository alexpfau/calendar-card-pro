/**
 * Gives every test the dialogs from the start, as a page has them soon after its card first drew.
 *
 * The built card fetches them as a file of their own (`src/utils/dialogs-loader.ts`), which a test
 * cannot import, and almost none is about that. So the loader has loaded them, from their modules.
 *
 * Through `vi.mock` rather than once, so a loader a test loads afresh after `vi.resetModules()` has
 * them too. `tests/dialogs-file.test.ts` and the zero-impact records load them as a page does.
 */

import { vi } from 'vitest';

vi.mock('../../src/utils/dialogs-loader', async (importOriginal) => {
  const loader = await importOriginal<typeof import('../../src/utils/dialogs-loader')>();
  const { STAMP, openDateFieldPicker, openTimeFieldPicker, showNotice } =
    await import('../../src/dialogs/index');
  loader.setDialogsImporter(async () => ({
    STAMP,
    install: () => ({ openDateFieldPicker, openTimeFieldPicker, showNotice }),
  }));
  await loader.loadDialogs('http://localhost/calendar-card-pro-dev.js');
  return loader;
});
