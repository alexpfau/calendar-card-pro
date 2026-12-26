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
import { describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { STORY_GUIDES, readGuideCard } from './guide-config';
import {
  DEFAULT_CONFIG,
  DEPRECATED_CONFIG_MAP,
  DEPRECATED_ENTITY_CONFIG_MAP,
  normalizeEntities,
} from '../src/config/config';
import { PROFILES_CONFIG_VERSION, migrate } from '../src/config/migrate';
import { ignoredInOverlay, overlayConfig } from '../src/config/overlay';
import { flattenProfiles, readProfiles } from '../src/config/profiles';
import type * as Types from '../src/config/types';
import { LAYOUT_NAMES, modesOf } from '../src/config/v8/layouts';
import { composeFullSize } from '../src/config/v8/overlay';
import { reportConfig } from '../src/config/v8/report';
import { V8_CONFIG_VERSION, shapeOf } from '../src/config/v8/shape';
import { V8_KEYS } from '../src/config/v8/types';
import {
  COLUMN_ONLY_KEYS,
  COLUMN_OVERRIDE_KEYS,
  LIST_OVERRIDE_KEYS,
  MONTH_ONLY_KEYS,
  MONTH_OVERRIDE_KEYS,
  TIME_GRID_ONLY_KEYS,
  reachableViews,
  viewBlockFor,
} from '../src/config/view';
import { TODO_DEFAULTS, normalizeTodoLists, resolveTodos } from '../src/todos/config';
import { hasOwn, isConfigBlock } from '../src/utils/helpers';
import * as Logger from '../src/utils/logger';

type Card = Record<string, unknown>;

const VIEW_BLOCK_KEYS: Record<string, ReadonlySet<string>> = {
  list: new Set<string>(LIST_OVERRIDE_KEYS),
  column: new Set<string>([...COLUMN_OVERRIDE_KEYS, ...COLUMN_ONLY_KEYS]),
  time_grid: new Set<string>([...COLUMN_OVERRIDE_KEYS, ...TIME_GRID_ONLY_KEYS]),
  month: new Set<string>([...MONTH_OVERRIDE_KEYS, ...MONTH_ONLY_KEYS]),
};
const TOOLBAR_KEYS = new Set(Object.keys({ ...DEFAULT_CONFIG.toolbar, ...TODO_DEFAULTS.toolbar }));
const WEATHER_KEYS: Record<string, ReadonlySet<string>> = {
  '': new Set(Object.keys(DEFAULT_CONFIG.weather ?? {})),
  date: new Set(Object.keys(DEFAULT_CONFIG.weather?.date ?? {})),
  event: new Set(Object.keys(DEFAULT_CONFIG.weather?.event ?? {})),
};
const ROOT_KEYS = new Set([
  ...Object.keys(DEFAULT_CONFIG),
  ...Object.keys(TODO_DEFAULTS),
  'type',
  'config_version',
  'identities',
  'profiles',
  'list',
  'column',
  'time_grid',
  'month',
]);

/** What stands at the top level of a card in v8's shape. */
const V8_ROOT_KEYS = new Set([...ROOT_KEYS, ...Object.keys(V8_KEYS.root)]);

/** What the card reports of the lines of its layouts, and of its `overlay`'s, as they are written. */
function reported(card: Card): string[] {
  const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
  try {
    reportConfig(card, true);
    return warn.mock.calls.map(([message]) => message);
  } finally {
    warn.mockRestore();
  }
}

const keysOf = (value: unknown): string[] =>
  value && typeof value === 'object' ? Object.keys(value as object) : [];

/** Every way the card would misread `card`, as one line each. */
function problems(card: Card): string[] {
  const out: string[] = [];
  const isV8 = card.config_version === V8_CONFIG_VERSION;
  const rootKeys = isV8 ? V8_ROOT_KEYS : ROOT_KEYS;
  for (const key of Object.keys(card)) {
    if (key in DEPRECATED_CONFIG_MAP) out.push(`deprecated ${key}`);
    else if (!rootKeys.has(key)) out.push(`unknown ${key}`);
  }
  if (isV8) {
    if (shapeOf(card) !== 'v8') out.push('a line v8 has a new place for');
    out.push(...reported(card));
  }
  for (const key of keysOf(card.toolbar)) {
    if (!TOOLBAR_KEYS.has(key)) out.push(`unknown toolbar.${key}`);
  }
  for (const key of keysOf(card.overlay)) {
    if (ignoredInOverlay([key]) === 'todos') out.push(`overlay.${key} is not read there`);
  }
  if (isConfigBlock(card.todos)) {
    for (const key of Object.keys(card.todos)) {
      if (!hasOwn(TODO_DEFAULTS.todos, key)) out.push(`unknown todos.${key}`);
    }
    resolveTodos(card.todos, (message) => out.push(message));
  } else if (hasOwn(card, 'todos')) {
    out.push('todos must be a mapping');
  }
  const lists = normalizeTodoLists(card.todo_lists, (message) => out.push(message));
  if (Array.isArray(card.todo_lists)) {
    for (const entry of card.todo_lists) {
      const kept = lists.find((list) => list.entity === entry?.entity);
      if (kept) {
        for (const key of keysOf(entry)) {
          if (!hasOwn(kept, key)) out.push(`unknown todo_lists.${key}`);
        }
      }
    }
  }
  // The weather written before v6 at the top level, and each layout's own, which names no entity.
  const weatherProblems = (path: string, weather: unknown, ownEntity: boolean) => {
    for (const key of keysOf(weather)) {
      if (!WEATHER_KEYS[''].has(key) || (key === 'entity' && !ownEntity)) {
        out.push(`unknown ${path}.${key}`);
      }
    }
    for (const part of ['date', 'event'] as const) {
      for (const key of keysOf((weather as Record<string, unknown> | undefined)?.[part])) {
        if (!WEATHER_KEYS[part].has(key)) out.push(`unknown ${path}.${part}.${key}`);
      }
    }
  };
  weatherProblems('weather', card.weather, true);
  // The same card still draws, but the editor converts it the moment a reader opens what they
  // have just pasted, with an upgrade receipt; a story writes `weather_entity` and each layout's.
  if ('weather' in card) out.push('weather written before v6');
  // v8 writes a forecast under a layout or one of its modes.
  for (const layout of isV8 ? LAYOUT_NAMES : []) {
    const block = isConfigBlock(card[layout]) ? card[layout] : {};
    weatherProblems(`${layout}.weather`, block.weather, false);
    for (const mode of modesOf(layout)) {
      const own = isConfigBlock(block[mode]) ? block[mode].weather : undefined;
      weatherProblems(`${layout}.${mode}.weather`, own, false);
    }
  }
  for (const [block, allowed] of isV8 ? [] : Object.entries(VIEW_BLOCK_KEYS)) {
    for (const key of keysOf(card[block])) {
      if (key === 'weather')
        weatherProblems(`${block}.weather`, (card[block] as Card).weather, false);
      else if (!allowed.has(key)) out.push(`${block}.${key} is not read there`);
    }
  }

  // A profile's key must survive the card's reading (`config/profiles.ts` › `readProfiles`), or
  // the card never reads it: one whose id the card does not keep is dropped whole. An older card's
  // `identities` reach the card through the upgrade to profiles (`config/migrate.ts`), each an id
  // the upgrade must keep, with its keys.
  const check = (label: string, written: unknown, profiles: unknown) => {
    if (!Array.isArray(written)) {
      if (written !== undefined) out.push(`${label} must be a list`);
      return;
    }
    const read = readProfiles(profiles).map(({ profile }) => profile);
    written.forEach((each, i) => {
      if (!isConfigBlock(each)) return void out.push(`${label}[${i}] is dropped`);
      const kept = read.find((profile) => profile.id === each.id) as
        Record<string, unknown> | undefined;
      if (kept === undefined) return void out.push(`${label}[${i}] is dropped`);
      for (const key of Object.keys(each)) {
        // A profile's id and an identity's kind name it, and its children are read below.
        if (['id', 'kind', 'calendars', 'todo_lists'].includes(key)) continue;
        if (kept[key] === undefined) out.push(`${label}[${i}].${key} is dropped`);
      }
    });
  };
  check('profiles', card.profiles, card.profiles);
  if (hasOwn(card, 'identities')) {
    const upgraded = migrate(card).config as Record<string, unknown>;
    check('identities', card.identities, upgraded.profiles);
  }

  // A per-calendar key must survive `normalizeEntities` unchanged, or it never reaches anything.
  // `tsc` already fails on a key missing from its projection (AGENTS.md, "A per-calendar option
  // missing from `normalizeEntities` is a compile error"); this also catches a value it rewrites.
  const entities = (card.entities ?? []) as Array<Record<string, unknown>>;
  const kept = normalizeEntities(entities as unknown as Parameters<typeof normalizeEntities>[0]);
  entities.forEach((entity, i) => {
    for (const [key, value] of Object.entries(entity)) {
      if (key in DEPRECATED_ENTITY_CONFIG_MAP) out.push(`deprecated entities[${i}].${key}`);
      else if ((kept[i] as unknown as Record<string, unknown>)[key] !== value) {
        out.push(`entities[${i}].${key} is dropped`);
      }
    }
  });
  // So must a profile's calendar's, written in the profile shape: its own color as `color`, its
  // events' as `event_color` (`config/migrate.ts`).
  const SPELLED: Record<string, string> = { color: 'accent_color', event_color: 'color' };
  (Array.isArray(card.profiles) ? card.profiles : []).forEach((profile, p) => {
    const children = isConfigBlock(profile) ? profile.calendars : undefined;
    (Array.isArray(children) ? children : []).forEach((child, c) => {
      if (!isConfigBlock(child)) return;
      const entry = Object.fromEntries(
        Object.entries(child).map(([key, value]) => [SPELLED[key] ?? key, value]),
      );
      const [read] = normalizeEntities([entry] as unknown as Parameters<
        typeof normalizeEntities
      >[0]) as unknown as Array<Record<string, unknown>>;
      for (const [key, value] of Object.entries(child)) {
        if ((read as Record<string, unknown>)[SPELLED[key] ?? key] !== value) {
          out.push(`profiles[${p}].calendars[${c}].${key} is dropped`);
        }
      }
    });
  });

  // v8's layouts take the card's value over their own default.
  if (isV8) return out;

  // A root value never reaches a view whose block carries its own default for that key, so
  // a page describing it as card-wide would be describing nothing in that view.
  const merged = buildConfig(card as unknown as Partial<Types.Config>);
  for (const view of reachableViews(merged)) {
    const blockKey = view === 'grid' ? 'time_grid' : view;
    const own = (card[blockKey] ?? {}) as Record<string, unknown>;
    for (const key of Object.keys(viewBlockFor(view)?.defaultOverrides ?? {})) {
      if (key in card && !(key in own)) out.push(`${key} is shadowed in ${view} by its default`);
    }
  }
  return out;
}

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
