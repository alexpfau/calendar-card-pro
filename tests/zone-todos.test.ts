/**
 * `todos.js` reads days through the card's own time-zone layer (backlog item 900): it may import
 * nothing outside `src/todos/`, so `src/todos/zone.ts` holds the layer the card's kit hands over.
 * Before that it holds the browser's own `Date` methods, which is what the layer is on the
 * browser's zone; once installed it is the card's very module, so a zone the card switches to is
 * the zone every to-do is read in.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';

import * as CardZone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}));

afterEach(() => CardZone.use(undefined));

it("holds the browser's own methods before the kit, and the card's layer after it", async () => {
  const source = readFileSync(join(process.cwd(), 'src/todos/zone.ts'), 'utf8');
  expect(source.match(/^import .*$/gm)).toEqual(["import type * as Layer from '../utils/zone';"]);

  const Todos = await import('../src/todos/zone');
  expect(Todos.Zone).not.toBe(CardZone);
  expect(Todos.Zone.key()).toBe('');

  const { loadTodos } = await import('../src/utils/todos-loader');
  await loadTodos('https://example.invalid/todos-dev.js', () => import('../src/todos/index'));
  expect(Todos.Zone).toBe(CardZone);

  CardZone.use(createZoneEngine('Asia/Kathmandu')!);
  const { localIso } = await import('../src/todos/writes');
  expect(localIso(Date.UTC(2026, 0, 15, 12))).toBe('2026-01-15T17:45:00+05:45');
});
