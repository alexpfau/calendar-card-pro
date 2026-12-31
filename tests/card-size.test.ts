/**
 * The whole card's height in every layout (`card_height`, `card_max_height`), and what the editor's
 * fit summary and Month's width table say about each layout's width.
 *
 * The card writes the height on `ha-card` and the events area fills what the header leaves
 * (`rendering/card-size.ts`); happy-dom lays nothing out, so these pin the declarations, and the
 * layout they produce was measured in Chromium (`grid.ts` › `renderGridGroupedEvents` notes it).
 */

import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as CardSize from '../src/rendering/card-size';
import { toViews } from '../src/rendering/editor/layout-lines';
import * as Routing from '../src/rendering/editor/routing';
import { fitSummary, layoutExtras, monthWidthTable } from '../src/rendering/editor/schemas/layout';
import * as Sections from '../src/utils/sections';

const VIEWS: ReadonlyArray<Types.EffectiveView> = ['list', 'column', 'grid'];
const DESK = {
  phone: false,
  yearStops: false,
  reach: { modes: ['list', 'day_cards'], todos: false, sizesHours: false },
} as const;

describe('the whole card’s height', () => {
  it.each(VIEWS)('leaves %s at its content’s height while nothing sets one', (view) => {
    expect(CardSize.cardSizeStyle(buildConfig({ view }), view, 'wide', false)).toEqual({});
  });

  it.each(VIEWS)('writes %s’s height on the card and lets the events area fill it', (view) => {
    expect(
      CardSize.cardSizeStyle(buildConfig({ view, card_height: '30rem' }), view, 'wide', false),
    ).toEqual({
      height: '30rem',
      '--calendar-card-content-flex': '1 1 0',
      // The events area's own height gives way to the whole card's.
      '--calendar-card-height': 'auto',
    });
  });

  it.each(VIEWS)('caps %s without a height of its own, so it grows to the cap', (view) => {
    expect(
      CardSize.cardSizeStyle(buildConfig({ view, card_max_height: '40rem' }), view, 'wide', false),
    ).toEqual({ 'max-height': '40rem' });
  });

  it('takes a layout’s block over the top level, and the top level elsewhere', () => {
    const config = buildConfig({
      card_height: '30rem',
      column: { card_height: '20rem' },
      month: { card_height: '50rem' },
    });
    expect(ViewConfig.resolveCardSize(config, 'column').height).toBe('20rem');
    expect(ViewConfig.resolveCardSize(config, 'grid').height).toBe('30rem');
    expect(ViewConfig.resolveCardSize(config, 'list').height).toBe('30rem');
    expect(ViewConfig.resolveCardSize(config, 'month').height).toBe('50rem');
    // A layout's own `auto` stops it inheriting the top level's.
    const own = buildConfig({ card_height: '30rem', list: { card_height: 'auto' } });
    expect(CardSize.cardSizeStyle(own, 'list', 'wide', false)).toEqual({});
  });

  it('folds what it cannot draw to auto and none, at the top level and in a block', () => {
    const config = buildConfig({
      card_height: '50%',
      card_max_height: 'fit-content',
      column: { card_height: 'big' },
    });
    for (const view of [...VIEWS, 'month'] as const) {
      expect(ViewConfig.resolveCardSize(config, view), view).toEqual({
        height: 'auto',
        max: 'none',
      });
    }
  });

  it('keeps the events area’s own height and cap as they were while no whole height is set', () => {
    // `height` and `max_height` are released: they size the content area under the header, which
    // the card's custom properties carry, and the card adds nothing of its own.
    const config = buildConfig({ view: 'list', height: '300px', max_height: '400px' });
    expect(CardSize.cardSizeStyle(config, 'list', 'wide', false)).toEqual({});
    expect(CardSize.fillsCard(config, 'list', false)).toBe(false);
  });

  it('fills a Sections slot in every layout, Month by its own stylesheet', () => {
    const config = buildConfig({ card_height: '30rem' });
    for (const view of VIEWS) {
      expect(CardSize.cardSizeStyle(config, view, 'wide', true), view).toEqual(CardSize.FILL_CARD);
      expect(CardSize.fillsCard(buildConfig(), view, true), view).toBe(true);
    }
    expect(CardSize.cardSizeStyle(config, 'month', 'wide', true)).toEqual({});
  });

  it('asks a Sections dashboard for no rows of its own outside Month, whatever the height', () => {
    expect(
      Sections.cardGridOptions(buildConfig({ view: 'list', card_height: '30rem' }), DESK).rows,
    ).toBe('auto');
    // The card's own height sizes a month too, so it stops asking for its rows.
    expect(
      Sections.cardGridOptions(buildConfig({ view: 'month', card_height: '30rem' }), DESK).rows,
    ).toBe('auto');
    expect(Sections.cardGridOptions(buildConfig({ view: 'month' }), DESK).rows).toBe(10);
  });
});

