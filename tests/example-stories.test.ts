/**
 * Every Example Stories card uses only options the card has, in the place the card reads them.
 *
 * The stories are the pages readers copy whole, and nothing else checks their option names:
 * `check:docs` verifies a card example's structure, not its keys, and the card itself ignores
 * an unknown key without a word. So a misspelled option, a key under the wrong view block, or
 * a per-calendar option that `normalizeEntities` drops would ship in a copy-paste card that
 * renders, looks plausible, and silently does less than its page says.
 *
 * The stories are written in v8's shape, whose layouts the card's own report checks
 * (`src/config/v8/report.ts`), over every line as the page has it; a line v8 gave a new place is
 * one too, though the card still reads it. A card in v7's shape is held to v7's blocks.
 *
 * Each rule reconciles against the code's own tables rather than a list kept here, so a new
 * option is covered the day it lands. A planted card runs first and must trip every rule, so a
 * clean page means the rules ran rather than that they could not fire.
 */
import { describe, expect, it } from 'vitest';

import { STORY_GUIDES, readGuideCard } from './guide-config';
import { type Card, problems } from './helpers/card-problems';
import { PROFILES_CONFIG_VERSION } from '../src/config/migrate';
import { overlayConfig } from '../src/config/overlay';
import { flattenProfiles } from '../src/config/profiles';
import { composeFullSize } from '../src/config/v8/overlay';
import { V8_CONFIG_VERSION } from '../src/config/v8/shape';
import { normalizeTodoLists } from '../src/todos/config';

/** Whether a tap, a hold or the toolbar's button opens the card full size. */
function opensFullSize(card: Card): boolean {
  const opens = (action: unknown) => (action as Card | undefined)?.action === 'overlay';
  return (
    (card.toolbar as Card | undefined)?.overlay === true ||
    opens(card.tap_action) ||
    opens(card.hold_action)
  );
}

