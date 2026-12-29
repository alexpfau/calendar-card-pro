/**
 * Old and new lines in one card (`config/v8/migrate.ts`): both count, and where they say the same
 * thing for the same layout and surface the new one wins, also over a more exact old one.
 */
import { describe, expect, it } from 'vitest';

import * as v7 from './fixtures/v7-oracle/reader.mjs';
import { membersOf } from './helpers/config-types';
import { ANNA, type Raw, chooser, mixedCard, omit } from './helpers/v8-cards';
import { DEFAULT_CONFIG, coercePixelLength } from '../src/config/config';
import {
  COMPACT_OPTIONS,
  DAY_COUNT_OPTIONS,
  SIZE_OPTIONS,
  overlayConfig,
} from '../src/config/overlay';
import { LAYOUT_NAMES, modesOf } from '../src/config/v8/layouts';
import { migrate } from '../src/config/v8/migrate';
import { composeFullSize } from '../src/config/v8/overlay';
import { isWritten, layoutModes, nearest } from '../src/config/v8/resolve';
import { shapeOf, splitLines } from '../src/config/v8/shape';
import { type Layout, type Mode, V8_KEYS } from '../src/config/v8/types';
import { VIEW_BLOCKS } from '../src/config/view';

type Card = Record<string, unknown>;
const isBlock = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A card's options as v8 reads them, on the dashboard and full size. */
function reads(card: Raw) {
  const config = migrate({ ...ANNA, ...card });
  const at = (from: Card) => (layout: Layout, mode: Mode, key: string) =>
    nearest(from, { layout, mode }, key)?.value;
  // A card without a height says so once it is upgraded (`v8-migrate.test.ts`).
  const own = 'card_height' in card || card.config_version === 8 ? [] : ['card_height'];
  const saved = omit(config, 'profiles', 'config_version', ...own);
  return { card: at(config), full: at(composeFullSize(config)), saved, config };
}

