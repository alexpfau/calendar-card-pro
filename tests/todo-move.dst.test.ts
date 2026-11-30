/**
 * A timed to-do moved to a list that keeps dates but no times becomes its **local** date (spec
 * §12.2): the date of the instant on the wall clock where the card runs, never its UTC date. Run
 * under every DST project. January puts every zone here off UTC, so an instant late in the local
 * evening or early in the morning lands on another UTC date; and the Azores' spring day has no
 * 00:00, its first moment 01:00, where a day computed by stepping from midnight goes wrong.
 *
 * The oracle is `Intl.DateTimeFormat` in the runner's zone, not the `Date` getters the code uses.
 */

import { describe, expect, it } from 'vitest';

import { freezePayload } from '../src/todos/move';

/** The local civil date of an instant, as `Intl` reads it. */
function localDate(at: number): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(at));
  const part = (type: string) => Number(parts.find((each) => each.type === type)!.value);
  return { y: part('year'), m: part('month'), d: part('day') };
}

describe('a timed due moved to a list of dates', () => {
  it('runs under a zone that is off UTC in January and observes DST', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(0);
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
  });

  it.each([
    ['the first minutes of a January day', new Date(2026, 0, 15, 0, 30)],
    ['the last minutes of a January day', new Date(2026, 0, 15, 23, 30)],
    ['the first moment of the Azores’ spring day, which has no 00:00', new Date(2026, 2, 29)],
    ['the last minute of that day', new Date(2026, 2, 29, 23, 59)],
    ['the last minute of the day before', new Date(2026, 2, 28, 23, 59)],
    ['the first moment of New York’s spring day', new Date(2026, 2, 8)],
    ['the first moment of Sydney’s autumn day', new Date(2026, 3, 5)],
  ])('keeps the local date at %s', (_, when) => {
    const at = when.getTime();
    const payload = freezePayload(
      { summary: 'Water the ferns', due: { kind: 'datetime', at }, description: null },
      1 + 16,
    );
    expect(payload?.due).toEqual({ kind: 'date', ...localDate(at) });
    const { y, m, d } = localDate(at);
    expect(payload?.data).toEqual({
      due_date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    });
  });
});
