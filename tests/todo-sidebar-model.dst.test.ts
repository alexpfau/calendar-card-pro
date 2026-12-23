/**
 * The sidebar's Today mode under real zones (spec §6.5): what is overdue, due today and coming up
 * through today + 7, when Coming Up reads Tomorrow, and the short due word a Lists-mode row says.
 *
 * Named `.dst.test.ts`, so it runs under Berlin, Sydney, New York and the Azores, never UTC. Each
 * case starts from a day that is one zone's clock change, the Azores' spring day without a 00:00
 * among them, at its first moment and its last minute. The oracles are zone-free: a civil date is
 * stepped with `Date.UTC`, and a weekday or a date is read from it by `Intl` in UTC.
 */

import { beforeAll, describe, expect, it } from 'vitest';

import { useCardTime } from '../src/todos/card-time';
import { type Due, dueState, parseDue } from '../src/todos/due';
import { useIntlLocales } from '../src/todos/intl-locales';
import type { ListModel, RowModel } from '../src/todos/model';
import { offersToday, todayBlocks } from '../src/todos/sidebar-model';
import type { TodoItem } from '../src/todos/store';
import { type Clock, shortDue, weekdayDay } from '../src/todos/text';
import { intlLocales } from '../src/translations/intl-locales';
import { formatTime, isolateClockReadings } from '../src/utils/format';
import { dayTime } from '../src/utils/paging';

const WORDS = { overdue: 'Overdue', timePassed: '{when} has passed' };

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The local date of an instant, by `Intl`. */
const localDate = (at: number) => FORMAT.format(at);

/** A civil date some days from another, without any zone. */
function plusDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The first instant whose local date is `date`, found by scanning minutes. */
function firstMoment(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  let at = Date.UTC(y, m - 1, d) - 16 * 3_600_000;
  while (localDate(at) !== date) at += 60_000;
  return at;
}

/** A civil date as `Intl` writes it in UTC, so no zone can move it. */
const written = (date: string, options: Intl.DateTimeFormatOptions) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en', { timeZone: 'UTC', ...options }).format(
    Date.UTC(y, m - 1, d, 12),
  );
};

const DAYS = ['2026-03-08', '2026-03-28', '2026-03-29', '2026-04-05', '2026-10-25', '2026-11-01'];

/** A row for a due. */
function row(due: Due, index: number, now: number): RowModel {
  const item: TodoItem = {
    listId: 'todo.chores',
    uid: `u${index}`,
    identity: true,
    providerIndex: index,
    summary: `Item ${index}`,
    description: null,
    state: 'open',
    noStatus: false,
    due,
    seq: 1,
  };
  return {
    key: `uid\ntodo.chores\nu${index}`,
    listId: 'todo.chores',
    item,
    done: false,
    due: dueState(due, true, now),
    checkable: true,
  };
}

/** One available, settled list holding the rows. */
const list = (rows: RowModel[]) =>
  ({
    id: 'todo.chores',
    available: true,
    status: 'ready',
    keeps: { date: true, time: true, notes: true },
    rows,
  }) as unknown as ListModel;

beforeAll(() => {
  useIntlLocales(intlLocales);
  useCardTime(formatTime, isolateClockReadings, dayTime);
});

