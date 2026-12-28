/**
 * v8's layouts and their modes, in one table: what each mode reads, and which of today's four
 * views draws it.
 *
 * `src/` compares against `list`, `column`, `grid` and `month` in some two hundred places, and none
 * of them changes for v8's configuration. A mode with a `view` here is drawn by that view, which
 * `runtime.ts` hands its options in the block the view has always read. A mode without one is
 * written, read and kept, and drawn by nothing yet: the item that builds it adds its view to its
 * own row, and touches no other. `tests/v8-runtime.test.ts` holds every row to the types, option by
 * option, and the compiler holds the table to every mode.
 */

import type {
  ColumnListIgnoredKeys,
  Layout,
  Mode,
  ModeOf,
  SummaryIgnoredKeys,
  View,
} from './types';
import type * as Types from '../types';
import {
  COLUMN_LIST_KEYS,
  COLUMN_ONLY_KEYS,
  COLUMN_V8_KEYS,
  LIST_OVERRIDE_KEYS,
  MONTH_ONLY_KEYS,
  TIME_GRID_ONLY_KEYS,
  VIEW_BLOCKS,
  appliesToView,
} from '../view';

/** One mode of a layout. */
export interface ModeDef {
  /** The view that draws it. */
  readonly view?: Types.EffectiveView;
  /** What only this mode reads, which stands in its block and nowhere else. */
  readonly own: ReadonlyArray<string>;
  /** The display options it takes where its view has no block of v7's to name them. */
  readonly reads?: ReadonlyArray<string>;
  /** What the layout's other modes share, or the view reads, and this mode doesn't. */
  readonly skips?: ReadonlyArray<string>;
  /**
   * Another mode of the layout whose lines it takes where it has none of its own, before the layout's:
   * the one it draws the same rows as.
   */
  readonly like?: Mode;
  /** Whether viewers can pick it only where the layout's `mode` or `modes` names it. */
  readonly named?: boolean;
}

/** One layout. */
export interface LayoutDef<M extends string = string> {
  /** Its modes, in the menu's order. */
  readonly modes: Readonly<Record<M, ModeDef>>;
  /** The mode it opens in where nothing says otherwise. */
  readonly opens: Mode;
  /** What its modes share that has no line for the whole card. */
  readonly shared: ReadonlyArray<string>;
  /** What its own block says for all of them at once, and no mode's. */
  readonly frame: ReadonlyArray<string>;
}

/** Time Grid's options that only Several Days reads: how many days fit, and what then. */
export const DAYS_FIT_KEYS = ['min_day_width', 'min_days_to_show', 'min_days_fallback'] as const;

/** Month's heights in its narrow form, which draws the Day List under the grid. */
export const NARROW_CARD_KEYS = ['narrow_card_height', 'narrow_card_max_height'] as const;

/**
 * What Agenda's modes share and Summary leaves out: a snippet is a face, a time and a title on a
 * line of short ones. So it draws no location, description, countdown or progress, no "All day",
 * whose pill says it, and no lanes or day line, and its today indicator stands before the day's
 * number; it has lines of its own in place of compact limits, and cuts titles by its own rule
 * (`utils/summary-fit.ts`). A day's forecast stays with List and Day Cards.
 */
export const SUMMARY_IGNORED_KEYS = [
  'weather',
  'lanes',
  'lane_separator_width',
  'lane_separator_color',
  'min_lane_width',
  'lanes_fallback',
  'day_line',
  'today_indicator_position',
  'compact_days_to_show',
  'compact_events_to_show',
  'compact_events_complete_days',
  'compact_card_height',
  'compact_card_max_height',
  'time_position',
  'time_icon_size',
  'time_max_lines',
  'show_end_time',
  'show_duration',
  'show_single_allday_time',
  'allday_badge',
  'show_location',
  'show_location_allday',
  'remove_location_country',
  'location_color',
  'location_font_size',
  'location_icon_size',
  'location_max_lines',
  'show_description',
  'show_description_allday',
  'description_color',
  'description_font_size',
  'description_icon_size',
  'description_max_lines',
  'title_max_lines',
  'scroll_long_titles',
  'show_countdown',
  'show_countdown_allday',
  'countdown_max_days',
  'countdown_exact_days',
  'show_time_left',
  'show_progress_bar',
  'progress_bar_color',
  'progress_bar_height',
  'progress_bar_width',
  'event_icon_vertical_alignment',
] as const satisfies ReadonlyArray<SummaryIgnoredKeys>;

