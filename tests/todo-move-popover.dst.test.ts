/**
 * Moving a to-do whose due falls in the hour a clock change repeats (spec §12.2): untouched, its
 * due goes to the new list as the instant it is. Rebuilding it from the form's wall time would
 * land on the first of the two hours, an hour off for the second. Run under every DST project,
 * each of which repeats an hour in autumn, found here rather than written per zone.
 */

import { describe, expect, it, vi } from 'vitest';

import { pushed } from './helpers/todo-fakes';
import { CHORE_ITEMS, REPAIRS, adds, details, useMoveCard } from './helpers/todo-move-card';
import { localIso } from '../src/todos/writes';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

/**
 * The first moment of 2026 whose wall time also names an earlier moment: the second pass through
 * the hour a clock change repeats.
 *
 * @returns The moment, in epoch milliseconds
 */
function secondPass(): number {
  for (let at = Date.UTC(2026, 0, 1); at < Date.UTC(2027, 0, 1); at += 15 * 60_000) {
    const wall = new Date(at);
    const named = new Date(
      wall.getFullYear(),
      wall.getMonth(),
      wall.getDate(),
      wall.getHours(),
      wall.getMinutes(),
    ).getTime();
    if (named !== at) return at;
  }
  throw new Error('No repeated hour in 2026');
}

describe('a due in a repeated hour', () => {
  it('runs under a zone that repeats an hour', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
    expect(secondPass()).toBeGreaterThan(Date.UTC(2026, 0, 1));
  });

  it('goes to the new list as the instant it is, untouched', async () => {
    const at = secondPass();
    const clock = pushed('t1', 'Wind the clock', { due: localIso(at) });
    const { at: home, pick, press } = await details('t1', { chores: [...CHORE_ITEMS, clock] });
    await pick(REPAIRS);
    await press('Save');
    const sent = (adds(home)[0].message.service_data as { due_datetime: string }).due_datetime;
    expect([sent, Date.parse(sent)]).toEqual([localIso(at), at]);
  });
});
