/**
 * v8's configuration as today's card reads it (`config/v8/runtime.ts`): that `setConfig`'s own
 * steps, over what it returns, resolve every option to the nearest line written, and that the four
 * views, the switcher and To-dos follow v8's layouts and modes.
 */
import { describe, expect, it } from 'vitest';

import { configure } from './helpers/v8-candidate';
import { ANNA, type Raw, chooser, newBlocks, someOptions } from './helpers/v8-cards';
import { DEFAULT_CONFIG, coercePixelLength, switcherEntries } from '../src/config/config';
import { LAYOUTS, appliesToMode, displayOptions, modesOf, viewOf } from '../src/config/v8/layouts';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes, narrowStart, nearest, readStarts } from '../src/config/v8/resolve';
import { placeOf, toRuntime } from '../src/config/v8/runtime';
import type { Layout, Mode } from '../src/config/v8/types';
import {
  VIEW_BLOCKS,
  appliesToView,
  isPinned,
  resolveEffectiveConfig,
  resolveMonthOption,
  resolveTimeGridOption,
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
        const shipped = (DEFAULT_CONFIG as unknown as Raw)[key];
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
          expect(appliesToMode(key, { layout, mode })).toBe(appliesToView(key, view!));
        }
        for (const key of LAYOUTS[layout].modes[mode].own) {
          const readers = modesOf(layout).filter((each) =>
            appliesToMode(key, { layout, mode: each }),
          );
          expect([key, readers]).toEqual([key, [mode]]);
        }
      }
    }
    // Nothing draws these yet, so no display option reaches them.
    for (const [layout, mode] of [
      ['agenda', 'summary'],
      ['year', 'planner'],
    ] as const) {
      expect(displayOptions({ layout, mode })).toEqual([]);
      expect(appliesToMode('event_font_size', { layout, mode })).toBe(false);
    }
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
  const ALL = 'list column grid month';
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
      ['column', 'column', 'column grid month'],
    ],
    ['an empty list', { ...ANNA, view: 'month', views: [] }, ['month', 'month', '']],
    ['Year, which nothing draws yet', { ...ANNA, view: 'year' }, ['list', 'list', ALL]],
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
  it('Month in weeks, by its count', () => {
    const month = (block: Raw) => {
      const { merged } = configure(toRuntime({ ...ANNA, month: block }));
      return [resolveMonthOption(merged, 'start'), resolveMonthOption(merged, 'weeks')];
    };
    expect(month({ mode: 'weeks', weeks: { count: 4 } })).toEqual(['week', 4]);
    expect(month({ mode: 'weeks' })).toEqual(['week', 6]);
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
      overlay: { agenda: { event_gap: '9px' }, toolbar: { search: false } },
    };
    const full = composeFullSize(card);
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
    // A line for a mode beats one for its layout, wherever each stands.
    expect(nearest(full, { layout: 'agenda', mode: 'list' }, 'event_gap')?.value).toBe('4px');
  });
});
