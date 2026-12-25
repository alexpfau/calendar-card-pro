import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';

/**
 * Fixtures and helpers for the list-view DOM equality gate (`tests/list-dom.test.ts`).
 *
 * Kept separate from the test so that the shared leaf renderers and the column view can
 * reuse exactly the same event data. The whole point of the gate is
 * that both views are fed identical input; that only holds if the input has one home.
 */

/**
 * The instant every list-DOM test runs at.
 *
 * The list render is time-dependent — it decides today, weekend and past-event state
 * from the clock — so the same fixture serialized on two different days produces two
 * different DOMs. `vi.setSystemTime(FROZEN_NOW)` holds it still.
 *
 * Chosen deliberately:
 * - **Wednesday**, so "today" is mid-week and neither weekend nor week boundary
 *   styling is silently exercised as the default case.
 * - **Mid-month (17th)**, so it is not a month boundary either. Both boundaries have
 *   their own separators; a frozen instant sitting on one would make that separator
 *   permanently on and its absence permanently untested.
 * - **10:00 UTC**, leaving room either side within the same day for events that are
 *   already past and events still upcoming, without either crossing midnight.
 *
 * Paired with `TZ=UTC` from `vitest.config.mjs`: an instant alone does not determine
 * which local day it falls in, so both are required for a stable result.
 */
export const FROZEN_NOW = new Date('2026-06-17T10:00:00.000Z');

/**
 * Builds a config the same way `setConfig` does, so fixtures exercise the real
 * normalization path rather than a hand-assembled object that happens to look right.
 *
 * Mirrors `calendar-card-pro.ts` `setConfig`: deep-merge over the defaults, then normalize
 * entities and numeric options in that order. The merge has to be the real one — a plain
 * spread here would hand every fixture a `weather:` block stripped of its nested defaults,
 * which is precisely the shape production no longer produces.
 */
export function buildConfig(overrides: Partial<Types.Config> = {}): Types.Config {
  const config = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
    {
      entities: ['calendar.personal'],
      ...overrides,
    } as Record<string, unknown>,
  ) as unknown as Types.Config;

  config.entities = Config.normalizeEntities(config.entities);
  Config.normalizeNumericOptions(config);
  // Unwritten, as in a card's YAML, so the switcher offers every layout: a list in v7's words is one
  // its author wrote, and Year was none of them.
  const { view_switcher_layouts: written, ...toolbar } = config.toolbar ?? {};
  if (overrides.toolbar?.view_switcher_layouts === undefined) config.toolbar = toolbar;
  else config.toolbar = { ...toolbar, view_switcher_layouts: written };
  return config;
}

/** A timed event on a given date, expressed in UTC to match the pinned zone. */
function timed(
  date: string,
  startHour: string,
  endHour: string,
  summary: string,
  extra: Partial<Types.CalendarEventData> = {},
): Types.CalendarEventData {
  return {
    start: { dateTime: `${date}T${startHour}:00.000Z` },
    end: { dateTime: `${date}T${endHour}:00.000Z` },
    summary,
    _entityId: 'calendar.personal',
    ...extra,
  };
}

/** An all-day event. All-day events use `date`, not `dateTime` — that is the branch. */
function allDay(
  startDate: string,
  endDate: string,
  summary: string,
  extra: Partial<Types.CalendarEventData> = {},
): Types.CalendarEventData {
  return {
    start: { date: startDate },
    end: { date: endDate },
    summary,
    _entityId: 'calendar.personal',
    ...extra,
  };
}

/**
 * The gate's event set.
 *
 * Enumerated rather than described, because "the soak fixtures" named no file and a
 * gate that does not say what it covers will pass while missing the branches most
 * likely to regress. Each entry below exists to hold one render branch open:
 *
 * | Fixture              | Branch it pins                                    |
 * | -------------------- | ------------------------------------------------- |
 * | `pastEarlier`        | past-event styling (before FROZEN_NOW, same day)  |
 * | `currentlyRunning`   | an event straddling "now"                          |
 * | `upcomingLater`      | ordinary future event on today                     |
 * | `withLocation`       | the location row, which is separately toggleable   |
 * | `allDaySingle`       | all-day rendering (no time shown)                  |
 * | `multiDay`           | an event spanning day boundaries — the rowspan path |
 * | `tomorrowOnly`       | a day whose events are all future                  |
 */
