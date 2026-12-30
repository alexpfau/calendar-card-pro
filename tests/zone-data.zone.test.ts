/**
 * The card's days, read from a time zone other than the browser's (backlog item 900): grouping and
 * splitting in every layout, the window it fetches and `start_date`, week numbers, countdowns,
 * relative times and event times, weather keys, the event boundary, paging and the search window.
 * Each pair of browser zone (the project's) and server zone runs as `helpers/zone-pairs.ts`
 * describes. Names are invented.
 */
import { describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { ANCHORS, SERVER_ZONES, differential } from './helpers/zone-pairs';
import type * as Types from '../src/config/types';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Anna's events around a moment: timed ones across midnights, all-day ones across the change. */
function eventsAround(anchor: number): Types.CalendarEventData[] {
  const utcKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const day = Date.parse(`${utcKey(anchor)}T00:00:00Z`);
  const timed: Array<[number, number, string]> = [
    [-30, 1, 'Yoga'],
    [-3, 1, 'Dinner'],
    [1, 0.75, 'Call'],
    [3.5, 1, 'Late show'],
    [4, 8, 'Night shift'],
    [6, 25, 'Retreat'],
    [26, 1, 'Breakfast'],
    [30, 49, 'Conference'],
  ];
  const allDay: Array<[number, number, string]> = [
    [0, 1, 'Holiday'],
    [1, 3, 'Trip'],
    [-1, 7, 'Fair'],
  ];
  return [
    ...timed.map(([from, hours, summary]) => ({
      summary,
      start: { dateTime: new Date(anchor + from * HOUR).toISOString() },
      end: { dateTime: new Date(anchor + (from + hours) * HOUR).toISOString() },
      _entityId: 'calendar.anna',
    })),
    ...allDay.map(([from, days, summary]) => ({
      summary,
      start: { date: utcKey(day + from * DAY) },
      end: { date: utcKey(day + (from + days) * DAY) },
      _entityId: 'calendar.anna',
    })),
  ] as Types.CalendarEventData[];
}

/** A grouped day as text: its date, and each row's title and bounds. */
function dayText(day: Types.EventsByDay): string {
  const rows = day.events.map(
    (event) =>
      `${event.summary}@${event.start.dateTime ?? event.start.date}-${event.end.dateTime ?? event.end.date}`,
  );
  return `${JSON.stringify(day.timestamp)} ${rows.join(',')}`;
}

describe.each(SERVER_ZONES)('server zone %s', (server) => {
  it('groups, splits and windows days as a browser in that zone does', async () => {
    const { expected, actual } = await differential(server, async () => {
      const { getLocalDateKey } = await import('../src/utils/dates');
      const Events = await import('../src/utils/events');
      // The suite's memoization mock holds its original zone module across both runs.
      const { startDateKeyPart } =
        await vi.importActual<typeof import('../src/utils/helpers')>('../src/utils/helpers');
      const StartDate = await import('../src/utils/start-date');
      const out: string[] = [];
      vi.useFakeTimers();
      try {
        for (const anchor of ANCHORS) {
          const now = Date.parse(anchor);
          vi.setSystemTime(now);
          const events = eventsAround(now);
          for (const view of ['list', 'column', 'grid', 'month'] as const) {
            for (const split of [false, true]) {
              const config = buildConfig({
                entities: ['calendar.anna'],
                days_to_show: 5,
                show_empty_days: true,
                split_multiday_events: split,
                show_past_events: true,
              });
              const processed = Events.processEvents(events, config);
              const days = Events.groupEventsByDay(processed, config, true, 'en', view);
              out.push(`${anchor} ${view} ${split} ${days.map(dayText).join(' | ')}`);
              out.push(`boundary ${Events.nextEventBoundary(processed, now, config)}`);
            }
          }
          for (const start of [
            undefined,
            'today',
            'today+2',
            'start_of_week',
            'start_of_week+1w',
            'friday',
            'today-friday',
            '2026-03-29',
          ]) {
            const window = StartDate.getTimeWindow(7, start, 1, new Date(now));
            out.push(`${start} ${window.start.toISOString()} ${window.end.toISOString()}`);
          }
        }
      } finally {
        vi.useRealTimers();
      }
      const timestamp = '2026-03-16T00:30:00+02:00';
      expect(startDateKeyPart(timestamp)).toBe(
        getLocalDateKey(StartDate.getTimeWindow(7, timestamp, 1).start),
      );
      return out;
    });
    expect(actual).toEqual(expected);
  });

  it('says a popover’s day and times as a browser in that zone does', async () => {
    const { expected, actual } = await differential(server, async () => {
      const { spanParts } = await import('../src/interaction/popover-model');
      const out: string[] = [];
      for (const anchor of ANCHORS) {
        const now = new Date(anchor);
        const clock = {
          language: 'en',
          hour24: true,
          twoDigitHours: false,
          now,
          separator: ', ',
        };
        for (let hour = -30; hour <= 54; hour += 3) {
          const start = new Date(now.getTime() + hour * HOUR);
          for (const length of [1, 26]) {
            const end = new Date(start.getTime() + length * HOUR);
            out.push(spanParts({ allDay: false, start, end }, clock).join(''));
          }
        }
      }
      return out;
    });
    expect(actual).toEqual(expected);
    expect(actual.some((text) => text.startsWith('Today, '))).toBe(true);
  });

  it('counts down, words relative times and reads weeks and weather as a browser in that zone does', async () => {
    const { expected, actual } = await differential(server, async ({ Zone }) => {
      const Dates = await import('../src/utils/dates');
      const Format = await import('../src/utils/format');
      const Events = await import('../src/utils/events');
      const Weather = await import('../src/utils/weather');
      const out: string[] = [];
      vi.useFakeTimers();
      try {
        for (const anchor of ANCHORS) {
          const now = Date.parse(anchor);
          vi.setSystemTime(now);
          const config = buildConfig({ entities: ['calendar.anna'], show_week_numbers: 'iso' });
          for (const event of eventsAround(now)) {
            const withConfig = { ...event, _matchedConfig: { entity: 'calendar.anna' } };
            out.push(
              [
                event.summary,
                Format.getCountdownString(withConfig, 'en', {}),
                Format.getCountUpString(withConfig, 'en', {}),
                Format.formatEventTime(withConfig, config, 'en'),
                Format.isMultiDayAllDayEvent(withConfig),
              ].join(' | '),
            );
          }
          for (const offset of [-40, -2, 5, 30, 24 * 46, 24 * 400]) {
            const date = new Date(now + offset * HOUR);
            out.push(
              [
                Format.getISOWeekNumber(date),
                Format.getSimpleWeekNumber(date, 1),
                Events.calculateWeekNumberWithMajorityRule(date, config, 1),
                Format.formatTime(date, true, false, 'en'),
                Format.formatTime(date, false, false, 'en'),
                Format.formatTimeLeft(date, new Date(now), 'en'),
              ].join(' | '),
            );
          }
          // Forecasts keyed by each hour's wall clock and each day, as the card keys them.
          const hourly: Record<string, Types.WeatherData> = {};
          const daily: Record<string, Types.WeatherData> = {};
          for (let i = -12; i < 60; i++) {
            const at = new Date(now + i * HOUR);
            const data = { condition: `c${i}`, temperature: i } as unknown as Types.WeatherData;
            hourly[`${Dates.getLocalDateKey(at)}_${String(Zone.hours(at)).padStart(2, '0')}`] =
              data;
            daily[Dates.getLocalDateKey(at)] ??= data;
          }
          for (const event of eventsAround(now)) {
            out.push(
              [
                JSON.stringify(Weather.findForecastForEvent(event, hourly, daily, true)),
                JSON.stringify(Weather.findDailyForecast(new Date(now + 20 * HOUR), daily)),
              ].join(' | '),
            );
          }
        }
      } finally {
        vi.useRealTimers();
      }
      return out;
    });
    expect(actual).toEqual(expected);
  });

  it('words relative times on the zone’s calendar, across a month end', async () => {
    const { expected, actual } = await differential(server, async () => {
      const { getRelativeTimeString } = await import('../src/translations/dayjs');
      const pairs: Array<[string, string]> = [
        ['2024-01-14T12:00:00Z', '2024-02-29T12:00:00Z'],
        ['2024-01-14T12:00:00Z', '2024-01-31T23:30:00Z'],
        ['2024-01-14T12:00:00Z', '2025-01-14T11:00:00Z'],
        // A year and a half, and the days and hours either side of each zone's changes.
        ['2026-01-01T05:00:00Z', '2027-07-01T04:00:00Z'],
        ...ANCHORS.flatMap((anchor): Array<[string, string]> =>
          [-50, -26, -23, -21.5, -1, 1, 21.5, 23, 26, 50].map((hours) => [
            anchor,
            new Date(Date.parse(anchor) + hours * 3_600_000).toISOString(),
          ]),
        ),
      ];
      return pairs.map(([from, to]) => getRelativeTimeString(new Date(to), 'en', new Date(from)));
    });
    expect(actual).toEqual(expected);
  });
});