describe('each case, before the save and in what is saved', () => {
  it('five days under column and seven under agenda: seven, and nothing of the five is left', () => {
    for (const config_version of [undefined, 7, 8]) {
      const { card, saved } = reads({
        ...(config_version && { config_version }),
        column: { days_to_show: 5 },
        agenda: { days_to_show: 7 },
      });
      for (const mode of ['list', 'day_cards'] as const) {
        expect(card('agenda', mode, 'days_to_show')).toBe(7);
      }
      expect(saved).toEqual({ agenda: { days_to_show: 7 } });
    }
  });

  it.each<[string, Raw, Raw]>([
    [
      'no conflict keeps both',
      { column: { days_to_show: 5 }, agenda: { list: { show_location: false } } },
      { agenda: { list: { show_location: false }, day_cards: { days_to_show: 5 } } },
    ],
    [
      'a new line for one mode leaves the other',
      {
        list: { event_gap: '4px' },
        column: { event_gap: '9px' },
        agenda: { day_cards: { event_gap: '7px' } },
      },
      { agenda: { list: { event_gap: '4px' }, day_cards: { event_gap: '7px' } } },
    ],
    [
      'no default is kept against a new line',
      { config_version: 7, show_empty_days: false, agenda: { show_empty_days: false } },
      {
        show_empty_days: false,
        agenda: { show_empty_days: false },
        time_grid: { show_empty_days: true },
      },
    ],
    [
      'nor any default, in a card that says 8',
      { config_version: 8, show_empty_days: false, column: { event_gap: '4px' } },
      { show_empty_days: false, agenda: { day_cards: { event_gap: '4px' } } },
    ],
    [
      'the start',
      { view: 'column', agenda: { mode: 'list' } },
      { view: 'agenda', agenda: { mode: 'list' } },
    ],
    [
      'the switcher',
      { toolbar: { view_switcher_layouts: ['column', 'grid'] }, views: ['agenda', 'month'] },
      { views: ['agenda', 'month'] },
    ],
    [
      'a new mode the old list leaves out',
      {
        view: 'column',
        toolbar: { view_switcher_layouts: ['column', 'grid', 'month'] },
        agenda: { mode: 'list' },
      },
      {
        view: 'agenda',
        views: ['agenda', 'time_grid', 'month'],
        agenda: { mode: 'list', modes: ['list', 'day_cards'] },
        overlay: { agenda: { modes: ['list', 'summary', 'day_cards'] } },
      },
    ],
    [
      'the month',
      { month: { start: 'week', mode: 'full_month' } },
      { month: { mode: 'full_month' } },
    ],
    [
      "the narrow month's height",
      { month: { narrow_card_height: '300px', day_list: { narrow_card_height: '400px' } } },
      { month: { day_list: { narrow_card_height: '400px' } } },
    ],
    [
      'full size',
      { overlay: { column: { days_to_show: 5 }, agenda: { days_to_show: 7 } } },
      { overlay: { agenda: { days_to_show: 7 } } },
    ],
    [
      'the card and full size are two surfaces',
      { overlay: { column: { days_to_show: 5 } }, agenda: { days_to_show: 7 } },
      { agenda: { days_to_show: 7 }, overlay: { agenda: { day_cards: { days_to_show: 5 } } } },
    ],
    [
      'a forecast, whole',
      {
        weather_entity: 'weather.home',
        column: { weather: { position: 'event', event: { show_temp: false } } },
        agenda: { weather: { position: 'date' } },
      },
      { weather_entity: 'weather.home', agenda: { weather: { position: 'date' } } },
    ],
    [
      'a line that stands for no value beats nothing',
      { column: { past_event_opacity: 30 }, agenda: { past_event_opacity: 'x' } },
      { agenda: { past_event_opacity: 'x', day_cards: { past_event_opacity: 30 } } },
    ],
    [
      'nor does a height no card can have',
      { month: { narrow_card_height: '300px', day_list: { narrow_card_height: 'tall' } } },
      { month: { day_list: { narrow_card_height: '300px' } } },
    ],
    [
      'one that resets its option wins',
      { column: { days_to_show: 5 }, agenda: { days_to_show: null } },
      { agenda: { days_to_show: null } },
    ],
    [
      'a line for the whole card is on neither side',
      { days_to_show: 3, column: { days_to_show: 5 }, agenda: { list: { days_to_show: 9 } } },
      { days_to_show: 3, agenda: { list: { days_to_show: 9 }, day_cards: { days_to_show: 5 } } },
    ],
  ])('%s', (_name, card, saved) => {
    expect(reads(card).saved).toEqual(saved);
    // Read again from what was saved, it says the same.
    expect(reads(saved).config).toEqual(migrate({ ...ANNA, ...saved, config_version: 8 }));
  });

  it('a line written for one mode stays that mode’s, though an old block says the same', () => {
    const line = { show_time: false };
    const { saved } = reads({ column: line, agenda: { mode: 'summary', list: line } });
    expect(saved).toEqual({ agenda: { mode: 'summary', list: line, day_cards: line } });
    const full = reads({ overlay: { list: line, agenda: { day_cards: line } } });
    expect(full.saved.overlay).toEqual({ agenda: { list: line, day_cards: line } });
  });

  it('a forecast counts whole over one List and Columns share', () => {
    const event = { show_temp: false };
    const shared = { weather: { position: 'event', event } };
    const { card } = reads({
      weather_entity: 'weather.home',
      list: shared,
      column: shared,
      agenda: { weather: { position: 'date' } },
    });
    expect(card('agenda', 'list', 'weather')).toEqual({ position: 'date' });
    const { full } = reads({
      weather_entity: 'weather.home',
      overlay: { list: shared, column: shared, agenda: { weather: { position: 'date' } } },
    });
    expect(full('agenda', 'day_cards', 'weather')).toEqual({ position: 'date' });
  });

  it('a new forecast full size beats the card’s old ones, before the save and after', () => {
    const old = { weather: { position: 'date', date: { show_low_temp: true } } };
    const cases: [Raw, Layout, Mode][] = [
      [{ list: old, overlay: { agenda: { weather: { position: 'event' } } } }, 'agenda', 'list'],
      [
        { column: old, overlay: { agenda: { day_cards: { weather: { position: 'event' } } } } },
        'agenda',
        'day_cards',
      ],
      [
        { time_grid: old, overlay: { time_grid: { days: { weather: { position: 'event' } } } } },
        'time_grid',
        'days',
      ],
    ];
    for (const [card, layout, mode] of cases) {
      const first = reads({ weather_entity: 'weather.home', ...card });
      for (const { full } of [first, reads(first.saved)]) {
        const drawn = full(layout, mode, 'weather') as Raw;
        // Whole: nothing of the old one's, which showed the low.
        expect([layout, mode, drawn.position]).toEqual([layout, mode, 'event']);
        expect(drawn.date?.show_low_temp ?? false).toBe(false);
      }
      expect((first.card(layout, mode, 'weather') as Raw).position).toBe('date');
    }
    // One that says the same place away.
    const none = reads({
      weather_entity: 'weather.home',
      list: old,
      overlay: { agenda: { weather: { position: 'none' } } },
    });
    expect((none.full('agenda', 'list', 'weather') as Raw).position).toBe('none');
  });

  it('a new mode full size opens what it says, whatever the old list offers', () => {
    const opens = (overlay: Raw, card: Raw = {}) => {
      const { config, saved } = reads({ ...card, overlay });
      const { opens: mode, offered } = layoutModes(composeFullSize(config), 'agenda');
      const again = layoutModes(composeFullSize(reads(saved).config), 'agenda');
      expect(again).toEqual({ opens: mode, offered });
      return [mode, offered];
    };
    const only = (...views: string[]) => ({ toolbar: { view_switcher_layouts: views } });
    expect(opens({ view: 'column', ...only(), agenda: { mode: 'list' } })).toEqual([
      'list',
      ['list', 'day_cards'],
    ]);
    expect(opens({ view: 'list', ...only('list'), agenda: { mode: 'day_cards' } })).toEqual([
      'day_cards',
      ['list', 'day_cards', 'summary'],
    ]);
    expect(opens({ view: 'column', ...only('column'), agenda: { modes: ['summary'] } })).toEqual([
      'summary',
      ['summary'],
    ]);
    // The same where the card's own old list says what full size's does.
    expect(
      opens({ view: 'list', ...only('list'), agenda: { mode: 'day_cards' } }, only('list')),
    ).toEqual(['day_cards', ['list', 'day_cards', 'summary']]);
    expect(
      opens({ view: 'column', ...only('column'), agenda: { mode: 'list' } }, only('column')),
    ).toEqual(['list', ['list', 'day_cards']]);
  });

  it('full size keeps its own old fit, and its own count of weeks, against a new line', () => {
    for (const [key, card, full] of [
      ['min_day_width', 70, 100],
      ['min_days_to_show', 2, 4],
      ['min_days_fallback', 'cramp', 'list'],
    ] as const) {
      const config = migrate({
        ...ANNA,
        time_grid: { days: { [key]: card } },
        overlay: { time_grid: { [key]: full } },
      });
      const at = (from: Raw) => nearest(from, { layout: 'time_grid', mode: 'days' }, key)?.value;
      expect([key, at(config), at(composeFullSize(config))]).toEqual([key, card, full]);
    }
    const weeks = (month: unknown) => {
      const { config } = reads({ month: { weeks: { count: 4 } }, overlay: { month } });
      const count = (from: Raw) => nearest(from, { layout: 'month', mode: 'weeks' }, 'count');
      return [count(config)?.value, count(composeFullSize(config))?.value];
    };
    expect(weeks({ weeks: null })).toEqual([4, 6]);
    expect(weeks({ weeks: 2 })).toEqual([4, 2]);
    expect(weeks({ event_gap: '1px' })).toEqual([4, 4]);
    expect(weeks({ weeks: { count: 3 } })).toEqual([4, 3]);
    expect(weeks({ start: 'week' })).toEqual([4, 4]);
    expect(weeks({ start: 'week', weeks: 2 })).toEqual([4, 2]);
  });

  it('a forecast keeps nothing of the one it replaces full size', () => {
    const cases: Raw[] = [
      {
        weather_entity: 'weather.home',
        list: { weather: { position: 'event', event: { show_temp: false, color: 'red' } } },
        overlay: { agenda: { weather: { position: 'event' } } },
      },
      {
        weather: { entity: 'weather.home', event: { color: 'red' } },
        overlay: { agenda: { weather: { position: 'event' } } },
      },
    ];
    for (const card of cases) {
      const drawn = reads(card).full('agenda', 'list', 'weather') as Raw;
      expect(drawn.position).toBe('event');
      expect([drawn.event?.color, drawn.event?.show_temp ?? true]).toEqual([undefined, true]);
    }
  });

  it('new forecasts full size are drawn from the entity its old one names', () => {
    const { full, saved } = reads({
      overlay: {
        weather: { entity: 'weather.home' },
        agenda: { weather: { position: 'both' } },
        time_grid: { days: { weather: { position: 'date' } } },
      },
    });
    expect(saved.overlay.weather_entity).toBe('weather.home');
    expect(saved).not.toHaveProperty('weather_entity');
    const at = (layout: Layout, mode: Mode) => (full(layout, mode, 'weather') as Raw).position;
    expect([at('agenda', 'list'), at('agenda', 'day_cards'), at('time_grid', 'days')]).toEqual([
      'both',
      'both',
      'date',
    ]);
  });

  it('a new forecast is settled against an old one before there is an entity to draw it from', () => {
    const { saved, config } = reads({
      list: { weather: { position: 'date', date: { color: 'red' } } },
      overlay: { agenda: { weather: { position: 'event' } } },
    });
    expect(config).not.toHaveProperty('weather_entity');
    expect(saved.overlay).not.toHaveProperty('weather_entity');
    const later = reads({ ...saved, weather_entity: 'weather.home' });
    const drawn = later.full('agenda', 'list', 'weather') as Raw;
    expect([drawn.position, drawn.date?.color]).toEqual(['event', undefined]);
    // So is one emptied for full size, and no entity is made up for either.
    const emptied = reads({
      list: { weather: { position: 'date' } },
      column: { weather: { position: 'date' } },
      overlay: { column: null },
    });
    expect(JSON.stringify(emptied.saved)).not.toContain('weather_entity');
    const full = reads({ ...emptied.saved, weather_entity: 'weather.home' }).full;
    expect((full('agenda', 'list', 'weather') as Raw).position).toBe('date');
    expect((full('agenda', 'day_cards', 'weather') as Raw).position).toBe('none');
  });

  it('nothing written as undefined stands in the way', () => {
    const loose = { ...ANNA, list: {}, agenda: { list: { days_to_show: undefined } } };
    const plain = { ...ANNA, card_height: 'auto', config_version: 8 };
    expect(migrate(loose)).toEqual(plain);
    expect(migrate({ entities: ['calendar.anna'], profiles: undefined, agenda: {} })).toEqual(
      migrate({ entities: ['calendar.anna'], agenda: {} }),
    );
    expect(migrate({ ...ANNA, list: undefined, title: undefined })).toEqual(plain);
  });

  it('every key only v8 has is in what is saved, on the card and full size', () => {
    const LAYOUT_TYPES = {
      agenda: [
        'AgendaBlock',
        'AgendaListBlock',
        'AgendaColumnListBlock',
        'AgendaDayCardsBlock',
        'AgendaSummaryBlock',
      ],
      time_grid: ['TimeGridBlock', 'TimeGridDayBlock', 'TimeGridDaysBlock'],
      month: ['MonthBlock', 'MonthModeBlock', 'MonthWeeksBlock', 'MonthDayListBlock'],
      year: ['YearBlock', 'YearPlannerBlock', 'YearMonthColumnsBlock', 'YearModeBlock'],
    } satisfies Record<Layout, string[]>;
    const types = membersOf(
      ['src/config/v8/types.ts'],
      ['ConfigV8', 'NarrowStart', 'IdleReturn', ...Object.values(LAYOUT_TYPES).flat()],
    );
    const filled = (type: string, but: ReadonlyArray<string> = []) =>
      Object.fromEntries(
        Object.keys(types[type])
          .filter((key) => !but.includes(key))
          .map((key) => [key, `${type}.${key}`]),
      );
    const blocks = Object.fromEntries(
      LAYOUT_NAMES.map((layout) => {
        const [own, ...modes] = LAYOUT_TYPES[layout];
        const names = modesOf(layout);
        // What both versions spell the same at a layout is on neither side.
        const shared = layout === 'time_grid' || layout === 'month';
        const news = Object.keys(shared ? V8_KEYS[layout] : types[own]);
        const at = filled(own, [
          ...names,
          ...Object.keys(types[own]).filter((k) => !news.includes(k)),
        ]);
        return [
          layout,
          { ...at, ...Object.fromEntries(names.map((name, i) => [name, filled(modes[i])])) },
        ];
      }),
    );
    const rest = { narrow: filled('NarrowStart'), idle_return: filled('IdleReturn') };
    const plain = Object.keys(V8_KEYS.root).filter(
      (key) => !(key in blocks) && !(key in rest) && key !== 'views',
    );
    const news: Raw = {
      ...blocks,
      ...rest,
      ...Object.fromEntries(plain.map((key) => [key, `ConfigV8.${key}`])),
      views: ['agenda', 'year'],
    };
    /** Every value of the new lines that is not where it was written. */
    const lost = (want: unknown, got: unknown, path = ''): string[] =>
      isBlock(want)
        ? Object.entries(want).flatMap(([key, value]) =>
            lost(value, isBlock(got) ? got[key] : undefined, `${path}.${key}`),
          )
        : JSON.stringify(want) === JSON.stringify(got)
          ? []
          : [path];
    const olds: Raw[] = [
      { list: { event_gap: '1px' }, column: { event_gap: '2px' } },
      { time_grid: { min_day_width: 90, hour_height: '40px' }, month: { start: 'week', weeks: 2 } },
    ];
    for (const old of olds) {
      const card: Raw = { ...ANNA, ...old, ...news };
      for (const layout of ['time_grid', 'month'])
        card[layout] = { ...old[layout], ...news[layout] };
      expect(shapeOf(card)).toBe('mixed');
      expect(lost(news, migrate(card))).toEqual([]);
      const inFull = omit(news, 'narrow');
      const full = migrate({ ...ANNA, ...old, overlay: inFull }) as Raw;
      // Full size has no size of its own to say.
      expect(lost(inFull, full.overlay).filter((path) => !path.includes('height'))).toEqual([]);
    }
  });

  it('views answers what To-dos’ own place said', () => {
    const profiles = [{ id: 'a', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }];
    const card = { profiles, todos: { view_in: 'full_size' }, views: ['agenda', 'todos'] };
    expect(reads(card).saved).toEqual({ views: ['agenda', 'todos'] });
  });

  it('a new calendar option counts in any card', () => {
    const card = { config_version: 6, entities: [{ entity: 'calendar.anna', day_tint: true }] };
    expect((migrate(card) as Raw).profiles[0].calendars[0].day_tint).toBe(true);
  });
});

