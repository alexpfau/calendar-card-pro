/**
 * Where a drag puts a to-do's due (backlog item 1129), in zones whose clocks change: the day it is
 * dropped on and the time it had, a day on, across every day of a year, and a day alone kept one on
 * the day its zone has no midnight. Each drop is the card's own steps, the press's pixels aside.
 */

import { describe, expect, it } from 'vitest';

import { allDayDraft, dayOf } from '../src/interaction/grid-draft';
import { movedTimes } from '../src/interaction/grid-move';
import type { Due } from '../src/todos/due';
import { dueAt, dueStart } from '../src/todos/grid-move';
import { dueData } from '../src/todos/writes';

const DAYS = Array.from({ length: 365 }, (_, index) => index + 1);
const pad = (value: number) => String(value).padStart(2, '0');
/** A day of 2027, by its place in the year, as `YYYY-MM-DD`, read where no clock changes. */
const named = (day: number) => {
  const date = new Date(Date.UTC(2027, 0, day));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};

describe('a to-do dragged to the next day', () => {
  it('runs in a zone whose clocks change', () => {
    expect(new Date(2027, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2027, 6, 15).getTimezoneOffset(),
    );
  });

  it('keeps its time of day, sent with that day’s own offset', () => {
    for (const day of DAYS) {
      const { start } = dueStart({
        kind: 'datetime',
        at: new Date(2027, 0, day, 14, 10).getTime(),
      })!;
      const moved = movedTimes(
        { allDay: false, start, end: start },
        { timestamp: new Date(2027, 0, day, 12).getTime(), minute: 855 },
        { timestamp: new Date(2027, 0, day + 1, 12).getTime(), minute: 857 },
      )!;
      const { data } = dueData(dueAt(false, moved.start), 127);
      expect(data.due_datetime).toMatch(new RegExp(`^${named(day + 1)}T14:10:00[+-]`));
      expect(Date.parse(data.due_datetime as string)).toBe(
        new Date(2027, 0, day + 1, 14, 10).getTime(),
      );
    }
  });

  it('stays without a time', () => {
    for (const day of DAYS) {
      const [y, m, d] = named(day).split('-').map(Number);
      const due: Due = { kind: 'date', y, m, d };
      const { start } = dueStart(due)!;
      expect(dayOf(start.getTime())).toBe(dayOf(new Date(2027, 0, day, 12).getTime()));
      const next = dayOf(new Date(2027, 0, day + 1, 12).getTime());
      expect(dueData(dueAt(true, allDayDraft(next, next).start), 127).data).toEqual({
        due_date: named(day + 1),
      });
    }
  });
});
