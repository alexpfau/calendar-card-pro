/**
 * v8's configuration as today's card reads it (`config/v8/runtime.ts`): that `setConfig`'s own
 * steps, over what it returns, resolve every option to the nearest line written, and that the four
 * views, the switcher and To-dos follow v8's layouts and modes.
 */
import { describe, expect, it } from 'vitest';

import { membersOf } from './helpers/config-types';
import { configure } from './helpers/v8-candidate';
import { ANNA, type Raw, chooser, newBlocks, omit, someOptions } from './helpers/v8-cards';
import { DEFAULT_CONFIG, coercePixelLength, switcherEntries } from '../src/config/config';
import * as DayLine from '../src/config/day-line';
import {
  LAYOUTS,
  LAYOUT_NAMES,
  appliesToMode,
  displayOptions,
  modesOf,
  viewOf,
} from '../src/config/v8/layouts';
import { composeFullSize } from '../src/config/v8/overlay';
import {
  emptyMeansNothing,
  layoutModes,
  narrowStart,
  nearest,
  readStarts,
} from '../src/config/v8/resolve';
import { placeOf, toRuntime, viewBlock } from '../src/config/v8/runtime';
import type { Layout, Mode, ModeOf } from '../src/config/v8/types';
import {
  COLUMN_DEFAULTS,
  MONTH_DEFAULTS,
  QUIET_MONTH_NAME,
  QUIET_MONTH_RULE,
  TIME_GRID_DEFAULTS,
  VIEW_BLOCKS,
  appliesToView,
  hasQuietMonths,
  isPinned,
  isZeroLength,
  monthPageDays,
  namesWeeks,
  narrowFit,
  resolveCardSize,
  resolveColumnOption,
  resolveCompactCardSize,
  resolveEffectiveConfig,
  resolveMinDayWidth,
  resolveMinDaysToShow,
  resolveMonthOption,
  resolveTimeGridOption,
  smallMonthConfig,
} from '../src/config/view';
import { VIEWS } from '../src/config/views';

/** The nearest line for an option, looked for by hand. */
function byHand(card: Raw, blocks: ReadonlyArray<Raw | undefined>, key: string): unknown {
  const inherits: Record<string, (value: unknown) => boolean> = {
    past_event_opacity: (value) => typeof value !== 'number',
    min_lane_width: (value) => typeof value !== 'number',
    countdown_max_days: (value) => typeof value !== 'number',
  };
  const says = (block: Raw | undefined) =>
    block !== undefined && key in block && !inherits[key]?.(block[key]);
  return [...blocks, card].find(says)?.[key];
}

