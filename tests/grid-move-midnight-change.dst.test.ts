import { describe, expect, it } from 'vitest';

import * as GridMove from '../src/interaction/grid-move';

/**
 * An event a drag moves in a grid, late on the days the clocks change where they change at
 * midnight (backlog item 903). Runs under the Santiago project alone: there the clocks go back
 * from midnight to 23:00, so the fall-back day's repeated hour is its last, and a late event can
 * end in the second 23:xx. The four general zones repeat an hour early in the day, where a late
 * drop meets a nominal day's end and cannot tell the two apart. The oracle is
 * `Intl.DateTimeFormat` in the zone, not the `Date` getters the code is built from.
 */

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const HOUR = 3_600_000;

/** The wall-clock date, hour and minute of an instant, with its offset, in the zone under test. */
function wallClock(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'shortOffset',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${parts.timeZoneName}`;
}

/** A two-hour event at 10:00 on a day, grabbed at its start and dropped at a minute of the day. */
function drop(day: Date, minute: number) {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10);
  const times = { allDay: false, start, end: new Date(start.getTime() + 2 * HOUR) };
  const moved = GridMove.movedTimes(
    times,
    { timestamp: start.getTime(), minute: 600 },
    { timestamp: start.getTime(), minute },
  );
  return moved && [wallClock(moved.start), wallClock(moved.end)];
}

describe(`a late drop on the days the clocks change at midnight, in ${ZONE}`, () => {
  const fallBack = new Date(2026, 3, 4);
  const springForward = new Date(2026, 8, 6);

  it('runs where the clocks change at midnight', () => {
    expect(ZONE).toBe('America/Santiago');
    expect(new Date(2026, 3, 5).getTime() - fallBack.getTime()).toBe(25 * HOUR);
    expect(new Date(2026, 8, 7).getTime() - springForward.getTime()).toBe(23 * HOUR);
  });

  it('places a drop that ends in the repeated hour where it was dropped', () => {
    // 22:30 for two hours ends at the second 23:30, half an hour before the next midnight.
    expect(drop(fallBack, 22 * 60 + 30)).toEqual([
      '2026-04-04 22:30 GMT-3',
      '2026-04-04 23:30 GMT-4',
    ]);
    expect(drop(fallBack, 23 * 60)).toEqual(['2026-04-04 23:00 GMT-3', '2026-04-05 00:00 GMT-4']);
  });

  it('holds a drop that would end after the next midnight on the long day at the last start that fits', () => {
    expect(drop(fallBack, 23 * 60 + 30)).toEqual([
      '2026-04-04 23:00 GMT-3',
      '2026-04-05 00:00 GMT-4',
    ]);
  });

  it('holds a late drop on the short day at the last start that fits', () => {
    // 22:30 for two hours ends at 00:30, so 22:00 is the last start.
    expect(drop(springForward, 22 * 60 + 30)).toEqual([
      '2026-09-06 22:00 GMT-3',
      '2026-09-07 00:00 GMT-3',
    ]);
    expect(drop(springForward, 21 * 60 + 45)).toEqual([
      '2026-09-06 21:45 GMT-3',
      '2026-09-06 23:45 GMT-3',
    ]);
  });
});
