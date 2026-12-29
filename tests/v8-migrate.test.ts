/**
 * The upgrade into v8's shape (`config/v8/migrate.ts`), rule by rule. That it keeps what every
 * card draws is `v8-oracle.test.ts`'s to show; here is what it writes, which key goes where, and
 * what a card holding old and new lines together says.
 */
import { describe, expect, it } from 'vitest';

import V7_KEYS from './fixtures/v7-config-keys.json';
import * as v7 from './fixtures/v7-oracle/reader.mjs';
import { ANNA, type Raw, omit } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import * as Profiles from '../src/config/migrate';
import { migrate, upgrade } from '../src/config/v8/migrate';
import { composeFullSize } from '../src/config/v8/overlay';
import { kindOf, layoutModes, nearest, readStarts } from '../src/config/v8/resolve';
import type { Mode } from '../src/config/v8/types';
import { MONTH_PINNED } from '../src/config/view';
import { hiddenDetails, toldBefore } from '../src/rendering/editor/hidden-details';
import * as Editor from '../src/rendering/editor/profiles';
import { configFingerprint } from '../src/utils/view-choice';

const CORPUS = (readCorpus() as Card[]).map(({ card }) => card as Raw);

/** A card upgraded, without the parts every example shares, the line for its height among them. */
function upgraded(card: Raw): Raw {
  const config = migrate({ ...ANNA, ...card });
  expect(config.config_version).toBe(8);
  if ('card_height' in card || card.config_version === 8) {
    return omit(config, 'profiles', 'config_version');
  }
  expect(config.card_height).toBe('auto');
  return omit(config, 'profiles', 'config_version', 'card_height');
}

/** Freezes a card through, so that a write to it throws. */
function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(frozen);
  return Object.freeze(value);
}

describe('the step into profiles', () => {
  it("returns what v7.3's does, which devices' choices are kept under", () => {
    for (const [at, card] of CORPUS.entries()) {
      const then = v7.fingerprint(v7.migrate(card).config);
      expect(configFingerprint(Profiles.migrate(card).config)).toBe(then);
      // The same where the upgrade hands it on, which spares a card a second one.
      const { profiles } = at % 5 === 0 ? upgrade(card) : {};
      if (profiles) expect(configFingerprint(profiles.config)).toBe(then);
    }
  });
});

describe('the height nobody gave a card', () => {
  const height = (card: Raw) => migrate({ ...ANNA, ...card }).card_height;

  it('is said, so that every layout stays as tall as it was', () => {
    for (const card of [{}, { view: 'month' }, { card_max_height: '400px' }, { height: '300px' }]) {
      expect(height(card)).toBe('auto');
    }
    expect(height({ card_height: undefined })).toBe('auto');
  });

  it('is not said where the card has one, nor on a card written for v8', () => {
    for (const said of ['600px', 'auto', '100%', null]) {
      expect(height({ card_height: said })).toBe(said);
    }
    expect(height({ config_version: 8 })).toBeUndefined();
    // Nor where only old lines are left on one.
    expect(height({ config_version: 8, list: { event_gap: '4px' } })).toBeUndefined();
    expect(height({ agenda: { mode: 'summary' } })).toBeUndefined();
  });

  it('is said on every older card, once', () => {
    for (const card of CORPUS) {
      if (card.config_version === 8) continue;
      const config = migrate(card);
      expect(config).toHaveProperty('card_height');
      expect(migrate(config)).toBe(config);
    }
  });
});