describe('the nearest line wins', () => {
  const choose = chooser(5);
  const CARDS: Raw[] = Array.from({ length: 400 }, () => ({
    ...ANNA,
    config_version: 8,
    ...someOptions(choose, 0.3),
    ...newBlocks(choose, true),
  }));
  const READS = {
    list: (card: Raw) => [card.agenda?.list, card.agenda],
    column: (card: Raw) => [card.agenda?.day_cards, card.agenda],
    grid: (card: Raw) => [card.time_grid?.days, card.time_grid],
    month: (card: Raw) => [card.month?.full_month, card.month],
  };

  /** What a list has for a line beside a month's name, by the lines there are for it. */
  const quiet = (card: Raw, key: string): unknown => {
    const said = (of: string) => byHand(card, READS.list(card), of) ?? undefined;
    const width = said('month_separator_width');
    if (
      said('month_separator_label') === false ||
      (width !== undefined && !isZeroLength(width as string))
    )
      return undefined;
    if (key === 'month_separator_width') return QUIET_MONTH_RULE[key];
    if (said('month_separator_color') !== undefined) return undefined;
    if (key === 'month_separator_color')
      return width === undefined ? QUIET_MONTH_RULE[key] : undefined;
    return key === 'month_separator_label_color' ? QUIET_MONTH_NAME : undefined;
  };

  /** The options the card resolves to something else. */
  const wrong = (card: Raw, runtime: Raw) => {
    const { merged } = configure(runtime);
    return VIEWS.flatMap((view) => {
      const effective = resolveEffectiveConfig(merged, view) as unknown as Raw;
      return VIEW_BLOCKS[view]!.overrideKeys.filter((key) => {
        if (isPinned(view, key)) return false;
        const value = byHand(card, READS[view](card), key);
        // Unwritten, the layout's own default comes before the card's; reset, only the card's is left.
        const own = VIEW_BLOCKS[view]!.defaultOverrides[key];
        const beside = view === 'list' ? quiet(card, key) : undefined;
        const shipped = beside ?? (DEFAULT_CONFIG as unknown as Raw)[key];
        const want = value === undefined ? (own ?? shipped) : (value ?? shipped);
        const drawn = coercePixelLength(key, want) ?? null;
        return String(effective[key] ?? null) !== String(drawn);
      }).map((key) => `${view}.${key}`);
    });
  };

  it('over the layout’s own default, in every view', () => {
    expect(CARDS.flatMap((card) => wrong(card, toRuntime(card)))).toEqual([]);
  });

  it.each<[string, (runtime: Raw, card: Raw) => Raw]>([
    [
      "v7's order, where a default beats the card",
      (runtime, card) => {
        const grid = { ...runtime.time_grid };
        for (const [key, value] of Object.entries(grid)) {
          if (value === card[key] && !(key in (card.time_grid ?? {}))) delete grid[key];
        }
        return { ...runtime, time_grid: grid };
      },
    ],
    ['a mode’s line left out', (runtime, card) => ({ ...runtime, column: card.agenda ?? {} })],
  ])('is caught with %s', (_name, fault) => {
    expect(CARDS.some((card) => wrong(card, fault(toRuntime(card), card)).length > 0)).toBe(true);
  });

  it('names where it found it', () => {
    const card = { days_to_show: 3, agenda: { days_to_show: 5, list: { days_to_show: 7 } } };
    const at = (layout: Layout, mode: Mode) => nearest(card, { layout, mode }, 'days_to_show');
    expect(at('agenda', 'list')).toEqual({ value: 7, from: 'mode' });
    expect(at('agenda', 'day_cards')).toEqual({ value: 5, from: 'layout' });
    expect(at('time_grid', 'days')).toEqual({ value: 3, from: 'card' });
    expect(nearest({}, { layout: 'agenda', mode: 'list' }, 'days_to_show')).toBeUndefined();
  });

  it('reads a height no card can have as none, where one is there to fall back on', () => {
    const card = { compact_card_height: '300px', agenda: { compact_card_height: 'tall' } };
    const at = { layout: 'agenda', mode: 'list' } as const;
    expect(nearest(card, at, 'compact_card_height')?.value).toBe('300px');
    // Any other option's is a line like another, and resets it.
    const reset = { card_height: '300px', agenda: { card_height: 'tall' } };
    expect(nearest(reset, at, 'card_height')?.value).toBe('tall');
  });
});

