/**
 * Holds every card language from the start, as though each one's file had already loaded.
 *
 * The built card holds English alone and loads any other language from a file of its own before
 * it first draws in it (`src/translations/card-language-files.ts`), which carries the to-do
 * strings for `todos.js` too. A test cannot import those files, and almost none is about loading
 * them, so every test gets the card and its to-dos as they are once their language has arrived.
 *
 * Through `vi.mock` rather than a one-off assignment, so a module a test loads afresh after
 * `vi.resetModules()` holds them too. `tests/card-language-files.test.ts` forgets a language to
 * test the loading itself.
 */

import { createRequire } from 'node:module';

import { vi } from 'vitest';

vi.mock('../../src/translations/localize', async (importOriginal) => {
  const module = await importOriginal<typeof import('../../src/translations/localize')>();
  const { CARD_LANGUAGE_STRINGS } = await import('../../src/translations/registry');
  Object.assign(module.TRANSLATIONS, CARD_LANGUAGE_STRINGS);
  return module;
});

vi.mock('../../src/translations/relative-grammar', async (importOriginal) => {
  const module = await importOriginal<typeof import('../../src/translations/relative-grammar')>();
  const { CARD_LANGUAGES } = await import('../../src/translations/language-codes');
  const { dayjsLocalePath } = await import('../../scripts/compact-payloads.mjs');
  for (const code of CARD_LANGUAGES) {
    if (code === 'en' || code === 'en-gb') continue;
    module.RELATIVE_GRAMMARS[code] = createRequire(import.meta.url)(dayjsLocalePath(code));
  }
  return module;
});

vi.mock('../../src/todos/strings', async (importOriginal) => {
  const module = await importOriginal<typeof import('../../src/todos/strings')>();
  const { TODO_LANGUAGE_STRINGS } = await import('../../src/translations/todos/registry');
  Object.assign(module.TODO_STRINGS, TODO_LANGUAGE_STRINGS);
  return module;
});