describe('the compact card’s height', () => {
  it('takes the card’s own pair while unset, key by key', () => {
    const config = buildConfig({ card_height: '30rem', card_max_height: '40rem' });
    expect(ViewConfig.resolveCompactCardSize(config)).toEqual({ height: '30rem', max: '40rem' });
    const height = buildConfig({ card_height: '30rem', compact_card_height: '300px' });
    expect(ViewConfig.resolveCompactCardSize(height)).toEqual({ height: '300px', max: 'none' });
  });

  it('reads the list block over the top level, and takes viewport and font-relative lengths', () => {
    const config = buildConfig({
      compact_card_height: '20em',
      compact_card_max_height: '50dvh',
      list: { compact_card_height: 'calc(100dvh - 56px)' },
    });
    expect(ViewConfig.resolveCompactCardSize(config)).toEqual({
      height: 'calc(100dvh - 56px)',
      max: '50dvh',
    });
  });

  it('keeps the card’s own out with an explicit auto or none, and ignores what no height can be', () => {
    const explicit = buildConfig({
      card_height: '600px',
      card_max_height: '700px',
      compact_card_height: 'auto',
      compact_card_max_height: 'none',
    });
    expect(ViewConfig.resolveCompactCardSize(explicit)).toEqual({ height: 'auto', max: 'none' });
    // An unusable line in `list:` counts as unset there, so the top level's applies, then the card's.
    const unusable = buildConfig({
      card_height: '600px',
      compact_card_max_height: '300px',
      list: { compact_card_height: '50%', compact_card_max_height: 'fit-content' },
    });
    expect(ViewConfig.resolveCompactCardSize(unusable)).toEqual({ height: '600px', max: '300px' });
  });

  it('writes the compact pair while a List card is compact, and the card’s own expanded', () => {
    const config = buildConfig({ card_height: '600px', compact_card_height: '15em' });
    expect(CardSize.cardSizeStyle(config, 'list', 'wide', false, true)).toEqual({
      height: '15em',
      ...CardSize.FILL_CARD,
    });
    expect(CardSize.cardSizeStyle(config, 'list', 'wide', false, false)).toEqual({
      height: '600px',
      ...CardSize.FILL_CARD,
    });
    // A compact cap alone grows the card with its events up to it, its content's height at auto.
    const capped = buildConfig({ compact_card_max_height: '300px' });
    expect(CardSize.cardSizeStyle(capped, 'list', 'wide', false, true)).toEqual({
      'max-height': '300px',
    });
    expect(CardSize.cardSizeStyle(capped, 'list', 'wide', false, false)).toEqual({});
  });

  it('leaves the other layouts and a Sections slot to their own heights', () => {
    const config = buildConfig({ card_height: '600px', compact_card_height: '300px' });
    for (const view of ['column', 'grid'] as const) {
      expect(CardSize.cardSizeStyle(config, view, 'wide', false, true), view).toEqual({
        height: '600px',
        ...CardSize.FILL_CARD,
      });
    }
    expect(CardSize.cardSizeStyle(config, 'list', 'wide', true, true)).toEqual(CardSize.FILL_CARD);
  });

  it('lets the card fold by its height alone only where the two pairs differ', () => {
    const differs = buildConfig({ card_height: '600px', compact_card_height: '300px' });
    expect(ViewConfig.compactHeightsApply(differs, 'list', false)).toBe(true);
    expect(ViewConfig.compactHeightsApply(differs, 'list', true)).toBe(false);
    expect(ViewConfig.compactHeightsApply(differs, 'column', false)).toBe(false);
    expect(ViewConfig.compactHeightsApply(differs, 'month', false)).toBe(false);
    const same = buildConfig({ card_height: '600px', compact_card_height: '600px' });
    expect(ViewConfig.compactHeightsApply(same, 'list', false)).toBe(false);
    expect(ViewConfig.compactHeightsApply(buildConfig(), 'list', false)).toBe(false);
    // `auto` beside a fixed card height is a height of its own: the compact card fits its events.
    const fits = buildConfig({ card_height: '600px', compact_card_height: 'auto' });
    expect(ViewConfig.compactHeightsApply(fits, 'list', false)).toBe(true);
  });
});