//-------------------------------------------------------------------------------------------------
// RANDOM CARDS
//-------------------------------------------------------------------------------------------------

const VIEWS = {
  list: { block: 'list', layout: 'agenda', mode: 'list' },
  column: { block: 'column', layout: 'agenda', mode: 'day_cards' },
  grid: { block: 'time_grid', layout: 'time_grid', mode: 'days' },
  month: { block: 'month', layout: 'month', mode: 'full_month' },
} as const;
type View = keyof typeof VIEWS;

const line = (block: unknown, key: string) =>
  isWritten(block, key) ? { value: block[key] } : undefined;

/** v7's value of an option, its own order or, for a card that says 8, the card before defaults. */
function old(config: Raw, view: View, key: string, says8: boolean): unknown {
  const own = line(config[VIEWS[view].block], key);
  if (own) return own.value;
  const rooted = line(config, key);
  const defaults = v7.LAYOUT_DEFAULTS[view];
  if (key in defaults && !(says8 && rooted)) return defaults[key];
  return rooted ? rooted.value : (DEFAULT_CONFIG as unknown as Raw)[key];
}

/** What a mixed card has to say, worked out from its two halves by the rules alone. */
function expectations(card: Raw) {
  const { added, rest } = splitLines(card) as { added: Raw; rest: Raw };
  const says8 = card.config_version === 8;
  const oldFull = overlayConfig(rest) as Raw;
  return (view: View, key: string, where: 'card' | 'full'): unknown => {
    const { block, layout, mode } = VIEWS[view];
    const at = (from: Raw | undefined) =>
      isBlock(from?.[layout]) ? [from[layout][mode], from[layout]] : [];
    const ofCard = at(added).map((each) => line(each, key));
    if (where === 'card') {
      return (ofCard[0] ?? ofCard[1] ?? { value: old(rest, view, key, says8) }).value;
    }
    const ofFull = at(added.overlay).map((each) => line(each, key));
    // An empty line that says nothing takes the card's for the same place away, as v7 composes it.
    const nothing = ['countdown_max_days', 'past_event_opacity', 'min_lane_width'].includes(key);
    const clears = at(added.overlay).map((each) => nothing && each?.[key] === null);
    const taken = [...SIZE_OPTIONS, ...COMPACT_OPTIONS, ...DAY_COUNT_OPTIONS].includes(key)
      ? []
      : ofCard.map((each, index) => (clears[index] ? undefined : each));
    const oldOwn = layout === 'agenda' ? line(rest.overlay?.[block], key) : undefined;
    const reached = ofFull[0] ?? ofFull[1];
    const found = ofFull[0] ?? (reached ? undefined : oldOwn) ?? taken[0] ?? ofFull[1] ?? taken[1];
    return found ? found.value : old(oldFull, view, key, says8);
  };
}

