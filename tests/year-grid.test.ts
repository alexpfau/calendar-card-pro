/**
 * The Planner as a grid (backlog item 777): where each key leads from a day and from a month's name,
 * and the counting of what each day's list holds, which runs after the year is drawn.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Types from '../src/config/types';
import { gridMove, yearsOn } from '../src/year/grid-keys';
import { YearHolds } from '../src/year/holds';
import { yearMonths } from '../src/year/months';

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day);

/** A move in words: a date, `name 2027-01`, or `year +1`. */
function said(key: string, day: Date, onName = false, rightToLeft = false): string | undefined {
  const move = gridMove(key, day, onName, rightToLeft);
  if (!move) return undefined;
  if ('turn' in move) return `year ${move.turn}`;
  const date = 'to' in move ? move.to : move.name;
  const words = date.toLocaleDateString('en-CA');
  return 'to' in move ? words : `name ${words.slice(0, 7)}`;
}

describe('a key on a day of the Planner', () => {
  it.each([
    ['ArrowRight', '2027-02-01'],
    ['ArrowLeft', '2027-01-30'],
    // A month without the date takes its last one.
    ['ArrowDown', '2027-02-28'],
    ['ArrowUp', '2026-12-31'],
    ['Home', '2027-01-01'],
    ['End', '2027-01-31'],
    ['PageDown', 'year 1'],
    ['PageUp', 'year -1'],
    ['Tab', undefined],
  ])('%s leads from January 31 to %s', (key, to) => {
    expect(said(key, at(2027, 1, 31))).toBe(to);
  });

  it('goes the way the dates read', () => {
    const day = at(2027, 1, 30);
    expect(said('ArrowLeft', day, false, true)).toBe('2027-01-31');
    expect(said('ArrowRight', day, false, true)).toBe('2027-01-29');
    expect(said('ArrowRight', at(2027, 1, 1), false, true)).toBe('name 2027-01');
  });

  it('comes to the month’s name before its 1st, and from there to other names and back', () => {
    expect(said('ArrowLeft', at(2027, 1, 1))).toBe('name 2027-01');
    const name = at(2027, 1, 1);
    expect(said('ArrowDown', name, true)).toBe('name 2027-02');
    expect(said('ArrowUp', name, true)).toBe('name 2026-12');
    expect(said('ArrowRight', name, true)).toBe('2027-01-01');
    expect(said('ArrowLeft', name, true)).toBeUndefined();
  });

  it('is turned with the months where they stand side by side', () => {
    const turned = (key: string, day: Date, onName = false, rightToLeft = false) => {
      const move = gridMove(key, day, onName, rightToLeft, true)!;
      const date = 'to' in move ? move.to : 'name' in move ? move.name : undefined;
      return `${'name' in move ? 'name ' : ''}${date?.toLocaleDateString('en-CA')}`;
    };
    const day = at(2027, 1, 31);
    expect(turned('ArrowDown', day)).toBe('2027-02-01');
    expect(turned('ArrowRight', day)).toBe('2027-02-28');
    expect(turned('ArrowLeft', day)).toBe('2026-12-31');
    expect(turned('ArrowLeft', day, false, true)).toBe('2027-02-28');
    expect(turned('ArrowUp', at(2027, 1, 1))).toBe('name 2027-01-01');
    expect(turned('ArrowDown', at(2027, 1, 1), true)).toBe('2027-01-01');
    expect(turned('ArrowRight', at(2027, 1, 1), true)).toBe('name 2027-02-01');
    expect(gridMove('ArrowUp', at(2027, 1, 1), true, false, true)).toBeUndefined();
  });

  it('keeps the date a year on, February 29 aside', () => {
    expect(yearsOn(at(2028, 2, 29), 1)).toEqual(at(2029, 2, 28));
    expect(yearsOn(at(2027, 12, 31), -1)).toEqual(at(2026, 12, 31));
  });
});

describe('the count of what each day holds', () => {
  const event = (summary: string) => ({ summary }) as Types.CalendarEventData;
  const months = yearMonths('current', at(2026, 12, 9));
  const count = vi.fn((events: ReadonlyArray<unknown>, _start: Date, days: number) =>
    Array.from({ length: days }, () => ({ events: events.length, todos: 0, name: '', says: '' })),
  );
  const counted = vi.fn();
  let holds: YearHolds;

  beforeEach(() => {
    vi.useFakeTimers();
    count.mockClear();
    counted.mockClear();
    holds = new YearHolds(count, counted);
  });
  afterEach(() => vi.useRealTimers());

  it('comes a month at a time, in one piece, and once for the same events', () => {
    const events = [event('Trip')];
    const now = () => holds.of(months, events, ['config']);
    holds.read(months, events, ['config']);
    expect(count).not.toHaveBeenCalled();
    vi.advanceTimersToNextTimer();
    expect([count.mock.calls.length, now()]).toEqual([1, undefined]);
    vi.runAllTimers();
    expect(now()?.map((month) => month.length)).toEqual(months.map(({ days }) => days));
    expect(count.mock.calls.map(([, start]) => start)).toEqual(
      months.map(({ year, month }) => new Date(year, month, 1)),
    );
    expect(counted).toHaveBeenCalledOnce();
    holds.read(months, [...events], ['config']);
    vi.runAllTimers();
    expect(count).toHaveBeenCalledTimes(12);
  });

  it('is given out only for what it was counted from, and never for another year', () => {
    const [trip, call] = [event('Trip'), event('Call')];
    holds.read(months, [trip], ['Anna']);
    vi.runAllTimers();
    const before = holds.of(months, [trip], ['Anna']);
    expect(before![0][0].events).toBe(1);
    const others = () => [
      holds.of(months, [], ['Anna']),
      holds.of(months, [trip, call], ['Anna']),
      holds.of(months, [trip], ['Ben']),
      holds.of(yearMonths('current', at(2027, 12, 9)), [trip], ['Anna']),
    ];
    expect(others()).toEqual([undefined, undefined, undefined, undefined]);
    expect(holds.of(months, [trip], ['Anna'])).toBe(before);
    holds.read(months, [trip, call], ['Anna']);
    expect([holds.of(months, [trip], ['Anna']), others()[1]]).toEqual([undefined, undefined]);
    // Changed back while the next count is on its way, it is no longer known either.
    vi.advanceTimersToNextTimer();
    expect(holds.of(months, [trip], ['Anna'])).toBeUndefined();
    vi.runAllTimers();
    expect(others()[1]![0][0].events).toBe(2);
  });

  it('starts over where its events change on the way, and ends where it is let go', () => {
    holds.read(months, [event('Trip')], []);
    vi.advanceTimersToNextTimer();
    holds.read(months, [], []);
    vi.runAllTimers();
    expect([count.mock.calls.length, counted.mock.calls.length]).toEqual([13, 1]);
    const events = [event('Trip')];
    holds.read(months, events, []);
    holds.forget();
    vi.runAllTimers();
    expect([counted.mock.calls.length, holds.of(months, events, [])]).toEqual([1, undefined]);
  });
});
