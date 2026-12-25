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

import type { Layout, Mode, ModeOf, View } from './types';
import type * as Types from '../types';
import {
  COLUMN_ONLY_KEYS,
  COLUMN_OVERRIDE_KEYS,
  LIST_OVERRIDE_KEYS,
  MONTH_ONLY_KEYS,
  TIME_GRID_ONLY_KEYS,
  VIEW_BLOCKS,
  appliesToView,
} from '../view';

/** One mode of a layout. */
export interface ModeDef {
  /** The view that draws it today, where one does. */
  readonly view?: Types.EffectiveView;
  /** What only this mode reads, which stands in its block and nowhere else. */
  readonly own: ReadonlyArray<string>;
  /** The display options it takes while it has no view, which brings its own. */
  readonly reads?: ReadonlyArray<string>;
  /** What the layout's other modes share and this one doesn't read. */
  readonly skips?: ReadonlyArray<string>;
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

/** What Year takes of the display options. */
const COUNTDOWNS = ['show_countdown', 'show_countdown_allday'] as const;

const without = (keys: ReadonlyArray<string>, gone: ReadonlyArray<string>) =>
  keys.filter((key) => !gone.includes(key));

/** What every layout says about its modes. */
const FRAME = ['mode', 'modes'];

export const LAYOUTS: Readonly<Record<Layout, LayoutDef>> = {
  agenda: {
    modes: {
      list: { view: 'list', own: ['columns', 'narrow_card_height'] },
      summary: { own: ['lines'], reads: COLUMN_OVERRIDE_KEYS },
      day_cards: { view: 'column', own: ['arrange', ...COLUMN_ONLY_KEYS] },
    },
    opens: 'list',
    shared: ['weather'],
    frame: FRAME,
  },
  time_grid: {
    modes: { day: { view: 'grid', own: [] }, days: { view: 'grid', own: DAYS_FIT_KEYS } },
    opens: 'days',
    shared: ['weather', 'lane_headers', ...without(TIME_GRID_ONLY_KEYS, DAYS_FIT_KEYS)],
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
      'scroll',
      ...without(MONTH_ONLY_KEYS, ['start', 'weeks', 'scroll', ...NARROW_CARD_KEYS]),
    ],
    frame: FRAME,
  },
  year: {
    modes: {
      planner: { own: [], reads: COUNTDOWNS },
      month_columns: { own: ['months'], reads: COUNTDOWNS },
      dates: { own: [], reads: COUNTDOWNS, skips: ['max_rows'] },
    },
    opens: 'planner',
    shared: ['start_month', 'sources', 'max_rows'],
    frame: FRAME,
  },
} satisfies { readonly [L in Layout]: LayoutDef<ModeOf[L]> };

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

/**
 * The display options a mode takes from its own block, its layout's or the card's: those its view
 * overrides today, or those its row names while it has none.
 *
 * @param place - The mode
 * @returns The options
 */
export function displayOptions(place: Place): ReadonlyArray<string> {
  const view = viewOf(place);
  return view === undefined
    ? (LAYOUTS[place.layout].modes[place.mode]?.reads ?? [])
    : VIEW_BLOCKS[view]!.overrideKeys;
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
  return DISPLAY.get(viewOf(place) ?? '')?.has(key) ?? displayOptions(place).includes(key);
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
  const view = viewOf(place);
  return view === undefined ? isDisplayOption(place, key) : appliesToView(key, view);
}

/** Where v7's block for each of the four views stands in v8, and the mode it speaks for. */
export const OLD_BLOCKS: Readonly<
  Record<Types.EffectiveView, { readonly key: string; readonly place: Place }>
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
