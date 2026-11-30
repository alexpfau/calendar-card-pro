/**
 * The sidebar's fill (spec §6.6, R2-2), as pure functions: every worked example of the spec, the
 * scrolling cases, and properties over seeded random inputs, since the rule has no fixed cap and
 * must hold for any lists the sidebar holds.
 */

import { describe, expect, it } from 'vitest';

import { fillLists, fillToday, fillWithMore, room } from '../src/todos/fill';

/** A seeded generator, so a failing case can be run again (mulberry32). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0);

describe('the room', () => {
  it('counts the item rows left once headers and status rows are drawn', () => {
    // Board 01: 1,200 × 880, toolbar on.
    expect(room(703, [44, 44, 44, 44], 0, 44, 44)).toEqual({ rows: 11, over: false });
    // Board 01's side frame and board 06: 1,200 or 900 × 760.
    expect(room(583, [44, 44, 44, 44], 0, 44, 44)).toEqual({ rows: 9, over: false });
    // Board 10: 1,000 × 860, toolbar off.
    expect(room(683, [44, 44, 44, 44], 0, 44, 44)).toEqual({ rows: 11, over: false });
    // Ten lists.
    expect(room(583, Array(10).fill(44), 0, 44, 44)).toEqual({ rows: 3, over: false });
    // Today mode with board 01's data, two-line rows of about 60 px.
    expect(room(703, [44, 44, 44], 0, 60, 44)).toEqual({ rows: 9, over: false });
    expect(room(583, [44, 44, 44], 0, 60, 44)).toEqual({ rows: 7, over: false });
  });

  it('charges a status row its own height, not an item row’s', () => {
    // Today's "Nothing due today" costs a one-line row.
    expect(room(300, [44, 44], 1, 60, 44)).toEqual({ rows: 2, over: false });
  });

  it('says when the chrome alone overflows, apart from the rows that fit', () => {
    // A sidebar of empty lists whose "All done" rows alone exceed the scroller.
    expect(room(200, [44, 44, 44], 3, 44, 44)).toEqual({ rows: 0, over: true });
    expect(room(132, [44, 44, 44], 0, 44, 44)).toEqual({ rows: 0, over: false });
  });
});

describe('Lists mode', () => {
  it.each([
    ['one list', [30], 14, [14]],
    ['two lists', [30, 30], 14, [7, 7]],
    ['a short list beside a long one', [1, 30], 14, [1, 13]],
    ['four lists', [2, 6, 8, 30], 14, [2, 4, 4, 4]],
    ['everything fits', [2, 3], 14, [2, 3]],
    ['one empty list', [0], 14, [0]],
    ['board 01', [2, 6, 8, 30], 11, [2, 3, 3, 3]],
    ['board 01’s side frame and board 06', [2, 6, 8, 30], 9, [2, 3, 2, 2]],
    ['board 10', [2, 6, 8, 30], 11, [2, 3, 3, 3]],
  ])('%s', (_name, held, fits, rows) => {
    expect(fillLists(held, 2, fits, false)).toEqual({ rows, scrolls: false });
  });

  it('scrolls with every list at its minimum where the minimums do not fit', () => {
    expect(fillLists(Array(10).fill(10), 2, 3, false)).toEqual({
      rows: Array(10).fill(2),
      scrolls: true,
    });
  });

  it('scrolls where the chrome alone overflows, in either exit', () => {
    expect(fillLists([2, 3], 2, 14, true)).toEqual({ rows: [2, 3], scrolls: true });
    expect(fillLists([2, 30], 2, 14, true)).toEqual({ rows: [2, 12], scrolls: true });
    expect(fillLists([], 2, 14, true)).toEqual({ rows: [], scrolls: true });
  });

  it('draws nothing for no blocks', () => {
    expect(fillLists([], 2, 14, false)).toEqual({ rows: [], scrolls: false });
  });

  it('reads every minimum from 1 to 10', () => {
    for (let minimum = 1; minimum <= 10; minimum += 1) {
      const { rows } = fillLists([12, 12, 12], minimum, 3 * minimum, false);
      expect(rows).toEqual([minimum, minimum, minimum]);
      expect(fillLists([12, 12, 12], minimum, 3 * minimum - 1, false).scrolls).toBe(true);
    }
  });

  it('holds its rules for any lists and any room', () => {
    const next = random(0x5ca1ab1e);
    for (let run = 0; run < 4000; run += 1) {
      const held = Array.from({ length: 1 + Math.floor(next() * 8) }, () =>
        Math.floor(next() * (next() < 0.2 ? 60 : 12)),
      );
      const minimum = 1 + Math.floor(next() * 10);
      const fits = Math.floor(next() * 40);
      const { rows, scrolls } = fillLists(held, minimum, fits, false);
      const floors = held.map((count) => Math.min(minimum, count));
      const where = `held ${held.join(',')} minimum ${minimum} fits ${fits}`;
      expect(rows.length, where).toBe(held.length);
      rows.forEach((count, at) => {
        // Never more than a block holds, never less than its minimum.
        expect(count, where).toBeLessThanOrEqual(held[at]);
        expect(count, where).toBeGreaterThanOrEqual(floors[at]);
      });
      if (sum(floors) > fits) {
        expect({ rows, scrolls }, where).toEqual({ rows: floors, scrolls: true });
        continue;
      }
      expect(scrolls, where).toBe(false);
      // No room is left empty while a block holds more, and none is overspent.
      expect(sum(rows), where).toBe(Math.min(fits, sum(held)));
      // Max-min fair: a block cut short is within one row of every other, and of two cut blocks
      // the earlier holds at least as many.
      rows.forEach((count, at) => {
        if (count === held[at]) return;
        rows.forEach((other, index) => {
          expect(other, where).toBeLessThanOrEqual(count + 1);
          if (index > at && other < held[index]) expect(count, where).toBeGreaterThanOrEqual(other);
        });
      });
      // More room never takes a row away from a block.
      fillLists(held, minimum, fits + 1, false).rows.forEach((count, at) =>
        expect(count, where).toBeGreaterThanOrEqual(rows[at]),
      );
    }
  });
});

describe('Today mode', () => {
  it.each([
    ['board 01’s data', [2, 2, 7], 9, [2, 2, 5], false],
    ['a busy day at 760 px', [6, 5, 9], 7, [6, 5, 0], true],
    ['nothing overdue', [0, 6, 9], 7, [0, 6, 0], false],
    ['everything fits', [1, 1, 3], 9, [1, 1, 3], false],
    ['Coming Up empty', [2, 2, 0], 9, [2, 2, 0], false],
    ['Coming Up at its minimum exactly', [2, 2, 7], 6, [2, 2, 2], false],
    ['Coming Up holding less than the minimum', [2, 2, 1], 5, [2, 2, 1], false],
  ])('%s', (_name, [overdue, today, comingUp], fits, rows, scrolls) => {
    expect(fillToday(overdue, today, comingUp, 2, fits, false)).toEqual({
      overdue: rows[0],
      today: rows[1],
      comingUp: rows[2],
      scrolls,
    });
  });

  it('scrolls where the chrome alone overflows', () => {
    expect(fillToday(0, 0, 3, 2, 9, true).scrolls).toBe(true);
  });

  it('never cuts Overdue or Today before Coming Up, for any counts and room', () => {
    const next = random(0x70da7);
    for (let run = 0; run < 4000; run += 1) {
      const [overdue, today, comingUp] = [0, 0, 0].map(() => Math.floor(next() * 15));
      const minimum = 1 + Math.floor(next() * 10);
      const fits = Math.floor(next() * 30);
      const fill = fillToday(overdue, today, comingUp, minimum, fits, false);
      const where = `${overdue},${today},${comingUp} minimum ${minimum} fits ${fits}`;
      expect(fill.overdue, where).toBe(overdue);
      expect(fill.today, where).toBe(today);
      expect(fill.comingUp, where).toBeLessThanOrEqual(comingUp);
      // Coming Up draws nothing, or at least its minimum or all it holds.
      if (fill.comingUp > 0) {
        expect(fill.comingUp, where).toBeGreaterThanOrEqual(Math.min(minimum, comingUp));
      }
      expect(fill.scrolls, where).toBe(overdue + today > fits);
      if (!fill.scrolls) expect(overdue + today + fill.comingUp, where).toBeLessThanOrEqual(fits);
    }
  });
});

describe('the fill with "+N more" lines', () => {
  /** Lists mode's fill in a 400 px scroller of two 45 px headers and 44 px rows. */
  const lists =
    (held: number[], height = 400) =>
    (taken: number) =>
      fillLists(
        held,
        2,
        room(
          height - taken,
          held.map(() => 45),
          0,
          44,
          44,
        ).rows,
        false,
      ).rows;

  it('takes a line out of the room for every block it cuts, until no further one is cut', () => {
    // 7 rows for 11: both cut, and their two 28 px lines leave 5.
    expect(fillWithMore([6, 5], lists([6, 5]), 28)).toEqual([3, 2]);
    // Everything fits: no line, the plain fill.
    expect(fillWithMore([3, 2], lists([3, 2]), 28)).toEqual([3, 2]);
  });

  it('cuts a block the first line’s room took rows from, and charges its line too', () => {
    // 7 rows for 8 at 400 px: only the second block is cut, at 3 of 4. Its line leaves 6 rows,
    // which cuts the first as well; one pass would stop at 3 and 3, but the second line leaves 5.
    const fill = lists([4, 4], 400);
    expect(fill(0)).toEqual([4, 3]);
    expect(fill(28)).toEqual([3, 3]);
    expect(fillWithMore([4, 4], fill, 28)).toEqual([3, 2]);
  });
});
