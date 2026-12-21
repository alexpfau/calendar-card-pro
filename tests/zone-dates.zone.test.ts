/**
 * The card's day helpers (`utils/dates.ts`) in a time zone other than the browser's read days as a
 * browser in that zone does (backlog item 900). Every pair of browser zone (the project's) and
 * server zone (`SERVER_ZONES`); see `helpers/zone-pairs.ts` for how each pair is run.
 */
import { describe, expect, it } from 'vitest';

import { ANCHORS, SERVER_ZONES, differential, halfHoursAround } from './helpers/zone-pairs';

const HOUR = 3_600_000;

describe.each(SERVER_ZONES)('server zone %s', (server) => {
  it('reads every day helper as a browser in that zone does', async () => {
    const { expected, actual } = await differential(server, async ({ Zone }) => {
      const Dates = await import('../src/utils/dates');
      const { utcCalendarDay } = await import('../src/translations/intl-locales');
      const iso = (d: Date) => (Number.isNaN(d.getTime()) ? 'NaN' : d.toISOString());
      return ANCHORS.flatMap((anchor) =>
        halfHoursAround(anchor).map((at) => {
          const d = new Date(at);
          const later = (hours: number) => new Date(at + hours * HOUR);
          const full = Dates.fullDaySpan(
            { dateTime: d.toISOString() },
            { dateTime: later(30).toISOString() },
          );
          const allDay = Dates.fullDaySpan(
            { date: Dates.getLocalDateKey(d) },
            { date: Dates.getLocalDateKey(Dates.addDays(d, 3)) },
          );
          return [
            iso(d),
            iso(Dates.startOfDay(d)),
            iso(Dates.addDays(d, 1)),
            iso(Dates.addDays(d, -1)),
            iso(Dates.addDaysKeepingTime(d, 1)),
            iso(Dates.addDaysKeepingTime(d, -1)),
            Dates.getLocalDateKey(d),
            Dates.getCalendarDayDiff(d, later(40)),
            Dates.wallClock(d),
            [23, 24, 25].map((h) => Dates.reachesFullDay(d, later(h))).join(),
            full ? `${iso(full.first)}/${full.days}` : 'null',
            allDay ? `${iso(allDay.first)}/${allDay.days}` : 'null',
            iso(Dates.parseAllDayDate(Dates.getLocalDateKey(d))),
            iso(utcCalendarDay(d)),
            Zone.offset(d),
          ].join(' ');
        }),
      );
    });
    expect(actual).toEqual(expected);
  });
});
