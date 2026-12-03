import { describe, expect, it } from 'vitest';

import { type Due, NO_DUE, dueState } from '../src/todos/due';
import { type ListModel, type Model, NONE_KEPT, type RowModel } from '../src/todos/model';
import type { TodoItem } from '../src/todos/store';
import { type Period, periodEnd, periodOf, presetAt, todaySections } from '../src/todos/today';

/**
 * Today's sections (backlog item 546) on the wall clock in every zone: Morning before 12:00,
 * Afternoon from 12:00, Tonight from 17:00; a period's add row at 09:00, 12:00 or 17:00 while
 * that is ahead, then the next full hour in the period; Overdue for earlier days alone, so a to-do
 * timed earlier today stays in its period until midnight, which in the Azores' spring is 01:00.
 *
 * The oracle is `Intl.DateTimeFormat`, never the `Date` getters the code reads. No zone is the
 * only one able to see a failure here: each has its own offset in January, and Azores alone has a
 * day whose first moment is not 00:00, which the midnight cases cover where it runs.
 */

const wall = new Intl.DateTimeFormat('en-GB', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** A moment as the wall clock reads it: `YYYY-MM-DD HH:MM`. */
function read(at: number): string {
  const part = Object.fromEntries(wall.formatToParts(at).map((each) => [each.type, each.value]));
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}`;
}

/** A local moment on Wednesday, January 14, 2026, when every zone tested is off UTC. */
const at = (hour: number, minute = 0) => new Date(2026, 0, 14, hour, minute).getTime();

describe('the periods', () => {
  it('runs under a zone that changes its clocks', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
  });

  it('splits the day at 12:00 and 17:00 on the wall clock', () => {
    const cases: Array<[number, number, Period]> = [
      [0, 0, 'morning'],
      [11, 59, 'morning'],
      [12, 0, 'afternoon'],
      [16, 59, 'afternoon'],
      [17, 0, 'tonight'],
      [23, 59, 'tonight'],
    ];
    for (const [hour, minute, period] of cases) {
      expect(periodOf(at(hour, minute)), read(at(hour, minute))).toBe(period);
    }
  });

  it('starts each period’s add row at its hour, then the next full hour, then none', () => {
    const cases: Array<[Period, number, number, string | null]> = [
      ['morning', 0, 0, '2026-01-14 09:00'],
      ['morning', 8, 59, '2026-01-14 09:00'],
      ['morning', 9, 0, '2026-01-14 10:00'],
      ['morning', 10, 40, '2026-01-14 11:00'],
      ['morning', 11, 0, null],
      ['afternoon', 10, 40, '2026-01-14 12:00'],
      ['afternoon', 12, 0, '2026-01-14 13:00'],
      ['afternoon', 15, 20, '2026-01-14 16:00'],
      ['afternoon', 16, 0, null],
      ['tonight', 15, 20, '2026-01-14 17:00'],
      ['tonight', 19, 10, '2026-01-14 20:00'],
      ['tonight', 22, 59, '2026-01-14 23:00'],
      ['tonight', 23, 0, null],
    ];
    for (const [period, hour, minute, expected] of cases) {
      const preset = presetAt(period, at(hour, minute));
      expect(preset === null ? null : read(preset), `${period} at ${read(at(hour, minute))}`).toBe(
        expected,
      );
    }
  });

  it('ends Tonight at the next day’s first moment, on every day of the year', () => {
    for (let day = new Date(2026, 0, 1); day.getFullYear() === 2026;) {
      const late = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 30).getTime();
      const end = periodEnd('tonight', late);
      // The last moment before it is still today, and it is the next day.
      expect(read(end - 1).slice(0, 10), read(late)).toBe(read(late).slice(0, 10));
      expect(read(end).slice(0, 10), read(late)).not.toBe(read(late).slice(0, 10));
      expect(presetAt('tonight', late), read(late)).toBeNull();
      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    }
  });

  it('starts Morning’s add row at 09:00 from the first moment of every day', () => {
    for (let day = new Date(2026, 0, 1); day.getFullYear() === 2026;) {
      // The day's first moment, which has no 00:00 where a clock change is at midnight.
      const first = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
      expect(read(presetAt('morning', first)!), read(first)).toBe(
        `${read(first).slice(0, 10)} 09:00`,
      );
      expect(periodOf(first), read(first)).toBe('morning');
      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    }
  });
});

/** A row due at a moment or on a day, open, as Today reads it at `now`. */
function row(index: number, due: Due, now: number): RowModel {
  const item: TodoItem = {
    listId: 'todo.a',
    uid: `u${index}`,
    identity: true,
    providerIndex: index,
    summary: `Item ${index}`,
    description: null,
    state: 'open',
    noStatus: false,
    due,
    seq: 1,
  };
  return {
    key: `uid\ntodo.a\nu${index}`,
    listId: 'todo.a',
    item,
    done: false,
    due: dueState(due, true, now),
    checkable: true,
  };
}

/** A model of one list holding the rows. */
function model(rows: RowModel[], now: number): Model {
  const list: ListModel = {
    id: 'todo.a',
    name: 'A',
    color: '#000',
    ring: '#000',
    scale: 1,
    order: 0,
    status: 'ready',
    available: true,
    mask: 127,
    writable: true,
    can: { add: true, check: true, edit: true, delete: true },
    keeps: { date: true, time: true, notes: true },
    dated: true,
    rows,
    openCount: rows.length,
    overdueCount: rows.filter((each) => each.due.overdue).length,
    fresh: true,
  };
  return { lists: [list], now };
}

const timed = (time: number): Due => ({ kind: 'datetime', at: time });
const dated = (y: number, m: number, d: number): Due => ({ kind: 'date', y, m, d });
const uids = (rows: readonly RowModel[]) => rows.map((each) => each.item.uid);

describe('Today’s sections', () => {
  it('keeps a time earlier today in its period, and earlier days under Overdue', () => {
    const now = at(10, 40);
    const rows = [
      row(0, dated(2026, 1, 12), now),
      row(1, timed(new Date(2026, 0, 13, 18).getTime()), now),
      row(2, dated(2026, 1, 14), now),
      row(3, timed(at(8, 30)), now),
      row(4, timed(at(11, 59)), now),
      row(5, timed(at(12, 0)), now),
      row(6, timed(at(16, 59)), now),
      row(7, timed(at(17, 0)), now),
      row(8, timed(at(23, 30)), now),
      row(9, dated(2026, 1, 15), now),
      row(10, NO_DUE, now),
    ];
    const sections = todaySections(model(rows, now), NONE_KEPT);
    expect(uids(sections.overdue)).toEqual(['u0', 'u1']);
    expect(uids(sections.anyTime)).toEqual(['u2']);
    expect(uids(sections.morning)).toEqual(['u3', 'u4']);
    expect(uids(sections.afternoon)).toEqual(['u5', 'u6']);
    expect(uids(sections.tonight)).toEqual(['u7', 'u8']);
    // Still overdue where it stays: the count and its ink read it.
    expect(sections.morning[0].due.overdue).toBe(true);
  });

  it('moves the day’s rows to Overdue at the next day’s first moment', () => {
    const before = at(23, 59);
    const after = new Date(2026, 0, 15).getTime();
    const dues = [dated(2026, 1, 14), timed(at(8, 30)), timed(at(23, 30))];
    const late = todaySections(
      model(
        dues.map((due, index) => row(index, due, before)),
        before,
      ),
      NONE_KEPT,
    );
    expect([late.anyTime, late.morning, late.tonight].map(uids)).toEqual([['u0'], ['u1'], ['u2']]);
    const next = todaySections(
      model(
        dues.map((due, index) => row(index, due, after)),
        after,
      ),
      NONE_KEPT,
    );
    // Oldest first: on one day, the date before the times.
    expect(uids(next.overdue)).toEqual(['u0', 'u1', 'u2']);
    expect(
      [next.anyTime, next.morning, next.afternoon, next.tonight].every((each) => !each.length),
    ).toBe(true);
  });
});
