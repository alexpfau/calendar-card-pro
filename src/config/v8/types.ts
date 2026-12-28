/**
 * v8's configuration as someone writes it (`config_version: 8`): the card's shape, a block per
 * layout holding a block per mode. A display option may stand at the root, in a layout's block or
 * in a mode's, and the nearest one written wins (`resolve.ts`).
 *
 * Written on top of v7's types, so an option both versions have is described once. What v7 has and
 * v8 does not is left out here, and what only v8 has is what {@link V8_KEYS} lists.
 */

import type { VisibilityCondition } from '../../utils/visibility';
import type * as Types from '../types';

//-----------------------------------------------------------------------------
// LAYOUTS & MODES
//-----------------------------------------------------------------------------

/** Every layout's modes, by layout. */
export interface ModeOf {
  agenda: 'list' | 'column_list' | 'day_cards' | 'summary';
  time_grid: 'day' | 'days';
  month: 'full_month' | 'weeks' | 'day_list';
  year: 'planner' | 'month_columns' | 'dates';
}

/** A layout, by the name of its block. */
export type Layout = keyof ModeOf;

/** What `view` and `views` name: a layout, or the To-dos view. */
export type View = Layout | 'todos';

/** Any layout's mode. */
export type Mode = ModeOf[Layout];

/** What each layout's block says about its modes. */
interface Modes<L extends Layout> {
  /** What the layout opens in, wherever it is entered from. */
  mode?: ModeOf[L];
  /** The modes viewers can pick; every one where unwritten. */
  modes?: ModeOf[L][];
}

/** `auto`, always or never; YAML 1.1 reads a bare `on` and `off` as booleans. */
export type AutoSwitch = 'auto' | 'on' | 'off' | boolean;

//-----------------------------------------------------------------------------
// LAYOUT BLOCKS
//-----------------------------------------------------------------------------

/** `agenda.list`, which Column List reads as well where it has no line of its own. */
export type AgendaListBlock = Types.ListOverrides;

/** What a List needs for its lanes, which Column List never draws (`COLUMN_LIST_IGNORED_KEYS`). */
export type ColumnListIgnoredKeys =
  'lanes' | 'lane_separator_width' | 'lane_separator_color' | 'min_lane_width' | 'lanes_fallback';

/** `agenda.column_list`. */
export interface AgendaColumnListBlock extends Omit<Types.ListOverrides, ColumnListIgnoredKeys> {
  /** How wide a column is, whatever the card's width. */
  column_width?: string | number;
  /** Whether the columns scroll on without an end. `off` keeps them to pages of `days_to_show`. */
  scroll?: Exclude<AutoSwitch, 'on'>;
}

/** What Agenda's modes share and Summary's lines have no place for (`SUMMARY_IGNORED_KEYS`). */
export type SummaryIgnoredKeys =
  | 'weather'
  | 'lanes'
  | 'lane_separator_width'
  | 'lane_separator_color'
  | 'min_lane_width'
  | 'lanes_fallback'
  | 'day_line'
  | 'today_indicator_position'
  | 'compact_days_to_show'
  | 'compact_events_to_show'
  | 'compact_events_complete_days'
  | 'compact_card_height'
  | 'compact_card_max_height'
  | 'time_position'
  | 'time_icon_size'
  | 'time_max_lines'
  | 'show_end_time'
  | 'show_duration'
  | 'show_single_allday_time'
  | 'allday_badge'
  | 'show_location'
  | 'show_location_allday'
  | 'remove_location_country'
  | 'location_color'
  | 'location_font_size'
  | 'location_icon_size'
  | 'location_max_lines'
  | 'show_description'
  | 'show_description_allday'
  | 'description_color'
  | 'description_font_size'
  | 'description_icon_size'
  | 'description_max_lines'
  | 'title_max_lines'
  | 'scroll_long_titles'
  | 'show_countdown'
  | 'show_countdown_allday'
  | 'countdown_max_days'
  | 'countdown_exact_days'
  | 'show_time_left'
  | 'show_progress_bar'
  | 'progress_bar_color'
  | 'progress_bar_height'
  | 'progress_bar_width'
  | 'event_icon_vertical_alignment';

