/**
 * v8's configuration as the card reads it today: the one place that turns v8's layouts and modes
 * into the views, four of them with the block v7 had for them (`list`, `column`, `time_grid`,
 * `month`). Year came with v8 and has none: it reads its lines as they are written ({@link yearOptions}).
 *
 * Everything after the configuration is read goes on as it is: `setConfig` merges, normalizes and
 * resolves what this returns, and the renderers ask for `list`, `column`, `grid` and `month`. Only
 * the rule for which value wins is v8's. Each view's block gets the line `nearest` finds in the
 * mode the view draws, so today's order, the view's block before its own default before the card's,
 * comes to v8's answer: a line for the whole card goes into the block of a view that has a default
 * of its own for it, which is the one place where the two orders differ.
 *
 * What nothing draws yet is left out of the blocks and stays at the root untouched (`narrow`), for
 * the item that builds it to read from here on. `idle_return` stays there as well, where
 * `idle-return.ts` reads it.
 */

import {
  DAYS_FIT_KEYS,
  LAYOUT_NAMES,
  NARROW_CARD_KEYS,
  OLD_BLOCKS,
  type Place,
  displayOptions,
  viewOf,
} from './layouts';
import { openingMode } from './modes';
import { type Raw, kindOf, layoutModes, nearest, readStarts } from './resolve';
import type { Layout, Mode, View } from './types';
import { isConfigBlock } from '../../utils/helpers';
import { toValidNumber } from '../config';
import type { TodoKind } from '../todo-config';
import type * as Types from '../types';
import {
  AGENDA_KEYS,
  COLUMN_LIST_KEYS,
  COLUMN_V8_KEYS,
  QUIET_MONTH_NAME,
  QUIET_MONTH_RULE,
  VIEW_BLOCKS,
  WITH_WEEK_DATES,
  hasDivergentDefault,
  isZeroLength,
  scrolling,
} from '../view';
import { DRAWN_VIEWS, VIEWS } from '../views';

/**
 * The weeks Weeks shows where nobody wrote a count: about a month ahead. A card upgraded from
 * `month: { start: week }` without one carries the six it always showed.
 */
export const WEEKS_SHOWN = 4;

/**
 * The mode a view draws: the one its layout opens in, where the view draws that one,
 * else the one v7's block for it speaks for, or another the view draws where the card offers only
 * that.
 *
 * @param config - A configuration in v8's shape
 * @param view - The view
 * @returns The mode
 */
export function placeOf(config: Raw, view: Types.EffectiveView): Place {
  if (view === 'year') return { layout: view, mode: openingMode(config, view) ?? 'planner' };
  const { place } = OLD_BLOCKS[view];
  const { layout } = place;
  const { opens, offered } = layoutModes(config, layout);
  const drawn = [opens, ...(offered.includes(place.mode) ? [] : offered)].find(
    (mode) => viewOf({ layout, mode }) === view,
  );
  return drawn === undefined ? place : { layout, mode: drawn };
}

/**
 * What List's block says where Agenda is drawn as its Summary, over anything the card says for all
 * its layouts: what Summary leaves out and List would otherwise go by, in measuring its lanes,
 * folding its days or keeping a clock. `null` is a compact limit nobody wrote.
 */
const SUMMARY_LEAVES_OUT = {
  lanes: false,
  day_line: false,
  compact_days_to_show: null,
  compact_events_to_show: null,
  compact_events_complete_days: false,
  compact_card_height: null,
  compact_card_max_height: null,
  show_countdown: false,
  show_countdown_allday: false,
  show_time_left: false,
  show_progress_bar: false,
};

/**
 * The same where Agenda is drawn as its Column List, whose days have no lanes even where the whole card
 * asks for them.
 */
const COLUMN_LIST_LEAVES_OUT = { lanes: false };

/**
 * What a Summary takes where no line says otherwise, for its mode, for Agenda or for the whole card.
 * Its date is one line, not three: a smaller number, and no month under the weekday, which stands over
 * its first day.
 */
const SUMMARY_DEFAULTS: Raw = { day_font_size: '20px', show_month: false };

/**
 * How Agenda's lists draw a month's name where nobody says otherwise: in secondary text, with a hairline
 * beside it. A width of 0 leaves the name alone. A line somebody wrote keeps the colors it has for the
 * whole card, as every line of before v8 does, and a color of somebody's is the name's as well.
 *
 * @param config - A configuration in v8's shape
 * @param place - The mode
 * @param block - Its block, which is written to
 */