describe('the Example Stories cards', () => {
  it('trips every rule on a card planted in v8’s shape', () => {
    const base = { type: 'custom:calendar-card-pro', config_version: V8_CONFIG_VERSION };
    const profiles = [{ id: 'anna', calendars: ['calendar.anna'] }];
    expect(problems({ ...base, profiles, agenda: { mode: 'column_list' } })).toEqual([]);
    // Read as a test build wrote it.
    expect(problems({ ...base, profiles, agenda: { list: { columns: 'auto' } } })).toEqual([]);

    // A line v7 wrote elsewhere, each on its own.
    const moved: Card[] = [
      { view: 'list' },
      { list: { days_to_show: 3 } },
      { column: { lanes: true } },
      { month: { start: 'week' } },
      { time_grid: { min_days_to_show: 3 } },
      { todos: { view_in: 'full_size' } },
      { toolbar: { view_switcher_layouts: ['list'] } },
      { overlay: { view: 'grid' } },
      { entities: ['calendar.anna'] },
    ];
    for (const lines of moved) {
      expect(problems({ ...base, ...lines }), JSON.stringify(lines)).toContain(
        'a line v8 has a new place for',
      );
    }

    // A name nobody knows, or one in a place that does not read it.
    const wrong: ReadonlyArray<readonly [Card, string]> = [
      [{ tint: 'red' }, 'unknown tint'],
      [{ toolbar: { labels: true } }, 'unknown toolbar.labels'],
      [{ agenda: { tint: 'red' } }, 'agenda.tint'],
      [{ agenda: { list: { start_time: '07:00' } } }, 'agenda.list.start_time'],
      [{ agenda: { mode: 'column' } }, 'agenda.mode'],
      [{ agenda: { modes: ['column'] } }, 'agenda.modes'],
      [{ agenda: { weather: { date: { show_low: true } } } }, 'agenda.weather.date.show_low'],
      [
        { time_grid: { days: { weather: { entity: 'weather.home' } } } },
        'time_grid.days.weather.entity',
      ],
      [{ month: { full_month: { columns: 'auto' } } }, 'month.full_month.columns'],
      [{ year: { dates: { tint: 'red' } } }, 'year.dates.tint'],
      [{ views: ['agenda', 'column'] }, 'left out of views'],
      [{ overlay: { time_grid: { tint: 'red' } } }, 'overlay.time_grid.tint'],
      [{ profiles: [{ id: 'anna', tint: 'red' }] }, 'profiles[0].tint is dropped'],
    ];
    for (const [lines, expected] of wrong) {
      const found = problems({ ...base, ...lines });
      // A forecast's entity is caught here and by the card's own report.
      expect(found.length, JSON.stringify(lines)).toBeGreaterThan(0);
      for (const each of found) expect(each).toContain(expected);
    }
  });

  it('trips every rule on a planted card, so a clean page means the rules ran', () => {
    const planted = problems({
      type: 'custom:calendar-card-pro',
      view: 'grid',
      max_events_to_show: 3,
      tint: 'red',
      toolbar: { show: true, labels: true },
      weather: { entity: 'weather.home', event: { show_temperature: true } },
      list: { start_time: '07:00' },
      column: { weather: { entity: 'weather.home', date: { show_low: true } } },
      month: { time_position: 'title' },
      show_location: false,
      entities: [{ entity: 'calendar.a', hue: 'red', max_events_to_show: 1 }],
      identities: [
        { id: 'anna', kind: 'person', name: 'Anna', hue: 'red' },
        { id: 'Ben', kind: 'person' },
      ],
      profiles: [
        { id: 'leo', name: 'Leo', tint: 'red', calendars: [{ entity: 'calendar.a', hue: 'red' }] },
        { id: 'Mia', name: 'Mia', calendars: ['calendar.a'] },
      ],
    });
    expect(planted.sort()).toEqual(
      [
        'identities[0].hue is dropped',
        'identities[1] is dropped',
        'profiles[0].tint is dropped',
        'profiles[0].calendars[0].hue is dropped',
        'profiles[1] is dropped',
        'deprecated max_events_to_show',
        'unknown tint',
        'unknown toolbar.labels',
        'unknown weather.event.show_temperature',
        'weather written before v6',
        'unknown column.weather.entity',
        'unknown column.weather.date.show_low',
        'list.start_time is not read there',
        'month.time_position is not read there',
        'entities[0].hue is dropped',
        'deprecated entities[0].max_events_to_show',
        'show_location is shadowed in grid by its default',
      ].sort(),
    );
  });

  it('trips the rules on what a planted card opens full size with, its `overlay:` block', () => {
    const planted: Card = {
      type: 'custom:calendar-card-pro',
      config_version: PROFILES_CONFIG_VERSION,
      toolbar: { show: true, overlay: true },
      overlay: {
        view: 'month',
        tint: 'red',
        toolbar: { labels: true },
        list: { start_time: '07:00' },
      },
      entities: [{ entity: 'calendar.a' }],
    };
    expect(opensFullSize(planted)).toBe(true);
    expect(problems(planted)).toEqual([]);
    expect(problems(overlayConfig(planted)).sort()).toEqual(
      ['unknown tint', 'unknown toolbar.labels', 'list.start_time is not read there'].sort(),
    );
  });

  it('accepts a to-do story while still catching misspelled to-do options', () => {
    const card = {
      type: 'custom:calendar-card-pro',
      config_version: PROFILES_CONFIG_VERSION,
      todo_lists: [{ entity: 'todo.shopping', show_in_calendar: false }],
      todos: { sidebar: 'closed', show_notes: true },
    };
    expect(problems(card)).toEqual([]);
    expect(
      problems({
        ...card,
        todo_lists: [{ entity: 'todo.shopping', show_in_calender: false }],
        todos: { show_note: true },
      }),
    ).toEqual(['unknown todos.show_note', 'unknown todo_lists.show_in_calender']);
  });

  it('rejects to-do options written inside overlay even when the opener has to-dos', () => {
    const card = {
      type: 'custom:calendar-card-pro',
      config_version: PROFILES_CONFIG_VERSION,
      toolbar: { show: true, overlay: true },
      todo_lists: [{ entity: 'todo.anna' }],
      todos: { sidebar: 'open' },
      overlay: {
        todos: { sidebar: 'closed' },
        todo_lists: [{ entity: 'todo.shopping' }],
      },
    };
    expect(opensFullSize(card)).toBe(true);
    expect(problems(card)).toEqual([
      'overlay.todos is not read there',
      'overlay.todo_lists is not read there',
    ]);
  });

  it.each(['closed', true, null])('rejects a non-mapping todos block (%s)', (todos) => {
    expect(
      problems({
        type: 'custom:calendar-card-pro',
        config_version: PROFILES_CONFIG_VERSION,
        todo_lists: [{ entity: 'todo.shopping' }],
        todos,
      }),
    ).toEqual(['todos must be a mapping']);
  });

  it.each(STORY_GUIDES.map((page) => [page.split('/').pop() as string, page]))(
    '%s prints one card whose every option the card reads',
    (_name, page) => {
      const { config, entities } = readGuideCard(page);
      // The denominator: a page read as nothing would pass every rule below.
      expect(config.type).toBe('custom:calendar-card-pro');
      // A card of profiles holds its lists under them, read as the card reads them.
      const lists = Array.isArray(config.profiles)
        ? flattenProfiles(config.profiles, config.accent_color).todo_lists
        : normalizeTodoLists(config.todo_lists);
      expect(entities.length + lists.length).toBeGreaterThan(0);
      expect(config.config_version).toBe(V8_CONFIG_VERSION);
      expect(problems(config)).toEqual([]);
      // What full size opens with is a card of its own, every layout a press away on its switcher.
      if (opensFullSize(config)) {
        expect(problems(composeFullSize(config)), 'full size').toEqual([]);
      }
    },
  );
});
