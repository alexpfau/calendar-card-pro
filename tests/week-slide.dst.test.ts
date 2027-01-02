/**
 * The week over a single day turned over a change of the clocks (backlog item 1138): to the same weekday,
 * and the day drawn is the one its date says. The days are told by `Intl.DateTimeFormat`, not by the card.
 */
import { expect, it, vi } from 'vitest';

import { DONE, ONE, seen, slidCards } from './helpers/slid-card';
import { openIn, pull } from './helpers/week-finger';
import { wholeDayCard } from './helpers/whole-day-card';

slidCards();

const dayOf = (date: Date) =>
  new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric' }).format(date);

it('runs where the clocks change', () => {
  const offsets = [0, 6].map((month) => new Date(2026, month, 15).getTimezoneOffset());
  expect(offsets[0]).not.toBe(offsets[1]);
});

// A day on either side of each change in New York, in Berlin and the Azores, and in Sydney.
it.each([
  ['America, forward', 2, 5],
  ['Europe, forward', 2, 29],
  ['Australia, back', 3, 2],
  ['Australia, forward', 9, 4],
  ['Europe, back', 9, 22],
  ['America, back', 10, 1],
])('turns to the same weekday and back: %s', async (_name, month, day) => {
  const on = (at: number, hour = 12) => new Date(2026, month, day + at, hour);
  vi.setSystemTime(on(0));
  const card = await wholeDayCard(
    [-7, 0, 7].map((at) => ({
      summary: `At ${dayOf(on(at))}`,
      start: on(at, 9),
      end: on(at, 10),
    })),
    ONE,
  );
  await card.settle(DONE);
  for (const [by, at] of [
    [0.4, 7],
    [-0.4, 0],
    [-0.4, -7],
  ]) {
    await pull(card, by);
    await card.settle(DONE);
    expect(seen(card)).toEqual([`At ${dayOf(on(at))}`]);
    expect(new Date(`${openIn(card)}T12:00`).getDate()).toBe(on(at).getDate());
  }
});