describe('what each mode reads', () => {
  it('is what its view read, and what is its own only there', () => {
    for (const layout of ['agenda', 'time_grid', 'month'] as const) {
      for (const mode of modesOf(layout)) {
        const view = viewOf({ layout, mode });
        for (const key of displayOptions({ layout, mode })) {
          // Year has no block of v7's, so its options apply as its row says.
          const applies = view === 'year' || appliesToView(key, view!);
          expect(appliesToMode(key, { layout, mode })).toBe(applies);
        }
        for (const key of LAYOUTS[layout].modes[mode].own) {
          const readers = modesOf(layout).filter((each) =>
            appliesToMode(key, { layout, mode: each }),
          );
          // Two modes may each have one of their own by the same name, as `scroll` is List's and Summary's.
          const owners = modesOf(layout).filter((each) =>
            LAYOUTS[layout].modes[each].own.some((own) => own === key),
          );
          expect(owners).toContain(mode);
          expect([key, readers]).toEqual([key, owners]);
        }
      }
    }
  });

  it('is what its types say, option by option, in every mode', () => {
    const TYPES = {
      agenda: [
        'AgendaBlock',
        {
          list: 'AgendaListBlock',
          column_list: 'AgendaColumnListBlock',
          day_cards: 'AgendaDayCardsBlock',
          summary: 'AgendaSummaryBlock',
        },
      ],
      time_grid: ['TimeGridBlock', { day: 'TimeGridDayBlock', days: 'TimeGridDaysBlock' }],
      month: [
        'MonthBlock',
        { full_month: 'MonthModeBlock', weeks: 'MonthWeeksBlock', day_list: 'MonthDayListBlock' },
      ],
      year: [
        'YearBlock',
        {
          planner: 'YearPlannerBlock',
          month_columns: 'YearMonthColumnsBlock',
          dates: 'YearModeBlock',
        },
      ],
    } satisfies { [L in Layout]: [string, Record<ModeOf[L], string>] };
    const names = Object.values(TYPES).flatMap(([layout, modes]) => [
      layout,
      ...Object.values(modes),
    ]);
    const members = membersOf(['src/config/v8/types.ts'], names);
    const sorted = (...keys: ReadonlyArray<string>[]) => [...new Set(keys.flat())].sort();
    for (const layout of LAYOUT_NAMES) {
      const [block, modes] = TYPES[layout] as [string, Record<string, string>];
      const { shared, frame, modes: rows } = LAYOUTS[layout];
      expect(modesOf(layout)).toEqual(Object.keys(modes));
      const display = modesOf(layout).flatMap((mode) => displayOptions({ layout, mode }));
      expect([block, sorted(Object.keys(members[block]))]).toEqual([
        block,
        sorted(Object.keys(modes), frame, shared, display),
      ]);
      for (const mode of modesOf(layout)) {
        expect([mode, sorted(Object.keys(members[modes[mode]]))]).toEqual([
          mode,
          sorted(
            shared.filter((key) => !rows[mode].skips?.includes(key)),
            rows[mode].own,
            displayOptions({ layout, mode }),
          ),
        ]);
      }
    }
  });

  it('is found where it stands, in a mode nothing draws yet as well', () => {
    const at = (layout: Layout, mode: Mode, key: string, card: Raw) =>
      nearest(card, { layout, mode }, key);
    const card = { event_gap: '1px', agenda: { event_gap: '2px', summary: { event_gap: '3px' } } };
    expect(at('agenda', 'summary', 'event_gap', card)).toEqual({ value: '3px', from: 'mode' });
    const year = { show_countdown: true, year: { dates: { show_countdown: false } } };
    expect(at('year', 'dates', 'show_countdown', year)).toEqual({ value: false, from: 'mode' });
    expect(at('year', 'planner', 'show_countdown', year)).toEqual({ value: true, from: 'card' });
  });

  it('is the layout’s alone where it is about its menu', () => {
    const switched = (card: Raw) =>
      nearest(card, { layout: 'time_grid', mode: 'day' }, 'lanes_switch');
    expect(switched({ time_grid: { lanes_switch: false } })).toEqual({
      value: false,
      from: 'layout',
    });
    expect(switched({ lanes_switch: false })).toBeUndefined();
    expect(switched({ time_grid: { day: { lanes_switch: false } } })).toBeUndefined();
  });

  it('is nothing in a mode that doesn’t read what the others share', () => {
    const rows = { year: { max_rows: 4 } };
    const at = (mode: Mode) => nearest(rows, { layout: 'year', mode }, 'max_rows')?.value;
    expect([at('planner'), at('month_columns'), at('dates')]).toEqual([4, 4, undefined]);
    expect(appliesToMode('max_rows', { layout: 'year', mode: 'dates' })).toBe(false);
    const full = { layout: 'month', mode: 'full_month' } as const;
    expect(nearest({ month: { scroll: 'on' } }, full, 'scroll')).toBeUndefined();
  });

  it('says off where YAML made it a boolean', () => {
    const scroll = (value: unknown) =>
      nearest({ month: { scroll: value } }, { layout: 'month', mode: 'weeks' }, 'scroll')?.value;
    expect([false, 'off', 'auto'].map(scroll)).toEqual(['off', 'off', 'auto']);
    // No other option's booleans are touched.
    expect(
      nearest({ show_time: true }, { layout: 'month', mode: 'weeks' }, 'show_time')?.value,
    ).toBe(true);
  });

  it("stops at the mode for what is a mode's own, and at the layout for the forecast", () => {
    const at = { layout: 'time_grid', mode: 'days' } as const;
    expect(nearest({ time_grid: { min_day_width: 90 } }, at, 'min_day_width')).toBeUndefined();
    expect(
      nearest({ time_grid: { days: { min_day_width: 90 } } }, at, 'min_day_width')?.value,
    ).toBe(90);
    expect(nearest({ hour_height: '1px' }, at, 'hour_height')).toBeUndefined();
    expect(nearest({ time_grid: { hour_height: '1px' } }, at, 'hour_height')?.from).toBe('layout');
    expect(nearest({ weather: { position: 'date' } }, at, 'weather')).toBeUndefined();
  });
});