describe('the months of a List', () => {
  const LABEL = { month_separator_label: false };
  const INK = { month_separator_color: 'var(--primary-text-color)' };

  it('go without a name where the card says how wide the line between them is', () => {
    // A line alone stays one, and a width of 0 still means no month at all.
    for (const width of ['1px', '0px', '0', '-0px', 2]) {
      const line = { month_separator_width: width };
      const color = Number.parseFloat(String(width)) === 0 ? {} : INK;
      expect(upgraded(line)).toEqual({ ...line, ...LABEL, ...color });
      expect(upgraded({ list: line })).toEqual({
        ...LABEL,
        agenda: { list: { ...line, ...color } },
      });
    }
  });

  it('keep the colors of a line of the card’s, written where they can be seen and reset', () => {
    const line = { month_separator_width: '1px', month_separator_label: true };
    const NAMED = { month_separator_label_color: 'var(--primary-text-color)' };
    expect(upgraded(line)).toEqual({ ...line, ...INK, ...NAMED });
    // The name was in its line's color, unless it had one of its own.
    const red = { ...line, month_separator_color: 'red' };
    expect(upgraded(red)).toEqual({ ...red, month_separator_label_color: 'red' });
    const both = { ...red, month_separator_label_color: 'blue' };
    expect(upgraded(both)).toEqual(both);
    // An empty text for the name's color was none.
    expect(upgraded({ ...red, month_separator_label_color: '' })).toEqual({
      ...red,
      month_separator_label_color: 'red',
    });
    // Nor does one written for the card beat full size's own.
    const pink = { month_separator_width: null, month_separator_color: 'pink' };
    const emptied = upgraded({ ...line, month_separator_color: null, overlay: pink });
    expect(emptied.overlay).toMatchObject({ agenda: { list: { month_separator_color: 'pink' } } });
    // An empty line says nothing in the other layouts still.
    const empty = { ...line, month_separator_color: null };
    expect(upgraded(empty)).toEqual({ ...empty, ...NAMED, agenda: { list: INK } });
    // At full size by what that shows: its own line, or its own color on the card's.
    const full = upgraded({ overlay: line });
    expect(full.overlay).toMatchObject({ ...line, ...INK, ...NAMED });
    expect(full).not.toHaveProperty('month_separator_color');
    const blue = upgraded({ ...red, overlay: { month_separator_color: 'blue' } });
    expect(blue).toMatchObject({ month_separator_label_color: 'red' });
    expect(blue.overlay).toMatchObject({ month_separator_label_color: 'blue' });
    expect(upgraded({ ...red, overlay: { show_title: false } }).overlay).not.toHaveProperty(
      'month_separator_label_color',
    );
  });

  it('have one where the card says nothing of them, or says so itself', () => {
    expect(upgraded({})).toEqual({});
    expect(upgraded({ month_separator_color: 'red' })).toEqual({ month_separator_color: 'red' });
    const named = { month_separator_width: '1px', month_separator_label: true };
    expect(upgraded(named)).toMatchObject(named);
    expect(upgraded({ month_separator_label: false })).toEqual({ month_separator_label: false });
    // Another layout's line is none of a List's.
    const grid = { time_grid: { month_separator_width: '2px' } };
    expect(upgraded(grid)).toEqual(grid);
    const v8 = { config_version: 8, month_separator_width: '1px' };
    expect(upgraded(v8)).toEqual({ month_separator_width: '1px' });
  });

  it('are asked for at full size as well, over what the card says', () => {
    const line = { month_separator_width: '3px' };
    expect(upgraded({ overlay: line }).overlay).toMatchObject({ ...line, ...LABEL });
    expect(upgraded({ overlay: line })).not.toHaveProperty('month_separator_label');
    const named = upgraded({ month_separator_label: true, overlay: line });
    expect(named.overlay).not.toHaveProperty('month_separator_label');
  });

  it('keep the name full size asks for, wherever the card says how wide its line is', () => {
    const line = { month_separator_width: '2px' };
    const label = { month_separator_label: true };
    const fullSize = (card: Raw) => composeFullSize(migrate({ ...ANNA, ...card }));
    const read = (config: Raw) =>
      (['list', 'summary'] as const).map(
        (mode) => nearest(config, { layout: 'agenda', mode }, 'month_separator_label')?.value,
      );
    for (const card of [line, { list: line }, { month_separator_width: '0px' }]) {
      expect(read(fullSize({ ...card, overlay: label })), JSON.stringify(card)).toEqual([
        true,
        true,
      ]);
      expect(read(fullSize({ ...card, overlay: { list: label } }))[0]).toBe(true);
      expect(read(fullSize({ ...card, overlay: { ...line, ...label } }))).toEqual([true, true]);
      // The dashboard keeps its bare line, and so does full size where nobody asks.
      expect(read(migrate({ ...ANNA, ...card, overlay: label }))).toEqual([false, false]);
      expect(read(fullSize({ ...card, overlay: {} }))).toEqual([false, false]);
    }
  });
});

describe('what it is given', () => {
  it('stays as it was, on every load, and gives the same card every time', () => {
    // One in five: every card is upgraded in `v8-oracle.test.ts`.
    for (const card of CORPUS.filter((_, at) => at % 5 === 0)) {
      const text = JSON.stringify(card);
      const first = migrate(frozen(JSON.parse(text)));
      expect(JSON.stringify(migrate(JSON.parse(text)))).toBe(JSON.stringify(first));
    }
  });

  it('is given back a layout’s block that reads from what it opens in to each mode’s own', () => {
    const card = {
      column: { event_font_size: '12px', event_gap: '2px' },
      list: { event_gap: '2px', event_font_size: '11px', compact_days_to_show: 2 },
      view: 'column',
      toolbar: { view_switcher_layouts: ['column'] },
    };
    const { agenda } = upgraded(card);
    expect(Object.keys(agenda)).toEqual([
      'mode',
      'modes',
      'compact_days_to_show',
      'event_gap',
      'list',
      'day_cards',
    ]);
  });

  it('comes back itself where nothing is old', () => {
    const v8 = frozen({ ...ANNA, config_version: 8, event_font_size: '15px' });
    expect(migrate(v8)).toBe(v8);
    const newer = frozen({ config_version: 9, column: { days_to_show: 5 } });
    expect(migrate(newer)).toBe(newer);
    // Home Assistant's dialog can't write `undefined`, which a card made by code may hold.
    const loose = { ...v8, title: undefined, agenda: { event_gap: undefined, lines: [1] } };
    expect(Object.entries(migrate(loose))).toEqual(
      Object.entries({ ...v8, agenda: { lines: [1] } }),
    );
    // The number is written where it is missing or is no whole one.
    expect(migrate({ ...ANNA, config_version: '7', agenda: {} }).config_version).toBe(8);
  });
});

