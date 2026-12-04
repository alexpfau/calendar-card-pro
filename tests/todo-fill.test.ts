/**
 * The sidebar's fill (spec §6.6, R2-2), as pure functions: every worked example of the spec, the
 * scrolling cases, and properties over seeded random inputs, since the rule has no fixed cap and
 * must hold for any lists the sidebar holds.
 */

import { describe, expect, it } from 'vitest';

import { SIDEBAR_GROWTH } from '../src/todos/density';
import {
  FIT_MARGIN,
  FIT_MIN,
  FIT_MOST,
  NO_FIT,
  fillLists,
  fillWithMore,
  fit,
  room,
  showLoneRows,
} from '../src/todos/fill';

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

describe('a lone row under "+1 more" (backlog item 625)', () => {
  it('shows the row where the room the fill left holds the difference', () => {
    // 32 px rows over 28 px lines: 4 px a row, 8 px for both.
    expect(showLoneRows([6, 5], [5, 4], 8, 32, 28, 2)).toEqual([6, 5]);
    expect(showLoneRows([6, 5], [5, 4], 5, 32, 28, 2)).toEqual([6, 4]);
  });

  it('shows the row for nothing where it is no taller than the line', () => {
    expect(showLoneRows([3, 3], [2, 2], 0, 44, 44, 2)).toEqual([3, 3]);
    expect(showLoneRows([3, 3], [2, 2], -10, 32, 44, 2)).toEqual([3, 3]);
    // Even where the sidebar overflows by more than a line: each swap frees 12 px.
    expect(showLoneRows([10, 2, 2], [1, 1, 1], -60, 32, 44, 1)).toEqual([1, 2, 2]);
  });

  it('hands the room a shorter row frees to the blocks still cut short', () => {
    // Under a finger in Compact: 28 px rows, 44 px lines. Showing the first block's last row
    // frees 16 px, 38 with the 22 left, which holds a row for the second block, leaving it lone:
    // its last row then frees its line too.
    expect(showLoneRows([4, 4, 10], [3, 2, 2], 22, 28, 44, 1)).toEqual([4, 4, 2]);
  });

  it('takes the row from a block that stays cut short, the one hiding most, else the latest', () => {
    // Three lists cut by one at 760 px: the third gives a row, and two lines go.
    expect(showLoneRows([6, 5, 5], [5, 4, 4], 3, 32, 28, 2)).toEqual([6, 5, 3]);
    expect(showLoneRows([6, 9, 5], [5, 4, 4], 0, 32, 28, 2)).toEqual([6, 3, 5]);
  });

  it('never takes a block under its minimum, nor one with nothing hidden', () => {
    expect(showLoneRows([3, 3], [2, 2], 0, 32, 28, 2)).toEqual([2, 2]);
    expect(showLoneRows([3, 2], [2, 2], 0, 32, 28, 1)).toEqual([2, 2]);
  });

  it('holds its rules for any blocks and any room', () => {
    const next = random(0x625);
    for (let run = 0; run < 4000; run += 1) {
      const held = Array.from({ length: 1 + Math.floor(next() * 6) }, () =>
        Math.floor(next() * 10),
      );
      const least = Math.floor(next() * 4);
      const rows = held.map((count) =>
        Math.min(count, Math.min(least, count) + Math.floor(next() * 4)),
      );
      const row = 24 + Math.floor(next() * 40);
      const line = 24 + Math.floor(next() * 24);
      const spare = Math.floor(next() * 200) - 120;
      const shown = showLoneRows(held, rows, spare, row, line, least);
      const where = `held ${held} rows ${rows} spare ${spare} row ${row} line ${line} least ${least}`;
      const lines = (counts: number[]) => counts.filter((count, at) => count < held[at]).length;
      const left = spare - (sum(shown) - sum(rows)) * row + (lines(rows) - lines(shown)) * line;
      // It spends no room it does not have, and never shows fewer rows.
      expect(left, where).toBeGreaterThanOrEqual(Math.min(spare, 0));
      expect(sum(shown), where).toBeGreaterThanOrEqual(sum(rows));
      shown.forEach((count, at) => {
        expect(count, where).toBeLessThanOrEqual(held[at]);
        expect(count, where).toBeGreaterThanOrEqual(Math.min(rows[at], Math.max(least, 0)));
        // A "+1 more" stays only where its row would not fit, and a block stays cut short only
        // where not one more row fits.
        if (held[at] - count === 1) expect(left, where).toBeLessThan(row - line);
        if (held[at] - count > 1) expect(left, where).toBeLessThan(row);
      });
    }
  });
});

/**
 * The room the fill leaves, shared out (backlog item 605). Default's growth for one-line rows
 * throughout: rows 8 px, headers 12, gaps 6, feet 4.
 */
