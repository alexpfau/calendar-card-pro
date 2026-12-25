/**
 * What a year draws where (`src/year/plan.ts`): runs of days, what happens once and what repeats, in
 * zones whose clocks change and in one whose spring day has no midnight.
 */

import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config/config';
import type { CalendarEventData, Config, EntityConfig } from '../src/config/types';
import { processEvents } from '../src/utils/events';
import { yearMonths } from '../src/year/months';
import { planYear } from '../src/year/plan';

const NOW = new Date(2026, 11, 25, 14);
const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** An all-day event from a date, over so many days. */
const day = (summary: string, from: string, days = 1, entity = 'calendar.family') => {
  const [y, m, d] = from.split('-').map(Number);
  const end = { date: key(new Date(y, m - 1, d + days, 12)) };
  return { summary, _entityId: entity, start: { date: from }, end } as CalendarEventData;
};
const timed = (summary: string, from: string, to: string) =>
  ({
    summary,
    _entityId: 'calendar.family',
    start: { dateTime: from },
    end: { dateTime: to },
  }) as CalendarEventData;
/** Every so many days from a date, so many times. */
const every = (summary: string, from: string, step: number, times: number, entity?: string) => {
  const [y, m, d] = from.split('-').map(Number);
  return Array.from({ length: times }, (_, at) =>
    day(summary, key(new Date(y, m - 1, d + at * step, 12)), 1, entity),
  );
};

const plan = (
  events: CalendarEventData[],
  more: Partial<Config> = {},
  entities: Array<string | Partial<EntityConfig>> = ['calendar.family', 'calendar.office'],
  shades = true,
) => {
  const config = { ...DEFAULT_CONFIG, entities, ...more } as Config;
  const months = yearMonths('current', NOW);
  return planYear(months, processEvents(events, config), { config, language: 'en', shades });
};
/** What each month draws, for the months that draw anything. */
const drawn = (...given: Parameters<typeof plan>) =>
  plan(...given).flatMap(({ month, runs, days }) => {
    const said = [
      ...runs.map(
        ({ event, from, to, before, after }) =>
          `${before ? '<' : ''}${from}-${to}${after ? '>' : ''} ${event.summary}`,
      ),
      ...days.flatMap(({ once, repeats }, at) => [
        ...once.map(({ summary }) => `${at + 1} ${summary}`),
        ...repeats.map(({ summary }) => `${at + 1} (${summary})`),
      ]),
    ];
    return said.length > 0 ? [`${month.year}-${pad(month.month + 1)}: ${said.join(', ')}`] : [];
  });

it('runs under a zone whose clocks change', () => {
  const offset = (month: number) => new Date(2027, month, 15).getTimezoneOffset();
  expect(offset(0)).not.toBe(offset(6));
});

describe('events over several days', () => {
  it('run across their days, in each month they touch', () => {
    expect(
      drawn([day('Winter break', '2026-12-23', 15), day('Ski weekend', '2027-01-15', 3)]),
    ).toEqual(['2026-12: 23-31> Winter break', '2027-01: <1-6 Winter break, 15-17 Ski weekend']);
  });

  it('are cut at the year’s ends, and left out beyond them', () => {
    expect(
      drawn([
        day('Before', '2026-11-28', 5),
        day('After', '2027-11-29', 5),
        day('Long ago', '2026-11-01', 3),
        day('Next year', '2027-12-01', 3),
      ]),
    ).toEqual(['2026-12: <1-2 Before', '2027-11: 29-30> After']);
  });

  it('stand by first day, the longer first', () => {
    expect(
      drawn([
        day('Short', '2027-02-10', 2),
        day('Long', '2027-02-10', 9),
        day('Early', '2027-02-08', 2),
      ]),
    ).toEqual(['2027-02: 8-9 Early, 10-18 Long, 10-11 Short']);
  });

  it('count a timed one by the wall clock, over a change of clocks too', () => {
    expect(
      drawn([
        timed('Noon to noon', '2027-03-27T12:00:00', '2027-03-28T12:00:00'),
        timed('Whole date', '2027-04-02T00:00:00', '2027-04-03T00:00:00'),
      ]),
    ).toEqual(['2027-03: 27-28 Noon to noon', '2027-04: 2 Whole date']);
  });

  it('break where the calendar leaves a day out', () => {
    // January 15, 2027 is a Friday.
    expect(
      drawn([day('Course', '2027-01-14', 6)], {}, [
        { entity: 'calendar.family', days_of_week: 'weekdays' },
      ]),
    ).toEqual(['2027-01: 14-15> Course, <18-19 Course']);
  });

  it('are drawn once where two calendars hold them', () => {
    const twice = [day('Trip', '2027-05-01', 4), day('Trip', '2027-05-01', 4, 'calendar.office')];
    expect(drawn(twice, { filter_duplicates: true })).toEqual(['2027-05: 1-4 Trip']);
    expect(drawn(twice)).toEqual(['2027-05: 1-4 Trip, 1-4 Trip']);
  });
});