/** `agenda.summary`. */
export interface AgendaSummaryBlock extends Omit<Types.ListOverrides, SummaryIgnoredKeys> {
  /** Lines a day takes at most; 0 for all. */
  lines?: Types.SummaryLines;
  /** Whether it fills a height it is given and scrolls on without an end. `off` keeps it to pages. */
  scroll?: Exclude<AutoSwitch, 'on'>;
}

/** `agenda.day_cards`. */
export type AgendaDayCardsBlock = Types.ColumnOverrides;

/** `agenda`: what its modes share, and what only List reads of the card's display options. */
export interface AgendaBlock extends Types.ListOverrides, Modes<'agenda'> {
  list?: AgendaListBlock;
  column_list?: AgendaColumnListBlock;
  summary?: AgendaSummaryBlock;
  day_cards?: AgendaDayCardsBlock;
}

/** The options of Time Grid that only Several Days reads. */
type DaysFitKeys = 'min_day_width' | 'min_days_to_show' | 'min_days_fallback';

/** `time_grid.day`, and what Day and Several Days share. */
export interface TimeGridDayBlock extends Omit<Types.TimeGridOverrides, DaysFitKeys> {
  lane_headers?: 'auto' | 'never';
}

/** `time_grid.days`. */
export interface TimeGridDaysBlock
  extends TimeGridDayBlock, Pick<Types.TimeGridOverrides, DaysFitKeys> {}

/** `time_grid`. */
export interface TimeGridBlock extends TimeGridDayBlock, Modes<'time_grid'> {
  /** Whether the mode menu lets viewers change the lanes `lanes` starts, in every layout. */
  lanes_switch?: boolean;
  day?: TimeGridDayBlock;
  days?: TimeGridDaysBlock;
}

/** The options of Month that have a place of their own in v8, or that not every mode reads. */
type MonthMovedKeys =
  | 'start'
  | 'modes'
  | 'weeks'
  | 'scroll'
  | 'narrow_scroll'
  | 'narrow_card_height'
  | 'narrow_card_max_height';

/** `month.full_month`, and what Month's modes share. */
export type MonthModeBlock = Omit<Types.MonthOverrides, MonthMovedKeys>;

/** What Weeks and the Day List beside the grid share. */
interface MonthScroll {
  /** Whether they scroll through dates inside the card. */
  scroll?: AutoSwitch;
}

/** `month.weeks`. */
export interface MonthWeeksBlock extends MonthModeBlock, MonthScroll {
  /** The weeks shown, 1 to 6. */
  count?: number;
}

/** `month.day_list`. */
export interface MonthDayListBlock
  extends
    MonthModeBlock,
    MonthScroll,
    Pick<Types.MonthOverrides, 'narrow_card_height' | 'narrow_card_max_height'> {
  /**
   * Whether the list under the grid scrolls through days. `auto`, the default, is `on` full size
   * and `off` on any card, a Panel view's included.
   */
  narrow_scroll?: AutoSwitch;
}

/** `month`. */
export interface MonthBlock extends MonthModeBlock, MonthScroll, Modes<'month'> {
  full_month?: MonthModeBlock;
  weeks?: MonthWeeksBlock;
  day_list?: MonthDayListBlock;
}

/** `year.dates`, and what Year's modes share. */
export interface YearModeBlock extends Pick<
  Types.SharedViewOverrides,
  'show_countdown' | 'show_countdown_allday'
> {
  start_month?: 'current' | 'january' | number;
  /** The calendars Year shows; every one where unwritten. */
  sources?: string[];
}

/** What the Planner and Month Columns share. */
interface YearGridBlock extends YearModeBlock {
  max_rows?: number;
}

/** `year.planner`. */
export interface YearPlannerBlock extends YearGridBlock {
  /** Whether it scrolls through the years inside the card. `off` shows a year alone. */
  scroll?: Exclude<AutoSwitch, 'on'>;
}