describe('what comes out', () => {
  /** v7's lines that have no place in v8, looked for by hand rather than by the card's own test. */
  const oldLines = (config: Raw, inOverlay = false): string[] => {
    const roots = ['weather', 'list', 'column', 'todo_lists', 'identities'];
    const nested: [string, string[]][] = [
      ['toolbar', ['view_switcher_layouts']],
      ['todos', ['view_in']],
      ['time_grid', ['min_day_width', 'min_days_to_show', 'min_days_fallback']],
      ['month', ['start', 'narrow_card_height', 'narrow_card_max_height']],
    ];
    const { view, month, overlay } = config;
    return [
      ...[...roots, ...(inOverlay ? ['profiles', 'todos'] : ['entities'])].filter(
        (key) => key in config,
      ),
      ...nested.flatMap(([block, keys]) => keys.filter((key) => key in Object(config[block]))),
      ...(['list', 'column', 'grid'].includes(view) ? ['view'] : []),
      ...('weeks' in Object(month) && typeof month.weeks !== 'object' ? ['weeks'] : []),
      ...(overlay ? oldLines(overlay, true) : []),
    ];
  };

  it("says 8, in v8's shape, with nothing of v7's left", () => {
    const cards = CORPUS.filter((_, at) => at % 3 === 0);
    const upgraded = cards
      .map((card) => migrate(card) as Raw)
      .filter(({ config_version }) => !(config_version > 8));
    expect(upgraded.length).toBeGreaterThan(1300);
    expect(upgraded.filter(({ config_version }) => config_version !== 8)).toEqual([]);
    expect(upgraded.filter((config) => oldLines(config).length > 0)).toEqual([]);
    // Most of the cards it was given do hold such a line.
    expect(cards.filter((card) => oldLines(card).length > 0).length).toBeGreaterThan(1000);
  });
});

