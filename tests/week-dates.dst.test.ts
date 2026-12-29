/**
 * A week's dates over its first day (`week_separator_label`): which week, in which words, and which
 * year they say. Run in zones on either side of UTC and across their changes of the clock, since a
 * week is counted from a day by its fields.
 */
import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { weekDates } from '../src/rendering/day-separators';
import { renderColumnGroupedEvents, renderGroupedEvents } from '../src/rendering/render';
import { groupEventsByDay } from '../src/utils/events';

const at = (year: number, month: number, date: number) =>
  ({ timestamp: new Date(year, month - 1, date).getTime() }) as Types.EventsByDay;

const dates = (
  day: Types.EventsByDay,
  before?: Types.EventsByDay,
  config: Partial<Types.Config> = {},
  language = 'en',
) =>
  weekDates(day, before, buildConfig({ first_day_of_week: 'monday', ...config }), language).replace(
    /\s/g,
    ' ',
  );

/** An event a day at noon, on the days given. */
const events = (...days: string[]): Types.CalendarEventData[] =>
  days.map((day) => ({
    summary: day,
    start: { dateTime: `${day}T12:00:00` },
    end: { dateTime: `${day}T13:00:00` },
    _entityId: 'calendar.anna',
  }));

/** The days drawn in a List, or as Day Cards, and the words over each that has some. */
function drawn(
  days: string[],
  more: Partial<Types.Config> = {},
  view: 'list' | 'column' = 'list',
): Array<[over: string, day: string]> {
  const own = { week_separator_label: true };
  const config = buildConfig({
    view,
    first_day_of_week: 'monday',
    start_date: days[0],
    days_to_show: 60,
    week_separator_width: '1px',
    month_separator_label: false,
    [view]: { ...own, show_empty_days: false },
    ...more,
  });
  const grouped = groupEventsByDay(events(...days), config, false, 'en', view);
  const box = document.createElement('div');
  litRender(
    view === 'list'
      ? renderGroupedEvents(grouped, config, 'en')
      : renderColumnGroupedEvents(grouped, config, 'en'),
    box,
  );
  const words = (node: Element | null) => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (view === 'column') {
    return [...box.querySelectorAll<HTMLElement>('.column-week-dates')].map((cell) => [
      words(cell),
      cell.style.gridColumn.replace(/\s+/g, ' '),
    ]);
  }
  return [...box.querySelectorAll('.day-table')].flatMap((day) => {
    const over = day.previousElementSibling;
    const said = over && !over.matches('.day-table') ? words(over) : '';
    return said ? [[said, words(day.querySelector('.summary'))] as [string, string]] : [];
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 28, 12));
});

afterEach(() => {
  vi.useRealTimers();
});

it('runs in a zone whose clocks change', () => {
  const offset = (month: number) => new Date(2027, month, 1).getTimezoneOffset();
  expect(offset(0)).not.toBe(offset(6));
});

describe('a week’s dates', () => {
  it('are those of the whole week, whichever of its days comes first', () => {
    for (const day of [11, 12, 13, 14, 15, 16, 17]) {
      expect(dates(at(2027, 1, day), at(2027, 1, 5)), String(day)).toBe('Jan 11 – 17');
    }
    expect(dates(at(2027, 1, 30), at(2027, 1, 20))).toBe('Jan 25 – 31');
    expect(dates(at(2027, 3, 3), at(2027, 2, 20))).toBe('Mar 1 – 7');
  });

  it('begin on the first day the card is set to', () => {
    const sunday = { first_day_of_week: 'sunday' } as const;
    expect(dates(at(2027, 1, 13), at(2027, 1, 5), sunday)).toBe('Jan 10 – 16');
    expect(dates(at(2027, 1, 10), at(2027, 1, 5), sunday)).toBe('Jan 10 – 16');
  });

  it('have seven days in the weeks the clocks change', () => {
    // Europe and the Azores, New York, and Sydney both ways.
    expect(dates(at(2027, 3, 28), at(2027, 3, 1))).toBe('Mar 22 – 28');
    expect(dates(at(2027, 3, 29), at(2027, 3, 1))).toBe('Mar 29 – Apr 4');
    expect(dates(at(2027, 3, 14), at(2027, 3, 1))).toBe('Mar 8 – 14');
    expect(dates(at(2027, 10, 31), at(2027, 10, 1))).toBe('Oct 25 – 31');
    expect(dates(at(2027, 11, 7), at(2027, 11, 1))).toBe('Nov 1 – 7');
    expect(dates(at(2027, 10, 3), at(2027, 9, 1))).toBe('Sep 27 – Oct 3');
  });

  it('say the year once, where a new one begins', () => {
    const december = at(2026, 12, 20);
    expect(dates(at(2026, 12, 29), december)).toBe('Dec 28 – Jan 3, 2027');
    expect(dates(at(2027, 1, 4), at(2027, 1, 2))).toBe('Jan 4 – 10');
    // The first week drawn in it, where that one had nothing on it.
    expect(dates(at(2027, 1, 6), december)).toBe('Jan 4 – 10, 2027');
    expect(dates(at(2029, 5, 8), december)).toBe('May 7 – 13, 2029');
  });

  it('are held to today where the card begins', () => {
    expect(dates(at(2026, 12, 14))).toBe('Dec 14 – 20');
    expect(dates(at(2026, 12, 29))).toBe('Dec 28 – Jan 3, 2027');
    vi.setSystemTime(new Date(2027, 0, 2, 12));
    expect(dates(at(2027, 1, 2))).toBe('Dec 28 – Jan 3');
  });

  it('end with the year where the numbers begin anew on January 1', () => {
    const simple = { show_week_numbers: 'simple' } as const;
    expect(dates(at(2026, 12, 29), at(2026, 12, 20), simple)).toBe('Dec 28 – 31');
    expect(dates(at(2027, 1, 2), at(2026, 12, 29), simple)).toBe('Jan 1 – 3, 2027');
  });

  it('are written as the language writes them', () => {
    expect(dates(at(2027, 1, 13), at(2027, 1, 5), {}, 'de')).toBe('11.–17. Jan.');
  });
});