describe('one day of Grid beside several', () => {
  it('takes how a day fits from Several Days, and no other value of that mode', () => {
    const day = (time_grid: Raw) =>
      viewBlock({ time_grid }, 'grid', { layout: 'time_grid', mode: 'day' });
    const days = { min_day_width: 90, min_days_fallback: 'cramp', hour_height: '40px' };
    expect(day({ days })).toEqual({
      min_day_width: 90,
      min_days_fallback: 'cramp',
      days_to_show: 1,
    });
    expect(day({ hour_height: '60px', days }).hour_height).toBe('60px');
  });
});

describe('what opens, and what is offered', () => {
  const LISTS = {
    profiles: [{ id: 'a', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }],
  };
  const ON = { toolbar: { show: true } };
  /** What today's card opens in, the layout under To-dos, and its switcher. */
  const opens = (card: Raw) => {
    const { merged, todos } = configure(toRuntime({ ...ON, ...card }));
    const starts = todos.kind === 'todo-only' || todos.startsOnTodos ? 'todos' : merged.view;
    return [starts, merged.view, switcherEntries(merged, todos).join(' ')];
  };
  const ALL = 'list column grid month year';
  it.each<[string, Raw, string[]]>([
    ['nothing', ANNA, ['list', 'list', ALL]],
    ['Agenda in Day Cards', { ...ANNA, agenda: { mode: 'day_cards' } }, ['column', 'column', ALL]],
    ['a view that names nothing', { ...ANNA, view: 'list' }, ['list', 'list', ALL]],
    ['Time Grid', { ...ANNA, view: 'time_grid' }, ['grid', 'grid', ALL]],
    ['a list', { ...ANNA, view: 'month', views: ['time_grid'] }, ['month', 'month', 'grid month']],
    [
      'a list and one of Agenda’s modes',
      { ...ANNA, views: ['agenda', 'month'], agenda: { modes: ['day_cards'] } },
      ['column', 'column', 'column month'],
    ],
    [
      'a mode outside the modes',
      { ...ANNA, agenda: { mode: 'list', modes: ['day_cards', 'summary'] } },
      ['column', 'column', ALL],
    ],
    ['an empty list', { ...ANNA, view: 'month', views: [] }, ['month', 'month', '']],
    ['Year', { ...ANNA, view: 'year' }, ['year', 'year', ALL]],
    ['lists', LISTS, ['list', 'list', `${ALL} todos`]],
    [
      'lists, and To-dos left out',
      { ...LISTS, views: ['agenda'] },
      ['list', 'list', 'list column'],
    ],
    ['To-dos', { ...LISTS, view: 'todos' }, ['todos', 'list', `${ALL} todos`]],
    [
      'To-dos over Day Cards',
      { ...LISTS, view: 'todos', agenda: { mode: 'day_cards' } },
      ['todos', 'column', `${ALL} todos`],
    ],
    [
      'To-dos over the first view named',
      { ...LISTS, view: 'todos', views: ['month', 'agenda'] },
      ['todos', 'month', 'list column month todos'],
    ],
    [
      'To-dos on a card without lists',
      { ...ANNA, view: 'todos', agenda: { mode: 'day_cards' } },
      ['column', 'column', ALL],
    ],
  ])('%s', (_name, card, expected) => {
    expect(opens(card)).toEqual(expected);
  });

  it('offers a start whatever the list says, and keeps the author’s order apart', () => {
    const starts = readStarts({ view: 'year', views: ['month', 'agenda', 'x'] }, 'none');
    expect(starts.offered).toEqual(['agenda', 'month', 'year']);
    expect(starts.ordered).toEqual(['month', 'agenda', 'year']);
  });

  it('modes that name nothing leave the one the layout opens in', () => {
    expect(layoutModes({ month: { mode: 'weeks', modes: ['x'] } }, 'month')).toEqual({
      opens: 'weeks',
      offered: ['weeks'],
    });
  });

  it('a Time Grid of one day is Day and offers nothing else', () => {
    const DAY = { opens: 'day', offered: ['day'] };
    const BOTH = { opens: 'days', offered: ['day', 'days'] };
    const grid = (card: Raw) => layoutModes(card, 'time_grid');
    for (const card of [
      { days_to_show: 1 },
      { days_to_show: '1' },
      { time_grid: { days_to_show: 1, mode: 'days', modes: ['days'] } },
      { days_to_show: 5, time_grid: { days: { days_to_show: 1 } } },
    ]) {
      expect([card, grid(card)]).toEqual([card, DAY]);
    }
    for (const card of [
      {},
      { days_to_show: 5 },
      { days_to_show: 1, time_grid: { days_to_show: 5 } },
    ]) {
      expect([card, grid(card)]).toEqual([card, BOTH]);
    }
    // Its own values, and no other layout's modes.
    expect(placeOf({ days_to_show: 1 }, 'grid').mode).toBe('day');
    expect(layoutModes({ days_to_show: 1 }, 'agenda').offered).toHaveLength(4);
  });

  it('a narrow card has a start of its own', () => {
    const card = { view: 'month', agenda: { mode: 'day_cards', modes: ['day_cards'] } };
    const at = (narrow: Raw) => {
      const { config, below } = narrowStart({ ...card, narrow });
      return [readStarts(config, 'none').start, layoutModes(config, 'agenda').opens, below];
    };
    expect(at({})).toEqual(['month', 'day_cards', 600]);
    expect(at({ view: 'agenda' })).toEqual(['agenda', 'day_cards', 600]);
    expect(at({ view: 'agenda', mode: 'list', below: 480 })).toEqual(['agenda', 'list', 480]);
    expect(at({ mode: 'list' })).toEqual(['month', 'day_cards', 600]);
  });
});