/** What Agenda's modes share and Column List leaves out: a column of days is no lane of someone's. */
export const COLUMN_LIST_IGNORED_KEYS = [
  'lanes',
  'lane_separator_width',
  'lane_separator_color',
  'min_lane_width',
  'lanes_fallback',
] as const satisfies ReadonlyArray<ColumnListIgnoredKeys>;

/** What Year takes of the display options. */
const COUNTDOWNS = ['show_countdown', 'show_countdown_allday'] as const;

const without = (keys: ReadonlyArray<string>, gone: ReadonlyArray<string>) =>
  keys.filter((key) => !gone.includes(key));

/** What every layout says about its modes. */
const FRAME = ['mode', 'modes'];

/** Every layout, and in it every mode, in the order they are listed in wherever somebody reads them. */
export const LAYOUTS: Readonly<Record<Layout, LayoutDef>> = {
  agenda: {
    modes: {
      list: { view: 'list', own: [] },
      // List's days in columns: whoever has set his List up finds it as he left it.
      column_list: {
        view: 'list',
        own: COLUMN_LIST_KEYS,
        skips: COLUMN_LIST_IGNORED_KEYS,
        like: 'list',
      },
      day_cards: { view: 'column', own: [...COLUMN_V8_KEYS, ...COLUMN_ONLY_KEYS] },
      summary: { view: 'list', own: ['lines'], skips: SUMMARY_IGNORED_KEYS },
    },
    opens: 'list',
    shared: ['weather'],
    frame: FRAME,
  },
  time_grid: {
    modes: { day: { view: 'grid', own: [] }, days: { view: 'grid', own: DAYS_FIT_KEYS } },
    opens: 'days',
    shared: ['weather', ...without(TIME_GRID_ONLY_KEYS, DAYS_FIT_KEYS)],
    frame: [...FRAME, 'lanes_switch'],
  },
  month: {
    modes: {
      full_month: { view: 'month', own: [], skips: ['scroll'] },
      weeks: { view: 'month', own: ['count'] },
      // The small month and its list, at every width; its heights are the narrow month's.
      day_list: { view: 'month', own: ['narrow_scroll', ...NARROW_CARD_KEYS] },
    },
    opens: 'full_month',
    shared: [
      'weather',
      ...without(MONTH_ONLY_KEYS, [
        'start',
        'modes',
        'weeks',
        'narrow_scroll',
        ...NARROW_CARD_KEYS,
      ]),
    ],
    frame: FRAME,
  },
  year: {
    modes: {
      // It alone goes by `scroll`, whose line `year` or the card may write for it.
      planner: { view: 'year', own: ['scroll'], reads: [...COUNTDOWNS, 'scroll'] },
      month_columns: { view: 'year', own: ['months'], reads: COUNTDOWNS, skips: ['scroll'] },
      // A narrow card draws it whatever is offered; a wide one has the year on one page instead.
      dates: {
        view: 'year',
        own: [],
        reads: COUNTDOWNS,
        skips: ['max_rows', 'scroll'],
        named: true,
      },
    },
    opens: 'planner',
    shared: ['start_month', 'sources', 'max_rows'],
    frame: FRAME,
  },
} satisfies { readonly [L in Layout]: LayoutDef<ModeOf[L]> };

type AssertNever<T extends never> = T;

/** An option Summary's block leaves out and the list above doesn't fails here, naming it. */
export type _AssertSummaryIgnoresWhatItsTypeOmits = AssertNever<
  Exclude<SummaryIgnoredKeys, (typeof SUMMARY_IGNORED_KEYS)[number]>
>;

/** The same for Column List's. */
export type _AssertColumnListIgnoresWhatItsTypeOmits = AssertNever<
  Exclude<ColumnListIgnoredKeys, (typeof COLUMN_LIST_IGNORED_KEYS)[number]>
>;

/** The layouts, in the switcher's order. */
export const LAYOUT_NAMES = Object.keys(LAYOUTS) as ReadonlyArray<Layout>;

