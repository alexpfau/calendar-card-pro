/**
 * The All board's plan (backlog item 545, `board-plan.ts`): today's bound as the floor, tiles that
 * grow to the room their grid row gets, a fair share among grid rows only where every floor fits,
 * and the columns, every list in one grid row on a card of fixed height where each tile keeps
 * 240 px. Measured as the harness measures the real card: a 56 px header, 44 px one-line rows,
 * 49.6 px two-line rows, a 44 px "+N more" line and a 40 px closed add row.
 */

import { describe, expect, it } from 'vitest';

import {
  type BoardMetrics,
  type BoardTile,
  boardColumns,
  boardFloor,
  columnsFit,
  fitRows,
  planBoard,
  tileHeight,
} from '../src/todos/board-plan';

const METRICS: BoardMetrics = { head: 56, add: 40, more: 44, state: 44, gap: 12 };
const ONE = 44;
const TWO = 49.6;

/** A tile of `dated` two-line rows, then `undated` one-line rows. */
const tile = (dated: number, undated = 0): BoardTile => ({
  rows: [...Array<number>(dated).fill(TWO), ...Array<number>(undated).fill(ONE)],
});

/** The harness's six lists: Anna, Ben, Family, Groceries, Chores, Leo. */
const SIX = [tile(8, 2), tile(8, 1), tile(4, 4), tile(0, 22), tile(4, 3), tile(3, 1)];

describe('the floor', () => {
  it('is every row of a list of six or fewer, else five', () => {
    expect([0, 1, 5, 6, 7, 30].map((count) => boardFloor(count))).toEqual([0, 1, 5, 6, 5, 5]);
  });

  it('is todos.all_min_rows where set, keeping a list of one more whole (#1352)', () => {
    expect([0, 3, 4, 5, 30].map((count) => boardFloor(count, 3))).toEqual([0, 3, 4, 3, 3]);
    expect([1, 2, 3].map((count) => boardFloor(count, 1))).toEqual([1, 2, 1]);
  });

  it('draws the set floor where the card has no room of its own, and still fills where it has', () => {
    expect(planBoard(SIX.slice(0, 2), 1, null, METRICS, Infinity, 3)).toEqual([3, 3]);
    expect(planBoard(SIX.slice(0, 2), 1, 10_000, METRICS, Infinity, 3)).toEqual(
      planBoard(SIX.slice(0, 2), 1, 10_000, METRICS),
    );
  });

  it('is drawn where the card has no room of its own', () => {
    expect(planBoard(SIX.slice(0, 3), 2, null, METRICS)).toEqual([5, 5, 5]);
  });
});

describe('a tile', () => {
  it('counts each row at its own height, and "+N more" only when cut', () => {
    expect(tileHeight(tile(2, 1), 3, METRICS)).toBeCloseTo(56 + 2 * TWO + ONE);
    expect(tileHeight(tile(2, 1), 2, METRICS)).toBeCloseTo(56 + 2 * TWO + 44);
    expect(tileHeight({ rows: [] }, 0, METRICS)).toBe(56 + 44);
  });

  it('draws every row that fits without "+N more", even where they would not fit with it', () => {
    const six = tile(6);
    // All six need 353.6 px; five and the line need 348.
    expect(fitRows(six, tileHeight(six, 6, METRICS), METRICS)).toBe(6);
    expect(fitRows(six, tileHeight(six, 6, METRICS) - 1, METRICS)).toBe(5);
  });

  it('never draws more than the ceiling', () => {
    expect(fitRows(tile(0, 50), 10_000, METRICS, 30)).toBe(30);
  });

  it('counts its add row after its rows, and before its state line where it has none (848)', () => {
    const adds = (from: BoardTile): BoardTile => ({ ...from, add: true });
    expect(tileHeight(adds(tile(2, 1)), 3, METRICS)).toBeCloseTo(56 + 40 + 2 * TWO + ONE);
    expect(tileHeight(adds(tile(2, 1)), 2, METRICS)).toBeCloseTo(56 + 40 + 2 * TWO + 44);
    expect(tileHeight(adds({ rows: [] }), 0, METRICS)).toBe(56 + 40 + 44);
    // In the height that held all six rows without it, the add row and the "+N more" line the cut
    // now needs cost two.
    const six = tile(6);
    expect(fitRows(adds(six), tileHeight(six, 6, METRICS), METRICS)).toBe(4);
    // An add row drawn open, holding a draft, counts as drawn rather than as a closed one.
    expect(tileHeight({ ...adds(tile(2)), addHeight: 130 }, 2, METRICS)).toBeCloseTo(
      56 + 130 + 2 * TWO,
    );
    expect(tileHeight({ ...tile(2), addHeight: 130 }, 2, METRICS)).toBeCloseTo(56 + 2 * TWO);
  });
});

