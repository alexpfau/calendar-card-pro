/**
 * Which rows Dates lists, and under which month (`src/year/dates-rows.ts`), in zones whose clocks
 * change and in one whose spring day has no midnight.
 */

import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config/config';
import type { CalendarEventData, Config, EntityConfig } from '../src/config/types';
import { processEvents } from '../src/utils/events';
import { listYear } from '../src/year/dates-rows';
import { yearMonths } from '../src/year/months';
import { planYear } from '../src/year/plan';

const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const local = (text: string, h = 12) => {
  const [y, m, d] = text.split('-').map(Number);
  return new Date(y, m - 1, d, h);
};
/** An all-day event from a date, over so many days. */
const day = (summary: string, from: string, days = 1, entity = 'calendar.family') => {
  const end = local(from);
  end.setDate(end.getDate() + days);
  return {
    summary,
    _entityId: entity,
    start: { date: from },
    end: { date: key(end) },
  } as CalendarEventData;
};

const list = (
  events: CalendarEventData[],
  {
    now = '2026-12-25',
    hour = 14,
    start = 'current' as unknown,
    turned = 0,
    once = false as Config['filter_duplicates'],
    unfolded = [] as string[],
  } = {},
  entities: Array<string | Partial<EntityConfig>> = ['calendar.family', 'calendar.office'],
) => {
  const config = { ...DEFAULT_CONFIG, entities, filter_duplicates: once } as Config;
  const at = local(now, hour);
  const months = yearMonths(start, at, turned);
  const plan = planYear(months, processEvents(events, config), { config, language: 'en' });
  return listYear(plan, at, { config, unfolded: new Set(unfolded) });
};
/** Every row in a few words, by month. */
const said = (...given: Parameters<typeof list>) =>
  list(...given).months.map(
    ({ month, rows }) =>
      `${month.year}-${pad(month.month + 1)}: ` +
      rows
        .map(
          ({ event, from, first, days, since, today, over }) =>
            `${from} ${event.summary}${days > 1 ? ` ${key(first)}+${days}` : ''}` +
            `${since ? ' since' : ''}${today ? ' today' : ''}${over ? ' over' : ''}`,
        )
        .join(', '),
  );

it('runs under a zone whose clocks change', () => {
  const offset = (month: number) => new Date(2027, month, 15).getTimezoneOffset();
  expect(offset(0)).not.toBe(offset(6));
});