/** What `view` and `views` may name, in the switcher's order. */
export const VIEW_NAMES: ReadonlyArray<View> = [...LAYOUT_NAMES, 'todos'];

/** Where a value is looked for: a layout, in one of its modes. */
export interface Place {
  readonly layout: Layout;
  readonly mode: Mode;
}

/**
 * A layout's modes, in the menu's order.
 *
 * @param layout - The layout
 * @returns Their names
 */
export function modesOf(layout: Layout): ReadonlyArray<Mode> {
  return Object.keys(LAYOUTS[layout].modes) as Mode[];
}

/**
 * The view that draws a mode today.
 *
 * @param place - The mode
 * @returns The view, or undefined for a mode nothing draws yet
 */
export function viewOf({ layout, mode }: Place): Types.EffectiveView | undefined {
  return LAYOUTS[layout].modes[mode]?.view;
}

/** The view that draws a mode, where v7 had a block for it, whose options the mode then reads. */
const blockViewOf = (place: Place): Types.BlockView | undefined => {
  const view = viewOf(place);
  return view === 'year' ? undefined : view;
};

/**
 * The display options a mode takes from its own block, its layout's or the card's: those its view
 * overrides, or those its row names where the view has no block of v7's.
 *
 * @param place - The mode
 * @returns The options
 */
export function displayOptions(place: Place): ReadonlyArray<string> {
  const view = blockViewOf(place);
  const { reads = [], skips = [] } = LAYOUTS[place.layout].modes[place.mode] ?? {};
  return view === undefined ? reads : without(VIEW_BLOCKS[view]!.overrideKeys, skips);
}

/** The same as sets, since an upgrade asks for every option of every view. */
const DISPLAY = new Map(
  Object.entries(VIEW_BLOCKS).map(([view, { overrideKeys }]) => [view, new Set(overrideKeys)]),
);

/**
 * Whether a mode takes an option from its own block, its layout's or the card's
 * ({@link displayOptions}).
 *
 * @param place - The mode
 * @param key - The option
 * @returns True where it does
 */
export function isDisplayOption(place: Place, key: string): boolean {
  if (LAYOUTS[place.layout].modes[place.mode]?.skips?.includes(key)) return false;
  return DISPLAY.get(blockViewOf(place) ?? '')?.has(key) ?? displayOptions(place).includes(key);
}

/**
 * Whether an option does anything in a mode: `VIEW_SCOPE`, per mode. An option one mode has to
 * itself does nothing in the others.
 *
 * @param key - The option
 * @param place - The mode
 * @returns True where it does
 */
export function appliesToMode(key: string, place: Place): boolean {
  const { modes, shared } = LAYOUTS[place.layout];
  const { own, skips } = modes[place.mode];
  if (skips?.includes(key)) return false;
  if (own.includes(key) || shared.includes(key)) return true;
  if (Object.values(modes).some(({ own }) => own.includes(key))) return false;
  const view = blockViewOf(place);
  return view === undefined ? isDisplayOption(place, key) : appliesToView(key, view);
}

/** Where v7's block for each of the four views stands in v8, and the mode it speaks for. */
export const OLD_BLOCKS: Readonly<
  Record<Types.BlockView, { readonly key: string; readonly place: Place }>
> = {
  list: { key: 'list', place: { layout: 'agenda', mode: 'list' } },
  column: { key: 'column', place: { layout: 'agenda', mode: 'day_cards' } },
  grid: { key: 'time_grid', place: { layout: 'time_grid', mode: 'days' } },
  month: { key: 'month', place: { layout: 'month', mode: 'full_month' } },
};

/**
 * The display options only List reads of what List and Columns could override, which the rewrite
 * writes for all of Agenda, where the editor writes them.
 */
export const LIST_READS_FOR_AGENDA = [
  'compact_days_to_show',
  'compact_events_to_show',
  'compact_events_complete_days',
  'compact_card_height',
  'compact_card_max_height',
  'date_vertical_alignment',
  'today_indicator_position',
  'lanes_fallback',
  'min_lane_width',
] as const satisfies ReadonlyArray<(typeof LIST_OVERRIDE_KEYS)[number]>;