/** `year.month_columns`. */
export interface YearMonthColumnsBlock extends YearGridBlock {
  /** The months side by side. */
  months?: 'auto' | number;
}

/** `year`. */
export interface YearBlock extends YearGridBlock, Modes<'year'> {
  planner?: YearPlannerBlock;
  month_columns?: YearMonthColumnsBlock;
  dates?: YearModeBlock;
}

//-----------------------------------------------------------------------------
// THE WHOLE CARD
//-----------------------------------------------------------------------------

/** What a card narrower than `below` opens in. */
export interface NarrowStart {
  view?: View;
  mode?: Mode;
  /** In CSS pixels of the card's own content box. */
  below?: number;
}

/** What goes back to its start by itself, on the devices named, and nowhere where none is. */
export interface IdleReturn {
  /** Whole minutes, at least 1. */
  minutes?: number;
  to?: ('view' | 'today' | 'calendars') | ('view' | 'today' | 'calendars')[];
  /** Every device, or those that meet all of the conditions. */
  devices?: 'all' | VisibilityCondition[];
}

/** One calendar under `profiles[].calendars`. */
export type ProfileCalendar = Types.ProfileCalendarEntry;

/** What v7 has at the root and v8 does not, or has with another meaning. */
type OldRootKeys =
  | 'entities'
  | 'todo_lists'
  | 'identities'
  | 'weather'
  | 'list'
  | 'column'
  | 'time_grid'
  | 'month'
  | 'view'
  | 'toolbar'
  | 'todos'
  | 'overlay';

/** What stands at the root beside the layouts and the starts. */
interface RootKeys {
  agenda?: AgendaBlock;
  time_grid?: TimeGridBlock;
  month?: MonthBlock;
  year?: YearBlock;
  view?: View;
  /** The layouts viewers can pick; every one the card can draw where unwritten. */
  views?: View[];
  toolbar?: Omit<Types.ToolbarConfig, 'view_switcher_layouts'>;
  todos?: Omit<Types.TodosConfig, 'view_in'> | null;
  narrow?: NarrowStart;
  idle_return?: IdleReturn;
}

/** v8's configuration, as written. */
export interface ConfigV8 extends Partial<Omit<Types.Config, OldRootKeys>>, RootKeys {
  overlay?: OverlayV8;
}

/** `overlay`: the card opened full size, the same shape inside. */
export type OverlayV8 = Partial<Omit<Types.Config, OldRootKeys>> &
  Omit<RootKeys, 'narrow' | 'todos'> & {
    size?: Types.OverlaySize;
    entities?: Types.Config['entities'];
  };

//-----------------------------------------------------------------------------
// WHAT ONLY V8 READS
//-----------------------------------------------------------------------------

/**
 * The keys no released card reads, by where they stand: what tells a v8 card that writes no
 * version, and what makes a line a new one in a card that holds both (`shape.ts`). `block`, `list`
 * and `any` say what the value has to be, since v7 takes `month.weeks` as a number.
 *
 * It is the difference between these types and v7.3's, by name, which `tests/v8-keys.test.ts`
 * works out from both, so an option added above cannot be left out here.
 */
export const V8_KEYS = {
  root: {
    agenda: 'block',
    year: 'block',
    narrow: 'block',
    views: 'list',
    now_next: 'any',
    now_next_font_size: 'any',
    idle_return: 'any',
  },
  time_grid: {
    mode: 'any',
    modes: 'any',
    days: 'any',
    day: 'any',
    lanes_switch: 'any',
    lane_headers: 'any',
    next_day_at: 'any',
  },
  month: {
    mode: 'any',
    modes: 'any',
    full_month: 'any',
    day_list: 'any',
    scroll: 'any',
    weeks: 'block',
  },
  calendar: { day_tint: 'any' },
} as const satisfies Readonly<Record<string, Readonly<Record<string, 'block' | 'list' | 'any'>>>>;

/** The values of `view` only v8 has. */
export const V8_VIEWS: ReadonlyArray<unknown> = ['agenda', 'time_grid', 'year'] satisfies View[];
