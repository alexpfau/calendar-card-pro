/**
 * Where List's days go in columns (`utils/list-columns.ts`), from heights alone: how many columns,
 * how wide, which day or part of one stands in which, and where the next page starts. What reads
 * those heights off the page is in `list-columns-controller.test.ts`.
 */
import { describe, expect, it } from 'vitest';

import * as Columns from '../src/utils/list-columns';

/** The card's own padding beside the columns. */
const box = (width: number): Columns.ColumnsBox => ({ width, start: 8, end: 16 });

/** Days of rows this tall: no gaps, a date of 50px, 10px between two days. */
const days = (...rows: number[][]): Columns.DayHeights[] =>
  rows.map((each) => ({ rows: each, gap: 0, date: 50, again: 40, lead: 10, top: 0 }));

/** Rows of 50px. */
const rows = (count: number): number[] => Array<number>(count).fill(50);

/** The columns as text: each day's place, and its rows where only some of them stand there. */
const read = (plan: { columns: Columns.ColumnsPlan['columns'] }, of: Columns.DayHeights[]) =>
  plan.columns.map((parts) =>
    parts
      .map(({ day, from, to }) =>
        from === 0 && to === of[day].rows.length ? `${day}` : `${day}[${from}-${to}]`,
      )
      .join(' '),
  );

describe('the option', () => {
  it.each([
    ['auto', Infinity],
    [1, 1],
    [4, 4],
    ['3', 3],
    [0, undefined],
    [5, undefined],
    [2.5, undefined],
    [true, undefined],
    ['many', undefined],
    [undefined, undefined],
    [null, undefined],
  ])('%s allows %s', (value, most) => expect(Columns.columnsLimit(value)).toBe(most));
});

describe('how many columns', () => {
  const count = (width: number, scrolls = false, most = Infinity, held = 0) =>
    Columns.fitColumns(box(width), scrolls, most, held);

  it('is two from the wide line on, and one more once they would pass 400px', () => {
    expect(count(592)).toEqual({ count: 2, width: 276 });
    // Two of 400px need 8 + 400 + 16 + 400 + 16.
    expect(count(840)).toEqual({ count: 2, width: 400 });
    expect(count(841)).toEqual({ count: 3, width: 261 });
    expect(count(1256).count).toBe(3);
    expect(count(1257).count).toBe(4);
    expect(count(1700).count).toBe(5);
  });

  it('never leaves a third column under 260px', () => {
    // Where they scroll, two pass 400px at 889px, where three would be 261px.
    expect(count(888, true)).toEqual({ count: 2, width: 400 });
    expect(count(889, true)).toEqual({ count: 3, width: 261 });
  });

  it('stops at what the author allows', () => {
    expect(count(1700, false, 2)).toEqual({ count: 2, width: 400 });
    // Scrolling ones share all the room, so that the next one shows no more than it should.
    expect(count(1700, true, 2)).toEqual({ count: 2, width: 806 });
  });

  it('keeps a count within 16px under the width it came in at', () => {
    expect(count(841 - 16, false, Infinity, 3).count).toBe(3);
    expect(count(841 - 17, false, Infinity, 3).count).toBe(2);
    // Never more than are drawn.
    expect(count(841 - 16, false, Infinity, 2).count).toBe(2);
  });
});

