/**
 * A change on one layout's page is that layout's alone (backlog item 790): each page writes its own
 * place in v8's shape, and what every other layout draws, on the card and full size, stays.
 */
import { describe, expect, it } from 'vitest';

import { V8_HAND } from './helpers/editor-v8-cards';
import { configure, migrate, read } from './helpers/v8-candidate';
import { type Raw, omit } from './helpers/v8-cards';
import type { Answer, Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import { placeOf, toRuntime } from '../src/config/v8/runtime';
import { VIEW_BLOCKS, resolveEffectiveConfig, smallMonthConfig } from '../src/config/view';
import { VIEWS } from '../src/config/views';
import { fullSizeSummary } from '../src/rendering/editor/full-size';
import {
  drawn,
  fromAgenda,
  paged,
  saysSomething,
  toLayouts,
  toViews,
  yamlLine,
} from '../src/rendering/editor/layout-lines';
import { toNested, toWorking } from '../src/rendering/editor/profiles';
import { monthFormBlock } from '../src/rendering/editor/value';

type View = Types.EffectiveView;
const BLOCK = { list: 'list', column: 'column', grid: 'time_grid', month: 'month' } as const;

/** What each layout draws with, on the card and full size. */
type Surfaces = Record<'card' | 'full', { kind: string; start: string; offers: string[] }>;

const layoutsOf = (config: Raw) => {
  const answer = read(config, {}) as unknown as Record<
    'card' | 'full',
    { options: Record<View, Raw> }
  >;
  return { card: answer.card.options, full: answer.full.options };
};

/** A card with one layout's page changed, as the editor writes it. */
function changed(card: Raw, view: View, key: string, value: unknown): Raw {
  const working = toWorking(migrate(card)) as Raw;
  const block = { ...(working[BLOCK[view]] as Raw | undefined) };
  if (value === undefined) delete block[key];
  else block[key] = value;
  return toNested({ ...working, [BLOCK[view]]: block }) as Raw;
}

/** An option every layout has, one with a default of a layout's own among them, and a new value. */
const CHANGES: ReadonlyArray<readonly [string, unknown]> = [
  ['event_gap', '13px'],
  ['time_font_size', '17px'],
  ['show_empty_days', true],
  ['show_location', false],
  ['days_to_show', 6],
];

const base: Raw = {
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
};

/** Some of the corpus, of every older shape; `EDITOR_PAGES_EVERY=1` takes all of it. */
const EVERY = Number(process.env.EDITOR_PAGES_EVERY ?? 40);

const CARDS: ReadonlyArray<Raw> = [
  base,
  { ...base, event_gap: '2px', show_location: true, days_to_show: 4 },
  {
    ...base,
    agenda: { event_gap: '3px', time_font_size: '9px', show_location: true, days_to_show: 5 },
    month: { event_gap: '1px' },
  },
  {
    ...base,
    agenda: { event_gap: '3px', list: { event_gap: '4px' }, day_cards: { time_font_size: '8px' } },
    overlay: { agenda: { event_gap: '6px', show_location: true }, time_grid: { event_gap: '7px' } },
  },
  ...V8_HAND,
  ...(readCorpus() as Card[]).filter((_, at) => at % EVERY === 0).map(({ card }) => card as Raw),
];

/** For `EDITOR_PAGES_EVERY=1`; a second or two here. */
const LONG = { timeout: EVERY === 1 ? 3_600_000 : 60_000 };

describe('a change on one layout’s page', LONG, () => {
  it.each(VIEWS)('changes what %s draws and no other layout, on the card and full size', (view) => {
    for (const card of CARDS) {
      const before = layoutsOf(migrate(card));
      for (const [key, value] of CHANGES) {
        if (!VIEW_BLOCKS[view]!.overrideKeys.includes(key)) continue;
        const after = layoutsOf(changed(card, view, key, value));
        // Grid drawn as one day keeps its count for its other mode.
        const oneDay =
          view === 'grid' &&
          key === 'days_to_show' &&
          (migrate(card).time_grid as Raw | undefined)?.mode === 'day';
        // And Agenda drawn as its Summary has List's lines for its other mode.
        const summary =
          view === 'list' && placeOf(migrate(card) as Raw, view).mode === 'summary'
            ? before.card[view][key]
            : undefined;
        // And a mode of Month goes on with a line of its own over the one its page writes.
        const drawnAs = placeOf(migrate(card) as Raw, view).mode;
        const itsOwn = ((migrate(card).month as Raw | undefined)?.[drawnAs] as Raw | undefined)?.[
          key
        ];
        const shown = view === 'month' && itsOwn !== undefined ? itsOwn : value;
        expect([key, card, after.card[view]]).toEqual([
          key,
          card,
          { ...before.card[view], [key]: oneDay ? 1 : (summary ?? shown) },
        ]);
        for (const other of VIEWS.filter((each) => each !== view)) {
          expect([key, card, other, after.card[other]]).toEqual([
            key,
            card,
            other,
            before.card[other],
          ]);
          expect([key, card, other, after.full[other]]).toEqual([
            key,
            card,
            other,
            before.full[other],
          ]);
        }
      }
    }
  });

  it('says something of the small month, which reads the Day List’s lines and not its mode’s', () => {
    // A small month as the card draws one, by what its events' gap says there.
    const small = (yaml: Raw) => {
      const { merged } = configure(toRuntime(yaml));
      return (['wide', 'small'] as const).map(
        (form) =>
          resolveEffectiveConfig(form === 'small' ? smallMonthConfig(merged) : merged, 'month')
            .event_gap,
      );
    };
    const month = (lines: Raw): Raw => ({ ...base, view: 'month', month: lines });
    // The page's line for Month reaches the small month, unless the Day List has one of its own.
    const plain = changed(month({ weeks: { event_gap: '7px' } }), 'month', 'event_gap', '9px');
    expect(small(plain)).toEqual(['9px', '9px']);
    const own = month({ event_gap: '5px', day_list: { event_gap: '1px' } });
    expect(small(changed(own, 'month', 'event_gap', '9px'))).toEqual(['9px', '1px']);
    // A mode's own line doesn't, and stays beside the page's.
    const weeks = month({ mode: 'weeks', weeks: { count: 3, event_gap: '7px' } });
    expect(small(weeks)).toEqual(['7px', '6px']);
    expect(changed(weeks, 'month', 'event_gap', '9px').month).toEqual({
      mode: 'weeks',
      event_gap: '9px',
      weeks: { count: 3, event_gap: '7px' },
    });

    // Set to its default over nothing, Month's line goes; a mode's own line says nothing of it.
    const says = (lines: Raw) =>
      saysSomething(
        { ...DEFAULT_CONFIG, ...toWorking(month(lines)) } as unknown as Types.Config,
        'month',
        ['event_gap'],
      );
    expect(says({ event_gap: '6px' })).toBe(false);
    expect(says({ event_gap: '9px', full_month: { event_gap: '9px' }, weeks: {} })).toBe(true);
    expect(says({ event_gap: '9px' })).toBe(true);
  });

  it('shows the weeks Weeks draws where no count is written, and leaves that count unwritten', () => {
    const month = (lines: Raw) =>
      ({
        ...DEFAULT_CONFIG,
        ...toWorking({ ...base, view: 'month', month: lines }),
      }) as unknown as Types.Config;
    expect(monthFormBlock(drawn(month({ mode: 'weeks' }))).weeks).toBe(4);
    expect(monthFormBlock(drawn(month({}))).weeks).toBe(4);
    const says = (count: number) =>
      saysSomething(month({ mode: 'weeks', weeks: { count } }), 'month', ['weeks']);
    expect([says(4), says(6)]).toEqual([false, true]);
  });

  it('shows and writes the line Month’s modes share, in any mode, and leaves each mode’s own', () => {
    const shown = (month: Raw) => {
      const working = toWorking({ ...base, view: 'month', month }) as Raw;
      return monthFormBlock(paged({ ...DEFAULT_CONFIG, ...working }) as Types.Config).scroll;
    };
    expect(shown({})).toBe('auto');
    expect(shown({ mode: 'day_list', scroll: 'off' })).toBe('off');
    // YAML reads a bare `on` as true.
    expect(shown({ scroll: true })).toBe('on');
    for (const mode of ['full_month', 'weeks', 'day_list']) {
      const apart = { mode, scroll: 'off', weeks: { scroll: 'on' }, day_list: { scroll: 'on' } };
      expect(shown(apart)).toBe('off');
      expect(shown({ ...apart, scroll: undefined })).toBe('auto');
    }

    const write = (month: Raw, value: unknown) =>
      changed({ ...base, view: 'month', month }, 'month', 'scroll', value).month;
    expect(write({ mode: 'day_list' }, 'off')).toEqual({ mode: 'day_list', scroll: 'off' });
    const lines = { weeks: { scroll: 'on' }, day_list: { scroll: 'on' } };
    for (const mode of ['full_month', 'weeks', 'day_list']) {
      expect(write({ mode, ...lines }, 'off')).toEqual({ mode, ...lines, scroll: 'off' });
      expect(write({ mode, scroll: 'off', ...lines }, undefined)).toEqual({ mode, ...lines });
    }
    expect(write({ scroll: 'on' }, undefined)).toBeUndefined();
    // Not only for scrolling.
    const gaps = { mode: 'weeks', event_gap: '8px', weeks: { event_gap: '3px' } };
    expect(write({ ...gaps }, 'off')).toEqual({ ...gaps, scroll: 'off' });
    expect(changed({ ...base, month: gaps }, 'month', 'event_gap', '11px').month).toEqual({
      ...gaps,
      event_gap: '11px',
    });
  });

  it('changes the count Grid’s page shows, not the one for the day it is drawn as', () => {
    const grid = { mode: 'day', day: { days_to_show: 2 }, days: { days_to_show: 5 } };
    const card = { ...base, view: 'time_grid', time_grid: grid };
    expect((toWorking(card).time_grid as Raw).days_to_show).toBe(5);
    expect(changed(card, 'grid', 'days_to_show', 6).time_grid).toEqual({
      ...grid,
      days: { days_to_show: 6 },
    });
    expect(changed(card, 'grid', 'days_to_show', undefined).time_grid).toEqual({
      mode: 'day',
      day: { days_to_show: 2 },
    });
  });

  it('leaves full size with the line it writes for all of Agenda', () => {
    const card = { ...base, overlay: { agenda: { event_gap: '6px' } } };
    const after = changed(card, 'list', 'event_gap', '4px');
    expect(layoutsOf(after).card.list.event_gap).toBe('4px');
    expect(layoutsOf(after).full.list.event_gap).toBe('6px');
    // Without one, full size takes the card's.
    expect(layoutsOf(changed(base, 'list', 'event_gap', '4px')).full.list.event_gap).toBe('4px');
  });

  it('writes its own line, and leaves the one for all of Agenda to the other page', () => {
    const card = { ...base, agenda: { event_gap: '3px', columns: 'auto' } };
    expect(changed(card, 'list', 'event_gap', '4px').agenda).toEqual({
      event_gap: '3px',
      columns: 'auto',
      list: { event_gap: '4px' },
    });
    expect(changed(card, 'column', 'event_gap', '4px').agenda).toEqual({
      event_gap: '3px',
      columns: 'auto',
      day_cards: { event_gap: '4px' },
    });
  });

  it('changes a line where it stands, and takes it out with the block it empties', () => {
    const card = {
      ...base,
      time_grid: { mode: 'day', day: { hour_height: '56px' }, hour_height: '40px' },
      month: { mode: 'weeks', weeks: { event_gap: '3px' } },
    };
    expect(changed(card, 'grid', 'hour_height', '60px').time_grid).toEqual({
      mode: 'day',
      day: { hour_height: '60px' },
      hour_height: '40px',
    });
    expect(changed(card, 'month', 'event_gap', '4px').month).toEqual({
      ...card.month,
      event_gap: '4px',
    });
  });

  it('writes an option only one mode of a layout reads into that mode', () => {
    expect(changed(base, 'grid', 'min_day_width', 90).time_grid).toEqual({
      days: { min_day_width: 90 },
    });
    expect(changed(base, 'month', 'narrow_card_height', '300px').month).toEqual({
      day_list: { narrow_card_height: '300px' },
    });
    expect(changed(base, 'list', 'compact_events_to_show', 3).agenda).toEqual({
      compact_events_to_show: 3,
    });
  });
});

describe('a line for all of Agenda', () => {
  const working = toViews({ ...base, agenda: { event_gap: '3px', compact_events_to_show: 4 } });

  it('is what both pages inherit, and neither page’s own', () => {
    expect(working.list).toEqual({ compact_events_to_show: 4 });
    expect(working.column).toBeUndefined();
    for (const view of ['list', 'column'] as const) {
      expect(fromAgenda(working, view, 'event_gap')).toEqual({ value: '3px' });
    }
    expect(fromAgenda(working, 'grid', 'event_gap')).toBeUndefined();
    expect(fromAgenda(working, 'list', 'time_font_size')).toBeUndefined();
  });

  it('is named by its own place in the YAML', () => {
    expect(yamlLine(working, ['list', 'compact_events_to_show'])).toEqual([
      'agenda',
      'compact_events_to_show',
    ]);
    expect(yamlLine(working, ['list', 'event_gap'])).toEqual(['agenda', 'list', 'event_gap']);
    expect(yamlLine(working, ['column', 'event_gap'])).toEqual([
      'agenda',
      'day_cards',
      'event_gap',
    ]);
  });
});

describe('the start and the switcher’s list', LONG, () => {
  /** The card and full size once the pages change what they open in and offer. */
  const after = (card: Raw, change: (working: Raw) => Raw) => {
    const yaml = toLayouts(change(toViews(card)));
    return omit(yaml, 'type', 'config_version', 'profiles');
  };
  const layouts = (list: string[]) => (working: Raw) => ({
    ...working,
    toolbar: { ...(working.toolbar as Raw), view_switcher_layouts: list },
  });

  it('opens in each layout', () => {
    const start = (view: string | undefined, card: Raw = base) =>
      after(card, (working) => ({ ...working, view }));
    // Agenda is where a card starts that names no layout, so only the mode is written.
    expect(start('list')).toEqual({});
    expect(start('column')).toEqual({ agenda: { mode: 'day_cards' } });
    expect(start('grid')).toEqual({ view: 'time_grid' });
    expect(start('month')).toEqual({ view: 'month' });
    const dayCards = { ...base, view: 'agenda', agenda: { mode: 'day_cards' } };
    expect(start('list', dayCards)).toEqual({ view: 'agenda' });
    // Another layout's start leaves the mode Agenda opens in alone.
    expect(start('month', dayCards)).toEqual({ view: 'month', agenda: { mode: 'day_cards' } });
  });

  it('leaves a mode without a checkbox, and the author’s order, as they are', () => {
    const modes = (list: string[], own?: string[]) =>
      (
        after(
          { ...base, view: 'agenda', agenda: { mode: 'day_cards', ...(own && { modes: own }) } },
          layouts(list),
        ).agenda as Raw
      ).modes;
    const rest = ['grid', 'month'];
    expect(modes(['column', ...rest], ['day_cards', 'list', 'summary'])).toEqual([
      'day_cards',
      'summary',
    ]);
    expect(modes(['column', 'list', ...rest], ['day_cards'])).toEqual(['day_cards', 'list']);
    expect(modes(['column', ...rest])).toEqual(['summary', 'day_cards']);
  });

  it('shows a start in Year as the List it draws, on the card and full size, and keeps the line', () => {
    const card = { ...base, view: 'year', overlay: { view: 'year' } };
    const working = toViews(card);
    expect([working.view, (working.overlay as Raw).view]).toEqual(['list', 'list']);
    expect(fullSizeSummary(working).view).toBe('list');
    expect(toLayouts(working)).toEqual(card);
    const answer = read(card, {}) as unknown as Surfaces;
    expect([answer.card.start, answer.full.start]).toEqual(['year', 'year']);
  });

  it('offers the mode Month is set to open in, and shows the one it opens in', () => {
    const month = (lines: Raw) => ({ ...base, view: 'month', month: lines });
    const pick = (card: Raw, start: string | undefined) => {
      const saved = after(card, (working) => ({
        ...working,
        month: { ...(working.month as Raw), start },
      })).month as Raw;
      expect((toViews(month(saved)).month as Raw).start).toBe(start);
      return saved;
    };
    const weeks = month({ mode: 'weeks', modes: ['weeks'], weeks: { count: 3 } });
    expect(pick(weeks, 'month')).toEqual({
      mode: 'full_month',
      modes: ['weeks', 'full_month'],
      weeks: { count: 3 },
    });
    // Taken out, `mode` leaves the list as it was, which still says where it opens.
    expect(pick(weeks, undefined)).toEqual({ modes: ['weeks'], weeks: { count: 3 } });
    expect(pick(month({ modes: ['full_month'] }), 'week')).toEqual({
      mode: 'weeks',
      modes: ['full_month', 'weeks'],
    });
    expect(pick(month({ mode: 'weeks', scroll: 'off' }), 'day_list')).toEqual({
      mode: 'day_list',
      scroll: 'off',
    });
    // A list alone says what viewers can pick, not what it opens in; a mode it leaves out opens
    // another.
    const startOf = (lines: Raw) => (toViews(month(lines)).month as Raw | undefined)?.start;
    expect(startOf({ modes: ['weeks'] })).toBeUndefined();
    expect(startOf({ mode: 'day_list' })).toBe('day_list');
    expect(startOf({ mode: 'weeks', modes: ['full_month'] })).toBe('month');
    expect(startOf({ mode: 'future' })).toBeUndefined();
  });

  it('writes the modes viewers can pick, and goes on opening where it did', () => {
    const pick = (month: Raw | undefined, modes: string[] | undefined) =>
      after({ ...base, view: 'month', ...(month && { month }) }, (working) => ({
        ...working,
        month: { ...(working.month as Raw), modes },
      })).month as Raw | undefined;
    const shown = (month: Raw) =>
      (toViews({ ...base, month }).month as Raw | undefined)?.modes as string[] | undefined;
    expect(pick(undefined, ['month', 'day_list'])).toEqual({ modes: ['full_month', 'day_list'] });
    // The mode it opens in stays, whatever is asked.
    expect(pick({ mode: 'weeks' }, ['day_list'])).toEqual({
      mode: 'weeks',
      modes: ['weeks', 'day_list'],
    });
    // Every mode is what nothing written offers.
    expect(pick({ modes: ['full_month'], scroll: 'off' }, ['month', 'week', 'day_list'])).toEqual({
      scroll: 'off',
    });
    // The first a list names is where it opens while it leaves Full Month out.
    expect(pick({ modes: ['weeks', 'day_list'] }, ['week', 'day_list', 'month'])).toEqual({
      mode: 'weeks',
    });
    expect(pick({ modes: ['weeks'] }, ['week', 'month'])).toEqual({
      mode: 'weeks',
      modes: ['weeks', 'full_month'],
    });
    // The author's order, and a name this version doesn't know, stay.
    expect(pick({ modes: ['day_list', 'later', 'full_month'] }, ['month', 'week'])).toEqual({
      modes: ['later', 'full_month', 'weeks'],
    });
    expect([shown({}), shown({ modes: ['day_list'] }), shown({ modes: ['nothing'] })]).toEqual([
      undefined,
      ['day_list'],
      ['month'],
    ]);
  });

  it('leaves full size opening Month where it is written to as the card’s modes change', () => {
    const pick = (month: Raw, full: Raw, modes: string[]) =>
      after({ ...base, view: 'month', month, overlay: { month: full } }, (working) => ({
        ...working,
        month: { ...(working.month as Raw), modes },
      })).overlay as Raw;
    // Fewer on the card: full size goes on opening in Weeks, which it takes along.
    expect(pick({}, { mode: 'weeks' }, ['month', 'day_list'])).toEqual({
      month: { mode: 'weeks', modes: ['full_month', 'day_list', 'weeks'] },
    });
    // More: a mode the card didn't offer before stays as it is written.
    expect(pick({ modes: ['day_list'] }, { mode: 'weeks' }, ['month', 'week', 'day_list'])).toEqual(
      { month: { mode: 'weeks' } },
    );
    // One that names its own modes, or no mode, is left alone.
    const own = { mode: 'weeks', modes: ['weeks'] };
    expect(pick({}, own, ['month'])).toEqual({ month: own });
    expect(pick({}, { event_gap: '3px' }, ['month'])).toEqual({ month: { event_gap: '3px' } });
  });

  it('opens Month in another mode and leaves every line written for full size, copied or not', () => {
    const lines = {
      event_gap: '5px',
      full_month: { event_gap: '6px', show_location: false },
      weeks: { count: 2, scroll: 'off', event_gap: '7px' },
      day_list: { scroll: 'on', show_location: false, event_gap: '11px', narrow_scroll: 'off' },
    };
    const START = { full_month: 'month', weeks: 'week', day_list: 'day_list' } as const;
    const MODE = Object.keys(START) as Array<keyof typeof START>;
    // Full size with lines of its own over the card's, over a card with none, and with none.
    for (const [onCard, onFull] of [
      [lines, lines],
      [{}, lines],
      [lines, { day_list: { scroll: 'auto' } }],
    ] as Raw[][]) {
      for (const from of MODE) {
        for (const to of MODE) {
          const card = {
            ...base,
            view: 'month',
            month: { mode: from, ...onCard },
            overlay: { view: 'month', month: onFull },
          };
          for (const start of [toViews(card), toViews(structuredClone(card))]) {
            const saved = toLayouts({
              ...start,
              month: { ...(start.month as Raw), start: START[to] },
            });
            expect([from, to, saved.overlay]).toEqual([from, to, card.overlay]);
            expect([from, to, saved.month]).toEqual([from, to, { ...onCard, mode: to }]);
            // Saved again from a copy, for another change.
            const again = toViews(structuredClone(saved));
            const next = toLayouts({ ...again, month: { ...(again.month as Raw), weeks: 3 } });
            expect([from, to, next.overlay]).toEqual([from, to, card.overlay]);
          }
        }
      }
    }
  });

  it('opens where a pick says, on every card, and offers what it offered', () => {
    for (const card of CARDS) {
      const working = toWorking(migrate(card)) as Raw;
      const before = read(migrate(card), {}) as unknown as Surfaces;
      // A card of lists alone opens in its lists, whatever its layout.
      if (before.card.kind === 'todo-only') continue;
      const list = (working.toolbar as Raw | undefined)?.view_switcher_layouts;
      for (const view of VIEWS) {
        // The editor writes the switcher's list beside the layout, as it stood.
        for (const lists of [undefined, list, ['list', 'grid'], ['month', 'column']]) {
          const saved = toNested({
            ...working,
            view,
            ...(lists !== undefined && {
              toolbar: { ...(working.toolbar as Raw), view_switcher_layouts: lists },
            }),
          }) as Raw;
          const after = read(saved, {}) as unknown as Surfaces;
          const at = JSON.stringify([card, view, lists]);
          // A card that opens in Year draws List until Year is built, so picking List says nothing.
          const stays = view === 'list' && card.view === 'year';
          const start = stays ? 'year' : view;
          expect([at, after.card.start]).toEqual([at, start]);
          const kept = (lists ?? list ?? before.card.offers) as string[];
          expect([at, after.card.offers]).toEqual([
            at,
            expect.arrayContaining([
              start,
              ...kept
                .filter((each) => after.card.kind !== 'none' || each !== 'todos')
                .filter((each) => (VIEWS as readonly string[]).includes(each)),
            ]),
          ]);
          expect([at, after.full.start]).toEqual([at, before.full.start]);
          expect([at, [...after.full.offers].sort()]).toEqual([at, [...before.full.offers].sort()]);
        }
      }
    }
  });

  it('opens full size where a pick says, and leaves the card as it was', () => {
    for (const card of CARDS) {
      const working = toWorking(migrate(card)) as Raw;
      const before = read(migrate(card), {}) as unknown as Surfaces;
      if (before.card.kind === 'todo-only') continue;
      const overlay = (working.overlay ?? {}) as Raw;
      for (const view of VIEWS) {
        for (const lists of [undefined, ['list', 'grid'], ['month', 'column']]) {
          const saved = toNested({
            ...working,
            overlay: {
              ...overlay,
              view,
              ...(lists !== undefined && {
                toolbar: { ...(overlay.toolbar as Raw), view_switcher_layouts: lists },
              }),
            },
          }) as Raw;
          const after = read(saved, {}) as unknown as Surfaces;
          const at = JSON.stringify([card, view, lists]);
          const stays = view === 'list' && (migrate(card).overlay as Raw)?.view === 'year';
          const start = stays ? 'year' : view;
          expect([at, after.full.start]).toEqual([at, start]);
          expect([at, after.full.offers]).toEqual([
            at,
            expect.arrayContaining([
              start,
              // The layout it opened in was offered for that alone where the list leaves it out.
              ...(lists ?? before.full.offers.filter((each) => each !== before.full.start)),
            ]),
          ]);
          expect([at, after.card.start]).toEqual([at, before.card.start]);
          expect([at, after.card.offers]).toEqual([at, before.card.offers]);
        }
      }
    }
  });

  it('offers List and Day Cards as Agenda’s modes, and Year by its own name', () => {
    expect(after(base, layouts(['list', 'grid', 'year']))).toEqual({
      views: ['agenda', 'time_grid', 'year'],
      agenda: { modes: ['list', 'summary'] },
      // Full size goes on offering Day Cards.
      overlay: { agenda: { modes: ['list', 'summary', 'day_cards'] } },
    });
    const year = { ...base, views: ['agenda', 'month', 'year'] };
    // Every layout offered is what nothing written says.
    expect(after(year, layouts(['list', 'column', 'month', 'year', 'grid']))).not.toHaveProperty(
      'views',
    );
    expect(after(base, layouts(['list', 'column', 'month', 'grid'])).views).toEqual([
      'agenda',
      'month',
      'time_grid',
    ]);
    const noYear = { ...base, views: ['agenda', 'month'] };
    expect(after(noYear, layouts(['list', 'column', 'month', 'grid'])).views).toEqual([
      'agenda',
      'month',
      'time_grid',
    ]);
  });

  it('shows List’s lines on List’s page where the card draws Agenda’s Summary', () => {
    const agenda = { mode: 'summary', lanes: true, summary: { event_gap: '2px' } };
    const card = changed({ ...base, agenda }, 'list', 'event_gap', '13px');
    expect(card.agenda).toEqual({ ...agenda, list: { event_gap: '13px' } });
    const { list } = drawn(toWorking(card) as unknown as Types.Config);
    // Nor what the Summary leaves out as List's own choice.
    expect(list).toEqual({ event_gap: '13px', lanes: true, start: 'summary' });
  });

  it('leaves full size opening in and offering what it did', () => {
    const card = {
      ...base,
      agenda: { mode: 'day_cards' },
      overlay: { view: 'agenda', event_gap: '9px' },
    };
    const before = (read(toNested(toWorking(card)) as Raw, {}) as Answer).full;
    const now = (read(toNested({ ...(toWorking(card) as Raw), view: 'list' }) as Raw, {}) as Answer)
      .full;
    expect(now).toEqual(before);
  });

  it('says Offered On in the two lists', () => {
    const mixed = { ...base, entities: ['calendar.anna'], todo_lists: ['todo.anna'] };
    const strip = ({ entities: _e, todo_lists: _t, ...rest }: Raw) => rest;
    // Full size offers every layout and To-do while it says nothing of its own.
    const full = strip(
      after(mixed, (working) => ({ ...working, todos: { view_in: 'full_size' } })),
    );
    expect(full).toEqual({
      views: ['agenda', 'time_grid', 'month', 'year'],
    });
  });
});
