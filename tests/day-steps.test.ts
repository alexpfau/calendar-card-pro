/** How far ‹ and › go in days one under another (`utils/day-steps.ts`): no line of one is ever passed over. */
import { describe, expect, it } from 'vitest';

import { type DaySpan, type Span, stepBack, stepOn } from '../src/utils/day-steps';

/** How much of what was read stays in view inside a day too tall for the room. */
const KEEP = 36;
const ROOM = 200;

/** Days of these heights one under another, 10 apart, each with rows of 50. */
function listOf(...heights: number[]): DaySpan[] {
  let from = 0;
  return heights.map((height) => {
    const day = { from, to: from + height };
    from += height + 10;
    const rows = Array.from({ length: Math.round(height / 50) }, (_, at) => ({
      from: day.from + at * 50,
      to: day.from + (at + 1) * 50,
    }));
    return { ...day, rows: () => rows };
  });
}

const at = (from: number): Span => ({ from, to: from + ROOM });

describe('›', () => {
  it('goes to the first day not wholly in view', () => {
    expect(stepOn(listOf(90, 90, 90, 90), at(0), KEEP)).toBe(200);
  });

  it('goes on inside a day taller than the room, by the first row not wholly in view', () => {
    // The fifth row, with room over it for what the fade there covers.
    expect(stepOn(listOf(500, 90), at(0), KEEP)).toBe(200 - KEEP);
  });

  it('goes to the day after once the tall one has been in view', () => {
    expect(stepOn(listOf(500, 90, 90, 90), at(330), KEEP)).toBe(510);
  });

  it('says that every day has been in view', () => {
    expect(stepOn(listOf(90, 90), at(0), KEEP)).toBe(Infinity);
  });
});

describe('‹', () => {
  it('shows as many whole days as fit, the one before what was in view last', () => {
    expect(stepBack(listOf(90, 90, 90, 90, 90), at(400), KEEP)).toBe(200);
  });

  it('shows a day cut at the top whole first', () => {
    expect(stepBack(listOf(90, 90, 90, 90, 90), at(340), KEEP)).toBe(200);
  });

  it('goes back inside a day taller than the room, by no more than was in view', () => {
    // The row the fade at the top covered, from 400 to 450, comes whole.
    expect(stepBack(listOf(90, 500, 90), at(400), KEEP)).toBe(450 - ROOM);
  });
});

it.each([
  [100, 100, 100, 100, 100, 100],
  [50, 500, 50, 50, 300, 50, 100],
  [1200],
  [200, 250, 200, 250],
])('brings every row into view, forward and back: %s', (...heights) => {
  const days = listOf(...heights);
  const end = days[days.length - 1].to;
  const rows = days.flatMap((day) => day.rows!());
  const walk = (from: number, step: typeof stepOn, stops: (next: number) => boolean) => {
    const seen = new Set<Span>();
    for (let y = from, left = 50; left > 0; left -= 1) {
      for (const row of rows) if (row.from >= y - 1 && row.to <= y + ROOM + 1) seen.add(row);
      const next = Math.min(Math.max(0, step(days, at(y), KEEP)), Math.max(0, end - ROOM));
      if (next === y || stops(y)) return seen.size;
      y = next;
    }
    return -1;
  };
  expect(walk(0, stepOn, (y) => y >= end - ROOM)).toBe(rows.length);
  expect(walk(Math.max(0, end - ROOM), stepBack, (y) => y <= 0)).toBe(rows.length);
});

it.each([12, 17, 35, 51, 52, 53, 77])(
  'always goes the way pressed in a room of %spx, though the fade would take all of it',
  (room) => {
    const days = [{ from: 0, to: 1000 }];
    for (const from of [85, 400, 1000 - room]) {
      const view = { from, to: from + room };
      expect(stepBack(days, view, KEEP)).toBeLessThanOrEqual(from - room / 2);
      if (from < 900) expect(stepOn(days, view, KEEP)).toBeGreaterThanOrEqual(from + room / 2);
    }
  },
);