describe('every key has a place', () => {
  const keysOf = (type: keyof typeof V7_KEYS.types) => V7_KEYS.types[type].split(' ');
  const MARK = 'a-value';
  /** Where a value ends up, as a path. */
  const find = (value: unknown, path = ''): string[] =>
    value === MARK
      ? [path]
      : typeof value === 'object' && value !== null
        ? Object.entries(value).flatMap(([key, each]) => find(each, path ? `${path}.${key}` : key))
        : [];
  const placed = (card: Raw) => find(upgraded(card));

  /** What List alone reads, written for all of Agenda. */
  const FOR_AGENDA = [
    'compact_days_to_show',
    'compact_events_to_show',
    'compact_events_complete_days',
    'compact_card_height',
    'compact_card_max_height',
    'date_vertical_alignment',
    'today_indicator_position',
    'lanes_fallback',
    'min_lane_width',
  ];

  it('list', () => {
    for (const key of keysOf('ListOverrides')) {
      const to = FOR_AGENDA.includes(key) ? `agenda.${key}` : `agenda.list.${key}`;
      expect(placed({ list: { [key]: MARK } })).toEqual([to]);
    }
  });

  it('column, and what both say alike', () => {
    for (const key of keysOf('ColumnOverrides')) {
      expect(placed({ column: { [key]: MARK } })).toEqual([`agenda.day_cards.${key}`]);
      if (!keysOf('ListOverrides').includes(key)) continue;
      const both = placed({ list: { [key]: MARK }, column: { [key]: MARK } });
      // A Summary's date is smaller than theirs on purpose, so what they said of it isn't its.
      const apart = [`agenda.list.${key}`, `agenda.day_cards.${key}`];
      expect(both).toEqual(key === 'day_font_size' ? apart : [`agenda.${key}`]);
    }
  });

  it('time_grid', () => {
    const several = ['min_day_width', 'min_days_to_show', 'min_days_fallback'];
    for (const key of keysOf('TimeGridOverrides')) {
      const to = several.includes(key) ? `time_grid.days.${key}` : `time_grid.${key}`;
      expect(placed({ time_grid: { [key]: MARK } })).toEqual([to]);
    }
  });

  it('month', () => {
    const moved: Record<string, string[]> = {
      narrow_card_height: ['month.day_list.narrow_card_height'],
      narrow_card_max_height: ['month.day_list.narrow_card_max_height'],
      // Read for what they say, below: neither of these says anything.
      start: [],
      weeks: [],
    };
    for (const key of keysOf('MonthOverrides')) {
      expect(placed({ month: { [key]: MARK } })).toEqual(moved[key] ?? [`month.${key}`]);
    }
  });

  it('the card, its toolbar, its to-dos and its profiles', () => {
    // Blocks, whose keys are gone through above, and what the starts are read from.
    const elsewhere =
      'config_version entities todo_lists identities profiles list column time_grid month view ' +
      'weather overlay';
    for (const key of keysOf('Config')) {
      if (elsewhere.split(' ').includes(key)) continue;
      expect(placed({ [key]: MARK })).toContain(key);
    }
    for (const key of keysOf('ToolbarConfig')) {
      const to = key === 'view_switcher_layouts' ? [] : [`toolbar.${key}`];
      expect(placed({ toolbar: { [key]: MARK } })).toEqual(to);
    }
    for (const key of keysOf('TodosConfig')) {
      expect(placed({ todos: { [key]: MARK } })).toEqual(key === 'view_in' ? [] : [`todos.${key}`]);
    }
    const inProfile = (profile: Raw) => find(migrate({ config_version: 7, profiles: [profile] }));
    for (const key of keysOf('ProfileConfig')) {
      expect(inProfile({ [key]: MARK })).toEqual([`profiles.0.${key}`]);
    }
    for (const key of keysOf('ProfileCalendarEntry')) {
      expect(inProfile({ calendars: [{ [key]: MARK }] })).toEqual([
        `profiles.0.calendars.0.${key}`,
      ]);
    }
    for (const key of keysOf('ProfileListEntry')) {
      expect(inProfile({ todo_lists: [{ [key]: MARK }] })).toEqual([
        `profiles.0.todo_lists.0.${key}`,
      ]);
    }
  });

  it("Home Assistant's own keys, and any other the card doesn't know", () => {
    const own = ['type', 'index', 'view_index', 'view_layout', 'layout_options', 'grid_options'];
    for (const key of [...own, 'visibility', 'disabled', 'card_mod', 'unknown']) {
      expect(placed({ [key]: MARK })).toEqual([key]);
    }
    expect(upgraded({ list: { unknown: null }, unknown: null, view: 'list' })).toEqual({
      agenda: { list: { unknown: null } },
      unknown: null,
      view: 'agenda',
    });
  });

  it('but what did nothing goes, and nothing asleep wakes up', () => {
    const removed = {
      max_events_to_show: 3,
      vertical_line_color: 'red',
      horizontal_line_width: '1px',
      horizontal_line_color: 'red',
      row_spacing: '1px',
    };
    expect(upgraded({ ...removed, weather: { position: 'event' } })).toEqual({});
    expect(
      migrate({ entities: [{ entity: 'calendar.anna', max_events_to_show: 3, name: 'A' }] }),
    ).toEqual(migrate({ entities: [{ entity: 'calendar.anna', name: 'A' }] }));
    expect(upgraded({ day_tap_action: { action: 'overlay' } })).toEqual({});
    expect(upgraded({ day_tap_action: { action: 'none' } })).toEqual({
      day_tap_action: { action: 'none' },
    });
    // Names v8 reads there and v7 did not.
    expect(
      upgraded({
        list: { columns: 3, narrow_card_height: '1px' },
        column: { arrange: 'two_rows' },
      }),
    ).toEqual({});
    expect(
      upgraded({
        overlay: {
          config_version: 99,
          profiles: [],
          identities: [],
          todo_lists: ['todo.anna'],
          todos: { show_notes: false },
          height: '1px',
          list: { card_height: '1px' },
          size: 'screen',
          entities: ['calendar.ben'],
        },
      }),
    ).toEqual({ overlay: { size: 'screen', entities: ['calendar.ben'] } });
    // Nor what the card picker left behind, or what v3 took off a calendar.
    expect(
      upgraded({
        _ccp_picker_calendar: ['calendar.anna'],
        overlay: { entities: [{ entity: 'calendar.ben', max_events_to_show: 3 }] },
      }),
    ).toEqual({ overlay: { entities: [{ entity: 'calendar.ben' }] } });
    // What the step into profiles had nothing to read in, so the saved card is v8's for good.
    for (const identities of [[], null, ['wrong']]) {
      expect(upgraded({ identities, list: {} })).toEqual({});
    }
    // A key v7 didn't know stays, and says nothing, though a block of that name now would.
    expect(upgraded({ agenda: 'orange' })).toEqual({ agenda: 'orange' });
    // Full size's sizes go from where a size stands, not from what the card doesn't know.
    const odd = { card_height: '1px' };
    expect(upgraded({ overlay: { time_grid: { ...odd, odd } } })).toEqual({
      overlay: { time_grid: { odd } },
    });
  });
});

