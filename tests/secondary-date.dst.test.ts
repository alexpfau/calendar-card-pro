/**
 * `secondary_calendar` names the civil day the card draws, whatever the zone and whatever moment
 * of that day the card hands it: each date is converted as its local calendar day at noon UTC
 * (`utcCalendarDay`), never as the raw timestamp, which names the day before or after wherever
 * local midnight is not UTC midnight.
 *
 * The oracle is a table of day numbers, which are facts of the calendars rather than of `Intl`'s
 * spelling, around every transition the DST projects run under: Berlin and the Azores (Mar 29,
 * Oct 25; the Azores' spring day has no 00:00, so its first moment is 01:00), New York (Mar 8,
 * Nov 1) and Sydney (Apr 5, Oct 4). Each day is asked at its first moment, at noon and at 23:30.
 */
import { describe, expect, it } from 'vitest';

import { secondaryDate, secondaryDayNumber } from '../src/utils/secondary-date';

/** Day of the Hebrew and the Umm al-Qura month, per Gregorian day of 2026. */
const DAYS: ReadonlyArray<[string, number, number]> = [
  ['2026-03-07', 18, 18],
  ['2026-03-08', 19, 19],
  ['2026-03-09', 20, 20],
  ['2026-03-28', 10, 9],
  ['2026-03-29', 11, 10],
  ['2026-03-30', 12, 11],
  ['2026-04-04', 17, 16],
  ['2026-04-05', 18, 17],
  ['2026-04-06', 19, 18],
  ['2026-10-03', 22, 22],
  ['2026-10-04', 23, 23],
  ['2026-10-05', 24, 24],
  ['2026-10-24', 13, 13],
  ['2026-10-25', 14, 14],
  ['2026-10-26', 15, 15],
  ['2026-10-31', 20, 20],
  ['2026-11-01', 21, 21],
  ['2026-11-02', 22, 22],
];

/** The day's first moment, its noon and 23:30, in the zone the project runs under. */
function moments(day: string): Date[] {
  const [year, month, date] = day.split('-').map(Number);
  return [
    new Date(year, month - 1, date),
    new Date(year, month - 1, date, 12),
    new Date(year, month - 1, date, 23, 30),
  ];
}

describe('a second calendar names the civil day in any zone', () => {
  it('runs under a zone that observes DST', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 1).getTimezoneOffset(),
    );
  });

  it.each(DAYS)('%s is the same Hebrew and Hijri day at every moment of it', (day, he, hi) => {
    for (const moment of moments(day)) {
      expect(moment.getDate()).toBe(Number(day.slice(8)));
      expect(secondaryDayNumber(moment, 'hebrew')).toBe(he);
      expect(secondaryDayNumber(moment, 'islamic-umalqura')).toBe(hi);
    }
  });

  it('writes the full date from the civil day, the year included', () => {
    for (const moment of moments('2026-03-29')) {
      expect(secondaryDate(moment, 'hebrew', 'en', 'full')?.text).toMatch(/^11 \D+ 5786$/);
    }
  });
});
