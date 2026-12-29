/**
 * Cards written the way people write them, against v7.3's frozen reader: a forecast with its colors,
 * a block emptied for full size, a line that only says what the default is. Each needs a step of the
 * upgrade no card in the docs does (`tests/v8-oracle.test.ts` runs those).
 */
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import * as v8 from './helpers/v8-candidate';
import type { Raw } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { compare, report } from '../scripts/v7-oracle/comparison.mjs';
import { composeFullSize } from '../src/config/v8/overlay';
import { shapeOf } from '../src/config/v8/shape';

/** Each card, apart from its calendar and its toolbar. */
const YAML = `
# --- the forecast: another in full size, whole
- time_grid: { weather: { date: { color: red } } }
  overlay: { weather: { entity: weather.home } }
- weather_entity: weather.home
  time_grid: { weather: { position: both, date: { color: red }, event: { color: blue, font_size: 10px } } }
  overlay: { weather: { entity: weather.lake } }
- weather_entity: weather.home
  list: { weather: { position: event, event: { color: green, show_temp: false } } }
  column: { weather: { position: event, event: { color: green, show_temp: false } } }
  overlay: { view: column, column: { weather: null } }
- weather: { entity: weather.home, position: both, date: { color: red }, event: { color: blue } }
  month: { weather: { position: event } }
  overlay: { weather: null, weather_entity: weather.lake }
- weather: { entity: weather.home }
  time_grid: { weather: { position: both } }
  overlay: { weather: null }
- weather: { entity: weather.home, date: { color: red } }
  list: { weather: { position: date } }
  overlay: { view: list, weather: null, weather_entity: weather.home }
- weather: { entity: weather.home, date: { icon_size: 20px } }
  overlay: { weather: { event: { color: orange }, position: both } }
- weather_entity: weather.home
  month: { weather: { position: event, event: { color: red } } }
  overlay: { view: month, month: { weather: { event: { show_conditions: false } } } }
- weather_entity: weather.home
  column: { weather: { position: date, date: { color: red } } }
  overlay: { view: column, column: null }

# --- a block, or a line, emptied for full size
- todo_lists: [todo.anna]
  today_indicator: dot
  list: { today_indicator_position: 10% 30% }
  overlay: { view: list, list: null }
- todo_lists: [todo.anna]
  today_indicator: pulse
  today_indicator_position: 20% 20%
  list: { today_indicator_position: 10% 30% }
  overlay: { view: list, list: }
- now_color: ''
  column: { now_color: red }
  overlay: { view: column, column: { now_color: '' } }
- now_color:
  list: { now_color: red }
  column: { now_color: red }
  overlay: { view: column, column: null }
- column: { min_days_to_show: 3 }
  overlay: { view: column, column: null }
- time_grid: { min_days_to_show: 3, min_day_width: 90, min_days_fallback: cramp }
  overlay: { time_grid: null }
- past_event_opacity: 80
  list: { past_event_opacity: 30 }
  column: { past_event_opacity: 30 }
  overlay: { view: column, column: null }
- min_lane_width: 90
  time_grid: { min_lane_width: 50, lanes: true }
  overlay: { time_grid: null }
- countdown_max_days: 30
  show_countdown: true
  list: { countdown_max_days: 7 }
  column: { countdown_max_days: 7 }
  overlay: { view: list, list: { countdown_max_days: } }
- todo_lists: [todo.anna]
  day_line: true
  list: { day_line: false }
  overlay: { view: list, list: null }
- todo_lists: [todo.anna]
  date_vertical_alignment:
  event_gap:
  event_background_opacity: 20
  list: { date_vertical_alignment: bottom, event_gap: 9px }
  overlay: { view: list, list: null }
- card_height: 500px
  compact_card_height: 300px
  list: { compact_card_height: auto }
  overlay: { view: list, list: { compact_events_to_show: 3 } }
- month: { event_gap: 2px, start: week, weeks: 3 }
  overlay: { view: month, month: null }
- event_gap: 9px
  list: { event_gap: }
  overlay: { view: list }

# --- a wall, a phone, a kitchen
- view: grid
  days_to_show: 5
  event_font_size: 15px
  time_grid: { start_time: '07:00', end_time: '21:00', lanes: true, weather: { position: date } }
  weather_entity: weather.home
  toolbar: { view_switcher_layouts: [grid, month] }
  tap_action: { action: overlay }
  overlay: { view: month, size: screen }
- view: todos
  todo_lists: [todo.anna, { entity: todo.shopping, name: Shopping }]
  toolbar: { view_switcher_layouts: [month, todos, list] }
  overlay: { view: list, days_to_show: 14 }
- view: column
  days_to_show: 7
  show_empty_days: false
  column: { min_day_width: 140, day_header_gap: 4px }
  list: { compact_events_to_show: 4 }
  todos: { view_in: full_size }
  todo_lists: todo.anna
- view: month
  show_week_numbers: iso
  month: { start: week, weeks: 4, narrow_card_height: 420px }
  overlay: { days_to_show: 1 }
- compact_days_to_show: 2
  list: { days_to_show: 14, event_color: accent }
  column: { days_to_show: 14, event_color: accent }
  overlay: { view: list, compact_days_to_show: 5, days_to_show: 1 }
- profiles: [{ id: anna, name: Anna, calendars: [calendar.anna] }]
  entities:
  identities: []
  list: { show_location: false }
`;