describe('over the days of a List', () => {
  const SPARSE = ['2026-12-29', '2027-01-02', '2027-01-13', '2027-01-31', '2027-02-01'];

  it('stand over the last day of each in a list read latest first', () => {
    vi.setSystemTime(new Date(2027, 1, 2, 12));
    const days = ['2026-12-23', ...SPARSE];
    const own = { week_separator_label: true, show_empty_days: false };
    const backward = { ...own, event_order: 'latest_first' } as const;
    expect(drawn(days, { list: backward, show_past_events: true })).toEqual([
      ['Feb 1 – 7', '2027-02-01'],
      ['Jan 25 – 31', '2027-01-31'],
      ['Jan 11 – 17', '2027-01-13'],
      ['Dec 28 – Jan 3', '2027-01-02'],
      ['Dec 21 – 27, 2026', '2026-12-23'],
    ]);
  });

  it('stand over the first day of each week, those left out between them told by the dates', () => {
    expect(drawn(SPARSE)).toEqual([
      ['Dec 28 – Jan 3, 2027', '2026-12-29'],
      ['Jan 11 – 17', '2027-01-13'],
      ['Jan 25 – 31', '2027-01-31'],
      ['Feb 1 – 7', '2027-02-01'],
    ]);
  });

  it('tell the same week of another year', () => {
    // Weeks 1 of 2027 and of 2028, whose number says nothing new.
    const weeks = drawn(['2027-01-06', '2028-01-05'], { days_to_show: 400 });
    expect(weeks.map(([over]) => over)).toEqual(['Jan 4 – 10, 2027', 'Jan 3 – 9, 2028']);
  });

  it('follow the week’s number in its row, and the month’s name where it is asked for', () => {
    expect(drawn(SPARSE, { show_week_numbers: 'iso' }).map(([over]) => over)).toEqual([
      '53 Dec 28 – Jan 3, 2027',
      '2 Jan 11 – 17',
      '4 Jan 25 – 31',
      '5 Feb 1 – 7',
    ]);
    const both = drawn(SPARSE, { show_week_numbers: 'iso', month_separator_label: true });
    expect(both.map(([over]) => over)).toEqual([
      '53 Dec 28 – Jan 3, 2027',
      'Jan 2027',
      '2 Jan 11 – 17',
      '4 Jan 25 – 31',
      '5 Feb 2027 Feb 1 – 7',
    ]);
  });
});

it('stand over a week’s days in Day Cards, after its number', () => {
  const week = ['2027-01-29', '2027-01-30', '2027-02-01', '2027-02-02', '2027-02-03'];
  expect(drawn(week, {}, 'column')).toEqual([
    ['Jan 25 – 31, 2027', '1 / span 2'],
    ['Feb 1 – 7', '3 / span 3'],
  ]);
  expect(drawn(week, { show_week_numbers: 'iso' }, 'column')[1]).toEqual([
    '5 Feb 1 – 7',
    '3 / span 3',
  ]);
});
