import { describe, expect, it } from 'vitest';

import { startTime } from '../src/todos/popover';

/**
 * Where Pick a Time… opens in the To-dos view's add row without a time chosen (backlog item 562):
 * the next full hour where that is still on the due day, otherwise the current hour on that day,
 * and the first hour that exists where a clock change skips one. A to-do due today must never open
 * on a midnight already past, which `(hour + 1) % 24` gave from 23:00 on.
 *
 * Runs under every DST project's zone. The expected wall times come from `Intl.DateTimeFormat`,
 * not from the `Date` getters `startTime` is built from; the getters only find the clock change.
 * No zone is the only one to see a failure here: each has its own spring change, and each checks
 * the skipped hour at its own wall time, Azores at midnight.
 */

const HOUR = 3_600_000;
const wall = (at: number) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    at,
  );
const dayOf = (at: number) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};

/** The moment in 2026 the zone's clock jumps forward, which every zone here changes on the hour. */
function springForward(): number {
  const offset = (at: number) => new Date(at).getTimezoneOffset();
  for (let at = Date.UTC(2026, 0, 1); at < Date.UTC(2027, 0, 1); at += HOUR) {
    if (offset(at + HOUR) < offset(at)) return at + HOUR;
  }
  throw new Error('no spring change in 2026');
}

describe('the time Pick a Time… opens on', () => {
  it('runs under a zone that observes DST', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 1).getTimezoneOffset(),
    );
  });

  it('is the next full hour on the due day, else the current hour on it', () => {
    const morning = new Date(2026, 10, 20, 10, 41).getTime();
    expect([startTime('2026-11-20', morning), startTime('2026-11-21', morning)]).toEqual([
      '11:00',
      '10:00',
    ]);
    const late = new Date(2026, 10, 20, 23, 30).getTime();
    expect([startTime('2026-11-20', late), startTime('2026-11-21', late)]).toEqual([
      '23:00',
      '00:00',
    ]);
  });

  it('moves an hour a clock change skips to the first one that exists', () => {
    const change = springForward();
    const day = dayOf(change);
    // Half an hour before the change: the next full hour is the first after it.
    expect(startTime(day, change - HOUR / 2)).toBe(wall(change));
    // The day before, at the hour the change skips: that hour on the due day does not exist.
    const dayBefore = change - 24 * HOUR + HOUR / 2;
    expect(dayOf(dayBefore)).not.toBe(day);
    expect(startTime(day, dayBefore)).toBe(wall(change));
  });
});
