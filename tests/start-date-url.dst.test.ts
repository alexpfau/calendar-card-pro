/**
 * `start_date: url` on the days a clock changes, in every zone the DST projects run under.
 *
 * The URL's day is read at local noon and its operators applied from that day's start, which on a
 * spring day in the Azores is 01:00, the clock skipping midnight. Each case asks for the day of a
 * change, the day before and the day after, and checks the window the card loads starts on
 * exactly that day and runs to the next one, however many hours that is.
 *
 * The oracle is calendar arithmetic in UTC, which has no clock changes, never the local `Date`
 * fields the code under test is built from.
 */

import { describe, expect, it } from 'vitest';

import { getLocalDateKey } from '../src/utils/dates';
import * as StartDate from '../src/utils/start-date';

/** The calendar day `days` from `key`, counted in UTC, where every day is 24 hours. */
function dayFrom(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Every day of 2026 whose local length is not 24 hours: the days the clock changes. */
function clockChangeDays(): string[] {
  const days: string[] = [];
  for (let day = 0; day < 365; day += 1) {
    const start = new Date(2026, 0, 1 + day);
    const next = new Date(2026, 0, 2 + day);
    if (next.getTime() - start.getTime() !== 86_400_000) days.push(getLocalDateKey(start));
  }
  return days;
}

describe('start_date: url on a clock change', () => {
  it('runs under a zone that observes DST', () => {
    const janOffset = new Date(2026, 0, 1).getTimezoneOffset();
    const julOffset = new Date(2026, 6, 1).getTimezoneOffset();
    expect(janOffset).not.toBe(julOffset);
    expect(clockChangeDays()).toHaveLength(2);
  });

  it.each(clockChangeDays().flatMap((change) => [-1, 0, 1].map((at) => dayFrom(change, at))))(
    'starts on %s, and loads that day whole',
    (key) => {
      const { startDate } = StartDate.resolveUrlStartDate('url', `?date=${key}`);
      expect(startDate).toBe(key);

      const window = StartDate.getTimeWindow(1, startDate, 1);
      // Each end is exactly its day's first moment, 00:00 or 01:00 where the clock skips midnight:
      // on that day, with the millisecond before it on the day before.
      const firstMomentOf = (moment: Date, day: string) => {
        expect(getLocalDateKey(moment)).toBe(day);
        expect(getLocalDateKey(new Date(moment.getTime() - 1))).toBe(dayFrom(day, -1));
      };
      firstMomentOf(window.start, key);
      firstMomentOf(window.end, dayFrom(key, 1));
    },
  );

  it.each(clockChangeDays())('counts days and weeks across %s', (change) => {
    const at = (value: string, from: string) =>
      StartDate.resolveUrlStartDate(value, `?date=${from}`).startDate;

    expect(at('url+1', change)).toBe(dayFrom(change, 1));
    expect(at('url-1', change)).toBe(dayFrom(change, -1));
    expect(at('url+1', dayFrom(change, -1))).toBe(change);
    expect(at('url-1', dayFrom(change, 1))).toBe(change);
    expect(at('url+1w', dayFrom(change, -3))).toBe(dayFrom(change, 4));
    expect(at('url-1w', dayFrom(change, 3))).toBe(dayFrom(change, -4));
  });
});