describe('Card Height in the editor', () => {
  /** Picks a Card Height mode in a workspace, as the form does. */
  function pick(config: Types.Config, workspace: 'list' | 'column' | 'month', mode: string) {
    const frame: Routing.FormFrame = {
      workspace,
      schema: [{ name: 'height_mode', selector: { select: { options: [] } } }],
      data: Routing.workspaceFormData(config, workspace),
    };
    return Routing.applyWorkspaceChange(config, frame, { ...frame.data, height_mode: mode }, {})
      .config;
  }

  it('clears the events area’s own pair in the layout where a whole height is picked', () => {
    const config = buildConfig({
      height: '300px',
      max_height: '500px',
      column: { height: '200px' },
    });
    const fixed = pick(config, 'column', 'fixed');
    expect(fixed.column).toMatchObject({
      card_height: '300px',
      height: 'auto',
      max_height: 'none',
    });
    // The top level, which List and Grid read, keeps its own.
    expect(fixed.height).toBe('300px');
    expect(fixed.max_height).toBe('500px');
  });

  it('writes the whole card’s height in the month block and leaves the pair Month never reads', () => {
    const config = buildConfig({ view: 'month', height: '300px' });
    const fixed = pick(config, 'month', 'fixed');
    expect(fixed.month).toEqual({ card_height: '300px' });
    expect(fixed.height).toBe('300px');
  });
});