describe('the modes a view draws', () => {
  it('stay with their view when another mode of the layout gets one of its own', () => {
    const row = LAYOUTS.month.modes as Record<string, { view?: string }>;
    const before = row.day_list;
    row.day_list = { ...before, view: undefined };
    try {
      expect(placeOf({ month: { mode: 'weeks' } }, 'month').mode).toBe('weeks');
      expect(placeOf({ month: { mode: 'day_list' } }, 'month').mode).toBe('full_month');
    } finally {
      row.day_list = before;
    }
    expect(placeOf({ month: { mode: 'day_list' } }, 'month').mode).toBe('day_list');
    expect(placeOf({ agenda: { mode: 'day_cards' } }, 'list').mode).toBe('list');
    expect(placeOf({ agenda: { mode: 'summary' } }, 'column').mode).toBe('day_cards');
    // List's view draws the Summary, the one of its two modes a card opens in or offers.
    const { mode, modes } = { mode: 'day_cards', modes: ['day_cards', 'summary'] };
    expect(placeOf({ agenda: { mode: 'summary' } }, 'list').mode).toBe('summary');
    expect(placeOf({ agenda: { mode, modes } }, 'list').mode).toBe('summary');
    expect(placeOf({ agenda: { mode, modes: [...modes, 'list'] } }, 'list').mode).toBe('list');
  });

  it.each(['list', 'column_list', 'summary', 'day_cards'] as const)(
    'a week’s dates in %s, with a line and no month’s name unless those are said',
    (mode) => {
      const view = mode === 'day_cards' ? 'column' : 'list';
      const read = (agenda: Raw, card: Raw = {}) => {
        const { merged } = configure(toRuntime({ ...ANNA, ...card, agenda: { mode, ...agenda } }));
        const config = resolveEffectiveConfig(merged, view);
        return [
          namesWeeks(merged, view),
          config.week_separator_width,
          config.week_separator_color,
          // Day Cards' dates name the month, so it has no name to leave out.
          view === 'list' ? config.month_separator_label : !namesWeeks(merged, view),
        ];
      };
      const DIVIDER = 'var(--divider-color)';
      const dates = { week_separator_label: true };
      expect(read({})).toEqual([false, '0px', undefined, true]);
      expect(read(dates)).toEqual([true, '1px', DIVIDER, false]);
      expect(read({ [mode]: dates })).toEqual([true, '1px', DIVIDER, false]);
      expect(read({ ...dates, [mode]: { week_separator_label: false } })).toEqual(read({}));
      // A line for the mode, for Agenda or for the whole card goes before what they bring.
      expect(read({ ...dates, [mode]: { week_separator_width: '0px' } })[1]).toBe('0px');
      expect(read({ ...dates, week_separator_color: 'red' })[2]).toBe('red');
      expect(read(dates, { week_separator_width: '3px' })[1]).toBe('3px');
      if (view === 'list') expect(read({ ...dates, month_separator_label: true })[3]).toBe(true);
      // The card's own line says nothing: only Agenda has them.
      expect(read({}, dates)).toEqual(read({}));
    },
  );

  it.each(['list', 'column_list', 'summary'] as const)(
    'a month’s name in %s in gray with a hairline, unless a line is written',
    (mode) => {
      const read = (agenda: Raw = {}, card: Raw = {}) => {
        const { merged } = configure(toRuntime({ ...ANNA, ...card, agenda: { mode, ...agenda } }));
        const config = resolveEffectiveConfig(merged, 'list');
        const { month_separator_width: width, month_separator_color: color } = config;
        return [width, color, config.month_separator_label_color, hasQuietMonths(merged)];
      };
      const [LINE, NAME, INK] = [
        'var(--divider-color)',
        'var(--secondary-text-color)',
        'var(--primary-text-color)',
      ];
      const QUIET = ['1px', LINE, NAME, true];
      expect(read()).toEqual(QUIET);
      // Without a line, the name alone; without the name, neither.
      expect(read({ month_separator_width: '0px' })).toEqual(['0px', INK, NAME, false]);
      const none = ['0px', INK, undefined, false];
      for (const off of [false, null]) {
        expect(read({ month_separator_label: off })).toEqual(none);
        expect(read({}, { month_separator_label: off })).toEqual(none);
      }
      expect(read({ week_separator_label: true })).toEqual(none);
      expect(read({ week_separator_label: true, month_separator_label: true })).toEqual(QUIET);
      // A line of the author's is his in all, wherever it stands, and so is a color.
      for (const said of [
        read({ month_separator_width: '2px' }),
        read({}, { month_separator_width: '2px' }),
      ]) {
        expect(said).toEqual(['2px', INK, undefined, false]);
      }
      expect(read({ month_separator_color: 'red' })).toEqual(['1px', 'red', undefined, true]);
      expect(read({ month_separator_label_color: 'red' })).toEqual(['1px', LINE, 'red', true]);
      // Day Cards have no name, and no line for one.
      const { merged } = configure(toRuntime({ ...ANNA, agenda: { mode: 'day_cards' } }));
      expect(resolveEffectiveConfig(merged, 'column').month_separator_width).toBe('0px');
    },
  );

  it('Month in weeks, by its count', () => {
    const month = (block: Raw) => {
      const { merged } = configure(toRuntime({ ...ANNA, month: block }));
      return [resolveMonthOption(merged, 'start'), resolveMonthOption(merged, 'weeks')];
    };
    expect(month({ mode: 'weeks', weeks: { count: 4 } })).toEqual(['week', 4]);
    // Four where nobody wrote a count; an upgraded card carries the six it showed.
    expect(month({ mode: 'weeks' })).toEqual(['week', 4]);
    // A count that waits is no start.
    expect(month({ weeks: { count: 4 } })[0]).toBe('month');
  });

  it('Time Grid in Day: one day, with Day’s own values', () => {
    const card = {
      ...ANNA,
      days_to_show: 5,
      time_grid: {
        mode: 'day',
        hour_height: '40px',
        day: { hour_height: '56px' },
        days: { min_day_width: 90 },
      },
    };
    const { merged } = configure(toRuntime(card));
    expect(resolveEffectiveConfig(merged, 'grid').days_to_show).toBe(1);
    expect(resolveTimeGridOption(merged, 'hour_height')).toBe('56px');
    expect(resolveTimeGridOption(merged, 'min_day_width')).toBe(90);
    expect(placeOf(card, 'grid')).toEqual({ layout: 'time_grid', mode: 'day' });
    expect(resolveEffectiveConfig(merged, 'list').days_to_show).toBe(5);
  });
});

