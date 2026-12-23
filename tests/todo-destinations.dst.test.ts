/**
 * The To-dos view's destinations under real zones (spec §7.4): Today's runs of overdue and due
 * today, Scheduled's groups and their headings, the order rows take within a day, and the words a
 * row says its due in.
 *
 * Named `.dst.test.ts`, so it runs under Berlin, Sydney, New York and the Azores, never UTC. Each
 * case starts from a day that is one zone's clock change, the Azores' spring day without a 00:00
 * among them, so a count of days in 24-hour spans, or a day read in UTC, moves a group or a run.
 * The oracles are zone-free: a civil date is stepped with `Date.UTC`, and a weekday is read from
 * it by `Intl` in UTC, never from the `Date` getters the code under test is built from. Where a
 * moment matters, `Intl.DateTimeFormat` in the process's zone finds it. No zone is the only one
 * able to fail a case here: counting days in 24-hour spans between local midnights fails 5 to 9
 * cases in each zone, and reading today in UTC 18 to 30. The same span count from local noon,
 * where `dueDay` anchors a date, is equivalent and passes, since no clock change moves noon a day.
 */

import { beforeAll, describe, expect, it } from 'vitest';

import { useCardTime } from '../src/todos/card-time';
import { type Due, dueState, parseDue } from '../src/todos/due';
import { useIntlLocales } from '../src/todos/intl-locales';
import {
  type ListModel,
  type Model,
  NONE_KEPT,
  type RowModel,
  byDue,
  todayRows,
} from '../src/todos/model';
import type { TodoItem } from '../src/todos/store';
import {
  type Clock,
  completedDay,
  completedSection,
  dayHeading,
  dueText,
  headingDate,
  scheduledSection,
  sectionHeading,
} from '../src/todos/text';
import { intlLocales } from '../src/translations/intl-locales';
import { formatTime, isolateClockReadings } from '../src/utils/format';
import { dayTime } from '../src/utils/paging';

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The local date and time of an instant, as `YYYY-MM-DD` and `HH:MM`, by `Intl`. */
function local(at: number): { date: string; time: string } {
  const part = Object.fromEntries(FORMAT.formatToParts(at).map(({ type, value }) => [type, value]));
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
}

/** A civil date some days from another, without any zone. */
function plusDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The first instant whose local date is `date`, found by scanning minutes. */
function firstMoment(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  let at = Date.UTC(y, m - 1, d) - 16 * 3_600_000;
  while (local(at).date !== date) at += 60_000;
  return at;
}

/** The last minute of a local date. */
const lastMinute = (date: string) => firstMoment(plusDays(date, 1)) - 60_000;

/** A civil date's names, read in UTC so no zone can move them. */
function names(date: string): {
  weekday: string;
  abbreviated: string;
  short: string;
  monthDay: string;
  long: string;
} {
  const [y, m, d] = date.split('-').map(Number);
  const at = Date.UTC(y, m - 1, d, 12);
  const read = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en', { timeZone: 'UTC', ...options }).format(at);
  return {
    weekday: read({ weekday: 'long' }),
    abbreviated: read({ weekday: 'short' }),
    // English writes the weekday first, "Mon 23" (spec §6.5), where `Intl`'s own weekday-and-day
    // form puts the day first.
    short: `${read({ weekday: 'short' })} ${d}`,
    // A day of another month says its month instead of its weekday, "Oct 31" (backlog item 602).
    monthDay: read({ month: 'short', day: 'numeric' }),
    long: read({ weekday: 'long', month: 'long', day: 'numeric' }),
  };
}

/** Each zone's clock changes in 2026, the Azores' spring day among them, and two plain days. */
const DAYS = [
  '2026-01-15',
  '2026-03-08',
  '2026-03-28',
  '2026-03-29',
  '2026-04-05',
  '2026-07-15',
  '2026-10-04',
  '2026-10-25',
  '2026-11-01',
  '2026-12-31',
];