/** Every option of every layout a card gets wrong. */
function wrong(card: Raw, upgrade: (card: Raw) => Card = migrate): string[] {
  const config = upgrade(card);
  const out: string[] = [];
  const expected = expectations(card);
  for (const where of ['card', 'full'] as const) {
    const read = where === 'card' ? config : composeFullSize(config);
    for (const view of Object.keys(VIEWS) as View[]) {
      const { layout, mode } = VIEWS[view];
      if (layout !== 'agenda') expect(layoutModes(read, layout).opens).toBe(mode);
      for (const key of VIEW_BLOCKS[view]!.overrideKeys) {
        if (view === 'month' && key in (VIEW_BLOCKS.month!.pinned ?? {})) continue;
        const now = nearest(read, { layout, mode }, key)?.value;
        const builtIn =
          VIEW_BLOCKS[view]!.defaultOverrides[key] ?? (DEFAULT_CONFIG as unknown as Raw)[key];
        const drawn = (value: unknown) => JSON.stringify(coercePixelLength(key, value) ?? null);
        // v7's narrowest lane of Grid is kept only where Grid draws lanes (changed default 10).
        const widens =
          now === undefined &&
          view === 'grid' &&
          key === 'min_lane_width' &&
          nearest(read, { layout, mode }, 'lanes')?.value !== true;
        // Without a line v7 was as tall as what it showed, which an older card now says. No line for it is a
        // height of the card's own, on one written for v8, and nothing full size.
        const said = expected(view, key, where) ?? (key === 'card_height' ? 'auto' : undefined);
        const own = where === 'full' || card.config_version === 8;
        if (key === 'card_height' && now === undefined && own && said === 'auto') continue;
        const want = widens && said === v7.LAYOUT_DEFAULTS.grid[key] ? builtIn : said;
        if (drawn(now === undefined ? builtIn : now) !== drawn(want)) {
          out.push(`${where} ${view}.${key}: ${JSON.stringify(now)}, not ${JSON.stringify(want)}`);
        }
      }
    }
  }
  return out;
}