describe('an option whose default is that nobody wrote it', () => {
  /** Everything the card asks a view's options for, whether one was written among it. */
  const observed = (raw: Raw, view: (typeof VIEWS)[number]) => {
    const { merged, raw: written, todos } = configure({ config_version: 7, ...raw });
    const effective = resolveEffectiveConfig(merged, view);
    const options = omit(effective as Raw, 'list', 'column', 'time_grid', 'month');
    const line = view === 'list' && DayLine.drawsDayLine(written, view, todos);
    return JSON.stringify([
      // Every reader of an option without a built-in value takes `null` as none.
      Object.entries(options).filter(([, value]) => (value ?? null) !== null),
      line && DayLine.withDayLine(effective, written, view)._dayLine,
      DayLine.writtenDayLine(written, view),
      [resolveCardSize(merged, view), resolveCardSize(merged, view, 'narrow')],
      view === 'list' && resolveCompactCardSize(merged),
      (view === 'column' || view === 'grid') && [
        resolveMinDayWidth(merged, view),
        resolveMinDaysToShow(merged, view),
        narrowFit(merged, view),
      ],
      Object.keys(TIME_GRID_DEFAULTS).map((key) => resolveTimeGridOption(merged, key as never)),
      Object.keys(MONTH_DEFAULTS).map((key) => resolveMonthOption(merged, key as never)),
      Object.keys(COLUMN_DEFAULTS).map((key) => resolveColumnOption(merged, key as never)),
    ]);
  };

  it('is one full size can take away, and no other tells a default from nothing', () => {
    const CARD = {
      profiles: [{ id: 'a', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }],
    };
    const told = VIEWS.flatMap((view) => {
      const { blockKey, overrideKeys, onlyKeys, onlyDefaults, defaultOverrides } =
        VIEW_BLOCKS[view]!;
      const nothing = observed(CARD, view);
      return [...overrideKeys, ...onlyKeys].filter((key) => {
        const shipped = defaultOverrides[key] ?? (DEFAULT_CONFIG as unknown as Raw)[key];
        const value = shipped ?? onlyDefaults[key] ?? null;
        return observed({ ...CARD, [blockKey]: { [key]: value } }, view) !== nothing;
      });
    });
    // Their built-in values follow the day line, which reads the top level: written, they stand.
    const byDayLine = ['date_vertical_alignment', 'event_gap'];
    const sensitive = [...new Set(told)].filter((key) => !byDayLine.includes(key));
    expect(sensitive).toEqual(
      expect.arrayContaining(['today_indicator_position', 'min_days_to_show']),
    );
    expect(sensitive.filter((key) => !emptyMeansNothing(key))).toEqual([]);
    // Most options say the same either way, and an empty line resets them.
    expect(emptyMeansNothing('event_font_size')).toBe(false);
  });
});

