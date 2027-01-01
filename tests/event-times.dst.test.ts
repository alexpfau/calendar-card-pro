import { describe, expect, it } from 'vitest';

import {
  endAt,
  moveStart,
  restoreTimes,
  setAllDay,
  timeValue,
  timesFromEntry,
  withDate,
  withTime,
  writeTimes,
} from '../src/interaction/event-times';
import { getLocalDateKey } from '../src/utils/dates';

/**
 * The event span under real zones, where a day can be 23 or 25 hours long and local midnight
 * is not UTC midnight. Runs under Europe/Berlin, Australia/Sydney, America/New_York and
 * Atlantic/Azores. Each year's clock changes are found from the zone itself rather than listed,
 * so the tests mean the same thing in every one of the four.
 */

/** The local dates of this zone's two clock changes in 2026, found by stepping through the year. */
function clockChanges(): Date[] {
  const changes: Date[] = [];
  // Each day built from its date rather than stepped from the last one. Where the clocks
  // change at midnight (the Azores) the spring day opens at 01:00, and a stepped date would
  // keep that hour, measuring 00:00 to 01:00 next day as 24 hours and missing the change.
  for (let date = 1; new Date(2026, 0, date).getFullYear() === 2026; date++) {
    const day = new Date(2026, 0, date);
    const next = new Date(2026, 0, date + 1);
    if (next.getTime() - day.getTime() !== 86400000) changes.push(day);
  }
  return changes;
}

describe('the zone this file runs under', () => {
  it('changes its clocks, or these tests prove nothing', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
    expect(clockChanges()).toHaveLength(2);
  });
});

describe('all-day spans across a clock change', () => {
  it.each(clockChanges().map((day) => [getLocalDateKey(day)]))(
    'reads and writes the days around %s as the same calendar days',
    (date) => {
      const start = new Date(`${date}T00:00:00`);
      start.setDate(start.getDate() - 1);
      const after = new Date(start);
      after.setDate(after.getDate() + 3);
      const stored = { dtstart: getLocalDateKey(start), dtend: getLocalDateKey(after) };

      const times = timesFromEntry(stored.dtstart, stored.dtend)!;
      expect(times.start.getHours()).toBe(0);
      expect(times.end.getHours()).toBe(0);
      expect(writeTimes(times)).toEqual(stored);

      const moved = moveStart(times, new Date(after));
      expect(writeTimes(moved).dtend).toBe(
        getLocalDateKey(new Date(after.getFullYear(), after.getMonth(), after.getDate() + 3)),
      );
    },
  );
});

describe('an end in the hour that comes twice', () => {
  /** The first reading of the first quarter hour the zone reads twice in 2026, and how long after it comes again. */
  const repeated = () => {
    for (const day of clockChanges()) {
      for (let at = day.getTime() - 7200000; at < day.getTime() + 28800000; at += 900000) {
        const again = new Date(at + 3600000);
        if (timeValue(new Date(at)) === timeValue(again)) return [new Date(at), again] as const;
      }
    }
    throw new Error('no hour comes twice');
  };
  const later = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60000);

  it('is the second one where the first is before the start', () => {
    const [first, second] = repeated();
    const span = { allDay: false, start: later(first, 30), end: later(second, 45) };
    expect(endAt(span, timeValue(later(second, 15)))).toEqual(later(second, 15));
    // The start's own time: an hour later, rather than no time at all.
    expect(endAt(span, timeValue(span.start))).toEqual(later(second, 30));
  });

  it('is the first one where that is after the start, and the next day where neither is', () => {
    const [first, second] = repeated();
    const before = { allDay: false, start: later(first, 15), end: later(second, 45) };
    expect(endAt(before, timeValue(later(first, 30)))).toEqual(later(first, 30));
    const after = { allDay: false, start: later(second, 30), end: later(second, 45) };
    const end = endAt(after, timeValue(later(second, 15)))!;
    expect([timeValue(end), end > after.start]).toEqual([timeValue(later(second, 15)), true]);
    expect(getLocalDateKey(end) > getLocalDateKey(after.start)).toBe(true);
  });
});

