/** What counts as a phone (`utils/media.ts` › `isPhone`). */
import { afterEach, expect, it, vi } from 'vitest';

import { isPhone } from '../src/utils/media';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['a phone', 390, 390, 844, true],
  ['a phone on its side', 844, 844, 390, true],
  ['a tablet', 820, 820, 1180, false],
  ['a tablet with another app beside the window', 507, 1180, 820, true],
  ['a wall tablet of the smallest kind', 1024, 1024, 600, false],
  ['a screen that says nothing yet', 1280, 0, 0, false],
])('%s', (_what, innerWidth, width, height, is) => {
  vi.stubGlobal('innerWidth', innerWidth);
  vi.stubGlobal('screen', { width, height });
  expect(isPhone()).toBe(is);
});
