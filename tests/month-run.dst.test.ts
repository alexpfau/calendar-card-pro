/**
 * The weeks and months of a small month that runs on (`rendering/month-run.ts`), counted in calendar
 * days: across a change of the clocks, a leap day and another first weekday, each week drawn begins on
 * the first weekday and each day at its own midnight.
 */
import { describe, expect, it, vi } from 'vitest';

import type { PageLoad } from '../src/rendering/month-controller';
import { MonthRun, type MonthRunHost } from '../src/rendering/month-run';
import * as Dates from '../src/utils/dates';

let firstWeekday = 1;
const host: MonthRunHost = {
  cardFirstWeekday: () => firstWeekday,
  effectiveLanguage: () => 'en',
  focusedInCard: () => null,
  hass: () => undefined,
  // Nothing is loaded: a page is only named here.
  isInitialLoad: () => true,
  pageLoad: () => ({}) as PageLoad,
  renderRoot: () => document.createElement('div'),
  requestUpdate: vi.fn(),
  shownOf: (events) => events,
};

const PAGE = { start: new Date(2027, 0, 1), days: [], emptyDays: 'known' } as const;

it('runs where the clocks change', () => {
  const offset = (month: number) => new Date(2027, month, 15).getTimezoneOffset();
  expect(offset(0)).not.toBe(offset(6));
});

describe.each([
  ['on Mondays', 1],
  ['on Sundays', 0],
  ['on Saturdays', 6],
])('weeks that begin %s', (_name, weekday) => {
  it('hold seven days each, one after another, through two years', () => {
    firstWeekday = weekday;
    const run = new MonthRun(host);
    let was = new Date(2027, 0, 1);
    run.putMonth(was);
    for (let day = was; day < new Date(2029, 0, 1); day = Dates.addDays(day, 1)) {
      run.readOn(day, was, false);
      was = day;
      const { weeks, months, named, start, count } = run.runView(day, PAGE, false, false);
      const days = weeks.flat().map((each) => each.date);
      const wrong = days.filter(
        (date, index) =>
          date.getTime() !== Dates.startOfDay(date).getTime() ||
          date.getDay() !== (weekday + index) % 7 ||
          (index > 0 && date.getTime() !== Dates.addDays(days[index - 1], 1).getTime()),
      );
      expect(wrong).toEqual([]);
      // The day read is in view, in the middle once it has been read for two weeks.
      const top = run.runTop!;
      const row = Math.floor(Dates.getCalendarDayDiff(top, day) / 7);
      expect(row >= 0 && row < 6, `${day.toDateString()} in row ${row}`).toBe(true);
      if (day > new Date(2027, 0, 28)) expect([2, 3]).toContain(row);
      const listed = months.flatMap((month) => month.days.map((each) => each.date));
      expect(listed[0]).toEqual(new Date(day.getFullYear(), day.getMonth() - 1, 1));
      expect(Dates.addDays(listed[listed.length - 1], 1)).toEqual(
        new Date(day.getFullYear(), day.getMonth() + 2, 1),
      );
      expect(new Set(listed.map(Dates.getLocalDateKey)).size).toBe(listed.length);
      expect(named).toEqual(new Date(day.getFullYear(), day.getMonth(), 1));
      expect([days[0] >= start, listed[0] >= start]).toEqual([true, true]);
      expect(Dates.getCalendarDayDiff(start, days[days.length - 1])).toBeLessThan(count);
      expect(Dates.getCalendarDayDiff(start, listed[listed.length - 1])).toBeLessThan(count);
    }
  });
});

it('keeps the first day in view as another weekday begins the week', () => {
  firstWeekday = 1;
  const run = new MonthRun(host);
  run.putMonth(new Date(2027, 2, 15));
  run.runView(new Date(2027, 2, 15), PAGE, false, false);
  expect(run.runTop).toEqual(new Date(2027, 2, 1));
  firstWeekday = 0;
  run.runView(new Date(2027, 2, 15), PAGE, false, false);
  expect(run.runTop).toEqual(new Date(2027, 1, 28));
});