describe('timed spans across a clock change', () => {
  it.each(clockChanges().map((day) => [getLocalDateKey(day)]))(
    'keeps a two-day event’s wall-clock end when its start date moves across %s',
    (date) => {
      const [year, month, day] = date.split('-').map(Number);
      const start = new Date(year, month - 1, day + 6, 10);
      const end = new Date(year, month - 1, day + 8, 10);
      const previousDay = new Date(year, month - 1, day - 1);
      const movedStart = withDate(start, getLocalDateKey(previousDay))!;
      const moved = moveStart({ allDay: false, start, end }, movedStart, 'date');
      expect(moved.end).toEqual(new Date(year, month - 1, day + 1, 10));
    },
  );

  it.runIf(Intl.DateTimeFormat().resolvedOptions().timeZone === 'Europe/Berlin')(
    'keeps a positive span when the repeated hour put the end earlier on the clock',
    () => {
      const start = new Date('2026-10-25T02:45:00+02:00');
      const end = new Date('2026-10-25T02:15:00+01:00');
      const moved = moveStart(
        { allDay: false, start, end },
        withDate(start, '2026-10-26')!,
        'date',
      );
      expect(moved.end).toEqual(new Date('2026-10-26T03:15:00+01:00'));
    },
  );

  it.runIf(Intl.DateTimeFormat().resolvedOptions().timeZone === 'Europe/Berlin')(
    'keeps a zero-duration event at the second occurrence of a repeated time',
    () => {
      const original = new Date('2026-10-24T02:30:00+02:00');
      const start = new Date('2026-10-25T02:30:00+01:00');
      const moved = moveStart({ allDay: false, start: original, end: original }, start, 'date');
      expect(moved.end).toEqual(start);
    },
  );

  it.each(clockChanges().map((day) => [getLocalDateKey(day)]))(
    'writes %s at the instants shown, in UTC',
    (date) => {
      const [year, month, day] = date.split('-').map(Number);
      const start = new Date(year, month - 1, day, 9, 0);
      const end = new Date(year, month - 1, day + 1, 9, 0);
      const written = writeTimes({ allDay: false, start, end });
      expect(new Date(written.dtstart).getTime()).toBe(start.getTime());
      expect(new Date(written.dtend).getTime()).toBe(end.getTime());
      expect(written.dtstart.endsWith('Z')).toBe(true);
    },
  );

  it.each(clockChanges().map((day) => [getLocalDateKey(day)]))(
    'sets a time on %s by the wall clock, the skipped hour landing on one that exists',
    (date) => {
      const [year, month, day] = date.split('-').map(Number);
      const morning = new Date(year, month - 1, day + 1, 6, 0);
      // The day after the change: an ordinary day, where 09:30 is 09:30.
      expect(timeValue(withTime(morning, '09:30')!)).toBe('09:30');
      // Every wall-clock hour of the change day itself either exists or moves forward.
      const changeDay = new Date(year, month - 1, day);
      for (let hour = 0; hour < 24; hour++) {
        const set = withTime(changeDay, `${String(hour).padStart(2, '0')}:30`)!;
        expect(set.getHours() === hour || set.getHours() === hour + 1).toBe(true);
      }
    },
  );
});

describe('times given back after all day, across a clock change', () => {
  it.each([
    ['before the repeated hour', -105],
    ['in the second instance of the repeated hour', 15],
  ])(
    'keeps the later end time for an event starting %s when the dates were not moved',
    (_, startMinutes) => {
      const fall = clockChanges().find(
        (date) =>
          new Date(2026, date.getMonth(), date.getDate() + 1).getTime() - date.getTime() >
          86_400_000,
      )!;
      let end = new Date(fall);
      while (end.getTimezoneOffset() === fall.getTimezoneOffset()) {
        end = new Date(end.getTime() + 60_000);
      }
      const start = new Date(end.getTime() + startMinutes * 60_000);
      end = new Date(end.getTime() + 45 * 60_000);
      const before = { allDay: false, start, end };
      expect(restoreTimes(setAllDay(before, true, 0), before)).toEqual(before);
    },
  );

  it.runIf(Intl.DateTimeFormat().resolvedOptions().timeZone === 'Atlantic/Azores')(
    'does not count a day with no midnight when a timed event ends at its first instant',
    () => {
      const before = {
        allDay: false,
        start: new Date('2026-03-28T23:00:00Z'),
        end: new Date('2026-03-29T01:00:00Z'),
      };
      expect(writeTimes(setAllDay(before, true, 0))).toEqual({
        dtstart: '2026-03-28',
        dtend: '2026-03-29',
      });
    },
  );

  it.each(clockChanges().map((day) => [getLocalDateKey(day)]))(
    'keeps the wall-clock times of a span moved across %s',
    (date) => {
      const day = new Date(`${date}T00:00:00`);
      const before = {
        allDay: false,
        start: new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 9, 15),
        end: new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 10, 45),
      };
      const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      const moved = { ...setAllDay(before, true, 0), start: next, end: next };

      const restored = restoreTimes(moved, before);
      expect(getLocalDateKey(restored.start)).toBe(getLocalDateKey(next));
      expect([timeValue(restored.start), timeValue(restored.end)]).toEqual(['09:15', '10:45']);
    },
  );
});
