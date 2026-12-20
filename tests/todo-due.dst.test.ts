/**
 * A to-do's due (spec §3.2) under real zones: the shape test, date-only values on their local day,
 * offsets as instants and their absence as wall time, overdue from the next day's first moment,
 * due today and due soon by calendar day, the next boundary, and the store's boundary timer.
 *
 * Named `.dst.test.ts`, so it runs under Berlin, Sydney, New York and the Azores, never UTC; the
 * dates below include each zone's own clock changes, and the Azores' spring day, which has no
 * 00:00. The oracle is `Intl.DateTimeFormat` in the process's zone, never the `Date` getters the
 * code under test is built from. No zone is the only one able to fail a given case here; a parse
 * of a date-only value as UTC fails in New York and the Azores, a count of days in 24-hour spans
 * fails on each zone's own change.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { type Due, dueState, nextBoundary, parseDue } from '../src/todos/due';
import { createTodoStore } from '../src/todos/store';

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** The local date and time of an instant, as `YYYY-MM-DD` and `HH:MM:SS`, by `Intl`. */
function local(at: number): { date: string; time: string } {
  const part = Object.fromEntries(FORMAT.formatToParts(at).map(({ type, value }) => [type, value]));
  return {
    date: `${part.year}-${part.month}-${part.day}`,
    time: `${part.hour}:${part.minute}:${part.second}`,
  };
}

/** A civil date some days from another, as `YYYY-MM-DD`, without any zone. */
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

/** Every zone's clock changes in 2026, the Azores' spring day among them, and two plain days. */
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

