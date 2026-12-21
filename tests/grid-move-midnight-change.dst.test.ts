import { describe, expect, it, vi } from 'vitest';

import type * as GridMoveModule from '../src/interaction/grid-move';

/**
 * An event a drag moves in a grid, late on the days the clocks change where they change at
 * midnight (backlog item 903). Runs under the Santiago project alone: there the clocks go back
 * from midnight to 23:00, so the fall-back day's repeated hour is its last, and a late event can
 * end in the second 23:xx. The four general zones repeat an hour early in the day, where a late
 * drop meets a nominal day's end and cannot tell the two apart.
 *
 * Each case runs twice: in the browser's own zone, Santiago, through the native `Date` methods,
 * and in a UTC browser whose card reads Santiago through the zone layer (backlog item 900). The
 * oracle is `Intl.DateTimeFormat` in Santiago, not the `Date` getters the code is built from.
 */

const SANTIAGO = 'America/Santiago';
const HOUR = 3_600_000;

/** The wall-clock date, hour and minute of an instant, with its offset, in Santiago. */
function wallClock(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: SANTIAGO,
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

/** 10:00 in Santiago on the long day the clocks go back, and on the short day they go forward. */
const FALL_BACK = Date.parse('2026-04-04T10:00:00-03:00');
const SPRING_FORWARD = Date.parse('2026-09-06T10:00:00-03:00');

/** Where each drop lands, for a two-hour event at 10:00 grabbed at its start. */
function drops(Move: typeof GridMoveModule): Record<string, string[] | undefined> {
  const drop = (start: number, minute: number) => {
    const times = { allDay: false, start: new Date(start), end: new Date(start + 2 * HOUR) };
    const moved = Move.movedTimes(
      times,
      { timestamp: start, minute: 600 },
      { timestamp: start, minute },
    );
    return moved && [wallClock(moved.start), wallClock(moved.end)];
  };
  return {
    'long 22:30': drop(FALL_BACK, 22 * 60 + 30),
    'long 23:00': drop(FALL_BACK, 23 * 60),
    'long 23:30': drop(FALL_BACK, 23 * 60 + 30),
    'short 21:45': drop(SPRING_FORWARD, 21 * 60 + 45),
    'short 22:30': drop(SPRING_FORWARD, 22 * 60 + 30),
  };
}

const EXPECTED = {
  // 22:30 for two hours ends at the second 23:30, half an hour before the next midnight.
  'long 22:30': ['2026-04-04 22:30 GMT-3', '2026-04-04 23:30 GMT-4'],
  'long 23:00': ['2026-04-04 23:00 GMT-3', '2026-04-05 00:00 GMT-4'],
  // 23:30 would end at 00:30, so 23:00 is the last start.
  'long 23:30': ['2026-04-04 23:00 GMT-3', '2026-04-05 00:00 GMT-4'],
  'short 21:45': ['2026-09-06 21:45 GMT-3', '2026-09-06 23:45 GMT-3'],
  // On the short day 22:30 would end at 00:30 too, so 22:00 is the last start.
  'short 22:30': ['2026-09-06 22:00 GMT-3', '2026-09-07 00:00 GMT-3'],
};

describe('a late drop on the days the clocks change at midnight, in America/Santiago', () => {
  it('runs where the clocks change at midnight', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(SANTIAGO);
    expect(new Date(2026, 3, 5).getTime() - new Date(2026, 3, 4).getTime()).toBe(25 * HOUR);
    expect(new Date(2026, 8, 7).getTime() - new Date(2026, 8, 6).getTime()).toBe(23 * HOUR);
  });

  it('places each drop where it fits, in a browser in Santiago', async () => {
    vi.resetModules();
    const Zone = await import('../src/utils/zone');
    expect(Zone.key()).toBe('');
    expect(drops(await import('../src/interaction/grid-move'))).toEqual(EXPECTED);
  });

  it('places each drop where it fits, on a card reading Santiago from a UTC browser', async () => {
    const before = process.env.TZ;
    process.env.TZ = 'UTC';
    try {
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('UTC');
      vi.resetModules();
      const Zone = await import('../src/utils/zone');
      const { createZoneEngine } = await import('../src/zone/engine');
      Zone.use(createZoneEngine(SANTIAGO)!);
      try {
        expect(Zone.key()).toBe(SANTIAGO);
        expect(drops(await import('../src/interaction/grid-move'))).toEqual(EXPECTED);
      } finally {
        Zone.use(undefined);
      }
    } finally {
      process.env.TZ = before;
    }
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(SANTIAGO);
  });
});