export const EVENTS: Types.CalendarEventData[] = [
  timed('2026-06-17', '08:00', '09:00', 'Past standup'),
  timed('2026-06-17', '09:30', '11:00', 'Currently running review'),
  timed('2026-06-17', '14:00', '15:00', 'Upcoming one-to-one'),
  timed('2026-06-17', '16:00', '17:00', 'Dentist', { location: '12 High Street' }),
  allDay('2026-06-17', '2026-06-18', 'Public holiday'),
  allDay('2026-06-18', '2026-06-20', 'Conference'),
  timed('2026-06-19', '10:00', '10:30', 'Delivery window'),
];

/**
 * A single timed event, for tests that need a minimal render rather than the full set.
 */
export const SINGLE_EVENT: Types.CalendarEventData[] = [
  timed('2026-06-17', '14:00', '15:00', 'Upcoming one-to-one'),
];

/**
 * Weather forecasts covering the fixture dates.
 *
 * Included because weather is drawn by shared leaves (`renderDateWeather` in `leaves.ts`),
 * and a gate that passes no forecasts leaves it unprotected — `weatherForecasts` is
 * optional, so every weather branch short-circuits to `nothing` and the snapshots would
 * agree perfectly with a broken extraction.
 *
 * Two independent render sites, both pinned:
 * - **daily** → the date column, via `findDailyForecast`, keyed `YYYY-MM-DD`.
 * - **hourly** → individual events, via `findForecastForEvent`, keyed `YYYY-MM-DD_H`
 *   with a **non-padded** hour, and looked up by the event's *local* start hour.
 *
 * `templow` and `uv_index` are populated because `show_low_temp` and `show_uv_index`
 * are opt-in and mutually exclusive at the render site (`show_low_temp` is suppressed
 * when a UV index shows). Absent data would make those branches untestable rather than
 * merely off.
 */
export const WEATHER: Types.WeatherForecasts = {
  daily: {
    '2026-06-17': {
      icon: 'mdi:weather-sunny',
      condition: 'sunny',
      temperature: 24,
      templow: 13,
      uv_index: 7,
      datetime: '2026-06-17T12:00:00.000Z',
    },
    '2026-06-18': {
      icon: 'mdi:weather-partly-cloudy',
      condition: 'partlycloudy',
      temperature: 21,
      templow: 12,
      uv_index: 4,
      datetime: '2026-06-18T12:00:00.000Z',
    },
    '2026-06-19': {
      icon: 'mdi:weather-rainy',
      condition: 'rainy',
      temperature: 17,
      templow: 11,
      uv_index: 2,
      datetime: '2026-06-19T12:00:00.000Z',
    },
  },
  hourly: {
    '2026-06-17_8': hour('2026-06-17T08:00:00.000Z', 'mdi:weather-fog', 'fog', 14, 8),
    '2026-06-17_9': hour('2026-06-17T09:00:00.000Z', 'mdi:weather-cloudy', 'cloudy', 17, 9),
    '2026-06-17_14': hour('2026-06-17T14:00:00.000Z', 'mdi:weather-sunny', 'sunny', 24, 14),
    '2026-06-17_16': hour('2026-06-17T16:00:00.000Z', 'mdi:weather-sunny', 'sunny', 23, 16),
    '2026-06-19_10': hour('2026-06-19T10:00:00.000Z', 'mdi:weather-rainy', 'rainy', 16, 10),
  },
};

/** An hourly forecast entry. Kept terse — only the fields the render site reads. */
function hour(
  datetime: string,
  icon: string,
  condition: string,
  temperature: number,
  h: number,
): Types.WeatherData {
  return { icon, condition, temperature, datetime, hour: h };
}
