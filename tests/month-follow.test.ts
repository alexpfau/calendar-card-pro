/**
 * How a small month follows the list beside it, in numbers: a month of six weeks stands still while
 * its third or fourth is read and goes on a week at a time past them, and never by a jump.
 */
import { describe, expect, it } from 'vitest';

import { FOLLOW, drawnFrom, followWeek } from '../src/utils/month-follow';

/** The first week in view after each week read in turn. */
const read = (top: number, weeks: number, ...read: number[]): number[] => {
  let was = read[0];
  return read.slice(1).map((week) => {
    top = followWeek(top, week, was, weeks);
    was = week;
    return top;
  });
};

describe('the weeks in view', () => {
  it('stand still while the third or fourth of six is read, and go on with the reader past them', () => {
    expect(read(0, 6, 2, 3, 2, 3, 4, 5, 6)).toEqual([0, 0, 0, 1, 2, 3]);
    expect(read(10, 6, 13, 12, 11, 10)).toEqual([10, 9, 8]);
    // Read back from the last week, or on from the first: toward the middle nothing moves.
    expect([read(10, 6, 15, 14, 13), read(10, 6, 10, 11, 12)]).toEqual([
      [10, 10],
      [10, 10],
    ]);
  });

  it('move nothing while the week read stays the same, wherever it stands', () => {
    for (const week of [0, 1, 4, 5]) expect(followWeek(0, week, week, 6)).toBe(0);
  });

  it('take two weeks to bring the week back to the middle, against the way it was left', () => {
    // The 1st on top, as after a page turned, read back.
    expect(read(10, 6, 10, 9, 8, 7)).toEqual([8, 6, 5]);
    // The last week, as after a press on it, read on.
    expect(read(10, 6, 15, 16, 17, 18)).toEqual([12, 14, 15]);
  });

  it('stand still in the middle of fewer weeks as well', () => {
    expect([1, 2, 3, 4, 5, 6].map(FOLLOW.edge)).toEqual([0, 0, 1, 1, 1, 2]);
    expect(read(0, 5, 1, 2, 3, 4)).toEqual([0, 0, 1]);
    expect(read(0, 4, 1, 2, 3)).toEqual([0, 1]);
    expect(read(0, 1, 0, 1, 2)).toEqual([1, 2]);
  });

  it('bring in a week read on far out of view at once', () => {
    expect(followWeek(0, 40, 39, 6)).toBe(37);
    expect(followWeek(40, 3, 4, 6)).toBe(1);
  });
});

it('draws seven weeks either side, and others only as fewer than two are left', () => {
  expect(drawnFrom(null, 100, 6)).toBe(93);
  // Five weeks on, as many as a month read through takes, the same are drawn still.
  expect([94, 95, 105, 106].map((top) => drawnFrom(93, top, 6))).toEqual([87, 93, 93, 99]);
});