describe('a year as a list', () => {
  it('has a row for each event, and leaves out months without one', () => {
    expect(said([day('Trip', '2027-03-05', 3), day('Bins', '2027-03-04')])).toEqual([
      '2027-03: 4 Bins, 5 Trip 2027-03-05+3',
    ]);
  });

  const weekly = Array.from({ length: 40 }, (_, at) => {
    const on = local('2026-12-21');
    on.setDate(on.getDate() + 7 * at);
    return day('Office day', key(on));
  });

  it('has a row for every date of what repeats where it holds nothing else', () => {
    const { months, earlier } = list(weekly);
    expect(months.flatMap(({ rows }) => rows)).toHaveLength(40);
    expect([months.flatMap(({ often }) => often), earlier]).toEqual([[], 1]);
  });

  it('gathers what repeats at the end of its month, and counts what of it is over', () => {
    const events = [...weekly, day('Trip', '2026-12-29', 2), day('Leo', '2027-02-10')];
    const { months, earlier } = list(events);
    const often = months.map((each) => each.often.map(({ from }) => from));
    expect(often.slice(0, 3)).toEqual([
      [21, 28],
      [4, 11, 18, 25],
      [1, 8, 15, 22],
    ]);
    expect([often.flat().length, earlier]).toEqual([40, 1]);
    expect(list(events, { unfolded: ['2026-12'] }).earlier).toBe(1);
    expect(said(events).slice(0, 3)).toEqual([
      '2026-12: 29 Trip 2026-12-29+2',
      '2027-01: ',
      '2027-02: 10 Leo',
    ]);
    // Unfolded they follow the month's own rows.
    expect(said(events, { unfolded: ['2027-2'] })[2]).toBe(
      '2027-02: 10 Leo, 1 Office day, 8 Office day, 15 Office day, 22 Office day',
    );
  });

  it('names what runs into a month first in it, over the turn of the year too', () => {
    expect(said([day('Winter break', '2026-12-27', 15), day('New Year', '2027-01-01')])).toEqual([
      '2026-12: 27 Winter break 2026-12-27+15',
      '2027-01: 1 Winter break 2026-12-27+15 since, 1 New Year',
    ]);
  });

  it('counts an event’s days over a change of clocks', () => {
    const [march] = list([day('Spring trip', '2027-03-12', 20)]).months;
    expect(march.rows[0].days).toBe(20);
    const timed = {
      summary: 'Night train',
      _entityId: 'calendar.family',
      start: { dateTime: local('2027-03-27', 22).toISOString() },
      end: { dateTime: local('2027-03-29', 6).toISOString() },
    } as CalendarEventData;
    expect(said([timed])).toEqual(['2027-03: 27 Night train 2027-03-27+3']);
  });

  it('lists an event once a month that days of the week break into runs', () => {
    expect(
      said([day('Course', '2027-02-01', 26)], {}, [
        { entity: 'calendar.family', days_of_week: 'weekdays' },
      ]),
    ).toEqual(['2027-02: 1 Course 2027-02-01+26']);
  });

  it('is on the days its calendar draws it on, and opens the next of those', () => {
    const weekdays = [{ entity: 'calendar.family', days_of_week: 'weekdays' as const }];
    const on = (now: string, course = day('Course', '2026-12-24', 7)) => {
      const { months, earlier } = list([course], { now }, weekdays);
      const [{ today, opens, over }] = months[0].rows;
      return { today, opens, over, earlier };
    };
    // Thursday to Wednesday, read on the Friday, the Saturday, the Sunday and the day after.
    expect(on('2026-12-25')).toEqual({ today: true, opens: 25, over: false, earlier: 0 });
    expect(on('2026-12-26')).toEqual({ today: false, opens: 28, over: false, earlier: 0 });
    expect(on('2026-12-31')).toEqual({ today: false, opens: 24, over: true, earlier: 1 });
    // Thursday to Sunday has no day left on its Saturday.
    const short = day('Course', '2026-12-24', 4);
    expect(on('2026-12-26', short)).toEqual({ today: false, opens: 24, over: true, earlier: 1 });
  });

  it('is one row where the calendars that share it change from day to day', () => {
    const joint = (entity: string) => day('Joint', '2026-12-24', 12, entity);
    const events = [joint('calendar.family'), joint('calendar.office')];
    const shared = (first: Partial<EntityConfig>, second: Partial<EntityConfig>) =>
      list(events, { now: '2026-12-26', once: true }, [
        { entity: 'calendar.family', ...first },
        { entity: 'calendar.office', ...second },
      ]).months.map(({ rows }) =>
        rows.map(({ event, today, key }) => [event._mergedFrom?.length, today, key]),
      );
    const weekdays = { days_of_week: 'weekdays' } as const;
    for (const months of [shared(weekdays, {}), shared({}, weekdays), shared({}, {})]) {
      // The 26th is a Saturday, and the 1st a Friday: one row a month, as one event in both.
      expect(months).toEqual([[[2, true, months[0][0][2]]], [[2, false, months[0][0][2]]]]);
    }
  });

  it('names every calendar that shares an event, and every place, in the card’s order', () => {
    const ids = ['calendar.anna', 'calendar.ben', 'calendar.clara'];
    const shared = (from: string, once: Config['filter_duplicates'], halls = [1, 2, 3]) => {
      const events = ids.map((id, at) => ({
        ...day('Joint', from, 12, id),
        location: `Hall ${halls[at]}`,
      }));
      const { months } = list(events, { now: '2026-12-22', once }, [
        { entity: ids[0], days_of_week: 'weekdays' },
        { entity: ids[1] },
        { entity: ids[2], days_of_week: 'weekends' },
      ]);
      return months.map(({ rows }) =>
        rows.map(({ event }) => [
          event._entityId,
          event._mergedFrom?.map(({ entityId, copy }) => [entityId, copy?._entityId]),
          event._mergedLocations?.map(({ entityId, location }) => `${entityId} ${location}`),
        ]),
      );
    };
    const all = ids.map((id) => [id, id]);
    const places = ids.map((id, at) => `${id} Hall ${at + 1}`);
    // From a Thursday the weekdays' calendar comes first, from a Saturday the weekends' one.
    for (const from of ['2026-12-24', '2026-12-26']) {
      expect(shared(from, 'merge_locations')).toEqual([
        [[ids[0], all, places]],
        [[ids[0], all, places]],
      ]);
      expect(shared(from, true, [1, 1, 1])[0]).toEqual([[ids[0], all, undefined]]);
    }
  });

  it('is over at the year’s end once no day it is drawn on is left, in the next year either', () => {
    // Friday, Dec 30, read on the Saturday: to Saturday, to Sunday, to Monday.
    const events = [2, 3, 4].map((days) => day(`${days} days`, '2022-12-30', days));
    const { months, earlier } = list(events, { now: '2022-12-31', start: 'january' }, [
      { entity: 'calendar.family', days_of_week: 'weekdays' },
    ]);
    expect(earlier).toBe(2);
    expect(months[0].rows.filter(({ over }) => !over).map(({ days }) => days)).toEqual([4]);
  });

  it('keeps two copies of an event that two entries draw', () => {
    const entities = [
      { entity: 'calendar.family', label: 'A' },
      { entity: 'calendar.family', label: 'B' },
    ];
    const { months } = list([day('Trip', '2027-02-01', 3)], {}, entities);
    const keys = months.flatMap(({ rows }) => rows.map((row) => row.key));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('what is over', () => {
  const events = [
    day('Before', '2026-12-02'),
    day('Yesterday', '2026-12-24'),
    day('Break', '2026-12-23', 15),
    day('Christmas', '2026-12-25'),
    day('Later', '2026-12-28'),
  ];

  it('is told from what is on today and what is to come', () => {
    expect(said(events)[0]).toBe(
      '2026-12: 2 Before over, 23 Break 2026-12-23+15 today, 24 Yesterday over, ' +
        '25 Christmas today, 28 Later',
    );
    expect(list(events).earlier).toBe(2);
  });

  it('begins with midnight, not with an hour', () => {
    expect(said([day('Christmas', '2026-12-25')], { hour: 23 })).toEqual([
      '2026-12: 25 Christmas today',
    ]);
    expect(said([day('Christmas', '2026-12-25')], { now: '2026-12-26', hour: 0 })).toEqual([
      '2026-12: 25 Christmas over',
    ]);
  });

  it('holds nothing that still runs: that stands under today’s month alone', () => {
    const school = { now: '2026-12-25', start: 8 };
    expect(
      said([day('Exchange', '2026-10-05', 100), day('Trip', '2026-10-01', 3)], school),
    ).toEqual([
      '2026-10: 1 Trip 2026-10-01+3 over',
      '2026-12: 1 Exchange 2026-10-05+100 since today',
      '2027-01: 1 Exchange 2026-10-05+100 since',
    ]);
  });

  it('counts an event once that two months name', () => {
    const { earlier } = list([day('Trip', '2026-10-28', 8)], { start: 8 });
    expect(earlier).toBe(1);
  });

  it('is not folded away in another year than today’s', () => {
    const { current, earlier, months } = list([day('Trip', '2026-03-01', 3)], { turned: -1 });
    expect({ current, earlier, rows: months.length }).toEqual({
      current: false,
      earlier: 0,
      rows: 1,
    });
  });
});

it('keeps a row’s key through a reload, and gives a moved event another', () => {
  const keys = (from: string) =>
    list([day('Trip', from, 3)]).months.flatMap(({ rows }) => rows.map((row) => row.key));
  expect(keys('2027-02-01')).toEqual(keys('2027-02-01'));
  expect(keys('2027-02-01')).not.toEqual(keys('2027-02-02'));
});
