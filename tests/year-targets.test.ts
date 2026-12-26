/**
 * Where a press on the Planner's marks lands (`src/year/targets.ts`): as large as a finger needs, and
 * never on what is a neighbor's.
 */

import { describe, expect, it } from 'vitest';

import { type Box, FINGER, markTargets } from '../src/year/targets';

const box = (x: number, width: number, y = 14, height = 16): Box => ({ x, y, width, height });
const YEAR = 31 * 29;
const targets = (marks: Box[], beside: Box[] = [], below: Box[] = [], bottom = 60) =>
  markTargets(marks, beside, below, YEAR, bottom);
const apart = (a: Box, b: Box) =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

describe('a mark’s press', () => {
  it('is as large as a finger needs, beside the mark and under it where it has the room', () => {
    expect(targets([box(100, 14)])).toEqual([{ x: 95, y: 14, width: FINGER, height: FINGER }]);
    // A title is wide enough, and is pressed where it is.
    expect(targets([box(100, 80)])).toEqual([{ x: 100, y: 14, width: 80, height: FINGER }]);
    expect(targets([box(100, 80, 10, 30)])).toEqual([box(100, 80, 10, 30)]);
  });

  it('moves aside for the month’s edges, and for what stands beside or under it', () => {
    expect(targets([box(1, 14), box(YEAR - 15, 14)]).map(({ x }) => x)).toEqual([0, YEAR - FINGER]);
    const title = box(20, 77);
    const [, mark] = targets([title, box(100, 14)]);
    expect([mark.x, mark.width]).toEqual([97, FINGER]);
    const [beside] = targets([box(100, 14)], [box(40, 58)]);
    expect([beside.x, beside.width]).toEqual([98, FINGER]);
    // Over it are the days' names, a press on which is one on the day: it is lower instead.
    const [over] = targets([box(100, 14)], [], [box(110, 200, 31)]);
    expect([over.y, over.height]).toEqual([14, 17]);
    expect(targets([box(100, 14)], [], [box(110, 200, 20)])[0].height).toBe(16);
    // One that only stands further along is none of its business.
    expect(targets([box(100, 14)], [], [box(125, 200, 31)])[0].y).toBe(14);
  });

  it('takes no more than half of what two small ones have between them, whatever the days’ width', () => {
    for (const day of [18, 22, 26, 29, 40]) {
      const marks = Array.from({ length: 31 }, (_, at) => box((at + 0.5) * day - 7, 14));
      const all = markTargets(marks, [], [], 31 * day, 60);
      for (const [at, each] of all.entries()) {
        expect(each.width).toBeCloseTo(Math.min(FINGER, day));
        expect(each.x).toBeLessThanOrEqual(marks[at].x);
        for (const other of all.slice(at + 1)) expect(apart(each, other)).toBe(true);
      }
    }
  });
});