/** A row for a due, open unless said otherwise. */
function row(due: Due, index: number, now: number, done = false): RowModel {
  const item: TodoItem = {
    listId: 'todo.chores',
    uid: `u${index}`,
    identity: true,
    providerIndex: index,
    summary: `Item ${index}`,
    description: null,
    state: done ? 'completed' : 'open',
    noStatus: false,
    due,
    seq: 1,
  };
  return {
    key: `uid\ntodo.chores\nu${index}`,
    listId: 'todo.chores',
    item,
    done,
    due: dueState(due, !done, now),
    checkable: true,
  };
}

/** A model of one available list holding the rows. */
function model(rows: RowModel[], now: number): Model {
  const list = {
    id: 'todo.chores',
    available: true,
    rows,
  } as unknown as ListModel;
  return { lists: [list], now };
}

beforeAll(() => {
  useIntlLocales(intlLocales);
  useCardTime(formatTime, isolateClockReadings, dayTime);
});

describe(`the To-dos destinations under ${ZONE}`, () => {
  it('runs in a zone with daylight saving, or proves nothing', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 1).getTimezoneOffset(),
    );
  });

  describe.each(DAYS)('on %s', (date) => {
    const moments = [
      ['its first moment', firstMoment(date)],
      ['its last minute', lastMinute(date)],
    ] as const;

    /** The section a civil date `days` away falls in, from today's date alone (backlog item 720). */
    const section = (days: number) => {
      const day = plusDays(date, days);
      const away = Math.abs(days);
      if (away <= 6) return `day:${day}`;
      if (day.slice(0, 7) === date.slice(0, 7)) return `rest:${day.slice(0, 7)}`;
      const years = Math.abs(Number(day.slice(0, 4)) - Number(date.slice(0, 4)));
      return years <= 1 ? `month:${day.slice(0, 7)}` : `year:${day.slice(0, 4)}`;
    };

    it.each(moments)(
      'sections Scheduled by day through six days, then by month and year, at %s',
      (_, now) => {
        const group = (days: number, time = '') =>
          scheduledSection(parseDue(`${plusDays(date, days)}${time}`), now);
        for (const days of [0, 1, 6, 7, 13, 14, 40, 400, 800])
          expect(group(days)).toBe(section(days));
        expect(group(6, 'T23:30')).toBe(section(6));
        expect(group(7, 'T00:30')).toBe(section(7));
        // An earlier day's sit under Overdue, wherever their own day was (backlog item 559); one
        // timed earlier today stays in today's section.
        expect(group(-3)).toBe('overdue');
        expect(group(-1, 'T23:30')).toBe('overdue');
        expect(group(0, 'T00:00')).toBe(`day:${date}`);
      },
    );

    /**
     * Completed's section a civil date `days` back falls in, from today's date alone, as Reminders
     * sections it: today's own, Previous 7 Days, Previous 30 Days, then months and years.
     */
    const back = (days: number) => {
      if (days <= 0) return `day:${date}`;
      if (days <= 7) return 'previous7';
      if (days <= 30) return 'previous30';
      const day = plusDays(date, -days);
      const years = Number(date.slice(0, 4)) - Number(day.slice(0, 4));
      return years <= 1 ? `month:${day.slice(0, 7)}` : `year:${day.slice(0, 4)}`;
    };

    it.each(moments)(
      'sections Completed today, then by 7 and 30 days back, then by month and year, at %s',
      (_, now) => {
        // A completion at local noon of a day some days back, and at that day's first moment and
        // last minute: across each zone's clock change, a count in 24-hour spans moves a day over
        // the 7/8 or the 30/31 line.
        const noon = (days: number) => firstMoment(plusDays(date, -days)) + 12 * 3_600_000;
        for (const days of [0, 1, 7, 8, 30, 31, 40, 400, 800]) {
          expect(completedSection(noon(days), now)).toBe(back(days));
          expect(completedSection(firstMoment(plusDays(date, -days)), now)).toBe(back(days));
          expect(completedSection(lastMinute(plusDays(date, -days)), now)).toBe(back(days));
          expect(completedDay(noon(days), now)).toBe(`day:${plusDays(date, -days)}`);
        }
        // A time ahead of the device's clock counts as today.
        expect(completedSection(now + 86_400_000, now)).toBe(`day:${date}`);
        expect(completedDay(now + 86_400_000, now)).toBe(`day:${date}`);
      },
    );

    it.each(moments)('heads the sections by their distance from today, at %s', (_, now) => {
      const clock: Clock = {
        language: 'en',
        hour24: true,
        twoDigitHours: true,
        now,
        separator: ', ',
      };
      const heading = (days: number) => sectionHeading(`day:${plusDays(date, days)}`, clock);
      expect(heading(0)).toBe('Today');
      expect(heading(1)).toBe('Tomorrow');
      expect(heading(-1)).toBe('Yesterday');
      for (const days of [2, 6, -2, -6]) {
        expect(heading(days)).toBe(names(plusDays(date, days)).weekday);
      }
      for (const days of [0, 3, 9]) {
        const day = plusDays(date, days);
        expect(headingDate(`day:${day}`, 'en')).toBe(names(day).monthDay);
        expect(dayHeading(`day:${day}`, 'en')).toBe(
          `${names(day).abbreviated}, ${names(day).monthDay}`,
        );
      }
      const year = Number(date.slice(0, 4));
      expect(sectionHeading(`month:${year}-12`, clock)).toBe('December');
      expect(sectionHeading(`month:${year + 1}-01`, clock)).toBe(`January ${year + 1}`);
      expect(sectionHeading(`year:${year + 2}`, clock)).toBe(String(year + 2));
    });

    it.each(moments)('splits Today into overdue and due today, at %s', (_, now) => {
      const rows = [
        row(parseDue(plusDays(date, -1)), 0, now),
        row(parseDue(date), 1, now),
        row(parseDue(plusDays(date, 1)), 2, now),
        row(parseDue(`${plusDays(date, 1)}T00:30`), 3, now),
        row(parseDue(plusDays(date, -2)), 4, now),
        row(parseDue(date), 5, now, true),
      ];
      const { overdue, today } = todayRows(model(rows, now), NONE_KEPT);
      expect(overdue.map((each) => each.item.providerIndex)).toEqual([4, 0]);
      expect(today.map((each) => each.item.providerIndex)).toEqual([1]);
    });
  });

  it.each(DAYS)('orders a day’s rows date-only first, then by instant, on %s', (date) => {
    const now = firstMoment(date);
    const at = (time: string) => parseDue(`${date}T${time}`);
    const rows = [
      row(at('23:30'), 0, now),
      row(parseDue(plusDays(date, 1)), 1, now),
      row(at('12:00'), 2, now),
      row(parseDue(date), 3, now),
      row(parseDue(plusDays(date, -1)), 4, now),
      row({ kind: 'none' }, 5, now),
    ];
    expect([...rows].sort(byDue).map((each) => each.item.providerIndex)).toEqual([
      4, 3, 2, 0, 1, 5,
    ]);
  });

  it.each(DAYS)('says a due as a row does on %s', (date) => {
    const late = lastMinute(date);
    const clock: Clock = {
      language: 'en',
      hour24: true,
      twoDigitHours: true,
      now: late,
      separator: ', ',
    };
    const words = { overdue: 'Overdue', timePassed: '{when} has passed' };
    const say = (due: Due) => dueText(due, dueState(due, true, late), clock, words);
    expect(say(parseDue(date))).toBe('Today');
    const yesterday = plusDays(date, -1);
    const { short, monthDay } = names(yesterday);
    expect(say(parseDue(yesterday))).toBe(
      `Overdue, ${yesterday.slice(0, 7) === date.slice(0, 7) ? short : monthDay}`,
    );
    // The missed time, which Intl reads in this zone, is not called overdue.
    const morning = parseDue(`${date}T08:00`);
    expect(say(morning)).toBe(`${local((morning as { at: number }).at).time} has passed`);
    expect(say(parseDue(`${plusDays(date, 1)}T09:15`))).toBe('Tomorrow, 09:15');
    const inThree = plusDays(date, 3);
    expect(say(parseDue(inThree))).toBe(names(inThree).abbreviated);
    const early = firstMoment(date);
    const later = parseDue(`${date}T23:45`);
    expect(dueText(later, dueState(later, true, early), { ...clock, now: early }, words)).toBe(
      '23:45',
    );
  });
});