function quietMonths(config: Raw, place: Place, block: Record<string, unknown>): void {
  const said = (key: string) => block[key] ?? nearest(config, place, key)?.value ?? undefined;
  const width = said('month_separator_width');
  const isWritten = width !== undefined && !isZeroLength(String(width));
  // On unless a line says otherwise, and one that says nothing (`null`) does: the card draws no name then.
  const label = nearest(config, place, 'month_separator_label');
  const isNamed =
    'month_separator_label' in block ? block.month_separator_label : !label || label.value;
  if (isWritten || isNamed !== true) return;
  const isColored = said('month_separator_color') !== undefined;
  if (width === undefined) {
    const { month_separator_width: hairline, month_separator_color: color } = QUIET_MONTH_RULE;
    Object.assign(block, { quiet_months: true, month_separator_width: hairline });
    if (!isColored) block.month_separator_color = color;
  }
  if (!isColored && said('month_separator_label_color') === undefined) {
    block.month_separator_label_color = QUIET_MONTH_NAME;
  }
}

/**
 * A view's block, from the lines v8 finds for it.
 *
 * @param config - A configuration in v8's shape
 * @param view - The view
 * @param place - The mode it is read for, where not the one the view draws
 * @returns The block, a new object, empty where nothing is written
 */
export function viewBlock(
  config: Raw,
  view: Types.EffectiveView,
  place = placeOf(config, view),
): Record<string, unknown> {
  const block: Record<string, unknown> = {};
  const take = (key: string, at: Place = place) => {
    const line = nearest(config, at, key);
    if (line && (line.from !== 'card' || hasDivergentDefault(key, view))) block[key] = line.value;
  };
  const unlessSaid = (defaults: Raw) => {
    for (const key of Object.keys(defaults)) {
      if (nearest(config, place, key)?.value == null) block[key] = defaults[key];
    }
  };
  displayOptions(place).forEach((key) => take(key));
  VIEW_BLOCKS[view]!.onlyKeys.forEach((key) => take(key));
  take('weather');
  if (place.layout === 'agenda') AGENDA_KEYS.forEach((key) => take(key));
  if (view === 'column') COLUMN_V8_KEYS.forEach((key) => take(key));
  if (place.mode === 'column_list') {
    COLUMN_LIST_KEYS.forEach((key) => take(key));
    Object.assign(block, COLUMN_LIST_LEAVES_OUT, { mode: 'column_list' });
  }
  if (place.mode === 'summary') {
    Object.assign(block, SUMMARY_LEAVES_OUT, { mode: 'summary' });
    take('lines');
    unlessSaid(SUMMARY_DEFAULTS);
  }
  if (block.week_separator_label === true) unlessSaid(WITH_WEEK_DATES);
  if (view === 'list') quietMonths(config, place, block);
  if (view === 'grid') {
    // One day is a grid of one day, which fits its width as a grid of several does.
    for (const key of DAYS_FIT_KEYS) {
      if (!(key in block)) take(key, { layout: 'time_grid', mode: 'days' });
    }
    if (place.mode === 'day') block.days_to_show = 1;
  }
  if (view === 'month') {
    for (const key of NARROW_CARD_KEYS) take(key, { layout: 'month', mode: 'day_list' });
    delete block.start;
    delete block.modes;
    delete block.weeks;
    if (place.mode === 'weeks') block.start = 'week';
    if (place.mode === 'day_list') block.start = 'day_list';
    // Read only while the month starts at a week, as it always was.
    const count = nearest(config, { layout: 'month', mode: 'weeks' }, 'count');
    if (count || place.mode === 'weeks') block.weeks = count?.value ?? WEEKS_SHOWN;
    // The small month a card too narrow or too low for its mode draws is the Day List, so it reads
    // the Day List's lines and not the mode's (`ViewConfig.smallMonthConfig`).
    if (place.mode !== 'day_list') {
      const small = viewBlock(config, view, { layout: 'month', mode: 'day_list' });
      delete small.start;
      // On the weeks the mode shows.
      for (const key of ['start', 'weeks']) if (key in block) small[key] = block[key];
      const keys = [...Object.keys(small), ...Object.keys(block)];
      if (keys.some((key) => small[key] !== block[key])) block.small = small;
    }
  }
  return block;
}

/** The view a layout opens in, or undefined where nothing draws it yet. */
const drawnBy = (config: Raw, layout: Layout) =>
  viewOf({ layout, mode: layoutModes(config, layout).opens });

/**
 * Views as `toolbar.view_switcher_layouts` has always named them: Agenda as List and Columns, as far
 * as its modes are offered, the one it opens in first, since To-dos leads back to the first the list
 * names. One nothing draws yet is left out.
 *
 * @param config - A configuration in v8's shape: the card's, or full size's
 * @param views - Members of `views`
 * @returns The names, each once
 */
export function namedLayouts(config: Raw, views: ReadonlyArray<View>): Types.SwitcherEntry[] {
  const { opens, offered } = layoutModes(config, 'agenda');
  const agenda = [opens, ...offered]
    .map((mode) => viewOf({ layout: 'agenda', mode }))
    .filter((view) => view !== undefined);
  return [
    ...new Set(
      views.flatMap((view): Types.SwitcherEntry[] =>
        view === 'agenda'
          ? agenda
          : view === 'todos'
            ? [view]
            : [drawnBy(config, view) ?? []].flat(),
      ),
    ),
  ];
}