describe('Month’s widths', () => {
  it('draws them in its width table, with the margin it keeps once narrow', () => {
    const config = buildConfig({ view: 'month' });
    const table = monthWidthTable({ view: 'month', config, language: 'en' });
    expect(table.rows).toEqual([
      { width: '\u2265 594 px', layout: 'the Wide Month' },
      { width: '< 594 px', layout: 'the Narrow Month' },
    ]);
    expect(table.note).toContain('622 px');
  });

  it('reads the same line at a width, with week numbers or without', () => {
    for (const extra of [{}, { show_week_numbers: 'iso' }] as Partial<Types.Config>[]) {
      const config = buildConfig({ view: 'month', ...extra });
      const form = (width: number) => ViewConfig.fitAtWidth(config, 'month', width);
      expect(form(594)).toEqual({ kind: 'month', form: 'wide' });
      expect(form(593)).toEqual({ kind: 'month', form: 'narrow' });
    }
  });

  it('says whose widths they are on a card that can dock a to-do sidebar', () => {
    const note = (extra: Record<string, unknown>) => {
      const config = buildConfig({ view: 'month', ...extra } as Partial<Types.Config>);
      return layoutExtras({ view: 'month', config, language: 'en' }).filter(
        (part) => part.kind === 'width-note',
      );
    };
    expect(note({ todo_lists: ['todo.chores'] })).toEqual([
      { kind: 'width-note', note: expect.stringContaining('calendar’s, not the card’s') },
    ]);
    expect(note({})).toEqual([]);
    // What stands above the tables counts the sidebar itself.
    expect(note({ view: 'column', todo_lists: ['todo.chores'] })).toHaveLength(1);
    const config = buildConfig({ view: 'month', todo_lists: ['todo.chores'] });
    const shared = layoutExtras({ view: 'list', workspace: 'shared', config, language: 'en' });
    expect(shared.map(({ kind }) => kind)).toEqual(['fit-summary']);
  });

  it('says where the list stands on a card that opens in Day List', () => {
    const month = { start: 'day_list', min_day_width: 200 } as const;
    const config = buildConfig({ view: 'month', month });
    const table = monthWidthTable({ view: 'month', config, language: 'en' });
    // Minimum Day Width moves the Wide Month's line, and never this one.
    expect(table.rows).toEqual([
      { width: '\u2265 594 px', layout: 'the list beside the month' },
      { width: '< 594 px', layout: 'the list under the month' },
    ]);
    expect(table.note).toContain('622 px');
    expect(ViewConfig.fitAtWidth(config, 'month', 1280)).toEqual({
      kind: 'month',
      form: 'day_list',
    });
    const summary = fitSummary({
      view: 'list',
      workspace: 'shared',
      config: buildConfig({ view: 'column', month, toolbar: { show: true, view_switcher: true } }),
      language: 'en',
    });
    expect(summary?.rows.map(({ cells }) => cells[summary.layouts.indexOf('Month')])).toEqual(
      summary?.rows.map(() => 'Day List'),
    );
  });

  it('names whole pixels for a line that falls between two', () => {
    const config = buildConfig({ view: 'month', month: { min_day_width: 100.5 } });
    const table = monthWidthTable({ view: 'month', config, language: 'en' });
    expect(table.rows.map((row) => row.width)).toEqual(['\u2265 738 px', '< 738 px']);
    expect(table.note).toContain('766 px');
  });
});