describe('what repeats', () => {
  it('steps back once it comes more often than there are months', () => {
    const last = (times: number) => drawn(every('Bins', '2026-12-10', 14, times)).slice(-1)[0];
    expect(last(12)).toBe('2027-05: 13 Bins');
    expect(last(13)).toBe('2027-05: 13 (Bins), 27 (Bins)');
  });

  it('is told by its calendar entry and its title as drawn', () => {
    const weekly = every('Bins: Paper', '2026-12-10', 14, 7);
    const others = every('Bins: Glass', '2026-12-11', 14, 7);
    expect(drawn([...weekly, ...others])[0]).toBe(
      '2026-12: 10 Bins: Paper, 11 Bins: Glass, 24 Bins: Paper, 25 Bins: Glass',
    );
    // Under one name they are one thing that comes fourteen times.
    const replaced = [{ entity: 'calendar.family', replace_pattern: ': .*$', replace_with: '' }];
    expect(drawn([...weekly, ...others], {}, replaced)[0]).toBe(
      '2026-12: 10 (Bins), 11 (Bins), 24 (Bins), 25 (Bins)',
    );
    // Two calendars' are two things.
    const elsewhere = every('Bins: Paper', '2027-04-01', 14, 7, 'calendar.office');
    expect(drawn([...weekly, ...elsewhere]).join()).not.toContain('(');
  });

  it('leaves events over several days alone, however often they come', () => {
    const weekends = Array.from({ length: 52 }, (_, at) =>
      day('With Anna', key(new Date(2026, 11, 5 + at * 7, 12)), 2),
    );
    expect(drawn(weekends)[1]).toBe(
      '2027-01: 2-3 With Anna, 9-10 With Anna, 16-17 With Anna, 23-24 With Anna, 30-31 With Anna',
    );
  });

  it('stands beside what happens once on its day, each in the card’s order', () => {
    const days = plan([
      ...every('Bins', '2026-12-10', 14, 20),
      day('Mia', '2026-12-24'),
      day('Christmas Eve', '2026-12-24', 1, 'calendar.office'),
    ])[0].days;
    expect(days[23].once.map(({ summary }) => summary)).toEqual(['Mia', 'Christmas Eve']);
    expect(days[23].repeats.map(({ summary }) => summary)).toEqual(['Bins']);
    expect(days).toHaveLength(31);
  });
});

it('shows a year whatever the card’s lists leave out', () => {
  const lists = {
    show_past_events: false,
    skip_first_events: 3,
    compact_events_to_show: 1,
    max_events_to_show: 1,
    days_to_show: 1,
    start_date: 'tomorrow',
  } as unknown as Partial<Config>;
  expect(drawn([day('Godson', '2026-12-02'), day('Mia', '2027-11-30')], lists)).toEqual([
    '2026-12: 2 Godson',
    '2027-11: 30 Mia',
  ]);
});

describe('days a calendar shades', () => {
  const entities = [{ entity: 'calendar.family', day_tint: true }, 'calendar.office'];
  const tints = (events: CalendarEventData[]) =>
    plan(events, {}, entities).flatMap(({ month, tints: each }) =>
      each.map(
        ({ event, from, to, before, after, stretches }) =>
          `${month.month + 1}: ${before ? '<' : ''}${from}-${to}${after ? '>' : ''} ${event.summary} ${stretches.map((at) => `${at.from}-${at.to}:${at.place}`).join(' ')}`,
      ),
    );

  it('are those of its all-day events, which are neither trips nor marks then', () => {
    const events = [
      day('Break', '2026-12-23', 15),
      day('First day', '2027-01-11'),
      // The clocks change inside it, in every zone here.
      day('Spring', '2027-03-08', 28),
      day('Offsite', '2027-01-11', 2, 'calendar.office'),
    ];
    expect(tints(events)).toEqual([
      '12: 23-31> Break 23-31:0',
      '1: <1-6 Break 1-6:0',
      '1: 11-11 First day 11-11:0',
      '3: 8-31> Spring 8-31:0',
      '4: <1-4 Spring 1-4:0',
    ]);
    expect(drawn(events, {}, entities)).toEqual(['2027-01: 11-12 Offsite']);
  });

  it('stand on lines of their own where they meet, and never come from a timed event', () => {
    expect(
      tints([
        day('Break', '2027-01-04', 10),
        day('Holiday', '2027-01-06'),
        timed('Long', '2027-01-05T00:00:00', '2027-01-08T12:00:00'),
      ]),
    ).toEqual(['1: 4-13 Break 4-5:0 6-6:0 7-13:0', '1: 6-6 Holiday 6-6:1']);
  });

  it('are days as any other where nothing is shaded, as in the list of dates', () => {
    const events = [day('Break', '2026-12-23', 5), day('First day', '2027-01-11')];
    const months = plan(events, {}, entities, false);
    expect(months.flatMap(({ tints: each }) => each)).toEqual([]);
    expect(drawn(events, {}, entities, false)).toEqual([
      '2026-12: 23-27 Break',
      '2027-01: 11 First day',
    ]);
  });

  it('don’t step back, however often they come', () => {
    expect(tints(every('Shift', '2026-12-07', 7, 30))).toHaveLength(30);
  });
});