describe('the defaults a card relied on', () => {
  it("are v7.3's, 24 of them, and are written where a line for the whole card reaches", () => {
    let written = 0;
    for (const [view, defaults] of Object.entries<Raw>(v7.LAYOUT_DEFAULTS)) {
      const block = { list: '', column: 'day_cards', grid: 'time_grid', month: 'month' }[view]!;
      for (const [key, value] of Object.entries(defaults)) {
        const other = typeof value === 'boolean' ? !value : typeof value === 'number' ? 77 : '77px';
        const card = upgraded({ [key]: other });
        const at = view === 'column' ? card.agenda?.[block] : card[block];
        expect([view, key, at?.[key]]).toEqual([view, key, value]);
        // Not where the line says the same, nor where the layout has its own.
        expect(upgraded({ [key]: value })[block]?.[key]).toBeUndefined();
        const own = { [view === 'column' ? 'column' : block]: { [key]: other } };
        const kept = upgraded({ [key]: value, ...own });
        expect((view === 'column' ? kept.agenda.day_cards : kept[block])[key]).toBe(other);
        written++;
      }
    }
    expect(written).toBe(24);
  });

  it('are not written into a card nobody gave a line for the whole card', () => {
    expect(upgraded({ view: 'grid', time_grid: { start_time: '08:00' } })).toEqual({
      view: 'time_grid',
      time_grid: { start_time: '08:00' },
    });
  });

  it("and what Month keeps fixed is not migrated: it stays the reader's", () => {
    const card = Object.fromEntries(Object.keys(MONTH_PINNED).map((key) => [key, 'x']));
    expect(upgraded(card).month).toBeUndefined();
  });

  it('a value that resets an option stays, where it stood', () => {
    expect(upgraded({ days_to_show: 14, list: { days_to_show: null } })).toEqual({
      days_to_show: 14,
      agenda: { list: { days_to_show: null } },
    });
  });
});

const LISTS = {
  profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }],
};

describe('what a card opens in and offers', () => {
  const switcher = (...view_switcher_layouts: string[]) => ({ toolbar: { view_switcher_layouts } });
  it.each<[string, Raw, Raw]>([
    ['List, unwritten', {}, {}],
    ['List', { view: 'list' }, { view: 'agenda' }],
    ['Columns', { view: 'column' }, { view: 'agenda', agenda: { mode: 'day_cards' } }],
    ['Grid', { view: 'grid' }, { view: 'time_grid' }],
    ['Month', { view: 'month' }, { view: 'month' }],
    ['a view that names nothing', { view: 'week' }, {}],
    [
      'weeks',
      { month: { start: 'week', weeks: 2 } },
      { month: { mode: 'weeks', weeks: { count: 2 } } },
    ],
    [
      'weeks, how many unwritten',
      { month: { start: 'week' } },
      { month: { mode: 'weeks', weeks: { count: 6 } } },
    ],
    [
      'a start at the 1st, written',
      { month: { start: 'month' } },
      { month: { mode: 'full_month' } },
    ],
    ['a count that waits', { month: { weeks: '3' } }, { month: { weeks: { count: 3 } } }],
    ['a count that is none', { month: { weeks: 'x' } }, {}],
    [
      'a list without List',
      switcher('column', 'grid', 'month'),
      // The start is always offered, and this card starts in List.
      { views: ['agenda', 'time_grid', 'month'] },
    ],
    [
      'the same, opening in Columns',
      { view: 'column', ...switcher('column', 'grid', 'month') },
      {
        view: 'agenda',
        views: ['agenda', 'time_grid', 'month'],
        agenda: { modes: ['day_cards'], mode: 'day_cards' },
        // Full size offered every layout, whatever the card's list says.
        overlay: { agenda: { modes: ['list', 'summary', 'day_cards'] } },
      },
    ],
    [
      'a list without Columns, in its order',
      { view: 'month', ...switcher('month', 'list') },
      {
        view: 'month',
        views: ['month', 'agenda'],
        agenda: { modes: ['list', 'summary'] },
        overlay: { agenda: { modes: ['list', 'summary', 'day_cards'] } },
      },
    ],
    ['an empty list', { view: 'grid', ...switcher() }, { view: 'time_grid', views: ['time_grid'] }],
    [
      'no list at all',
      { toolbar: { view_switcher_layouts: 'list', show: true } },
      { toolbar: { show: true } },
    ],
  ])('%s', (_name, card, now) => {
    expect(upgraded(card)).toEqual(now);
  });

  it.each<[string, Raw, Raw]>([
    [
      'To-dos lead back to Columns',
      { view: 'todos', ...switcher('column', 'list') },
      {
        view: 'todos',
        views: ['agenda', 'todos'],
        agenda: { mode: 'day_cards' },
      },
    ],
    [
      'To-dos in full size alone',
      { view: 'todos', todos: { view_in: 'full_size' } },
      { view: 'agenda', views: ['agenda', 'time_grid', 'month', 'year'] },
    ],
    [
      'To-dos the list leaves out',
      switcher('list', 'column', 'grid', 'month'),
      {
        views: ['agenda', 'time_grid', 'month'],
        overlay: { views: ['agenda', 'time_grid', 'month', 'year'] },
      },
    ],
    [
      'To-dos on the card, the default, written',
      { todos: { view_in: 'card' } },
      { views: ['agenda', 'time_grid', 'month', 'year', 'todos'] },
    ],
  ])('with lists: %s', (_name, card, now) => {
    expect(upgraded({ ...LISTS, ...card })).toEqual(now);
  });

  it('keeps what a card of lists alone says, for a calendar added later', () => {
    const profiles = [{ id: 'anna', todo_lists: ['todo.anna'] }];
    expect(upgraded({ profiles, view: 'month' }).view).toBe('month');
    expect(upgraded({ profiles, view: 'column', ...switcher('grid') })).toEqual({
      view: 'agenda',
      views: ['time_grid', 'agenda'],
      agenda: { modes: ['day_cards'], mode: 'day_cards' },
      overlay: { agenda: { modes: ['list', 'summary', 'day_cards'] } },
    });
  });

  it.each<[string, Raw, Raw | undefined]>([
    ['nothing written', {}, undefined],
    ['Grid, the default, written', { overlay: { view: 'grid' } }, { view: 'time_grid' }],
    ['Month', { overlay: { view: 'month' } }, { view: 'month' }],
    ['List', { overlay: { view: 'list' } }, { view: 'agenda' }],
    [
      'List, on a card in Columns',
      { view: 'column', overlay: { view: 'list' } },
      { view: 'agenda', agenda: { mode: 'list' } },
    ],
    ['Columns', { overlay: { view: 'column' } }, { view: 'agenda', agenda: { mode: 'day_cards' } }],
    [
      'Columns, on a card in Columns',
      { view: 'column', overlay: { view: 'column' } },
      { view: 'agenda' },
    ],
    [
      'a month of its own',
      { month: { start: 'week' }, overlay: { month: { start: 'month' } } },
      { month: { mode: 'full_month' } },
    ],
    [
      'the same start, another count',
      { month: { start: 'week', weeks: 2 }, overlay: { month: { weeks: null } } },
      { month: { weeks: { count: 6 } } },
    ],
    [
      'a count that waits, cleared',
      { month: { weeks: 2 }, overlay: { month: { weeks: null } } },
      { month: { weeks: { count: 6 } } },
    ],
    [
      'its own list',
      { overlay: { toolbar: { view_switcher_layouts: ['column', 'month'] } } },
      {
        views: ['agenda', 'month', 'time_grid'],
        agenda: { modes: ['day_cards'], mode: 'day_cards' },
      },
    ],
  ])('full size: %s', (_name, card, full) => {
    expect(upgraded(card).overlay).toEqual(full);
  });
});

