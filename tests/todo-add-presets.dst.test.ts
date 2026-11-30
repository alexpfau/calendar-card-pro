import { describe, expect, it } from 'vitest';

import { presets } from '../src/todos/add-row';
import { dateValue } from '../src/todos/popover';

/**
 * The days the add row's date chips name (backlog item 502) across a clock change: Tomorrow, This
 * Weekend and Next Week are counted on the calendar, never as a run of 24-hour days, so a day of
 * 23 or 25 hours between today and them moves none. Counting in milliseconds from local midnight
 * lands a 25-hour day's next day at 23:00 the same day, which names today as Tomorrow.
 *
 * Every zone project runs this file; no zone is the only one able to see the failure, since each
 * has a day of 25 hours in 2026. The expected dates are the calendar's, worked out in UTC from
 * the day's own fields, which the code under test does not read.
 */

/** The local days of a year that are not 24 hours long. */
function changeDays(year: number): Date[] {
  const found: Date[] = [];
  for (let day = new Date(year, 0, 1); day.getFullYear() === year;) {
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    if (next.getTime() - day.getTime() !== 86_400_000) found.push(day);
    day = next;
  }
  return found;
}

/** The civil date some days after a local day, as `YYYY-MM-DD`, worked out in UTC. */
function civil(day: Date, offset: number): string {
  return new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate() + offset))
    .toISOString()
    .slice(0, 10);
}

describe('the date chips across a clock change', () => {
  it('runs under a zone that changes its clocks', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
  });

  it('names the calendar’s days from the first moment of each day with a clock change', () => {
    const days = changeDays(2026);
    expect(days).toHaveLength(2);
    for (const day of days) {
      // The day's first moment, which has no 00:00 where the change is at midnight.
      const now = new Date(day.getFullYear(), day.getMonth(), day.getDate());
      const weekday = now.getDay();
      // Weeks that start tomorrow, and a weekend that starts tomorrow.
      const chips = presets(now, (weekday + 1) % 7, [(weekday + 1) % 7]);
      expect(
        [chips.today, chips.tomorrow, chips.weekend, chips.nextWeek].map(dateValue),
        dateValue(now),
      ).toEqual([civil(now, 0), civil(now, 1), civil(now, 1), civil(now, 1)]);
      // The day before, so the change lies between today and each chip's day.
      const before = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 23, 30);
      const later = presets(before, (before.getDay() + 3) % 7, [(before.getDay() + 2) % 7]);
      expect(
        [later.tomorrow, later.weekend, later.nextWeek].map(dateValue),
        dateValue(before),
      ).toEqual([civil(before, 1), civil(before, 2), civil(before, 3)]);
    }
  });
});