describe('random cards', () => {
  const choose = chooser(11);
  const CARDS = Array.from({ length: 700 }, () => mixedCard(choose)).filter(
    (card) => shapeOf(card) === 'mixed',
  );
  const conflicts = CARDS.filter((card) => {
    const { added, rest } = splitLines(card) as { added: Raw; rest: Raw };
    return ['list', 'column'].some((block) =>
      Object.keys(rest[block] ?? {}).some((key) => key in (added.agenda ?? {})),
    );
  });

  it('take the new line where one reaches, and else exactly what the old card says', () => {
    expect(conflicts.length).toBeGreaterThan(100);
    expect(CARDS.flatMap((card) => wrong(card).slice(0, 1))).toEqual([]);
  });

  /** The two halves laid over each other with nothing giving way. */
  const lay = (to: Raw, from: Raw): Raw =>
    Object.entries(from).reduce<Raw>(
      (out, [key, value]) => ({
        ...out,
        [key]: isBlock(value) && isBlock(out[key]) ? lay(out[key], value) : value,
      }),
      to,
    );
  const halves = (card: Raw) => {
    const { added, rest } = splitLines(card) as { added: Raw; rest: Raw };
    return { added, upgraded: migrate(rest) as Raw };
  };

  it.each<[string, (card: Raw) => Raw]>([
    [
      'the most exact line wins, old or new',
      (card) => {
        const { added, upgraded } = halves(card);
        return lay(upgraded, added);
      },
    ],
    [
      'a default the card relied on stands against a new line',
      (card) => {
        const config = structuredClone(migrate(card)) as Raw;
        if (card.show_empty_days !== false || card.column?.show_empty_days !== undefined)
          return config;
        return lay(config, { agenda: { day_cards: { show_empty_days: true } } });
      },
    ],
    [
      'full size is left out',
      (card) => {
        const { added, upgraded } = halves(card);
        return { ...migrate(card), overlay: lay(upgraded.overlay ?? {}, added.overlay ?? {}) };
      },
    ],
  ])('are caught where %s', (_name, faulty) => {
    expect(CARDS.some((card) => wrong(card, faulty).length > 0)).toBe(true);
  });
});