describe(`the sidebar's Today mode under ${ZONE}`, () => {
  it('runs in a zone with daylight saving, or proves nothing', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 1).getTimezoneOffset(),
    );
  });

  describe.each(DAYS)('on %s', (date) => {
    const moments = [
      ['its first moment', firstMoment(date)],
      ['its last minute', firstMoment(plusDays(date, 1)) - 60_000],
    ] as const;

    it.each(moments)('sections Overdue, Today and Coming Up through a week, at %s', (_, now) => {
      const dues = [-1, 0, 1, 7, 8].map((days) => parseDue(plusDays(date, days)));
      const blocks = todayBlocks([list(dues.map((due, at) => row(due, at, now)))], now);
      const uids = (key: string) =>
        blocks.find((block) => block.key === key)?.rows.map((each) => each.item.uid);
      expect(blocks.map((block) => block.key)).toEqual(['overdue', 'today', 'coming']);
      expect(uids('overdue')).toEqual(['u0']);
      expect(uids('today')).toEqual(['u1']);
      // Tomorrow through today + 7, inclusive; the eighth day waits.
      expect(uids('coming')).toEqual(['u2', 'u3']);
      expect(blocks[2].tomorrow).toBe(false);
    });

    it('keeps a time passed today under Today, not Overdue (backlog item 559)', () => {
      // Late in the day: noon today has passed, as has yesterday's 23:30.
      const now = firstMoment(plusDays(date, 1)) - 60_000;
      const passed = parseDue(`${date}T12:00:00`);
      const yesterday = parseDue(`${plusDays(date, -1)}T23:30:00`);
      const later = parseDue(date);
      const blocks = todayBlocks(
        [list([row(later, 0, now), row(passed, 1, now), row(yesterday, 2, now)])],
        now,
      );
      const uids = (key: string) =>
        blocks.find((block) => block.key === key)?.rows.map((each) => each.item.uid);
      expect(blocks[1].rows[1].due).toMatchObject({ overdue: false, timePassed: true });
      expect(uids('overdue')).toEqual(['u2']);
      expect(uids('today')).toEqual(['u0', 'u1']);
    });

    it.each(moments)(
      'reads Coming Up as Tomorrow when all it holds is tomorrow, at %s',
      (_, now) => {
        const late = parseDue(`${plusDays(date, 1)}T23:30:00`);
        const early = parseDue(`${plusDays(date, 1)}T00:30:00`);
        const blocks = todayBlocks([list([row(late, 0, now), row(early, 1, now)])], now);
        expect(blocks.map((block) => block.key)).toEqual(['today', 'coming']);
        expect(blocks[1].tomorrow).toBe(true);
        expect(blocks[0].status).toBe('nothingToday');
      },
    );

    it.each(moments)('says a Lists-mode row’s due in a short word, at %s', (_, now) => {
      const clock: Clock = {
        language: 'en',
        hour24: true,
        twoDigitHours: true,
        now,
        separator: ', ',
      };
      const word = (days: number) => {
        const due = parseDue(plusDays(date, days));
        return shortDue(due, dueState(due, true, now), clock, WORDS, false);
      };
      expect(word(-1)).toBe('Overdue');
      // Under the title, where the row has the room, an overdue one keeps its day, as the peek says
      // it; nothing else changes.
      const dated = (days: number) => {
        const due = parseDue(plusDays(date, days));
        return shortDue(due, dueState(due, true, now), clock, WORDS, false, true);
      };
      const [y, m, d] = plusDays(date, -3).split('-').map(Number);
      expect(dated(-3)).toBe(`Overdue, ${weekdayDay(new Date(y, m - 1, d), 'en', now)}`);
      expect(dated(0)).toBe('Today');
      expect(dated(2)).toBe(word(2));
      expect(word(0)).toBe('Today');
      expect(word(1)).toBe('Tomorrow');
      expect(word(2)).toBe(written(plusDays(date, 2), { weekday: 'short' }));
      expect(word(6)).toBe(written(plusDays(date, 6), { weekday: 'short' }));
      expect(word(7)).toBe(written(plusDays(date, 7), { month: 'short', day: 'numeric' }));
      // A time within the week, as Today mode says it (backlog item 559); none beyond it.
      const timed = (days: number) => {
        const due = parseDue(`${plusDays(date, days)}T15:00:00`);
        return shortDue(due, dueState(due, true, now), clock, WORDS, false);
      };
      expect(timed(1)).toBe('Tomorrow, 15:00');
      expect(timed(2)).toBe(`${written(plusDays(date, 2), { weekday: 'short' })} 15:00`);
      expect(timed(6)).toBe(`${written(plusDays(date, 6), { weekday: 'short' })} 15:00`);
      expect(timed(7)).toBe(written(plusDays(date, 7), { month: 'short', day: 'numeric' }));
      // Another year: the year written out, or numeric in a narrow sidebar.
      const far = plusDays(date, 400);
      const due = parseDue(far);
      expect(shortDue(due, dueState(due, true, now), clock, WORDS, false)).toBe(
        written(far, { year: 'numeric', month: 'short', day: 'numeric' }),
      );
      expect(shortDue(due, dueState(due, true, now), clock, WORDS, true)).toBe(
        written(far, { year: '2-digit', month: 'numeric', day: 'numeric' }),
      );
    });

    it.each(moments)('dates a checked row due on an earlier day, never Today, at %s', (_, now) => {
      const clock: Clock = {
        language: 'en',
        hour24: true,
        twoDigitHours: true,
        now,
        separator: ', ',
      };
      // A row checked off is not overdue, and is held in its slot until the sidebar releases it.
      const word = (days: number) => {
        const due = parseDue(plusDays(date, days));
        return shortDue(due, dueState(due, false, now), clock, WORDS, false);
      };
      expect(word(-1)).toBe(written(plusDays(date, -1), { month: 'short', day: 'numeric' }));
      expect(word(-5)).toBe(written(plusDays(date, -5), { month: 'short', day: 'numeric' }));
      expect(word(0)).toBe('Today');
      expect(word(3)).toBe(written(plusDays(date, 3), { weekday: 'short' }));
    });
  });

  it('offers Today while a list loads, keeps dates or holds a dated to-do, and not otherwise', () => {
    const now = firstMoment('2026-03-29');
    const plain = (overrides: Partial<ListModel>) =>
      ({
        id: 'todo.shopping',
        available: true,
        status: 'ready',
        keeps: { date: false, time: false, notes: false },
        rows: [],
        ...overrides,
      }) as unknown as ListModel;
    const model = (lists: ListModel[]) => ({ lists, now });
    expect(offersToday(model([plain({})]))).toBe(false);
    expect(offersToday(model([plain({ status: 'loading' })]))).toBe(true);
    expect(offersToday(model([plain({ keeps: { date: true, time: false, notes: false } })]))).toBe(
      true,
    );
    expect(
      offersToday(
        model([plain({ keeps: { date: true, time: false, notes: false }, available: false })]),
      ),
    ).toBe(false);
    expect(offersToday(model([plain({ rows: [row(parseDue('2026-04-02'), 0, now)] })]))).toBe(true);
    // An unavailable list's cached dated rows offer nothing, as in the To-dos view (backlog item 648).
    expect(
      offersToday(
        model([plain({ rows: [row(parseDue('2026-04-02'), 0, now)], available: false })]),
      ),
    ).toBe(false);
  });
});

