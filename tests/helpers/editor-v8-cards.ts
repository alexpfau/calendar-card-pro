/** Cards written in v8's shape by hand, with lines no page of the editor shows yet. */
import type { Raw } from './v8-cards';

const profiles = [
  { id: 'anna', name: 'Anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] },
  { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
];
const card = (rest: Raw): Raw => ({
  type: 'custom:calendar-card-pro-dev',
  config_version: 8,
  profiles,
  toolbar: { show: true },
  ...rest,
});

export const V8_HAND: ReadonlyArray<Raw> = [
  card({ agenda: { event_gap: '9px', list: { event_gap: '4px' } } }),
  card({ agenda: { mode: 'day_cards', modes: ['list', 'day_cards'], summary: { lines: 2 } } }),
  card({
    view: 'agenda',
    agenda: { mode: 'summary', compact_events_to_show: 3, list: { columns: 2, scroll: 'off' } },
  }),
  card({ agenda: { mode: 'summary', summary: { scroll: 'off' } }, card_height: '600px' }),
  card({
    view: 'agenda',
    agenda: { list: { compact_events_to_show: 3 }, compact_events_to_show: 9 },
  }),
  card({
    agenda: {
      mode: 'column_list',
      list: { card_height: 'auto', event_gap: '5px' },
      column_list: { card_height: '600px', column_width: '300px', scroll: 'off' },
    },
    overlay: { agenda: { mode: 'list', column_list: { column_width: '22em' } } },
  }),
  // As a test build wrote it.
  card({
    agenda: {
      list: { columns: 2, scroll: 'off', card_height: '600px', narrow_card_height: 'auto' },
    },
    overlay: { agenda: { list: { columns: 'auto' } } },
  }),
  card({
    agenda: { mode: 'day_cards', day_cards: { arrange: 'two_rows', min_day_width: 160 } },
    overlay: { agenda: { day_cards: { arrange: 'strip' } } },
  }),
  card({
    view: 'year',
    year: { mode: 'dates', sources: ['calendar.anna'] },
    narrow: { below: 500 },
  }),
  card({
    views: ['todos', 'month', 'year', 'agenda'],
    view: 'todos',
    agenda: { modes: ['day_cards'] },
  }),
  card({ views: ['agenda', 'time_grid', 'month', 'year'] }),
  card({ views: ['agenda', 'nonsense'], overlay: { views: ['agenda', 'month'] } }),
  card({
    view: 'time_grid',
    time_grid: {
      mode: 'day',
      lanes_switch: false,
      hour_height: '44px',
      day: { hour_height: '56px' },
      days: { min_day_width: 100, hour_height: '40px' },
    },
  }),
  card({
    month: {
      mode: 'weeks',
      scroll: 'on',
      event_gap: '2px',
      weeks: { count: 4, event_gap: '3px' },
      full_month: { event_gap: '1px' },
      day_list: { narrow_card_height: '300px', narrow_scroll: 'off' },
    },
  }),
  card({
    agenda: { weather: { position: 'date', date: { icon_size: '20px' } } },
    weather_entity: 'weather.home',
  }),
  card({
    agenda: { mode: 'day_cards', event_gap: '5px' },
    overlay: {
      view: 'agenda',
      days_to_show: 5,
      agenda: { event_gap: '6px', list: { time_font_size: '11px' } },
      month: { mode: 'weeks' },
      time_grid: { days: { min_day_width: 90 } },
    },
  }),
  card({ event_font_size: '14px', show_empty_days: false, now_next: true }),
  card({ view: 'month', month: { mode: 'weeks', modes: ['weeks'], weeks: { count: 3 } } }),
  card({
    view: 'month',
    month: { mode: 'day_list', scroll: 'off', day_list: { event_gap: '4px' } },
  }),
  // A bare `on`, which YAML reads as a boolean.
  card({ view: 'month', month: { scroll: true }, overlay: { month: { mode: 'day_list' } } }),
  card({ month: { modes: ['full_month', 'day_list'] }, overlay: { month: { mode: 'weeks' } } }),
  card({
    view: 'time_grid',
    time_grid: { mode: 'day', day: { days_to_show: 2 }, days: { days_to_show: 5 } },
  }),
  // Empty lines that say something: List without Agenda's forecast, a mode's default over a line.
  card({
    weather_entity: 'weather.home',
    agenda: { weather: { position: 'date' }, list: { weather: {} } },
  }),
  card({
    view: 'time_grid',
    time_grid: { mode: 'day', hour_height: '66px', day: { hour_height: null } },
  }),
  card({
    view: 'month',
    month: { mode: 'weeks', cell_event_font_size: '18px', weeks: { cell_event_font_size: null } },
  }),
  // The small month reads the Day List's lines, on a Full Month card too, and not its mode's.
  card({
    view: 'month',
    month: { event_gap: '5px', day_list: { event_gap: '1px', narrow_card_height: '300px' } },
  }),
  card({
    view: 'month',
    month: {
      mode: 'weeks',
      weeks: { count: 3, event_gap: '7px' },
      full_month: { event_gap: '2px' },
    },
  }),
  card({ event_gap: null, event_background_opacity: 20, show_week_numbers: '' }),
  card({ event_gap: null, overlay: { view: 'agenda', event_background_opacity: 0 } }),
  card({ overlay: { view: 'year' } }),
  card({ agenda: { modes: ['list'] }, overlay: { event_gap: '3px' } }),
  // Going on to the next day, for both of Grid's modes and otherwise for one.
  card({
    view: 'time_grid',
    time_grid: { end_time: '21:00', next_day_at: 'end_time', day: { next_day_at: '18:00' } },
  }),
  card({ agenda: 'orange', time_grid: null, month: { min_day_width: 90 } }),
  card({ agenda: {}, overlay: {} }),
];