describe('the small month a card draws where its mode doesn’t fit', () => {
  const month = (block: Raw) =>
    configure(toRuntime({ ...ANNA, config_version: 8, view: 'month', month: block })).merged;
  const drawn = (block: Raw) =>
    resolveEffectiveConfig(smallMonthConfig(month(block)), 'month') as unknown as Raw;
  /** Options a small month reads, each with two values that are not its default. */
  const LINES: Raw = {
    show_month: false,
    show_location: true,
    event_font_size: '19px',
    show_week_numbers: 'iso',
    time_format: 12,
    weather: { position: 'none' },
    weekend_background_color: 'red',
    today_background_color: 'blue',
    narrow_card_height: '321px',
  };

  it('reads the Day List’s lines and not the mode’s, as a card set to the Day List', () => {
    const elsewhere = { show_month: true, event_font_size: '30px', weather: { position: 'event' } };
    for (const mode of ['full_month', 'weeks'] as const) {
      const card = { mode, [mode]: elsewhere, day_list: LINES };
      const own = drawn({ mode: 'day_list', day_list: LINES });
      const { month: block, ...rest } = drawn(card);
      const { month: asked, ...expected } = own;
      expect(rest).toEqual(expected);
      for (const key of Object.keys(LINES)) {
        expect((block as Raw)[key], `${mode} ${key}`).toEqual((asked as Raw)[key]);
      }
      // Drawn in its mode, it reads the mode's.
      expect(resolveEffectiveConfig(month(card), 'month').event_font_size).toBe('30px');
      // A line of the mode's alone doesn't reach the small month, and one for Month does.
      expect(drawn({ mode, [mode]: { event_font_size: '30px' } }).event_font_size).toBe(
        DEFAULT_CONFIG.event_font_size,
      );
      expect(drawn({ mode, event_font_size: '22px' }).event_font_size).toBe('22px');
    }
  });

  it('keeps the weeks of a card set to Weeks', () => {
    const card = { mode: 'weeks', weeks: { count: 3 }, day_list: { show_month: false } };
    expect(monthPageDays(smallMonthConfig(month(card)))).toBe(21);
    expect(monthPageDays(smallMonthConfig(month({ ...card, mode: 'full_month' })))).toBe(42);
  });

  it('is the card’s own configuration where the two say the same', () => {
    const plain = month({ show_month: false });
    expect(smallMonthConfig(plain)).toBe(plain);
    const small = month({ day_list: { show_month: false } });
    expect(smallMonthConfig(small)).toBe(smallMonthConfig(small));
  });
});