/** The changes v8.0 makes on purpose that reach what this reads. */
const ALLOW = [2, 9, 10, 14, 35, 1036, 'E2', 'E4', 'S7'];
const TOOLBAR = { show: true, overlay: true };

const CARDS: Card[] = (parse(YAML) as Raw[]).map((card, at) => ({
  card: {
    ...('entities' in card ? {} : { entities: ['calendar.anna', { entity: 'calendar.ben' }] }),
    ...card,
    toolbar: { ...TOOLBAR, ...card.toolbar },
  },
  from: ['card ' + (at + 1)],
}));

describe('cards as people write them', () => {
  const differs = (candidate: Parameters<typeof compare>[0]) =>
    compare(candidate, CARDS, { allow: ALLOW, memory: false });

  it('draw what they drew, on the dashboard and full size', () => {
    const result = differs(v8);
    expect(result.compared).toBe(CARDS.length);
    expect(result.differences.length === 0 ? '' : report(result, CARDS)).toBe('');
  });

  it('and are v8’s once saved, all of them', () => {
    for (const { card } of CARDS) {
      const saved = v8.migrate(card);
      expect([card, shapeOf(saved)]).toEqual([card, 'v8']);
      expect(v8.migrate(JSON.parse(JSON.stringify(saved)) as Raw)).toEqual(saved);
    }
  });

  /** Full size with something changed in how the upgraded card is composed. */
  const spoiled = (spoil: (overlay: Raw) => void) => ({
    ...v8,
    migrate: (raw: Raw) => {
      const config = structuredClone(v8.migrate(raw));
      if (raw.config_version !== 8 && config.overlay) spoil(config.overlay as Raw);
      return config;
    },
  });
  /** Every empty line in a layout's block, taken out or put to something. */
  const empties = (block: Raw, change: (at: Raw, key: string) => void) => {
    for (const [key, value] of Object.entries(block)) {
      if (value === null) change(block, key);
      else if (typeof value === 'object' && !Array.isArray(value)) empties(value, change);
    }
  };

  it.each<[string, (overlay: Raw) => void]>([
    ['what full size takes away stays', (at) => empties(at, (from, key) => delete from[key])],
    [
      'an unwritten option is written as its default',
      (at) => {
        const list = at.agenda;
        if (list?.today_indicator_position === null) list.today_indicator_position = '15% 50%';
      },
    ],
    [
      'a color of the card’s forecast stays',
      ({ time_grid: grid }) => {
        if (grid?.weather?.date) delete grid.weather.date.color;
      },
    ],
  ])('would not where %s', (_name, spoil) => {
    expect(differs(spoiled(spoil)).differences.length).toBeGreaterThan(0);
  });

  it('leave no empty line in what full size draws, where it took one away', () => {
    const card = v8.migrate({
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      column: { min_days_to_show: 3 },
      overlay: { column: null },
    });
    expect(composeFullSize(card).agenda).toEqual({ day_cards: {} });
  });
});