describe('fit', () => {
  const growth = { row: 8, head: 12, gap: 6, foot: 4 };

  it('grows nothing with no blocks, no growth or no room', () => {
    expect(fit(600, 200, 0, 0, growth, false)).toBe(NO_FIT);
    expect(fit(600, 200, 2, 6, { row: 0, head: 0, gap: 0, foot: 0 }, false)).toBe(NO_FIT);
    expect(fit(600, 599, 2, 6, growth, false)).toBe(NO_FIT);
    expect(fit(600, 640, 2, 6, growth, false)).toBe(NO_FIT);
  });

  it('shares a cut sidebar’s room out exactly, in whole pixels', () => {
    // Three lists of three rows on the phone: 138 px of growth, 99 px to spare. A 0.72 share,
    // rounded down, grows rows 5, headers 8, gaps 4 and feet 2, 87 px; the 12 px rounding left are
    // 4 a block, 2 to each foot and 2 to each header (backlog item 623).
    expect(fit(600, 500, 3, 9, growth, false)).toEqual({
      give: { row: 5, head: 10, gap: 4, foot: 4 },
      fitted: false,
    });
  });

  it('shares what rounding left to each block’s foot and header, so no strip is left under the last block', () => {
    // One list of four rows: 54 px of growth, 50 px to spare, a 0.93 share: rows 7, header 11,
    // gap 5 and foot 3, 47 px. The 3 px left go to this block alone, 2 to its foot, 1 to its header.
    expect(fit(400, 349, 1, 4, growth, false).give).toEqual({ row: 7, head: 12, gap: 5, foot: 5 });
    // Each part's most still holds: twenty rows of 1 px growth at a 1.91 share leave 20 px, and the
    // foot and the header each stop at twice their growth.
    expect(fit(400, 336, 1, 20, { row: 1, head: 12, gap: 0, foot: 1 }, false).give).toEqual({
      row: 1,
      head: FIT_MOST * 12,
      gap: 0,
      foot: FIT_MOST * 1,
    });
    // A short list grows each part in full and nothing more.
    expect(fit(667, 200, 1, 3, growth, false).give).toEqual(growth);
  });

  it('grows every part in full, and nothing more, where a list is short', () => {
    // One list of three rows on the phone's 667 px: 46 px of growth, 466 to spare, 421 of them
    // left under the list, where the panel runs on to the foot (backlog item 662).
    expect(fit(667, 200, 1, 3, growth, false)).toEqual({
      give: { row: 8, head: 12, gap: 6, foot: 4 },
      fitted: true,
    });
  });

  it('grows a part at most twice in full, so a sidebar just short of fitting has no strip', () => {
    // 30 px of growth, 110 px to spare: under the line, so the parts take the room.
    const read = fit(400, 289, 1, 1, growth, false);
    expect(read.give).toEqual({
      row: FIT_MOST * 8,
      head: FIT_MOST * 12,
      gap: FIT_MOST * 6,
      foot: FIT_MOST * 4,
    });
    expect(read.fitted).toBe(false);
  });

  it('keeps the fit as it was until the room passes the line by the margin, either way', () => {
    // 80 px would be left under the last block: the line itself, inside the margin either side.
    expect(fit(400, 289, 1, 1, growth, false).fitted).toBe(false);
    expect(fit(400, 289, 1, 1, growth, true)).toEqual({
      give: { row: 8, head: 12, gap: 6, foot: 4 },
      fitted: true,
    });
    // Past the margin, the fit changes whatever it did last.
    expect(fit(400, 289 - FIT_MARGIN - 1, 1, 1, growth, false).fitted).toBe(true);
    expect(fit(400, 289 + FIT_MARGIN + 1, 1, 1, growth, true).fitted).toBe(false);
  });

  it('draws the line at the larger of its least and its share of the height', () => {
    // On 1000 px the line is 150 px, not 80: 140 px left under the last block is too little.
    const growthOne = { row: 0, head: 10, gap: 0, foot: 0 };
    expect(fit(1000, 1000 - 1 - 10 - 140, 1, 0, growthOne, false).fitted).toBe(false);
    expect(fit(1000, 1000 - 1 - 10 - 140, 1, 0, growthOne, true).fitted).toBe(false);
    expect(fit(1000, 1000 - 1 - 10 - 160, 1, 0, growthOne, false).fitted).toBe(true);
    // On 400 px it is the least.
    expect(fit(400, 400 - 1 - 10 - FIT_MIN - FIT_MARGIN, 1, 0, growthOne, false).fitted).toBe(true);
  });

  it('never grows the blocks past the room their probes measured, for any sidebar', () => {
    const next = random(605);
    for (let run = 0; run < 2000; run++) {
      const height = 120 + Math.floor(next() * 1200);
      const blocks = 1 + Math.floor(next() * 5);
      const rows = Math.floor(next() * 30);
      const used = Math.floor(next() * height * 1.2);
      const density = next() < 0.5 ? SIDEBAR_GROWTH.default : SIDEBAR_GROWTH.compact;
      const grows = { ...density, row: next() < 0.5 ? density.row : density.row2 };
      const fitted = next() < 0.5;
      const read = fit(height, used, blocks, rows, grows, fitted);
      const grown =
        blocks * (read.give.head + read.give.gap + read.give.foot) + rows * read.give.row;
      const label = JSON.stringify({ height, used, blocks, rows, fitted });
      expect(used + grown, label).toBeLessThanOrEqual(Math.max(height, used));
      for (const part of ['row', 'head', 'gap', 'foot'] as const) {
        expect(Number.isInteger(read.give[part]), label).toBe(true);
        expect(read.give[part], label).toBeLessThanOrEqual(FIT_MOST * grows[part]);
        expect(read.give[part], label).toBeGreaterThanOrEqual(0);
      }
      if (read.fitted) {
        expect(read.give, label).toEqual({
          row: grows.row,
          head: grows.head,
          gap: grows.gap,
          foot: grows.foot,
        });
        expect(height - 1 - used - grown, label).toBeGreaterThanOrEqual(
          Math.max(FIT_MIN, 0.15 * height) - FIT_MARGIN,
        );
      }
      // Where the parts take the room, what rounding left is shared out until it is under a
      // pixel a block, unless the headers have grown to their most (backlog item 623).
      if (read !== NO_FIT && !read.fitted) {
        const strip = height - 1 - used - grown;
        expect(
          strip < blocks || read.give.head === FIT_MOST * grows.head,
          `${label} leaves ${strip}`,
        ).toBe(true);
      }
    }
  });
});