describe('full size, in v8’s shape', () => {
  it('takes the card’s blocks without size, limits and counts, and opens in its own view', () => {
    const card = {
      ...ANNA,
      config_version: 8,
      view: 'month',
      views: ['month'],
      narrow: { view: 'agenda' },
      height: '300px',
      days_to_show: 2,
      agenda: {
        mode: 'day_cards',
        compact_events_to_show: 3,
        list: { days_to_show: 9, card_height: '1px', event_gap: '4px' },
      },
      month: { day_list: { narrow_card_height: '1px', scroll: 'off' } },
      todos: { rings: 'left' },
      // Its lists and what they do are the opener's, whatever stands here.
      overlay: {
        agenda: { event_gap: '9px' },
        toolbar: { search: false },
        todos: { rings: 'off' },
      },
    };
    const full = composeFullSize(card);
    expect(full.todos).toEqual(card.todos);
    expect(full.view).toBe('time_grid');
    expect([full.views, full.narrow, full.height, full.config_version]).toEqual([
      undefined,
      undefined,
      undefined,
      8,
    ]);
    expect(full.agenda).toEqual({
      mode: 'day_cards',
      event_gap: '9px',
      list: { event_gap: '4px' },
    });
    expect(full.month).toEqual({ day_list: { scroll: 'off' } });
    expect(full.days_to_show).toBe(7);
    expect('config_version' in composeFullSize({ ...card, config_version: undefined })).toBe(false);
    // A line for a mode beats one for its layout, wherever each stands.
    expect(nearest(full, { layout: 'agenda', mode: 'list' }, 'event_gap')?.value).toBe('4px');
  });

  it('takes its to-dos from the card, whatever overlay says about them', () => {
    const card = { ...ANNA, todos: { sidebar: 'auto' }, overlay: { todos: { sidebar: 'open' } } };
    expect(composeFullSize(card).todos).toEqual({ sidebar: 'auto' });
    expect('todos' in composeFullSize({ ...ANNA, overlay: { todos: {} } })).toBe(false);
  });

  it('strips the modes’ blocks of size and nothing the card doesn’t know', () => {
    const odd = { odd: { card_height: '1px' }, list: { card_height: '2px' } };
    const full = composeFullSize({ agenda: odd, overlay: { time_grid: odd } });
    expect(full.agenda).toEqual({ odd: odd.odd, list: {} });
    expect(full.time_grid).toEqual(odd);
  });

  it('takes a line away where overlay says none', () => {
    for (const key of ['countdown_max_days', 'min_days_to_show']) {
      const card = { agenda: { day_cards: { [key]: 2 } } };
      const place = { layout: 'agenda', mode: 'day_cards' } as const;
      const full = (value: unknown) =>
        nearest(
          composeFullSize({ ...card, overlay: { agenda: { day_cards: { [key]: value } } } }),
          place,
          key,
        );
      expect([key, full(null)]).toEqual([key, undefined]);
      expect([key, full(4)?.value]).toEqual([key, 4]);
    }
  });
});