describe('everything in view', () => {
  /** The plan of a card as tall as its days, or of one whose height is set. */
  const plan = (of: Columns.DayHeights[], count: number, room = 400, set = false) => {
    const found = Columns.planInView(of, count, room, set);
    return found && { height: found.height, columns: read(found, of) };
  };

  it('fills each column to its end, a day going on at the top of the next', () => {
    // 3 days of 4, 4 and 3 items: 200 + 10 + 100 beside 100 + 10 + 150.
    expect(plan(days(rows(4), rows(4), rows(3)), 2)).toEqual({
      height: 310,
      columns: ['0 1[0-2]', '1[2-4] 2'],
    });
  });

  it('is as low as that makes it, and fills the first columns first among equals', () => {
    expect(plan(days(rows(1), rows(1), rows(1)), 2)?.columns).toEqual(['0 1', '2']);
    expect(plan(days(rows(1), rows(1), rows(6)), 2)?.columns).toEqual(['0 1 2[0-2]', '2[2-6]']);
    // Three days of 4 need no less than one of them, so no day is divided.
    expect(plan(days(rows(4), rows(4), rows(4)), 3)).toEqual({
      height: 200,
      columns: ['0', '1', '2'],
    });
  });

  it('fills the first columns first in a height that is set', () => {
    const of = days(rows(4), rows(4), rows(3));
    expect(plan(of, 2, 420, true)?.columns).toEqual(['0 1', '2']);
    expect(plan(of, 2, 409, true)?.columns).toEqual(['0 1[0-2]', '1[2-4] 2']);
    // To its end even where a day of three then goes on with its last alone.
    expect(plan(days(rows(3), rows(3), rows(1)), 2, 260, true)?.columns).toEqual([
      '0 1[0-2]',
      '1[2-3] 2',
    ]);
    // Down one column, where they all fit in it.
    expect(plan(of, 3, 900, true)?.columns).toEqual(['0 1 2']);
  });

  it('has no day go on with a single item where the card can be that much taller', () => {
    // 100 beside 50 + 10 + 50 would be the lowest.
    expect(plan(days(rows(3), rows(1)), 2)).toEqual({ height: 150, columns: ['0', '1'] });
    // Not where it can’t: in a height that is set, or with no more room.
    expect(plan(days(rows(1), rows(3), rows(2)), 2, 170, true)?.columns).toEqual([
      '0 1[0-2]',
      '1[2-3] 2',
    ]);
    expect(plan(days(rows(1), rows(3), rows(2)), 2, 170)?.columns).toEqual([
      '0 1[0-2]',
      '1[2-3] 2',
    ]);
    // Nor where it takes more than that item: 200 or 150 beside 160 for one of 50.
    const tall = days([50], [50, 50, 50], [150]);
    expect(plan(tall, 2, 400)).toEqual({ height: 210, columns: ['0 1', '2'] });
  });

  it('gives up that care before a column out of view', () => {
    // 3 of the 4 stand in 150px, and the second column holds one and the next day alone.
    const of = days(rows(4), rows(2));
    expect(plan(of, 2, 160)?.columns).toEqual(['0[0-3]', '0[3-4] 1']);
    expect(plan(of, 2, 159)).toBeNull();
  });

  it('is as low as it can be over every place a column could end, however much room there is', () => {
    // At 138 a third item fits the first column, which then leaves the fourth alone in the second:
    // filled one at a time, no height from there to 210 would do, and the third stays empty.
    const mixed = [{ ...days([46, 46, 46, 82, 82, 46])[0], date: 60, again: 55 }];
    for (let room = 128; room < 700; room += 1) {
      expect(plan(mixed, 3, room), `${room}`).toEqual({
        height: 128,
        columns: ['0[0-2]', '0[2-4]', '0[4-6]'],
      });
    }
    expect(plan(mixed, 3, 127)).toBeNull();
  });

  it('never lowers a day under its date', () => {
    expect(plan(days([20], [20], [20]), 1)?.height).toBe(50 * 3 + 10 * 2);
  });

  it('draws fewer columns than there is room for where nothing would stand in one', () => {
    expect(plan(days(rows(1), rows(1)), 3)?.columns).toEqual(['0', '1']);
    expect(plan(days(rows(3)), 3)?.columns).toEqual(['0']);
    expect(Columns.planInView([], 3, 400, false)).toEqual({
      scrolls: false,
      columns: [],
      height: 0,
    });
  });
});