describe('one day, full size', () => {
  const MONTH = { view: 'month' };
  const RECIPE = { view: 'grid', days_to_show: 1 };
  /** Days in List, Day Cards and Several Days, and whether Time Grid opens in Day. */
  const days = (card: Raw) => {
    const full = composeFullSize(migrate({ ...ANNA, ...card }));
    const count = (layout: 'agenda' | 'time_grid', mode: Mode) =>
      nearest(full, { layout, mode }, 'days_to_show')?.value;
    return [
      readStarts(full, kindOf(full)).start,
      layoutModes(full, 'time_grid').opens,
      count('agenda', 'list') ?? 3,
      count('agenda', 'day_cards') ?? 3,
      count('time_grid', 'days') ?? 3,
    ];
  };
  it.each<[string, Raw, unknown[]]>([
    [
      "the betas' recipe",
      { ...MONTH, overlay: { ...RECIPE, lanes: true, size: 'screen' } },
      ['time_grid', 'day', 3, 3, 3],
    ],
    [
      '14 for the whole card',
      { ...MONTH, days_to_show: 14, overlay: RECIPE },
      ['time_grid', 'day', 14, 14, 14],
    ],
    [
      "the card's list says 14",
      { list: { days_to_show: 14 }, overlay: RECIPE },
      ['time_grid', 'day', 14, 3, 3],
    ],
    [
      'overlay.list says 7',
      { overlay: { ...RECIPE, list: { days_to_show: 7 } } },
      ['time_grid', 'day', 7, 3, 3],
    ],
    ['no view', { overlay: { days_to_show: 1 } }, ['time_grid', 'day', 3, 3, 3]],
    [
      'one day for Time Grid alone',
      { overlay: { time_grid: { days_to_show: 1 } } },
      ['time_grid', 'day', 7, 7, 7],
    ],
    [
      'one day, and five for Time Grid',
      { overlay: { days_to_show: 1, time_grid: { days_to_show: 5 } } },
      ['time_grid', 'days', 3, 3, 5],
    ],
    [
      'List, one day',
      { days_to_show: 5, overlay: { view: 'list', days_to_show: 1 } },
      ['agenda', 'days', 1, 5, 5],
    ],
    [
      'Columns, one day',
      { days_to_show: 5, overlay: { view: 'column', days_to_show: 1 } },
      ['agenda', 'days', 5, 1, 5],
    ],
    [
      'Month, which reads none',
      { days_to_show: 5, overlay: { view: 'month', days_to_show: 1 } },
      ['month', 'days', 5, 5, 5],
    ],
    [
      'a one-day card with the recipe',
      { days_to_show: 1, overlay: RECIPE },
      ['time_grid', 'day', 1, 1, 1],
    ],
    [
      'a one-day card, no count in overlay',
      { days_to_show: 1, view: 'grid' },
      ['time_grid', 'days', 7, 7, 7],
    ],
    [
      'no one day anywhere',
      { days_to_show: 5, overlay: { days_to_show: 4 } },
      ['time_grid', 'days', 4, 4, 4],
    ],
  ])('%s', (_name, card, expected) => {
    expect(days(card)).toEqual(expected);
  });

  it('is said once where the other views agree, and nothing is left of the 1', () => {
    expect(upgraded({ ...MONTH, overlay: { ...RECIPE, lanes: true } }).overlay).toEqual({
      view: 'time_grid',
      days_to_show: 3,
      lanes: true,
      time_grid: { mode: 'day', min_lane_width: 40 },
    });
  });

  it('and none where they differ, or where each has its own', () => {
    const differ = upgraded({ list: { days_to_show: 14 }, overlay: RECIPE }).overlay;
    expect(differ.days_to_show).toBeUndefined();
    const own = { list: { days_to_show: 7 }, column: { days_to_show: 6 } };
    const five = { ...RECIPE, ...own, time_grid: { days_to_show: 5 } };
    expect(upgraded({ overlay: five }).overlay.days_to_show).toBeUndefined();
  });

  it('is one day for every view in a card that says 8, and Time Grid opens in Day', () => {
    const v8 = { config_version: 8, overlay: { days_to_show: 1 } };
    expect(days(v8)).toEqual(['time_grid', 'day', 1, 1, 1]);
  });
});