describe(`due under ${ZONE}`, () => {
  it('runs in a zone with daylight saving, or proves nothing', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 1).getTimezoneOffset(),
    );
  });

  it.each(DAYS)('places a date-only %s on that local day, never a day early', (date) => {
    expect(dueState(parseDue(date), true, firstMoment(date)).dayKey).toBe(date);
  });

  it.each(DAYS)('makes %s overdue from the next day’s first moment, not before', (date) => {
    const due = parseDue(date);
    const next = firstMoment(plusDays(date, 1));
    expect(dueState(due, true, firstMoment(date))).toMatchObject({
      overdue: false,
      dueToday: true,
    });
    expect(dueState(due, true, next - 1)).toMatchObject({ overdue: false, dueToday: true });
    expect(dueState(due, true, next)).toMatchObject({ overdue: true, dueToday: false });
  });

  it.each(DAYS)(
    'counts due today and due soon by calendar day from %s, at its start and end',
    (date) => {
      for (const now of [firstMoment(date), firstMoment(plusDays(date, 1)) - 1]) {
        const flags = [-1, 0, 1, 7, 8].map((days) => {
          const { overdue, dueToday, dueSoon } = dueState(
            parseDue(plusDays(date, days)),
            true,
            now,
          );
          return [days, overdue, dueToday, dueSoon];
        });
        expect(flags).toEqual([
          [-1, true, false, false],
          [0, false, true, false],
          [1, false, false, true],
          [7, false, false, true],
          [8, false, false, false],
        ]);
      }
    },
  );

  it.each(DAYS)('reads %sT09:30:00, with no offset, as local wall time', (date) => {
    const due = parseDue(`${date}T09:30:00`) as Extract<Due, { kind: 'datetime' }>;
    expect(due.kind).toBe('datetime');
    expect(local(due.at)).toEqual({ date, time: '09:30:00' });
  });

  it.each(DAYS)('treats the exact local end-of-day placeholder on %s as date-only', (date) => {
    const next = firstMoment(plusDays(date, 1));
    const endOfDay = new Date(next - 1000);
    expect(local(endOfDay.getTime())).toEqual({ date, time: '23:59:59' });
    const dateOnly = parseDue(date);
    const due = parseDue(endOfDay.toISOString(), true);
    expect(due).toEqual(dateOnly);
    expect(parseDue(`${date}T23:59:59`, true)).toEqual(due);
    expect(parseDue(endOfDay.toISOString(), false)).toEqual({
      kind: 'datetime',
      at: endOfDay.getTime(),
    });
    expect(dueState(due, true, next - 1)).toMatchObject({
      dayKey: date,
      dueToday: true,
      overdue: false,
      timePassed: false,
    });
    expect(dueState(due, true, next)).toMatchObject({ overdue: true, dueToday: false });
    expect(nextBoundary([due], next - 2000)).toBe(2000);
  });

  it('keeps nearby local times and a nonlocal end-of-day time timed', () => {
    const date = '2026-01-15';
    const at = firstMoment(plusDays(date, 1)) - 1000;
    for (const value of [
      new Date(at - 59_000).toISOString(),
      new Date(at + 999).toISOString(),
      new Date(at).toISOString().replace('.000Z', '.000001Z'),
      `${date}T23:59:59+12:45`,
    ]) {
      expect(parseDue(value, true), value).toEqual({ kind: 'datetime', at: Date.parse(value) });
    }
  });

  it('reads a datetime with an offset as that instant, and midnight as a time', () => {
    const cases: [string, number][] = [
      ['2026-11-26T09:00:00+01:00', Date.UTC(2026, 10, 26, 8)],
      ['2026-11-26T09:00:00Z', Date.UTC(2026, 10, 26, 9)],
      ['2026-11-26T09:00:00-05:00', Date.UTC(2026, 10, 26, 14)],
      ['2026-11-26T09:00:00+0530', Date.UTC(2026, 10, 26, 3, 30)],
      ['2026-11-26T00:00:00+01:00', Date.UTC(2026, 10, 25, 23)],
      ['2026-11-26T09:00:00.5+01:00', Date.UTC(2026, 10, 26, 8, 0, 0, 500)],
      ['2026-11-26T09:00:00.123456+01:00', Date.UTC(2026, 10, 26, 8, 0, 0, 123)],
    ];
    for (const [text, at] of cases)
      expect([text, parseDue(text)]).toEqual([text, { kind: 'datetime', at }]);
  });

  it('marks a missed time at its instant but waits until the next local day to count it overdue', () => {
    const at = Date.UTC(2026, 10, 26, 8);
    const due = parseDue('2026-11-26T09:00:00+01:00');
    expect(dueState(due, true, at - 1)).toMatchObject({
      dayKey: local(at).date,
      overdue: false,
      timePassed: false,
      dueToday: true,
    });
    expect(dueState(due, true, at)).toMatchObject({
      overdue: false,
      timePassed: true,
      dueToday: true,
    });
  });

  it.each(DAYS)('turns a missed time on %s into a carryover at the next local day', (date) => {
    const due = parseDue(`${date}T09:00`);
    const next = firstMoment(plusDays(date, 1));
    expect(dueState(due, true, next - 1)).toMatchObject({ overdue: false, timePassed: true });
    expect(dueState(due, true, next)).toMatchObject({
      overdue: true,
      timePassed: false,
      dueToday: false,
    });
  });

  it('gives a completed item its day and no flag', () => {
    expect(dueState(parseDue('2026-11-20'), false, firstMoment('2026-11-25'))).toEqual({
      dayKey: '2026-11-20',
      overdue: false,
      timePassed: false,
      dueToday: false,
      dueSoon: false,
    });
  });

  it('reads anything else as undated', () => {
    for (const value of [
      '2026-02-30',
      '2026-13-01',
      '2026-11-26T25:00:00',
      'tomorrow',
      '',
      42,
      null,
    ]) {
      expect([value, parseDue(value)]).toEqual([value, { kind: 'none' }]);
    }
  });

  it.each(DAYS)(
    'finds the next boundary from %s: the next day’s first moment, or a sooner due',
    (date) => {
      const now = firstMoment(date) + 3_600_000;
      const next = firstMoment(plusDays(date, 1));
      const at = (offset: number): Due => ({ kind: 'datetime', at: now + offset });
      expect(nextBoundary([], now)).toBe(next - now);
      expect(nextBoundary([at(-60_000), at(next - now + 60_000)], now)).toBe(next - now);
      expect(nextBoundary([at(90_000), at(30_000)], now)).toBe(30_000);
    },
  );
});

describe(`the store's boundary timer under ${ZONE}`, () => {
  afterEach(() => vi.useRealTimers());

  it('tells each card when a day turns, with no hass traffic, and on becoming visible', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const date = '2026-03-28';
    const next = firstMoment(plusDays(date, 1));
    vi.setSystemTime(next - 60_000);
    const fake = fakeTodoHass({ lists: { 'todo.chores': '1' } });
    const ticks: (string | undefined)[] = [];
    const card = createTodoStore({ warn() {}, error() {}, debug() {} }).consume((change) =>
      ticks.push(change.listId),
    );
    card.update(fake.hass, ['todo.chores']);
    await vi.advanceTimersByTimeAsync(0);
    fake.push('todo.chores', [pushed('a', 'Return the library books', { due: date })]);
    const item = card.list('todo.chores')!.items[0];
    ticks.length = 0;

    expect(dueState(item.due, true, Date.now()).overdue).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000 - 1);
    expect(ticks).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(ticks).toEqual([undefined]);
    expect(dueState(item.due, true, Date.now()).overdue).toBe(true);

    document.dispatchEvent(new Event('visibilitychange'));
    expect(ticks).toEqual([undefined, undefined]);

    const removed = vi.spyOn(document, 'removeEventListener');
    card.release();
    expect(removed.mock.calls.map(([type]) => type)).toEqual(['visibilitychange']);
    await vi.advanceTimersByTimeAsync(2 * 86_400_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ticks).toHaveLength(2);
  });
});