describe('filling columns', () => {
  const fill = (of: Columns.DayHeights[], height: number) =>
    read({ columns: Columns.fillColumns(of, height) }, of);

  it('starts a day only where its date and first two items fit, or all of it', () => {
    const of = days(rows(3), rows(3));
    // 150 + 10 + 2 × 50.
    expect(fill(of, 260)).toEqual(['0 1[0-2]', '1[2-3]']);
    expect(fill(of, 259)).toEqual(['0', '1']);
    const single = days(rows(3), rows(1));
    expect(fill(single, 210)).toEqual(['0 1']);
    expect(fill(single, 209)).toEqual(['0', '1']);
  });

  it('takes one item along rather than have a day go on with a single one', () => {
    expect(fill(days(rows(5)), 200)).toEqual(['0[0-3]', '0[3-5]']);
    // Two stay with the date, so the last of three goes on alone.
    expect(fill(days(rows(3)), 100)).toEqual(['0[0-2]', '0[2-3]']);
  });

  it('leaves an item where it fits when the last one, too tall for both, would not have it along', () => {
    expect(fill(days([46, 46, 46, 350]), 366)).toEqual(['0[0-3]', '0[3-4]']);
    expect(fill(days([46, 46, 46, 320]), 366)).toEqual(['0[0-2]', '0[2-4]']);
    // One taller than a column has it alone as well.
    expect(fill(days([46, 46, 46, 500]), 366)).toEqual(['0[0-3]', '0[3-4]']);
  });

  it('keeps what heads a day, such as its week, off where it goes on', () => {
    const [day] = days(rows(6));
    // 20 and three of 50, then nothing and three.
    expect(fill([{ ...day, top: 20 }], 170)).toEqual(['0[0-3]', '0[3-6]']);
    expect(Columns.planInView([{ ...day, top: 20 }], 2, 170, false)?.height).toBe(170);
    expect(fill([{ ...day, top: 20 }], 169)).toEqual(['0[0-2]', '0[2-4]', '0[4-6]']);
  });

  it('puts nothing above a day that goes on, whose date is lower', () => {
    // At 50px a column holds one row; the last one's 20px stand beside a date of 40.
    const [day] = days([50, 50, 20]);
    expect(fill([day], 50)).toEqual(['0[0-1]', '0[1-2]', '0[2-3]']);
    const next = days([50, 50, 20], [20]);
    // 40 for the date that goes on, 10 between them and the next one's 50.
    expect(fill(next, 100)).toEqual(['0[0-2]', '0[2-3] 1']);
    expect(fill(next, 99)).toEqual(['0[0-1]', '0[1-3]', '1']);
  });

  it('gives an item taller than a column one of its own', () => {
    expect(fill(days([50, 300, 50]), 200)).toEqual(['0[0-1]', '0[1-2]', '0[2-3]']);
  });

  it('keeps every row once and in order, at any height', () => {
    const of = days(rows(7), rows(1), [30, 90, 210, 40], rows(12), rows(2));
    for (let height = 20; height < 900; height += 7) {
      const seen = Columns.fillColumns(of, height)
        .flat()
        .flatMap(({ day, from, to }) =>
          Array.from({ length: to - from }, (_, at) => `${day}.${from + at}`),
        );
      expect(seen).toEqual(of.flatMap((day, at) => day.rows.map((_row, row) => `${at}.${row}`)));
    }
  });
});

describe('columns that scroll', () => {
  it('are as tall as the room, the line at their foot kept free', () => {
    const of = days(rows(4), rows(4), rows(4));
    const plan = Columns.planScrolling(of, 218);
    expect(plan).toMatchObject({ scrolls: true, height: 218 });
    expect(read(plan, of)).toEqual(['0', '1', '2']);
    expect(read(Columns.planScrolling(of, 217), of)[0]).toBe('0[0-2]');
  });
});

describe('the next page', () => {
  const next = (of: Columns.DayHeights[], room: number, first = 0, count = 2) =>
    Columns.nextPageStart(Columns.planScrolling(of, room), first, count);

  it('starts with the first day not wholly in view, whole', () => {
    // Columns of four rows: 0 | 1[0-4] | 1[4-5] 2 | 3.
    const of = days(rows(4), rows(5), rows(1), rows(4));
    expect(next(of, 218)).toEqual({ day: 1, row: 0 });
    expect(next(of, 218, 1)).toEqual({ day: 3, row: 0 });
  });

  it('starts with the day after a column that ends with its day', () => {
    expect(next(days(rows(4), rows(4), rows(4)), 218)).toEqual({ day: 2, row: 0 });
  });

  it('is the next window once the end is in view', () => {
    const of = days(rows(4), rows(4), rows(4));
    expect(next(of, 218, 1)).toBeNull();
  });

  it('goes on inside a day taller than a page, and nowhere else', () => {
    // Two columns hold eight rows of the day's twenty.
    const tall = days(rows(20), rows(2));
    expect(next(tall, 218)).toEqual({ day: 0, row: 8 });
    // From within it too, once the reader scrolled a column on.
    expect(next(tall, 218, 1)).toEqual({ day: 0, row: 12 });
    // A day that began on this page after another starts the next one whole.
    expect(next(days(rows(1), rows(8)), 218)).toEqual({ day: 1, row: 0 });
  });
});