describe('Grid’s lanes', () => {
  const grid = (card: Raw) => (upgraded(card).time_grid as Raw | undefined)?.min_lane_width;

  it('keep v7’s 40px, which one day alone would no longer give them', () => {
    expect(grid({ lanes: true })).toBe(40);
    expect(grid({ view: 'grid', time_grid: { lanes: true, days_to_show: 1 } })).toBe(40);
    // The card's own width sized List's lanes alone.
    expect(grid({ lanes: true, min_lane_width: 90 })).toBe(40);
    expect(grid({ time_grid: { lanes: true, min_lane_width: 90 } })).toBe(90);
    // A width the card can't use leaves v7's own in force.
    expect(grid({ time_grid: { lanes: true, min_lane_width: 0 } })).toBe(40);
    expect(grid({ time_grid: { lanes: true, min_lane_width: 'wide' } })).toBe(40);
  });

  it('get no line where Grid draws none, or the card was written for v8', () => {
    expect(grid({ view: 'grid' })).toBeUndefined();
    expect(grid({ lanes: true, time_grid: { lanes: false } })).toBeUndefined();
    expect(grid({ config_version: 8, lanes: true })).toBeUndefined();
  });

  it('keep it full size where only full size draws them', () => {
    const full = upgraded({ overlay: { lanes: true } });
    expect(full.time_grid).toBeUndefined();
    expect((full.overlay as Raw).time_grid).toEqual({ min_lane_width: 40 });
    expect(upgraded({ lanes: true, overlay: { days_to_show: 9 } }).overlay).not.toHaveProperty(
      'time_grid.min_lane_width',
    );
  });
});