describe('a weekday and its day, as a row names a date', () => {
  // Monday, November 23, 2026, at noon on the device's own clock.
  const monday = new Date(2026, 10, 23, 12);

  it('reads weekday first in English, as the card’s short dates do', () => {
    expect(weekdayDay(monday, 'en')).toBe('Mon 23');
  });

  it('keeps each other language’s own order and marks', () => {
    expect(weekdayDay(monday, 'de')).toBe('Mo., 23.');
    expect(weekdayDay(monday, 'ja')).toBe('23日(月)');
    expect(weekdayDay(monday, 'fr')).toBe('lun. 23');
    expect(weekdayDay(monday, 'hu')).toBe('23., H');
  });

  it('names its month instead of its weekday from another month, and its year from another year (602)', () => {
    // This month, as before; the last day of October, and of last December, read from December 2.
    const now = new Date(2026, 11, 2, 9).getTime();
    expect(weekdayDay(new Date(2026, 11, 1, 12), 'en', now)).toBe('Tue 1');
    expect(weekdayDay(monday, 'en', now)).toBe('Nov 23');
    expect(weekdayDay(monday, 'de', now)).toBe('23. Nov.');
    expect(weekdayDay(new Date(2025, 11, 31, 12), 'en', now)).toBe('Dec 31, 2025');
  });
});
