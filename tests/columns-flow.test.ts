/**
 * How the days of a List that scrolls on fill its columns outward from one row
 * (`utils/columns-flow.ts`): that a column is settled by its own rows and the next one, whatever
 * comes further on, in both directions.
 */
import { describe, expect, it } from 'vitest';

import { type Flow, type Spot, fillBackward, fillForward } from '../src/utils/columns-flow';
import type { DayHeights } from '../src/utils/list-columns';

const ROOM = 300;

/** Days of rows 50px each, 10px under the day before, whose dates take 40px. */
const day = (rows: number | number[]): DayHeights => ({
  rows: typeof rows === 'number' ? Array.from({ length: rows }, () => 50) : rows,
  gap: 0,
  date: 40,
  again: 40,
  lead: 10,
  top: 0,
});

const flowOf = (days: ReadonlyArray<number | number[]>, starts = -1): Flow => ({
  count: days.length,
  heights: (at) => day(days[at]),
  starts,
});

/** A column as its days and rows, `2:0-3` for the first three of the day at place 2. */
const said = (parts: ReadonlyArray<{ day: number; from: number; to: number }>) =>
  parts.map(({ day, from, to }) => `${day}:${from}-${to}`).join(' ');

/** Every column from a row on, down to the last one the days fill or end in. */
function forward(flow: Flow, from: Spot, room = ROOM): string[] {
  const columns: string[] = [];
  for (let at = from; ;) {
    const { parts, next, full } = fillForward(flow, at, room);
    if (parts.length > 0) columns.push(`${said(parts)}${full ? '' : ' …'}`);
    if (!full) return columns;
    at = next;
  }
}

/** The same before a row, the first column first. */
function backward(flow: Flow, before: Spot, room = ROOM): string[] {
  const columns: string[] = [];
  for (let at = before; ;) {
    const { parts, next, full } = fillBackward(flow, at, room);
    if (parts.length > 0) columns.unshift(`${full ? '' : '… '}${said(parts)}`);
    if (!full) return columns;
    at = next;
  }
}

describe('downward', () => {
  it('fills each column and goes on in the next', () => {
    // 100 + 10 + 100 leave 80 for the third day's first row, which alone would be left under its date.
    expect(forward(flowOf([2, 2, 3, 2]), { day: 0, row: 0 })).toEqual([
      '0:0-2 1:0-2',
      '2:0-3 3:0-2 …',
    ]);
    expect(forward(flowOf([3, 5, 1]), { day: 0, row: 0 })).toEqual([
      '0:0-3 1:0-2',
      '1:2-5 2:0-1 …',
    ]);
  });

  it('starts inside a day', () =>
    expect(forward(flowOf([8, 2]), { day: 0, row: 3 })).toEqual(['0:3-8', '1:0-2 …']));

  it('leaves no last item to go on alone where the day has others to take along', () =>
    expect(forward(flowOf([7]), { day: 0, row: 0 })).toEqual(['0:0-5', '0:5-7 …']));

  it('has an item taller than the column alone in it', () =>
    expect(forward(flowOf([1, [900, 50], 1]), { day: 0, row: 0 })).toEqual([
      '0:0-1',
      '1:0-1',
      '1:1-2 2:0-1 …',
    ]));

  it('starts a column with the day the card opens on', () =>
    expect(forward(flowOf([1, 1, 1], 1), { day: 0, row: 0 })).toEqual(['0:0-1', '1:0-1 2:0-1 …']));
});

describe('upward', () => {
  it('fills each column from its foot', () => {
    expect(backward(flowOf([2, 3, 2, 2]), { day: 4, row: 0 })).toEqual([
      '… 0:0-2 1:0-3',
      '2:0-2 3:0-2',
    ]);
  });

  it('ends inside a day', () =>
    expect(backward(flowOf([1, 9]), { day: 1, row: 4 })).toEqual(['… 0:0-1 1:0-4']));

  it('leaves no first item behind alone under its date', () => {
    // Five of six rows fit, so the column before would have one: it gets two.
    expect(backward(flowOf([7]), { day: 1, row: 0 })).toEqual(['… 0:0-2', '0:2-7']);
  });

  it('starts a column with the day the card opens on', () =>
    expect(backward(flowOf([1, 1, 1], 1), { day: 3, row: 0 })).toEqual(['… 0:0-1', '1:0-1 2:0-1']));
});

describe('days that come in at an end', () => {
  // A few hundred days of zero to nine items, their heights all different.
  let seed = 11;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const days = Array.from({ length: 400 }, () =>
    Array.from({ length: 1 + Math.floor(random() * 9) }, () => 30 + Math.floor(random() * 60)),
  );

  it('change no column that is full', () => {
    const whole = forward(flowOf(days), { day: 100, row: 0 });
    for (const count of [101, 130, 131, 132, 260]) {
      const part = forward(flowOf(days.slice(0, count)), { day: 100, row: 0 });
      const full = part.filter((column) => !column.endsWith('…'));
      expect(full).toEqual(whole.slice(0, full.length));
    }
    const all = backward(flowOf(days), { day: 300, row: 0 });
    for (const from of [299, 271, 270, 269, 140]) {
      const part = backward(flowOf(days.slice(from)), { day: 300 - from, row: 0 });
      const full = part
        .filter((column) => !column.startsWith('…'))
        .map((column) => column.replace(/(\d+):/g, (_all, at) => `${Number(at) + from}:`));
      expect(full).toEqual(full.length > 0 ? all.slice(-full.length) : []);
    }
  });

  it('are each in one column, none twice and none left out, however tall', () => {
    for (const columns of [
      forward(flowOf(days), { day: 0, row: 0 }),
      backward(flowOf(days), { day: days.length, row: 0 }),
    ]) {
      let at = { day: 0, row: 0 };
      for (const part of columns.join(' ').matchAll(/(\d+):(\d+)-(\d+)/g)) {
        const [on, from, to] = part.slice(1).map(Number);
        expect([on, from]).toEqual([at.day, at.row]);
        at = to < days[on].length ? { day: on, row: to } : { day: on + 1, row: 0 };
      }
      expect(at).toEqual({ day: days.length, row: 0 });
    }
  });
});