describe('what the editor still has to tell the author', () => {
  const ANNAS = [
    { entity: 'calendar.anna', event_type: 'timed' },
    { entity: 'calendar.anna', event_type: 'all_day', show_location: false },
    'calendar.ben',
    { entity: 'calendar.cafe', show_description: false, private: true },
  ];

  /** The calendars the editor names on opening a card, as it holds them. */
  const told = (card: Raw) => {
    const { working, hidden } = Editor.open(card);
    return hidden.map(({ entry, fields }) => ({
      held: (working.entities as Raw[])[entry],
      fields,
    }));
  };

  it('is taken with the upgrade: the entry that hides a detail, in its new place', () => {
    const card = { config_version: 5, entities: ANNAS };
    expect(told(card)).toEqual([
      {
        held: expect.objectContaining({ entity: 'calendar.anna', event_type: 'all_day' }),
        fields: ['location'],
      },
    ]);
    expect(JSON.stringify(Editor.open(card).working)).not.toContain('_hides');
  });

  it('names no calendar that stood under a profile already, though it is the same one', () => {
    const card = {
      config_version: 5,
      entities: [{ entity: 'calendar.anna', show_location: false }],
      profiles: [
        { id: 'a', calendars: [{ entity: 'calendar.anna', show_description: false }] },
        { id: 'b', calendars: [{ entity: 'calendar.anna', show_location: false }] },
      ],
    };
    const [one, ...more] = told(card);
    expect(more).toEqual([]);
    expect(['a', 'b']).not.toContain(one.held[Editor.OWNER]);
    expect([one.held.entity, one.fields]).toEqual(['calendar.anna', ['location']]);
  });

  it('names what v7.3 names, on every card, and nothing once it was told', () => {
    let named = 0;
    CORPUS.forEach((card, at) => {
      const then = toldBefore(card) ? [] : hiddenDetails(card);
      // Every card with something to tell, and one in ten of the rest.
      if (then.length === 0 && at % 10 !== 0) return;
      const now = told(card).map(({ held }) => held.entity as string);
      const before = then.map(({ entry }) => (card.entities as Raw[])[entry].entity as string);
      expect(now.sort()).toEqual(before.sort());
      named += now.length;
    });
    expect(named).toBeGreaterThan(10);
    for (const config_version of [6, 7, 8]) {
      expect(told({ config_version, entities: ANNAS })).toEqual([]);
    }
  });
});

describe('the forecast', () => {
  it('for every layout at once becomes each one’s own, over what their blocks say', () => {
    const card = {
      weather: { entity: 'weather.home', event: { show_temp: false } },
      weather_entity: 'weather.other',
      list: { weather: { position: 'event' } },
      month: { weather: { position: 'event' } },
    };
    const weather = { position: 'date', event: { show_temp: false } };
    expect(upgraded(card)).toEqual({
      weather_entity: 'weather.home',
      agenda: { weather },
      time_grid: { weather },
    });
  });

  it('stays each mode’s own where List and Columns differ in any part of it', () => {
    const [list, column] = ['date', 'both'].map((position) => ({ weather: { position } }));
    expect(upgraded({ list, column })).toEqual({ agenda: { list, day_cards: column } });
    expect(upgraded({ list })).toEqual({ agenda: { list } });
    expect(upgraded({ list, column: { ...list, event_gap: '1px' } })).toEqual({
      agenda: { ...list, day_cards: { event_gap: '1px' } },
    });
  });

  it('of full size is said once as well, unless the card has one for a mode', () => {
    const date = { weather: { position: 'date', date: { show_high_temp: false } } };
    const event = { weather: { position: 'event' } };
    const base = { weather_entity: 'weather.home' };
    const agendaOf = (list: Raw, column: Raw) => {
      const card = { ...base, list, column, overlay: { list: event, column: event } };
      const { agenda, overlay } = upgraded(card);
      // Either way it draws what v7 drew: full size's own over the card's, part by part.
      const drawn = composeFullSize(upgraded(card));
      for (const [mode, own] of [
        ['list', list],
        ['day_cards', column],
      ] as const) {
        const weather = nearest(drawn, { layout: 'agenda', mode }, 'weather')?.value as Raw;
        expect(weather.position).toBe('event');
        expect(weather.date?.show_high_temp).toBe(own.weather?.date?.show_high_temp);
      }
      return [agenda, overlay.agenda];
    };
    expect(agendaOf(date, date)).toEqual([date, event]);
    expect(agendaOf({}, {})).toEqual([undefined, event]);
    const [, apart] = agendaOf(date, {});
    expect(Object.keys(apart)).not.toContain('weather');
  });

  it('that full size keeps off is said once, what it would show then with it', () => {
    const own = { weather: { position: 'event', event: { show_temp: false } } };
    const { overlay } = upgraded({
      weather: { entity: 'weather.home', position: 'none' },
      overlay: { list: own, column: own },
    });
    const weather = { position: 'none', event: { show_temp: false } };
    expect(overlay.agenda).toEqual({ weather });
  });

  it('is read by List and Day Cards, and by no Summary', () => {
    const card = upgraded({ weather: { entity: 'weather.home' } });
    const line = (mode: 'list' | 'summary' | 'day_cards') =>
      nearest(card, { layout: 'agenda', mode }, 'weather')?.from;
    expect([line('list'), line('summary'), line('day_cards')]).toEqual([
      'layout',
      undefined,
      'layout',
    ]);
  });

  it("wakes in full size where only the card's older one kept it asleep", () => {
    const card = {
      weather: { entity: 'weather.home' },
      month: { weather: { position: 'event' } },
      overlay: { weather: null, weather_entity: 'weather.lake' },
    };
    const { overlay } = upgraded(card);
    expect(overlay.weather_entity).toBe('weather.lake');
    expect(overlay.month.weather.position).toBe('event');
    expect(overlay.agenda).toEqual({ weather: { position: 'none' } });
  });
});