describe('the fit summary', () => {
  function summary(config: Partial<Types.Config>) {
    const merged = buildConfig(config);
    return fitSummary({ view: 'list', workspace: 'shared', config: merged, language: 'en' });
  }

  it('says a layout beside an open to-do sidebar holds its days, where the card alone has room for it', () => {
    const cells = (todos: Types.Config['todos']) => {
      const result = summary({
        view: 'column',
        days_to_show: 7,
        column: { min_days_to_show: 4 },
        todo_lists: ['todo.chores'],
        entities: ['calendar.anna'],
        todos,
        toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['list'] },
      } as Partial<Types.Config>);
      return result!.rows.map((row) => row.cells[result!.layouts.indexOf('Day Cards')]);
    };
    const [closed, open] = [cells({ sidebar: 'closed' }), cells({ sidebar: 'open' })];
    const lists = (row: string[]) => row.map((cell) => /List/.test(cell));
    // At 768 px four days fit across the card, and not beside the lists.
    expect(lists(closed)).toEqual([true, true, false, false]);
    expect(lists(open)).toEqual(lists(closed));
    expect(open).not.toEqual(closed);
  });

  it('says what each layout the card can show draws at the common widths', () => {
    const result = summary({
      view: 'column',
      days_to_show: 7,
      toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['list', 'month'] },
      list: { days_to_show: 3 },
    } as Partial<Types.Config>);
    expect(result?.layouts).toEqual(['List', 'Day Cards', 'Month']);
    // A seven-day Columns card sheds to two, the default floor, on a phone and in a Sections
    // column, and draws four at 768px, as measured in Chromium for the fit review.
    expect(result?.rows).toEqual([
      { width: '390 px · phone', cells: ['3 days', '2 days', 'Narrow'] },
      { width: '480 px · Sections column', cells: ['3 days', '2 days', 'Narrow'] },
      { width: '768 px', cells: ['3 days', '4 days', 'Wide'] },
      { width: '1,280 px', cells: ['3 days', '7 days', 'Wide'] },
    ]);
  });

  it('counts the to-do sidebar where the card opens it, layout by layout', () => {
    const cells = (todos?: Types.TodosConfig, rest: Partial<Types.Config> = {}) =>
      summary({
        view: 'month',
        days_to_show: 7,
        toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['month', 'grid'] },
        ...(todos && { todos, todo_lists: ['todo.chores'] }),
        ...rest,
      } as Partial<Types.Config>);
    const without = cells();
    expect(without?.layouts).toEqual(['Grid', 'Month']);
    expect(without?.rows.map((row) => row.cells[1])).toEqual(['Narrow', 'Narrow', 'Wide', 'Wide']);
    expect(without?.note).toBeUndefined();
    // A portrait tablet's month is narrow beside a sidebar that starts open there.
    const open = cells({ sidebar: 'open' });
    expect(open?.rows.map((row) => row.cells[1])).toEqual(['Narrow', 'Narrow', 'Narrow', 'Wide']);
    expect(open?.note).toContain('Counts the to-do sidebar');
    // By itself it opens beside a month from 1,000 px, and beside a Grid that keeps three days.
    const auto = cells({});
    expect(auto?.rows.map((row) => row.cells[1])).toEqual(['Narrow', 'Narrow', 'Wide', 'Wide']);
    expect(without?.rows[2].cells[0]).toBe('6 days');
    expect(auto?.rows[2].cells[0]).toBe('3 days');
    expect(cells({ sidebar: 'closed' })).toEqual(without);
  });

  it('says what Year draws, where the card can show it', () => {
    const year = (block: Record<string, unknown>, rest: Record<string, unknown> = {}) =>
      summary({
        ...{ view: 'list', toolbar: { show: true, view_switcher: true } },
        ...(toViews({ year: block, narrow: rest.narrow }) as Partial<Types.Config>),
        ...rest,
      } as Partial<Types.Config>)?.rows.map((row) => row.cells[row.cells.length - 1]);
    expect(year({})).toEqual(['Dates', 'Dates', 'Planner', 'Planner']);
    expect(year({ mode: 'dates' })).toEqual(['Dates', 'Dates', 'Dates', 'Dates']);
    const columns = { mode: 'month_columns' };
    // How many months goes by the text and the height too, which no width tells.
    for (const block of [columns, { ...columns, month_columns: { months: 12 } }]) {
      expect(new Set(year(block))).toEqual(new Set(['Month Columns']));
    }
    // A narrow card can start in another of its modes.
    const narrow = { narrow: { view: 'year', mode: 'month_columns' } };
    expect(year({}, narrow)?.slice(0, 3)).toEqual(['Month Columns', 'Month Columns', 'Planner']);
    const alone = summary({ view: 'year' as Types.EffectiveView, toolbar: { show: false } });
    expect(alone?.layouts).toEqual(['Year']);
  });

  it('names the list a layout falls back to, and days that scroll sideways', () => {
    const fallback = summary({ view: 'column', days_to_show: 7, column: { min_days_to_show: 7 } });
    expect(fallback?.rows[0].cells).toEqual(['List, 7 days']);
    const narrower = summary({
      view: 'grid',
      days_to_show: 7,
      time_grid: { min_days_fallback: 'cramp', min_days_to_show: 7 },
    });
    expect(narrower?.rows[0].cells).toEqual(['7 days, scrolling sideways']);
  });

  it('agrees with the width each layout’s table lists', () => {
    const config = buildConfig({ view: 'grid', days_to_show: 7 });
    const { bands } = ViewConfig.describeColumnLayoutBands(config, 'grid');
    for (const band of bands) {
      expect(ViewConfig.fitAtWidth(config, 'grid', band.minWidthPx)).toEqual({
        kind: 'days',
        days: band.columns,
      });
    }
  });

  it('is left out where every width draws the same', () => {
    expect(summary({ view: 'list' })).toBeUndefined();
  });
});