/** The layouts a card offers in those names, or undefined where that is every one. */
function switcherLayouts(config: Raw, kind: TodoKind): unknown[] | undefined {
  const layouts = new Set<unknown>(namedLayouts(config, readStarts(config, kind).ordered));
  const every =
    DRAWN_VIEWS.every((view) => layouts.has(view)) && (kind === 'none' || layouts.has('todos'));
  return every && !(config.view === 'todos' && [...layouts][0] !== 'list')
    ? undefined
    : [...layouts];
}

/**
 * The view a card opens in, or that To-dos leads back to.
 *
 * @param config - A configuration in v8's shape: the card's, or full size's
 * @returns The view
 */
export function openingView(config: Raw): Types.EffectiveView {
  return drawnBy(config, readStarts(config, kindOf(config)).under) ?? 'list';
}

/** What Year goes by, as its author wrote it. */
export interface YearOptions {
  /** The mode it is drawn in where the card is wide enough for it. */
  readonly mode: Mode;
  /** Where a year of twelve months begins: `current`, `january` or 1 to 12. */
  readonly startMonth: unknown;
  /** The calendars and profiles Year draws, or undefined for every one. */
  readonly sources: ReadonlyArray<string> | undefined;
  /** The months side by side in Month Columns: `auto`, or a number. */
  readonly months: unknown;
  /** Whether the Planner goes on through the years as it is scrolled, inside the card (`scroll`). */
  readonly scrolls: boolean;
  /** The most rows of trips a month draws, 0 for as many as it has. */
  readonly maxRows: number;
  /** Which of the card's countdown options Year has lines of its own for. */
  readonly countdowns: Partial<Pick<Types.Config, 'show_countdown' | 'show_countdown_allday'>>;
}

/** The rows a month of the Planner draws where nobody wrote a number. */
export const YEAR_ROWS = 4;

/**
 * Reads Year's lines for the mode it is drawn in.
 *
 * @param config - A configuration in v8's shape
 * @param mode - The mode
 * @returns The options
 */
export function yearOptions(config: Raw, mode: Mode = placeOf(config, 'year').mode): YearOptions {
  const line = (key: string) => nearest(config, { layout: 'year', mode }, key)?.value;
  const sources = line('sources');
  const place = { layout: 'year', mode } as const;
  const own = (['show_countdown', 'show_countdown_allday'] as const).flatMap((key) => {
    const found = nearest(config, place, key);
    return found && key in config && found.value === config[key]
      ? []
      : found
        ? [[key, found.value]]
        : [];
  });
  return {
    mode,
    countdowns: Object.fromEntries(own),
    startMonth: line('start_month'),
    months: line('months'),
    scrolls: scrolling(line('scroll')) !== 'off',
    sources: Array.isArray(sources)
      ? (sources as unknown[]).filter((each) => typeof each === 'string')
      : undefined,
    maxRows: Math.floor(toValidNumber(line('max_rows'), 0) ?? YEAR_ROWS),
  };
}

/**
 * A view's block as {@link toRuntime} hands it on.
 *
 * @param config - A configuration in v8's shape
 * @param view - The view
 * @returns The block, or what stands in its place where nothing is written for the view
 */
export function writtenBlock(config: Raw, view: Types.BlockView): unknown {
  const block = viewBlock(config, view);
  if (Object.keys(block).length > 0) return block;
  const { key } = OLD_BLOCKS[view];
  const isLayout = (LAYOUT_NAMES as ReadonlyArray<string>).includes(key);
  return isLayout && isConfigBlock(config[key]) ? undefined : config[key];
}

/**
 * A configuration in v8's shape in the form `setConfig` has always read.
 *
 * @param config - A configuration in v8's shape: the card's, or full size's (`composeFullSize`)
 * @returns The configuration; a new object, the input is not changed
 */
export function toRuntime(config: Raw): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    // A layout's name that holds no block says nothing, and is no part of today's shape either.
    const isLayout = (LAYOUT_NAMES as ReadonlyArray<string>).includes(key) && isConfigBlock(value);
    if (key !== 'views' && !isLayout) out[key] = value;
  }
  out.config_version = 7;
  const kind = kindOf(config);
  const view = openingView(config);
  if (config.view === 'todos' && kind !== 'none') out.view = 'todos';
  else if (config.view !== undefined || view !== 'list') out.view = view;
  for (const each of VIEWS) {
    const block = viewBlock(config, each);
    if (Object.keys(block).length > 0) out[OLD_BLOCKS[each].key] = block;
  }
  const layouts = switcherLayouts(config, kind);
  if (layouts) {
    const toolbar = isConfigBlock(config.toolbar) ? config.toolbar : {};
    out.toolbar = { ...toolbar, view_switcher_layouts: layouts };
  }
  return out;
}
