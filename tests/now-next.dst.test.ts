/**
 * What is on now and what comes next (`utils/now-next.ts`, backlog item 785), over days listed as
 * the Day Panel lists them, on ordinary days and on those the clocks change. Every name is invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { addDays, startOfDay } from '../src/utils/dates';
import { monthDayLists } from '../src/utils/month-day';
import { nowAndNext } from '../src/utils/now-next';

type Clock = readonly [month: number, day: number, hour: number, minute?: number];

const local = ([month, day, hour, minute = 0]: Clock) =>
  new Date(2027, month - 1, day, hour, minute);

const timed = (summary: string, from: Clock, to: Clock): Types.CalendarEventData => ({
  summary,
  start: { dateTime: local(from).toISOString() },
  end: { dateTime: local(to).toISOString() },
  _entityId: 'calendar.personal',
});

/** The titles on now and the one that comes next, of a week from the moment's day. */
function at(clock: Clock, events: ReadonlyArray<Types.CalendarEventData>) {
  const now = local(clock);
  // The lists leave out what is over by the clock.
  vi.setSystemTime(now);
  const list = (offset: number, days: number) =>
    monthDayLists(events, buildConfig(), addDays(startOfDay(now), offset), days, 'en');
  const { running, next } = nowAndNext(list(0, 1)[0], () => list(1, 6), now);
  return [running.map(({ summary }) => summary), next?.summary];
}

const CALL = timed('Client call', [1, 13, 9], [1, 13, 11]);
const REVIEW = timed('Project review', [1, 13, 11], [1, 13, 12]);
const SCHOOL = timed('School', [1, 14, 8], [1, 14, 13]);

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

describe('Now & Next', () => {
  it('runs under a zone that is not UTC', () => {
    expect(local([1, 13, 0]).getTimezoneOffset()).not.toBe(0);
  });

  it('has an event on from its first minute until its last, never two that only touch', () => {
    const day = [CALL, REVIEW, SCHOOL];
    expect(at([1, 13, 8, 59], day)).toEqual([[], 'Client call']);
    expect(at([1, 13, 9], day)).toEqual([['Client call'], 'Project review']);
    expect(at([1, 13, 10, 59], day)).toEqual([['Client call'], 'Project review']);
    expect(at([1, 13, 11], day)).toEqual([['Project review'], 'School']);
  });

  it('looks past today once today has nothing to come, and no further than what is loaded', () => {
    expect(at([1, 13, 12], [CALL, REVIEW, SCHOOL])).toEqual([[], 'School']);
    expect(at([1, 13, 12], [CALL, timed('Later', [1, 25, 8], [1, 25, 9])])).toEqual([
      [],
      undefined,
    ]);
  });

  it('never has a full day or longer on, and names it as the next', () => {
    const trip = timed('Trip to the lake', [1, 13, 9], [1, 15, 18]);
    const shift = timed('On call', [1, 13, 9], [1, 14, 9]);
    const day = timed('Open house', [1, 13, 0], [1, 14, 0]);
    expect(at([1, 13, 8], [trip, REVIEW])).toEqual([[], 'Trip to the lake']);
    expect(at([1, 13, 10], [trip, shift, day, REVIEW])).toEqual([[], 'Project review']);
    // Its second day is no event of its own to come.
    expect(at([1, 13, 13], [trip, SCHOOL])).toEqual([[], 'School']);
    expect(at([1, 14, 7], [trip, SCHOOL])).toEqual([[], 'School']);
  });

  it('has a night on until it ends, on both of its days', () => {
    const night = timed('Late shift', [1, 13, 22], [1, 14, 6]);
    expect(at([1, 13, 23], [night, SCHOOL])).toEqual([['Late shift'], 'School']);
    expect(at([1, 14, 2], [night, SCHOOL])).toEqual([['Late shift'], 'School']);
    expect(at([1, 14, 6], [night, SCHOOL])).toEqual([[], 'School']);
  });

  it('takes no beginning from a day its calendar leaves out', () => {
    // Wednesday; Saturday is the 16th.
    const weekdays = (event: Types.CalendarEventData): Types.CalendarEventData => ({
      ...event,
      _matchedConfig: { entity: 'calendar.personal', days_of_week: 'weekdays' },
    });
    const trip = timed('Saturday departure', [1, 16, 12], [1, 18, 17]);
    const meeting = timed('Monday meeting', [1, 18, 16, 30], [1, 18, 17]);
    expect(at([1, 13, 12], [trip, meeting].map(weekdays))).toEqual([[], 'Monday meeting']);
    expect(at([1, 13, 12], [trip, meeting])).toEqual([[], 'Saturday departure']);
  });

  it('leaves out an all-day event, which has no time to say', () => {
    const holiday: Types.CalendarEventData = {
      summary: 'Holiday',
      start: { date: '2027-01-13' },
      end: { date: '2027-01-15' },
      _entityId: 'calendar.personal',
    };
    expect(at([1, 13, 10], [holiday, REVIEW])).toEqual([[], 'Project review']);
  });

  // In 2027 the clocks go forward on March 14 and 28 and back on April 4 and October 31, November 7.
  it.each<[number, number, number]>([
    [3, 13, 12],
    [3, 27, 12],
    [4, 3, 12],
    [10, 30, 12],
    [11, 6, 12],
  ])('reads a full day off the clock over a night the clocks change: %i-%i', (month, day, hour) => {
    const clock = (offset: number, at: number): Clock => {
      const date = new Date(2027, month - 1, day + offset);
      return [date.getMonth() + 1, date.getDate(), at];
    };
    const full = timed('Full day', clock(0, hour), clock(1, hour));
    const short = timed('An hour short', clock(0, hour), clock(1, hour - 1));
    expect(at(clock(0, 20), [full, short])).toEqual([['An hour short'], undefined]);
    expect(at(clock(1, 8), [full, short])).toEqual([['An hour short'], undefined]);
  });
});