describe('one grid row', () => {
  it('lets every tile grow to the room, a short list taking what it needs', () => {
    // The 1,600 × 760 card: 617 px of pane, every list in one row.
    expect(planBoard(SIX.slice(0, 3), 3, 617, METRICS)).toEqual([10, 9, 8]);
    expect(planBoard(SIX, 6, 617, METRICS)).toEqual([10, 9, 8, 11, 7, 4]);
  });

  it('gives each tile that adds a row fewer where the room is what fits them without it', () => {
    // A card of fixed height that holds every row of these three exactly, before the add rows.
    const three = [tile(0, 9), tile(0, 9), tile(0, 9)];
    const room = tileHeight(three[0], 9, METRICS);
    expect(planBoard(three, 3, room, METRICS)).toEqual([9, 9, 9]);
    const adding = three.map((each, at) => ({ ...each, add: at !== 1 }));
    // Without "+N more" eight do not fit beside an add row; with it, seven do.
    expect(planBoard(adding, 3, room, METRICS)).toEqual([7, 9, 7]);
  });

  it('keeps room for "+N more" under a tile cut short', () => {
    const [groceries] = planBoard([tile(0, 22)], 1, 617, METRICS);
    expect(groceries).toBe(11);
    expect(tileHeight(tile(0, 22), groceries, METRICS)).toBeLessThanOrEqual(617);
    expect(tileHeight(tile(0, 22), groceries + 1, METRICS)).toBeGreaterThan(617);
  });

  it('never draws fewer than the floor, however short the room', () => {
    expect(planBoard(SIX.slice(0, 3), 3, 100, METRICS)).toEqual([5, 5, 5]);
  });
});

describe('several grid rows', () => {
  it('draws the floors and lets the pane scroll where the floors alone do not fit', () => {
    // 900 × 640, six lists in three columns: two grid rows of 348 px need more than 497 px.
    expect(planBoard(SIX, 3, 497, METRICS)).toEqual([5, 5, 5, 5, 5, 4]);
  });

  it('gives a grid row that needs less than an even share only that, the rest to the others', () => {
    // Anna, Ben and Family above Leo alone: Leo's grid row takes the 248.8 px it needs, the first
    // the 439.2 px left.
    const tiles = [...SIX.slice(0, 3), SIX[5]];
    const counts = planBoard(tiles, 3, 700, METRICS);
    expect(counts).toEqual([6, 6, 8, 4]);
    const first = Math.max(
      ...tiles.slice(0, 3).map((each, at) => tileHeight(each, counts[at], METRICS)),
    );
    expect(first).toBeLessThanOrEqual(700 - METRICS.gap - tileHeight(SIX[5], 4, METRICS));
  });

  it('shares the room evenly between grid rows that both hold more', () => {
    // Six lists in three columns on a 1,000 px pane: each grid row gets about 494 px.
    const counts = planBoard(SIX, 3, 1000, METRICS);
    expect(counts).toEqual([7, 7, 8, 8, 7, 4]);
    const height = (from: number) =>
      Math.max(
        ...SIX.slice(from, from + 3).map((each, at) =>
          tileHeight(each, counts[from + at], METRICS),
        ),
      );
    expect(height(0) + METRICS.gap + height(3)).toBeLessThanOrEqual(1000);
    expect(Math.abs(height(0) - height(3))).toBeLessThan(TWO);
  });

  it('draws everything where everything fits', () => {
    expect(planBoard(SIX, 3, 5000, METRICS)).toEqual([10, 9, 8, 22, 7, 4]);
  });
});

describe('the columns', () => {
  it('puts every list in one grid row on a card of fixed height where tiles keep 240 px', () => {
    expect(boardColumns(6, 1566, 12, true)).toBe(6);
    expect(boardColumns(3, 866, 12, true)).toBe(3);
  });

  it('takes 280 px columns otherwise, never more than there are lists, never fewer than one', () => {
    // The rail open: 1,230 px holds four 280 px columns, not six of 240.
    expect(boardColumns(6, 1230, 12, true)).toBe(4);
    expect(boardColumns(6, 866, 12, true)).toBe(3);
    expect(boardColumns(2, 1566, 12, true)).toBe(2);
    expect(boardColumns(3, 366, 12, true)).toBe(1);
    expect(boardColumns(3, 200, 12, true)).toBe(1);
  });

  it('skips the 240 px step on a card whose height is its content', () => {
    expect(boardColumns(6, 1566, 12, false)).toBe(5);
    expect(boardColumns(3, 766, 12, false)).toBe(2);
  });

  it('says whether a held count still keeps every tile 240 px wide', () => {
    expect(columnsFit(6, 1566, 12)).toBe(true);
    expect(columnsFit(6, 1230, 12)).toBe(false);
  });
});
